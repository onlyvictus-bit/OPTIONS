import {test} from 'node:test';
import assert from 'node:assert/strict';
import {depthStats,sampledRange} from '../src/app/gex-cockpit-model.ts';
import {extremes,transition,durations,atCursor,shockPrice,bookPressure,events} from '../src/app/gex-one.ts';

test('signed extrema ignore missing and zero, deterministic lower strike on ties',()=>{
 const rows=[{strike:4,net:-2},{strike:1,net:-2},{strike:3,net:4},{strike:2,net:4}];
 assert.deepEqual(extremes(rows),{plus:rows[3],minus:rows[1]});
 assert.deepEqual(extremes([{strike:2,net:0},{strike:3,net:null}]),{plus:null,minus:null});
});
const a={at:100,until:200,price:99,flip:100,roots:[100],net:-4,gross:100,scope:'a',call:110,put:90};
const b={...a,at:150,price:101,net:-1};
test('as-of uses only earlier eligible samples, gap exclusion and raw sign',()=>{
 assert.equal(atCursor([a,b],99),undefined);assert.equal(atCursor([a,b],145),a);
 assert.equal(atCursor([a,b],201),undefined);
 assert.deepEqual(durations([a,b,{...a,at:220,until:300,net:4}],270),{covered:150,negative:100,regime:50});
 assert.equal(durations([a,{...b,scope:'b'}],170).covered,0);
});
test('price through stationary level differs from a moving level or a new root',()=>{
 assert.equal(transition(a,b),'Price crossed Zero γ');
 assert.equal(transition(a,{...b,price:100}),'Zero γ touch');
 assert.equal(transition(a,{...b,price:99,flip:98,roots:[98]}),'Zero γ moved across');
 assert.equal(transition(a,{...b,roots:[98,101]}),'Roots changed');
 assert.equal(transition(a,{...b,at:205}),'Gap');
 assert.equal(transition(a,{...b,scope:'b'}),null);
 assert.equal(events([a,b,{...a,at:170}]).filter(e=>e.alert).length,1);
});
test('relative zero preserves fractional fit, nonzero moves snap to a tick',()=>{
 assert.equal(shockPrice(123004.25,0,1),123004.25);
 assert.equal(shockPrice(100,2.13,.25),102.25);
 assert.equal(shockPrice(100,1,0),null);assert.equal(shockPrice(100,-110,1),null);
});
test('book reach and pressure use two valid sides, no zero fill',()=>{
 const d=depthStats({bids:[[100,1],[99,7],[97.5,20]],asks:[[200,3],[202,4],[205,9]]},25);
 assert.deepEqual([d.bid.near,d.ask.near,d.bid.far,d.ask.far,d.complete],[1,3,7,4,true]);
 assert.equal(bookPressure(d),-50);
 assert.equal(bookPressure(depthStats({bids:[[100,3]],asks:[[110,2]]},25)),null);
 assert.throws(()=>depthStats({bids:[[110,1]],asks:[[100,1]]},25));
 assert.equal(bookPressure(depthStats({bids:[[100,0],[99,1]],asks:[[200,0],[202,1]]},25)),null);
});
test('day extremes require gap-free completed minutes',()=>{
 const minutes=Array.from({length:15},(_,i)=>[(i+1)*60000,100,110+i,99,105]);
 assert.equal(sampledRange(minutes.slice(1),60000,960000),null);
 assert.deepEqual(sampledRange(minutes,60000,960000)?.session,{open:100,high:124,low:99,close:105,from:60000,to:960000});
});

import {sessionArchive,curveProbe,canNotify,pressureTrail} from '../src/app/gex-one.ts';
test('session summary spans 15 hours without retaining full quotes, duplicates, gaps or other contracts',()=>{
 const store=sessionArchive(24*1024*1024),row={strike:99,Net:23,Calls:23,Puts:null,Unsigned:23,OI:5,Volume:1,'Δ OI':null};
 for(let i=0;i<1800;i++){
   const t=i*30000;
   const point={...a,at:t,until:t+30000,plus:99,minus:null,source:{quotes:true},profile:{rows:[row]}};
   store.keep(point);store.keep(point);
 }
 assert.equal(store.items.length,1800);
 assert.equal(durations(store.items,54000000).covered,54000000);
 assert.ok(!('source' in store.items[0])&&!('profile' in store.items[0]));
 assert.equal(store.items[0].cells[1],23);
 assert.ok(Number.isNaN(store.items[0].cells[3]));
 const tail={...a,scope:'other',at:55000000,plus:null,minus:null,profile:{rows:[row]}};
 store.keep({...tail,until:55030000});
 assert.equal(store.items.length,1);
 const tiny=sessionArchive(64);
 tiny.keep({...tail,until:55030000});tiny.keep({...tail,at:55100000,until:55130000});
 assert.equal(tiny.items.length,1);assert.ok(tiny.trimmed);
});
test('nearest crossing follows cursor, not the nearest coarse trial',()=>{
 const trial=[{spot:90,net_gex:-10},{spot:110,net_gex:80}];
 assert.equal(curveProbe(trial,[91,103],99)?.zero,103);
 assert.equal(curveProbe(trial,[],99)?.zero,null);
 assert.equal(curveProbe(trial,[91],89),null);
});
test('a selected, restored or backfilled series cannot issue a new live crossing',()=>{
 assert.equal(canNotify([], [a,b]),false);
 assert.equal(canNotify([a],[a,b]),true);
 assert.equal(canNotify([a,b],[a,b]),false);
 assert.equal(canNotify([{...a,scope:'old'}],[a,b]),false);
 assert.equal(canNotify([a],[a,{...b,at:120},b]),false);
});
test('30 minute pressure survives a high update rate and does not bridge a gap',()=>{
 const t=pressureTrail();
 for(let i=0;i<19000;i++)t.push(i*100,10);
 assert.equal(t.get(100000),10);
 t.push(1900000,null);assert.equal(t.get(1900000),null);
 t.push(1920000,5);assert.equal(t.get(1919000),null);
 assert.equal(t.get(1935001),null);assert.equal(t.get(1920000),5);
});

import {encodeArchive,decodeArchive} from '../src/app/gex-one.ts';
test('a restored session is display only, with all roots, no implied zeroes and no quote payload',()=>{
 const p={...a,roots:[90,100,115],plus:102,minus:99,source:{live:true},profile:{rows:[
   {strike:99,Net:-4,Calls:48,Puts:-52,OI:7,Volume:null,Unsigned:100,'Δ OI':null}]}};
 const body=encodeArchive(p);
 assert.ok(!body.includes('live'));
 const r=decodeArchive(body,'a',100,[99]);
 assert.deepEqual(r.roots,[90,100,115]);assert.equal(r.cells[1],-4);
 assert.ok(Number.isNaN(r.cells[6])&&!('source' in r));
 for(const change of [{roots:[97]},{at:101},{until:70000},{net:null},{scope:'b'},{cells:[99]}])
   assert.throws(()=>decodeArchive(JSON.stringify({...JSON.parse(body),...change}),'a',100,[99]));
 assert.throws(()=>decodeArchive(body,'a',100,[100]));
});
test('today includes every completed minute after the OR, never an incomplete five-minute breakout',()=>{
 const open=Date.parse('2026-12-30T09:15:00+05:30');
 for(const count of [19,375,895]){
   const minutes=Array.from({length:count+1},(_,i)=>[open+i*60000,100,i===count?999:i===count-1?240:110,i===count-2?72:90,101]);
   const r=sampledRange(minutes,open,open+count*60000+50000)!;
   assert.equal(r.session.high,240);assert.equal(r.session.low,72);
   assert.equal(r.bars.length,Math.floor((count-15)/5));assert.equal(r.upper,110);
   assert.equal(sampledRange(minutes.slice(1),open,open+count*60000),null);
 }
});
