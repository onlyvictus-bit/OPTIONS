// Pure paper research calculations. No broker calls, order routing, or inferred fills.
import {priceOption} from './gex.ts';

export type PaperRight='CE'|'PE';
export interface PaperOption {
  key:string; expiry:string; settlement:string; right:PaperRight; strike:number; iv:number;
  lot:number; tick:number; bid:number|null; ask:number|null; observed:string; units:number;
  delta:number; gamma:number; theta:number; vega:number; askUnits?:number;
}
export interface PaperCosts { entryFixed:number; exitFixed:number; perUnitSlippage:number }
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
    if(option.key!==quote.key||!Number.isSafeInteger(lots)||lots<1)return {status:'BLOCKED',reason:'contract or lot mismatch',exitPremium:null,units:null};
    const units=option.lot*lots;if(!Number.isSafeInteger(units))return {status:'BLOCKED',reason:'unsafe quantity',exitPremium:null,units:null};
    const age=ns(at,'exit time')-ns(quote.observed,'exit quote time');
    if(age<0n||age>ns(maxQuoteAgeNs,'quote age'))return {status:'BLOCKED',reason:'stale or future exit quote',exitPremium:null,units:null};
    if(!validPrice(quote.bid))return {status:'BLOCKED',reason:'missing exit bid',exitPremium:null,units:null};
    if(!Number.isFinite(option.tick)||option.tick<=0||Math.abs(quote.bid/option.tick-Math.round(quote.bid/option.tick))>1e-7)
      return {status:'BLOCKED',reason:'off-tick exit bid',exitPremium:null,units:null};
    if(quote.availableUnits!==undefined&&(!Number.isSafeInteger(quote.availableUnits)||quote.availableUnits<units))return {status:'BLOCKED',reason:'insufficient displayed exit depth',exitPremium:null,units:null};
    return {status:'OBSERVED_QUOTE',reason:'displayed bid only, not a confirmed fill',exitPremium:quote.bid,units};
  }catch(error){return {status:'BLOCKED',reason:error instanceof Error?error.message:'invalid observed quote',exitPremium:null,units:null};}
}
