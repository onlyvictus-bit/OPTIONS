import {providerBooks} from './gex-provider-books.ts';
// Dhan v2 packet layouts. The relay supplies provenance, entitlements and clocks.
// No broker endpoint, token, implicit subscription or recorder dependency.
import {SequenceGate} from './phase2/phase3-adapters.ts';
import {readProjection,type Scope} from './phase2/contract-v2.ts';
import {Session,type Frame,type Universe} from './gex-session.ts';

export type Feed={segment:number;name:string;id:number;key:string;tick:number;depth:0|5|20|200};
type Row=[ticks:number,quantity:number,orders:number];
type Update={key:string;tick:number;previousCloseTicks?:number;bids:Row[];asks:Row[];lastTicks?:number;lastQuantity?:number;volume?:number;lastTradeSeconds?:number;side?:'bids'|'asks'};
function check(x:unknown,why:string):asserts x{if(!x)throw Error(why);}
const view=(x:Uint8Array)=>new DataView(x.buffer,x.byteOffset,x.byteLength);
function ticks(price:number,tick:number,single=false){
 const n=Math.round(price/tick),rounded=n*tick;
 check(Number.isSafeInteger(n)&&n>0&&Number.isFinite(tick)&&tick>0&&
   (single?Math.fround(rounded)===price&&Math.fround(rounded-tick)!==price&&Math.fround(rounded+tick)!==price:
     Math.abs(price/tick-n)<1e-7),'ambiguous or off-grid tick');
 return n;
}
function bookValid(b:Update){
 check(b.bids.length&&b.asks.length&&b.bids[0][0]<b.asks[0][0],'empty or crossed depth');
}
function checkDepth(f:Feed){
 if(f.depth>=20)check(f.segment===1&&f.name==='NSE_EQ'||f.segment===2&&f.name==='NSE_FNO','unsupported Dhan full depth segment');
}
export function decodeMarket(bytes:Uint8Array,f:Feed,sparseFull=false):Update{
 checkDepth(f);
 const v=view(bytes),deep=f.depth>=20,len=v.byteLength;
 check(len>=8&&v.getUint16(deep?0:1,true)===len&&v.getUint8(3)===f.segment&&v.getUint32(4,true)===f.id,'packet length or identity');
 const kind=v.getUint8(deep?2:0),out:Update={key:f.key,tick:f.tick,bids:[],asks:[]};
 const add=(side:'bids'|'asks',price:number,q:number,n:number)=>{
   if(price===0&&q===0&&n===0)return;
   const p=ticks(price,f.tick,!deep),rows=out[side],last=rows.at(-1);
   check(q>0&&(!last||(side==='bids'?p<last[0]:p>last[0])),'quantity or ladder ordering');
   rows.push([p,q,n]);
 };
 if(deep){
   const count=(len-12)/16;
   check((kind===41||kind===51)&&Number.isInteger(count)&&count>0&&count<=f.depth&&
     (f.depth!==200||v.getUint32(8,true)===count),'depth format or count');
   out.side=kind===41?'bids':'asks';
   for(let i=12;i<len;i+=16)add(out.side,v.getFloat64(i,true),v.getUint32(i+8,true),v.getUint32(i+12,true));
   check(out[out.side].length,'empty depth side');
 }else{
   if(kind===6&&len===16){
     out.previousCloseTicks=ticks(v.getFloat32(8,true),f.tick,true);
     return out;
   }
   check(f.depth===0?kind===2&&len===16:kind===8&&len===162,'market packet format');
   const p=v.getFloat32(8,true);
   if(p!==0)out.lastTicks=ticks(p,f.tick,true);
   out.lastTradeSeconds=v.getUint32(kind===2?12:14,true)||undefined;
   if(kind===8){
     out.lastQuantity=v.getUint16(12,true);out.volume=v.getUint32(22,true);
     for(let i=62;i<len;i+=20){
       add('bids',v.getFloat32(i+12,true),v.getUint32(i,true),v.getUint16(i+8,true));
       add('asks',v.getFloat32(i+16,true),v.getUint32(i+4,true),v.getUint16(i+10,true));
     }
     if(!sparseFull||out.bids.length&&out.asks.length)bookValid(out);
   }
 }
 return out;
}
type Limits={depths:number[];batch:number;total:number};
export function subscriptions(feeds:Feed[],limits:Limits){
 const seen=new Map<string,Feed>(),groups=new Map<number,Feed[]>();
 check([limits.batch,limits.total].every(x=>Number.isSafeInteger(x)&&x>0),'invalid subscription policy');
 for(const f of feeds){
   checkDepth(f);
   check(limits.depths.includes(f.depth)&&[0,5,20,200].includes(f.depth)&&Number.isSafeInteger(f.id)&&f.id>0&&f.id<=0xffffffff&&
     Number.isInteger(f.segment)&&f.segment>=0&&f.segment<256&&f.name.trim()&&f.key===f.name+':'+f.id&&Number.isFinite(f.tick)&&f.tick>0,'entitlement or identity');
   const key=f.segment+':'+f.id,prior=seen.get(key);
   if(prior){check(prior.key===f.key&&prior.tick===f.tick&&prior.depth===f.depth,'conflicting subscription');continue;}
   seen.set(key,f);
   const list=groups.get(f.depth)??[];list.push(f);groups.set(f.depth,list);
 }
 check(seen.size>0&&seen.size<=limits.total,'subscription limit');
 return [...groups].flatMap(([depth,list])=>Array.from({length:Math.ceil(list.length/limits.batch)},(_,i)=>{
   const InstrumentList=list.slice(i*limits.batch,(i+1)*limits.batch).map(f=>({ExchangeSegment:f.name,SecurityId:String(f.id)}));
   return {depth,request:{RequestCode:depth===0?15:depth===5?21:23,InstrumentCount:InstrumentList.length,InstrumentList}};
 }));
}

// One instance per physical sequence domain. Unknown counters stay unknown.
export class RelayBooks{
 private feeds=new Map<string,Feed>();
 private gates=new Map<string,SequenceGate<Uint8Array>>();
 private pending=new Map<string,{at:bigint;update:Update}>();
 private last=0n;
 private broken=false;
 private skew:bigint;
 private scope:Scope;
 private sparseFull:boolean;
 constructor(feeds:Feed[],skew:bigint,scope:Scope,sparseFull=false){
   this.sparseFull=sparseFull;
   check(skew>0n&&['connection','instrument','channel','unknown','none'].includes(scope),'clock or scope');
   this.skew=skew;this.scope=scope;
   for(const f of feeds){checkDepth(f);this.feeds.set(f.segment+':'+f.id,f);}
 }
 push(x:Uint8Array,at:bigint,sequence:bigint|null=null,channel=''):Event[]{
   check(!this.broken,'recovery required');
   try{
     check(at>0n&&at>=this.last,'receipt regression');this.last=at;
     const v=view(x),f=this.feeds.get(v.getUint8(3)+':'+v.getUint32(4,true));
     check(f,'unsubscribed instrument');
     const key=this.scope==='instrument'?f.key:this.scope==='channel'?channel:'connection';
     check(key.trim()&&this.gates.size<=this.feeds.size*2,'channel domain');
     const gate=this.gates.get(key)??new SequenceGate<Uint8Array>(this.scope,'snapshot',
       (a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i]));
     this.gates.set(key,gate);
     const result=gate.accept({first:sequence,last:sequence,value:new Uint8Array(x)});
     if(result.kind==='duplicate')return [];
     if(result.kind==='recover')throw Error(result.reason);
     const u=decodeMarket(x,f,this.sparseFull);
     if(!u.side)return [{...u,received:at,firstReceipt:at}];
     const old=this.pending.get(f.key);
     if(!old){this.pending.set(f.key,{at,update:u});return [];}
     check(old.update.side!==u.side&&at-old.at<=this.skew,'depth side order or skew');
     const joined={key:f.key,tick:f.tick,bids:u.side==='bids'?u.bids:old.update.bids,asks:u.side==='asks'?u.asks:old.update.asks,received:at,firstReceipt:old.at};
     bookValid(joined);this.pending.delete(f.key);return [joined];
   }catch(e){this.broken=true;this.pending.clear();throw e;}
 }
}

type Leg={last_price?:number;top_bid_quantity?:number;top_ask_quantity?:number;oi:number;volume?:number;implied_volatility:number;top_bid_price?:number;top_ask_price?:number;security_id?:number|string};
type ChainReply={status:string;data:{last_price?:number;oc:Record<string,{ce?:Leg;pe?:Leg}>}};
type Stamp={observed:string;available:string;oiObserved:string;volumeObserved?:string};
export function chainQuotes(u:Universe,expiry:string,reply:ChainReply,clock:Stamp,ivUnit:'percent'|'decimal'){
 check(reply.status==='success'&&Object.hasOwn(u.settlement,expiry)&&['percent','decimal'].includes(ivUnit),'invalid chain response');
 check([clock.observed,clock.available,clock.oiObserved].every(t=>typeof t==='string'&&/^[1-9]\d{0,18}$/.test(t))&&
   BigInt(clock.observed)<=BigInt(clock.available)&&BigInt(clock.oiObserved)<=BigInt(clock.available),'chain clock');
 const rows=new Map<number,{ce?:Leg;pe?:Leg}>();
 for(const [name,pair] of Object.entries(reply.data.oc)){
   const strike=Number(name);
   check(/^\d+(\.\d+)?$/.test(name)&&strike>0&&Number.isFinite(strike)&&!rows.has(strike),'ambiguous strike');
   rows.set(strike,pair);
 }
 const legs=u.contracts.filter(c=>c.extension.expiry===expiry);
 check(legs.length,'unknown expiry');
 return legs.map(({instrument:i,extension:e})=>{
   const leg=rows.get(Number(e.strike))?.[e.right==='CE'?'ce':'pe'];
   check(leg&&(leg.security_id==null||String(leg.security_id)===i.native_id)&&Number.isSafeInteger(leg.oi)&&leg.oi>=0&&
     Number.isFinite(leg.implied_volatility)&&leg.implied_volatility>0,'missing or inconsistent chain leg');
   const q:Frame['quotes'][number]={key:i.key,revision:i.revision,observed:clock.observed,available:clock.available,
     oiObserved:clock.oiObserved,oi:String(leg.oi),iv:leg.implied_volatility/(ivUnit==='percent'?100:1)};
   if(leg.top_bid_price&&leg.top_ask_price){q.bid=leg.top_bid_price;q.ask=leg.top_ask_price;}
   if(leg.volume!=null&&clock.volumeObserved&&u.volumePolicy?.kind==='session-cumulative'){
     check(Number.isSafeInteger(leg.volume)&&leg.volume>=0,'invalid volume');
     q.volume=String(leg.volume);q.volumeObserved=clock.volumeObserved;
   }
   return q;
 });
}

// The dated master, calendar and unit policy are pinned by the existing session loader.
export function activeFutures(universes:Universe[],identity:Pick<Universe,'underlying'|'master'|'segment'|'calendar'|'day'>,at:bigint){
 const matches=universes.filter(u=>u.master===identity.master&&u.underlying===identity.underlying&&u.calendar===identity.calendar&&
   u.day===identity.day&&u.segment===identity.segment&&BigInt(u.open)<=at&&at<BigInt(u.close)&&at<BigInt(u.futureEnd));
 const sorted=matches.sort((a,b)=>BigInt(a.futureEnd)<BigInt(b.futureEnd)?-1:1);
 check(new Set(sorted.map(x=>x.futureEnd)).size===sorted.length&&new Set(sorted.map(x=>x.futureKey)).size===sorted.length,'ambiguous rollover');
 return sorted;
}
// Zero means the nearest listed strike, negative ITM and positive OTM.
// Offsets count listed strike intervals, even when intervals are irregular.
export function listedSeries(u:Universe,expiry:string,spot:number,at:bigint){
 check(Number.isFinite(spot)&&spot>0&&Object.hasOwn(u.settlement,expiry)&&BigInt(u.open)<=at&&
   at<BigInt(u.close)&&at<BigInt(u.settlement[expiry]),'outside series');
 const seen=new Set<string>();
 const series=u.contracts.filter(c=>c.extension.expiry===expiry).map(({instrument:i,extension:e})=>{
   const strike=Number(e.strike),key=strike+'|'+e.right;
   check(i.key===e.key&&i.segment===u.segment&&i.revision===e.revision&&e.underlying===u.underlying&&e.master===u.master&&
     e.trading_date===u.day&&e.calendar===u.calendar&&i.lot_quanta&&i.lot_quanta>0n&&i.tick_num>0n&&i.tick_den>0n&&
     !seen.has(key)&&Number.isFinite(strike)&&strike>0,'stale or ambiguous contract');
   seen.add(key);
   return {key:e.key,revision:e.revision,strike,right:e.right,lot:i.lot_quanta,tick:Number(i.tick_num)/Number(i.tick_den)};
 });
 check(series.length,'empty series');
 const strikes=[...new Set(series.map(s=>s.strike))].sort((a,b)=>a-b),index=new Map(strikes.map((k,i)=>[k,i]));
 const atm=strikes.reduce((a,k)=>Math.abs(k-spot)<Math.abs(a-spot)?k:a);
 return series.map(s=>({...s,offset:(index.get(s.strike)!-index.get(atm)!)*(s.right==='CE'?1:-1)}));
}

export type Event=Update&{received:bigint;firstReceipt:bigint};
function tradeClock(e:Event,prior?:Event){
 const t=e.lastTradeSeconds;
 if(t===undefined)return;
 check(Number.isSafeInteger(t)&&t>0&&BigInt(t)*1000000000n<=e.received&&
   (!prior?.lastTradeSeconds||prior.lastTradeSeconds<=t),'invalid last trade clock');
 return t;
}
export class RelaySession{
 private expectedTicks=new Map<string,number>();
 private depth=new Map<string,Event>();
 private prices=new Map<string,Event>();
 private chains=new Map<string,Frame['quotes']>();
 private session:Session;
 private u:Universe;
 private spot:Feed;
 constructor(u:Universe,spot:Feed){
   check(spot.key!==u.futureKey&&spot.tick>0&&!u.segment.startsWith('MCX'),'spot model requires distinct cash underlying');
   this.u=u;this.spot=spot;this.session=new Session(u);
   this.expectedTicks.set(spot.key,spot.tick);this.expectedTicks.set(u.futureKey,u.futureTick);
   for(const c of u.contracts){
     const i=c.instrument;
     check(!this.expectedTicks.has(i.key),'duplicate market identity');
     this.expectedTicks.set(i.key,Number(i.tick_num)/Number(i.tick_den));
   }
 }
 invalidate(){
   this.prices.clear();this.depth.clear();this.chains.clear();this.session.breakContinuity();
 }
 update(e:Event){
   check(this.expectedTicks.get(e.key)===e.tick,'unrelated instrument or tick revision');
   if(e.previousCloseTicks!==undefined)return;
   tradeClock(e,this.depth.get(e.key));
   if(e.lastQuantity!==undefined&&(!e.bids.length||!e.asks.length))this.depth.delete(e.key);
   if(e.bids.length&&e.asks.length){
     const prior=this.depth.get(e.key);
     check(!prior||e.received>=prior.received,'depth regression');
     this.depth.set(e.key,e);
     if(e.lastTicks===undefined&&e.lastTradeSeconds===undefined)return;
   }
   if(e.key!==this.spot.key&&e.key!==this.u.futureKey)return;
   const prev=this.prices.get(e.key);
   check(!prev?.lastTradeSeconds||!e.lastTradeSeconds||prev.lastTradeSeconds<=e.lastTradeSeconds,'last trade regression');
   check(!prev||e.received>=prev.received,'price regression');
   if(e.lastTicks)this.prices.set(e.key,e);else this.prices.delete(e.key);
 }
 chain(expiry:string,reply:ChainReply,stamp:Stamp,unit:'percent'|'decimal'){
   const old=this.chains.get(expiry);
   this.chains.delete(expiry);
   const q=chainQuotes(this.u,expiry,reply,stamp,unit);
   check(!old||BigInt(q[0].observed)>BigInt(old[0].observed)&&BigInt(q[0].oiObserved)>=BigInt(old[0].oiObserved),'chain regression');
   this.chains.set(expiry,q);
 }
 publish(frame:Pick<Frame,'id'|'asOf'|'bars'|'completedBar'|'sequence'|'synchronizedBooks'>,source?:NativeSelection){
   const u=this.u;
   const price=(key:string,tick:number)=>{
     const p=this.prices.get(key);
     check(p?.lastTicks&&p.lastTradeSeconds,'missing market clock');
     return {price:p.lastTicks*tick,observed:String(BigInt(p.lastTradeSeconds)*1000000000n),available:String(p.received)};
   };
   // Only join provider depth when a matching validated Phase 3 projection
   // exists. Preserve the original raw projection for the downstream chart.
   const tradeSeconds:Record<string,number>={};
   for(const line of frame.synchronizedBooks??[]){
     const p=readProjection(line),book=this.depth.get(p.market);
     check(book&&book.received<=BigInt(frame.asOf)&&book.received===p.received_ns&&book.bids.length===p.display_bids&&book.asks.length===p.display_asks&&
       BigInt(frame.asOf)-book.firstReceipt<=BigInt(u.maxQuoteAge),'unmatched relay depth');
     if(book.lastTradeSeconds)tradeSeconds[p.market]=book.lastTradeSeconds;
     for(const [i,r] of p.rows.entries()){
       const row=i<p.saved_bids?book.bids[i]:book.asks[i-p.saved_bids];
       check(row&&BigInt(row[0])===r.px_ticks&&BigInt(row[1])===r.qty&&row[2]===r.orders,'projection mismatch');
     }
   }
   for(const expiry of this.chains.keys())check(BigInt(frame.asOf)<BigInt(u.settlement[expiry]),'expired series');
   const {id,asOf,bars,completedBar,sequence,synchronizedBooks}=frame;
   const result=this.session.push({id,asOf,bars,completedBar,sequence,synchronizedBooks,master:u.master,calendar:u.calendar,segment:u.segment,underlying:u.underlying,
     spot:{underlying:u.underlying,...price(this.spot.key,this.spot.tick)},future:{key:u.futureKey,...price(u.futureKey,u.futureTick)},
     quotes:[...this.chains.values()].flat()});
   const books=source?providerBooks(u,this.depth,BigInt(asOf),source,price(this.spot.key,this.spot.tick).price):undefined;
   return {...result,metrics:{...result.metrics,...(books?{providerBooks:books}:{}),spotKey:this.spot.key,spotTick:this.spot.tick,futureTick:u.futureTick,futureLot:u.futureLot,tradeSeconds}};
 }
}

export type Policy=Limits&{sparseFull?:boolean;scope:Scope;skewNs:bigint;staleMs:number;retryMs:number;capMs:number;chainIntervalMs:number};
type Socket=Pick<WebSocket,'send'|'close'|'onopen'|'onmessage'|'onclose'|'onerror'|'binaryType'>;
export type RelayPort={
 authorize:()=>boolean;
 connect:()=>Socket;
 post:(body:{UnderlyingScrip:number;UnderlyingSeg:string;Expiry:string})=>Promise<{status:number;body:ChainReply;clock:Stamp}>;
 now:()=>number;receipt:()=>bigint;
};
// Host drives poll from its monotonic scheduler. Only a separately approved relay
// may implement this port. No browser fallback to the Dhan service.
export class RelayClient{
 private socket?:Socket;
 private policy:Policy;
 private port:RelayPort;
 private feeds:Feed[];
 private batches:ReturnType<typeof subscriptions>;
 private onEvent:(e:Event)=>void;
 private invalidate:()=>void;
 private enabled:boolean;
 private deep=new Set<string>();
 private last=0;
 private retry=0;
 private attempts=0;
 private chainDue=0;
 private pending?:Socket;
 private phase:'disabled'|'connecting'|'streaming'|'backoff'|'locked'|'stopped'='disabled';
 constructor(port:RelayPort,feeds:Feed[],policy:Policy,onEvent:(e:Event)=>void,invalidate:()=>void,enabled=false){
   check([policy.staleMs,policy.retryMs,policy.capMs,policy.chainIntervalMs].every(x=>Number.isSafeInteger(x)&&x>0)&&
     policy.capMs>=policy.retryMs,'invalid timing policy');
   this.port=port;this.feeds=feeds;this.policy=policy;this.onEvent=onEvent;this.invalidate=invalidate;
   for(const f of feeds)if(f.depth>=20)this.deep.add(f.segment+':'+f.id);
   this.enabled=enabled===true;this.batches=subscriptions(feeds,policy);
 }
 private fresh(){
   if(!this.port.authorize()){this.fail(401);return false;}
   const now=this.port.now();
   if(!Number.isFinite(now)||now<this.last||now-this.last>=this.policy.staleMs){this.fail(408);return false;}
   return true;
 }
 get health(){return {state:this.phase,retryAt:this.retry,depths:this.policy.depths,scope:this.policy.scope,tradeTape:'unavailable'};}
 private fail(status:number){
   const s=this.socket;this.socket=undefined;
   this.phase=[401,403,4401,4403].includes(status)?'locked':'backoff';
   const p=this.policy,delay=Math.min(p.capMs,p.retryMs*2**Math.min(this.attempts++,32));
   this.retry=this.port.now()+Math.ceil(delay*(.5+Math.random()*.5));
   try{this.invalidate();}finally{s?.close();}
 }
 stop(){const s=this.socket;this.socket=undefined;this.phase='stopped';this.invalidate();s?.close();}
 poll(){
   if(!this.enabled||this.phase==='locked'||this.phase==='stopped')return;
   const now=this.port.now();
   if(this.socket&&!this.port.authorize()){this.fail(401);return;}
   if(this.socket){if(now<this.last||now-this.last>=this.policy.staleMs)this.fail(408);return;}
   if(now<this.retry)return;
   try{
     if(!this.port.authorize()){this.fail(401);return;}
     const books=new RelayBooks(this.feeds,this.policy.skewNs,this.policy.scope,this.policy.sparseFull);
     const s=this.port.connect();this.socket=s;this.last=now;this.phase='connecting';s.binaryType='arraybuffer';
     s.onopen=()=>{
       if(s!==this.socket||!this.fresh())return;
       try{for(const batch of this.batches)s.send(JSON.stringify(batch));this.phase='streaming';}catch{this.fail(503);}
     };
     s.onclose=e=>{if(s===this.socket)this.fail(e.code);};
     // A browser error is followed by close. Preserve its auth code before retrying.
     s.onerror=()=>{if(s===this.socket)this.phase='connecting';};
     s.onmessage=e=>{
       if(s!==this.socket||this.phase!=='streaming')return;
       try{
         if(!this.fresh())return;
         const at=this.port.receipt();
         if(e.data==='heartbeat'){this.last=this.port.now();return;}
         // Raw binary frames may contain multiple packets. Numbered relay
         // envelopes carry one packet and a relay counter, never a venue ID.
         const env=typeof e.data==='string'?JSON.parse(e.data):null;
         if(env?.status){this.fail(Number(env.status));return;}
         if(env?.sequence!=null)check(typeof env.sequence==='string'&&/^\d{1,20}$/.test(env.sequence),'inexact sequence');
         const x=env?Uint8Array.from(atob(env.packet),c=>c.charCodeAt(0)):new Uint8Array(e.data);
         check(x.length>0,'empty packet');
         for(let i=0;i<x.length;){
           const v=view(x.subarray(i)),deep=this.deep.has(v.getUint8(3)+':'+v.getUint32(4,true));
           const n=v.getUint16(deep?0:1,true);
           check(n>=8&&i+n<=x.length&&(!env||n===x.length),'bad packet boundary');
           if(v.getUint8(deep?2:0)===50){this.fail(403);return;}
           for(const item of books.push(x.subarray(i,i+n),at,env?.sequence==null?null:BigInt(env.sequence),env?.channel))this.onEvent(item);
           i+=n;
         }
         this.last=this.port.now();this.attempts=0;
       }catch{this.fail(422);}
     };
   }catch{this.fail(503);}
 }
 async optionChain(body:Parameters<RelayPort['post']>[0],accept:(body:ChainReply,clock:Stamp)=>void){
   if(!this.enabled)return false;
   const s=this.socket,now=this.port.now();
   if(!this.enabled||!s||this.phase!=='streaming'||this.pending===s||now<this.chainDue)return false;
   if(!this.fresh())return false;
   this.pending=s;this.chainDue=now+this.policy.chainIntervalMs;
   try{
     const r=await this.port.post(body);
     if(s!==this.socket||this.phase!=='streaming')return false;
     if(!this.fresh())return false;
     if(r.status===429||r.status===409){this.chainDue=this.port.now()+this.policy.chainIntervalMs;return false;}
     if(r.status!==200){this.fail(r.status);return false;}
     accept(r.body,r.clock);return true;
   }catch{if(s===this.socket)this.fail(503);return false;}
   finally{if(this.pending===s)this.pending=undefined;}
 }
}

// Optional host integration. Dedicated, read-only relay contract, NOT a fallback
// to the legacy snapshot bridge. Both creation of the port and use require opt-in.
export function loopbackPort(port:number,permit:()=>boolean,timeoutMs:number,receipt:()=>bigint):RelayPort{
 check(Number.isInteger(port)&&port>0&&port<=65535&&Number.isSafeInteger(timeoutMs)&&timeoutMs>0,'invalid relay config');
 const host='127.0.0.1:'+port;
 return {
   authorize:permit,now:()=>performance.now(),receipt,
   connect(){
     check(permit()===true,'relay disabled');
     return new WebSocket('ws://'+host+'/p0f/market');
   },
   async post(request){
     check(permit()===true,'relay disabled');
     const response=await fetch('http://'+host+'/p0f/optionchain',{method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify(request),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(timeoutMs)});
     if(!response.ok)return {status:response.status,body:{status:'error',data:{oc:{}}},clock:{observed:'',available:'',oiObserved:''}};
     const data=await response.json();
     check(data.request?.UnderlyingScrip===request.UnderlyingScrip&&data.request.UnderlyingSeg===request.UnderlyingSeg&&
       data.request.Expiry===request.Expiry,'unrelated REST response');
     return {status:response.status,body:data.body,clock:data.clock};
   }
 };
}

import {black76,summarizeFuture} from './gex.ts';

export type Revision={available:bigint;validFrom:bigint;validUntil:bigint;series:Universe[]};
type Selection={key:string;expiry:string;tick:number;lot:number;side?:'CE'|'PE';strike?:number};
type Identity=Pick<Universe,'segment'|'underlying'>&{selection?:Selection};
export function selectedSeries(u:Universe,s:Selection,at:bigint){
 if(!Number.isSafeInteger(s.lot)||s.lot<=0||!Number.isFinite(s.tick)||s.tick<=0)return false;
 if(s.side===undefined)return s.strike===undefined&&s.key===u.futureKey&&s.tick===u.futureTick&&s.lot===u.futureLot&&
   new Date(Number(BigInt(u.futureEnd)/1000000n)+19800000).toISOString().slice(0,10)===s.expiry;
 if(!s.strike||!Object.hasOwn(u.settlement,s.expiry)||BigInt(u.settlement[s.expiry])<=at)return false;
 const rows=listedSeries(u,s.expiry,s.strike,at).filter(x=>x.strike===s.strike);
 return rows.length===2&&rows.every(x=>x.lot===BigInt(s.lot))&&new Set(rows.map(x=>x.key)).size===2&&
    rows.some(x=>x.right===s.side&&x.key===s.key&&x.tick===s.tick)&&rows.some(x=>x.right===(s.side==='CE'?'PE':'CE'));
}
// One host catalog per venue and underlying. A replacement can arrive late.
// Once seen and effective it supersedes the old master, even if unusable.
export function selectMaster(catalog:Revision[],market:Identity,at:bigint){
 const eligible=catalog.filter(r=>r.available<=at&&r.validFrom<=at&&
   r.series.some(u=>u.segment===market.segment&&u.underlying===market.underlying))
   .sort((a,b)=>a.validFrom===b.validFrom?Number(b.available-a.available):Number(b.validFrom-a.validFrom));
 const [revision,other]=eligible;
 check(revision&&at<revision.validUntil&&(!other||revision.validFrom!==other.validFrom||revision.available!==other.available),'missing, expired or ambiguous revision');
 const [first]=revision.series;
 check(first.master&&first.calendar&&revision.series.every(u=>u.underlying===market.underlying&&u.segment===market.segment&&
   u.day===first.day&&u.calendar===first.calendar&&u.master===first.master&&u.open===first.open&&u.close===first.close&&
   new Date(Number(BigInt(u.open)/1000000n)+19800000).toISOString().slice(0,10)===u.day),'mixed dated master');
 const active=activeFutures(revision.series,first,at),s=market.selection;
 const choices=s&&(s.side===undefined||market.segment==='MCX_COMM')?active.filter(u=>selectedSeries(u,s,at)):active.slice(0,1);
 const [current]=choices;
 check(current,'no active future');
 check(choices.length===1&&(!s||selectedSeries(current,s,at)),'unlinked or ambiguous selection');
 return {revision,current,next:active.slice(active.indexOf(current)+1)};
}

export type NativeSelection={fresh:boolean;generation?:number;epoch?:number;instrument?:{symbol:string;exchange_segment:string;security_id:string;tick_size:number;
 expiry?:string;lot_size?:number;side?:string;strike?:number}};
// Take the passive chart host's fresh identity. Never call ORB selection or infer
// a derivative ID from its display name. The catalog owns the underlying link.
export function resolveRelated(catalog:Revision[],source:NativeSelection,at:bigint){
 const i=source.instrument;
 check(source.fresh===true&&i&&typeof i.security_id==='string'&&/^[1-9]\d{0,14}$/.test(i.security_id)&&
   typeof i.symbol==='string'&&i.symbol&&Number.isFinite(i.tick_size)&&i.tick_size>0,'fresh selection required');
 const seg=i.exchange_segment,key=seg+':'+i.security_id;
 const cash=seg==='IDX_I'||seg==='NSE_EQ'||seg==='BSE_EQ';
 const side=i.side==='CALL'||i.side==='CE'?'CE':i.side==='PUT'||i.side==='PE'?'PE':undefined;
 check(cash?!i.side&&!i.expiry&&i.strike==null:
   ['NSE_FNO','BSE_FNO','MCX_COMM'].includes(seg)&&i.expiry&&i.lot_size&&(!i.side||side),'invalid chart identity');
 const selection:Selection|undefined=cash?undefined:{key,tick:i.tick_size,lot:i.lot_size!,expiry:i.expiry!,side,strike:i.strike};
 const matches=[];
 for(const segment of seg==='IDX_I'?['NSE_FNO','BSE_FNO']:[seg.replace('_EQ','_FNO')]){
   const market={segment,underlying:i.symbol,selection};
   if(!catalog.some(r=>r.available<=at&&r.validFrom<=at&&r.series.some(u=>u.segment===segment&&u.underlying===i.symbol)))continue;
   const target=selectMaster(catalog,market,at),u=target.current;
   if(segment!=='MCX_COMM'){
     check(typeof u.spotKey==='string'&&new RegExp('^(?:'+segment.slice(0,3)+'_EQ|IDX_I):[1-9][0-9]{0,14}$').test(u.spotKey)&&
        Number.isFinite(u.spotTick)&&u.spotTick!>0,'unverified spot binding');
     if(cash&&(key!==u.spotKey||i.tick_size!==u.spotTick))continue;
   }
   matches.push({...target,selection});
 }
 check(matches.length===1,'missing or ambiguous market');
 return matches[0];
}

// The pin must arrive through the trusted host, never from the document itself.
export async function verifiedCopy(raw:string,pin:string){
 check(/^[a-f0-9]{64}$/.test(pin),'missing source pin');
 const hash=await digest(raw);
 check(hash===pin,'source digest mismatch');
 return JSON.parse(raw) as Record<string,unknown>;
}
async function digest(raw:string){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}

export type Commodity={futureBook?:Event;lastTrades?:Record<string,LatestTrade[]>;books?:readonly Event[];u:Universe;expiry:string;future:Frame['future'];at:bigint;reply:ChainReply;stamp:Stamp;
 ivUnit:'percent'|'decimal';rate:number;unit:string;contractSize:number;quotationSize:number};
// A single series is bound to the futures contract declared by its master.
// The relay supplies IV, so bid/ask mid is for audit only, never an execution.
export function mcxSnapshot(d:Commodity){
 const {u,expiry,future:f,at,stamp,rate,unit,contractSize,quotationSize}=d;
 const end=BigInt(u.settlement[expiry]),factor=contractSize/quotationSize;
 check(u.segment==='MCX_COMM'&&u.futureKey===f.key&&f.key.startsWith(u.segment+':')&&
   end<=BigInt(u.futureEnd)&&u.oiUnit==='contracts'&&u.unitSource.trim()&&unit.trim()&&
   [factor,contractSize,quotationSize].every(x=>Number.isSafeInteger(x)&&x>0)&&Number.isFinite(rate),'future or unit mismatch');
 const onTick=(p:number,t:number)=>p>0&&t>0&&Number.isSafeInteger(Math.round(p/t))&&Math.abs(p/t-Math.round(p/t))<1e-6;
 const fresh=(time:string,max:string)=>BigInt(time)>=BigInt(u.open)&&BigInt(time)<=at&&at-BigInt(time)<=BigInt(max);
 check(onTick(f.price,u.futureTick)&&BigInt(f.observed)<=BigInt(f.available)&&BigInt(f.available)<=at&&
   fresh(f.observed,u.maxQuoteAge)&&fresh(stamp.observed,u.maxQuoteAge)&&fresh(stamp.oiObserved,u.maxOiAge)&&
   BigInt(stamp.available)<=at,'stale or future MCX input');
 const series=listedSeries(u,expiry,f.price,at);
 check(new Set(series.map(s=>s.key)).size===series.length&&series.every(s=>s.key.startsWith(u.segment+':')&&
   s.key!==f.key&&(s.right==='CE'||s.right==='PE')),'ambiguous MCX series');
 const quotes=chainQuotes(u,expiry,d.reply,stamp,d.ivUnit);
 const time=Number(end-at)/31536000000000000,ms=Number(at/1000000n);
 const ist=(n:bigint)=>new Date(Number(n/1000000n)+19800000).toISOString();
 let oi=0,used=0;
 const depth=new Map((d.books??[]).map(b=>[b.key,b]));
 check(depth.size===(d.books?.length??0),'duplicate option depth');
 const audit=series.map(({key,right,strike,tick},i)=>{
   const q=quotes[i],contracts=Number(q.oi),units=contracts*factor;
   oi+=contracts;
   check(q.key===key&&Number.isSafeInteger(oi*factor)&&q.bid&&q.ask&&q.bid<q.ask&&onTick(q.bid,tick)&&onTick(q.ask,tick)&&q.iv&&q.iv>0,'invalid MCX leg');
   const iv=contracts?q.iv:null,price=(q.bid+q.ask)/2;
   const gex=iv===null?null:black76(f.price,strike,iv,time,right,rate).gamma*f.price*f.price*.01*units*(right==='CE'?1:-1);
   check(gex===null||Number.isFinite(gex),'invalid exposure');
   used+=contracts;
   const b=depth.get(key);
   let last='Unknown',book;
   if(b){
     depth.delete(key);
     check([b.firstReceipt,b.received].every(t=>(typeof t==='bigint'||typeof t==='string')&&/^[1-9]\d{0,18}$/.test(String(t))),'invalid book receipt');
     const receipt=BigInt(b.received);
     check(b.tick===tick&&receipt===BigInt(b.firstReceipt)&&fresh(String(receipt),u.maxQuoteAge)&&
       b.bids[0]?.[0]===ticks(q.bid,tick)&&b.asks[0]?.[0]===ticks(q.ask,tick),'unmatched MCX depth');
     const side=(rows:Row[],dir:number)=>{
       check(rows.length<=5,'invalid MCX depth');
       return rows.map(([px,size,n],j):[number,number]=>{
         check(Number.isSafeInteger(px)&&px>0&&Number.isSafeInteger(size)&&size>0&&size<=0xffffffff&&
           Number.isSafeInteger(n)&&n>=0&&n<=65535&&(!j||dir*(px-rows[j-1][0])>0),'invalid MCX level');
         return [px*tick,size];
       });
     };
     const seconds=tradeClock({...b,received:receipt});
     if(seconds){
       const time=ist(BigInt(seconds)*1000000000n);
       last=time.slice(0,10)===u.day?time.slice(11,23):time.slice(0,23).replace('T',' ');
     }
     book={received:String(receipt),lastTradeSeconds:seconds,bids:side(b.bids,-1),asks:side(b.asks,1)};
   }
   return {key,right,strike,contracts,units,price,iv,gex,last,book,reason:contracts?'quoted IV':'no OI'};
 });
 check(!depth.size,'unrelated MCX depth');
 const legs=audit.flatMap(x=>x.iv===null?[]:[{...x,expiry,time,iv:x.iv}]);
 const levels=legs.some(l=>l.right==='CE')&&legs.some(l=>l.right==='PE')?summarizeFuture(u.underlying,u.master,ms,f.price,rate,legs):null;
 return {symbol:u.underlying,unit,unitSource:u.unitSource,rate,at:ms,source:u.master,factor,age:Number(u.maxQuoteAge)/1e9,
   series:[{expiry,future:f.key,price:f.price,clock:ist(end).slice(11,16),coverage:oi?used/oi:0,used,oi,audit,levels}]};
}

export function mcxBoard(slices:Commodity[]){
 check(slices.length&&new Set(slices.map(s=>s.expiry)).size===slices.length,'empty or repeated expiry');
 const [first,...more]=slices.map(mcxSnapshot);
 for(const x of more){
   check(x.symbol===first.symbol&&x.source===first.source&&x.unitSource===first.unitSource&&x.unit===first.unit&&x.factor===first.factor&&
     x.rate===first.rate&&x.at===first.at&&x.age===first.age&&x.series[0].future===first.series[0].future&&
     x.series[0].price===first.series[0].price,'mixed MCX board');
   first.series.push(...x.series);
 }
 return first;
}

type Slice=Parameters<RelaySession['publish']>[0];
const encode=(v:unknown)=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x);
// Emit the same NDJSON contract consumed by ONE-CHART. Keep only the latest
// line here. The authorized host owns retention and the independent launch pin.
import {optionPrints,depthLifetime,type LatestTrade} from './gex-mcx.ts';
export type {LatestTrade};
// Each packet observes only the latest trade. Volume is an update watermark,
// never an execution size. Reset observations on gaps, switches or counter resets.
export class LastTradeWindow{
 private values=new Map<string,LatestTrade[]>();
 push(e:Event){
   if(e.volume===undefined)return;
   const list=this.values.get(e.key)??[],prev=list.at(-1);
   if(prev&&e.volume<prev.volume){this.values.delete(e.key);return;}
   if(!e.lastQuantity||!e.lastTicks||!e.lastTradeSeconds||e.volume<e.lastQuantity||e.volume===prev?.volume)return;
   const at=e.lastTradeSeconds*1000,received=Number(e.received/1000000n);
   if(at>received||received-at>depthLifetime||prev&&(at<prev.at||received<prev.received))return;
   list.push({at,price:e.lastTicks*e.tick,quantity:e.lastQuantity,received,volume:e.volume});
   if(list.length>128)list.shift();
   this.values.set(e.key,list);
 }
 snapshot(at:bigint):Record<string,LatestTrade[]>{
   const ms=Number(at/1000000n),result:Record<string,LatestTrade[]>={};
   for(const [key,list] of this.values){
     const fresh=list.filter(t=>ms>=t.received&&ms-t.at<=depthLifetime);
     if(fresh.length)result[key]=fresh;
   }
   return result;
 }
}
type Executions=Record<string,unknown>;
export class ChartPublisher{
 private policy:Promise<string>;
 private cursors:Map<string,{ordinal:number;at:bigint}>;
 private busy=false;
 private u:Universe;
 constructor(u:Universe,cursors=new Map<string,{ordinal:number;at:bigint}>()){
   this.u=u;this.policy=digest(encode(u));this.cursors=cursors;
 }
 async write(frame:Slice,result:ReturnType<RelaySession['publish']>,executions?:Executions,current=()=>true){
   const {levels:l,metrics:m}=result,u=this.u,at=BigInt(frame.asOf);
   check(!this.busy&&at>0n&&l.asOf===frame.asOf&&l.underlying===u.underlying&&l.master===u.master&&
     l.segment===u.segment&&m.futureKey===u.futureKey&&m.capture===(u.capture??null),'publication identity or order');
   this.busy=true;
   try{
     let packet:unknown=result;
     if(executions!==undefined){
       check(executions&&typeof executions==='object'&&!Array.isArray(executions),'invalid executions');
       const legs=new Map(m.options.map(o=>[o.key,o])),now=Number(at/1000000n);
       const prints=Object.fromEntries(Object.entries(executions).map(([key,items])=>{
         const leg=legs.get(key);
         check(leg&&BigInt(leg.settlement)>at,'unlisted or expired execution');
         return [key,optionPrints(items,key,leg.tick,now,now)];
       }));
       packet={...result,metrics:{...m,optionPrints:prints}};
     }
     const body=encode(packet),policyHash=await this.policy;
     const inputHash=await digest(encode([policyHash,frame.id,frame.asOf,frame.sequence,body]));
     const prior=this.cursors.get(policyHash);
     check(current()&&(!prior||at>prior.at),'publication revoked or out of order');
     const ordinal=(prior?.ordinal??0)+1;
     const line=encode({schema:'india-session-v1',policyHash,inputHash,ordinal,asOf:String(at),
       underlying:u.underlying,status:'RESEARCH',...JSON.parse(body)});
     this.cursors.set(policyHash,{ordinal,at});
     return line;
   }finally{this.busy=false;}
 }
}

export type Binding={independentMcx?:boolean;feeds:Feed[];underlying:Feed;ivUnit:Commodity['ivUnit'];commodity?:Pick<Commodity,'rate'|'unit'|'contractSize'|'quotationSize'>};
type Host=({market:Identity;follow?:never}|{follow:()=>NativeSelection;market?:never})&{port:RelayPort;policy:Policy;catalog:()=>Revision[];bind:(u:Universe)=>Binding};
export class DatedRelay{
 private host:Host;
 private enabled:boolean;
 private key='';
 private client?:RelayClient;
 private last=0n;
 private session?:RelaySession;
 private publisher?:ChartPublisher;
 private cursors=new Map<string,{ordinal:number;at:bigint}>();
 private sourceKey='';
 private sourceMatches(){
   const state=this.host.follow?.();
   return !this.host.follow||!!state?.fresh&&this.sourceKey===encode([state.epoch,state.generation,state.instrument]);
 }
 private trades=new LastTradeWindow();
 private futureBook?:Event;
 private optionBooks=new Map<string,Event>();
 private commodity=new Map<string,Commodity>();
 private dates:string[]=[];
 private cursor=0;
 private generation=0;
 private locked=false;
 constructor(host:Host,enabled=false){this.host=host;this.enabled=enabled===true;}
 get state(){return this.locked?'locked':this.client?.health.state??'disabled';}
 private clear(){
   this.generation++;this.client?.stop();this.client=undefined;this.key='';this.session=undefined;
   this.binding=undefined;this.forward=undefined;this.dates=[];this.sourceKey='';
   this.publisher=undefined;this.futureBook=undefined;this.trades=new LastTradeWindow();this.optionBooks.clear();this.commodity.clear();this.cursor=0;
 }
 stop(){this.enabled=false;this.clear();}
 async poll(at:bigint,refresh=true){
   if(!this.enabled||this.locked)return;
   const h=this.host;
   if(this.client?.health.state==='locked'||!h.port.authorize()){this.locked=true;this.clear();return;}
   try{
     check(at>=this.last,'clock regression');this.last=at;
     const catalog=h.catalog(),source=h.follow?.();
     const sourceKey=source?encode([source.epoch,source.generation,source.instrument]):'';
     const {current:u,revision,selection}=source?resolveRelated(catalog,source,at):
       {...selectMaster(catalog,h.market!,at),selection:h.market!.selection};
     const dates=Object.keys(u.settlement).filter(d=>BigInt(u.settlement[d])>at).sort();
     check(dates.length,'expired universe');
     const key=encode([revision.validFrom,revision.available,u.master,u.day,u.calendar,u.segment,u.underlying,u.futureKey,u.capture,u.spotKey,u.spotTick,dates,selection,sourceKey]);
     if(key!==this.key){
       this.clear();
       const b=h.bind(u),mcx=u.segment==='MCX_COMM',feed=b.underlying;
       check(b.feeds.some(x=>x.key===u.futureKey&&x.tick===u.futureTick)&&b.feeds.some(x=>x.key===feed.key&&x.tick===feed.tick),'missing subscription');
       check(!mcx||(b.commodity||b.independentMcx&&h.follow)&&feed.key===u.futureKey&&dates.every(d=>BigInt(u.settlement[d])<=BigInt(u.futureEnd)),'MCX future expires before series');
       check(!h.follow||mcx||feed.key===u.spotKey&&feed.tick===u.spotTick,'unlinked cash feed');
       const session=mcx?undefined:new RelaySession(u,feed);
       this.binding=b;this.session=session;this.publisher=session?new ChartPublisher(u,this.cursors):undefined;
       this.sourceKey=sourceKey;
       this.client=new RelayClient(h.port,b.feeds,h.policy,e=>{
         if(e.key!==u.futureKey&&e.key!==u.spotKey)this.trades.push(e);
         if(session)session.update(e);
         else if(e.key!==u.futureKey&&e.lastQuantity!==undefined&&(!e.bids.length||!e.asks.length)){
           this.optionBooks.delete(e.key);
         }else if(e.key!==u.futureKey&&e.bids.length&&e.asks.length){
           const prior=this.optionBooks.get(e.key);
           tradeClock(e,prior);
           check(!prior||prior.received<=e.received,'option depth regression');
           this.optionBooks.set(e.key,e);
         }else if(e.key===u.futureKey&&e.previousCloseTicks===undefined){
           check(e.lastTicks&&e.lastTradeSeconds,'unpriced future');
           check(!this.forward||BigInt(e.lastTradeSeconds)*1000000000n>=BigInt(this.forward.observed)&&e.received>=BigInt(this.forward.available),'future regression');
           this.futureBook=e;
           this.forward={key:e.key,price:e.lastTicks*e.tick,available:String(e.received),observed:String(BigInt(e.lastTradeSeconds)*1000000000n)};
         }
       },()=>{this.generation++;session?.invalidate();this.forward=undefined;this.futureBook=undefined;this.trades=new LastTradeWindow();this.optionBooks.clear();this.commodity.clear();this.cursor=0;},true);
       this.key=key;this.dates=dates;
     }
     const c=this.client!,b=this.binding!,expiry=dates[this.cursor%dates.length];
     c.poll();
     if(!refresh||!this.session&&!this.forward)return;
     const ok=await c.optionChain({UnderlyingScrip:b.underlying.id,UnderlyingSeg:b.underlying.name,Expiry:expiry},(reply,stamp)=>{
       if(c!==this.client)return;
       if(this.session)this.session.chain(expiry,reply,stamp,b.ivUnit);
       else {
         const old=this.commodity.get(expiry);
         check(!old||BigInt(stamp.observed)>BigInt(old.stamp.observed)&&BigInt(stamp.oiObserved)>=BigInt(old.stamp.oiObserved),'MCX chain regression');
         this.commodity.set(expiry,{...b.commodity!,u,at,expiry,reply,stamp,future:this.forward!,ivUnit:b.ivUnit});
       }
     });
     if(c===this.client&&!this.sourceMatches()){this.clear();return;}
     if(ok&&c===this.client)this.cursor++;
   }catch(e){this.clear();throw e;}
 }
 private binding?:Binding;
 private forward?:Frame['future'];
 async publish(frame:Slice,executions?:Executions,linked?:NativeSelection&{generation:number}){
   const lastTrades=this.trades.snapshot(this.last);
   const version=this.generation;
   check(this.client?.health.state==='streaming'&&this.host.port.authorize()&&BigInt(frame.asOf)===this.last&&this.sourceMatches(),'closed relay or clock');
   if(!this.session){
     check(executions===undefined,'MCX executions require matched depth handoff');
     check(this.forward&&this.dates.every(d=>this.commodity.has(d)),'incomplete futures series');
     const data=this.dates.map(d=>{
       const slice=this.commodity.get(d)!;
       const books=slice.u.contracts.flatMap(({extension:x})=>{
         const b=this.optionBooks.get(x.key);
         return x.expiry===d&&b&&this.last-b.firstReceipt<=BigInt(slice.u.maxQuoteAge)?[b]:[];
       });
       return {...slice,at:this.last,future:this.forward!,books,...(linked?{futureBook:this.futureBook,lastTrades}:{})};
     });
     if(linked){
       const {linkedCommodity}=await import('./gex-provider-mcx.ts');
       check(version===this.generation&&this.sourceMatches()&&this.host.port.authorize()&&
          encode(linked)===encode(this.host.follow?.()),'source changed');
       return encode(linkedCommodity(data,linked));
     }
     check(!this.binding?.independentMcx,'independent MCX requires matched handoff');
     mcxBoard(data);return encode({schema:'mcx-relay-v1',data});
   }
   check(this.session&&this.publisher,'no synchronized market');
   const result=this.session.publish(frame,linked);
   const packet=linked?{...result,metrics:{...result.metrics,lastTrades,chainClock:'local-receipt',
     providerSelection:{generation:linked.generation,epoch:linked.epoch,key:linked.instrument!.exchange_segment+':'+linked.instrument!.security_id}}}:result;
   return this.publisher.write(frame,packet,executions,
     ()=>version===this.generation&&this.host.port.authorize()&&this.sourceMatches());
 }
}


import {classifiedTape,reconcileCharges,type DecisionEvidence,type SourceAudit} from './gex-paper.ts';
type Proof={audit:SourceAudit;record:DecisionEvidence;first:string;last:string;classification:string;available:string;
 receipt:{key:string;quantity:number;unit:string;entryPaise:number;exitPaise:number;available:string}};
// Read-only host handoff. The caller keeps the source pin in a separate registry.
// Fees are a dated reference for this exact size and series, never a fill promise.
export async function publicationCopy(report:string,source?:{raw:string;pin:string},futureTick?:number){
 check(report.length>0&&report.length<=128*1024*1024,'invalid report size');
 const r=JSON.parse(report.trimEnd().slice(report.trimEnd().lastIndexOf('\n')+1));
 const kind=r.schema==='mcx-relay-v1'?'mcx':'session';
 check(kind==='mcx'||r.schema==='india-session-v1','publication schema');
 let evidence:DecisionEvidence|undefined;
 if(source){
   check(kind==='session'&&r.status==='RESEARCH'&&source.raw.length<=8*1024*1024,'invalid evidence scope');
   const p=await verifiedCopy(source.raw,source.pin) as unknown as Proof;
   const e=p.record,t=e.tape,b=p.receipt,c=e.execution,m=r.metrics;
   const known=(s:string)=>typeof s==='string'&&/^[1-9]\d{0,18}$/.test(s)&&BigInt(s)<=BigInt(r.asOf);
   check(t&&c&&known(p.available)&&e.asOf===r.asOf&&e.inputHash===r.inputHash&&e.capture===m.capture&&e.dataset===m.capture&&
     e.futureKey===m.futureKey&&p.classification==='venue-side'&&t.source.trim()&&t.through===e.asOf&&
     BigInt(t.start)>=BigInt(m.sessionOpen)&&t.trades.length&&t.trades[0].sequence===p.first&&
     t.trades.at(-1)?.sequence===p.last&&futureTick&&(!m.depthGroup||futureTick===m.depthGroup.clock.futureTick),'unbound trade source');
   const tape=classifiedTape(t.trades,e.futureKey,BigInt(t.start),BigInt(e.asOf),futureTick);
   check(BigInt(tape.count)===BigInt(p.last)-BigInt(p.first)+1n,'incomplete source range');
   const matches=m.options.filter((o:{key:string})=>o.key===b.key);
   check(c.source.trim()&&known(b.available)&&known(c.validFrom)&&BigInt(c.validUntil)>=BigInt(e.asOf)&&
     matches.length===1&&c.unit===b.unit&&['units','lots'].includes(c.unit)&&Number.isSafeInteger(c.lots)&&c.lots>0&&
     b.quantity===c.lots*(c.unit==='lots'?1:matches[0].lot)&&Number.isSafeInteger(b.quantity)&&b.quantity>0&&
     [b.entryPaise,b.exitPaise].every(x=>Number.isSafeInteger(x)&&x>=0)&&
     c.costs.entryFixed===b.entryPaise/100&&c.costs.exitFixed===b.exitPaise/100,'broker reference mismatch');
   reconcileCharges(p.audit,c.costs.entryFixed,c.costs.exitFixed);
   evidence={...e,audit:p.audit,execution:{...c,key:b.key}};
 }
 const body=encode({schema:'gex-publication-v1',kind,report,evidence});
 check(new TextEncoder().encode(body).length<=128*1024*1024,'oversized publication');
 return {body,pin:await digest(body)};
}
