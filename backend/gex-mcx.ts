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
 type Quote=Contract&{contract_verified:boolean;open_interest:number;volume:number;implied_volatility:number;last_price:number;top_bid_price:number;top_ask_price:number;top_bid_quantity?:number;top_ask_quantity?:number};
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
     check(Number.isSafeInteger(contracts)&&contracts>=0&&Number.isSafeInteger(volume)&&volume>=0&&Number.isSafeInteger(oi+=contracts),'quantity');
     const right=side==='CALL'?'CE' as const:'PE' as const,iv=positive(x.implied_volatility)?x.implied_volatility/100:null;
     const bid=x.top_bid_price,ask=x.top_ask_price,tick=m.tick_size;
     const quoted=[bid,ask].every(v=>positive(v)&&Number.isSafeInteger(Math.round(v/tick))&&Math.abs(v/tick-Math.round(v/tick))<1e-6)&&ask>bid;
     return {right,strike,contracts,units:contracts,price:positive(x.last_price)?x.last_price:NaN,reportedIV:iv,volume,bid,ask,quoted,tick,lot:m.lot_size,
       key:x.security_id,last:'Unknown',
       ...(quoted&&Number.isSafeInteger(x.top_bid_quantity)&&x.top_bid_quantity!>0&&
          Number.isSafeInteger(x.top_ask_quantity)&&x.top_ask_quantity!>0?
          {bidQty:x.top_bid_quantity,askQty:x.top_ask_quantity}:{})};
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
   if(levels)levels.units='normalized per reported OI / 1% futures move';
   return {expiry,future,price,clock,coverage,used,oi,audit,levels,at:s.at,received,time,pain,parity,header,paired,fitPairs:fits.size};
 });
 return {symbol,unit:'reported OI',rate:0,at,source,factor:1,age:0,series};
}

// Research only. Use the same fitted strikes on both observations and the
// measured counter difference, never the cumulative total as interval flow.
type CommoditySeries=ReturnType<typeof orbCommodity>['series'][number];
export function mcxInterval(row:CommoditySeries,prior?:CommoditySeries){
 const empty={calls:null as number|null,puts:null as number|null,seconds:0,coverage:0,pairs:0};
 const stop=(reason:string,stats=empty)=>({...stats,reason,score:null});
 if(!prior)return stop('Waiting for a second chain receipt');
 const elapsed=row.received-prior.received;
 if(!row.paired||!prior.paired||!row.levels||!prior.levels||row.future!==prior.future||
    row.expiry!==prior.expiry||row.clock!==prior.clock||row.at<=prior.at||elapsed<=0||
    elapsed>60000||row.at-prior.at>60000||row.at>prior.received+60000||
    Math.floor((row.at+19800000)/86400000)!==Math.floor((prior.at+19800000)/86400000))
   return stop('Missing or nonconsecutive matched chains');
 const old=new Map(prior.audit.map(x=>[x.key,x]));
 if(old.size!==prior.audit.length||old.size!==row.audit.length)return stop('Contract universe changed');
 let calls=0,puts=0,used=0,was=0,missing=0;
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
   if(!a||!b){missing+=change;continue;}
   before.push(a);after.push(b);used+=x.contracts;was+=y.contracts;
   baseline[x.key]=String(y.volume);volume[x.key]=String(change);
 }
 if(!Number.isSafeInteger(calls+puts))return stop('Volume overflow');
 const stats={calls,puts,seconds:elapsed/1000,coverage:Math.min(used/row.oi,was/prior.oi),pairs:after.length/2};
 if(!(stats.coverage>=.8)||after.length<6)return stop('Insufficient common fitted OI',stats);
 if(missing)return stop('Missing Greeks for '+missing+' changed volume units',stats);
 if(!after.some(x=>x.strike===atm)||!before.some(x=>x.strike===priorAtm))return stop('Missing ATM quotes',stats);
 if(!(calls+puts))return stop('No observed volume change',stats);
 // The reference reads only prior OI, gamma and skew. Only the current
 // interval contributes to the delta-weighted volume factor.
 const score=gammaGexScore([{spot:prior.price,options:before,volume:baseline},{spot:row.price,options:after,volume}]);
 if(!score||!Number.isFinite(score.total))return stop('Incomplete factors',stats);
 return {...stats,score,reason:''};
}
