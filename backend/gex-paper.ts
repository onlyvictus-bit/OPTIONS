// Pure paper research calculations. No broker calls, order routing, or inferred fills.
import {levelsOf} from '../src/shared/profile.ts';
import {priceOption} from './gex.ts';

export type PaperRight='CE'|'PE';
export interface PaperOption {
  key:string; expiry:string; settlement:string; right:PaperRight; strike:number; iv:number;
  lot:number; tick:number; bid:number|null; ask:number|null; observed:string; units:number;
  delta:number; gamma:number; theta:number; vega:number; askUnits?:number;
}
export interface PaperCosts { entryFixed:number; exitFixed:number; perUnitSlippage:number }
// Dated paper inputs, never account charges. One executed order on each side,
// taxable turnover fees, sell premium tax and buy stamp rounded to rupees.
// Excludes exercise, delivery, partial order retries and off-market fills.
export type DhanTariff={
 source:string;segment:string;validFrom:string;validUntil:string;brokeragePaise:number;brokerageCapPpm?:number;
 exchangePpm:number;sebiPpm:number;otherPpm:number;sellTaxPpm:number;buyStampPpm:number;gstPpm:number;
};
type Ladder={key:string;received:string;tick:number;asks:readonly (readonly number[])[];bids:readonly (readonly number[])[]};
function checkedMoney(n:number){
 if(!Number.isSafeInteger(n)||n<0)throw Error('Unsafe paper amount');
 return n;
}
function orderFees(turnover:number,t:DhanTariff,buy:boolean){
 const fee=(ppm:number)=>checkedMoney(Math.round(turnover*ppm/1e6));
 const brokerage=t.brokerageCapPpm===undefined?t.brokeragePaise:Math.min(t.brokeragePaise,fee(t.brokerageCapPpm));
 const taxable=checkedMoney(brokerage+fee(t.exchangePpm)+fee(t.sebiPpm)+fee(t.otherPpm));
 return checkedMoney(taxable+Math.round(taxable*t.gstPpm/1e6)+100*Math.round(turnover*(buy?t.buyStampPpm:t.sellTaxPpm)/1e8));
}
export function premiumOrderCharges(t:DhanTariff,segment:string,asOf:string,entry:number,exit:number){
 const now=ns(asOf,'estimate');
 if(!t.source.trim()||!['MCX_COMM','NSE_FNO','BSE_FNO'].includes(segment)||t.segment!==segment||
   typeof asOf!=='string'||typeof t.validFrom!=='string'||typeof t.validUntil!=='string'||
   ns(t.validFrom,'tariff')>now||ns(t.validUntil,'tariff')<now||
   (t.brokerageCapPpm!==undefined&&(!Number.isFinite(t.brokerageCapPpm)||t.brokerageCapPpm<0||t.brokerageCapPpm>1e6))||
   ![t.exchangePpm,t.sebiPpm,t.otherPpm,t.sellTaxPpm,t.buyStampPpm,t.gstPpm].every(n=>Number.isFinite(n)&&n>=0&&n<=1e6))
   throw Error('Invalid dated tariff');
 checkedMoney(t.brokeragePaise);
 const buy=orderFees(checkedMoney(entry),t,true),sell=orderFees(checkedMoney(exit),t,false);
 return {buy,sell,total:checkedMoney(buy+sell)};
}
export function estimateDhanRoundTrip(book:Ladder,t:DhanTariff,asOf:string,maxAge:string,quantity:number,unitsPerQuantity:number){
 const now=ns(asOf,'estimate'),age=now-ns(book.received,'book');
 const tick=Math.round(book.tick*100);
 if(!book.key.startsWith(t.segment+':')||!/^[A-Z_]+:[1-9]\d*$/.test(book.key)||
   typeof book.received!=='string'||typeof maxAge!=='string'||age<0n||age>ns(maxAge,'age')||
   ns(book.received,'book')<ns(t.validFrom,'tariff')||
   ![quantity,unitsPerQuantity,tick].every(n=>Number.isSafeInteger(n)&&n>0)||Math.abs(tick-book.tick*100)>1e-7)
   throw Error('Invalid tariff, size or depth clock');
 const units=checkedMoney(quantity*unitsPerQuantity);
 const a=walkDepth(book.asks,1,tick,quantity,unitsPerQuantity),b=walkDepth(book.bids,-1,tick,quantity,unitsPerQuantity);
 if(a.top<=b.top)throw Error('Crossed execution ladder');
 const {buy:entry,sell:exit}=premiumOrderCharges(t,t.segment,asOf,a.value,b.value);
 const spread=checkedMoney((a.top-b.top)*units);
 return {entry:a.value/100,exit:b.value/100,spread:spread/100,slippage:checkedMoney(a.value-b.value-spread)/100,
   entryFees:entry/100,exitFees:exit/100,totalCost:checkedMoney(a.value-b.value+entry+exit)/100};
}
function walkDepth(side:Ladder['asks'],dir:number,tick:number,quantity:number,unitsPerQuantity=1){
 if(!Number.isSafeInteger(quantity)||quantity<=0)throw Error('Invalid depth quantity');
   let remaining=quantity,value=0,last=0,top=0;
   for(const [price,size] of side){
     const px=checkedMoney(Math.round(price*100));
     if(!Number.isFinite(price)||!px||Math.abs(px-price*100)>1e-6||px%tick||last&&(px-last)*dir<=0||!Number.isSafeInteger(size)||size<=0||size>0xffffffff)
       throw Error('Invalid execution ladder');
     last=px;if(!top)top=px;
     const take=Math.min(remaining,size);
     value=checkedMoney(value+take*unitsPerQuantity*px);
     remaining-=take;
   }
   if(remaining)throw Error('Insufficient displayed quantity');
   return {value,top};
}
function tickPaise(book:Ladder){
 const tick=Math.round(book.tick*100);
 if(!Number.isFinite(book.tick)||!/^(?:MCX_COMM|NSE_FNO|BSE_FNO):[1-9]\d*$/.test(book.key)||typeof book.received!=='string'||ns(book.received,'book')===0n||
   !Number.isSafeInteger(tick)||tick<1||Math.abs(tick-book.tick*100)>1e-7)throw Error('Invalid derivative book');
 return tick;
}
function benchmark(book:Ladder,asOf:string,maxAge:string){
 if(typeof asOf!=='string'||typeof maxAge!=='string')throw Error('Invalid benchmark clocks');
 const tick=tickPaise(book),age=ns(asOf,'decision')-ns(book.received,'quote');
 if(age<0n||age>ns(maxAge,'age'))throw Error('Stale or future quote');
 const bid=walkDepth(book.bids,-1,tick,1).top,ask=walkDepth(book.asks,1,tick,1).top;
 if(bid>=ask)throw Error('Crossed benchmark');
 return {bid,ask,tick};
}
// Prices in quoted points, sizes in the supplied book unit. No cash conversion or fills.
export function compareDisplayedDepth(reference:Ladder,book:Ladder,quantity:number,asOf:string,maxAge:string){
 const start=benchmark(reference,reference.received,'0');
 if(reference.key!==book.key||book.tick!==reference.tick||ns(reference.received,'reference')>ns(book.received,'depth'))
   throw Error('Unrelated depth');
 const end=benchmark(book,asOf,maxAge);
 function side(dir:1|-1,top:number,current:number){
   const walk=walkDepth(dir===1?book.asks:book.bids,dir,end.tick,quantity);
   const delta=(base:number)=>dir*(walk.value-checkedMoney(base*quantity))/quantity/100;
   return {average:walk.value/quantity/100,impact:delta(current),total:delta(top)};
 }
 return {buy:side(1,start.ask,end.ask),sell:side(-1,start.bid,end.bid)};
}

type Execution={key:string;id:string;order:string;side:string;at:string;quantity:number;price:number};
// One normalized order. The benchmark must have been observable at the decision.
// A complete quantity is required so partial fills cannot be presented as a full order.
export function compareExecution(book:Ladder,fills:Execution[],decision:string,maxAge:string,expected:number){
 const {ask,bid,tick}=benchmark(book,decision,maxAge);
 if(!Array.isArray(fills)||!fills.length)throw Error('Missing executions');
 const {order,side}=fills[0],ids=new Set<string>();
 let quantity=0,value=0;
 for(const f of fills){
   const px=Math.round(f.price*100);
   if(!f.id.trim()||ids.has(f.id.trim())||!order.trim()||f.order!==order||f.key!==book.key||
     !['BUY','SELL'].includes(side)||f.side!==side||typeof f.at!=='string'||ns(f.at,'execution')<ns(decision,'decision')||
     !Number.isSafeInteger(f.quantity)||f.quantity<=0||f.quantity>0xffffffff||
     !Number.isFinite(f.price)||!Number.isSafeInteger(px)||px<=0||px%tick||Math.abs(px-f.price*100)>1e-6)
     throw Error('Invalid or conflicting execution');
   ids.add(f.id.trim());quantity=checkedMoney(quantity+f.quantity);value=checkedMoney(value+f.quantity*px);
 }
 if(quantity!==expected)throw Error('Incomplete order');
 const difference=value-checkedMoney((side==='BUY'?ask:bid)*quantity);
 return {quantity,average:value/quantity/100,points:(side==='BUY'?difference:-difference)/quantity/100};
}
export interface PaperInput {
  underlying:string; right:PaperRight; spotEntry:number; spotTarget:number; spotStop:number;
  entryAt:string; targetAt:string; stopAt:string; lots:number; minimumNetRR:number;
  maxQuoteAgeNs:string; costs:PaperCosts; rate:number; dividend:number; options:PaperOption[];
  ivShocks?:number[]; requireAskDepth?:boolean; maxDebit?:number;
}
export type CandidateState='ELIGIBLE'|'BLOCKED';
export interface PaperCandidate {
  key:string; expiry:string; right:PaperRight; strike:number; status:CandidateState; reasons:string[];
  entryPremium:number|null; target:{premium:number|null;net:number|null};
  stop:{premium:number|null;net:number|null}; netRiskReward:number|null; stress:{ivShock:number;target:number|null;stop:number|null}[];
}
export interface PaperComparison { status:'PAPER'|'BLOCKED'; reasons:string[]; candidates:PaperCandidate[] }

const yearNs=31_536_000_000_000_000n;
function finite(value:number,label:string) { if(!Number.isFinite(value)) throw Error('invalid '+label); }
function ns(value:string,label:string) { if(!/^\d{1,19}$/.test(value)) throw Error('invalid '+label); return BigInt(value); }
function validPrice(value:number|null):value is number { return typeof value==='number'&&Number.isFinite(value)&&value>0; }
function time(settlement:string,at:string) { const remaining=ns(settlement,'settlement')-ns(at,'time');return Number(remaining)/Number(yearNs); }
// Long exits use a frozen half-spread below theoretical mid, rounded down to a tick.
function scenario(option:PaperOption,spot:number,at:string,shock:number,input:PaperInput):number|null {
  const t=time(option.settlement,at); if(t<=0)return null;
  const iv=option.iv+shock;if(!(iv>0&&iv<=10))return null;
  const mid=priceOption(spot,option.strike,iv,t,option.right,input.rate,input.dividend).price;
  const exit=mid-(option.ask!-option.bid!)/2;
  return Math.max(0,Math.floor(exit/option.tick+1e-9)*option.tick);
}
function cost(units:number,costs:PaperCosts) { return costs.entryFixed+costs.exitFixed+units*costs.perUnitSlippage*2; }

/**
 * This validates values shared by the comparison and payoff grid.  The paper
 * tools receive values from editable controls, so a malformed value must turn
 * into a visible blocked result instead of leaking NaN into a chart.
 */
function validInput(input:PaperInput):string|null {
  if(input.maxDebit!==undefined&&(!Number.isFinite(input.maxDebit)||input.maxDebit<=0))return 'invalid maximum debit';
  if(!input.costs)return 'missing cost policy';
  for(const [value,label] of [[input.spotEntry,'entry spot'],[input.spotTarget,'target spot'],[input.spotStop,'stop spot'],[input.minimumNetRR,'minimum R:R'],[input.rate,'rate'],[input.dividend,'dividend'],[input.costs.entryFixed,'entry cost'],[input.costs.exitFixed,'exit cost'],[input.costs.perUnitSlippage,'slippage']] as const) {
    if(!Number.isFinite(value))return 'invalid '+label;
  }
  if(!input.underlying||!Number.isInteger(input.lots)||input.lots<1)return 'invalid underlying or lot count';
  if(!(input.spotEntry>0&&input.spotTarget>0&&input.spotStop>0&&input.minimumNetRR>=1))return 'invalid paper levels or risk floor';
  if(Math.min(input.costs.entryFixed,input.costs.exitFixed,input.costs.perUnitSlippage)<0)return 'negative cost';
  if(!['CE','PE'].includes(input.right))return 'invalid option side';
  const direction=input.right==='CE'?1:-1;
  if(direction*(input.spotTarget-input.spotEntry)<=0||direction*(input.spotEntry-input.spotStop)<=0)return 'inverted spot bracket';
  const entry=ns(input.entryAt,'entry time');
  if(ns(input.targetAt,'target time')<=entry||ns(input.stopAt,'stop time')<=entry)return 'non-forward hold';
  ns(input.maxQuoteAgeNs,'quote age');
  if(new Set(input.options.map(o=>o.key)).size!==input.options.length)return 'duplicate ID';
  const shocks=input.ivShocks??[0];
  if(!shocks.length||shocks.some(v=>!Number.isFinite(v)))return 'invalid IV stress set';
  return null;
}

export interface PaperAttribution { delta:number; gamma:number; theta:number; vega:number; residual:number; modeledChange:number }
/** Decomposes a priced scenario. It is an approximation and its residual remains visible. */
export function attributePaperChange(option:Pick<PaperOption,'right'|'strike'|'iv'>,spot:number,spotChange:number,yearsToExpiry:number,elapsedYears:number,ivChange:number,rate=0,dividend=0):PaperAttribution {
  finite(spot,'spot');finite(spotChange,'spot change');finite(yearsToExpiry,'years to expiry');finite(elapsedYears,'elapsed years');finite(ivChange,'IV change');
  if(!(spot>0&&yearsToExpiry>elapsedYears&&elapsedYears>=0&&option.iv+ivChange>0))throw Error('invalid attribution scenario');
  const before=priceOption(spot,option.strike,option.iv,yearsToExpiry,option.right,rate,dividend);
  const after=priceOption(spot+spotChange,option.strike,option.iv+ivChange,yearsToExpiry-elapsedYears,option.right,rate,dividend);
  const delta=before.delta*spotChange,gamma=.5*before.gamma*spotChange*spotChange,theta=before.theta*(elapsedYears*365),vega=before.vega*(ivChange*100);
  const modeledChange=after.price-before.price;
  return {delta,gamma,theta,vega,residual:modeledChange-delta-gamma-theta-vega,modeledChange};
}

/** Compares visible contracts. Output is modelled before-expiry premium, never an executable fill. */
function comparePaperContractsUnchecked(input:PaperInput):PaperComparison {
  const reasons:string[]=[];
  const invalid=validInput(input);
  if(invalid)return {status:'BLOCKED',reasons:[invalid],candidates:[]};
  const entry=ns(input.entryAt,'entry time'),age=ns(input.maxQuoteAgeNs,'quote age');
  const shocks=input.ivShocks??[0];
  const candidates=input.options.filter(o=>o.right===input.right).map(option=>{
    const blocked:string[]=[];
    if(!option.key||!Number.isFinite(option.strike)||option.strike<=0||!Number.isSafeInteger(option.lot)||option.lot<1||!Number.isFinite(option.tick)||option.tick<=0) blocked.push('invalid contract metadata');
    if(!Number.isFinite(option.iv)||option.iv<=0||option.iv>10) blocked.push('invalid IV');
    if(!validPrice(option.ask)) blocked.push('missing executable ask');
    if(!validPrice(option.bid)) blocked.push('missing displayed bid');
    try {
      if(ns(option.observed,'quote time')>entry||entry-ns(option.observed,'quote time')>age) blocked.push('stale or future quote');
      if(time(option.settlement,input.targetAt)<=0||time(option.settlement,input.stopAt)<=0) blocked.push('scenario reaches expiry');
    } catch { blocked.push('invalid quote or settlement time'); }
    const units=option.lot*input.lots;
    if(!Number.isSafeInteger(units)||!Number.isSafeInteger(input.lots))blocked.push('unsafe quantity');
    if(input.requireAskDepth&&option.askUnits===undefined)blocked.push('ask depth unavailable');
    if(option.askUnits!==undefined&&(!Number.isSafeInteger(option.askUnits)||option.askUnits<units))blocked.push('insufficient ask depth');
    if(option.ask!==null&&option.bid!==null&&(option.bid>=option.ask||
      [option.bid,option.ask].some(v=>Math.abs(v/option.tick-Math.round(v/option.tick))>1e-7)))blocked.push('crossed or off-tick spread');
    const entryPremium=blocked.length?null:option.ask!;
    const targetPremium=blocked.length?null:scenario(option,input.spotTarget,input.targetAt,0,input);
    const stopPremium=blocked.length?null:scenario(option,input.spotStop,input.stopAt,0,input);
    if(entryPremium===null||targetPremium===null||stopPremium===null) blocked.push('unpriceable scenario');
    const c=cost(units,input.costs),targetNet=entryPremium===null||targetPremium===null?null:(targetPremium-entryPremium)*units-c;
    const stopNet=entryPremium===null||stopPremium===null?null:(stopPremium-entryPremium)*units-c;
    if(entryPremium!==null){
      const debit=entryPremium*units+c;
      if(!Number.isFinite(debit)||debit>(input.maxDebit??Infinity))blocked.push('premium plus friction exceeds budget');
    }
    const rr=targetNet===null||stopNet===null||stopNet>=0?null:targetNet/-stopNet;
    if(rr===null||!Number.isFinite(rr)||rr<input.minimumNetRR)blocked.push('insufficient net risk reward');
    const stress=blocked.length?[]:shocks.map(ivShock=>({ivShock,target:scenario(option,input.spotTarget,input.targetAt,ivShock,input),stop:scenario(option,input.spotStop,input.stopAt,ivShock,input)}));
    const status:CandidateState=blocked.length?'BLOCKED':'ELIGIBLE';
    return {key:option.key,expiry:option.expiry,right:option.right,strike:option.strike,status,reasons:blocked,entryPremium,target:{premium:targetPremium,net:targetNet},stop:{premium:stopPremium,net:stopNet},netRiskReward:rr,stress};
  });
  candidates.sort((a,b)=>Number(b.status==='ELIGIBLE')-Number(a.status==='ELIGIBLE')||(b.netRiskReward??-Infinity)-(a.netRiskReward??-Infinity)||a.key.localeCompare(b.key));
  if(!candidates.some(c=>c.status==='ELIGIBLE')) {
    reasons.push('NO SUITABLE CONTRACT');
    for(const reason of candidates.flatMap(c=>c.reasons))if(!reasons.includes(reason))reasons.push(reason);
  }
  return {status:reasons.length?'BLOCKED':'PAPER',reasons,candidates};
}

/** Editable paper inputs always fail closed into an explainable result. */
export function comparePaperContracts(input:PaperInput):PaperComparison {
  try { return comparePaperContractsUnchecked(input); }
  catch(error) { return {status:'BLOCKED',reasons:[error instanceof Error?error.message:'invalid paper input'],candidates:[]}; }
}

export type JournalState='QUALIFIED'|'SKIPPED'|'BLOCKED'|'MISSED'|'INVALIDATED';
export interface PaperJournalEntry { id:string; state:JournalState; entryPremium:number|null; exitPremium:number|null; units:number; costs:number; modelled:boolean }
export function summarizePaperJournal(entries:PaperJournalEntry[]) {
  const counts:Record<JournalState,number>={QUALIFIED:0,SKIPPED:0,BLOCKED:0,MISSED:0,INVALIDATED:0};
  let netPnl=0,modelledCount=0,observedCount=0;
  for(const entry of entries){
    counts[entry.state]++; finite(entry.costs,'journal costs');
    if(entry.entryPremium===null||entry.exitPremium===null)continue;
    if(entry.modelled)modelledCount++;else observedCount++;
    finite(entry.entryPremium,'journal entry');finite(entry.exitPremium,'journal exit');
    if(!Number.isSafeInteger(entry.units)||entry.units<1)throw Error('invalid journal units');
    netPnl+=(entry.exitPremium-entry.entryPremium)*entry.units-entry.costs;
  }
  return {counts,netPnl,modelledCount,observedCount};
}

export interface PaperWhatIfPoint { spot:number; ivShock:number; premium:number|null; pnl:number|null; attribution:PaperAttribution|null; }
export interface PaperWhatIfResult { status:'PAPER'|'BLOCKED'; reason:string|null; key:string; points:PaperWhatIfPoint[]; }
/**
 * Full Black-Scholes repricing over a caller-supplied spot / IV grid.  The
 * display may call this for a heatmap or payoff curve. It returns no fill,
 * execution probability, or trading recommendation.
 */
export function paperWhatIf(input:PaperInput,key:string,spots:number[],ivShocks:number[],at:string=input.targetAt):PaperWhatIfResult {
  if(!Array.isArray(spots)||!Array.isArray(ivShocks)||!spots.length||!ivShocks.length||spots.some(v=>!Number.isFinite(v)||v<=0)||ivShocks.some(v=>!Number.isFinite(v)))
    return {status:'BLOCKED',reason:'invalid scenario grid',key,points:[]};
  try {
    const invalid=validInput(input);
    if(invalid)return {status:'BLOCKED',reason:invalid,key,points:[]};
  } catch(error) { return {status:'BLOCKED',reason:error instanceof Error?error.message:'invalid paper input',key,points:[]}; }
  const option=input.options.find(item=>item.key===key);
  if(!option)return {status:'BLOCKED',reason:'selected contract is unavailable',key,points:[]};
  const checked=comparePaperContracts({...input,options:[option]}).candidates[0];
  if(!checked||checked.reasons.some(r=>r!=='insufficient net risk reward'))
    return {status:'BLOCKED',reason:checked?.reasons.join(' · ')||'incompatible contract',key,points:[]};
  const entry=option.ask;
  if(!validPrice(entry))return {status:'BLOCKED',reason:'selected contract has no executable entry ask',key,points:[]};
  let elapsed:number,expiry:number;
  try {
    elapsed=Number(ns(at,'scenario time')-ns(input.entryAt,'entry time'))/Number(yearNs);
    expiry=time(option.settlement,at);
  } catch(error) { return {status:'BLOCKED',reason:error instanceof Error?error.message:'invalid scenario time',key,points:[]}; }
  if(!(elapsed>=0&&expiry>0))return {status:'BLOCKED',reason:'scenario is outside contract life',key,points:[]};
  const units=option.lot*input.lots;
  if(!Number.isSafeInteger(units)||units<1)return {status:'BLOCKED',reason:'unsafe scenario quantity',key,points:[]};
  const points:PaperWhatIfPoint[]=[];
  for(const spot of spots)for(const ivShock of ivShocks){
    let premium:number|null=null,attribution:PaperAttribution|null=null;
    try {
      premium=scenario(option,spot,at,ivShock,input);
      attribution=attributePaperChange(option,input.spotEntry,spot-input.spotEntry,
        time(option.settlement,input.entryAt),elapsed,ivShock,input.rate,input.dividend);
    }catch{premium=null;attribution=null;}
    const pnl=premium===null?null:(premium-entry)*units-cost(units,input.costs);
    points.push({spot,ivShock,premium,pnl,attribution});
  }
  return {status:'PAPER',reason:null,key,points};
}

export interface PaperObservedQuote { key:string; observed:string; bid:number|null; ask:number|null; availableUnits?:number; }
export interface PaperExecutionAssessment { status:'OBSERVED_QUOTE'|'BLOCKED'; reason:string|null; exitPremium:number|null; units:number|null; }
/**
 * An observed quote can bound an offline hypothetical exit.  It never labels a
 * quote as a fill because queue position, latency and partial fills are unknown.
 */
export function assessObservedPaperExit(option:PaperOption,lots:number,quote:PaperObservedQuote,at:string,maxQuoteAgeNs:string):PaperExecutionAssessment {
  try {
    if(!option.key||option.key!==quote.key||!Number.isSafeInteger(option.lot)||option.lot<=0||!Number.isSafeInteger(lots)||lots<1)return {status:'BLOCKED',reason:'contract or lot mismatch',exitPremium:null,units:null};
    const units=option.lot*lots;if(!Number.isSafeInteger(units))return {status:'BLOCKED',reason:'unsafe quantity',exitPremium:null,units:null};
    const age=ns(at,'exit time')-ns(quote.observed,'exit quote time');
    if(age<0n||age>ns(maxQuoteAgeNs,'quote age'))return {status:'BLOCKED',reason:'stale or future exit quote',exitPremium:null,units:null};
    if(ns(at,'exit time')>=ns(option.settlement,'settlement'))return {status:'BLOCKED',reason:'expired exit contract',exitPremium:null,units:null};
    if(!validPrice(quote.bid))return {status:'BLOCKED',reason:'missing exit bid',exitPremium:null,units:null};
    if(!Number.isFinite(option.tick)||option.tick<=0||Math.abs(quote.bid/option.tick-Math.round(quote.bid/option.tick))>1e-7)
      return {status:'BLOCKED',reason:'off-tick exit bid',exitPremium:null,units:null};
    if(quote.ask!==null&&(!validPrice(quote.ask)||quote.ask<=quote.bid||
       Math.abs(quote.ask/option.tick-Math.round(quote.ask/option.tick))>1e-7))
      return {status:'BLOCKED',reason:'invalid exit spread or ask tick',exitPremium:null,units:null};
    if(quote.availableUnits!==undefined&&(!Number.isSafeInteger(quote.availableUnits)||quote.availableUnits<units))return {status:'BLOCKED',reason:'insufficient displayed exit depth',exitPremium:null,units:null};
    return {status:'OBSERVED_QUOTE',reason:'displayed bid only, not a confirmed fill',exitPremium:quote.bid,units};
  }catch(error){return {status:'BLOCKED',reason:error instanceof Error?error.message:'invalid observed quote',exitPremium:null,units:null};}
}

import {walkForward,type ResearchRecord} from './gex-research.ts';
import type {synchronizedDepth} from './gex-session.ts';

type Print={id:string;key:string;source:string;sequence:string;exchange:string;received:string;price:number;qty:number;side:string};
export function classifiedTape(rows:Print[],key:string,start:bigint,end:bigint,tick:number){
 const seen=new Map<string,string>(),levels=new Map<number,{buy:number;sell:number}>();
 let previousExchange=start,last=start,seq:bigint|undefined,buy=0,sell=0,first=0,final=0,early=0,late=0;
 if(!(tick>0&&Number.isFinite(tick)&&end>start))throw Error('Invalid tape window');
 for(const t of rows){
   const received=ns(t.received,'receipt'),exchange=ns(t.exchange,'exchange'),n=ns(t.sequence,'tape sequence');
   if(typeof t.id!=='string'||!t.id.trim()||typeof t.sequence!=='string'||typeof t.exchange!=='string'||typeof t.received!=='string'||!Number.isSafeInteger(Math.round(t.price/tick))||t.key!==key||t.source!=='classified'||!Number.isSafeInteger(t.qty)||t.qty<1||
     !validPrice(t.price)||Math.abs(t.price/tick-Math.round(t.price/tick))>1e-7||
     (t.side!=='buy'&&t.side!=='sell')||exchange<=start||exchange>received||received>end)throw Error('Invalid classified trade');
   const payload=JSON.stringify([t.sequence,t.exchange,t.price,t.qty,t.side]);
   if(seen.has(t.id)){
     if(seen.get(t.id)!==payload)throw Error('Conflicting trade ID');
     continue;
   }
   if(exchange<previousExchange||received<last||seq!==undefined&&n!==seq+1n)throw Error('Tape regression or gap');
   previousExchange=exchange;seen.set(t.id,payload);seq=n;last=received;
   const k=Math.round(t.price/tick),level=levels.get(k)??{buy:0,sell:0};
   level[t.side]+=t.qty;levels.set(k,level);
   if(t.side==='buy')buy+=t.qty;else sell+=t.qty;
   if(2n*exchange<start+end)early+=t.qty;else late+=t.qty;
   first ||= t.price;final=t.price;
 }
 if(!Number.isSafeInteger(buy+sell))throw Error('Tape overflow');
 const delta=buy-sell,volumes=new Map<number,number>();
 let vwap=0,variance=0;
 for(const [k,v] of levels){volumes.set(k,v.buy+v.sell);vwap+=k*tick*((v.buy+v.sell)/(buy+sell));}
 for(const [k,v] of volumes)variance+=(k*tick-vwap)**2*(v/(buy+sell));
 return {buy,sell,delta,first,final,volumeChange:late-early,tick,profile:levelsOf(volumes,tick,.7),
   vwap:seen.size?vwap:null,deviation:seen.size?Math.sqrt(variance):null,count:seen.size,levels,last,divergence:(final-first)*delta<0,
   exhaustionWatch:early>late&&late>0&&delta*(final-first)<=0,speed:1e9*seen.size/Number(end-start)};
}

// Separate, capture-bound paper evidence. Imported reports cannot set pass flags.
export type SourceAudit={
 kind:'synthetic'|'contract-note';classifier:string;broker:string;reference:string;currency:'INR';
 lines:{name:string;entry:number;exit:number}[];
};
export function reconcileCharges(a:SourceAudit,entry:number,exit:number){
 const label=(v:string)=>typeof v==='string'&&v.trim().length>0&&v.length<=96&&!/[\x00-\x1f]/.test(v);
 if(!a||!['synthetic','contract-note'].includes(a.kind)||a.currency!=='INR'||
    ![a.classifier,a.broker,a.reference].every(label)||!Array.isArray(a.lines)||!a.lines.length||a.lines.length>64)
   throw Error('Missing classifier or broker reference');
 const names=new Set<string>();
 let buy=0,sell=0;
 for(const row of a.lines){
   if(!label(row.name)||names.has(row.name.trim().toLowerCase())||![row.entry,row.exit].every(n=>Number.isSafeInteger(n)&&n>=0))
     throw Error('Invalid or repeated charge line');
   names.add(row.name.trim().toLowerCase());buy+=row.entry;sell+=row.exit;
 }
 if(!Number.isSafeInteger(buy+sell)||buy/100!==entry||sell/100!==exit)throw Error('Charges do not reconcile');
 return {buy,sell,total:buy+sell};
}
export type DecisionEvidence={
 audit?:SourceAudit;
 inputHash:string;capture:string;asOf:string;futureKey:string;dataset:string;epoch:string;
 tape?:{source:string;start:string;through:string;trades:Print[]};
 execution?:{key?:string;tariff?:DhanTariff;source:string;validFrom:string;validUntil:string;unit:'units'|'lots';maxSpreadTicks:number;lots:number;
   costs:PaperCosts;maxDebit:number;minimumNetRR:number;holdNs:string};
 research?:{source:string;modelVersion:string;warmup:number;width:number;minimumSettled:number;records:(ResearchRecord&{end:string})[]};
};
type DecisionInput={inputHash:string;capture:string|null;asOf:string;sessionOpen:string;sessionClose:string;futureKey:string;
 underlying:string;side:PaperRight|null;spot:number;stop:number|null;target:number|null;maxAge:string;
 books:ReturnType<typeof synchronizedDepth>['books'];options:PaperOption[];rate:number;dividend:number;
 volume:Record<string,string>|null;modelVersion:string};
export function decisionEvidence(d:DecisionInput,e?:DecisionEvidence){
 const result={flow:false,contract:false,risk:false,history:false,notes:[] as string[],tape:null as ReturnType<typeof classifiedTape>|null,
   selected:null as PaperCandidate|null,plan:null as {key:string;request:PaperInput}|null,maximumLoss:null as number|null};
 if(!e){result.notes.push('No linked evidence file');return result;}
 const future=d.books.find(b=>b.key===d.futureKey&&b.kind==='FUT'),now=BigInt(d.asOf),age=BigInt(d.maxAge);
 if(!future||!d.capture||d.capture!==e.capture||d.inputHash!==e.inputHash||e.asOf!==d.asOf||e.futureKey!==d.futureKey||
    e.dataset!==future.dataset||e.epoch!==future.epoch||d.books.some(b=>b.dataset!==e.dataset||b.epoch!==e.epoch||
    BigInt(b.received)>now||now-BigInt(b.received)>age)){
   result.notes.push('Evidence identity, clock or recovery mismatch');return result;
 }
 if(e.audit!==undefined){
   try{
     if(!e.execution?.key||!e.tape)throw Error('Unbound source reference');
     reconcileCharges(e.audit,e.execution.costs.entryFixed,e.execution.costs.exitFixed);
   }catch(err){result.notes.push(String(err));return result;}
 }
 const dir=d.side==='CE'?1:-1;
 try{
   const t=e.tape;
   if(!t?.source.trim()||t.through!==d.asOf||ns(t.start,'start')<BigInt(d.sessionOpen))throw Error('Incomplete futures tape');
   const tape=classifiedTape(t.trades,d.futureKey,BigInt(t.start),now,future.tick);
   result.tape=tape;
   if(e.audit)result.notes.push('Classified by '+e.audit.classifier+' · venue side · '+(e.audit.kind==='synthetic'?'SYNTHETIC':'declared, unverified'));
   else result.notes.push('Classifier unverified · supplied tape label '+t.source.slice(0,96));
   result.flow=!!d.side&&now-tape.last<=age&&dir*tape.delta>0&&!tape.divergence&&!tape.exhaustionWatch;
   if(tape.vwap!==null)result.notes.push('Futures window VWAP '+tape.vwap.toFixed(4)+' ± '+tape.deviation!.toFixed(4));
   if(tape.profile)result.notes.push('Volume rows · POC / VAH / VAL '+[tape.profile.poc,tape.profile.vah,tape.profile.val].map(x=>x.toFixed(4)).join(' / '));
   result.notes.push('Classified futures Δ '+tape.delta+' · '+tape.count+' trades'+(tape.divergence?' · divergence':'')+(tape.exhaustionWatch?' · slowing with no progress':''));
 }catch(err){result.notes.push(String(err));}
 try{
   const p=e.execution;
   if(!p?.source.trim()||ns(p.validFrom,'cost')>now||ns(p.validUntil,'cost')<now||
      !['units','lots'].includes(p.unit)||!Number.isSafeInteger(p.maxSpreadTicks)||p.maxSpreadTicks<1||
      !Number.isSafeInteger(p.lots)||p.lots<1||!(p.maxDebit>0&&Number.isFinite(p.maxDebit))||
      !d.side||!d.stop||!d.target)throw Error('Missing dated costs, quantity policy or bracket');
   const end=now+ns(p.holdNs,'hold');
   if(end<=now||end>=BigInt(d.sessionClose)||end>BigInt(p.validUntil))throw Error('Outside session or cost validity');
   const options:PaperOption[]=[];
   const byKey=new Map(d.books.map(b=>[b.key,b]));
   const legs=new Map(d.options.map(o=>[o.expiry+'|'+o.strike+'|'+o.right,o]));
   if(legs.size!==d.options.length||byKey.size!==d.books.length)throw Error('Ambiguous execution legs');
   let inconsistent=0;
   for(const o of d.options){
     if(p.key!==undefined&&p.key!==o.key)continue;
     const book=byKey.get(o.key);
     if(book&&(book.kind!==o.right||book.strike!==o.strike||book.expiry!==o.expiry||book.tick!==o.tick))continue;
     if(!book||o.right!==d.side||!o.ask||!o.bid||o.units<=0||!d.volume?.[o.key]||BigInt(d.volume[o.key])<=0n||
       !(o.iv>0&&o.gamma>=0&&o.delta*dir>0&&Number.isFinite(o.delta+o.gamma+o.vega+o.theta))||
       o.ask<=o.bid||o.ask-o.bid>o.tick*(p.maxSpreadTicks+1e-7)||BigInt(o.observed)>now||now-BigInt(o.observed)>age||
       BigInt(o.settlement)<=end||Math.abs(o.bid-book.bids[0][0])>o.tick*1e-6||Math.abs(o.ask-book.asks[0][0])>o.tick*1e-6)continue;
     // European cash-spot BSM only. A long call minus a long put
     // must bracket the discounted forward difference at executable touches.
     const other=legs.get(o.expiry+'|'+o.strike+'|'+(o.right==='CE'?'PE':'CE'));
     const pair=other&&byKey.get(other.key);
     if(!other||!pair||other.settlement!==o.settlement||other.lot!==o.lot||pair.tick!==other.tick||
       pair.kind!==other.right||pair.strike!==o.strike||pair.expiry!==o.expiry||
       !validPrice(other.bid)||!validPrice(other.ask)||other.bid>=other.ask||
       BigInt(other.observed)>now||now-BigInt(other.observed)>age||
       Math.abs(pair.bids[0][0]-other.bid)>other.tick*1e-6||Math.abs(pair.asks[0][0]-other.ask)>other.tick*1e-6)continue;
     const years=Number(BigInt(o.settlement)-now)/Number(yearNs);
     const difference=d.spot*Math.exp(-d.dividend*years)-o.strike*Math.exp(-d.rate*years);
     const low=o.right==='CE'?o.bid-other.ask:other.bid-o.ask;
     const high=o.right==='CE'?o.ask-other.bid:other.ask-o.bid;
     const epsilon=1e-7*Math.max(o.tick,other.tick);
     if(!Number.isFinite(difference)||difference<low-epsilon||difference>high+epsilon){inconsistent++;continue;}
     const factor=p.unit==='lots'?o.lot:1,askUnits=book.asks[0][1]*factor,bidUnits=book.bids[0][1]*factor;
     if([askUnits,bidUnits].every(n=>Number.isSafeInteger(n)&&n>=o.lot*p.lots))options.push({...o,askUnits});
   }
   if(inconsistent)result.notes.push(inconsistent+' paired quotes outside modeled put-call parity');
   result.contract=options.length>0;
   const request:PaperInput={options,underlying:d.underlying,right:d.side,spotEntry:d.spot,spotTarget:d.target,
     spotStop:d.stop,entryAt:d.asOf,targetAt:String(end),stopAt:String(end),lots:p.lots,minimumNetRR:p.minimumNetRR,
     maxQuoteAgeNs:d.maxAge,costs:p.costs,rate:d.rate,dividend:d.dividend,requireAskDepth:true,maxDebit:p.maxDebit};
   const comparison=comparePaperContracts(request);
   const best=comparison.candidates.find(c=>c.status==='ELIGIBLE');
   if(!best)throw Error(comparison.reasons.join(' · '));
   const units=options.find(o=>o.key===best.key)!.lot*p.lots;
   if(p.tariff!==undefined){
     const t=p.tariff;
     const estimate=estimateDhanRoundTrip(byKey.get(best.key)!,t,d.asOf,d.maxAge,p.unit==='lots'?p.lots:units,p.unit==='lots'?units/p.lots:1);
     const exitValue=checkedMoney(Math.round(Math.max(best.target.premium!,best.stop.premium!)*units*100));
     const exitFloor=Math.max(estimate.exitFees,orderFees(exitValue,t,false)/100);
     result.notes.push('Dhan paper tariff · '+t.source+' · fee floor ₹'+estimate.entryFees+' / '+exitFloor+
       ' · immediate unwind spread ₹'+estimate.spread+' · depth slippage ₹'+estimate.slippage+' · future fills unknown');
     if(ns(t.validUntil,'tariff')<end||p.costs.entryFixed<estimate.entryFees||p.costs.exitFixed<exitFloor||
       p.costs.perUnitSlippage*units*2<estimate.slippage)throw Error('Invalid or underfunded tariff for holding window');
   }
   result.maximumLoss=best.entryPremium!*units+cost(units,p.costs);
   result.selected=best;result.risk=true;
   result.plan={key:best.key,request};
   if(e.audit){
     const a=e.audit,fees=reconcileCharges(a,p.costs.entryFixed,p.costs.exitFixed);
     result.notes.push((a.kind==='synthetic'?'SYNTHETIC':'Unverified contract note')+' · '+a.broker+' · '+a.reference+' · '+best.key+' · '+units+' units',
       'Recorded charges ₹'+(fees.total/100).toFixed(2)+' · entry ₹'+(fees.buy/100).toFixed(2)+' / exit ₹'+(fees.sell/100).toFixed(2),
       a.lines.map(x=>x.name+' ₹'+((x.entry+x.exit)/100).toFixed(2)).join(' · '));
   }else result.notes.push('Broker charges unavailable · modeled fees ₹'+(p.costs.entryFixed+p.costs.exitFixed).toFixed(2));
   result.notes.push('Estimated round-trip slippage ₹'+(units*2*p.costs.perUnitSlippage).toFixed(2)+' · no fill assumed');
 }catch(err){result.notes.push(String(err));}
 try{
   const h=e.research;
   if(!h?.source.trim()||!d.side||h.modelVersion!==d.modelVersion||!Number.isSafeInteger(h.minimumSettled)||h.minimumSettled<1||
     h.records.some(r=>r.underlying!==d.underlying||r.right!==d.side||r.modelVersion!==h.modelVersion||BigInt(r.end)>=BigInt(d.sessionOpen)||
       !['ORB','ORB+P0F'].includes(r.strategy)||r.inputHash===d.inputHash||r.costs<=0))throw Error('No comparable prior-session evidence');
   const folds=walkForward(h.records,h.warmup,h.width,true);
   let n=0,net=0,baseline=0;
   for(const fold of folds){
     const candidate=fold.scores.find(s=>s.strategy==='ORB+P0F')!;
     n+=candidate.settled;net+=candidate.net;baseline+=fold.scores.find(s=>s.strategy==='ORB')!.net;
   }
   result.history=n>=h.minimumSettled&&Number.isFinite(net)&&net>0&&net>baseline;
   result.notes.push(n+' held-out observations · research comparison only');
 }catch(err){result.notes.push(String(err));}
 return result;
}
