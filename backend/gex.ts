// Offline INR analytics. Adapted from Tape to Edge, Edge-GEX-Lab gexlab/engine/gex.py
// (contract_gex, _pick_wall, sweep and zero-run handling). MIT notice below.
import { readProjection, assertInstrument, type Instrument } from './phase2/contract-v2.ts';

export interface Contract {
  instrument: Instrument;
  extension: {
    key:string; revision:number; underlying:string; master:string; calendar:string;
    trading_date:string; kind:'option'; code:string; expiry:string; strike:string; right:'CE'|'PE';
  };
}
type Clock = { observed:string; available:string };
export type Chain = {
  id:string; underlying:string; segment:string; day:string; master:string; calendar:string;
  asOf:string; maxQuoteAge:string; maxOiAge:string; spot:Clock & {underlying:string; price:number};
  settlement:Record<string,string>; oiUnit:'contracts'|'units'; unitSource:string;
  // Dated, caller-pinned inputs.  The absence of this field retains the
  // original r=q=0 model so old replay reports remain reproducible.
  modelInputs?:{rate:number;dividend:number;asOf:string;source:string;validUntil?:string};
  contracts:Contract[];
  optionBooks?:string[]; // unmodified Phase 3 Rust projection lines
  quotes:(Clock & {key:string; revision:number; oi:string; oiObserved:string; iv:number})[];
};
function requireValid(ok:unknown, message:string):asserts ok {
  if (!ok) throw Error(message);
}
function text(s:string) {
  requireValid(typeof s==='string' && s.trim() && s===s.trim(),'invalid identity');
}
function integer(v:unknown) {
  requireValid(typeof v==='string' && /^(0|[1-9]\d{0,19})$/.test(v),'expected exact unsigned integer string');
  const n=BigInt(v);
  requireValid(n < 1n<<64n,'integer overflow');
  return n;
}
function instant(s:string) {
  const n=integer(s);
  requireValid(n>0n && n<1n<<63n,'invalid instant');
  return n;
}
function day(n:bigint) {
  return new Date(Number(n/1000000n)+19800000).toISOString().slice(0,10);
}
function positive(v:number) {
  requireValid(Number.isFinite(v) && v>0,'invalid positive number');
  return v;
}
type Model={rate:number;dividend:number};
type Leg={key:string;expiry:string;strike:number;right:'CE'|'PE';units:number;iv:number;time:number;logK:number;v:number;carry:number;weight:number};
export type OptionGreeks={price:number;delta:number;gamma:number;theta:number;vega:number;vanna:number;charm:number;rho:number;volga:number;speed:number};

const density=(x:number)=>Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);
function normal(x:number) {
  // Keep the session engine's converging series so pricing and DEX agree.
  const z=Math.abs(x);
  // Evaluate the smaller tail directly to avoid catastrophic cancellation.
  if(z>=39)return x<0?0:1;
  if(z>=3){
    let denominator=z;
    for(let n=100;n>=1;n--)denominator=z+n/denominator;
    const tail=density(z)/denominator;
    return x<0?tail:1-tail;
  }
  let sum=z,term=z;
  for(let n=3;n<=301;n+=2) {
    term*=z*z/n;
    const next=sum+term;
    if(next===sum)break;
    sum=next;
  }
  const half=Math.min(.5,sum*density(z));
  return x<0?.5-half:.5+half;
}
export function priceOption(s:number,k:number,iv:number,t:number,right:'CE'|'PE',rate=0,dividend=0):OptionGreeks {
  for(const n of [s,k,iv,t]) positive(n);
  requireValid((right==='CE'||right==='PE')&&Number.isFinite(rate)&&Number.isFinite(dividend),'invalid option model input');
  const root=Math.sqrt(t),v=iv*root,d1=(Math.log(s/k)+(rate-dividend+iv*iv/2)*t)/v,d2=d1-v;
  const nd1=normal(d1),nd2=normal(d2),pdf=density(d1),discS=Math.exp(-dividend*t),discK=Math.exp(-rate*t);
  const call=discS*s*nd1-discK*k*nd2;
  const price=right==='CE'?call:discK*k*normal(-d2)-discS*s*normal(-d1);
  const delta=right==='CE'?discS*nd1:-discS*normal(-d1);
  const gamma=discS*pdf/(s*v),vega=s*discS*pdf*root/100;
  const carryTheta=dividend*s*delta;
  const discountTheta=right==='CE'?-rate*k*discK*nd2:rate*k*discK*normal(-d2);
  const theta=(-s*discS*pdf*iv/(2*root)+discountTheta+carryTheta)/365;
  const dd1=(rate-dividend+iv*iv/2)/(iv*root)-d1/(2*t);
  const deltaT=discS*pdf*dd1-dividend*delta;
  return {price,delta,gamma,theta,vega,vanna:-discS*pdf*d2/iv,charm:-deltaT/365,
    rho:t*k*discK*(right==='CE'?nd2:-normal(-d2))/100,
    volga:vega*d1*d2/(100*iv),speed:-gamma*(1+d1/v)/s};
}
// Forward held fixed. Discount both terms and differentiate the discount factor for rho.
export function black76(forward:number,k:number,iv:number,t:number,right:'CE'|'PE',rate:number):OptionGreeks {
  const g=priceOption(forward,k,iv,t,right,rate,rate);
  return {...g,rho:-t*g.price/100};
}
export function impliedVolatility(price:number,s:number,k:number,t:number,right:'CE'|'PE',rate=0,dividend=0,lower=0.0001,upper=5):number|null {
  for(const n of [price,s,k,t,lower,upper])positive(n);
  requireValid(lower<upper&&Number.isFinite(rate)&&Number.isFinite(dividend)&&(right==='CE'||right==='PE'),'invalid IV bounds');
  const discS=s*Math.exp(-dividend*t),discK=k*Math.exp(-rate*t);
  const floor=right==='CE'?Math.max(0,discS-discK):Math.max(0,discK-discS);
  const ceiling=right==='CE'?discS:discK;
  // A tiny numerical allowance admits prices generated by the same formula
  // near a no-arbitrage bound, but never turns an outside price into a value.
  if(price<=floor||price>=ceiling)return null;
  let lo=lower,hi=upper;
  const min=priceOption(s,k,lo,t,right,rate,dividend).price,max=priceOption(s,k,hi,t,right,rate,dividend).price;
  if(price<min-1e-10||price>max+1e-10)return null;
  for(let n=0;n<80;n++) {
    const mid=(lo+hi)/2,value=priceOption(s,k,mid,t,right,rate,dividend).price;
    if(Math.abs(value-price)<=1e-9)return mid;
    if(value<price)lo=mid;else hi=mid;
  }
  return (lo+hi)/2;
}
function validate(c:Chain) {
  for(const s of [c.id,c.underlying,c.calendar,c.master,c.unitSource]) text(s);
  requireValid(['NSE_FNO','BSE_FNO'].includes(c.segment),'Indian equity derivatives only');
  requireValid(c.oiUnit==='contracts'||c.oiUnit==='units','unknown OI unit');
  const t=instant(c.asOf), qa=integer(c.maxQuoteAge), oa=integer(c.maxOiAge);
  if(c.modelInputs)requireValid(c.modelInputs.validUntil!==undefined?instant(c.modelInputs.validUntil)>=t:
    day(instant(c.modelInputs.asOf))===c.day,'stale model inputs');
  const input=c.modelInputs??{rate:0,dividend:0,asOf:c.asOf,source:'baseline-r=q=0'};
  requireValid(Number.isFinite(input.rate)&&Number.isFinite(input.dividend)&&Math.abs(input.rate)<2&&Math.abs(input.dividend)<2 &&
    instant(input.asOf)<=t && input.source.trim().length>0,'invalid dated model inputs');
  requireValid(c.day===day(t) && c.spot.underlying===c.underlying,'session or underlying mismatch');
  function clock(a:Clock) {
    const observed=instant(a.observed), available=instant(a.available);
    requireValid(observed<=available && available<=t && day(observed)===c.day && t-observed<=qa,'stale or future quote');
    return available;
  }
  clock(c.spot);
  positive(c.spot.price);
  requireValid(Array.isArray(c.contracts)&&Array.isArray(c.quotes)&&c.contracts.length>0,'empty universe');
  const quotes=new Map(c.quotes.map(q=>[q.key,q]));
  requireValid(quotes.size===c.quotes.length && quotes.size===c.contracts.length,'duplicate or incomplete chain');
  const seen=new Set<string>();
  const legs:Leg[]=[];
  for(const {instrument:i,extension:e} of c.contracts) {
    assertInstrument(i);
    requireValid(typeof i.native_id==='string' && /^[1-9]\d{0,9}$/.test(i.native_id) &&
      Number(i.native_id)<=4294967295 && i.venue===c.contracts[0].instrument.venue &&
      e.code===c.contracts[0].extension.code,'inconsistent instrument family');
    const q=quotes.get(i.key);
    requireValid(q && q.revision===i.revision && e.revision===i.revision && e.key===i.key &&
      i.key===c.segment+':'+i.native_id && i.segment===c.segment && i.currency==='INR' &&
      i.valuation==='linear' && i.session_calendar===c.calendar && e.calendar===c.calendar &&
      e.trading_date===c.day && e.master===c.master && e.underlying===c.underlying &&
      e.kind==='option' && ['OPTIDX','OPTSTK'].includes(e.code) &&
      (e.right==='CE'||e.right==='PE'),'master mismatch');
    quotes.delete(i.key);
    const available=clock(q), oiTime=instant(q.oiObserved);
    requireValid(oiTime<=available && t-oiTime<=oa,'stale or future OI');
    const end=instant(c.settlement[e.expiry]);
    requireValid(end>t && day(end)===e.expiry && (i.expiry_ns===null||end===i.expiry_ns),'expiry mismatch');
    requireValid(typeof e.strike==='string' && /^\d{1,12}(\.\d{1,12})?$/.test(e.strike),'invalid strike');
    const strike=positive(Number(e.strike)), id=[e.expiry,strike,e.right].join('/');
    requireValid(!seen.has(id),'duplicate contract');
    seen.add(id);
    const units=integer(q.oi)*(c.oiUnit==='contracts'?i.lot_quanta:1n);
    requireValid(units<=BigInt(Number.MAX_SAFE_INTEGER),'OI precision overflow');
    const time=positive(Number(end-t)/31536000e9),iv=positive(q.iv);
    legs.push({key:i.key,expiry:e.expiry,strike,right:e.right,units:Number(units),iv,time,logK:Math.log(strike),v:iv*Math.sqrt(time),
      carry:(input.rate-input.dividend+iv*iv/2)*time,weight:Math.exp(-input.dividend*time)*Number(units)*.01/(iv*Math.sqrt(time))});
  }
  return legs.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
}
// Frozen-IV sweep only needs gamma. Carry and vol-time stay fixed across the grid.
function exposure(l:Leg,s:number,logS:number) {
  const amount=density((logS-l.logK+l.carry)/l.v)*s*l.weight;
  requireValid(Number.isFinite(amount),'model range');
  return l.right==='CE'?amount:-amount;
}
// Equal CE/PE gamma terms cancel at every sweep node. Remove only exact
// opposites before summation, so security-ID order cannot invent sign flips.
// Keep both original legs for gross exposure, walls, skew and max pain.
function netLegs(legs:Leg[]) {
  const unmatched=new Map<string,number[]>(),cancelled=new Set<number>();
  for(const [i,l] of legs.entries()){
    const k=[l.expiry,l.strike,l.units,l.iv,l.time,l.v,l.carry,l.weight].join('|');
    const group=unmatched.get(k);
    if(!group?.length)unmatched.set(k,[i]);
    else if(legs[group[0]].right===l.right)group.push(i);
    else {cancelled.add(group.pop()!);cancelled.add(i);}
  }
  return cancelled.size?legs.filter((_,i)=>!cancelled.has(i)):legs;
}
function total(legs:Leg[],s:number,model:Model) {
  const logS=Math.log(s);
  let sum=0, correction=0;
  for(const leg of legs) {
    const x=exposure(leg,s,logS)-correction;
    const next=sum+x;
    correction=(next-sum)-x;
    sum=next;
  }
  return sum;
}
type Row={strike:number;CE:number;PE:number};
function wall(rows:Row[],side:'CE'|'PE',s:number) {
  let best:Row|undefined;
  for(const row of rows) {
    const value=Math.abs(row[side]);
    if(!value) continue;
    const prev=best?Math.abs(best[side]):0, tol=1e-9*Math.max(value,prev);
    // Rows are ascending, so equal distances retain the lower strike.
    if(!best || value>prev+tol || (Math.abs(value-prev)<=tol && Math.abs(row.strike-s)<Math.abs(best.strike-s)))
      best=row;
  }
  return best?.strike??null;
}
function profile(legs:Leg[],s:number,model:Model) {
  const rows=new Map<number,Row>();
  let gross=0;
  for(const l of legs) {
    const row=rows.get(l.strike)??{strike:l.strike,CE:0,PE:0};
    const g=exposure(l,s,Math.log(s));
    row[l.right]+=g;
    gross+=Math.abs(g);
    rows.set(l.strike,row);
  }
  const strikes=[...rows.values()].sort((a,b)=>a.strike-b.strike);
  const net=total(netLegs(legs),s,model);
  requireValid(Number.isFinite(gross)&&Number.isFinite(net),'aggregate overflow');
  return {net,gross,callWall:wall(strikes,'CE',s),putWall:wall(strikes,'PE',s),strikes};
}

// Sample around individual gamma peaks as well as across the full band.
// Repeat at double density and refuse unstable sign changes.
function sweep(legs:Leg[],s:number,band:number,tolerance:number,density:number,model:Model,shared:Map<number,number>) {
  const lo=s*(1-band),hi=s*(1+band),grid=new Set<number>([lo,hi,s]);
  const add=(p:number)=>{if(p>lo&&p<hi) grid.add(p);};
  for(let i=1;i<256*density;i++) add(lo+(hi-lo)*i/(256*density));
  for(const l of legs) {
    if(!l.units) continue;
    add(l.strike);
    const v=l.iv*Math.sqrt(l.time);
    for(let j=-8*density;j<=8*density;j++) add(l.strike*Math.exp(v*j/density-l.carry));
    requireValid(grid.size*legs.length<=50000000,'sweep budget exceeded');
  }
  let left=0,previous=0;
  const roots:number[]=[];
  for(const right of [...grid].sort((a,b)=>a-b)) {
    const value=shared.get(right)??total(legs,right,model);
    // The dense grid contains the coarse nodes. Reuse only within this exact immutable leg set.
    if(density===1)shared.set(right,value);
    if(!value) continue;
    if(previous && Math.sign(previous)!==Math.sign(value)) {
      let a=left,b=right;
      for(let step=0;b-a>tolerance/4;step++) {
        requireValid(step<80,'root resolution');
        const mid=(a+b)/2,m=total(legs,mid,model);
        if(m===0) {
          // Distinguish an exact root from numerical underflow across a gap.
          requireValid(legs.some(l=>exposure(l,mid,Math.log(mid))!==0),'unresolved zero plateau');
          a=b=mid;
        } else if(Math.sign(m)===Math.sign(previous)) a=mid;
        else b=mid;
      }
      roots.push((a+b)/2);
    }
    left=right;
    previous=value;
  }
  return roots;
}
function bookContext(c:Chain) {
  if(c.optionBooks===undefined) return [];
  requireValid(Array.isArray(c.optionBooks),'invalid book list');
  const instruments=new Map(c.contracts.map(r=>[r.instrument.key,r.instrument]));
  const now=instant(c.asOf);
  return c.optionBooks.map(line=>{
    requireValid(typeof line==='string','expected Rust projection');
    const p=readProjection(line), i=instruments.get(p.market);
    requireValid(i && p.master_revision===c.master && p.calendar_revision===c.calendar &&
      typeof p.tick==='string' && Number(p.tick)===Number(i.tick_num)/Number(i.tick_den),'book identity');
    instruments.delete(p.market);
    requireValid(day(p.received_ns)===c.day && p.received_ns<=now &&
      now-p.received_ns<=integer(c.maxQuoteAge) && (p.exchange_ns===null ||
       (p.exchange_ns>0n && p.exchange_ns<=p.received_ns && now-p.exchange_ns<=integer(c.maxQuoteAge))),
       'book clock');
    return {key:p.market,ordinal:String(p.ordinal),epoch:String(p.epoch),received:String(p.received_ns),
      sourceDepth:p.source_depth,recordedDepth:p.recorded_depth,bids:p.saved_bids,asks:p.saved_asks,
      bidTicks:String(p.rows[0].px_ticks),askTicks:String(p.rows[p.saved_bids].px_ticks)};
  });
}
export function maxPain(legs:Pick<Leg,'units'|'strike'|'right'>[]) {
  const candidates=[...new Set(legs.map(l=>l.strike))].sort((a,b)=>a-b);
  const curve:{strike:number;payout:number}[]=[];
  let best=Infinity,levels:number[]=[];
  for(const x of candidates) {
    const payout=legs.reduce((sum,l)=>{
      const term=l.units*(l.right==='CE'?Math.max(0,x-l.strike):Math.max(0,l.strike-x));
      // A finite IEEE-754 value can still have lost enough integer precision
      // to select a different max-pain strike.  Fail closed instead of
      // displaying a falsely exact level.  Normal Indian chains are far below
      // this boundary.
      requireValid(Number.isFinite(term)&&Math.abs(term)<=Number.MAX_SAFE_INTEGER,'settlement amount precision overflow');
      const next=sum+term;
      requireValid(Number.isFinite(next)&&Math.abs(next)<=Number.MAX_SAFE_INTEGER,'settlement amount precision overflow');
      return next;
    },0);
    curve.push({strike:x,payout});
    if(payout<best-1e-7){best=payout;levels=[x];}
    else if(Math.abs(payout-best)<=1e-7)levels.push(x);
  }
  return {levels,payout:best,curve};
}
function skew25d(legs:Leg[],s:number,model:Model) {
  const byRight=(right:'CE'|'PE')=>legs.filter(l=>l.right===right).map(l=>({iv:l.iv,delta:priceOption(s,l.strike,l.iv,l.time,right,model.rate,model.dividend).delta}))
    .sort((a,b)=>a.delta-b.delta);
  const interpolate=(xs:{iv:number;delta:number}[],target:number)=>{
    for(let i=1;i<xs.length;i++) if(xs[i-1].delta<=target&&target<=xs[i].delta) {
      const a=xs[i-1],b=xs[i]; return a.delta===b.delta?a.iv:a.iv+(b.iv-a.iv)*(target-a.delta)/(b.delta-a.delta);
    }
    return null;
  };
  const put=interpolate(byRight('PE'),-.25),call=interpolate(byRight('CE'),.25);
  return put===null||call===null?null:put-call;
}
function flipDiagnostics(legs:Leg[],roots:number[],tolerance:number,model:Model) {
  if(roots.length)legs=netLegs(legs);
  return roots.map(root=>{
    const step=Math.max(tolerance,root*1e-8),left=total(legs,root-step,model),right=total(legs,root+step,model);
    requireValid(left*right<0||Math.sign(left)*Math.sign(right)===-1,'unresolved zero-gamma crossing');
    return {root,residual:total(legs,root,model),leftSign:Math.sign(left),rightSign:Math.sign(right),
      direction:left<right?'negative-to-positive':'positive-to-negative'};
  });
}
export function calculateGex(c:Chain,band=0.10,tolerance=0.0001) {
  const legs=validate(c),s=c.spot.price,model:Model={rate:c.modelInputs?.rate??0,dividend:c.modelInputs?.dividend??0};
  requireValid(positive(band)<1 && positive(tolerance)<s*band,'sweep parameters');
  return summarize(c,legs,s,model,band,tolerance,bookContext(c));
}
function summarize(c:Pick<Chain,'id'|'asOf'|'underlying'|'segment'|'master'|'calendar'|'modelInputs'>,legs:Leg[],s:number,model:Model,band:number,tolerance:number,books:ReturnType<typeof bookContext>){
  const summary=profile(legs,s,model);
  requireValid(summary.gross>0,'no usable exposure');
  const groups=new Map<string,Leg[]>();
  for(const leg of legs) {
    const g=groups.get(leg.expiry)??[];
    g.push(leg);
    groups.set(leg.expiry,g);
  }
  function stableRoots(series:Leg[]){
    series=netLegs(series);
    if(!series.length)return [];
    const shared=new Map<number,number>();
    let previous=sweep(series,s,band,tolerance,1,model,shared);
    for(const resolution of [2,4,8]){
      const next=sweep(series,s,band,tolerance,resolution,model,shared);
      if(next.length===previous.length&&next.every((v,i)=>Math.abs(v-previous[i])<=tolerance))return next;
      previous=next;
    }
    throw Error('UNRESOLVED · unstable sweep after refinement');
  }
  const expiries=[...groups.keys()].sort().map(expiry=>{
    const subset=groups.get(expiry)!,flips=stableRoots(subset);
    return {expiry,...profile(subset,s,model),flips,flipDiagnostics:flipDiagnostics(subset,flips,tolerance,model),
      maxPain:maxPain(subset),skew25d:skew25d(subset,s,model)};
  });
  const flips=expiries.length===1?expiries[0].flips:stableRoots(legs);
  return {id:c.id,asOf:c.asOf,underlying:c.underlying,segment:c.segment,master:c.master,calendar:c.calendar,
    spot:s,model:c.modelInputs?'BSM dated r/q ACT/365 frozen IV':'BSM r=q=0 ACT/365 frozen IV',
    modelInputs:{...model,asOf:c.modelInputs?.asOf??c.asOf,source:c.modelInputs?.source??'baseline-r=q=0'},
    units:'INR per 1% move',sign:'assumed CE+ PE-',
    contractCount:legs.length,coverage:'declared universe only',...summary,expiries,band,tolerance,flips,
    nearestZeroGamma:flips.reduce<number|null>((a,b)=>a===null||Math.abs(b-s)<Math.abs(a-s)?b:a,null),
    flipDiagnostics:flipDiagnostics(legs,flips,tolerance,model),
    regime:Math.abs(summary.net)<0.02*summary.gross?'neutral':summary.net>0?'positive':'negative',
    books,guidance:false};
}

/**
 * A position-mode adapter deliberately sits above the frozen-IV engine. A
 * provider's cumulative traded volume is never accepted here. Callers must
 * supply the already validated, per-snapshot increment for every leg. This
 * prevents the exploratory OI + Volume view from adding contracts repeatedly.
 */
export type PositionMode='OI'|'OI_PLUS_VOLUME';
export type VolumeIncrements=Readonly<Record<string,string>>;
export type PositionModeResult={mode:PositionMode;positionSource:string;calculation:ReturnType<typeof calculateGex>};
export function calculatePositionMode(c:Chain,mode:PositionMode,volumeIncrements?:VolumeIncrements,band=0.10,tolerance=0.0001):PositionModeResult {
  requireValid(mode==='OI'||mode==='OI_PLUS_VOLUME','invalid position mode');
  if(mode==='OI') return {mode,positionSource:'open interest only',calculation:calculateGex(c,band,tolerance)};
  requireValid(volumeIncrements!==undefined,'OI + Volume requires validated incremental volume for every leg');
  const found=new Set(c.quotes.map(q=>q.key));
  requireValid(Object.keys(volumeIncrements).length===found.size && Object.keys(volumeIncrements).every(k=>found.has(k)),
    'OI + Volume increment coverage mismatch');
  // The provider volume contract is underlying units. Convert the OI baseline
  // to the same unit before addition, then tell the engine the clone is units.
  // This prevents an accidental second dated-lot multiplication.
  const byKey=new Map(c.contracts.map(x=>[x.instrument.key,x.instrument.lot_quanta]));
  const quotes=c.quotes.map(q=>{
    const v=integer(volumeIncrements![q.key]);
    const lot=byKey.get(q.key)!;
    const oi=integer(q.oi)*(c.oiUnit==='contracts'?lot:1n),sum=oi+v;
    requireValid(sum<1n<<64n,'OI + Volume quantity overflow');
    return {...q,oi:String(sum)};
  });
  return {mode,positionSource:'open interest plus validated current-session volume proxy',calculation:calculateGex({...c,oiUnit:'units',quotes},band,tolerance)};
}

// Sorted observations. A null clock is a hard boundary (session, identity or reset).
// Sample only at/before each target, within both one minute and the source deadline.
export function historyMarkers<T>(rows:readonly T[],end:number,now:bigint,
 clock:(r:T)=>bigint|null,until:(r:T)=>bigint){
 const minute=60000000000n;
 let i=end;
 return [15,30,60].map(minutes=>{
   const target=now-BigInt(minutes)*minute;
   let sample:T|undefined;
   for(;i>=0;i--){
     const row=rows[i],at=clock(row);
     if(at===null){i=-1;break;}
     if(at>target)continue;
     if(target-at<minute&&target<=until(row))sample=row;
     break;
   }
   return {minutes,sample};
 });
}

/** Recalculate every aggregation and root for a user-selected expiry subset. */

type ExposureOption=Pick<Leg,'key'|'expiry'|'right'|'strike'|'units'|'iv'>&{settlement:string};
function selectedLegs(base:ReturnType<typeof calculateGex>,options:ExposureOption[],dates:string[],volume:Record<string,string>|null){
  const chosen=new Set(dates);
  requireValid(chosen.size>0&&[...chosen].every(e=>base.expiries.some(x=>x.expiry===e)),'unsupported expiry set');
  const model=base.modelInputs;
  const legs=options.filter(o=>chosen.has(o.expiry)).map(o=>{
    const time=Number(instant(o.settlement)-instant(base.asOf))/31536000e9,iv=positive(o.iv);
    const units=o.units+(volume?Number(integer(volume[o.key])):0);
    requireValid(Number.isSafeInteger(units)&&units>=0&&time>0,'invalid normalized exposure');
    const v=iv*Math.sqrt(time);
    return {...o,time,units,logK:Math.log(positive(o.strike)),v,carry:(model.rate-model.dividend+iv*iv/2)*time,
      weight:Math.exp(-model.dividend*time)*units*.01/v};
  });
  requireValid(legs.length>0&&base.band>0&&base.band<1&&base.tolerance>0,'invalid selection');
  return legs;
}
export function repriceSelection(base:ReturnType<typeof calculateGex>,options:ExposureOption[],dates:string[],volume:Record<string,string>|null){
  const legs=selectedLegs(base,options,dates,volume);
  return summarize(base,legs,base.spot,base.modelInputs,base.band,base.tolerance,base.books);
}
/** Reuse the validated, compensated frozen-IV sweep for the visual curve. */
export function exposureCurve(base:ReturnType<typeof calculateGex>,options:ExposureOption[],volume:Record<string,string>|null,spots:number[]){
  const legs=netLegs(selectedLegs(base,options,base.expiries.map(e=>e.expiry),volume));
  return spots.map(spot=>({spot,net_gex:total(legs,positive(spot),base.modelInputs)}));
}

// JSON transports nanoseconds, integer quanta and OI as decimal strings.
export function readChain(line:string):Chain {
  const c=JSON.parse(line);
  for(const {instrument:i} of c.contracts) {
    for(const key of ['tick_num','tick_den','qty_num','qty_den','lot_quanta','multiplier_num','multiplier_den'])
      i[key]=integer(i[key]);
    if(i.expiry_ns!==null) i.expiry_ns=instant(i.expiry_ns);
  }
  return c;
}

/*
MIT License

Copyright (c) 2026 Tape to Edge

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/



/** Futures reference only. The carry cancels, leaving the Black-76 discount. */
export const futureModelName='Black-76 · futures · ACT/365 · frozen IV';
export function summarizeFuture(symbol:string,source:string,at:number,forward:number,rate:number,
 input:Pick<Leg,'key'|'right'|'strike'|'units'|'iv'|'time'|'expiry'>[]){
 const asOf=String(BigInt(at)*1000000n),model={rate,dividend:rate};
 requireValid(Number.isFinite(rate)&&input.length>0&&new Set(input.map(i=>i.expiry)).size===1,'future model');
 const legs=input.map(i=>{
   const v=positive(i.iv)*Math.sqrt(positive(i.time));
   return {...i,v,logK:Math.log(positive(i.strike)),carry:v*v/2,weight:Math.exp(-rate*i.time)*positive(i.units)*.01/v};
 });
 const result=summarize({id:source,asOf,segment:'MCX_COMM',underlying:symbol,calendar:'scenario',master:source,
    modelInputs:{...model,asOf,source:'archive scenario'}},legs,positive(forward),model,.10,.0001,[]);
 const signed=netLegs(legs);
 const curve=Array.from({length:201},(_,i)=>{const spot=forward*(1+(i-100)/1000);return {spot,net_gex:total(signed,spot,model)};});
 return {...result,curve,model:futureModelName};
}
