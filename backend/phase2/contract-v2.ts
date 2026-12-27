// In-memory contract. The NDJSON reader below handles the narrower Rust projection.
export type Unit='unknown'|'shares'|'contracts'|'lots'|'units'
export type Scope='unknown'|'none'|'connection'|'instrument'|'channel'
export type NullInt=bigint|null
export type Revision=string|null
export interface Instrument {
 key:string;venue:string;segment:string;native_id:string;revision:number;currency:string
 tick_num:bigint;tick_den:bigint;qty_num:bigint;qty_den:bigint;qty_unit:Unit;unit_source:Revision
 lot_quanta:bigint;multiplier_num:bigint;multiplier_den:bigint;valuation:'linear'|'inverse'|'reference'
 session_calendar:string;expiry_ns:NullInt
}
export interface Header {
 version:2;run:string;instrument:string;revision:number;channel:'book'|'trades'|'inferred'|'context'
 epoch:bigint;ordinal:bigint;subindex:number;exchange_ns:NullInt;received_ns:bigint;elapsed_ns:bigint
 receipt_precision_ns:bigint;first_seq:NullInt;last_seq:NullInt;sequence_scope:Scope
 source:'direct'|'relay'|'import'|'synthetic';adapter_revision:string;dataset_revision:string;feature_revision:string
 session:{trading_date:string;utc_date:string;phase:'pre_open'|'continuous'|'closing_auction'|'post_close'|'break'|'closed'|'holiday'|'expired'|'unknown'
 calendar_revision:Revision;master_revision:Revision;initial_balance:boolean};time_basis:'receipt'|'exchange';watermark_ns:NullInt
}
export type Row={side:'bid'|'ask';px_ticks:bigint;qty:bigint}
export type Level=Row&{orders:number|null}
type Order=Row&{order_id:string;priority:NullInt}
export type Book<L,O>={model:'MBP';rows:L[]}|{model:'MBO';rows:O[]}
export type Snapshot={kind:'snapshot';source_depth:number;depth_per_side:number;truncated:boolean;book:Book<Level,Order>}
export type Delta={kind:'delta';base_seq:bigint;edits:Book<{op:'set'|'delete';row:Level},{op:'add'|'replace'|'delete';row:Order}>}
export type Trade={kind:'trade';px_ticks:bigint;qty:bigint;aggressor:'buy'|'sell'|'unknown'}&(
 {is_estimated:true;trade_id:null;from_ordinal:bigint;to_ordinal:bigint}|
 {is_estimated:false;trade_id:string|null;from_ordinal:null;to_ordinal:null})
export type Gap={kind:'gap';id:string;reason:'disconnect'|'sleep'|'sequence'|'overflow'|'invalid'|'stale'|'restart'|'clock'|'disk'|'missing_file'|'auth_lost'|'history_begins_here'|'late'|'rotation'|'backpressure_drop'
 phase:'open'|'close';last_good:NullInt;next_good:NullInt;first_missing:NullInt;last_missing:NullInt;missing_count:NullInt}
export type MarketEvent={header:Header;body:Snapshot|Delta|Trade|Gap}
export type Capabilities={depths:readonly number[];orders:boolean;tradeTape:boolean;sequence:Scope;unit:Unit}
export interface VenueAdapter {
 capabilities(i:Instrument):Capabilities
 decode(packet:Uint8Array,stamp:Pick<Header,'epoch'|'ordinal'|'received_ns'|'elapsed_ns'>):Iterable<MarketEvent>
 reset():void
}

/** Reject a noncanonical physical instrument before a provider adapter sees it. */
export function assertInstrument(i:Instrument):void {
 if([i.tick_num,i.tick_den,i.qty_num,i.qty_den,i.lot_quanta,i.multiplier_num,i.multiplier_den].some(v=>typeof v!=='bigint'||v<=0n||v>=1n<<64n)||
    i.revision>4294967295||!['unknown','shares','contracts','lots','units'].includes(i.qty_unit)||
    (i.qty_unit!=='unknown'&&!i.unit_source?.trim())||!i.key||!i.venue||!i.segment||!i.native_id||!Number.isSafeInteger(i.revision)||i.revision<1||
    !i.currency||!i.session_calendar||i.tick_num<=0n||i.tick_den<=0n||i.qty_num<=0n||i.qty_den<=0n||
    i.lot_quanta<=0n||i.multiplier_num<=0n||i.multiplier_den<=0n)throw Error('invalid instrument')
 if(i.valuation==='reference'&&i.qty_unit!=='unknown')throw Error('reference unit')
 if(i.qty_unit==='unknown'&&i.unit_source!==null)throw Error('unknown unit provenance')
}
export interface Projection {
 schema_version:2;source_version:1|2;market:string;epoch:bigint;ordinal:bigint;subindex:number
 exchange_ns:NullInt;received_ns:bigint;elapsed_ns:NullInt;master_revision:Revision;calendar_revision:Revision
 adapter_revision:Revision;dataset_revision:Revision;source_depth:number;recorded_depth:number;tick:string
 qty_unit:'unknown';sequence_scope:'unknown';display_bids:number;display_asks:number;saved_bids:number;saved_asks:number
 truncated:boolean;rows:Level[];microprice:string
}
const wide=new Set(['epoch','ordinal','exchange_ns','received_ns','elapsed_ns','px_ticks','qty'])
// Read only the validated Rust CLI output. Reject lossy runtimes on unsafe integers.
export function readProjection(line:string):Projection{
 const p:Projection=JSON.parse(line,(key:string,v:unknown,ctx?:{source:string})=>{
   if(!wide.has(key)||v===null)return v
   if(typeof v!=='number'||(!ctx&&!Number.isSafeInteger(v)))throw Error('unsafe integer')
   const raw=ctx?.source??String(v)
   if(!/^\d{1,20}$/.test(raw)||BigInt(raw)>((1n<<64n)-1n))throw Error('range')
   return BigInt(raw)
 })
 if(p.schema_version!==2||![1,2].includes(p.source_version)||p.qty_unit!=='unknown'||p.sequence_scope!=='unknown'||
    ![5,20,200].includes(p.source_depth)||![20,p.source_depth].includes(p.recorded_depth)||p.recorded_depth>p.source_depth||
    !(p.received_ns>0n&&p.received_ns<1n<<63n&&p.ordinal>0n&&p.epoch>0n)||
    p.rows.length!==p.saved_bids+p.saved_asks||p.truncated!==(Math.max(p.display_bids,p.display_asks)>p.recorded_depth))throw Error('invalid projection')
 for(const [display,saved] of [[p.display_bids,p.saved_bids],[p.display_asks,p.saved_asks]])
  if(!Number.isInteger(display)||display<1||display>p.source_depth||saved!==Math.min(display,p.recorded_depth))throw Error('invalid width')
 p.rows.forEach((r,i)=>{
  const bid=i<p.saved_bids,prior=p.rows[i-1]
  if(r.side!==(bid?'bid':'ask')||!(r.qty>0n&&r.px_ticks>0n&&r.px_ticks<1n<<63n)||
     (r.orders!==null&&(!Number.isInteger(r.orders)||r.orders<0||r.orders>4294967295))||
     (prior&&prior.side===r.side&&(bid?prior.px_ticks<=r.px_ticks:prior.px_ticks>=r.px_ticks)))throw Error('invalid row')
 })
 if(p.rows[0]!.px_ticks>=p.rows[p.saved_bids]!.px_ticks)throw Error('invalid spread')
 return p
}
