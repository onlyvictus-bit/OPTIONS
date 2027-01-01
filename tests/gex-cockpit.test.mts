import {test} from 'node:test';
import {studyRequest,depthReading,expiryScores} from '../src/app/gex-cockpit-model.ts';

test('only approved native studies can be opened by the chart parent',()=>{
 const m={type:'lmf-study',name:'Depth sync'};
 assert.equal(studyRequest(m,'http://127.0.0.1:63863',true),'Depth sync');
 assert.equal(studyRequest(m,'http://127.0.0.1:18108',true),null);
 assert.equal(studyRequest(m,'http://127.0.0.1:63863',false),null);
 assert.equal(studyRequest({...m,name:'Decision guide'},'http://127.0.0.1:63863',true),null);
});
test('partial near depth remains a visible-only comparison',()=>{
 const info=depthReading({bids:[[100,300]],asks:[[102,100]]});
 assert.equal(info.micro,101.5);
 assert.equal(info.imbalance,50);
 assert.equal(info.nearComplete,false);
});
test('expiry rankings never mix sets or invent scores without volume',()=>{
 const item={key:'x',expiry:'2027-02-02',strike:100,right:'CE' as const,units:100,lot:10,iv:.2,delta:.5,gamma:.01,vega:2,theta:-1};
 const frames=[{spot:100,volume:null,options:[item,{...item,key:'y',expiry:'2027-01-05'}]}];
 const result=expiryScores(frames);
 assert.deepEqual(result.map(r=>r.expiry),['2027-01-05','2027-02-02']);
 assert.ok(result.every(x=>x.score===null));
});

import assert from 'node:assert/strict';
import {depthStats,observations,asOfIndex,edgeSessionStamp} from '../src/app/gex-cockpit-model.ts';

test('separate premium depth, partial bands, configurable LT and no fabricated trades',()=>{
 const bids:[number,number][]=[[100,10],[99,20],[98,30]],asks:[number,number][]=[[101,20],[102,10],[104,1]];
 const m=depthStats({bids,asks},100);
 assert.equal(m.bid.weighted,27.5);
 assert.equal(m.bid.near,10);
 assert.equal(m.bid.far,50);
 assert.equal(m.complete,false);
 assert.equal(m.ask.near,30);
 assert.equal(depthStats({bids,asks},50).bid.weighted,16.875);
 assert.throws(()=>depthStats({bids:[],asks},10));
 assert.throws(()=>depthStats({bids,asks},0));
});
test('exact seek includes last matching ordinal and never selects future or jumps gaps',()=>{
 const events=['1000000000000000001','1000000000000000002','1000000000000000002','1000000000000000005'];
 assert.equal(asOfIndex(events,'1000000000000000000'),-1);
 assert.equal(asOfIndex(events,'1000000000000000003'),2);
 assert.equal(asOfIndex(events,events[0]),0);
 const b={spot:100,callWall:105,putWall:95,regime:'positive',nearestZeroGamma:102,high:101,low:99};
 assert.ok(observations(b,{...b,spot:103}).includes('Above range'));
 assert.ok(observations({...b,spot:103},b).includes('Back inside'));
 assert.deepEqual(observations(null,b),['Available']);
 assert.deepEqual(observations(b,null),['Gap']);
});
test('Edge timeline seeks only from its temporal canvas and resolves to a retained snapshot',()=>{
 const rows=['1766550000000000000','1766550060000000000','1766550120000000000'];
 // Session geometry is 62px axis plus the original 66px GEX rail.
 assert.equal(edgeSessionStamp(rows,'session',62,600),rows[0]);
 assert.equal(edgeSessionStamp(rows,'session',533,600),rows[2]);
 assert.equal(edgeSessionStamp(rows,'session',61,600),null);
 assert.equal(edgeSessionStamp(rows,'session',534,600),null);
 // One-chart has the wider combined profile rail and therefore a different safe edge.
 assert.equal(edgeSessionStamp(rows,'combined',62,1000),rows[0]);
 assert.equal(edgeSessionStamp(rows,'combined',680,1000),null);
});
test('independent sequential oracle for a million exact timestamps and 1000 deterministic seeks',()=>{
 const rows=Array.from({length:1_000_000},(_,i)=>String(1766550000000000000n+BigInt(i)*11n));
 let seed=42;
 const queries=Array.from({length:1000},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return String(1766550000000000000n+BigInt(seed%11000000));}).sort();
 let pos=-1;
 for(const query of queries){while(pos+1<rows.length&&rows[pos+1]<=query)pos++;assert.equal(asOfIndex(rows,query),pos);}
});
import {touchFlow} from '../src/app/gex-cockpit-model.ts';

test('premium OFI and same-price refill exclude estimated, adjacent and boundary prints',()=>{
 const b=(time:number,qty:number,bid=100)=>({time,bids:[[bid,qty] as [number,number]],asks:[[102,10] as [number,number]]});
 const sell={time:12,qty:7,side:'sell',estimated:false,price:100};
 const books=[b(10,20),b(15,8),b(20,22),b(25,11,101)];
 const r=touchFlow(books,[sell,{...sell,time:15},{...sell,time:10},{...sell,time:25},{...sell,estimated:true},{...sell,price:101}]);
 assert.deepEqual(r,{ofi:13,bidRefill:12,askRefill:0,bidHeld:7,askHeld:0});
 assert.equal(touchFlow(books.slice(0,1),[]),null);
 assert.equal(touchFlow([...books,b(24,1)],[]),null);
 assert.equal(touchFlow([b(10,20),b(15,8),b(20,22,101)],[])?.bidRefill,0);
 assert.equal(touchFlow([b(10,20),b(10,5)],[])?.ofi,-15);
 const ask=touchFlow([b(10,10),{...b(15,10),asks:[[102,4]]},b(20,10)],[{...sell,side:'buy',price:102}]);
 assert.deepEqual(ask,{ofi:0,bidRefill:0,askRefill:6,bidHeld:0,askHeld:7});
});

import {orbOutcomes,pairedRefill} from '../src/app/gex-cockpit-model.ts';
test('completed ORB outcomes use only subsequent known candles, never guess intrabar order',()=>{
 const b=(i:number,close:number,high=close,low=close)=>({
   start:String(i*3e11),available:String((i+1)*3e11),at:String((i+1)*3e11),close,high,low,upper:105,lower:95});
 const first=b(1,110,135,90);
 assert.equal(orbOutcomes([first])[0].state,'Open at cursor');
 assert.equal(orbOutcomes([first,b(2,112,130,101)])[0].state,'2R touched');
 assert.equal(orbOutcomes([first,b(2,112,130,100)])[0].state,'Both · order unknown');
 assert.equal(orbOutcomes([first,b(3,131)])[0].state,'Missing candle');
 assert.equal(orbOutcomes([{...first,at:String(6e11+1)}])[0].state,'Late or invalid reference');
 assert.deepEqual(orbOutcomes([first,b(2,100),b(3,90),b(4,70)]).map(x=>x.state),['Stop touched','2R touched']);
 assert.equal(orbOutcomes([first,b(2,135),b(3,130)]).length,1);
 assert.throws(()=>orbOutcomes([first,first]));
 assert.throws(()=>orbOutcomes([first,{...b(2,111),upper:106}]));
});
test('paired refill requires a print during depletion followed by replenishment at the same touch',()=>{
 const b=(time:number,q:number,px=100)=>({time,bids:[[px,q] as [number,number]],asks:[[102,12] as [number,number]]});
 const print={time:12,price:100,side:'sell',qty:8,estimated:false};
 const books=[b(10,15),b(15,5),b(20,9)];
 assert.deepEqual(pairedRefill(books,[print]),{bid:4,ask:0,episodes:1});
 for(const change of [{estimated:true},{time:10},{time:15},{time:17},{side:'buy'},{price:101}])
   assert.equal(pairedRefill(books,[{...print,...change}]).bid,0);
 assert.equal(pairedRefill([books[0],books[1],b(20,15,101)],[print]).bid,0);
});

import {orbWindow} from '../src/app/gex-cockpit-model.ts';
test('retained ORB quotes quarantine an unordered receipt group and never bridge it',()=>{
 const open=1798428600,at=(open+1200)*1000;
 const l=(price:number,quantity:number)=>({price,quantity,orders:1});
 const tick=(offset:number,n:number)=>({time:open,price:102,volume:10,received_at_ms:at+offset,bids:[l(100,n),l(99,1)],asks:[l(103,1)]});
 const inst={symbol:'TEST',security_id:'10',exchange_segment:'MCX_COMM',tick_size:1};
 const data={schema:'orb-window-v1',open,at,inst,feed:{...inst,depth_level:2,ticks:[tick(-3,10),tick(-2,3),tick(-1,5),tick(0,12)],
   provider_bars:Array.from({length:20},(_,n)=>({symbol:'TEST',time:open+n*60,open:99,high:101,low:98,close:100}))}};
 const parse=()=>orbWindow(JSON.stringify(data));
 assert.equal(parse().flow?.bidRefill,7);
 data.feed.ticks[2].bids.reverse();
 data.feed.ticks.splice(3,0,tick(-1,5));
 assert.equal(parse().receipts,3);
 assert.equal(parse().flow?.bidRefill,0);
 assert.equal(parse().transitions,1);
 data.feed.ticks.at(-1)!.bids.reverse();
 assert.throws(parse,/Latest book/);
 data.feed.ticks.at(-1)!.bids.reverse();data.feed.provider_bars.splice(3,1);
 assert.throws(parse,/minute/);
});

function pointWindow(volumes:number[]=[1,2,3]){
 const open=1798428600,at=(open+1800)*1000;
 const tick=(n:number,bid:number,ask:number,bq:number,aq:number)=>({time:open+n,price:(bid+ask)/2,volume:10,received_at_ms:open*1000+n*1000,bids:[{price:bid,quantity:bq,orders:1},{price:bid-1,quantity:2,orders:1}],asks:[{price:ask,quantity:aq,orders:1},{price:ask+1,quantity:3,orders:1}]});
 const bars=Array.from({length:30},(_,n)=>({symbol:'TEST',time:open+n*60,open:100+n,high:102+n,low:99+n,close:101+n,volume:volumes[n%volumes.length]}));
 return JSON.stringify({schema:'orb-window-v1',open,at,inst:{symbol:'TEST',security_id:'10',exchange_segment:'MCX_COMM',tick_size:1},feed:{symbol:'TEST',security_id:'10',exchange_segment:'MCX_COMM',depth_level:2,
   ticks:[tick(1,100,102,10,8),tick(2,101,103,13,6),tick(3,101,103,7,12)],provider_bars:bars}});
}
test('retained window separates visible liquidity, completed-bar structure and unavailable trade claims',()=>{
 const result=orbWindow(pointWindow());
 const entries=new Map(result.details.map(([name,value,basis])=>[name,[value,basis]]));
 assert.deepEqual(entries.get('Book imbalance, visible'),['-25.00%','top 2 levels per side']);
 assert.deepEqual(entries.get('Bid movement'),['up 1 / down 0','2 adjacent valid receipt states']);
 assert.deepEqual(entries.get('Ask movement'),['up 1 / down 0','2 adjacent valid receipt states']);
 assert.deepEqual(entries.get('Visible bid pull / stack'),['6 / 0','same best bid price only']);
 assert.deepEqual(entries.get('Aggressor CVD'),['Unavailable','no confirmed aggressor-side trades']);
 assert.equal(entries.get('ATR 14, completed minutes')?.[0],'3.00');
 assert.equal(entries.get('VWAP proxy, completed minutes')?.[0],'115.50');
 assert.deepEqual(entries.get('Structure, completed minutes'),['Higher highs / higher lows','last 3 complete minute bars']);
 assert.deepEqual(new Map(orbWindow(pointWindow([0])).details.map(([k,v])=>[k,v])).get('VWAP proxy, completed minutes'), 'Unavailable');
});

test('missing volume withholds VWAP and expired futures cannot enter an ORB study',()=>{
 const a=JSON.parse(pointWindow());
 delete a.feed.provider_bars[2].volume;
 assert.equal(orbWindow(JSON.stringify(a)).details.find(r=>r[0].startsWith('VWAP proxy'))![1],'Unavailable');
 a.inst.expiry='2025-12-15';
 assert.throws(()=>orbWindow(JSON.stringify(a)),/expired/);
});
import {flowWindow,rangeSequence,paperGates} from '../src/app/gex-cockpit-model.ts';
test('observed pressure uses only strictly bracketed prints and separates depletion from refill',()=>{
 const books=[10,4,9,7].map((q,i)=>({time:100*i,bids:[[90,q] as [number,number]],asks:[[91,10] as [number,number]]}));
 const tape=[0,10,100,150,210,300].map(time=>({time,side:'sell',qty:8,estimated:time===150,price:90}));
 const a=flowWindow(books,tape);
 assert.equal(a.bid.consumed,8);assert.equal(a.bid.persist,4);assert.equal(a.delta,-16);assert.equal(a.bid.unmatched,0);
 assert.equal(flowWindow(books,[]).delta,null);
 assert.equal(flowWindow(books,[]).bid.unmatched,8);
 assert.throws(()=>flowWindow([...books,books[0]],tape));
});
test('retests, failures, gaps and later closes do not rewrite earlier range decisions',()=>{
 const bars=[102,103,99,94,96].map((close,i)=>({start:String(i*3e11),at:String((i+1)*3e11),available:String((i+1)*3e11),close,high:close+1,low:i===1?100:close-1,upper:100,lower:95}));
 const a=rangeSequence(bars);
 assert.deepEqual(a.map(x=>x.state),['Breakout watch','Retest','Failed breakout','Breakdown watch','Failed breakdown']);
 assert.deepEqual(a.slice(0,2),rangeSequence(bars.slice(0,2)));
 assert.equal(rangeSequence([bars[0],bars[2]])[1].state,'Gap');
 const g={healthy:true,side:'CE' as const,trap:false,room:true,flow:false,environment:true,contract:false,risk:false,history:false};
 assert.equal(paperGates(g).state,'WAIT');
 assert.equal(paperGates({...g,trap:true}).state,'POTENTIAL TRAP');
 assert.equal(paperGates({...g,healthy:false,trap:true}).state,'BLOCKED');
 assert.equal(paperGates({...g,flow:true,contract:true,risk:true,history:true}).state,'CE PAPER SETUP');
});
import {sampledRange} from '../src/app/gex-cockpit-model.ts';
test('sampled ORB uses declared opening and only completed consecutive bars',()=>{
 const start=1798515000000,at=start+1200000;
 const rows=Array.from({length:21},(_,i)=>[start+60000*i,100,i===20?999:i>=15?105:102,98,i>=15?104:100]);
 assert.equal(sampledRange(rows,start,at)?.context?.state,'Breakout watch');
 assert.equal(sampledRange(rows,start,at)?.last?.high,105);
 assert.equal(sampledRange(rows,start,at-1)?.last,undefined);
 assert.equal(sampledRange(rows.slice(1),start,at),null);
 assert.equal(sampledRange([...rows.slice(0,16),...rows.slice(17)],start,at),null);
 assert.equal(sampledRange(rows,start,at+120000),null);
});

import {mcxEvidence} from '../src/app/gex-cockpit-model.ts';
test('MCX evidence binds tape, touch refill and per-lot charges to a specific snapshot',()=>{
 const hash='a'.repeat(64),at=1798545920000,key='MCX_COMM:12',ts=(n:number)=>String(BigInt(at+n)*1000000n);
 const context={hash,key,expiry:'2026-12-31',at,ids:['24']};
 const books=[10,6,9].map((q,j)=>({time:at-2000+j*1000,bids:[[100,q]],asks:[[101,8]]}));
 const print={key,source:'classified',sequence:'1',id:'p1',exchange:ts(-1500),received:ts(-1499),side:'sell',price:100,qty:4};
 const audit={kind:'contract-note',classifier:'fixture',broker:'test',reference:'fixture',currency:'INR',lines:[{name:'fee',entry:100,exit:150}]};
 const data={schema:'mcx-paper-v1',inputHash:hash,futureKey:key,expiry:context.expiry,asOf:ts(0),
   tape:{source:'fixture',classification:'venue-side',bookUnit:'contracts',tradeUnit:'contracts',tick:1,start:ts(-2000),through:ts(0),books,trades:[print,{...print}]},
   cost:{id:'24',unitSource:'fixture',contractSize:50,quotationSize:5,unit:'g',lots:1,entry:1,exit:1.5,audit}};
 const read=(d:unknown)=>mcxEvidence(d,context);
 const r=read(data);assert.equal(r.flow?.delta,-4);assert.equal(r.flow?.refill.bid,3);
 assert.equal(r.cost?.multiplier,10);assert.equal(r.cost?.roundTrip,2.5);
 for(const bad of [{inputHash:'b'.repeat(64)},{futureKey:'MCX_COMM:1'},{cost:{...data.cost,id:'25'}},
   {cost:{...data.cost,entry:0}},{tape:{...data.tape,tradeUnit:'units'}},{tape:{...data.tape,classification:'inferred'}},
   {tape:{...data.tape,trades:[print,{...print,qty:5}]}},{tape:{...data.tape,books:books.slice(1)}}])
   assert.throws(()=>read({...data,...bad}));
});

import {historyMarkers} from '../backend/gex.ts';
import {compareMarker,markerReadout,explainChange} from '../src/app/gex-markers.ts';
import {priceOption,black76} from '../backend/gex.ts';

test('strike history uses elapsed time through dense streams, expiry of evidence and reset barriers',()=>{
 const second=1000000000n,now=3700n*second;
 const samples=Array.from({length:3701},(_,i)=>({at:BigInt(i)*second,ok:true}));
 const read=()=>historyMarkers(samples,samples.length-1,now,x=>x.ok?x.at:null,x=>x.at+5n*second);
 assert.deepEqual(read().map(x=>x.sample?.at),[2800n,1900n,100n].map(t=>t*second));
 samples[2800].at+=1n;
 assert.equal(read()[0].sample?.at,2799n*second);
 samples.splice(1890,11);
 assert.equal(read()[1].sample,undefined);
 samples[3000].ok=false;
 assert.ok(read().every(x=>!x.sample));
});
test('marker delta, absolute strength, zero baseline and irregular rates',()=>{
 const a={at:3600000,value:-450},b={at:2700000,value:-300},c={at:1800000,value:200};
 assert.deepEqual(compareMarker(a,b),{delta:-150,pct:-50,magnitude:150,reversal:false,velocity:-10});
 assert.equal(compareMarker(a,c)?.reversal,true);
 assert.equal(compareMarker(a,{...b,value:0})?.pct,null);
 assert.equal(compareMarker(a,a),null);
 const result=markerReadout(25000,'Net GEX','test',a,[b,c,undefined]);
 assert.match(result,/60m.*unavailable/);
 assert.match(result,/Acceleration.*1\.56/);
 assert.match(result,/reversal/);
 assert.match(markerReadout(42,'Net','test',{at:3600000,value:60},[{at:2670000,value:44.5},{at:1800000,value:30}]),/Acceleration.*0 /);
});
test('strike attribution reconciles model repricing and rejects changed legs',()=>{
 for(const future of [true,false]){
   const quote=(price:number,time:number,iv:number,units:number)=>{
     const value=(future?black76(price,100,iv,time,'CE',.03):priceOption(price,100,iv,time,'CE',.03,.01)).gamma*price**2*.01*units;
     return {price,rate:.03,dividend:.01,future,value,legs:[{key:'x',right:'CE' as const,iv,time,units}]};
   };
   const a=quote(100,.02,.3,75),b=quote(103,.018,.29,120);
   const parts=explainChange(100,a,b);
   assert.ok(parts&&Math.abs(parts.spot+parts.time+parts.iv+parts.oi-(b.value-a.value))<1e-9);
   assert.equal(explainChange(100,a,{...b,legs:[]}),null);
   assert.equal(explainChange(100,a,{...b,rate:.04}),null);
 }
});

test('GEX numerical noise is flat, genuine changes and reversals survive',()=>{
 const a={at:900000,value:3691283.9},b={at:0,value:a.value-3.28e-6};
 assert.equal(compareMarker(a,b)?.magnitude,0);
 assert.equal(compareMarker(a,b)?.velocity,0);
 assert.equal(compareMarker(a,{...b,value:a.value-1})?.magnitude,1);
 assert.equal(compareMarker(a,{...b,value:-a.value})?.reversal,true);
 assert.equal(compareMarker({...a,value:1e-15},{...b,value:-1e-15})?.reversal,false);
});

test('live dashboard routes each native page to the existing chart and excludes replay',()=>{
 for(const name of ['Map','Profiles','Session heat','Price pane','Expiry board','Paper plan','Audit','Strikes','Momentum','Depth sync','ORB study','Journal'])
   assert.equal(studyRequest({type:'lmf-study',name},'http://127.0.0.1:63863',true),name);
 assert.equal(studyRequest({type:'lmf-study',name:'Replay chart'},'http://127.0.0.1:63863',true),null);
});
