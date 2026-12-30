import type { CandleRow } from './types.ts';

const MINUTE = 60_000;
const IST = 330 * MINUTE;

function minute(row: unknown): CandleRow | undefined {
  if (!Array.isArray(row) || row.length < 6) return;
  const [t, o, h, l, c, v]: unknown[] = row;
  if (typeof t !== 'number' || !Number.isSafeInteger(t) || t < 0 || t % MINUTE !== 0 ||
      typeof o !== 'number' || typeof h !== 'number' || typeof l !== 'number' ||
      typeof c !== 'number' || typeof v !== 'number' ||
      ![o, h, l, c, v].every(Number.isFinite) || v < 0 || v > Number.MAX_SAFE_INTEGER ||
      l <= 0 || h < Math.max(o, c) || l > Math.min(o, c)) return;
  return [t, o, h, l, c, v];
}

/**
 * Both inputs are one-minute OHLCV rows for one contract. Sampled rows must
 * already be built exclusively from events available at asOf. Providers supply
 * closed minutes only. Later valid revisions replace earlier ones by start.
 * asOf is the replay clock, never the browser wall clock. Callers who need
 * point-in-time provider revisions must also filter by receipt before calling.
 * Output [6] counts represented minutes. Sparse periods sum observed volume
 * only, without padding gaps or extrapolating from a partial minute.
 */
export function mergeHistory(
  history: number[][], sampled: CandleRow[], tf: string, from: number, to: number, asOf: number,
): CandleRow[] {
  const match = /^([1-9]\d*)([smhd])$/.exec(tf);
  if (!match || !Number.isSafeInteger(asOf) || !(from < to) || asOf < from) return [];
  const step = Number(match[1]) * ({ s: 1000, m: MINUTE, h: 60 * MINUTE, d: 1440 * MINUTE }[match[2]!] ?? 0);
  if (!Number.isSafeInteger(step) || step < MINUTE || step % MINUTE !== 0) return [];
  const byMinute = new Map<number, CandleRow>();
  for (const input of sampled) {
    const row = minute(input);
    if (!row || row[0] < from || row[0] >= to || row[0] > asOf) continue;
    // A bar spanning an earlier query cutoff cannot be safely split.
    if (to <= asOf && row[0] + MINUTE > to) continue;
    byMinute.set(row[0], row);
  }
  const cutoff = Math.min(to, asOf);
  for (const input of history) {
    const row = minute(input);
    if (row && row[0] >= from && row[0] + MINUTE <= cutoff) byMinute.set(row[0], row);
  }
  const result: CandleRow[] = [];
  for (const [t, o, h, l, c, volume] of [...byMinute.values()].sort((a, b) => a[0] - b[0])) {
    const start = Math.floor((t + IST) / step) * step - IST;
    const bar = result.at(-1);
    if (!bar || bar[0] !== start) {
      result.push([start, o, h, l, c, volume, 1]);
    } else {
      bar[2] = Math.max(bar[2], h);
      bar[3] = Math.min(bar[3], l);
      bar[4] = c;
      if (bar[5] + volume > Number.MAX_SAFE_INTEGER) throw new RangeError('Unsafe volume sum');
      bar[5] += volume;
      bar[6] = (bar[6] ?? 0) + 1;
    }
  }
  return result;
}

/** The chart host numbers accepted observations, independently of the provider's tick cursor.
 * A reconnect can repeat a prefix or start after eviction. Never infer the missing prefix. */
// Same observation and depth budget as orb20.depth_limit.
export const depthLimit=(width:number)=>Math.max(2,Math.min(1200,Math.floor(120000/width)));
export function recoverBooks<T>(raw:unknown, seen:number, current:number, sameBook:(v:unknown)=>v is T,width=5):T[] {
  if(raw===undefined)return [];
  if(!Array.isArray(raw)||raw.length>=depthLimit(width)||raw.length>=current)throw Error('Invalid ORB recovery length');
  const books:T[]=[];
  for(let i=0;i<raw.length;i++){
    const entry:unknown=raw[i];
    if(!entry||typeof entry!=='object'||!('seq' in entry)||entry.seq!==current-raw.length+i||
       !('frame' in entry)||!sameBook(entry.frame))throw Error('Invalid ORB recovery');
    if(entry.seq>seen)books.push(entry.frame);
  }
  return books;
}
