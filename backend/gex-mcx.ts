import {quantityBurst} from '../src/app/cvd/burst.ts';
import {classifiedTape,compareExecution,reconcileCharges,premiumOrderCharges,estimateDhanRoundTrip,type DhanTariff} from './gex-paper.ts';
import {gammaGexScore,type GammaGexOption} from './gex-study.ts';
import {maxPain,black76,impliedVolatility,summarizeFuture} from './gex.ts';

type Row={Symbol:string;Unit:string;InstrumentName:string;ExpiryDate:string;OptionType:string;StrikePrice:number;
  OpenInterest:number;Volume:number;LTTValue:string;LTP:number;UnderlineContract:string;UnderlineValue:number};
type Policy={schema:string;symbol:string;unit:string;asOf:string;sourceSha256:string;count:number;oiUnit:string;
  contractSize:number;quotationSize:number;maxAgeSeconds:number;expiryTimes:Record<string,string>;rate:number};
function check(ok:unknown,msg:string):asserts ok {if(!ok)throw Error('MCX · '+msg);}
function date(s:string){
 const m=/^(\d{2})([A-Z]{3})(\d{4})$/.exec(s);
 check(m,'invalid expiry');
 const month='JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ').indexOf(m[2])+1;
 const iso=m[3]+'-'+String(month).padStart(2,'0')+'-'+m[1];
 check(month>0&&Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().startsWith(iso),'invalid date');
 return iso;
}
function fresh(r:Row,at:number,age:number){
 if(!r.LTTValue||!r.Volume||!r.LTP)return false;
 check(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(r.LTTValue),'trade time');
 const t=Date.parse(r.LTTValue.replace(' ','T')+'+05:30');
 check(Number.isFinite(t)&&t<=at&&new Date(t+19800000).toISOString().slice(0,19)===r.LTTValue.replace(' ','T'),'invalid or future trade');
 return at-t<=age*1000;
}
// A market-watch capture has last trades, not simultaneous executable quotes.
// Keep each option expiry on its declared future. Do not build equity spot or depth events.
export function mcxArchive(raw:string){
 const {policy:p,rows}=JSON.parse(raw) as {policy:Policy;rows:Row[]};
 check(p?.schema==='mcx-watch-v1'&&Array.isArray(rows)&&rows.length===p.count&&rows.length>0&&rows.length<=50000,'archive count');
 const match=/^\/Date\((\d{13})\)\/$/.exec(p.asOf);
 check(match&&/^[a-f0-9]{64}$/.test(p.sourceSha256)&&typeof p.symbol==='string'&&p.symbol.trim()&&typeof p.unit==='string'&&p.unit.trim(),'identity');
 const at=Number(match[1]),factor=p.contractSize/p.quotationSize;
 check([p.contractSize,p.quotationSize,factor,p.maxAgeSeconds].every(n=>Number.isFinite(n)&&n>0)&&p.maxAgeSeconds<=86400&&
  Number.isFinite(p.rate)&&Math.abs(p.rate)<=1&&p.oiUnit==='contracts'&&Number(p.unit.split(' ')[0])===p.quotationSize,'quantity, age or rate');
 const futures=new Map<string,Row>(),groups=new Map<string,Row[]>(),seen=new Set<string>();
 for(const r of rows){
  check(r.Symbol===p.symbol&&r.Unit===p.unit&&[r.Volume,r.OpenInterest].every(n=>Number.isSafeInteger(n)&&n>=0)&&
   Number.isFinite(r.LTP)&&r.LTP>=0,'mixed identity or invalid size');
  date(r.ExpiryDate);
  if(r.InstrumentName==='FUTCOM'){
   check(!futures.has(r.ExpiryDate),'duplicate future');futures.set(r.ExpiryDate,r);continue;
  }
  check(r.InstrumentName==='OPTFUT'&&(r.OptionType==='CE'||r.OptionType==='PE')&&Number.isFinite(r.StrikePrice)&&r.StrikePrice>0,'option');
  const key=[r.ExpiryDate,r.OptionType,r.StrikePrice].join('/');
  check(!seen.has(key),'duplicate option');seen.add(key);
  const group=groups.get(r.ExpiryDate)??[];group.push(r);groups.set(r.ExpiryDate,group);
 }
 check(groups.size>0&&groups.size<=100,'expiry count');
 const series=[...groups].sort(([a],[b])=>date(a).localeCompare(date(b))).map(([expiry,items])=>{
  const future=items[0].UnderlineContract,f=futures.get(future),clock=p.expiryTimes[expiry];
  check(f&&date(future)>=date(expiry)&&items.every(o=>o.UnderlineContract===future&&o.UnderlineValue===f.LTP),'future mismatch');
  check(/^([01]\d|2[0-3]):[0-5]\d$/.test(clock),'missing expiry clock');
  const end=Date.parse(date(expiry)+'T'+clock+':00+05:30'),time=(end-at)/31536000000;
  check(time>0,'expired');
  const ok=fresh(f,at,p.maxAgeSeconds);
  let oi=0,used=0;
  const audit=items.map(o=>{
   const right=o.OptionType==='CE'?'CE' as const:'PE' as const,strike=o.StrikePrice;
   oi+=o.OpenInterest;check(Number.isSafeInteger(oi)&&Number.isSafeInteger(oi*factor),'unsafe quoted units');
   const price=o.LTP,contracts=o.OpenInterest,valid=fresh(o,at,p.maxAgeSeconds);
   const iv=ok&&valid&&contracts?impliedVolatility(price,f.LTP,strike,time,right,p.rate,p.rate):null;
   if(iv!==null)used+=contracts;
   const units=contracts*factor;
   const gex=iv===null?null:black76(f.LTP,strike,iv,time,right,p.rate).gamma*f.LTP*f.LTP*.01*units*(right==='CE'?1:-1);
   return {right,strike,contracts,units,price,iv,gex,last:o.LTTValue,reason:!contracts?'no OI':!ok?'future unavailable':!valid?'no recent trade':iv===null?'IV unavailable':'used'};
  });
  const legs=audit.flatMap(a=>a.iv===null?[]:[{...a,iv:a.iv,key:expiry+a.right+a.strike,expiry:date(expiry),time}]);
  const coverage=oi?used/oi:0;
  const supported=coverage>=.8&&legs.some(l=>l.right==='CE')&&legs.some(l=>l.right==='PE');
  const levels=supported?summarizeFuture(p.symbol,p.sourceSha256,at,f.LTP,p.rate,legs):null;
  return {expiry:date(expiry),future:date(future),price:f.LTP,clock,coverage,used,oi,audit,levels};
 });
 return {symbol:p.symbol,unit:p.unit,rate:p.rate,at,source:p.sourceSha256,factor,age:p.maxAgeSeconds,series};
}

/** A single archived option-chain response. The request supplies identity when MCX leaves it blank.
 * Verify the exact response bytes. The supplied request metadata is not a digital signature. */
export async function mcxTopOfBook(text:string){
 const e=JSON.parse(text);
 check(e.schema==='mcx-chain-l1-v1'&&typeof e.raw==='string'&&typeof e.url==='string','chain envelope');
 const url=new URL(e.url),params=url.searchParams;
 const symbol=params.get('Symbol'),code=params.get('Expiry');
 check(url.origin==='https://www.mcxindia.com'&&url.pathname==='/GetOptionChain'&&
   ['Symbol','Expiry','InstrumentType'].every(k=>params.getAll(k).length===1)&&
   params.get('InstrumentType')==='optfut'&&symbol&&/^[A-Z0-9_-]+$/.test(symbol)&&code,'chain request');
 const expiry=date(code);
 await verifyBody(e.raw,e.sourceSha256);
 const source=JSON.parse(e.raw);
 const millis=(v:unknown)=>{
   const m=typeof v==='string'&&/^\/Date\((\d{13})\)\/$/.exec(v);
   check(m,'chain timestamp');return Number(m[1]);
 };
 const at=millis(source.Summary.AsOn);
 check(typeof e.fetchedAt==='string'&&Date.parse(e.fetchedAt)>=at&&new Date(at+19800000).toISOString().slice(0,10)<=expiry,'chain clock');
 check(Array.isArray(source.Data)&&source.Data.length>0&&source.Data.length===source.Summary.Count,'chain count');
 const strikes=new Set<number>(),underlying=source.Data[0].UnderlyingValue;
 check(Number.isFinite(underlying)&&underlying>0,'underlying');
 const legs=source.Data.flatMap((row:Record<string,unknown>)=>{
   const strike=row.CE_StrikePrice;
   check(typeof strike==='number'&&Number.isFinite(strike)&&strike>0&&!strikes.has(strike)&&
     (row.PE_StrikePrice==null||row.PE_StrikePrice===strike)&&row.UnderlyingValue===underlying&&
     (row.Symbol==null||row.Symbol===symbol)&&(row.ExpiryDate==null||row.ExpiryDate===code),'chain identity');
   strikes.add(strike);
   return ['CE','PE'].map(side=>{
     const read=(key:string,whole=false)=>{
       const x=row[side+'_'+key];
       check(typeof x==='number'&&Number.isFinite(x)&&x>=0&&(!whole||Number.isSafeInteger(x)),'chain '+key);
       return x;
     };
     const bid=read('BidPrice'),ask=read('AskPrice'),bq=read('BidQty',true),aq=read('AskQty',true);
     const volume=read('Volume',true),ltp=read('LTP'),oi=read('OpenInterest',true);
     const last=volume&&ltp?millis(row[side+'_LTT']):null;
     check(last===null||last<=at,'future last trade');
     const both=bid>0&&ask>bid&&bq>0&&aq>0;
     return {strike,side,bid,ask,bq,aq,oi,last,volume,ltp,both,
       spread:both?ask-bid:null,imbalance:both?100*(bq-aq)/(bq+aq):null};
   });
 }) as {strike:number;side:string;bid:number;ask:number;bq:number;aq:number;oi:number;last:number|null;volume:number;ltp:number;both:boolean;spread:number|null;imbalance:number|null}[];
 return {symbol,expiry,at,underlying:Number(underlying),legs,source:String(e.sourceSha256)};
}

async function verifyBody(raw:string,hash:unknown){
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)));
 check(Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('')===hash,'response hash');
}

/** Reference data only. No inferred futures mapping, ticks converted to INR or executable prices. */
export async function contractDirectory(text:string){
 const e=JSON.parse(text);
 check(e?.schema==='dhan-contracts-v1'&&typeof e.raw==='string','directory envelope');
 await verifyBody(e.raw,e.sha256);
 const d=JSON.parse(e.raw);
 function iso(v:unknown):asserts v is string {
   check(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v),'contract date');
 }
 iso(d.day);
 check(typeof d.symbol==='string'&&d.symbol.trim()===d.symbol&&d.symbol.length>0&&d.symbol.length<=80&&
  ['NSE_FNO','BSE_FNO','MCX_COMM','NSE_CURRENCY','BSE_CURRENCY'].includes(d.segment)&&
  [d.source,d.revision].every(h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h)),'directory identity');
 check(Array.isArray(d.rows)&&d.rows.length>0&&d.rows.length<=100000,'directory size');
 const ids=new Set<string>(),keys=new Set<string>(),months=new Set<string>();
 let root='';
 const rows=(d.rows as unknown[]).map(r=>{
   check(Array.isArray(r)&&r.length===8&&r.every(x=>typeof x==='string'),'contract row');
   const [id,kind,expiry,side,strike,lot,tick,underlying]=r as string[];
   iso(expiry);
   check(expiry>=d.day&&/^[1-9]\d{0,9}$/.test(id)&&Number(id)<=4294967295&&!ids.has(id),'expired or duplicate ID');
   check(/^[1-9]\d*$/.test(underlying)&&(!root||root===underlying),'mixed underlying');
   root=underlying;ids.add(id);
   const option=/^OPT[A-Z]+$/.test(kind);
   check(option?['CE','PE'].includes(side):/^FUT[A-Z]+$/.test(kind)&&side==='XX','instrument type');
   check([lot,tick].every(v=>/^\d+(?:\.\d+)?$/.test(v)&&Number.isFinite(Number(v)))&&
     Number.isSafeInteger(Number(lot))&&Number(lot)>0&&Number(tick)>0&&(option?/^\d+(?:\.\d+)?$/.test(strike)&&Number.isFinite(Number(strike))&&Number(strike)>0:/^(?:0(?:\.0+)?|-0\.010*)$/.test(strike)),'contract terms');
   const key=[expiry,side,option?Number(strike):null].join('/');
   check(!keys.has(key),'ambiguous contract');keys.add(key);
   if(option)months.add(expiry);
   return {id,kind,expiry,side,strike,lot,tick,option};
 });
 check(months.size,'missing options');
 return {symbol:String(d.symbol),segment:String(d.segment),day:String(d.day),source:String(d.source),root,rows,months:[...months].sort()};
}

// A bridge receipt establishes observation time only. OI multipliers and fill sizes are unknown.
export const reportedExposureUnit='normalized per reported OI / 1% futures move';
export type CommoditySelection={symbol:string;future:string;expiry:string;strike:number;ce:string;pe:string;chainAt:number};
export const depthLifetime=15000;

// Quote snapshots have a shared receipt and independent last-trade clocks.
// A missing trade never inherits the receipt time or another contract's clock.
function quoteTradeClock(value:unknown,receipt:number){
 if(value==null||value===''||value==='01/01/1980 00:00:00')return null;
 const parts=typeof value==='string'&&/^(\d\d)\/(\d\d)\/(\d{4}) (\d\d:\d\d:\d\d)$/.exec(value);
 if(!parts)return null;
 const iso=parts[3]+'-'+parts[2]+'-'+parts[1]+'T'+parts[4];
 const t=Date.parse(iso+'+05:30');
 check(Number.isSafeInteger(t)&&new Date(t+19800000).toISOString().slice(0,19)===iso&&t<=receipt,'invalid quote trade time');
 return t;
}
// Both independent market inputs use identical execution identity and clock checks.
export function optionPrints(items:unknown,key:string,tick:number,received:number,now:number){
     check(Number.isSafeInteger(received)&&Number.isSafeInteger(now)&&received<=now&&
           Number.isFinite(tick)&&tick>0,'invalid execution clock or tick');
     check(Array.isArray(items)&&items.length<=128,'invalid execution window');
     const ids=new Set<string>();
     let prior=0;
     return items.map((item:unknown)=>{
       check(!!item&&typeof item==='object'&&Object.keys(item).sort().join(',')==='at,id,key,price,qty','invalid print fields');
       const {key:contract,id,at,price,qty}=item as {key:string;id:string;at:number;price:number;qty:number};
       check(contract===key&&typeof id==='string'&&/^[a-zA-Z0-9_.:-]{1,80}$/.test(id)&&!ids.has(id)&&
         Number.isSafeInteger(at)&&at>=prior&&at<=received&&now-at<=depthLifetime&&
         Number.isFinite(price)&&price>0&&Number.isSafeInteger(Math.round(price/tick))&&Math.abs(price/tick-Math.round(price/tick))<1e-6&&
         Number.isSafeInteger(qty)&&qty>0&&qty<=0xffffffff,'invalid or repeated option print');
       ids.add(id);prior=at;
       return {key,id,at,price,qty};
     }).slice(-8);
}
export function quoteLadder(side:unknown,dir:number,tick:number){
     check(Array.isArray(side)&&side.length<=5,'invalid quote depth');
     let previous=0;
     return side.map((item):[number,number]=>{
       check(Array.isArray(item)&&item.length===2,'bad level');
       const [px,size]=item;
       check(Number.isFinite(px)&&px>0&&Number.isSafeInteger(Math.round(px/tick))&&
         Math.abs(px/tick-Math.round(px/tick))<1e-6&&(!previous||(px-previous)*dir>0)&&
         Number.isSafeInteger(size)&&size>0&&size<=0xffffffff,'invalid quote level');
       previous=px;return [px,size];
     });
   }

// Dhan Full carries the latest trade fields, not an execution identifier or an aggressor flag.
export type LatestTrade={at:number;price:number;quantity:number;received:number;volume:number};
export function observedTrades(raw:unknown,tick:number,now:number):LatestTrade[]{
 check(Array.isArray(raw)&&raw.length<=128&&Number.isSafeInteger(now)&&Number.isFinite(tick)&&tick>0,'invalid observed trades');
 let time=0,receipt=0,total=0;
 return raw.map(x=>{
   const {at,price,quantity,received,volume}=x as LatestTrade;
   check([at,quantity,received,volume].every(v=>Number.isSafeInteger(v)&&v>0)&&at>=time&&at<=received&&received>=receipt&&
     received<=now&&received-at<=depthLifetime&&volume>total&&volume<=0xffffffff&&quantity<=Math.min(volume,65535)&&
     Number.isFinite(price)&&price>0&&Number.isSafeInteger(Math.round(price/tick))&&Math.abs(price/tick-Math.round(price/tick))<1e-6,
     'invalid last trade observation');
   time=at;receipt=received;total=volume;
   return {at,price,quantity,received,volume};
 }).filter(t=>now-t.at<=depthLifetime);
}
export function commodityDepth(raw:unknown,expected:CommoditySelection,ticks:readonly number[],now:number){
 const r=raw as CommoditySelection&{received_at_ms:number;books:Record<string,{last_trade_time?:unknown;bids:unknown;asks:unknown;trades?:unknown;received_at_ms?:number;lastTrades?:unknown}>};
 const ids=[expected.future,expected.ce,expected.pe],received=r.received_at_ms;
 check(Object.entries(expected).every(([key,value])=>r[key as keyof CommoditySelection]===value)&&
   ids.every(k=>/^[1-9]\d*$/.test(k))&&new Set(ids).size===3&&Object.keys(r.books).length===3&&
   Number.isSafeInteger(received)&&Number.isSafeInteger(now)&&Number.isSafeInteger(expected.chainAt)&&expected.chainAt>0&&
   now-expected.chainAt<60000&&received>=expected.chainAt&&
   received<=now&&now-received<=depthLifetime,'stale or mismatched quote batch');
 return ids.map((key,index)=>{
   const x=r.books[key],tick=ticks[index];
   check(x&&Number.isFinite(tick)&&tick>0,'missing quote or tick');
   const bids=quoteLadder(x.bids,-1,tick),asks=quoteLadder(x.asks,1,tick);
   check(!bids.length||!asks.length||bids[0][0]<asks[0][0],'crossed quote');
   // A bounded set of source-identified executions, never inferred from LTP,
   // last trade time, volume, or changes in depth. Do not infer aggressor side.
   const clock=x.received_at_ms===undefined?received:x.received_at_ms;
   check(Number.isSafeInteger(clock)&&clock>0&&clock<=received&&now-clock<=depthLifetime,'stale individual book');
   if(x.trades!==undefined||x.lastTrades!==undefined)check(index!==0,'future is not an option tape');
   const observed=x.lastTrades===undefined?undefined:observedTrades(x.lastTrades,tick,clock).filter(t=>now-t.at<=depthLifetime);
   const trades=x.trades===undefined?undefined:optionPrints(x.trades,key,tick,clock,now);
   return {key,received:clock,last:quoteTradeClock(x.last_trade_time,clock),bids,asks,...(observed?{lastTrades:observed}:{}),...(trades?{trades}:{})};
 });
}

// Normalized rows from dated final extracts only. A match is diagnostic. It
// cannot establish the source authenticity or turn on a cash GEX multiplier.
type OiRow={day:string;symbol:string;expiry:string;strike:number;right:string;oi:number;source:string;stage:string;unit?:string;revision?:string};
// Diagnostics describe submitted observations only. Never apply a fitted
// ratio to live risk, premiums, position sizing or monetary exposure.
function observedScale(pairs:[number,number][],pairedDays:number,complete:boolean){
 const values=new Set<number>();
 let valid=complete&&pairedDays>=2;
 for(const [quantity,lots] of pairs){
   if(!quantity&&!lots)continue;
   if(!lots||!quantity||quantity%lots!==0){valid=false;continue;}
   values.add(quantity/lots);
 }
 return {pairedDays,reportedPerLot:valid&&values.size===1?[...values][0]:null,verified:false as const};
}
type DepthUnitRow=Omit<OiRow,'stage'|'oi'>&{id:string;revision:string;time:string;side:string;level:number;tick:number;price:number;quantity:number};
export function compareDepthUnits(dhan:DepthUnitRow[],mcx:DepthUnitRow[]){
 const first=dhan[0];
 check(Array.isArray(dhan)&&Array.isArray(mcx)&&first&&mcx.length,'missing independent depth copies');
 function index(rows:DepthUnitRow[],official:boolean){
   const out=new Map<string,DepthUnitRow>();
   for(const r of rows){
     const time=Number(BigInt(r.time)/1000000n);
     check(typeof r.time==='string'&&/^[1-9]\d{0,18}$/.test(r.time)&&
       new Date(time+19800000).toISOString().slice(0,10)===r.day&&r.day<=r.expiry&&
       /^\d{4}-\d\d-\d\d$/.test(r.expiry)&&new Date(r.expiry).toISOString().startsWith(r.expiry)&&
       r.symbol.trim()&&r.symbol===first.symbol&&r.revision.trim()&&r.revision===first.revision&&
       typeof r.id==='string'&&/^[1-9]\d{0,14}$/.test(r.id)&&Number.isFinite(r.strike)&&r.strike>0&&
       ['CE','PE'].includes(r.right)&&['bid','ask'].includes(r.side)&&Number.isInteger(r.level)&&r.level>=1&&r.level<=5&&
       Number.isFinite(r.tick)&&r.tick>0&&Number.isFinite(r.price)&&r.price>0&&
       Number.isSafeInteger(Math.round(r.price/r.tick))&&Math.abs(r.price/r.tick-Math.round(r.price/r.tick))<1e-6&&
       Number.isSafeInteger(r.quantity)&&r.quantity>0&&r.source.trim()&&(!official||r.unit==='lots'),'invalid depth evidence');
     const k=JSON.stringify([r.time,r.id,r.right,r.side,r.level]);
     check(!out.has(k),'duplicate depth record');
     out.set(k,r);
   }
   for(const r of out.values()){
     const other=(side:string,n:number)=>out.get(JSON.stringify([r.time,r.id,r.right,side,n]));
     const ask=other('ask',r.level);
     if(ask&&r.side==='bid')check(r.price<ask.price,'crossed depth evidence');
     for(let i=1;i<r.level;i++){
       const prev=other(r.side,i);
       if(prev)check(r.side==='bid'?prev.price>r.price:prev.price<r.price,'unordered depth evidence');
     }
   }
   return out;
 }
 const left=index(dhan,false),right=index(mcx,true),samples:[number,number][]=[],groups=new Map<string,Map<string,string>>();
 for(const [key,a] of left){
   const b=right.get(key);
   if(!b||a.price!==b.price||a.tick!==b.tick||a.expiry!==b.expiry||a.strike!==b.strike)continue;
   check(a.source.trim()!==b.source.trim(),'same depth source');
   samples.push([a.quantity,b.quantity]);
   const k=JSON.stringify([a.day,a.time,a.expiry,a.strike,a.level]);
   const group=groups.get(k)??new Map<string,string>();
   check(!group.has(a.right+a.side),'ambiguous depth contract');
   group.set(a.right+a.side,a.id);groups.set(k,group);
 }
 const days=new Set<string>();
 for(const [key,g] of groups)if(g.size===4&&g.get('CEbid')===g.get('CEask')&&g.get('PEbid')===g.get('PEask')&&g.get('CEbid')!==g.get('PEbid'))days.add(JSON.parse(key)[0]);
 const complete=left.size===right.size&&samples.length===left.size;
 return {kind:'depth-units' as const,rows:samples.length,pairedDays:[...days].sort(),unmatched:left.size+right.size-2*samples.length,
   verified:false as const,scale:observedScale(samples,days.size,complete)};
}
type SideTape={right:string;key:string;tick:number;first:string;last:string;trades:Parameters<typeof classifiedTape>[0]};
type TapeAudit={segment:string;symbol:string;expiry:string;strike:number;classification:string;coverage:string;source:string;
 unit:string;start:string;through:string;ce:SideTape;pe:SideTape;policy:{reference:string;windowSec:number;baselineSec:number;k:number;minQuantity:number}};
// The general two-sided detector also catches an unusually quiet window.
// For the Indian flow overlay require an excursion in the direction shown.
function flowSpike(...args:Parameters<typeof quantityBurst>){
 const hit=quantityBurst(...args);
 return hit&&Math.sign(hit.z)===Math.sign(hit.delta)?
   {delta:hit.delta,z:Number.isFinite(hit.z)?hit.z:null,windowSec:hit.windowSec}:null;
}
function checkTapeLeg(leg:SideTape,right:string,segment:string,start:bigint,end:bigint){
 const valid=(v:string)=>typeof v==='string'&&/^[1-9]\d{0,18}$/.test(v);
   check(leg.right===right&&new RegExp('^'+segment+':[1-9][0-9]{0,14}$').test(leg.key)&&
     Array.isArray(leg.trades)&&leg.trades.length>0&&leg.trades.length<=100000&&valid(leg.first)&&valid(leg.last)&&
     leg.trades[0].sequence===leg.first&&leg.trades.at(-1)?.sequence===leg.last,'unbound option tape');
   const tape=classifiedTape(leg.trades,leg.key,start,end,leg.tick);
   check(tape.count===leg.trades.length&&BigInt(tape.count)===BigInt(leg.last)-BigInt(leg.first)+1n,'missing or duplicate print');
 return tape;
}
function futuresTape(value:unknown){
 const t=value as Omit<TapeAudit,'ce'|'pe'|'strike'|'policy'>&{contract:SideTape};
 check(t.classification==='venue-side'&&t.coverage==='complete'&&t.source.trim()&&t.unit==='reported'&&
   ['MCX_COMM','NSE_FNO','BSE_FNO'].includes(t.segment)&&t.symbol.trim()&&
   [t.start,t.through].every(v=>typeof v==='string'&&/^[1-9]\d{18}$/.test(v)),'unqualified futures tape');
 const start=BigInt(t.start),end=BigInt(t.through);
 const day=(v:bigint)=>new Date(Number(v/1000000n)+19800000).toISOString().slice(0,10);
 check(day(start)===day(end)&&day(end)<=t.expiry&&/^\d{4}-\d\d-\d\d$/.test(t.expiry)&&
   new Date(t.expiry).toISOString().startsWith(t.expiry),'invalid futures date');
 const {buy,sell,delta,count}=checkTapeLeg(t.contract,'FUT',t.segment,start,end);
 return {kind:'futures-tape' as const,verified:false as const,key:t.contract.key,symbol:t.symbol,expiry:t.expiry,
   start:t.start,through:t.through,count,buy,sell,delta};
}
// Offline tests or independent venue-side records only. Dhan LTT, LTQ,
// OI, L1 changes and cumulative volume cannot identify trade aggressors.
export function optionFlowAudit(value:unknown){
 const t=value as TapeAudit,p=t.policy;
 const {windowSec:w,baselineSec:b,k,minQuantity}=p;
 const valid=(v:string)=>typeof v==='string'&&/^[1-9]\d{0,18}$/.test(v);
 const second=1000000000n;
 check(t.classification==='venue-side'&&t.coverage==='complete'&&t.source.trim()&&t.unit==='reported'&&p.reference.trim()&&
   ['MCX_COMM','NSE_FNO','BSE_FNO'].includes(t.segment)&&t.symbol.trim()&&Number.isFinite(t.strike)&&t.strike>0&&
   valid(t.start)&&valid(t.through)&&[w,b,minQuantity].every(v=>Number.isSafeInteger(v)&&v>0)&&
   b%w===0&&b/w>=12&&b+w<=86400&&Number.isFinite(k)&&k>0&&t.ce.key!==t.pe.key,'unqualified tape or burst settings');
 const start=BigInt(t.start),end=BigInt(t.through);
 const date=(v:bigint)=>new Date(Number(v/1000000n)+19800000).toISOString().slice(0,10);
 check(end-start===BigInt(w+b)*second&&end%second===0n&&date(start)===date(end)&&date(end)<=t.expiry&&
   /^\d{4}-\d\d-\d\d$/.test(t.expiry)&&new Date(t.expiry).toISOString().startsWith(t.expiry),'invalid option window');
 function audit(leg:SideTape,right:string){
   const tape=checkTapeLeg(leg,right,t.segment,start,end);
   // Right-closed bins match the classified tape window (start, through].
   const sums=new Float64Array(b+w+1);
   for(const row of leg.trades)sums[Number((BigInt(row.exchange)-start+second-1n)/second)]+=row.qty*(row.side==='buy'?1:-1);
   for(let i=1;i<sums.length;i++)sums[i]+=sums[i-1];
   const series={span:{first:1,last:b+w},delta:(from:number,to:number)=>sums[to]-sums[from-1]};
   const spike=flowSpike(series,b+w,{windowSec:w,baselineSec:b,k,minQuantity});
   return {key:leg.key,tick:leg.tick,count:tape.count,buy:tape.buy,sell:tape.sell,delta:tape.delta,
     burst:spike};
 }
 return {kind:'flow' as const,verified:false as const,symbol:t.symbol,expiry:t.expiry,strike:t.strike,through:t.through,
   segment:t.segment,source:t.source,reference:p.reference,ce:audit(t.ce,'CE'),pe:audit(t.pe,'PE')};
}

export function compareFinalOi(dhan:OiRow[],mcx:OiRow[]){
 const validDay=(d:string)=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&
   Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d);
 const symbol=dhan[0]?.symbol;
 const versioned=[...dhan,...mcx].some(r=>r.revision!==undefined);
 const consistent=!versioned||[...dhan,...mcx].every(r=>typeof r.revision==='string'&&r.revision.trim()&&r.revision===dhan[0]?.revision);
 function index(rows:OiRow[],exchange:boolean){
   const out=new Map<string,OiRow>();
   for(const r of rows){
     check(r.stage==='final'&&r.source.trim()&&(!exchange||r.unit==='lots')&&
       validDay(r.day)&&validDay(r.expiry)&&r.day<=r.expiry&&r.symbol===symbol&&symbol.trim()&&
       (r.right==='CE'||r.right==='PE')&&Number.isFinite(r.strike)&&r.strike>0&&
       Number.isSafeInteger(r.oi)&&r.oi>=0,'invalid final OI evidence');
     const key=JSON.stringify([r.day,r.symbol,r.expiry,r.strike,r.right]);
     check(!out.has(key),'duplicate final OI');
     out.set(key,r);
   }
   return out;
 }
 const left=index(dhan,false),right=index(mcx,true),differences=[],paired=new Set<string>(),pairs:[number,number][]=[];
 const sessions=new Set<string>();
 for(const key of new Set([...left.keys(),...right.keys()])){
   const a=left.get(key),b=right.get(key);
   if(a&&b){
     check(a.source.trim()!==b.source.trim(),'same OI source');
     pairs.push([a.oi,b.oi]);
     const pe=JSON.stringify([a.day,a.symbol,a.expiry,a.strike,'PE']);
     if(a.right==='CE'&&a.oi>0&&b.oi>0&&(left.get(pe)?.oi??0)>0&&(right.get(pe)?.oi??0)>0)paired.add(a.day);
   }
   if(!a||!b||a.oi!==b.oi){differences.push({key,dhan:a?.oi??null,mcx:b?.oi??null});continue;}
   const pe=JSON.stringify([a.day,a.symbol,a.expiry,a.strike,'PE']);
   if(a.right==='CE'&&a.oi>0&&(left.get(pe)?.oi??0)>0&&left.get(pe)?.oi===right.get(pe)?.oi)
     sessions.add(a.day);
 }
 return {symbol,revision:versioned?(consistent?'matched':'mismatch'):'unspecified',scale:observedScale(pairs,paired.size,consistent&&pairs.length===left.size&&pairs.length===right.size),rows:left.size,pairedDays:[...sessions].sort(),differences,
   status:!consistent||differences.length?'MISMATCH':sessions.size>=2?'COUNTS_MATCH':'INSUFFICIENT'};
}

type Sample={received:number;time:number;price:number;volume:number;quantity:number;bid:number;ask:number;bidQty:number;askQty:number};
type ObservedLeg={right:string;key:string;stream:string;tick:number;samples:Sample[]};
// Normalized 1 s receipt buckets, with a baseline at start. A stream belongs to one
// contract and one session. No interpolation across empty buckets or subscription resets.
// Port of Trade Vision dhanFlowModel.advanceCounter / signedQuantity for reported units.
export function estimatedFlow(value:unknown){
 const t=value as Omit<TapeAudit,'ce'|'pe'>&{ce:ObservedLeg;pe:ObservedLeg};
 const {windowSec:w,baselineSec:b,k,minQuantity}=t.policy;
 const pos=(v:number)=>Number.isSafeInteger(v)&&v>0;
 check(['MCX_COMM','NSE_FNO','BSE_FNO'].includes(t.segment)&&t.source.trim()&&t.policy.reference.trim()&&
   t.symbol.trim()&&t.unit==='reported'&&Number.isFinite(t.strike)&&t.strike>0&&t.ce.key!==t.pe.key&&
   [w,b,minQuantity].every(pos)&&b%w===0&&b/w>=12&&b+w<=86400&&Number.isFinite(k)&&k>0&&
   [t.start,t.through].every(s=>typeof s==='string'&&/^[1-9][0-9]{18}$/.test(s)&&BigInt(s)%1000000000n===0n),
   'invalid estimated flow settings');
 const start=Number(BigInt(t.start)/1000000n),end=Number(BigInt(t.through)/1000000n);
 const day=(ms:number)=>new Date(ms+19800000).toISOString().slice(0,10);
 const n=(end-start)/1000;
 check(n>=b+w&&n<=86400&&n%w===0&&(n-b)/w*(b/w)<=8000000&&day(start)===day(end)&&day(end)<=t.expiry&&/^\d{4}-\d\d-\d\d$/.test(t.expiry)
   &&new Date(t.expiry).toISOString().startsWith(t.expiry),'invalid estimate date');
 function leg(l:ObservedLeg,right:string){
   check(l.right===right&&new RegExp('^'+t.segment+':[1-9][0-9]{0,14}$').test(l.key)&&l.stream.trim()&&
     Number.isFinite(l.tick)&&l.tick>0&&Array.isArray(l.samples)&&l.samples.length===n+1,'missing observation or wrong leg');
   let high=0,last=0,correction=0,buy=0,sell=0,captured=0;
   const volume=[0],cvd=[0],unknown=[0];
   const recent:{at:number;price:number;qty:number;side:'buy'|'sell'|'unknown'}[]=[];
   for(const [i,q] of l.samples.entries()){
     const at=start+i*1000;
     check(pos(q.received)&&q.received<=at&&q.received>at-1000&&pos(q.time)&&q.time<=q.received&&
       day(q.time)===day(start)&&[q.price,q.bid,q.ask].every(n=>Number.isFinite(n)&&n>0&&Math.abs(n/l.tick-Math.round(n/l.tick))<1e-6)&&
       q.bid<q.ask&&[q.bidQty,q.askQty].every(pos)&&[q.volume,q.quantity].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=0xffffffff),
       'invalid estimate book or timing');
     if(!i){high=q.volume;last=q.time;continue;}
     const prev=l.samples[i-1],change=Math.max(0,q.volume-high);
     correction+=Math.max(0,prev.volume-q.volume);
     high=Math.max(high,q.volume);captured+=change;
     const assigned=q.time>last&&q.time>=prev.received&&q.received-q.time<=15000?Math.min(q.quantity,change):0;
     last=Math.max(last,q.time);
     const sign=q.price>=prev.ask?1:q.price<=prev.bid?-1:Math.sign(q.price-prev.price);
     // Retain only the bounded, attributed sample already counted below.
     if(assigned){
       recent.push({at:q.time,price:q.price,qty:assigned,side:sign>0?'buy':sign<0?'sell':'unknown'});
       if(recent.length>8)recent.shift();
     }
     if(sign>0)buy+=assigned;
     if(sign<0)sell+=assigned;
     volume.push(captured);cvd.push(buy-sell);unknown.push(captured-buy-sell);
   }
   function spike(s:number[],i:number){
     if(correction)return null;
     return flowSpike({span:{first:1,last:i},delta:(a,z)=>s[z]-s[a-1]},i,{windowSec:w,baselineSec:b,k,minQuantity});
   }
   const windows=[];
   for(let i=b+w;i<=n;i+=w){
     windows.push({at:start+i*1000,cvd:cvd[i],unknown:unknown[i],volume:volume[i]-volume[i-w],
       delta:cvd[i]-cvd[i-w],burst:spike(cvd,i),volumeBurst:spike(volume,i)});
   }
   const latest=windows[windows.length-1];
   return {key:l.key,tick:l.tick,initial:l.samples[0].volume,final:l.samples[n].volume,windows,recent:correction?[]:recent,
     buy,sell,delta:buy-sell,unknown:captured-buy-sell,captured,correction,
     pressure:captured>0?(buy-sell)/captured:null,burst:latest.burst,volumeBurst:latest.volumeBurst};
 }
 const ce=leg(t.ce,'CE'),pe=leg(t.pe,'PE');
 check(t.ce.samples.every((q,i)=>Math.abs(q.received-t.pe.samples[i].received)<=500),'option streams out of sync');
 return {kind:'estimated-flow' as const,verified:false as const,segment:t.segment,symbol:t.symbol,expiry:t.expiry,
   strike:t.strike,start:t.start,through:t.through,reference:t.policy.reference,ce,pe};
}

// Explicitly supplied normalized copies only. Results cannot enable a trading gate.
export function checkLocalRecords(value:unknown){
 const x=value as {
   kind:string;dhan:OiRow[];mcx:OiRow[];audit:Parameters<typeof reconcileCharges>[0];
   tariff:DhanTariff;at:string;entryPaise:number;exitPaise:number;
   book:Parameters<typeof compareExecution>[0];fills:Parameters<typeof compareExecution>[1];
   decision:string;maxAge:string;expected:number;
 };
 if(x.kind==='depth-batch'){
   const {chain,batch,futureTick,asOf,source}=value as {chain:{generation:number;id:string};batch:CommoditySelection&{generation:number};
     futureTick:number;asOf:number;source:string};
   check(typeof source==='string'&&source.trim()&&Number.isSafeInteger(chain.generation)&&chain.generation>0&&
     chain.generation===batch.generation,'missing source or generation mismatch');
   const s=orbCommodity(JSON.stringify(chain),'paired'),r=s.series.find(row=>row.expiry===batch.expiry);
   const ce=r?.audit.find(t=>t.right==='CE'&&t.strike===batch.strike),pe=r?.audit.find(t=>t.right==='PE'&&t.strike===batch.strike);
   if(!r||!ce||!pe||asOf-r.received>=60000)throw Error('Missing or stale chain pair');
   const expected={symbol:s.symbol,future:chain.id,expiry:r.expiry,strike:ce.strike,ce:ce.key,pe:pe.key,chainAt:s.at};
   const ticks=[futureTick,ce.tick,pe.tick];
   const books=commodityDepth(batch,expected,ticks,asOf).map((b,i)=>({...b,tick:ticks[i],ageMs:asOf-b.received,
     lastAgeMs:b.last===null?null:asOf-b.last}));
   return {kind:'depth-batch' as const,verified:false as const,source,expected,books,
     complete:books.every(b=>b.bids.length===5&&b.asks.length===5)};
 }
 if(x.kind==='futures-tape')return futuresTape(x);
 if(x.kind==='estimated-flow')return estimatedFlow(x);
 if(x.kind==='flow')return optionFlowAudit(x);
 if(x.kind==='depth-units'){
   const input=value as {dhan:DepthUnitRow[];mcx:DepthUnitRow[]};
   return compareDepthUnits(input.dhan,input.mcx);
 }
 if(x.kind==='oi'){
   check(Array.isArray(x.dhan)&&Array.isArray(x.mcx)&&x.dhan.length&&x.mcx.length,'missing OI rows');
   return compareFinalOi(x.dhan,x.mcx);
 }
 if(x.kind==='fill')return compareExecution(x.book,x.fills,x.decision,x.maxAge,x.expected);
 check(x.kind==='charges'&&x.audit.kind==='contract-note'&&x.audit.broker.trim().toLowerCase()==='dhan'&&
   [x.entryPaise,x.exitPaise].every(p=>Number.isSafeInteger(p)&&p>0),'expected Dhan contract note');
 const fees=premiumOrderCharges(x.tariff,'MCX_COMM',x.at,x.entryPaise,x.exitPaise);
 return {unit:'paise',source:'unverified supplied note',...reconcileCharges(x.audit,fees.buy/100,fees.sell/100)};
}

// Dated contract terms are separate from reported OI and order-book units.
type Reference={
 symbol:string;expiry:string;future:string;day:string;unit:string;contractSize:number;quotationSize:number;
 lot:number;source:string;sizeUnit:'unknown'|'contracts'|'quote-units';sizeSource:string;
 tariff:DhanTariff;
};
const nsAt=(ms:number)=>String(BigInt(ms)*1000000n);
const referenceDay='2026-12-30';
const start=Date.parse(referenceDay+'T00:00:00+05:30');
const gold:Reference={
 symbol:'GOLD',expiry:'2026-12-31',future:'2027-02-05',day:referenceDay,
 source:'https://www.mcxindia.com/en/market-data/get-quote/OPTFUT/GOLD/31DEC2026/PE/118000.00',
 unit:'g',contractSize:1000,quotationSize:10,lot:1,sizeUnit:'unknown',sizeSource:'',
 // Published retail schedule for a normal premium round trip, two executed orders.
 // No assumption about delivery, exercise, other levies or client-specific pricing.
 tariff:{segment:'MCX_COMM',source:'https://dhan.co/pricing/ · https://zerodha.com/charges/ (MCX statutory schedule)',
   validFrom:nsAt(start),validUntil:nsAt(start+86400000-1),brokeragePaise:2000,exchangePpm:418,
   sebiPpm:1,otherPpm:0,sellTaxPpm:500,buyStampPpm:30,gstPpm:180000}
};
// Pin verified standard series to their dated master. Never use a symbol prefix
// or reuse these terms for mini contracts, unmatched expiries or later sessions.
const published:readonly Reference[]=[gold,{
 ...gold,symbol:'SILVER',expiry:'2027-01-25',future:'2027-03-05',
 unit:'kg',contractSize:30,quotationSize:1,source:'https://www.mcxindia.com/products/bullion/silver'
},{
 ...gold,symbol:'CRUDEOIL',expiry:'2027-01-15',future:'2027-01-19',
 unit:'bbl',contractSize:100,quotationSize:1,
 source:'https://www.mcxindia.com/en/market-data/get-quote/OPTFUT/CRUDEOIL/15JAN2027/CE/7500.00'
}];
export function commodityTerms(link:{symbol:string;expiry:string;future:string;at:number},catalog=published){
 if(!Number.isSafeInteger(link.at)||link.at<=0||link.at>8.63e15)return null;
 const day=new Date(link.at+19800000).toISOString().slice(0,10);
 const matches=catalog.filter(x=>x.symbol===link.symbol&&x.expiry===link.expiry&&x.future===link.future&&x.day===day);
 if(matches.length!==1)return null;
 const x=matches[0],point=x.contractSize/x.quotationSize;
 if(!x.source.trim()||!x.unit.trim()||day>x.expiry||x.expiry>x.future||
    ![x.lot,x.contractSize,x.quotationSize,point].every(n=>Number.isSafeInteger(n)&&n>0))return null;
 return {...x,point};
}
type OptionTouch={key:string;tick:number;lot:number;quoted:boolean;bid:number;ask:number;gex:number|null};
export function commodityCost(terms:NonNullable<ReturnType<typeof commodityTerms>>,leg:OptionTouch,now:number,
 book?:ReturnType<typeof commodityDepth>[number],lots=1){
 check(terms.day===new Date(now+19800000).toISOString().slice(0,10)&&terms.lot===leg.lot&&
   Number.isSafeInteger(lots)&&lots>0&&leg.quoted&&leg.ask>leg.bid&&leg.bid>0&&leg.tick>0&&Number.isSafeInteger(Math.round(leg.tick*100))&&Math.abs(leg.tick*100-Math.round(leg.tick*100))<1e-7&&
   [leg.ask,leg.bid].every(p=>Number.isSafeInteger(Math.round(p*100))&&Math.abs(p*100-Math.round(p*100))<1e-6&&Math.abs(p/leg.tick-Math.round(p/leg.tick))<1e-6),'invalid paper touch');
 const paise=(p:number)=>Math.round(p*100)*terms.point*lots;
 const entry=paise(leg.ask),exit=paise(leg.bid);
 const fees=premiumOrderCharges(terms.tariff,'MCX_COMM',nsAt(now),entry,exit);
 const lotScenario=leg.gex==null?null:leg.gex*terms.point;
 let impact:number|null=null,walkTotal:number|null=null;
 if(book&&book.key===leg.key&&terms.sizeSource.trim()&&['contracts','quote-units'].includes(terms.sizeUnit)&&
    book.bids[0]?.[0]===leg.bid&&book.asks[0]?.[0]===leg.ask){
   const factor=terms.sizeUnit==='contracts'?terms.point:1;
   try{
     const r=estimateDhanRoundTrip({...book,key:'MCX_COMM:'+book.key,received:nsAt(book.received),tick:leg.tick},
       terms.tariff,nsAt(now),nsAt(depthLifetime),lots*terms.point/factor,factor);
     impact=r.slippage;walkTotal=r.totalCost;
   }catch{/* Insufficient or stale depth cannot support a fill estimate. */}
 }
 return {premium:entry/100,spread:(entry-exit)/100,fees:fees.total/100,lotScenario,impact,walkTotal};
}

export function orbCommodity(text:string,mode:'reported'|'paired'='reported'){
 const d=JSON.parse(text),positive=(n:number)=>Number.isFinite(n)&&n>0;
 const dateOK=(s:string)=>/^\d{4}-\d\d-\d\d$/.test(s)&&new Date(s).toISOString().slice(0,10)===s;
 const {symbol,id,future,closeMinute,at,matched}=d;
 check(d.schema==='orb-mcx-v1'&&typeof symbol==='string'&&symbol.trim()&&typeof id==='string'&&/^\d+$/.test(id)&&dateOK(future)
   &&Number.isSafeInteger(at)&&at>0&&Number.isInteger(closeMinute)&&closeMinute>=0&&closeMinute<1440,'future metadata');
 check(Array.isArray(matched)&&matched.length&&new Set(matched).size===matched.length&&Array.isArray(d.series)&&d.series.length===matched.length,'expiry set');
 const remaining=new Set(matched),ids=new Set([id]),clock=[Math.floor(closeMinute/60),closeMinute%60].map(v=>String(v).padStart(2,'0')).join(':');
 const source='ORB / MCX_COMM / '+id;
 type Contract={side:string;strike:number;security_id:string;lot_size:number;tick_size:number;expiry:string};
 type Quote=Contract&{contract_verified:boolean;open_interest:number;volume?:number|null;implied_volatility:number;last_price:number;top_bid_price:number;top_ask_price:number;top_bid_quantity?:number;top_ask_quantity?:number};
 let previous=0;
 const series=(d.series as {at:number;received_at:number;contracts:Contract[];options:{symbol:string;spot:number;reference_id:string;basis:string;expiry:string;future_expiry:string;contracts:Quote[]}}[]).map(s=>{
   const c=s.options,{expiry,spot:header}=c;
   check(remaining.delete(expiry)&&dateOK(expiry)&&expiry<=future&&c.symbol===symbol&&c.future_expiry===future&&c.reference_id===id&&c.basis==='MCX_FUTURE'&&positive(header),'future link');
   const received=s.received_at*1000;
   check(Number.isSafeInteger(s.at)&&s.at>previous&&s.at<=at&&Number.isSafeInteger(received)&&received>0&&received<=s.at&&s.at-received<=21000,'receipt time');
   previous=s.at;
   const time=(Date.parse(expiry+'T'+clock+':00+05:30')-s.at)/31536000000;
   check(time>0&&s.contracts.length&&s.contracts.length===c.contracts.length,'expired or incomplete chain');
   const directory=new Map(s.contracts.map(x=>[x.security_id,x])),pairs=new Set<string>();
   let used=0,oi=0;
   const rows=c.contracts.map(x=>{
     const m=directory.get(x.security_id),{strike,open_interest:contracts,volume,side}=x,key=side+strike;
     check(m&&m.expiry===expiry&&m.side===side&&m.strike===strike&&positive(strike)&&positive(m.tick_size)&&Number.isSafeInteger(m.lot_size)&&m.lot_size>0&&
       m.lot_size===x.lot_size&&x.contract_verified===true&&typeof x.security_id==='string'&&/^\d+$/.test(x.security_id)&&!ids.has(x.security_id)&&
       (side==='CALL'||side==='PUT')&&!pairs.has(key),'contract identity');
     ids.add(x.security_id);pairs.add(key);
     check(Number.isSafeInteger(contracts)&&contracts>=0&&(volume==null||Number.isSafeInteger(volume)&&volume>=0)&&Number.isSafeInteger(oi+=contracts),'quantity');
     const right=side==='CALL'?'CE' as const:'PE' as const,iv=positive(x.implied_volatility)?x.implied_volatility/100:null;
     const bid=x.top_bid_price,ask=x.top_ask_price,tick=m.tick_size;
     const quoted=[bid,ask].every(v=>positive(v)&&Number.isSafeInteger(Math.round(v/tick))&&Math.abs(v/tick-Math.round(v/tick))<1e-6)&&ask>bid;
     return {right,strike,contracts,units:contracts,price:positive(x.last_price)?x.last_price:NaN,reportedIV:iv,volume:volume??NaN,bid,ask,quoted,tick,lot:m.lot_size,
       key:x.security_id,last:'Unknown',
       ...(quoted&&Number.isSafeInteger(x.top_bid_quantity)&&x.top_bid_quantity!>=0?{bidQty:x.top_bid_quantity}:{}),
       ...(quoted&&Number.isSafeInteger(x.top_ask_quantity)&&x.top_ask_quantity!>=0?{askQty:x.top_ask_quantity}:{})};
   });
   check(rows.every(x=>pairs.has((x.right==='CE'?'PUT':'CALL')+x.strike)),'missing counterpart');
   const puts=new Map(rows.filter(x=>x.right==='PE').map(x=>[x.strike,x]));
   // At r=0, C-P=F-K. Each simultaneous quote rectangle bounds an implied future.
   // Fit each expiry independently. A single tight but inconsistent spread cannot veto the rest.
   const bands=rows.flatMap(call=>{
     if(call.right!=='CE')return [];
     const put=puts.get(call.strike)!;
     check(put.lot===call.lot,'paired lot mismatch');
     if(!put.quoted||!call.quoted)return [];
     const lo=call.strike+call.bid-put.ask,hi=call.strike+call.ask-put.bid;
     return [{call,put,lo,hi,width:hi-lo}];
   }).sort((a,b)=>a.width-b.width||a.call.strike-b.call.strike);
   // Closed intervals: visit starts before ends at the same price. Each
   // maximum occurs at an interval start. On a tie retain the original
   // three-tightest rule only if it uniquely selects a maximum, without
   // splitting equally tight quotes. Never optimize against OI or GEX.
   const tight=bands.slice(0,3);
   const anchorLo=Math.max(...tight.map(b=>b.lo)),anchorHi=Math.min(...tight.map(b=>b.hi));
   const anchored=(x:number,y:number)=>bands[2]?.width!==bands[3]?.width&&anchorLo<=x&&y<=anchorHi;
   const ends=bands.map(b=>b.hi).sort((a,b)=>a-b);
   const starts=bands.map(b=>b.lo).sort((a,b)=>a-b);
   let best=0,low=0,high=0,tied=false;
   for(let i=0,j=0;i<starts.length;){
     const x=starts[i]!;
     while(starts[i]===x)i++;
     while(ends[j]!<x)j++;
     const support=i-j;
     if(support>best){best=support;low=x;high=ends[j]!;tied=false;}
     else if(support===best){
       const was=anchored(low,high),next=anchored(x,ends[j]!);
       if(!was&&next){low=x;high=ends[j]!;tied=false;}
       else if(was===next)tied=true;
     }
   }
   const parity=!tied&&best>=3&&best>bands.length/2&&positive(low)&&positive(high)?
     {low,high,mid:(low+high)/2,strikes:bands.filter(b=>b.lo<=low&&b.hi>=high).map(b=>b.call.strike)}:null;
   const fitIssue=parity?null:best<3||best<=bands.length/2?
     'No majority of 3+ pairs · best support '+best+'/'+bands.length+' pairs':
     tied?'Ambiguous futures price · tied support '+best+'/'+bands.length+' pairs':'Invalid fitted future';
   const paired=mode==='paired',price=paired?(parity?.mid??NaN):header;
   const fits=new Map<number,number>();
   if(paired&&parity)for(const {call,put,lo,hi} of bands){
     if(price<lo||price>hi)continue;
     const k=call.strike,diff=price-k;
     // Project both midpoints onto their common parity interval. Solve the OTM leg
     // to avoid subtracting large intrinsic values and require both prices to re-fit.
     const lower=Math.max(call.bid,put.bid+diff),upper=Math.min(call.ask,put.ask+diff);
     // At a closed parity endpoint, recomputing F-K can lose a few ULPs
     // (7337.9 - 7450 + 305.1 falls just below 193). Never bridge a quote tick.
     // The interval check above and both model-to-spread checks still apply.
     const roundoff=Math.min(Math.min(call.tick,put.tick)*1e-6,
       4*Number.EPSILON*Math.max(price,k,call.ask,put.ask));
     if(lower-upper>roundoff)continue;
     const mid=(lower+upper)/2,premium=mid-Math.max(0,diff);
     if(!positive(premium))continue;
     const iv=impliedVolatility(premium,price,k,time,diff>0?'PE':'CE',0,0);
     if(iv===null)continue;
     if([call,put].every(x=>{
       const model=black76(price,k,iv,time,x.right,0).price;
       return model>=x.bid-1e-7&&model<=x.ask+1e-7;
     }))fits.set(k,iv);
   }
   const audit=rows.map(x=>{
     const {right,strike,contracts,quoted,bid,ask}=x;
     const iv=paired?fits.get(strike)??null:x.reportedIV;
     const greeks=iv===null?null:black76(price,strike,iv,time,right,0);
     const gex=greeks?greeks.gamma*price*price*.01*contracts*(right==='CE'?1:-1):null;
     if(greeks)used+=contracts;
     const consistent=quoted&&greeks!==null&&greeks.price>=bid-1e-7&&greeks.price<=ask+1e-7;
     return {...x,consistent,iv,gex,greeks,reason:!quoted?'No valid spread':!iv?(paired?'Pair or parity unavailable':'No IV'):
       !consistent?'Model outside spread':!contracts?'No OI':paired?'Quote fit only':'Model only'};
   });
   const legs=audit.flatMap(x=>x.iv&&x.units?[{...x,iv:x.iv,expiry,time}]:[]);
   const pain=oi?maxPain(audit):null;
   const coverage=oi?used/oi:0;
   const levels=coverage>=.8&&new Set(legs.map(x=>x.right)).size===2?summarizeFuture(symbol,source,s.at,price,0,legs):null;
   if(levels)levels.units=reportedExposureUnit;
   return {expiry,future,price,clock,coverage,used,oi,audit,levels,at:s.at,received,time,pain,parity,fitIssue,header,paired,fitPairs:fits.size};
 });
 return {symbol,unit:'reported OI',rate:0,at,source,factor:1,age:0,series};
}

// Research only. Use the same fitted strikes on both observations and the
// measured counter difference, never the cumulative total as interval flow.
type CommoditySeries=ReturnType<typeof orbCommodity>['series'][number];
export function mcxInterval(row:CommoditySeries,prior?:CommoditySeries){
 const empty={calls:null as number|null,puts:null as number|null,seconds:0,coverage:0,pairs:0};
 const stop=(reason:string,stats=empty,midpoint:ReturnType<typeof gammaGexScore>=null)=>({...stats,reason,score:null,midpoint});
 if(!prior)return stop('Waiting for a second chain receipt');
 const elapsed=row.received-prior.received;
 if(!row.paired||!prior.paired||!row.levels||!prior.levels||row.future!==prior.future||
    row.expiry!==prior.expiry||row.clock!==prior.clock||row.at<=prior.at||elapsed<=0||
    elapsed>60000||row.at-prior.at>60000||row.at>prior.received+60000||
    Math.floor((row.at+19800000)/86400000)!==Math.floor((prior.at+19800000)/86400000))
   return stop('Missing or nonconsecutive matched chains');
 const old=new Map(prior.audit.map(x=>[x.key,x]));
 if(old.size!==prior.audit.length||old.size!==row.audit.length)return stop('Contract universe changed');
 let calls=0,puts=0,used=0,was=0,missing=0,unfitted=0;
 const examples:string[]=[];
 const conflicts=new Set<number>();
 function explain(x:CommoditySeries['audit'][number]){
   if(!x.quoted)return 'invalid spread';
   if(!x.iv||!x.greeks)return 'no paired IV / parity fit';
   return x.consistent?'ATM midpoint IV unavailable':'model outside spread';
 }
 const before:GammaGexOption[]=[],after:GammaGexOption[]=[];
 const volume:Record<string,string>={},baseline:Record<string,string>={};
 const nearest=(s:CommoditySeries)=>s.audit.reduce((a,x)=>Math.abs(x.strike-s.price)<Math.abs(a-s.price)||
    Math.abs(x.strike-s.price)===Math.abs(a-s.price)&&x.strike<a?x.strike:a,Infinity);
 const atm=nearest(row),priorAtm=nearest(prior);
 function leg(s:CommoditySeries,x:CommoditySeries['audit'][number],strike:number){
   if(!x.greeks||!x.iv||!x.consistent)return null;
   // A shared parity IV forces the CE/PE skew to zero. Recover each ATM
   // midpoint IV separately for the skew factor only. Keep paired Greeks.
   const skewIV=x.strike===strike?impliedVolatility((x.ask+x.bid)/2,s.price,x.strike,s.time,x.right,0,0):undefined;
   if(skewIV===null)return null;
   return {key:x.key,right:x.right,strike:x.strike,units:x.contracts,lot:x.lot,
     ...x.greeks,iv:x.iv,skewIV};
 }
 for(const x of [...row.audit].sort((a,b)=>a.strike-b.strike||a.right.localeCompare(b.right))){
   const y=old.get(x.key);
   if(!y||x.strike!==y.strike||x.right!==y.right||x.tick!==y.tick||x.lot!==y.lot)return stop('Contract revision changed');
   old.delete(x.key);
   // Contract counts and underlying-quantity counts coincide at lot 1.
   // For larger lots, directory size alone cannot establish the feed unit.
   if(x.lot!==1)return stop('OI and volume units ambiguous for this lot');
   if(![x.volume,y.volume].every(v=>Number.isSafeInteger(v)&&v>=0)||x.volume<y.volume)
     return stop('Volume counter missing or reset');
   const change=x.volume-y.volume;
   if(x.right==='CE')calls+=change;else puts+=change;
   const a=leg(prior,y,priorAtm),b=leg(row,x,atm);
   if(!a||!b){
     if(change>0){
       missing+=change;unfitted++;conflicts.add(x.strike);
       if(examples.length<4){
         const why=[!a?'previous '+explain(y):'',!b?'current '+explain(x):''].filter(Boolean).join(' and ');
         examples.push(why+' · '+x.strike+' '+x.right+' (Δ volume '+change+')');
       }
     }
     continue;
   }
   before.push(a);after.push(b);used+=x.contracts;was+=y.contracts;
   baseline[x.key]=String(y.volume);volume[x.key]=String(change);
 }
 if(!Number.isSafeInteger(calls+puts))return stop('Volume overflow');
 const stats={calls,puts,seconds:elapsed/1000,coverage:Math.min(used/row.oi,was/prior.oi),pairs:after.length/2};
 if(!(stats.coverage>=.8)||after.length<6)return stop('Insufficient common fitted OI',stats);
 if(missing){
   // A separate sensitivity check, never a replacement for the paired score.
   // Reprice both sides of every affected strike at both clocks. A one-sided
   // quote, failed inversion or mismatched universe suppresses this comparison.
   const midpoint=()=>{
     function recover(s:CommoditySeries,base:GammaGexOption[],counts:Record<string,string>){
       const options=base.filter(x=>!conflicts.has(x.strike));
       const sides=new Set<string>();
       for(const x of s.audit){
         if(!conflicts.has(x.strike))continue;
         if(!x.quoted||!(x.ask>x.bid&&x.bid>0))return null;
         const mid=(x.bid+x.ask)/2;
         const iv=impliedVolatility(mid,s.price,x.strike,s.time,x.right,0,0);
         if(!iv)return null;
         const g=black76(s.price,x.strike,iv,s.time,x.right,0);
         if(!Number.isFinite(g.price)||Math.abs(g.price-mid)>1e-6)return null;
         options.push({key:x.key,strike:x.strike,right:x.right,lot:x.lot,units:x.contracts,iv,skewIV:iv,...g});
         sides.add(x.strike+x.right);
       }
       if(sides.size!==2*conflicts.size||!options.some(o=>o.strike===nearest(s)))return null;
       options.sort((a,b)=>a.strike-b.strike||a.right.localeCompare(b.right));
       return {spot:s.price,options,volume:counts};
     }
     const counts={...baseline},changes={...volume};
     const previous=new Map(prior.audit.map(x=>[x.key,x.volume]));
     for(const x of row.audit)if(conflicts.has(x.strike)){
       const start=previous.get(x.key)!;
       counts[x.key]=String(start);changes[x.key]=String(x.volume-start);
     }
     const a=recover(prior,before,counts),b=recover(row,after,changes);
     return a&&b?gammaGexScore([a,b]):null;
   };
   return stop('Missing Greeks for '+missing+' changed volume units · '+examples.join(' · ')+
     (unfitted>examples.length?' · '+(unfitted-examples.length)+' more legs':''),stats,midpoint());
 }
 if(!after.some(x=>x.strike===atm)||!before.some(x=>x.strike===priorAtm))return stop('Missing ATM quotes',stats);
 if(!(calls+puts))return stop('No observed volume change',stats);
 // The reference reads only prior OI, gamma and skew. Only the current
 // interval contributes to the delta-weighted volume factor.
 const score=gammaGexScore([{spot:prior.price,options:before,volume:baseline},{spot:row.price,options:after,volume}]);
 if(!score||!Number.isFinite(score.total))return stop('Incomplete factors',stats);
 return {...stats,score,reason:'',midpoint:null};
}
