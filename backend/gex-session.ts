import {readProjection} from './phase2/contract-v2.ts';
import { calculateGex, historyMarkers, priceOption, type Chain } from './gex.ts';

type Quote=Chain['quotes'][number]&{bid?:number;ask?:number;volume?:string;volumeObserved?:string};
export type Frame={master:string;calendar:string;segment:string;id:string;asOf:string;underlying:string;spot:Chain['spot'];quotes:Quote[];
  future:{key:string;price:number;observed:string;available:string};
  bars:{start:string;available:string;high:number;low:number;close:number}[];optionBooks?:string[];
  synchronizedBooks?:string[];
  completedBar?:{start:string;available:string;high:number;low:number;close:number};
  // Optional because archived fixtures can lack a provider counter. When present,
  // a counter proves that this report has no hidden connection gap.
  sequence?:{domain:string;value:string;reset?:{previousDomain:string;reason:string}}};
export type Universe=Omit<Chain,'id'|'asOf'|'spot'|'quotes'|'optionBooks'> & {
  open:string;close:string;futureKey:string;futureEnd:string;futureTick:number;futureLot?:number;spotKey?:string;spotTick?:number;driftExpiry:string;
  
  maxBookSkewNs?:string; capture?:string; sequenceCoverage?:'unknown'|'complete'|'filtered'; filter?:string;
  sequenceResets?:{domain:string;previousDomain:string;asOf:string;value:string}[];
  expectedMoveAnnualization?:{tradingDays:number;source:string}
  // Required before OI + today's volume can be exposed. Values in frames are
  // current-session cumulative underlying units, with a provider reset made
  // visible by a decreasing observation.
  expiryKinds?:Record<string,string>;
  volumePolicy?:{kind:'session-cumulative'|'incremental';unit:'underlying'|'contracts'|'lots';source:string};
};
function check(ok:unknown,why:string):asserts ok {if(!ok)throw Error(why);}
function ns(s:string){
  check(typeof s==='string'&&/^[1-9]\d{0,18}$/.test(s),'invalid time');
  return BigInt(s);
}
const minute=60000000000n;
type SyncOption={key:string;right:'CE'|'PE';strike:number;expiry:string;tick:number;observed:string;bid:number|null;ask:number|null};
type SyncClock={asOf:string;master:string;calendar:string;open:string;spotAt:string;futureAt:string;futureKey:string;futureTick:number;maxAge:string;maxSkew:string};
export function validOptionSpread(bid:unknown,ask:unknown,tick:number){
  const aligned=(p:unknown):p is number=>typeof p==='number'&&Number.isFinite(p)&&p>0&&Math.abs(p/tick-Math.round(p/tick))<1e-7;
  return aligned(bid)&&aligned(ask)&&bid<ask;
}
export function synchronizedDepth(lines:string[],c:SyncClock,options:readonly SyncOption[]){
  check(Array.isArray(lines)&&lines.length>=3&&lines.length<=options.length+1,'incomplete depth group');
  const t=ns(c.asOf),start=ns(c.open),age=ns(c.maxAge),skew=ns(c.maxSkew);
  check(typeof c.futureKey==='string'&&c.futureKey.trim()!==''&&Number.isFinite(c.futureTick)&&c.futureTick>0,'invalid futures identity');
  const times=[ns(c.spotAt),ns(c.futureAt)],byKey=new Map<string,SyncOption>(),optionLegs=new Set<string>();
  for(const o of options){
    check(typeof o.key==='string'&&o.key.trim()!==''&&o.key!==c.futureKey&&
      (o.right==='CE'||o.right==='PE')&&typeof o.expiry==='string'&&o.expiry.trim()!==''&&
      Number.isFinite(o.strike)&&o.strike>0&&Number.isFinite(o.tick)&&o.tick>0&&
      !byKey.has(o.key)&&!optionLegs.has(o.expiry+'|'+o.strike+'|'+o.right),'duplicate or invalid option identity');
    ns(o.observed);byKey.set(o.key,o);optionLegs.add(o.expiry+'|'+o.strike+'|'+o.right);
  }
  const seen=new Set<string>(),pairs=new Map<string,Set<string>>();
  let groupEpoch:bigint|undefined,dataset:string|undefined;
  const books=lines.map(line=>{
    check(typeof line==='string','invalid depth projection');
    const p=readProjection(line),future=p.market===c.futureKey,o=byKey.get(p.market);
    const tick=future?c.futureTick:o?.tick;
    check((future||o!==undefined)&&tick&&Number.isFinite(tick)&&tick>0&&p.master_revision===c.master&&p.calendar_revision===c.calendar&&
      !seen.has(p.market)&&Number(p.tick)===tick&&typeof p.dataset_revision==='string'&&p.dataset_revision.trim()&&
      Number.isSafeInteger(p.subindex)&&p.subindex>=0&&
      (dataset===undefined||dataset===p.dataset_revision)&&(groupEpoch===undefined||p.epoch===groupEpoch),'depth identity, reset or duplicate');
    groupEpoch??=p.epoch;dataset??=p.dataset_revision;
    seen.add(p.market);
    times.push(p.received_ns);
    if(p.exchange_ns!==null){
      check(p.exchange_ns<=p.received_ns,'exchange after receipt');
      times.push(p.exchange_ns);
    }
    const side=(from:number,to:number)=>p.rows.slice(from,to).map(r=>{
      check(r.qty<=4294967295n&&r.px_ticks<=BigInt(Number.MAX_SAFE_INTEGER),'depth projection overflow');
      return [Number(r.px_ticks)*tick,Number(r.qty)] as [number,number];
    });
    const bids=side(0,p.saved_bids),asks=side(p.saved_bids,p.rows.length);
    if(!future&&o){
      times.push(ns(o.observed));
      const id=o.expiry+'|'+o.strike,set=pairs.get(id)??new Set<string>();
      check(!set.has(o.right)&&o.bid!==null&&o.ask!==null&&Math.abs(o.bid-bids[0][0])<tick*1e-6&&
        Math.abs(o.ask-asks[0][0])<tick*1e-6,'depth and option touch mismatch');
      set.add(o.right);pairs.set(id,set);
    }
    return {key:p.market,kind:future?'FUT':o!.right,expiry:o?.expiry,strike:o?.strike,tick,bids,asks,
      ordinal:String(p.ordinal),sub:p.subindex,epoch:String(p.epoch),dataset:p.dataset_revision,received:String(p.received_ns)};
  });
  check(seen.has(c.futureKey)&&pairs.size&&[...pairs.values()].every(s=>s.has('CE')&&s.has('PE')),'missing matching futures or CE/PE');
  const first=times.reduce((a,b)=>a<b?a:b),last=times.reduce((a,b)=>a>b?a:b);
  check(first>=start&&last<=t&&t-first<=age&&last-first<=skew&&skew<=age,'stale, future or skewed depth');
  return {books,skewNs:String(last-first),validUntil:String(first+age)};
}

type Sample={at:bigint;until:bigint;net:number;call:number|null;put:number|null;spot:number;volume:Map<string,bigint>;
  oi:number[];iv:number[];profile:ReturnType<typeof calculateGex>['strikes']};

export class Session {
  private last=0n;
  private depthState=new Map<string,ReturnType<typeof synchronizedDepth>['books'][number]>();
  private history:Sample[]=[];
  private range?:{high:number;low:number};
  private anchor?:{spot:number;premium:number};
  private openingIv?:number;
  private sequence?:{domain:string;value:bigint};
  private volumeBroken=false;
  private readonly observedVolume=new Map<string,{count:bigint;at:bigint}>();
  private u:Universe;
  constructor(u:Universe){
    check(['complete','unknown','filtered'].includes(u.sequenceCoverage??'unknown'),'invalid counter coverage');
    if(u.sequenceCoverage==='filtered')check(typeof u.filter==='string'&&!!u.filter.trim(),'missing filter');
    if(u.capture!==undefined)check(typeof u.capture==='string'&&/^[a-f0-9]{64}$/.test(u.capture),'invalid capture');
    if(u.volumePolicy!==undefined)check(['session-cumulative','incremental'].includes(u.volumePolicy.kind)&&['underlying','contracts','lots'].includes(u.volumePolicy.unit)&&u.volumePolicy.source.trim()!=='',
      'invalid volume policy');
    this.u=u;
  }
  breakContinuity(){
    // A broken analytical frame cannot erase proof of a connection counter.
    // Subsequent numbered frames still require the next value or reset evidence.
    if(this.u.volumePolicy?.kind==='incremental')this.volumeBroken=true;
    this.history=[];this.range=undefined;this.anchor=undefined;this.openingIv=undefined;
  }
  push(f:Frame){
    const u=this.u,t=ns(f.asOf),start=ns(u.open),end=ns(u.close),freeze=start+15n*minute;
    check(t>this.last && t>=start && t<end,'outside session or out of order');
    this.last=t;
    try{
      check(f.master===u.master&&f.calendar===u.calendar&&f.segment===u.segment,'frame identity');
      this.validateSequence(f.sequence);
      const result=this.evaluate(f,t,start,freeze);
      if(f.sequence)this.sequence={domain:f.sequence.domain,value:BigInt(f.sequence.value)};
      return result;
    }catch(e){this.breakContinuity();throw e;}
  }
  private validateSequence(sequence:Frame['sequence']){
    if(sequence===undefined){check(this.u.sequenceCoverage!=='complete'&&!this.sequence,'missing established sequence');return;}
    check(typeof sequence.domain==='string'&&sequence.domain.trim()!==''&&typeof sequence.value==='string'&&/^(0|[1-9]\d{0,18})$/.test(sequence.value),'invalid sequence identity');
    const next=BigInt(sequence.value),last=this.sequence;
    if(!last){
      check(sequence.reset===undefined&&next>0n,'initial sequence must be positive');
    }else if(sequence.domain===last.domain){
      check(sequence.reset===undefined && (this.u.sequenceCoverage==='filtered'?next>last.value:next===last.value+1n),'sequence gap, duplicate or ambiguous reset');
    }else{
      const reset=sequence.reset;
      check(this.u.sequenceResets?.some(r=>r.previousDomain===last.domain&&r.domain===sequence.domain&&
        r.asOf===String(this.last)&&r.value===sequence.value),'unverified sequence reset');
      check(!!reset && reset.previousDomain===last.domain && typeof reset.reason==='string' && reset.reason.trim()!=='' && next>0n,
        'sequence domain changed without reset evidence');
    }
    if(last&&last.domain!==sequence.domain){this.breakContinuity();}
  }
  private evaluate(f:Frame,t:bigint,start:bigint,freeze:bigint){
    const u=this.u,s=f.spot.price,h=f.future;
    const rate=u.modelInputs?.rate??0,dividend=u.modelInputs?.dividend??0;
    check(f.underlying===u.underlying && h.key===u.futureKey && t<ns(u.futureEnd) &&
      ns(h.observed)>=start && ns(h.observed)<=ns(h.available) && ns(h.available)<=t &&
      t-ns(h.observed)<=BigInt(u.maxQuoteAge) && Number.isFinite(h.price)&&h.price>0 &&
      Math.abs(h.price/u.futureTick-Math.round(h.price/u.futureTick))<1e-7,'future mismatch, stale or off tick');
    check(ns(f.spot.observed)>=start && f.quotes.every(q=>ns(q.observed)>=start),'pre-session quote');
    const byKey=new Map(f.quotes.map(q=>[q.key,q]));
    const matched=u.contracts.filter(c=>byKey.has(c.instrument.key)).length;
    check(matched===u.contracts.length,'incomplete master coverage '+matched+'/'+u.contracts.length);
    const levels=calculateGex({...u,id:f.id,spot:f.spot,asOf:f.asOf,quotes:f.quotes,optionBooks:f.optionBooks});
    const prev=this.history.at(-1);
    const incremental=u.volumePolicy?.kind==='incremental';
    if(incremental&&(u.sequenceCoverage!=='complete'||!prev&&t!==start))this.volumeBroken=true;
    let volumeDeadline=ns(u.close);
    const volume=new Map<string,bigint>(),volumeIncrements:Record<string,string>={},oi:number[]=[],iv:number[]=[];
    let callFlow=0,putFlow=0;
    let dex=0,vanna=0,charm=0,flow=0,ok=!!prev,oldest=t,quoteAge=0,oiUnits=0,gexGross=0;
    const options:{key:string;expiry:string;settlement:string;right:'CE'|'PE';strike:number;iv:number;lot:number;tick:number;
      bid:number|null;ask:number|null;observed:string;units:number;delta:number;gamma:number;theta:number;vega:number}[]=[];
    type Pair=Partial<Record<'CE'|'PE',Quote>>;
    const chains=new Map<string,Map<number,Pair>>();
    function exposureAt(spot:number,time:bigint,vols:number[],units:number[]){
      let sum=0;
      for(const [i,{extension:e}] of u.contracts.entries()){
        const years=Number(ns(u.settlement[e.expiry])-time)/31536000e9;
        sum+=priceOption(spot,Number(e.strike),vols[i],years,'CE',rate,dividend).gamma*units[i]*spot*spot*.01*(e.right==='CE'?1:-1);
      }
      return sum;
    }
    for(const [i,{instrument:a,extension:e}] of u.contracts.entries()){
      const q=byKey.get(a.key)!,k=Number(e.strike);
      const pairs=chains.get(e.expiry)??new Map<number,Pair>(),pair=pairs.get(k)??{};
      pair[e.right]=q;pairs.set(k,pair);chains.set(e.expiry,pairs);
      const tick=Number(a.tick_num)/Number(a.tick_den);
      if(q.bid!==undefined||q.ask!==undefined)check(validOptionSpread(q.bid,q.ask,tick),'invalid option spread or tick');
      oldest=ns(q.oiObserved)<oldest?ns(q.oiObserved):oldest;
      quoteAge=Math.max(quoteAge,Number(t-ns(q.observed))/1e9);
      const g=priceOption(s,k,q.iv,Number(ns(u.settlement[e.expiry])-t)/31536000e9,e.right,rate,dividend);
      const delta=g.delta;
      iv[i]=q.iv;oi[i]=Number(q.oi)*(u.oiUnit==='contracts'?Number(a.lot_quanta):1);
      oiUnits+=oi[i];
      gexGross+=Math.abs(g.gamma*oi[i]*s*s*.01);
      options.push({key:a.key,expiry:e.expiry,settlement:u.settlement[e.expiry],right:e.right,strike:k,iv:q.iv,
        lot:Number(a.lot_quanta),tick,bid:q.bid??null,ask:q.ask??null,observed:q.observed,units:oi[i],
        delta,gamma:g.gamma,theta:g.theta,vega:g.vega});
      dex+=delta*oi[i]*s;
      vanna+=g.vanna*oi[i];charm+=g.charm*oi[i];
      const observed=q.volumeObserved?ns(q.volumeObserved):null;
      if(q.volume===undefined||u.volumePolicy&&(observed===null||observed<start||observed>t||t-observed>BigInt(u.maxQuoteAge))){
        ok=false;if(incremental)this.volumeBroken=true;continue;
      }
      check(typeof q.volume==='string'&&/^\d{1,15}$/.test(q.volume),'invalid volume');
      const prior=prev?.volume.get(a.key),last=this.observedVolume.get(a.key);
      const qty=BigInt(q.volume)*(u.volumePolicy&&u.volumePolicy.unit!=='underlying'?a.lot_quanta:1n);
      const v=incremental?(prior??0n)+qty:qty;
      if(observed!==null){
        if(last&&(v<last.count||observed<last.at||!incremental&&observed===last.at&&last.count!==v))this.volumeBroken=true;
        this.observedVolume.set(a.key,{count:v,at:observed});
        const until=observed+BigInt(u.maxQuoteAge);
        if(volumeDeadline>until)volumeDeadline=until;
      }
      if(!Number.isSafeInteger(Number(v)+oi[i])){this.volumeBroken=true;ok=false;continue;}
      volume.set(a.key,v);
      if(prior===undefined||v<prior)ok=false;
      else {
        volumeIncrements[a.key]=String(v);
        const contribution=delta*Number(v-prior);
        flow+=contribution;
        if(e.right==='CE')callFlow+=contribution;else putFlow-=contribution;
      }
    }
    // A cumulative observation enters the proxy once. Only flow uses differences.
    const volumeMode=ok&&!this.volumeBroken&&u.volumePolicy?volumeIncrements:null;
    function atm(expiry:string,field:'iv'|'skew'|'premium'){
      const pairs=chains.get(expiry);return pairs?atmValue(pairs,s,field):null;
    }
    const currentIv=u.driftExpiry?atm(u.driftExpiry,'iv'):null,premium=atm(u.day,'premium');
    if(t===start && currentIv!==null)this.openingIv=currentIv;
    if(t>=freeze && !this.range){
      const bars=f.bars;
      check(bars.length===3 && bars.every((b,i)=>ns(b.start)===start+BigInt(i)*5n*minute &&
        ns(b.available)>=ns(b.start)+5n*minute && ns(b.available)<=t &&
        [b.high,b.low,b.close].every(p=>Number.isFinite(p)&&p>0)&&b.high>=b.close&&b.close>=b.low),'incomplete ORB');
      this.range={high:Math.max(...bars.map(b=>b.high)),low:Math.min(...bars.map(b=>b.low))};
    }
    if(t===freeze && premium!==null)this.anchor={spot:s,premium};
    const history=historyMarkers(this.history,this.history.length-1,t,p=>p.at,p=>p.until).map(({minutes,sample:a})=>{
      return {minutes,net:a?.net??null,call:a?.call??null,put:a?.put??null,strikes:a?.profile??null};
    });
    let attribution=null;
    if(prev){
      const spot=exposureAt(s,prev.at,prev.iv,prev.oi),time=exposureAt(s,t,prev.iv,prev.oi),vol=exposureAt(s,t,iv,prev.oi);
      attribution={spot:spot-prev.net,time:time-spot,iv:vol-time,oi:levels.net-vol};
    }
    const movement=prev?s-prev.spot:null;
    const netShare=levels.net/levels.gross;
    const concentration=(side:'CE'|'PE')=>Math.max(...levels.strikes.map(r=>Math.abs(r[side])))/levels.gross;
    // Data ages are inclusive. Session and expiry endpoints are exclusive so a
    // later cursor must rebuild rather than carry a finished contract forward.
    const bar=f.completedBar;
    if(bar){
      const from=ns(bar.start),end=from+5n*minute;
      check(this.range&&from>=freeze&&(from-start)%(5n*minute)===0n&&ns(bar.available)>=end&&
        ns(bar.available)<=t&&t-end<5n*minute&&[bar.high,bar.low,bar.close].every(v=>Number.isFinite(v)&&v>0)&&
        bar.low<=bar.close&&bar.close<=bar.high,'invalid completed ORB candle');
    }
    const bookClock={asOf:f.asOf,master:u.master,calendar:u.calendar,open:u.open,spotAt:f.spot.observed,
       futureAt:h.observed,futureKey:u.futureKey,futureTick:u.futureTick,maxAge:u.maxQuoteAge,maxSkew:u.maxBookSkewNs??''};
    const sync=f.synchronizedBooks===undefined?null:synchronizedDepth(f.synchronizedBooks,bookClock,options);
    if(sync){
      check(u.capture&&u.sequenceCoverage==='complete'&&sync.books.every(b=>b.dataset===u.capture),'missing synchronized capture or wrong dataset');
      for(const b of sync.books){
        const old=f.sequence?.reset?undefined:this.depthState.get(b.key);
        if(old)check(old.dataset===b.dataset&&old.epoch===b.epoch&&BigInt(b.received)>=BigInt(old.received)&&
          (BigInt(b.ordinal)>BigInt(old.ordinal)||b.ordinal===old.ordinal&&b.sub>old.sub),'depth rewind, duplicate or unverified reset');

      }
    }
    const validUntil=[...(sync?[ns(sync.validUntil)]:[]),u.modelInputs?.validUntil?ns(u.modelInputs.validUntil):ns(u.close)-1n,ns(u.close)-1n,ns(u.futureEnd)-1n,...Object.values(u.settlement).map(v=>ns(v)-1n),
      ns(f.spot.observed)+BigInt(u.maxQuoteAge),ns(h.observed)+BigInt(u.maxQuoteAge),
      ...f.quotes.flatMap(q=>[ns(q.observed)+BigInt(u.maxQuoteAge),ns(q.oiObserved)+BigInt(u.maxOiAge)])]
      .reduce((a,b)=>a<b?a:b);
    check(validUntil>0n,'invalid valid-until boundary');
    // Independent diagnostics. Never score a movement regime as bullish or bearish.
    const annualization=u.expectedMoveAnnualization;
    if(annualization!==undefined)check(Number.isInteger(annualization.tradingDays)&&annualization.tradingDays>0 &&
      typeof annualization.source==='string'&&annualization.source.trim()!=='','invalid expected-move annualization');
    const expectedMoveIv=currentIv===null||annualization===undefined?null:s*currentIv*Math.sqrt(1/annualization.tradingDays);
    const metrics={depthGroup:sync?{clock:bookClock,lines:f.synchronizedBooks!}:undefined,
      completedBar:bar,sessionOpen:u.open,sessionClose:u.close,futureEnd:u.futureEnd,capture:u.capture??null,sequenceCoverage:u.sequenceCoverage??'unknown',filter:u.filter??null,sequence:f.sequence??null,segment:u.segment,futureKey:u.futureKey,validUntil:String(validUntil),
      modelInputs:u.modelInputs??{rate:0,dividend:0,asOf:f.asOf,source:'baseline r=q=0'},
      maxQuoteAgeNs:u.maxQuoteAge,coveragePct:100,oiWeightedCoveragePct:100,gexWeightedCoveragePct:100,missingLegs:0,missingOiUnits:0,missingGexWeight:0,
      expectedLegs:u.contracts.length,coveredOiUnits:oiUnits,coveredGexWeight:gexGross,options,
      oiChangeUnits:prev?oi.reduce((sum,n,i)=>sum+n-prev.oi[i],0):null,
      callWallMove:prev?.call!=null && levels.callWall!=null?levels.callWall-prev.call:null,
      putWallMove:prev?.put!=null && levels.putWall!=null?levels.putWall-prev.put:null,
      callWallGrossPct:100*concentration('CE'),putWallGrossPct:100*concentration('PE'),
      signedNetPct:100*netShare,spotChange:movement,
      positionModes:{oi:{status:'AVAILABLE',exposure:{gross:levels.gross,net:levels.net}},
        oiPlusVolume:volumeMode?{status:'AVAILABLE',exposure:options.reduce((sum,o)=>{
          const g=o.gamma*(o.units+Number(volumeMode[o.key]))*s*s*.01;
          return {gross:sum.gross+g,net:sum.net+(o.right==='CE'?g:-g)};
        },{net:0,gross:0})}:{status:'UNAVAILABLE',reason:'Missing volume policy, first sample, stale counter or reset'}},
      expiryKinds:u.expiryKinds??{},volumeMode,volumeDeadline:String(volumeDeadline),volumePolicy:u.volumePolicy??null,
      volumeTimes:volumeMode?Object.fromEntries(f.quotes.map(q=>[q.key,q.volumeObserved])):null,
      flowBalancePct:ok&&callFlow+putFlow>0?100*flow/(callFlow+putFlow):null,
      unsignedByStrike:levels.strikes.map(r=>({strike:r.strike,gross:r.CE-r.PE})),oiAgeSeconds:Number(t-oldest)/1e9,quoteAgeSeconds:quoteAge,
      future:h.price,basis:h.price-s,orbHigh:this.range?.high??null,orbLow:this.range?.low??null,
      expectedUpper:this.anchor?this.anchor.spot+this.anchor.premium:null,
      expectedLower:this.anchor?this.anchor.spot-this.anchor.premium:null,
      expectedMoveIv,expectedMoveMethod:annualization?`spot × ATM IV × √(1/${annualization.tradingDays})`:null,
      orbPctExpectedMove:this.range&&expectedMoveIv?100*(this.range.high-this.range.low)/expectedMoveIv:null,
      dexINR:dex,vannaUnitsPerIV:vanna,charmUnitsPerDay:charm,flowProxy:ok?flow:null,
      atmIv:currentIv,atmPutMinusCall:atm(u.driftExpiry,'skew'),
      driftVolPoints:currentIv&&this.openingIv?(currentIv-this.openingIv)*100:null,
      gexPerMinute:prev?(levels.net-prev.net)*Number(minute)/Number(t-prev.at):null,
      attribution,history};
    for(const value of [...Object.values(metrics),...Object.values(attribution??{})]){
      check(typeof value!=='number'||Number.isFinite(value),'non-finite metric');
    }
    if(f.sequence?.reset)this.depthState.clear();
    if(sync)for(const b of sync.books)this.depthState.set(b.key,b);
    this.history=this.history.filter(p=>p.at>t-61n*minute);
    this.history.push({at:t,until:validUntil,spot:s,volume,oi,iv,profile:levels.strikes,net:levels.net,call:levels.callWall,put:levels.putWall});
    return {levels,metrics};
  }
}


// Same two-sided interpolation for session reports and the native chart.
type AtmLeg={iv:number|null;bid?:number;ask?:number};
export function atmValue(pairs:ReadonlyMap<number,Partial<Record<'CE'|'PE',AtmLeg>>>,s:number,field:'iv'|'skew'|'premium'){
  const keys=[...pairs.keys()].sort((a,b)=>a-b);
  const a=keys.filter(k=>k<=s).at(-1),b=keys.find(k=>k>=s);
  if(a===undefined||b===undefined)return null;
  function point(k:number){
    const {CE,PE}=pairs!.get(k)!;
    if(!CE||!PE||CE.iv===null||PE.iv===null)return null;
    if(field==='iv')return (CE.iv+PE.iv)/2;
    if(field==='skew')return PE.iv-CE.iv;
    return CE.bid&&PE.bid?(CE.bid+CE.ask!+PE.bid+PE.ask!)/2:null;
  }
  const left=point(a),right=point(b);
  return left===null||right===null?null:a===b?left:left+(right-left)*(s-a)/(b-a);
}
