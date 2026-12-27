/** Offline Phase 2.5 book channel. One decoder per connection. Fail closed on any discontinuity. */
type Level = [number, number, number];
export interface Provenance {
  archiveOrdinal:string; bookSubindex:string; wireSubindex:string|null; sourceSeq:string|null;
}
export interface ReplayBook {
  revision?:number; provenance?:Provenance; dataset?:string; contract?:Record<string,unknown>;
  /** Packed during column validation for direct worker transfer. */
  columns?:{bids:Float64Array;asks:Float64Array};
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
  get identity() { return this.#id; }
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
    if (!Array.isArray(meta) || ![11,12].includes(meta.length) || meta[0] !== 1 || JSON.stringify(meta) !== json ||
        !meta.slice(1,11).every(v => typeof v === 'string' && /^[\x20-\x7e]{1,128}$/.test(v))) throw Error('Replay metadata');
    const [, , market, epoch, , generation, tick, seq, base, stamp, kind] = meta as [number,...string[]];
    let provenance:Provenance|undefined;
    if(meta.length===12){
      const fields=meta[11];
      if(!Array.isArray(fields)||fields.length!==5)throw Error('Replay position');
      const [archiveOrdinal,bookSubindex,wireSubindex,sourceSeq,check]=fields;
      if(!uint(archiveOrdinal))throw Error('Replay ordinal');
      uint(bookSubindex);
      if(wireSubindex!==null)uint(wireSubindex);
      if(sourceSeq!==null)uint(sourceSeq);
      const header=JSON.stringify([...meta.slice(1,11),...fields.slice(0,4)]);
      if(check!==crc(utf8.encode(header)).toString(16).padStart(8,'0'))throw Error('Replay metadata checksum');
      provenance={archiveOrdinal,bookSubindex,wireSubindex,sourceSeq};
    }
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
    return {market,seq,stamp,bids,asks,...(provenance?{provenance}:{})};
  }
}

/** Exact offline MBP snapshot columns. Metadata stays decimal until projection.
 * Reject the complete batch before exposing any transferable arrays. */
export class ColumnDecoder {
  #packedOnly:boolean;
  constructor(packedOnly=false){this.#packedOnly=packedOnly;}
  identity='';
  #pin='';
  #cursor=0n;
  #ordinal=0n;
  #receipt=0n;
  #elapsed=0n;
  #sequence:bigint|null=null;
  #held=false;
  push(data:ArrayBuffer): ReplayBook {
    if(this.#held)throw Error('Fresh stream required');
    this.#held=true;
    if(!(data instanceof ArrayBuffer)||data.byteLength<32||data.byteLength>65536)throw Error('Batch size');
    const view=new DataView(data),bytes=new Uint8Array(data);
    const end=4+view.getUint32(0,true),offset=Math.ceil(end/8)*8;
    if(end>32768||offset+4>bytes.length||bytes.subarray(end,offset).some(x=>x!==0))throw Error('Header length');
    const raw=bytes.subarray(4,end),json=text.decode(raw),meta=JSON.parse(json);
    if(!Array.isArray(meta)||meta.length!==11||JSON.stringify(meta)!==json||
      crc(bytes.subarray(offset,-4),crc(raw))!==view.getUint32(bytes.length-4,true))throw Error('Batch checksum');
    const [version,h,c,id,seq,archiveOrdinal,bookSubindex,n,nb,len,spans]=meta;
    if(version!==1||h.version!==2||!Number.isInteger(n)||!Number.isInteger(nb)||nb<1||n<=nb||
      ![5,20,200].includes(c.source_depth)||Math.max(nb,n-nb)>c.source_depth||
      len!==20*n||offset+len+4!==bytes.length||
      JSON.stringify(spans)!==JSON.stringify([['px_ticks',0,8*n],['qty',8*n,8*n],['orders',16*n,4*n]]))
      throw Error('Column spans');
    const stamp=h.received_ns,receipt=uint(stamp),elapsed=uint(h.elapsed_ns),ordinal=uint(h.ordinal);
    const market=c.segment+':'+c.native_id,identity=JSON.stringify(id);
    const pin=JSON.stringify([c,h.run,h.revision,h.adapter_revision,h.dataset_revision,h.sequence_scope]);
    const sourceSeq=h.last_seq,source=sourceSeq===null?null:uint(sourceSeq);
    if(!Array.isArray(id)||id.length!==6||id[0]!=='offline'||id[1]!==market||id[2]!==h.epoch||
       !uint(h.epoch)||!id[3]||!h.run||!h.adapter_revision||!h.feature_revision||!h.dataset_revision||
       !Number.isInteger(h.revision)||h.revision<1||h.revision>4294967295||!uint(h.receipt_precision_ns)||
       !Number.isInteger(h.subindex)||h.subindex<0||h.subindex>4294967295||
       !uint(archiveOrdinal)||h.instrument!==market||h.channel!=='book'||h.source!=='synthetic'||
       h.session.phase!=='continuous'||!c.master||!c.calendar||c.master!==h.session.master_revision||
       c.calendar!==h.session.calendar_revision||c.trading_date!==h.session.trading_date||
       !uint(c.lot)||c.qty_unit!=='unknown'||h.time_basis!=='receipt'||h.exchange_ns!==null||h.watermark_ns!==null||
       !receipt||receipt>=1n<<63n||receipt<this.#receipt||elapsed<this.#elapsed||ordinal<=this.#ordinal||
       uint(seq)!==this.#cursor+1n||h.first_seq!==sourceSeq||
       (source===null?h.sequence_scope!=='unknown':h.sequence_scope!=='connection')||
       (source!==null&&this.#sequence!==null&&source!==this.#sequence+1n)||
       (this.#cursor&&(this.identity!==identity||pin!==this.#pin)))throw Error('Batch identity');
    uint(id[4]);uint(bookSubindex);
    const step=grid(id[5]);
    if(!uint(c.tick_num)||!uint(c.tick_den)||step*uint(c.tick_den)!==scale*uint(c.tick_num))throw Error('Tick');
    const bids:Level[]=[],asks:Level[]=[];
    // Preserve the tuple API while filling the transferable form in this pass.
    const packedBids=new Float64Array(nb*3),packedAsks=new Float64Array((n-nb)*3);
    for(let i=0;i<n;i++){
      const ticks=view.getBigInt64(offset+8*i,true),qty=view.getBigUint64(offset+8*n+8*i,true);
      const orders=view.getUint32(offset+16*n+4*i,true);
      const price=Number(String(ticks*step)+'e-12');
      const packed=i<nb?packedBids:packedAsks;
      const at=(i<nb?i:i-nb)*3;
      const prior=at?packed[at-3]!:undefined;
      if(ticks<=0n||!qty||qty>4294967295n||price>1e12||
         Number(String((ticks+1n)*step)+'e-12')===price||Number(String((ticks-1n)*step)+'e-12')===price||
         (prior!==undefined&&(i<nb?prior<=price:prior>=price)))throw Error('Invalid projected book');
      if(!this.#packedOnly)(i<nb?bids:asks).push([price,Number(qty),orders]);
      packed[at]=price;packed[at+1]=Number(qty);packed[at+2]=orders;
    }
    if(packedBids[0]!>=packedAsks[0]!)throw Error('Invalid spread');
    this.identity=identity;this.#pin=pin;this.#cursor++;this.#ordinal=ordinal;
    this.#receipt=receipt;this.#elapsed=elapsed;this.#sequence=source;this.#held=false;
    return {market,seq,stamp,bids,asks,revision:h.revision,columns:{bids:packedBids,asks:packedAsks},dataset:h.dataset_revision,...(seq==='1'?{contract:c}:{}),
      provenance:{archiveOrdinal,bookSubindex,wireSubindex:String(h.subindex),sourceSeq}};
  }
}
