import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarizeResearch,summarizeResearchStrategies,type ResearchRecord} from '../backend/gex-research.ts';
const row=(id:string,entry:number|null,exit:number|null,observedExit=false):ResearchRecord=>({id,at:'1735615900000000000',underlying:'NIFTY',strategy:'ORB',outcome:'SIMULATED_EXIT',right:'CE',expiry:'2025-01-02',strike:100,modelVersion:'v1',entryPremium:entry,exitPremium:exit,units:25,costs:2,observedExit,maximumAdverse:null,maximumFavorable:null,holdMinutes:15,reason:'test',inputHash:'abc'});
test('paper research keeps modelled outcomes separate from observed exits and warns on a small sample',()=>{
  const report=summarizeResearch([row('a',10,12),row('b',10,9,true),{...row('c',null,null),outcome:'BLOCKED'}]);
  assert.equal(report.modeled,1);assert.equal(report.realized,1);assert.equal(report.blocked,1);assert.equal(report.netPnl,21);assert.match(report.sampleWarning??'',/below 30/);
});
test('paper research rejects duplicate identities and invalid quantities',()=>{
  assert.throws(()=>summarizeResearch([row('same',10,11),row('same',10,11)]),/duplicate/);
  assert.throws(()=>summarizeResearch([{...row('bad',10,11),units:-1}]),/quantity/);
});
test('strategy summaries retain each strategy sample boundary',()=>{
  const report=summarizeResearchStrategies([row('a',10,12),{...row('b',10,9),strategy:'ORB+GEX'}]);
  assert.deepEqual(report.map(value=>value.strategy),['ORB','ORB+GEX']);assert.equal(report[0].total,1);assert.equal(report[1].total,1);
});
test('settled breakevens stay in expectancy denominator',()=>{
 const s=summarizeResearch([row('flat',0,2),row('gain',10,12)].map(x=>x.id==='flat'?{...x,entryPremium:1,exitPremium:3,units:1}:x));
 assert.equal(s.expectancy,24);
});
import {walkForward} from '../backend/gex-research.ts';
test('walk forward embargoes open labels, matches opportunity sets and counts waiting as zero',()=>{
 const sample=[0,1,2,3,4,5].flatMap(i=>['ORB','GEX'].map(strategy=>({
   ...row(String(i),10,11,true),strategy,at:String(100+i*10),end:String(100+i*10+(i===1?10:5)),
   ...(strategy==='GEX'&&i===3?{entryPremium:null,exitPremium:null,observedExit:false,outcome:'SKIPPED' as const}:{})
 })));
 const results=walkForward(sample,2,2);
 assert.equal(results.length,2);assert.equal(results[0].training,1);
 assert.deepEqual(results[0].scores.map(s=>s.net),[46,23]);
 assert.deepEqual(results[0].scores.map(s=>s.perOpportunity),[23,11.5]);
 assert.throws(()=>walkForward(sample.slice(1),2,2));
 assert.throws(()=>walkForward(sample,6,2));
 const overlap=sample.map((x,i)=>i<2?{...x,end:'121'}:x);
 assert.throws(()=>walkForward(overlap,2,2),/mature/);
 assert.throws(()=>walkForward(sample.map((x,i)=>i===0?{...x,observedExit:false}:x),2,2));
 assert.throws(()=>walkForward(sample.map((x,i)=>i===4?{...x,end:'131'}:x),2,2));
});
