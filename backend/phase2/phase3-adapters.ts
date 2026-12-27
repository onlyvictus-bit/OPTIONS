/**
 * Offline canonical adapter gate. It has no provider socket, persistence, or
 * retry timer. A live adapter can wrap this class after it has declared its
 * actual sequence scope and recovery capability.
 */
import { assertInstrument, type Capabilities, type Instrument, type Scope } from './contract-v2.ts';

export type Recovery='snapshot'|'resend'|'none';
export interface Request { channel:'book'|'trades'|'inferred'|'context'; model:'MBP'|'MBO'|null; depth:number|null }
export interface AdapterCapabilities extends Capabilities { channels:readonly Request['channel'][]; models:readonly ('MBP'|'MBO')[]; recovery:Recovery; maxSubscriptions:number }
export type Sequenced<T>={ first:bigint|null; last:bigint|null; value:T }
export type Disposition<T>={kind:'accepted';value:T}|{kind:'duplicate'}|{kind:'recover';after:bigint|null;reason:'gap'|'conflict'|'unsequenced'}

const safeDepth=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=4096;
const range=(x:Sequenced<unknown>)=>typeof x.first==='bigint'&&typeof x.last==='bigint'&&x.first>=0n&&x.last>=x.first&&x.last<1n<<64n;

export function assertSupported(c:AdapterCapabilities, request:Request):void {
 if(!c.channels.includes(request.channel)||!Number.isSafeInteger(c.maxSubscriptions)||c.maxSubscriptions<1)throw Error('unsupported channel');
 if(request.model!==null&&!c.models.includes(request.model))throw Error('unsupported model');
 if(request.depth!==null&&(!safeDepth(request.depth)||!c.depths.includes(request.depth)))throw Error('unsupported depth');
 if(request.channel==='book'&&(request.model===null||request.depth===null))throw Error('book request incomplete');
 if(request.channel!=='book'&&(request.depth!==null||request.model!==null))throw Error('unexpected depth');
 if(request.channel==='trades'&&!c.tradeTape)throw Error('unsupported tape');
 if(request.model==='MBO'&&!c.orders)throw Error('unsupported orders');
}

/** Per instrument/channel state. It can only return recovery, never fabricate a sequence. */
export class SequenceGate<T> {
 #last:bigint|null=null;
 #paused=false;
 #prior?:Sequenced<T>;
 constructor(readonly scope:Scope, readonly recovery:Recovery,
   readonly same:(a:T,b:T)=>boolean=Object.is,readonly overlapSafe=false) {}
 #commit(next:Sequenced<T>):Disposition<T>{
   this.#last=next.last;this.#prior={...next};this.#paused=false;
   return {kind:'accepted',value:next.value};
 }
 reset():void { this.#prior=undefined;this.#last=null;this.#paused=false }
 get last():bigint|null { return this.#last }
 get paused():boolean { return this.#paused }
 accept(next:Sequenced<T>):Disposition<T> {
  if(this.#paused)return {kind:'recover',after:this.#last,reason:'conflict'};
  if(this.scope==='none'||this.scope==='unknown') {
   if(next.first!==null||next.last!==null){this.#paused=true;return {kind:'recover',after:this.#last,reason:'unsequenced'};}
   return {kind:'accepted',value:next.value};
  }
  if(!range(next)){this.#paused=true;return {kind:'recover',after:this.#last,reason:'unsequenced'};}
  const first=next.first!,last=next.last!;
  if(this.#last===null)return this.#commit(next);
  if(first<=this.#last){
   if(first===this.#prior?.first&&last===this.#last&&this.same(this.#prior.value,next.value))return {kind:'duplicate'};
   if(last<=this.#last||!this.overlapSafe){this.#paused=true;return {kind:'recover',after:this.#last,reason:'conflict'};}
  }
  if(first>this.#last+1n){this.#paused=true;return {kind:'recover',after:this.#last,reason:'gap'};}
  return this.#commit(next);
 }
 /** Only the contiguous missing message can begin an ordered resend. */
 resend(next:Sequenced<T>):Disposition<T>{
  if(!this.#paused||this.recovery!=='resend'||this.#last===null||!range(next)||next.first!==this.#last+1n)
   throw Error('invalid resend');
  return this.#commit(next);
 }
 /** A verified snapshot can reopen a recovery boundary. Deltas cannot. */
 baseline(next:Sequenced<T>):Disposition<T> {
  if(this.#paused&&this.recovery!=='snapshot')throw Error('snapshot recovery unavailable');
  if(this.scope==='none'||this.scope==='unknown'){
   if(next.first!==null||next.last!==null)throw Error('unverified sequence');
   return this.#commit(next);
  }
  if(!range(next)){this.#paused=true;return {kind:'recover',after:this.#last,reason:'unsequenced'};}
  if(this.#last!==null&&next.last!<=this.#last){this.#paused=true;return {kind:'recover',after:this.#last,reason:'conflict'};}
  return this.#commit(next);
 }
}

export class OfflineAdapterSupervisor<T> {
 readonly #gates=new Map<string,SequenceGate<T>>();
 readonly #active=new Map<string,number>();
 #stopped=false;
 constructor(readonly instrument:Instrument, readonly capabilities:AdapterCapabilities) { assertInstrument(instrument); }
 subscribe(request:Request):string {
  if(this.#stopped||this.instrument.valuation!=='linear'||this.capabilities.unit!==this.instrument.qty_unit)throw Error('unsupported subscription');
  assertSupported(this.capabilities,request);

  const handle=this.instrument.key+'\u0000'+request.channel+'\u0000'+String(request.model)+'\u0000'+String(request.depth);
  const refs=this.#active.get(handle)??0;
  if(!refs&&this.#active.size>=this.capabilities.maxSubscriptions)throw Error('subscription limit');
  this.#active.set(handle,refs+1);return handle;
 }
 unsubscribe(handle:string):void { const n=this.#active.get(handle);if(!n)throw Error('unknown subscription');
   if(n>1){this.#active.set(handle,n-1);return;}
   this.#active.delete(handle);this.#gates.delete(handle); }
 ingest(handle:string,next:Sequenced<T>,snapshot=false):Disposition<T> {
  if(!this.#active.has(handle))throw Error('inactive subscription');
  let gate=this.#gates.get(handle);
  if(!gate){gate=new SequenceGate<T>(this.capabilities.sequence,this.capabilities.recovery);this.#gates.set(handle,gate);}
  return snapshot?gate.baseline(next):gate.accept(next);
 }
 recover(handle:string,after:bigint|null):void {
  const gate=this.#gates.get(handle);if(!gate||!this.#active.has(handle)||gate.last!==after)throw Error('invalid recovery cursor');
  if(this.capabilities.recovery==='none')throw Error('recovery unavailable');
 }
 resend(handle:string,next:Sequenced<T>):Disposition<T>{
  const gate=this.#gates.get(handle);
  if(!gate||!this.#active.has(handle))throw Error('inactive subscription');
  return gate.resend(next);
 }
 /** Return an offline retry delay in milliseconds. The caller owns timers and I/O. */
 retry(reason:'auth'|'disconnect',attempt:number,sample:number):number|null {
  if(reason==='auth'||this.#stopped){this.stop();return null;}
  if(!Number.isSafeInteger(attempt)||attempt<0||!Number.isFinite(sample)||sample<0||sample>=1)
   throw Error('invalid retry parameters');
  const ceiling=Math.min(30000,250*2**Math.min(7,attempt));
  return Math.floor(ceiling*(1+sample)/2);
 }
 stop():void { this.#stopped=true;this.#active.clear();this.#gates.clear(); }
}
