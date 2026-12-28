import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gammaGexScore,referenceScore,replayFill,study,performanceReport} from '../backend/gex-study.ts';
test('reference normalizers, scale and five factor weights retain unavailable state',()=>{
 const a={gex:1e9,distance:-.1,buy:3,sell:1,trend:2,squeeze:20,prediction:'building' as const,vanna:0,charm:0,skewChange:.05};
 const r=referenceScore(a)!;
 assert.deepEqual(r.values,[10,82.5,20,75,25]);
 assert.equal(r.total,41.375);assert.equal(r.direction,'bearish');
 assert.equal(referenceScore({...a,squeeze:NaN}),null);
});
test('GammaGEX-compatible score reconstructs documented five factors from explicit contract units',()=>{
 const options=[
  {key:'c',strike:100,right:'CE' as const,iv:.2,delta:.5,gamma:.02,theta:-.01,vega:.2,units:100,lot:10},
  {key:'p',strike:100,right:'PE' as const,iv:.2,delta:-.5,gamma:.02,theta:-.01,vega:.2,units:100,lot:10},
 ];
 const frame={spot:100,options,volume:{c:'50',p:'50'}};
 const r=gammaGexScore([frame,frame])!;
 assert.deepEqual(r.values.slice(0,3),[50,50,45]);
 assert.ok(Math.abs(r.values[3]-50.006)<.001);
 assert.equal(r.values[4],50);
 assert.ok(Math.abs(r.total-49.0009)<.001);
 assert.equal(r.direction,'neutral');
 assert.equal(r.diagnostics.zeroGamma,100);
 const changed={...frame,options:options.map(o=>o.key==='c'?{...o,iv:.3}:o)};
 assert.equal(gammaGexScore([frame,changed])?.diagnostics.prediction,'neutral');
 assert.equal(gammaGexScore([{...frame,volume:null}]),null);
 assert.equal(gammaGexScore([{...frame,options:[{...options[0],units:105},options[1]]}]),null);
});
test('latency and partial quantity, never select a quote from another contract',()=>{
 const q={key:'a',observed:'100',available:'110',bid:9,ask:10,units:30};
 assert.deepEqual(replayFill('a','100',5n,30n,50,[{...q,key:'b'},q]),{at:'110',price:10,filled:30,missed:20});
 assert.equal(replayFill('a','100',20n,30n,50,[q]),null);
});
test('same opportunity IDs and original ORB fixtures keep hypotheses and missing evidence separate',()=>{
 const a=study({id:'1',close:24395,high:24390,low:24320,move:110,call:24410,put:24200,flip:24300,net:-10,flow:null});
 assert.equal(a.room,15);assert.equal(a.used?.toFixed(2),'63.64');assert.equal(a.variants.length,12);
 assert.equal(a.variants.find(x=>x.name==='B')?.pass,null);
 const b=study({id:'2',close:24320,high:24365,low:24325,move:160,call:24500,put:24180,flip:24350,net:-2,flow:-1});
 assert.equal(b.room,140);assert.equal(b.used,25);assert.equal(b.stop.midpoint,24345);
 assert.equal((24400-24350)*.50,25);
 assert.equal(performanceReport([10,-20,0,4]).drawdown,20);
});
import {black76,priceOption} from '../backend/gex.ts';
test('Black-76 forward parity and independent spot rho, speed and volga derivatives',()=>{
 const call=black76(105,100,.2,.5,'CE',.065),put=black76(105,100,.2,.5,'PE',.065);
 assert.ok(Math.abs(call.price-put.price-5*Math.exp(-.065*.5))<1e-9);
 const g=(s=105,v=.2,r=.065)=>priceOption(s,100,v,.5,'PE',r,.01);
 assert.ok(Math.abs(g().rho-(g(105,.2,.06501).price-g(105,.2,.06499).price)/.002)<1e-6);
 assert.ok(Math.abs(g().speed-(g(105.001).gamma-g(104.999).gamma)/.002)<1e-7);
 assert.ok(Math.abs(g().volga-(g(105,.20001).vega-g(105,.19999).vega)/.002)<1e-6);
});

import {participation} from '../backend/gex-study.ts';
test('participation uses underlying units once, nearest OI tie and unavailable PCR',()=>{
 const legs=[{key:'a',strike:120,right:'CE' as const,units:30},{key:'b',strike:100,right:'CE' as const,units:30},
 {key:'p',strike:100,right:'PE' as const,units:120}];
 const p=participation(legs,101,{a:'40',b:'15',p:'20'});
 assert.deepEqual([p.CE,p.PE,p.pcr,p.traded,p.call,p.put],[60,120,2,75,100,100]);
 assert.equal(participation(legs.slice(2),101,null).pcr,null);
 assert.throws(()=>participation(legs,101,{a:'40'}));
});
