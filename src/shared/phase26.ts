/** Offline Phase 2.5 book channel. One decoder per connection. Fail closed on any discontinuity. */
type Level = [number, number, number];
export interface ReplayBook {
  market: string; seq: string; stamp: string; bids: Level[]; asks: Level[];
}
const utf8 = new TextEncoder();
const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const scale = 10n ** 12n;
const keyMagic = utf8.encode('BK1K');
const table = Uint32Array.from({length: 256}, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n >>> 0;
});
function crc(buf: Uint8Array, seed = 0): number {
  let c = ~seed;
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ table[(c ^ buf[i]) & 255];
  return (~c) >>> 0;
}
function uint(s: unknown): bigint {
  if (typeof s !== 'string' || !/^(0|[1-9]\d{0,19})$/.test(s) || BigInt(s) >= (1n << 64n)) throw Error('Replay integer');
  return BigInt(s);
}
function grid(tick: string): bigint {
  const parts = /^(\d{1,13})(?:\.(\d{1,12}))?(?:[eE]([+-]?\d{1,2}))?$/.exec(tick);
  if (!parts) throw Error('Replay tick');
  const shift = 12 + Number(parts[3] || 0) - (parts[2]?.length || 0);
  if (shift < 0 || shift > 24) throw Error('Replay tick scale');
  const value = BigInt(parts[1] + (parts[2] || '')) * (10n ** BigInt(shift));
  if (!value || value > scale * scale) throw Error('Replay tick range');
  return value;
}
type Row = {raw: Uint8Array, price: number, size: number, orders: number};

export class ReplayDecoder {
  #id = '';
  #seq = 0n;
  #stamp = 0n;
  #crc = 0;
  #rows = new Map<bigint, Row>();
  #failed = false;
  push(data: ArrayBuffer): ReplayBook {
    if (this.#failed) throw Error('Replay reconnect required');
    this.#failed = true;
    if (!(data instanceof ArrayBuffer) || data.byteLength < 20 || data.byteLength > 12288) throw Error('Replay size');
    const view = new DataView(data);
    const bytes = new Uint8Array(data);
    const end = 4 + view.getUint32(0, true);
    const start = Math.ceil(end / 8) * 8;
    const len = data.byteLength - start;
    if (len < 12 || len > 6812 || (len - 12) % 17 || bytes.subarray(end, start).some(x => x !== 0)) throw Error('Replay layout');
    const json = text.decode(bytes.subarray(4, end));
    const meta: unknown = JSON.parse(json);
    if (!Array.isArray(meta) || meta.length !== 11 || meta[0] !== 1 || JSON.stringify(meta) !== json ||
        !meta.slice(1).every(v => typeof v === 'string' && /^[\x20-\x7e]{1,128}$/.test(v))) throw Error('Replay metadata');
    const [, , market, epoch, , generation, tick, seq, base, stamp, kind] = meta as [number,...string[]];
    uint(epoch); uint(generation);
    const id = JSON.stringify(meta.slice(1, 7));
    const cursor = uint(seq), previous = uint(base), time = uint(stamp);
    const key = kind === 'key';
    if ((!key && kind !== 'delta') || !cursor || time >= 1n << 63n || time < this.#stamp) throw Error('Replay time or kind');
    if (this.#id ? (id !== this.#id || previous !== this.#seq || cursor !== previous + 1n)
                 : (!key || previous !== 0n)) throw Error('Replay resync required');
    const step = grid(tick);
    const magic = bytes.subarray(start, start + 4);
    const parent = view.getUint32(start + 4, true);
    const hash = view.getUint32(start + 8, true);
    if (text.decode(magic) !== (key ? 'BK1K' : 'BK1D') || parent !== (key ? 0 : this.#crc)) throw Error('Replay chain');
    const clock = new Uint8Array(8);
    new DataView(clock.buffer).setBigUint64(0, time, true);
    const stream = crc(utf8.encode(step + ':' + market));
    const seed = crc(clock, crc(magic, stream ^ parent));
    if (crc(bytes.subarray(start + 12), seed) !== hash) throw Error('Replay checksum');
    const rows = key ? new Map<bigint, Row>() : this.#rows;
    let prior = -(1n << 63n);
    for (let pos = start + 12; pos < bytes.length; pos += 17) {
      const k = view.getBigInt64(pos, true);
      if (!k || k <= prior) throw Error('Replay order');
      prior = k;
      const size = view.getUint32(pos + 8, true), orders = view.getUint32(pos + 12, true), digits = bytes[pos + 16];
      if (!size) {
        if (orders || digits || !rows.delete(k)) throw Error('Replay removal');
        continue;
      }
      const units = (k < 0n ? -k : k) * step;
      if (digits > 12 || units > scale * scale || units % (10n ** BigInt(12 - digits))) throw Error('Replay price');
      const price = Number(units.toString() + 'e-12');
      rows.set(k, { raw: bytes.slice(pos, pos + 17), price, size, orders });
    }
    const bids: Level[] = [], asks: Level[] = [];
    // Server rebases each delta on the previous canonical key, including after no-op edits.
    let canonical = crc(clock, crc(keyMagic, stream));
    for (const k of [...rows.keys()].sort((x, y) => x < y ? -1 : x === y ? 0 : 1)) {
      const r = rows.get(k)!;
      const side = k < 0n ? bids : asks;
      if (side.length && (k < 0n ? side[side.length-1][0] <= r.price : side[side.length-1][0] >= r.price)) throw Error('Replay precision');
      side.push([r.price,r.size,r.orders]);
      if (!key) canonical = crc(r.raw, canonical);
    }
    if (!bids.length || !asks.length || Math.max(bids.length,asks.length) > 200 || bids[0][0] >= asks[0][0]) throw Error('Replay book');
    this.#crc = key ? hash : canonical;
    this.#id = id; this.#seq = cursor; this.#stamp = time; this.#rows = rows;
    this.#failed = false;
    return {market,seq,stamp,bids,asks};
  }
}
