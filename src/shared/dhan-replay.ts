import { BookConnector } from './connector.ts';

function side(rows: unknown, sign: number): [number, number][] {
  if (!Array.isArray(rows) || !rows.length || rows.length > 4096) throw Error('Invalid mapper depth');
  let prior = -Infinity;
  return rows.map((row: unknown) => {
    if (!Array.isArray(row) || row.length !== 2) throw Error('Malformed mapper level');
    const [p,q] = row;
    if (!Number.isFinite(p) || p <= 0 || sign*p <= prior || !Number.isSafeInteger(q) || q <= 0) throw Error('Invalid mapper price, order or quantity');
    prior = sign*p;
    return [p,q];
  });
}

/** No conversion through crypto USD valuation. Prices are rupees and sizes are raw visible units. */
export class DhanReplayConnector extends BookConnector {
  readonly id = 'dhan'; readonly name = 'Dhan replay'; readonly quote = 'INR'; readonly marketType = 'spot' as const;
  readonly symbol: string;
  constructor(symbol: string) {
    super({coin:symbol, symbol, unit:1});
    this.symbol = symbol;
  }
  override start(): void { throw Error('File replay only'); }
  protected url(): string { throw Error('No network'); }
  protected open(): void {}
  onMessage(text: string): void {
    const row = this.record(JSON.parse(text));
    if (!row || row.symbol !== this.symbol || typeof row.time !== 'number' || !Number.isSafeInteger(row.time) || row.time <= 0 || row.time < this.lastUpdate) throw Error('Mapper identity or time mismatch');
    const bids = side(row.bids,-1), asks = side(row.asks,1);
    if (bids[0]![0] >= asks[0]![0]) throw Error('Crossed mapper book');
    this.replace(this.bids, bids);
    this.replace(this.asks, asks);
    this.touch();
    this.lastUpdate = row.time;
  }
  snapshot() { return {time:this.lastUpdate, bids:[...this.bids], asks:[...this.asks]}; }
}

export const INDIA_TIME_ZONE = 'Asia/Kolkata';
