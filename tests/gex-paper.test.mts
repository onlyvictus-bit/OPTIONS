import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessObservedPaperExit,attributePaperChange,comparePaperContracts,paperWhatIf,summarizePaperJournal,type PaperOption} from '../backend/gex-paper.ts';

const ns=(minutes:number)=>String(1_735_615_900_000_000_000n+BigInt(minutes)*60_000_000_000n);
const option=(right:'CE'|'PE',strike:number,key:string):PaperOption=>({
  key,right,strike,expiry:'2025-01-02',settlement:ns(24*60),iv:.2,lot:25,tick:.05,
  bid:1.8,ask:2,observed:ns(0),units:25,delta:right==='CE'?.5:-.5,gamma:.01,theta:-.02,vega:.1,
});
const base={underlying:'NIFTY',right:'CE' as const,spotEntry:100,spotTarget:110,spotStop:95,
  entryAt:ns(0),targetAt:ns(30),stopAt:ns(10),lots:1,minimumNetRR:1,
  costs:{entryFixed:1,exitFixed:1,perUnitSlippage:0},rate:0,dividend:0};

test('paper candidates use explicit prices and costs, then reject stale or unquoted contracts',()=>{
  const result=comparePaperContracts({...base,options:[option('CE',100,'live'),{...option('CE',105,'stale'),observed:ns(-31)}],maxQuoteAgeNs:'1800000000000'});
  assert.equal(result.status,'PAPER');
  assert.equal(result.candidates.length,2);
  const live=result.candidates.find(c=>c.key==='live')!;
  assert.equal(live.status,'ELIGIBLE');
  assert.ok(live.entryPremium!==null&&live.target.premium!==null&&live.target.net!==null&&live.stop.net!==null);
  assert.ok(live.target.premium>live.entryPremium);
  assert.ok(live.target.net>0);
  const wide=comparePaperContracts({...base,options:[{...option('CE',100,'wide'),bid:.2}],maxQuoteAgeNs:'1800000000000'});
  assert.ok(wide.candidates[0].target.premium! < live.target.premium);
  assert.ok(live.stop.net<0);
  assert.equal(result.candidates.find(c=>c.key==='stale')!.status,'BLOCKED');
  assert.match(result.candidates.find(c=>c.key==='stale')!.reasons.join(' '),/stale/);
});

test('paper comparison fails closed without a cost policy, a usable quote, or adequate risk reward',()=>{
  const absent=comparePaperContracts({...base,options:[{...option('CE',100,'missing'),ask:null}],maxQuoteAgeNs:'1800000000000'});
  assert.equal(absent.status,'BLOCKED');
  assert.match(absent.reasons.join(' '),/ask/);
  const rr=comparePaperContracts({...base,options:[option('CE',100,'rr')],minimumNetRR:999,maxQuoteAgeNs:'1800000000000'});
  assert.equal(rr.candidates[0].status,'BLOCKED');
  assert.match(rr.candidates[0].reasons.join(' '),/risk/);
});

test('editable paper inputs and one corrupt contract fail closed without hiding a valid contract',()=>{
  const valid=option('CE',100,'valid');
  const corrupt={...option('CE',105,'corrupt'),observed:'not-an-instant'};
  const result=comparePaperContracts({...base,options:[valid,corrupt],maxQuoteAgeNs:'1800000000000'});
  assert.equal(result.status,'PAPER');
  assert.equal(result.candidates.find(candidate=>candidate.key==='valid')?.status,'ELIGIBLE');
  assert.equal(result.candidates.find(candidate=>candidate.key==='corrupt')?.status,'BLOCKED');
  assert.match(result.candidates.find(candidate=>candidate.key==='corrupt')?.reasons.join(' ')??'',/invalid quote/);
  const invalid=comparePaperContracts({...base,minimumNetRR:Number.NaN,options:[valid],maxQuoteAgeNs:'1800000000000'});
  assert.equal(invalid.status,'BLOCKED');
  assert.match(invalid.reasons.join(' '),/minimum R:R/);
});

test('paper attribution retains the Taylor residual and journal never labels estimates as fills',()=>{
  const a=attributePaperChange(option('CE',100,'attr'),100,1,7/365,1/365,0);
  assert.ok(Number.isFinite(a.residual));assert.ok(a.modeledChange>0);
  const s=summarizePaperJournal([
    {id:'a',state:'QUALIFIED',entryPremium:10,exitPremium:12,units:25,costs:2,modelled:true},
    {id:'b',state:'BLOCKED',entryPremium:null,exitPremium:null,units:0,costs:0,modelled:false},
    {id:'c',state:'INVALIDATED',entryPremium:10,exitPremium:9,units:25,costs:2,modelled:false},
  ]);
  assert.equal(s.counts.QUALIFIED,1);assert.equal(s.counts.BLOCKED,1);assert.equal(s.counts.INVALIDATED,1);
  assert.equal(s.modelledCount,1);assert.equal(s.observedCount,1);assert.equal(s.netPnl,21);
});

test('reject inverted brackets, negative costs, crossed quotes and prior exit times',()=>{
  const input={...base,options:[option('CE',100,'a')],maxQuoteAgeNs:'1000000'};
  for(const change of [{costs:{...base.costs,exitFixed:-1}},{spotStop:105},{targetAt:ns(-1)},
    {options:[{...input.options[0],bid:3}]},{options:[{...input.options[0],askUnits:1}]}]){
    assert.equal(comparePaperContracts({...input,...change}).status,'BLOCKED');
  }
  assert.equal(comparePaperContracts({...input,right:'PE',spotStop:105,spotTarget:90,options:[option('PE',100,'p')]}).status,'PAPER');
});

test('what-if reprices full premium scenarios and observed quote assessment never calls a fill',()=>{
  const source={...base,options:[option('CE',100,'grid')],maxQuoteAgeNs:'1800000000000'};
  const grid=paperWhatIf(source,'grid',[90,100,110],[-.02,0,.02]);
  assert.equal(grid.status,'PAPER');assert.equal(grid.points.length,9);
  const up=grid.points.find(point=>point.spot===110&&point.ivShock===0)!;
  assert.ok((up.premium??0)>2);assert.ok(up.attribution&&Number.isFinite(up.attribution.residual));
  const exit=assessObservedPaperExit(source.options[0],1,{key:'grid',observed:ns(10),bid:3,ask:3.2,availableUnits:25},ns(11),'1800000000000');
  assert.equal(exit.status,'OBSERVED_QUOTE');assert.match(exit.reason??'',/not a confirmed fill/);
  assert.equal(assessObservedPaperExit(source.options[0],1,{key:'grid',observed:ns(-40),bid:3,ask:3.2},ns(11),'1800000000000').status,'BLOCKED');
  assert.equal(paperWhatIf({...source,minimumNetRR:Number.NaN},'grid',[100],[0]).status,'BLOCKED');
  assert.equal(paperWhatIf(source,'grid',[100],[0],'invalid').status,'BLOCKED');
  assert.equal(assessObservedPaperExit(source.options[0],1,{key:'grid',observed:ns(10),bid:3.01,ask:3.2},ns(11),'1800000000000').status,'BLOCKED');
});
test('paper estimates can demand available units and a maximum debit including friction',()=>{
 const a=option('CE',100,'A');
 const input={...base,maxQuoteAgeNs:'100',options:[a],requireAskDepth:true};
 assert.equal(comparePaperContracts(input).status,'BLOCKED');
 const verified={...input,options:[{...a,askUnits:25}]};
 assert.equal(comparePaperContracts({...verified,maxDebit:51}).status,'BLOCKED');
 assert.equal(comparePaperContracts({...verified,maxDebit:52}).status,'PAPER');
});

test('observed exit rejects crossed, locked and off-grid quotes, invalid lots and expired contracts',()=>{
 const leg=option('CE',100,'a'),q={key:'a',observed:ns(1),bid:3,ask:3.2,availableUnits:25};
 const status=(o=leg,quote=q)=>assessObservedPaperExit(o,1,quote,ns(2),'1800000000000').status;
 assert.equal(status(),'OBSERVED_QUOTE');
 for(const ask of [2.95,3,3.01,NaN])assert.equal(status(leg,{...q,ask}),'BLOCKED');
 for(const lot of [-1,0,1.5])assert.equal(status({...leg,lot}),'BLOCKED');
 assert.equal(status({...leg,settlement:ns(2)}),'BLOCKED');
});
