import {black76,impliedVolatility,summarizeFuture} from './gex.ts';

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
