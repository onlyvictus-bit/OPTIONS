// Independent Full snapshots for display only. No projection, sequence or execution claims.
import {listedSeries,resolveRelated,type Event,type NativeSelection} from './gex-dhan.ts';
import {depthLifetime,quoteLadder} from './gex-mcx.ts';
import type {Universe} from './gex-session.ts';

type Expected={asOf:string;open:string;maxAge:string;expiry:string;strike:number;
 legs:readonly {key:string;tick:number}[]};
function check(ok:unknown):asserts ok{if(!ok)throw Error('Invalid Full quote group');}
function ns(value:unknown){
 check(typeof value==='string'&&/^[1-9]\d{0,18}$/.test(value));
 return BigInt(value);
}
// A publication pin protects transport. Recheck each leg against the chart's
// own chain and derive expiry from the oldest actual receipt on every read.
export function readProviderBooks(raw:unknown,expected:Expected){
 const x=raw as {expiry:unknown;strike:unknown;books:unknown};
 const {legs,expiry,strike}=expected;
 check(x&&x.expiry===expiry&&x.strike===strike&&Number.isFinite(strike)&&strike>0&&
   legs.length===3&&new Set(legs.map(l=>l.key)).size===3&&Array.isArray(x.books)&&x.books.length===3);
 const at=ns(expected.asOf),start=ns(expected.open),age=ns(expected.maxAge),cap=BigInt(depthLifetime)*1000000n;
 let oldest=at;
 const books=x.books.map((entry:unknown,index)=>{
   const b=entry as {key:unknown;tick:unknown;received:unknown;last:number|null;bids:unknown;asks:unknown};
   const {key,tick}=legs[index];
   check(b&&b.key===key&&b.tick===tick&&Number.isFinite(tick)&&tick>0);
   const received=ns(b.received);
   check(start<=received&&received<=at&&(b.last===null||Number.isSafeInteger(b.last)&&b.last>0&&b.last%1000===0&&BigInt(b.last)*1000000n<=received));
   if(received<oldest)oldest=received;
   const bids=quoteLadder(b.bids,-1,tick),asks=quoteLadder(b.asks,1,tick);
   check(bids.length&&asks.length&&bids[0][0]<asks[0][0]);
   return {key,tick,received:String(received),last:b.last,bids,asks};
 });
 const validUntil=oldest+(age<cap?age:cap);
 check(at<=validUntil);
 return {expiry,strike,books,validUntil:String(validUntil)};
}

export function providerBooks(u:Universe,events:ReadonlyMap<string,Event>,at:bigint,source:NativeSelection,spot:number){
 if(!events.has(u.futureKey)||!['NSE_FNO','BSE_FNO'].includes(u.segment))return;
 try{
   // Reuse the dated key, side, tick and lot checks for a selected derivative.
   const {selection}=resolveRelated([{available:BigInt(u.open),validFrom:BigInt(u.open),validUntil:BigInt(u.close),series:[u]}],source,at);
   const expiry=selection?.side?selection.expiry:Object.keys(u.settlement).filter(d=>BigInt(u.settlement[d])>at).sort()[0];
   const rows=listedSeries(u,expiry,selection?.strike??spot,at).filter(o=>o.offset===0);
   const ce=rows.find(o=>o.right==='CE'),pe=rows.find(o=>o.right==='PE');
   if(!ce||!pe||ce.strike!==pe.strike||ce.lot!==pe.lot)return;
   const strike=ce.strike,legs=[{key:u.futureKey,tick:u.futureTick},ce,pe];
   const books=legs.map(({key,tick})=>{
     const e=events.get(key);
     // Only Full has both fields, even when the exchange reports zero.
     check(e&&e.key===key&&e.tick===tick&&e.firstReceipt===e.received&&
       e.lastQuantity!==undefined&&e.volume!==undefined&&!e.side&&e.previousCloseTicks===undefined);
     const prices=(rows:Event['bids'])=>rows.map(([ticks,size])=>[ticks*tick,size]);
     return {key,tick,received:String(e.received),last:e.lastTradeSeconds===undefined?null:e.lastTradeSeconds*1000,
       bids:prices(e.bids),asks:prices(e.asks)};
   });
   return readProviderBooks({expiry,strike,books},{expiry,strike,legs,open:u.open,maxAge:u.maxQuoteAge,asOf:String(at)});
 }catch{
   // One missing or invalid leg suppresses the entire optional display group.
   return;
 }
}
