import test from 'node:test';
import assert from 'node:assert/strict';
import {RelayBooks,decodeMarket,chainQuotes,subscriptions,RelayClient} from '../backend/gex-dhan.ts';

const a={segment:2,name:'NSE_FNO',id:10,key:'NSE_FNO:10',tick:.05,depth:20 as const};
const b={...a,id:11,key:'NSE_FNO:11'};
function side(id:number,kind:number,p:number){
 const x=Buffer.alloc(28);x.writeInt16LE(28);x[2]=kind;x[3]=2;x.writeInt32LE(id,4);
 x.writeDoubleLE(p,12);x.writeUInt32LE(200,20);x.writeUInt32LE(2,24);return x;
}
test('connection scope, atomic separate sides, gap invalidates all, no stale side pairing',()=>{
 const book=new RelayBooks([a,b],10n,'connection');
 const x=side(10,41,100),y=side(11,41,101),z=side(10,51,100.05);
 assert.deepEqual(book.push(x,1n,1n),[]);
 assert.deepEqual(book.push(y,2n,2n),[]);
 assert.deepEqual(book.push(y,2n,2n),[]);
 assert.deepEqual(book.push(z,3n,3n)[0].bids,[[2000,200,2]]);
 assert.throws(()=>book.push(y,4n,5n),/gap/);
 assert.throws(()=>book.push(x,5n,6n),/recovery/);
 const blank=new RelayBooks([a],2n,'unknown');
 blank.push(x,1n);assert.throws(()=>blank.push(z,4n),/skew/);
});
test('Dhan FullDepth is NSE-only even with a permissive relay depth list',()=>{
 for(const [name,segment] of [['MCX_COMM',5],['BSE_FNO',8],['NSE_FNO',5]] as const){
   const feed={...a,name,segment,key:name+':10'};
   assert.throws(()=>subscriptions([feed],{depths:[20],batch:1,total:1}),/depth/i);
   const raw=side(10,41,100);raw[3]=segment;
   assert.throws(()=>decodeMarket(raw,feed),/depth/i);
 }
});

test('5-level sparse full packet preserves tick identity, rejects malformed and off-grid',()=>{
 const x=Buffer.alloc(162);x[0]=8;x.writeUInt16LE(162,1);x[3]=2;x.writeUInt32LE(10,4);
 x.writeFloatLE(100.05,8);x.writeUInt32LE(3,62);x.writeUInt32LE(2,66);x.writeFloatLE(100,74);x.writeFloatLE(100.05,78);
 const m={...a,depth:5 as const};
 assert.equal(decodeMarket(x,m).lastTicks,2001);
 assert.throws(()=>decodeMarket(x.subarray(0,161),m));
 x.writeFloatLE(100.02,74);assert.throws(()=>decodeMarket(x,m));
 assert.equal(subscriptions([a,a,b],{depths:[20],batch:1,total:2}).length,2);
 assert.throws(()=>subscriptions([a,b],{depths:[5],batch:1,total:2}));
});

import {cashExposure} from '../src/app/gex-native.ts';
import {RelaySession,activeFutures,ChartPublisher} from '../backend/gex-dhan.ts';
import type {Universe} from '../backend/gex-session.ts';
const spot={...a,name:'IDX_I',segment:0,id:1,key:'IDX_I:1',depth:0 as const};
const fut={...a,id:999,key:'NSE_FNO:999',depth:0 as const};
const day='2025-12-30',open=BigInt(Date.parse(day+'T09:15:00+05:30'))*1000000n;
const dates=[day,'2026-01-06','2026-01-27'];
const stamp={observed:String(open),available:String(open),oiObserved:String(open)};
function fixture(){
 const settlement=Object.fromEntries(dates.map(d=>[d,String(BigInt(Date.parse(d+'T15:30:00+05:30'))*1000000n)]));
 const u:Universe={master:'m',calendar:'cal',segment:a.name,day,underlying:'DEMO',open:String(open),close:settlement[day],
  settlement,oiUnit:'contracts',unitSource:'synthetic',maxQuoteAge:'1000000000',maxOiAge:'60000000000',futureKey:fut.key,
  futureTick:fut.tick,futureEnd:settlement[dates[1]],driftExpiry:day,contracts:[]};
 const replies=new Map();
 for(const expiry of dates){
   const oc:Record<string,any>={};
   for(let k=940;k<=1060;k+=5){
     const row=oc[k]={} as Record<string,any>;
     for(const right of ['CE','PE'] as const){
       const native_id=String(100+u.contracts.length),key=a.name+':'+native_id;
       u.contracts.push({instrument:{key,native_id,segment:a.name,venue:'Dhan',revision:1,currency:'INR',
        tick_num:1n,tick_den:20n,qty_num:1n,qty_den:1n,qty_unit:'unknown',unit_source:null,
        lot_quanta:expiry===day?25n:50n,multiplier_num:1n,multiplier_den:1n,valuation:'linear',session_calendar:'cal',expiry_ns:null},
        extension:{key,revision:1,underlying:u.underlying,master:'m',calendar:'cal',trading_date:day,kind:'option',
         code:'OPTIDX',expiry,strike:String(k),right}});
       row[right.toLowerCase()]={oi:100+k,implied_volatility:16,security_id:native_id,top_bid_price:2,top_ask_price:2.05};
     }
   }
   replies.set(expiry,{status:'success',data:{oc}});
 }
 return {u,replies};
}
function ticker(f:typeof spot,p:number){
 const x=Buffer.alloc(16);x[0]=2;x.writeUInt16LE(16,1);x[3]=f.segment;x.writeUInt32LE(f.id,4);
 x.writeFloatLE(p,8);x.writeUInt32LE(Number(open/1000000000n),12);return x;
}
test('default inert, simulated socket and REST → canonical 150-leg session, rate limit, stale, lock',async()=>{
 const {u,replies}=fixture(),session=new RelaySession(u,spot);
 let now=0,attempts=0,drops=0;
 const sockets:any[]=[];
 const port={authorize:()=>true,now:()=>now,receipt:()=>open,connect:()=>{
   attempts++;const s:any={send:(x:string)=>assert.equal(JSON.parse(x).request.RequestCode,15),close:()=>{}};
   sockets.push(s);return s;
 },post:async({Expiry}:any)=>({status:200,body:replies.get(Expiry),clock:stamp})};
 const policy={depths:[0],batch:2,total:2,scope:'unknown' as const,skewNs:100n,staleMs:100,retryMs:5,capMs:20,chainIntervalMs:3};
 const create=(enabled?:boolean)=>new RelayClient(port,[spot,fut],policy,e=>session.update(e),()=>drops++,enabled);
 create().poll();assert.equal(attempts,0);
 const c=create(true);c.poll();const sock=sockets[0];sock.onopen();
 sock.onmessage({data:Buffer.concat([ticker(spot,1000),ticker(fut,1002)])});
 for(const expiry of dates){
   const get=()=>c.optionChain({Expiry:expiry,UnderlyingScrip:1,UnderlyingSeg:'IDX_I'},(r,t)=>session.chain(expiry,r,t,'percent'));
   assert.equal(await get(),true);assert.equal(await get(),false);now+=3;
 }
 const slice={id:'test',asOf:String(open),bars:[]};
 const result=session.publish(slice);
 const {levels,metrics}=result;
 const publication=await publicationCopy(await new ChartPublisher(u).write(slice,result));
 const book={symbol:'DEMO',exchange_segment:'IDX_I',security_id:'1',at:Number(open/1000000n)};
 const converted=await cashExposure(publication.body,publication.pin,book);
 const report=JSON.parse(JSON.parse(publication.body).report);
 const {mkdtempSync,readFileSync}=await import('node:fs');
 const folder=mkdtempSync((await import('node:os')).tmpdir()+'/chart-');
 const {spawnSync}=await import('node:child_process');
 const send=(line:string)=>spawnSync(process.execPath,['--experimental-transform-types','scripts/gex-session.mts','--publish',folder,report.policyHash],
   {input:line+'\n',encoding:'utf8'});
 const trade={key:'NSE_FNO:124',id:'test-1',price:2.05,qty:7,at:Number(open/1000000n)};
 const tape=(t:typeof trade)=>new ChartPublisher(u).write(slice,result,{[trade.key]:[t]});
 const executed=JSON.parse(await tape(trade));
 assert.deepEqual(executed.metrics.optionPrints[trade.key],[trade]);
 for(const change of [{price:2.01},{at:trade.at+1},{key:'NSE_FNO:125'}])await assert.rejects(tape({...trade,...change}));
 // A fresh relay session must drop old prices, but the writer still checks
 // ordinal continuity when returning to a previously selected policy.
 const cursors=new Map<string,{ordinal:number;at:bigint}>();
 const writeAt=(time:bigint)=>new ChartPublisher(u,cursors).write({...slice,asOf:String(time)},
   {...result,levels:{...result.levels,asOf:String(time)}});
 assert.equal(JSON.parse(await writeAt(open)).ordinal,1);
 assert.equal(JSON.parse(await writeAt(open+1n)).ordinal,2);
 await assert.rejects(writeAt(open));
 const stock=await publicationCopy(await new ChartPublisher(u).write(slice,{...result,metrics:{...result.metrics,spotKey:'NSE_EQ:1'}}));
 const idx=send(JSON.parse(publication.body).report);
 assert.equal(idx.status,0,idx.stderr);
 const opt={...book,exchange_segment:'NSE_FNO',security_id:'124',expiry:day,strike:1000,side:'CE',lot_size:25,tick_size:.05};
 const linked=await cashExposure(publication.body,publication.pin,opt);
 assert.equal(linked.series.length,3);
 for(const wrong of [{strike:995},{side:'PE'},{expiry:dates[1]},{security_id:'40404'},{lot_size:50},{tick_size:1},{exchange_segment:'BSE_FNO'}]){
   await assert.rejects(cashExposure(publication.body,publication.pin,{...opt,...wrong}));
 }
 const sent=send(JSON.parse(stock.body).report);
 assert.equal(sent.status,0,sent.stderr);
 const [pin,body]=readFileSync(folder+'/current.gex','utf8').split('\n');
 assert.equal(pin,stock.pin);
 assert.equal((await cashExposure(body,pin,{...book,exchange_segment:'NSE_EQ'})).series.length,3);
 assert.notEqual(send(JSON.stringify({...report,policyHash:'0'.repeat(64)})).status,0);
 assert.equal(readFileSync(folder+'/current.gex','utf8'),'BLOCKED');
 const first=JSON.parse(stock.body).report;
 const newer=JSON.parse(first);
 newer.asOf=newer.levels.asOf=String(BigInt(newer.asOf)+1n);
 newer.ordinal++;
 const pair=()=>send(first+'\n'+JSON.stringify(newer));
 assert.equal(pair().status,0);
 const {writeFileSync}=await import('node:fs');
 const second={...newer,policyHash:'b'.repeat(64),ordinal:1};
 const policies=JSON.stringify([report.policyHash,second.policyHash]);
 writeFileSync(folder+'/policies.json',policies);
 const catalog='catalog:'+createHash('sha256').update(policies).digest('hex');
 const batch=(rows:unknown[])=>spawnSync(process.execPath,['--experimental-transform-types','scripts/gex-session.mts','--publish',folder,catalog],
   {input:first+'\n'+rows.map(r=>JSON.stringify(r)).join('\n')+'\n',encoding:'utf8'});
 const back={...JSON.parse(first),ordinal:2,asOf:String(BigInt(second.asOf)+1n)};
 back.levels.asOf=back.asOf;
 assert.equal(batch([second,back]).status,0);
 assert.notEqual(batch([{...second,policyHash:'c'.repeat(64)}]).status,0);
 writeFileSync(folder+'/policies.json',policies+' ');
 assert.notEqual(batch([second]).status,0);
 newer.metrics.spotKey='NSE_EQ:2';
 assert.notEqual(pair().status,0);
 assert.equal(readFileSync(folder+'/current.gex','utf8'),'BLOCKED');
 newer.metrics.spotKey='NSE_EQ:1';newer.ordinal++;
 assert.notEqual(pair().status,0);
 const later=await publicationCopy(JSON.stringify({...report,ordinal:42}));
 assert.equal((await cashExposure(later.body,later.pin,book)).series.length,3);
 for(const ordinal of [0,-1,1.5,'2']){
   const bad=await publicationCopy(JSON.stringify({...report,ordinal}));
   await assert.rejects(cashExposure(bad.body,bad.pin,book));
 }
 assert.equal(converted.series.length,3);
 assert.equal(converted.series[0].audit.length,50);
 assert.equal(converted.series[0].audit[0].contracts,metrics.options[0].units);
 assert.equal(converted.series[0].levels?.callWall,levels.expiries[0].callWall);
 await assert.rejects(cashExposure(publication.body,publication.pin,{...book,security_id:'2'}));
 await assert.rejects(cashExposure(publication.body,publication.pin,{...book,exchange_segment:'BSE_EQ'}));
 await assert.rejects(cashExposure(publication.body,'a'.repeat(64),book));
 assert.equal(metrics.options.length,150);assert.equal(metrics.options[0].iv,.16);assert.equal(metrics.options.at(-1)?.lot,50);
 assert.equal(metrics.basis,2);assert.equal(levels.expiries.length,3);
 assert.ok(Math.abs(levels.net)<1e-6);
 now=101;c.poll();assert.equal(c.health.state,'backoff');now+=20;c.poll();
 sock.onmessage({data:'invalid'});assert.equal(drops,1);
 sockets[1].onerror();sockets[1].onclose({code:4401});now+=100;c.poll();assert.equal(c.health.state,'locked');assert.equal(attempts,2);
});
test('no stale master roll, missing leg, ambiguous strike, future OI or 200-row count mismatch',()=>{
 const {u,replies}=fixture(),reply=replies.get(day);
 assert.equal(activeFutures([u,{...u,master:'old'}],u,open).length,1);
 assert.equal(activeFutures([u],u,BigInt(u.futureEnd)).length,0);
 assert.throws(()=>chainQuotes(u,day,reply,{...stamp,oiObserved:String(open+1n)},'percent'),/clock/);
 reply.data.oc['940.0']=reply.data.oc[940];assert.throws(()=>chainQuotes(u,day,reply,stamp,'percent'));
 delete reply.data.oc['940.0'];delete reply.data.oc[940].pe;assert.throws(()=>chainQuotes(u,day,reply,stamp,'percent'));
 const x=side(10,41,100);assert.throws(()=>decodeMarket(x,{...a,depth:200}));
 x.writeUInt32LE(1,8);assert.equal(decodeMarket(x,{...a,depth:200}).bids.length,1);
});

import {classifiedTape,decisionEvidence,estimateDhanRoundTrip} from '../backend/gex-paper.ts';
import {setupChecks,completedATR} from '../src/app/gex-cockpit-model.ts';
const trade={id:'A',side:'buy',qty:50,price:1002,exchange:'90',received:'91',key:fut.key,source:'classified',sequence:'1'};
test('classified tape rejects conflicts, estimates, gaps and future leakage, preserves distinct trades',()=>{
 const t=(rows:any[])=>classifiedTape(rows,fut.key,80n,100n,.05);
 assert.equal(t([trade,trade]).delta,50);
 assert.equal(t([trade,{...trade,id:'B',sequence:'2'}]).delta,100);
 for(const bad of [{qty:10},{source:'estimate'},{received:'101'},{key:'CE'},{id:'B',sequence:'3'},{price:1002.01}])
   assert.throws(()=>t([trade,{...trade,...bad}]));
});
test('completed ORB checks distinguish failure, retest, missing context and time gaps',()=>{
 const step=300000000000n;
 const bars=[102,103,99].map((close,i)=>({start:String(step*BigInt(i+1)),available:String(step*BigInt(i+2)),at:String(step*BigInt(i+2)),high:close+1,low:close-3,close,upper:100,lower:95}));
 assert.equal(setupChecks(bars.slice(0,2),{}).length,12);
 assert.equal(setupChecks(bars.slice(0,2),{})[2].side,'CE');
 assert.equal(setupChecks(bars,{})[3].side,'PE');
 assert.equal(setupChecks(bars,{})[8].available,false);
 assert.equal(completedATR(bars,2),5.5);
 assert.equal(completedATR([bars[0],bars[2]],1),null);
});

import {paperGates,flowWindow,pairedRefill} from '../src/app/gex-cockpit-model.ts';
const tariff={source:'synthetic schedule',segment:'MCX_COMM',validFrom:String(open),validUntil:String(open+300000000000n),
 brokeragePaise:2000,exchangePpm:418,sebiPpm:1,otherPpm:0,sellTaxPpm:500,buyStampPpm:30,gstPpm:180000};
test('dated paper charges and immediate unwind walk both sides without assuming fills',()=>{
 const book={key:'MCX_COMM:123',tick:.05,received:String(open),asks:[[10,2],[10.05,1]],bids:[[9.95,1],[9.9,2]]};
 const estimate=(b=book,t=tariff,at=String(open),qty=3)=>estimateDhanRoundTrip(b,t,at,'100',qty,100);
 const r=estimate();
 assert.equal(r.entry,3005);assert.equal(r.exit,2975);
 assert.equal(r.slippage,15);assert.equal(r.spread,15);
 assert.equal(r.entryFees,25.09);assert.equal(r.exitFees,26.06); // 20 + 1.24 + 3.82 + 1 sell tax
 assert.equal(r.totalCost,81.15);
 assert.throws(()=>estimate({...book,asks:[[10,4294967296]]}));
 assert.throws(()=>estimate({...book,asks:[[10,1],[10.05,2]],bids:[[9.95,3]]},tariff,String(open),0));
 assert.throws(()=>estimate({...book,received:String(open-1n)},{...tariff,validFrom:String(open)}));
 assert.throws(()=>estimate(book,{...tariff,source:'   '}));
 for(const bad of [{key:'NSE_FNO:123'},{bids:[[10,4]]},{bids:[[9.95,1],[9.95,3]]},{asks:[[10.01,3]]},
   {asks:[[10,1]]},{received:String(open+1n)},{received:String(open-101n)}])assert.throws(()=>estimate({...book,...bad}));
 for(const bad of [{source:''},{sellTaxPpm:NaN},{validUntil:String(open-1n)},{validFrom:String(open+1n)}])
   assert.throws(()=>estimate(book,{...tariff,...bad}));
 assert.throws(()=>estimate(book,tariff,String(open),4));
});
test('independent paper gates need linked tape, both book sides, dated costs and mature held-out comparisons',()=>{
 const now=String(open),end=String(open+300000000000n),before=String(open-100n),key='NSE_FNO:22';
 const option={key,right:'CE' as const,expiry:day,settlement:String(open+86400000000000n),strike:1000,
  tick:.05,lot:25,ask:4.25,bid:4.2,units:200,observed:now,delta:.5,gamma:.01,theta:-1,vega:1,iv:.2};
 const book={tick:.05,received:now,epoch:'1',sub:0,dataset:'demo',ordinal:'1',bids:[[4.2,50]],asks:[[4.25,50]]};
 const input:any={inputHash:'input',capture:'copy',asOf:now,sessionOpen:before,sessionClose:String(open+3600000000000n),futureKey:fut.key,
   underlying:'DEMO',side:'CE',spot:1000,stop:995,target:1020,maxAge:'100',rate:0,dividend:0,modelVersion:'model',
   books:[{...book,key:fut.key,kind:'FUT',bids:[[1002,10]],asks:[[1002.05,10]]},{...book,key,kind:'CE',strike:1000,expiry:day}],
   options:[option],volume:{[key]:'100'}};
 const records=[1,2,3].flatMap(i=>['ORB','ORB+P0F'].map(strategy=>({strategy,id:String(i),inputHash:'example-'+i,
   at:String(i*100),end:String(i*100+20),right:'CE',underlying:'DEMO',modelVersion:'model',outcome:'QUALIFIED',observedExit:true,
   entryPremium:5,exitPremium:strategy==='ORB'?5:7,units:25,costs:1,holdMinutes:null,maximumAdverse:null,maximumFavorable:null})));
 const e:any={inputHash:'input',capture:'copy',asOf:now,dataset:'demo',epoch:'1',futureKey:fut.key,
   tape:{source:'fixture',start:before,through:now,trades:[{...trade,exchange:String(open-10n),received:now}]},
   execution:{source:'fixture',validFrom:before,validUntil:end,holdNs:'300000000000',lots:1,unit:'units',maxSpreadTicks:2,
    costs:{entryFixed:1,exitFixed:1,perUnitSlippage:.05},maxDebit:200,minimumNetRR:1},
   research:{source:'fixture',modelVersion:'model',warmup:1,width:1,minimumSettled:2,records}};
 const opposite={...option,key:'NSE_FNO:23',right:'PE' as const,delta:-.5};
 input.books.push({...book,key:opposite.key,kind:'PE',strike:1000,expiry:day});
 input.options.push(opposite);
 const mismatch={...input,options:[option,{...opposite,bid:24.2,ask:24.25}],
   books:[...input.books.slice(0,2),{...input.books[2],bids:[[24.2,50]],asks:[[24.25,50]]}]};
 assert.equal(decisionEvidence(mismatch,e).contract,false,'paired prices inconsistent with parity');
 assert.equal(decisionEvidence({...input,books:input.books.slice(0,2)},e).contract,false,'missing opposite book');
 const result=decisionEvidence(input,e);
 assert.equal(paperGates({...result,healthy:true,room:true,environment:true,side:'CE',trap:false}).state,'CE PAPER SETUP',JSON.stringify(result.notes));
 assert.equal(result.maximumLoss,110.75);
 const priced={...e,execution:{...e.execution,tariff:{...tariff,segment:'NSE_FNO'}}};
 const expensive=decisionEvidence(input,priced);
 assert.equal(expensive.risk,false);
 assert.ok(expensive.notes.some(s=>s.includes('tariff')));
 const small={...priced,execution:{...priced.execution,tariff:{...priced.execution.tariff,brokeragePaise:10}}};
 assert.equal(decisionEvidence(input,small).risk,true);
 assert.ok(result.plan);
 assert.equal(result.plan.key,result.selected?.key);
 assert.equal(result.plan.request.spotStop,input.stop);
 assert.equal(result.plan.request.spotTarget,input.target);
 assert.equal(result.plan.request.targetAt,String(BigInt(input.asOf)+BigInt(e.execution.holdNs)));
 assert.deepEqual(result.plan.request.costs,e.execution.costs);
 assert.equal(result.plan.request.requireAskDepth,true);
 assert.equal(decisionEvidence(mismatch,e).plan,null);
 assert.equal(decisionEvidence(input,{...e,epoch:'2'}).plan,null);
 assert.equal(decisionEvidence(input,{...e,epoch:'2'}).flow,false);
 assert.equal(decisionEvidence(input,{...e,execution:{...e.execution,maxDebit:10}}).risk,false);
 assert.equal(decisionEvidence(input,{...e,tape:{...e.tape,through:before}}).flow,false);
 const repeated=records.map(r=>({...r,inputHash:'reused'}));
 assert.equal(decisionEvidence(input,{...e,research:{...e.research,records:repeated}}).history,false);
 const wrongSide=records.map(r=>r.id==='3'&&r.strategy==='ORB'?{...r,right:'PE'}:r);
 assert.equal(decisionEvidence(input,{...e,research:{...e.research,records:wrongSide}}).history,false);
 records[5].end=now;assert.equal(decisionEvidence(input,e).history,false);
 input.books[1].bids[0][1]=1;assert.equal(decisionEvidence(input,e).contract,false);
});
test('unchanged touch: partial fill bound, unclassified depletion and refill separated',()=>{
 const books=[100,60,90].map((qty,i)=>({time:1+10*i,bids:[[100,qty]] as [number,number][],asks:[[101,120]] as [number,number][]}));
 const trades=[{time:4,price:100,qty:25,side:'sell',estimated:false},{time:6,price:100,qty:100,side:'sell',estimated:true}];
 const w=flowWindow(books,trades);
 assert.equal(w.bid.consumed,25);assert.equal(w.bid.unmatched,15);assert.equal(w.delta,-25);
 assert.equal(pairedRefill(books,trades).bid,25);
});

test('all 12 named setup observations have a positive case, never confirm a delayed close',()=>{
 const step=300000000000n;
 const make=(v:number[])=>v.map((close,i)=>({start:String(step*BigInt(i+1)),available:String(step*BigInt(i+2)),at:String(step*BigInt(i+2)),high:close+2,low:close-2,close,upper:100,lower:90}));
 const examples:[number[],Parameters<typeof setupChecks>[1],string][]=[
   [[102],{},'CE'],[[89],{},'PE'],[[101,102],{},'CE'],[[101,98],{},'PE'],[[89,92],{},'CE'],
   [[99],{call:100},'PE'],[[91],{put:90},'CE'],[[94,96],{zero:95},'CE'],[[99],{flow:-10,sweep:'ask'},'PE'],
   [[101,104],{flow:10,consumed:'ask',net:-3,previousNet:-1,volumeChange:8},'CE'],
   [[101,104],{score:65,priorScore:61},'CE'],[[91,94],{},'CE']];
 for(const [i,[closes,ctx,side]] of examples.entries()){
   const bars=make(closes);
   assert.equal(setupChecks(bars,ctx)[i].side,side,'setup '+i);
   bars.at(-1)!.at=String(BigInt(bars.at(-1)!.at)+1n);
   assert.equal(setupChecks(bars,ctx)[i].available,false);
 }
});
test('dynamic strike ladder uses actual dated series and handles different revisions',()=>{
 const {u}=fixture();
 const series=listedSeries(u,dates[1],1004,open);
 assert.equal(series.find(c=>c.right==='PE'&&c.offset===0)?.strike,1005);
 assert.equal(series.find(c=>c.right==='CE'&&c.offset===-1)?.strike,1000);
 assert.equal(series.find(c=>c.right==='PE'&&c.offset===-1)?.strike,1010);
 assert.throws(()=>listedSeries(u,day,1004,BigInt(u.close)));
 u.contracts[50].extension.master='expired';
 assert.throws(()=>listedSeries(u,dates[1],1004,open));
});
import {listedSeries} from '../backend/gex-dhan.ts';

test('full relay join requires exact futures + CE + PE projection rows, including order counts',()=>{
 const {u,replies}=fixture();
 Object.assign(u,{capture:'f'.repeat(64),sequenceCoverage:'complete',maxBookSkewNs:u.maxQuoteAge});
 const session=new RelaySession(u,spot);
 const ticks=new RelayBooks([spot,fut],1n,'unknown');
 const previous=ticker(spot,999);previous[0]=6;
 assert.equal(ticks.push(previous,open)[0].previousCloseTicks,19980);
 assert.throws(()=>session.update({...ticks.push(ticker(spot,1000),open)[0],tick:.25}));
 for(const f of [spot,fut])session.update(ticks.push(ticker(f,f===spot?1000:1002),open)[0]);
 for(const d of dates)session.chain(d,replies.get(d),stamp,'percent');
 const lines=[999,100,101].map(id=>{
   const feed={...a,id,key:a.name+':'+id};
   const p=id===999?1002:2;
   const books=new RelayBooks([feed],1n,'unknown');
   books.push(side(id,41,p),open);
   const book=books.push(side(id,51,p+.05),open)[0];session.update(book);
   const px=Math.round(p/.05);
   return JSON.stringify({schema_version:2,source_version:2,market:feed.key,epoch:1,ordinal:1,subindex:0,exchange_ns:null,
    received_ns:'time',elapsed_ns:null,master_revision:u.master,calendar_revision:u.calendar,adapter_revision:'synthetic',dataset_revision:u.capture,
    source_depth:20,recorded_depth:20,tick:'0.05',qty_unit:'unknown',sequence_scope:'unknown',display_bids:1,display_asks:1,
    saved_bids:1,saved_asks:1,truncated:false,rows:[{side:'bid',px_ticks:px,qty:200,orders:2},{side:'ask',px_ticks:px+1,qty:200,orders:2}],
    microprice:String(p+.025)}).replace('"time"',String(open));
 });
 const f={id:'depth',asOf:String(open),bars:[],sequence:{domain:'session',value:'1'},synchronizedBooks:lines};
 assert.throws(()=>session.publish({...f,synchronizedBooks:lines.map(l=>l.replace('"orders":2','"orders":3'))}),/projection mismatch/);
 assert.equal(session.publish(f).metrics.depthGroup?.lines.length,3);
 session.invalidate();assert.throws(()=>session.publish(f));
});
test('channel isolation and explicit stale recovery, 200-level complete frame',()=>{
 const c=new RelayBooks([a,b],5n,'channel');
 c.push(side(10,41,100),1n,1n,'A');
 c.push(side(11,41,100),2n,1n,'B');
 assert.throws(()=>c.push(side(10,51,101),3n,3n,'A'),/gap/);
 const x=Buffer.alloc(12+16*200);x.writeInt16LE(x.length);x[2]=41;x[3]=2;x.writeUInt32LE(10,4);x.writeUInt32LE(200,8);
 for(let i=0;i<200;i++){x.writeDoubleLE(100-i*.05,12+i*16);x.writeUInt32LE(i+1,20+i*16);}
 assert.equal(decodeMarket(x,{...a,depth:200}).bids.at(-1)?.[1],200);
});

import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {loopbackPort} from '../backend/gex-dhan.ts';

test('actual loopback WS + REST transport, expiry echo binding and authorization revocation',{timeout:10000},async()=>{
 const {WebSocketServer}=createRequire(import.meta.url)('ws');
 const {replies}=fixture();
 let permits=true,calls=0;
 const server=createServer(async(req,res)=>{
   assert.equal(req.url,'/p0f/optionchain');assert.equal(req.method,'POST');
   assert.equal(req.headers.authorization,undefined);assert.equal(req.headers.cookie,undefined);
   let text='';for await(const chunk of req)text+=chunk;
   const request=JSON.parse(text);calls++;
   if(calls===2)request.Expiry=dates[1];
   res.setHeader('Content-Type','application/json');
   res.end(JSON.stringify({request,clock:stamp,body:replies.get(day)}));
 });
 const ws=new WebSocketServer({server,path:'/p0f/market'});
 ws.on('connection',(peer:any)=>peer.once('message',(raw:Buffer)=>{
   const batch=JSON.parse(raw.toString());
   assert.equal(batch.request.InstrumentList[0].SecurityId,'1');
   peer.send(ticker(spot,1000));
 }));
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const address=server.address();assert.ok(address&&typeof address==='object');
 const port=loopbackPort(address.port,()=>permits,2500,()=>open);
 const request={UnderlyingScrip:1,UnderlyingSeg:'IDX_I',Expiry:day};
 let resolve!:(n:number)=>void,reject!:(e:Error)=>void;
 const result=new Promise<number>((yes,no)=>{resolve=yes;reject=no;});
 const client=new RelayClient(port,[spot],{depths:[0],batch:1,total:1,scope:'unknown',skewNs:1n,
   staleMs:5000,capMs:200,retryMs:20,chainIntervalMs:1},e=>resolve(e.lastTicks!),()=>reject(Error('Disconnected before ticker')),true);
 const timeout=setTimeout(()=>reject(Error('No loopback ticker: '+client.health.state)),3000);
 try{
   client.poll();assert.equal(await result,20000);
   assert.equal(await client.optionChain(request,(r,t)=>{assert.equal(r.status,'success');assert.deepEqual(t,stamp);}),true);
   await assert.rejects(port.post(request),/unrelated REST response/);
   permits=false;client.poll();assert.equal(client.health.state,'locked');
   assert.equal(calls,2);
 }finally{
   clearTimeout(timeout);client.stop();for(const peer of ws.clients)peer.terminate();
   ws.close();server.closeAllConnections();server.close();
 }
});

import {linkedBookReady} from '../src/app/gex-cockpit-model.ts';
test('a fresh report cannot authorize a different linked book, epoch or ambiguous receipt',()=>{
 const book={bids:[[135.40,100]],asks:[[135.45,200]]} as {bids:[number,number][];asks:[number,number][]};
 const active={...book,tick:.05,epoch:'1',received:'100'};
 const cursor={stamp:'100',epoch:'1',uniqueReceipt:true,book};
 assert.equal(linkedBookReady(cursor,active),true);
 for(const changed of [{stamp:'101'},{epoch:'2'},{uniqueReceipt:false},{book:undefined}])
   assert.equal(linkedBookReady({...cursor,...changed},active),false);
 assert.throws(()=>linkedBookReady(cursor,{...active,bids:[[135.40,99]]}),/disagree/);
});

test('explicit future and selected option follow the dated master, never a nearest substitute',()=>{
 const {u}=fixture();
 const next={...u,futureKey:'NSE_FNO:1000',futureEnd:u.settlement[dates[2]],futureLot:50};
 const rev={available:open,validFrom:open,validUntil:BigInt(u.close),series:[u,next]};
 const future={key:next.futureKey,expiry:dates[2],tick:next.futureTick,lot:50};
 const ce={key:'NSE_FNO:124',side:'CE' as const,strike:1000,expiry:day,tick:.05,lot:25};
 const choose=(selection:typeof future|typeof ce)=>selectMaster([rev],{...u,selection},open).current;
 assert.equal(choose(future),next);
 assert.equal(choose(ce),u);
 for(const change of [{key:fut.key},{tick:1},{lot:1},{expiry:day}])assert.throws(()=>choose({...future,...change}));
 for(const change of [{key:'NSE_FNO:125'},{tick:1},{strike:1005},{lot:50},{expiry:dates[1]}])assert.throws(()=>choose({...ce,...change}));
 u.contracts=u.contracts.filter(c=>c.instrument.key!=='NSE_FNO:125');
 assert.throws(()=>choose(ce));
});
test('native selections resolve to the same pinned spot and future across stock, index and option charts',()=>{
 const {u}=fixture(),cash={...u,spotKey:'NSE_EQ:7',spotTick:.05,futureLot:50};
 const rev={available:open,validFrom:open,validUntil:BigInt(u.close),series:[cash]};
 const instrument={symbol:u.underlying,exchange_segment:'NSE_EQ',security_id:'7',tick_size:.05};
 const forChart=(i:typeof instrument|Record<string,unknown>,fresh=true)=>resolveRelated([rev],{instrument:i as typeof instrument,fresh},open);
 const option={...instrument,exchange_segment:'NSE_FNO',security_id:'124',strike:1000,expiry:day,side:'CALL',lot_size:25};
 for(const i of [instrument,option,{...option,side:'PE',security_id:'125'},
     {...instrument,exchange_segment:'NSE_FNO',security_id:'999',tick_size:fut.tick,expiry:dates[1],lot_size:50}]){
   assert.equal(forChart(i).current,cash);
 }
 for(const i of [{...instrument,exchange_segment:'BSE_EQ'},{...instrument,security_id:'8'},{...instrument,tick_size:1},
     {...option,symbol:'OTHER'},{...option,lot_size:1},{...option,side:'sell'}])assert.throws(()=>forChart(i));
 assert.throws(()=>forChart(instrument,false));
 cash.spotKey='IDX_I:7';
 assert.equal(forChart({...instrument,exchange_segment:'IDX_I'}).current,cash);
});
import {resolveRelated,selectMaster,verifiedCopy,mcxSnapshot} from '../backend/gex-dhan.ts';
import {createHash} from 'node:crypto';
test('dated rotation respects availability, rollover and renewal, never reverts to expired revision',()=>{
 const {u}=fixture(),next={...u,futureKey:'NSE_FNO:1000',futureEnd:u.settlement[dates[2]]};
 const rev={available:open,validFrom:open,validUntil:BigInt(u.close),series:[{...u,futureEnd:String(open+4n)},next]};
 const replacement={...rev,available:open+6n,validFrom:open+5n,validUntil:open+8n,series:[next]};
 const pick=(t:bigint)=>selectMaster([rev,replacement],u,open+t);
 assert.equal(pick(1n).current.futureKey,u.futureKey);
 assert.equal(pick(4n).current.futureKey,next.futureKey);
 assert.equal(pick(5n).revision,rev);
 assert.equal(pick(6n).revision,replacement);
 assert.throws(()=>pick(8n));
 assert.throws(()=>selectMaster([rev,rev],u,open));
 assert.throws(()=>selectMaster([rev],{...u,underlying:'wrong'},open));
});
test('source digest comes from independent host pin, including charges and quantity',async()=>{
 const raw='{"qty":1,"fee":12}',pin=createHash('sha256').update(raw).digest('hex');
 assert.equal((await verifiedCopy(raw,pin)).fee,12);
 await assert.rejects(verifiedCopy(raw+' ',pin));
 await assert.rejects(verifiedCopy(raw,''));
});
test('MCX future chain requires declared future, unit, quote and calendar',async()=>{
 const {u,replies}=fixture();u.segment='MCX_COMM';u.futureKey='MCX_COMM:999';
 u.contracts=u.contracts.filter(c=>c.extension.expiry===day);
 for(const {instrument:i,extension:e} of u.contracts){i.segment=u.segment;i.key=e.key=u.segment+':'+i.native_id;}
 const data={u,expiry:day,future:{key:u.futureKey,price:1000,observed:String(open),available:String(open)},at:open,
   reply:replies.get(day),stamp,ivUnit:'percent' as const,rate:.05,unit:'grams',contractSize:1000,quotationSize:10};
 const a=mcxSnapshot(data);
 assert.equal(a.series[0].audit[0].last,'Unknown','a chain timestamp is not an individual trade');
 const q=Buffer.alloc(162);q[0]=8;q.writeUInt16LE(162,1);q[3]=5;q.writeUInt32LE(100,4);
 q.writeFloatLE(2,8);q.writeUInt32LE(Number(open/1000000000n),14);
 q.writeUInt32LE(3,62);q.writeUInt32LE(2,66);q.writeFloatLE(2,74);q.writeFloatLE(2.05,78);
 const feed={segment:5,name:'MCX_COMM',id:100,key:'MCX_COMM:100',tick:.05,depth:5 as const};
 const packet=new RelayBooks([feed],1n,'unknown').push(q,open)[0];
 const linked=mcxSnapshot({...data,books:[packet]}).series[0].audit;
 assert.equal(linked[0].last,'09:15:00.000');
 assert.equal(linked[0].book?.bids[0][1],3);
 const priorDay={...packet,lastTradeSeconds:packet.lastTradeSeconds!-86400};
 assert.match(mcxSnapshot({...data,books:[priorDay]}).series[0].audit[0].last,/^2025-12-29 /);
 const revised=mcxSnapshot({...data,contractSize:100});
 assert.equal(revised.factor,10);
 assert.ok(Math.abs(revised.series[0].audit[0].gex!*10-a.series[0].audit[0].gex!)<1e-6);
 assert.throws(()=>mcxSnapshot({...data,u:{...u,oiUnit:'units' as const}}));
 assert.equal(linked[1].last,'Unknown');
 const future={...feed,depth:0 as const,key:u.futureKey,id:999};
 const put={...feed,key:'MCX_COMM:101',id:101};
 const pe=Buffer.from(q);pe.writeUInt32LE(101,4);pe.writeUInt32LE(Number(open/1000000000n)-1,14);
 const socket:any={send(){},close(){}};
 const port={authorize:()=>true,now:()=>10,receipt:()=>open,connect:()=>socket,
   post:async()=>({status:200,body:data.reply,clock:stamp})};
 const policy={depths:[0,5],batch:2,total:3,scope:'unknown' as const,skewNs:100n,staleMs:100,retryMs:5,capMs:20,chainIntervalMs:3};
 const market={...u,settlement:{[day]:u.settlement[day]}};
 const relay=new DatedRelay({market,port,policy,catalog:()=>[{available:open,validFrom:open,validUntil:BigInt(u.close),series:[market]}],
   bind:()=>({feeds:[future,feed,put],underlying:future,ivUnit:'percent',commodity:{unit:'grams',rate:.05,contractSize:1000,quotationSize:10}})},true);
 await relay.poll(open);socket.onopen();
 socket.onmessage({data:Buffer.concat([ticker(future,1000),q,pe])});
 await relay.poll(open);
 const copy=JSON.parse(await relay.publish({id:'mcx',asOf:String(open),bars:[]}));
 const legs=mcxSnapshot({...data,books:copy.data[0].books}).series[0].audit;
 assert.deepEqual(legs.slice(0,3).map(x=>x.last),['09:15:00.000','09:14:59.000','Unknown']);
 assert.equal(legs[1].book?.asks[0][1],2);
 relay.stop();await assert.rejects(relay.publish({id:'stopped',asOf:String(open),bars:[]}));
 for(const bad of [{received:open+1n},{key:'MCX_COMM:7777'},{lastTradeSeconds:packet.lastTradeSeconds!+1},
    {tick:.1},{bids:[[39,3,0] as [number,number,number]]}])
   assert.throws(()=>mcxSnapshot({...data,books:[{...packet,...bad}]}));
 assert.throws(()=>mcxSnapshot({...data,books:[packet,packet]}));
 assert.throws(()=>mcxSnapshot({...data,quotationSize:3}));
 assert.throws(()=>mcxSnapshot({...data,u:{...u,unitSource:' '}}));
 assert.equal(a.factor,100);assert.equal(a.series[0].audit.length,50);
 assert.ok(a.series[0].levels);assert.equal(a.series[0].audit[0].iv,.16);
 assert.throws(()=>mcxSnapshot({...data,future:{...data.future,key:'MCX_COMM:998'}}));
 assert.throws(()=>mcxSnapshot({...data,at:open+2000000000n}));
 assert.throws(()=>mcxSnapshot({...data,quotationSize:0}));
 assert.throws(()=>mcxSnapshot({...data,u:{...u,futureEnd:String(open+1n)}}));
});

import {DatedRelay} from '../backend/gex-dhan.ts';
test('passive identity drives the existing relay, drops late frames, resumes publication on return',async()=>{
 const {u,replies}=fixture(),sockets:any[]=[];
 u.spotKey=spot.key;u.spotTick=spot.tick;
 let now=0,at=open;
 const i={symbol:u.underlying,exchange_segment:'IDX_I',security_id:'1',tick_size:spot.tick};
 const option={...i,exchange_segment:'NSE_FNO',security_id:'125',tick_size:.05,side:'PE',strike:1000,expiry:day,lot_size:25};
 const state={fresh:true,epoch:1,instrument:i};
 const port={authorize:()=>true,now:()=>now,receipt:()=>at,connect:()=>{
   const s:any={send:()=>{},close:()=>{s.closed=true}};sockets.push(s);return s;
 },post:async({Expiry}:any)=>({status:200,body:replies.get(Expiry),clock:stamp})};
 const policy={depths:[0],batch:2,total:2,scope:'unknown' as const,skewNs:100n,staleMs:100,retryMs:5,capMs:20,chainIntervalMs:3};
 const rev={available:open,validFrom:open,validUntil:BigInt(u.close),series:[u]};
 const live=new DatedRelay({port,policy,follow:()=>state,catalog:()=>[rev],
    bind:()=>({feeds:[spot,fut],underlying:spot,ivUnit:'percent'})},true);
 const frame=()=>({id:'follow-'+state.epoch,asOf:String(at),bars:[]});
 for(const [n,pick] of [i,option,i].entries()){
   at=open+BigInt(n);state.instrument=pick;state.epoch++;
   await live.poll(at);
   assert.equal(sockets.length,n+1);
   if(n)assert.ok(sockets[n-1].closed);
   const s=sockets[n];s.onopen();
   await assert.rejects(live.publish(frame()));
   s.onmessage({data:Buffer.concat([ticker(spot,1000),ticker(fut,1002)])});
   for(const _ of dates){await live.poll(at);now+=4;}
   const line=JSON.parse(await live.publish(frame()));
   assert.equal(line.ordinal,n+1);assert.equal(line.metrics.options.length,150);
   state.epoch++;await assert.rejects(live.publish(frame()),/closed relay/);
 }
 state.fresh=false;await assert.rejects(live.poll(at));assert.ok(sockets.at(-1).closed);
});
test('host renewal revokes stale socket, rebinds future and publishes canonical report',async()=>{
 const {u,replies}=fixture(),sockets:any[]=[];
 let now=0,allow=true,at=open;
 const port={authorize:()=>allow,now:()=>now,receipt:()=>at,connect:()=>{
   const s:any={send:()=>{},close:()=>{s.closed=true}};sockets.push(s);return s;
 },post:async({Expiry}:any)=>({status:200,body:replies.get(Expiry),clock:stamp})};
 const policy={depths:[0],batch:2,total:2,scope:'unknown' as const,skewNs:100n,staleMs:100,retryMs:5,capMs:20,chainIntervalMs:3};
 const rev={available:open,validFrom:open,validUntil:BigInt(u.close),series:[u]};
 const next={...rev,available:open+1n,series:[{...u,futureKey:'NSE_FNO:1000'}]};
 const host={port,policy,market:u,catalog:()=>[rev,next],bind:(v:Universe)=>({feeds:[spot,{...fut,key:v.futureKey,id:Number(v.futureKey.split(':')[1])}],underlying:spot,ivUnit:'percent' as const})};
 await new DatedRelay(host).poll(at);assert.equal(sockets.length,0);
 const live=new DatedRelay(host,true);
 await live.poll(at);const s=sockets[0];s.onopen();
 s.onmessage({data:Buffer.concat([ticker(spot,1000),ticker(fut,1002)])});
 for(const _ of dates){await live.poll(at);now+=4;}
 const frame={id:'test',asOf:String(at),bars:[]};
 const row=JSON.parse(await live.publish(frame));
 assert.equal(row.metrics.futureKey,fut.key);assert.equal(row.metrics.options.length,150);
 assert.equal(row.ordinal,1);assert.match(row.inputHash,/^[a-f0-9]{64}$/);
 at++;await live.poll(at);assert.ok(s.closed);assert.equal(sockets.length,2);
 s.onmessage({data:ticker(fut,999)});sockets[1].onopen();
 await assert.rejects(live.publish({...frame,asOf:String(at)}));
 allow=false;await live.poll(at);allow=true;await live.poll(at);
 assert.equal(live.state,'locked');assert.equal(sockets.length,2);assert.ok(sockets[1].closed);
});

import {publicationCopy} from '../backend/gex-dhan.ts';
test('publication requires independent evidence pin and exact broker unit, fees and tape coverage',async()=>{
 const t=String(open),c='b'.repeat(64),id='a'.repeat(64);
 const report=JSON.stringify({schema:'india-session-v1',status:'RESEARCH',inputHash:id,asOf:t,metrics:{capture:c,futureKey:fut.key,sessionOpen:String(open-20n),options:[{key:a.key,lot:50}]}});
 const record={inputHash:id,capture:c,dataset:c,asOf:t,epoch:'1',futureKey:fut.key,
   tape:{source:'synthetic',start:String(open-9n),through:t,trades:[{sequence:'1',key:fut.key,id:'T',price:100,qty:1,side:'buy',source:'classified',received:t,exchange:t}]},
   execution:{source:'synthetic',unit:'units',lots:1,validFrom:String(open-9n),validUntil:String(open+20n),costs:{entryFixed:2,exitFixed:3,perUnitSlippage:.05}}};
 const receipt={key:a.key,quantity:50,unit:'units',entryPaise:200,exitPaise:300,available:t};
 const audit={kind:'synthetic',classifier:'Fixture trade generator',broker:'Fixture broker',reference:'DEMO-01',currency:'INR',
    lines:[{name:'Brokerage',entry:150,exit:150},{name:'Taxes',entry:50,exit:150}]};
 const proof={record,receipt,audit,first:'1',last:'1',classification:'venue-side',available:t};
 const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
 const send=(data:any)=>publicationCopy(report,{raw:JSON.stringify(data),pin:hash(JSON.stringify(data))},.05);
 const copy=await send(proof);
 assert.equal(hash(copy.body),copy.pin);assert.equal(JSON.parse(copy.body).evidence.execution.key,a.key);
 assert.equal(JSON.parse(copy.body).evidence.audit.classifier,audit.classifier);
 for(const patch of [{broker:''},{classifier:''},{currency:'USD'},{lines:[]},{lines:[...audit.lines,audit.lines[0]]}])
   await assert.rejects(send({...proof,audit:{...audit,...patch}}));
 await assert.rejects(send({...proof,classification:'ltq'}));
 await assert.rejects(send({...proof,last:'2'}));
 for(const patch of [{entryPaise:201},{unit:'lots'},{quantity:49},{available:String(open+1n)}])
   await assert.rejects(send({...proof,receipt:{...receipt,...patch}}));
 await assert.rejects(publicationCopy(report,{raw:JSON.stringify(proof),pin:c},.05));
});

test('late heartbeat, delayed open and revoked subscription cannot revive a silent relay',()=>{
 for(const mode of ['heartbeat','tick','delayed open','revoked']){
   let now=0,allowed=true,sent=0,updates=0;
   const socket:any={close:()=>{},send:()=>sent++};
   const port={authorize:()=>allowed,now:()=>now,receipt:()=>open,connect:()=>socket,post:async()=>{throw Error('unexpected')}};
   const c=new RelayClient(port,[spot],{depths:[0],batch:1,total:1,scope:'unknown',skewNs:1n,staleMs:100,retryMs:5,capMs:20,chainIntervalMs:3},()=>updates++,()=>{},true);
   c.poll();
   if(mode==='heartbeat'||mode==='tick'){
     socket.onopen();now=100;socket.onmessage({data:mode==='tick'?ticker(spot,1000):'heartbeat'});
   }else{
     if(mode==='revoked')allowed=false;else now=101;
     socket.onopen();assert.equal(sent,0);
   }
   assert.equal(updates,0);assert.equal(c.health.state,mode==='revoked'?'locked':'backoff');
 }
});

import {analytics} from '../src/app/dhan-analytics.ts';
test('inferred prints and candles never span epoch changes, reversed trade clocks or future timestamps',()=>{
 const row=(timestamp:number,volume:number,epoch:number,trade=timestamp)=>({timestamp,volume,epoch,ltp:100,
   depth:{buy:[{price:99}],sell:[{price:100}]},last_trade_ms:trade});
 for(const rows of [[row(1000,10,1),row(2000,20,2)],[row(1000,10,1),row(2000,2,2)],
   [row(1000,10,1),row(2000,11,1,999)],[row(1000,10,1),row(2000,11,1,2001)]]){
   const result=analytics(rows,'test',1);
   assert.equal(result.summary.volume,0);
   assert.equal(result.prints.length,0);
   assert.equal(result.candles('1m',0,Infinity)[0][5],0);
 }
 const r=analytics([row(1000,10,1),row(2000,11,1)],'test',1);
 assert.equal(r.trades[0].is_estimated,true);
 assert.equal(r.summary.volume,1);
});

test('book-only rows never generate tape, flow, or candles, and recovery rebases volume',()=>{
 const row=(timestamp:number,volume:number,book_only=false)=>({timestamp,volume,book_only,ltp:100,
   depth:{buy:[{price:99}],sell:[{price:100}]},last_trade_ms:book_only?1000:timestamp});
 const rows=[row(1000,10),row(61000,20,true),row(121000,30),row(122000,32)];
 const stats=analytics(rows,'test',1);
 assert.deepEqual(stats.printRows,[3]);
 assert.equal(stats.summary.volume,2);
 assert.deepEqual(stats.candles('1m',0,Infinity).map(c=>c[5]),[0,2]);
 assert.deepEqual(analytics([rows[1]!],'test',1).candles('1m',0,Infinity),[]);
});

import {oiStress} from '../src/app/liquidity-signals.ts';
import {recoverBooks} from '../src/app/dhan-history.ts';
test('ORB recovery keeps a bounded contiguous suffix beyond 300',()=>{
 const all=Array.from({length:1200},(_,i)=>({seq:i+1,frame:i+1}));
 const valid=(x:unknown):x is number=>Number.isSafeInteger(x);
 assert.equal(recoverBooks(all.slice(0,-1),0,1200,valid).length,1199);
 assert.throws(()=>recoverBooks(all,0,1201,valid));
});

test('OI contraction uses observed intervals only and never crosses a reset, stale trade or replay clock',()=>{
 const rows=[100,101,99,97,103].map((ltp,i)=>({ltp,oi:100-i*5,volume:10*i,timestamp:1000+i*1000,last_trade_ms:1000+i*1000,epoch:1}));
 const fresh=oiStress(rows,3000);
 assert.deepEqual(fresh.cells.map(x=>[x.time,x.price,x.drop,x.move]),[[2000,101,5,1],[3000,99,5,-1]]);
 assert.equal(fresh.peak,5);
 for(const patch of [{gapBefore:true},{book_only:true},{oi:undefined},{oi:0},{oi:NaN},{oi:105},{volume:0},{epoch:2},{last_trade_ms:0},{timestamp:1000},{ltp:100}]){
  assert.equal(oiStress([rows[0]!,{...rows[1]!,...patch}],5000).cells.length,0,JSON.stringify(patch));
 }
 assert.equal(oiStress([{...rows[0]!,book_only:true},rows[1]!],5000).cells.length,0);
});

test('recovered depth is a contiguous suffix, never a fabricated bridge',()=>{
 const books=[3,4,5].map(seq=>({seq,frame:{n:seq}}));
 const pick=(n:number)=>recoverBooks(books,n,6,(x):x is {n:number}=>!!x&&typeof x==='object'&&'n' in x);
 assert.deepEqual(pick(3),[{n:4},{n:5}]);
 assert.deepEqual(pick(0),books.map(x=>x.frame));
 for(const rows of [[books[0],books[2]],[books[2],books[1]],[books[0],books[0]],[books[1]],Array(301).fill(books[0]),[{seq:5,frame:null}]]){
  assert.throws(()=>recoverBooks(rows,1,6,(x):x is object=>!!x));
 }
});

import {nativeProfile} from '../src/app/dhan-analytics.ts';
import {tradedRows} from '../src/app/traded.ts';

test('native profile preserves integer GOLD units across a shared display row',()=>{
 const depth={buy:[{price:124831}],sell:[{price:124833}]};
 const a=analytics([124832,124833,124831].map((ltp,i)=>({ltp,depth,timestamp:60000+i*1000,volume:i*6})),'dhan:x',1);
 const profile=nativeProfile(a.fp.profile(['dhan:x'],0,120000,10),a.trades);
 const rows=tradedRows(profile,10,124820,124850,true);
 assert.equal(rows.coins!.buy[1],6);
 assert.equal(rows.coins!.sell[1],6);
});
test('absorption proxy needs three consecutive held touches and excludes gaps, stale and missing sizes',()=>{
 const depth={buy:[{price:99,quantity:6}],sell:[{price:100,quantity:8}]};
 const rows=[0,1,2,3].map(i=>({timestamp:60000+i*1000,last_trade_ms:60000+i*1000,ltp:100,volume:50+i*3,depth}));
 const signal=analytics(rows,'dhan:x',1).absorption;
 assert.equal(signal.groups.length,1);
 assert.equal(signal.groups[0]!.t0,63000);
 assert.equal(signal.groups[0]!.side,'buy');
 assert.equal(signal.ask(['dhan:x'],[0],0,63000,100).groups.length,0);
 assert.equal(signal.ask(['dhan:x'],[301],0,65000,100).groups.length,0);
 assert.deepEqual(signal.profile(['dhan:x'],[0],0,65000,1).instruments[0]!.rows,[[100,0,300]]);
 for(const patch of [{book_only:true},{gapBefore:true},{last_trade_ms:1000},{ltp:99},{depth:{buy:[{price:99}],sell:[{price:100}]}},{volume:50}]){
   assert.equal(analytics(rows.map((r,i)=>i===1?{...r,...patch}:r),'dhan:x',1).absorption.groups.length,0);
 }
});

import {LastTradeWindow} from '../backend/gex-dhan.ts';
import {observedTrades} from '../backend/gex-mcx.ts';
test('independent Full packets preserve LTQ and volume, deduplicate, rebase and never assign execution IDs',()=>{
 const packet=Buffer.alloc(162);packet[0]=8;packet.writeUInt16LE(162,1);packet[3]=a.segment;packet.writeUInt32LE(a.id,4);
 packet.writeFloatLE(100.05,8);packet.writeUInt16LE(7,12);packet.writeUInt32LE(Number(open/1000000000n),14);
 packet.writeUInt32LE(900,22);packet.writeUInt32LE(5,62);packet.writeUInt32LE(3,66);packet.writeFloatLE(100,74);packet.writeFloatLE(100.05,78);
 const event={...decodeMarket(packet,{...a,depth:5}),received:open,firstReceipt:open};
 assert.equal(event.lastQuantity,7);assert.equal(event.volume,900);
 const tape=new LastTradeWindow();
 tape.push(event);tape.push(event);
 const time=Number(open/1000000n);
 const first=observedTrades(tape.snapshot(open)[a.key],a.tick,time);
 assert.equal(first.length,1);assert.equal(first[0].quantity,7);assert.equal('id' in first[0],false);
 tape.push({...event,volume:950}); // missed updates only supply the latest size
 assert.deepEqual(tape.snapshot(open)[a.key].map(x=>x.quantity),[7,7]);
 assert.throws(()=>observedTrades([...first,...first],a.tick,time));
 assert.throws(()=>observedTrades(first,a.tick,time-1));
 tape.push({...event,volume:0});assert.deepEqual(tape.snapshot(open),{});
 tape.push(event);assert.deepEqual(tape.snapshot(open+16000000000n),{});
});

test('an unavailable side revokes the prior Full book without reconnecting other contracts',()=>{
 const {u}=fixture(),x=Buffer.alloc(162);x[0]=8;x.writeUInt16LE(162,1);x[3]=fut.segment;x.writeUInt32LE(fut.id,4);
 x.writeUInt32LE(5,62);x.writeUInt32LE(6,66);x.writeFloatLE(100,74);x.writeFloatLE(100.05,78);
 const f={...fut,depth:5 as const},books=new RelayBooks([f],100n,'unknown',true);
 const feed=new RelaySession(u,spot);
 const first=books.push(x,open)[0];feed.update(first);assert.equal(first.bids.length,1);
 x.writeUInt32LE(0,62);x.writeFloatLE(0,74);
 assert.throws(()=>decodeMarket(x,f));
 const next=books.push(x,open+1n)[0];feed.update(next);assert.equal(next.bids.length,0);
 x.writeUInt32LE(3,62);x.writeFloatLE(100,74);assert.equal(books.push(x,open+2n)[0].bids[0][1],3);
});
