import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mcxArchive} from '../backend/gex-mcx.ts';
import {black76} from '../backend/gex.ts';

function sample(){
 const policy={schema:'mcx-watch-v1',symbol:'TEST',unit:'5 GRMS',asOf:'/Date(1784024878000)/',
   sourceSha256:'b'.repeat(64),contractSize:50,quotationSize:5,rate:.05,maxAgeSeconds:900,
   count:3,oiUnit:'contracts',expiryTimes:{'29JUL2026':'23:30'}};
 const future={Symbol:'TEST',Unit:policy.unit,InstrumentName:'FUTCOM',ExpiryDate:'05AUG2026',LTP:1000,
   LTTValue:'2026-07-14 15:57:45',Volume:100,OpenInterest:100,OptionType:'-',StrikePrice:0,UnderlineContract:'-',UnderlineValue:0};
 const time=(Date.parse('2026-07-29T23:30:00+05:30')-1784024878000)/31536000000;
 const rows=[future,...(['CE','PE'] as const).map((side,i)=>{
   const k=980+40*i;
   return {...future,InstrumentName:'OPTFUT',ExpiryDate:'29JUL2026',OptionType:side,StrikePrice:k,
     UnderlineContract:future.ExpiryDate,UnderlineValue:1000,LTP:black76(1000,k,.25,time,side,.05).price};
 })];
 return {rows,policy};
}
test('futures archive uses dated option clocks and quote multiplier once',()=>{
 const a=sample(),r=mcxArchive(JSON.stringify(a)).series[0];
 assert.equal(r.future,'2026-08-05');assert.equal(r.coverage,1);assert.ok(r.levels);
 assert.equal(r.audit[0].units,1000);assert.ok(Math.abs(r.audit[0].iv!-.25)<1e-8);
 assert.ok(Math.abs(r.audit[0].gex!+r.audit[1].gex!-r.levels.net)<1e-7);
 assert.equal(r.levels.curve[100].net_gex,r.levels.net);
 a.policy.contractSize*=2;
 assert.equal(mcxArchive(JSON.stringify(a)).series[0].levels!.gross,2*r.levels.gross);
});
test('reject foreign futures, mixed units, corrupt clock, duplicates and unknown OI semantics',()=>{
 for(const patch of [{UnderlineContract:'06AUG2026'},{UnderlineValue:910},{Unit:'1 KG'},{Symbol:'OTHER'},
   {OpenInterest:-1},{LTTValue:'2026-07-14 15:59:00'},{ExpiryDate:'31JUN2026'}]){
   const a=sample();Object.assign(a.rows[1],patch);assert.throws(()=>mcxArchive(JSON.stringify(a)));
 }
 const a=sample();a.rows[2]=a.rows[1];assert.throws(()=>mcxArchive(JSON.stringify(a)));
 const b=sample();b.policy.oiUnit='unknown';assert.throws(()=>mcxArchive(JSON.stringify(b)));
});
test('withhold levels on stale or impossible options even when another side is usable',()=>{
 for(const change of [{LTTValue:'2026-07-14 14:00:00'},{Volume:0},{LTP:1200}]){
   const a=sample();Object.assign(a.rows[1],change);
   const m=mcxArchive(JSON.stringify(a)).series[0];assert.equal(m.coverage,.5);assert.equal(m.levels,null);
 }
});

import {mcxTopOfBook} from '../backend/gex-mcx.ts';
import {createHash} from 'node:crypto';

test('MCX L1 preserves empty sides, rejects invalid provenance, timestamps and repeated strikes',async()=>{
 const t=1784024699000;
 const row:Record<string,unknown>={CE_StrikePrice:100,UnderlyingValue:99};
 for(const side of ['CE','PE']){
   for(const [key,n] of Object.entries({BidQty:30,AskQty:10,BidPrice:2,AskPrice:3,LTP:2,Volume:4,OpenInterest:7,LTT:'/Date('+t+')/'}))
     row[side+'_'+key]=n;
 }
 row.PE_BidQty=0;row.PE_Volume=0;
 const url='https://www.mcxindia.com/GetOptionChain?InstrumentType=optfut&Symbol=TEST&Expiry=29JUL2026';
 function envelope(rows=[row],changes={}){
   const raw=JSON.stringify({Summary:{Count:rows.length,AsOn:'/Date('+t+')/'},Data:rows});
   return JSON.stringify({schema:'mcx-chain-l1-v1',url,raw,fetchedAt:new Date(t).toISOString(),sourceSha256:createHash('sha256').update(raw).digest('hex'),...changes});
 }
 const [ce,pe]=(await mcxTopOfBook(envelope())).legs;
 assert.deepEqual([ce.spread,ce.imbalance,ce.last,pe.spread,pe.imbalance,pe.last],[1,50,t,null,null,null]);
 await assert.rejects(mcxTopOfBook(envelope([row,row])),/identity/);
 await assert.rejects(mcxTopOfBook(envelope([row],{url:url+'&Symbol=OTHER'})),/request/);
 await assert.rejects(mcxTopOfBook(envelope([row],{raw:'{}'})),/hash/);
 await assert.rejects(mcxTopOfBook(envelope([row],{fetchedAt:new Date(t-1).toISOString()})),/clock/);
 await assert.rejects(mcxTopOfBook(envelope([{...row,CE_LTT:'/Date('+(t+1)+')/'}])),/future/);
 await assert.rejects(mcxTopOfBook(envelope([{...row,PE_StrikePrice:105}])),/identity/);
});

import {contractDirectory} from '../backend/gex-mcx.ts';
test('dated directory keeps incomplete pairs visible and refuses stale, mixed or ambiguous identities',async()=>{
 const ce=['12','OPTFUT','2026-07-29','CE','123.50','10','5','114'];
 const pe=['13','OPTFUT','2026-07-29','PE','123.50','10','5','114'];
 const payload=(rows:string[][])=>{
   const raw=JSON.stringify({day:'2026-07-14',symbol:'TEST',segment:'MCX_COMM',source:'a'.repeat(64),revision:'f'.repeat(64),rows});
   return JSON.stringify({schema:'dhan-contracts-v1',raw,sha256:createHash('sha256').update(raw).digest('hex')});
 };
 assert.equal((await contractDirectory(payload([ce]))).rows.length,1);
 const future=['14','FUTIDX','2026-07-29','XX','-0.01000','65','10','114'];
 assert.equal((await contractDirectory(payload([ce,future]))).rows[1].option,false);
 await assert.rejects(contractDirectory(payload([ce,future.map((v,i)=>i===4?'123':v)])));
 await assert.rejects(contractDirectory(payload([ce.map((v,i)=>i===4?'-0.01000':v)])));
 assert.equal((await contractDirectory(payload([ce,pe]))).months.length,1);
 for(const [i,v] of [[0,'12'],[2,'2026-07-13'],[2,'2026-02-31'],[3,'CE'],[4,'0'],[5,'0.5'],[6,'0'],[7,'115']] as const){
   const other=pe.slice();other[i]=v;
   await assert.rejects(contractDirectory(payload([ce,other])));
 }
 await assert.rejects(contractDirectory(payload([ce]).replace('TEST','TAMPER')),/hash/);
});

import {chartSample,chartBuckets,exposureWidth, liquidityOpacity, nativeSnapshot, strikeValues, stageExposure} from '../src/app/gex-native.ts';
import {orbCommodity,mcxInterval} from '../backend/gex-mcx.ts';
test('verified MCX link, paired identity, quote time and normalized gamma fail closed',()=>{
 const at=Date.parse('2026-12-29T12:00:00+05:30'),expiry='2026-12-31',future='2027-02-05';
 const legs=['CALL','PUT'].map((side,i)=>({side,expiry,strike:100,security_id:String(i+1),tick_size:.05,lot_size:1}));
 const contracts=legs.map(x=>({...x,open_interest:x.side==='CALL'?20:10,volume:8,implied_volatility:20,
   contract_verified:true,top_bid_price:1,top_ask_price:1.1}));
 const d={schema:'orb-mcx-v1',symbol:'TEST',id:'3',future,closeMinute:1435,at,matched:[expiry],series:[{at,received_at:at/1000,contracts:legs,
   options:{symbol:'TEST',expiry,basis:'MCX_FUTURE',reference_id:'3',future_expiry:future,spot:100,contracts}}]};
 const parse=()=>orbCommodity(JSON.stringify(d));
 const row=parse().series[0];assert.equal(row.levels?.callWall,100);assert.equal(row.levels?.putWall,100);
 assert.equal(row.levels?.flips.length,0);assert.equal(row.audit[0].iv,.2);assert.equal(row.audit[0].consistent,false);
 assert.ok(Math.abs(row.levels!.net-black76(100,100,.2,(Date.parse(expiry+'T23:55:00+05:30')-at)/31536000000,'CE',0).gamma*100*100*.01*10)<1e-10);
 for(const bad of [{reference_id:'4'},{future_expiry:expiry},{basis:'MCX_ROOT'},{contracts:contracts.slice(1)},{contracts:[contracts[0],contracts[0]]}]){
   const x=structuredClone(d);Object.assign(x.series[0].options,bad);assert.throws(()=>orbCommodity(JSON.stringify(x)));
 }
 d.series[0].received_at+=2;assert.throws(parse);d.series[0].received_at-=2;
 d.series[0].options.contracts[0].implied_volatility=0;assert.equal(parse().series[0].levels,null);
 d.matched=[];assert.throws(parse);
});

test('decimal MCX spreads touching at one parity price fit both legs, a tick outside does not',()=>{
 const at=Date.parse('2026-12-30T10:00:00+05:30'),expiry='2027-01-15',future='2027-01-19';
 const rows=[[7300,262.3,262.5,224.4,224.6],[7350,238,238.2,250.1,250.3],
   [7400,213.8,214.2,276.3,276.5],[7450,193,193.6,304.2,305.1]];
 const quotes=rows.flatMap((r,i)=>['CALL','PUT'].map((side,j)=>({
   strike:r[0]!,side,expiry,security_id:String(10+i*2+j),tick_size:.1,lot_size:1,
   top_bid_price:r[1+j*2]!,top_ask_price:r[2+j*2]!,contract_verified:true,volume:1,open_interest:100})));
 const data={schema:'orb-mcx-v1',symbol:'TEST',id:'3',future,closeMinute:1435,at,matched:[expiry],series:[{at,received_at:at/1000,contracts:quotes,
   options:{symbol:'TEST',expiry,basis:'MCX_FUTURE',reference_id:'3',future_expiry:future,spot:7391,contracts:quotes}}]};
 const parse=()=>orbCommodity(JSON.stringify(data),'paired').series[0]!;
 const s=parse();
 assert.equal(s.price,7337.9);
 assert.equal(s.fitPairs,4);
 assert.ok(s.levels&&s.coverage===1&&s.audit.every(x=>x.consistent));
 quotes[6]!.top_bid_price=193.1;
 const broken=parse();
 assert.ok(!broken.levels&&broken.coverage<.8);
});

test('paired forward and IV isolate a stale header, inconsistent IV, broken pairs and locked quotes',()=>{
 const at=Date.parse('2026-12-29T10:00:00+05:30'),expiry='2026-12-31',future='2027-02-05';
 const legs=[98,100,102,104].flatMap((strike,i)=>['CALL','PUT'].map((side,j)=>({
   strike,side,expiry,security_id:String(10+i*2+j),tick_size:.05,lot_size:1})));
 const quotes=legs.map(x=>{
   const mid=3+Math.max(0,(100-x.strike)*(x.side==='CALL'?1:-1));
   return {...x,top_bid_price:mid-.05,top_ask_price:mid+.05,implied_volatility:180,contract_verified:true,volume:1,open_interest:x.strike===104?1:100};
 });
 const data={schema:'orb-mcx-v1',symbol:'TEST',id:'3',future,closeMinute:1435,at,matched:[expiry],series:[{at,received_at:at/1000,contracts:legs,
   options:{symbol:'TEST',expiry,basis:'MCX_FUTURE',reference_id:'3',future_expiry:future,spot:97,contracts:quotes}}]};
 const parse=()=>orbCommodity(JSON.stringify(data),'paired').series[0];
 const s=parse();assert.equal(s.price,100);assert.equal(s.header,97);assert.ok(s.levels);
 assert.ok(s.audit.every(x=>x.consistent&&x.reportedIV===1.8&&x.iv!==1.8));
 assert.equal(s.audit[0].iv,s.audit[1].iv);
 const book={symbol:'TEST',exchange_segment:'MCX_COMM',security_id:'3',expiry:future,at};
 const snapshot=orbCommodity(JSON.stringify(data),'paired');
 const laterChain={...s,at:s.at+30000,received:s.received+30000,audit:s.audit.map((leg,i)=>({...leg,volume:leg.volume+(i===0?4:i===1?2:0)}))};
 const interval=mcxInterval(laterChain,s);
 assert.equal(interval.calls,4);assert.equal(interval.puts,2);
 assert.equal(interval.seconds,30);assert.ok(interval.score);
 assert.equal(mcxInterval(laterChain,laterChain).score,null);
 assert.equal(mcxInterval(laterChain).score,null);
 assert.equal(mcxInterval({...laterChain,received:s.received},s).score,null);
 assert.equal(mcxInterval({...laterChain,expiry:'2027-01-28'},s).score,null);
 const revise=(changes:Partial<typeof laterChain.audit[number]>)=>({...laterChain,audit:laterChain.audit.map((x,i)=>i===0?{...x,...changes}:x)});
 for(const invalid of [revise({volume:0}),revise({lot:2}),revise({key:'777'}),revise({greeks:null}),revise({tick:.1})])
   assert.equal(mcxInterval(invalid,s).score,null);
 const scaled={...s,audit:s.audit.map(x=>({...x,lot:5}))};
 assert.equal(mcxInterval({...laterChain,audit:laterChain.audit.map(x=>({...x,lot:5}))},scaled).score,null);
 assert.equal(mcxInterval({...laterChain,audit:[...laterChain.audit].reverse()},s).score?.total,interval.score?.total);
 assert.equal(mcxInterval({...laterChain,at:s.at+61000,received:s.received+61000},s).score,null);
 assert.equal(mcxInterval({...laterChain,levels:null},s).score,null);

 const first=chartSample(s);
 assert.equal(first.iv,s.audit[2].iv);
 assert.equal(first.net,s.levels.net);
 assert.equal(first.flow,null);
 const changed={...s,at:at+30000,audit:s.audit.map((x,i)=>i?x:{...x,contracts:x.contracts+12,volume:x.volume+4})};
 const second=chartSample(changed,s);
 assert.equal(second.oi,12);
 assert.ok(Math.abs(second.flow!-4*s.audit[0].greeks!.delta)<1e-9);
 assert.equal(chartSample({...changed,at:at+90000},s).flow,null);
 assert.equal(chartSample({...changed,expiry:'2027-01-28'},s).oi,null);
 assert.equal(chartSample({...changed,audit:changed.audit.map(x=>({...x,volume:0}))},s).flow,null);
 const third=chartSample({...changed,at:at+60000},changed);
 for(const seconds of [5,15,60,300,900,1800,3600,14400,86400]){
   const bars=chartBuckets([first,second,third],seconds*1000);
   assert.equal(bars.at(-1)?.at,third.at);
   assert.equal(bars.length,seconds<60?3:seconds===60?2:1);
   assert.equal(bars.at(-1)?.net,third.net);
 }
 assert.throws(()=>chartBuckets([first,first],60000));
 assert.throws(()=>chartBuckets([first],0));
 assert.equal(nativeSnapshot(snapshot,book,at),'');
 // The new chain arrived between two futures books. Never project it backwards.
 const next={...snapshot,at:at+500};
 assert.equal(stageExposure(snapshot,next,book,at+501),'pending');
 assert.equal(stageExposure(snapshot,next,{...book,at:at+500},at+501),'ready');
 assert.equal(stageExposure(next,snapshot,book,at+501),'regression');
 assert.equal(stageExposure(snapshot,snapshot,book,at),'regression');
 assert.equal(stageExposure(snapshot,next,{...book,security_id:'other'},at+501),'mismatch');
 assert.equal(stageExposure(snapshot,next,{...book,at:at+60001},at+60001),'stale');
 assert.equal(stageExposure(snapshot,next,book,at-3000),'clock');
 const olderReceipt={...next,series:[{...s,received:s.received-1}]};
 assert.equal(stageExposure(snapshot,olderReceipt,book,at+501),'regression');
 for(const other of [{expiry},{security_id:'4'},{symbol:'OTHER'},{exchange_segment:'NSE_FNO'},{at:at-1}]){
   assert.ok(nativeSnapshot(snapshot,{...book,...other},at));
 }
 assert.ok(nativeSnapshot(snapshot,book,at+60001));
 const profile=strikeValues(s);
 assert.equal(profile.rows.length,4);
 assert.equal(profile.move,6);
 assert.ok(Math.abs(profile.rows.reduce((sum,x)=>sum+x.Net!,0)-s.levels.net)<1e-8);
 assert.ok(Math.abs(profile.rows.reduce((sum,x)=>sum+x.Unsigned!,0)-s.levels.gross)<1e-8);
 assert.equal(orbCommodity(JSON.stringify(data)).series[0].price,97);
 // A tight low-interest outlier cannot veto three independent matching strikes.
 const thin=quotes[6];const saved={...thin};
 thin.top_bid_price=5;thin.top_ask_price=5.05;
 assert.equal(parse().price,100);
 assert.equal(parse().used,600);
 assert.equal(parse().audit[6].iv,null);
 Object.assign(thin,saved);
 // Two alternative three-way overlaps with equal widths cannot select a direction.
 const shift=(n:number,x:number)=>{quotes[n].top_bid_price+=x;quotes[n].top_ask_price+=x;};
 shift(0,-.15);shift(6,.15);
 assert.equal(parse().parity,null);
 shift(0,.15);shift(6,-.15);
 quotes[6].top_ask_price=quotes[6].top_bid_price;
 assert.equal(parse().audit[7].iv,null);assert.equal(parse().used,600);
 assert.equal(strikeValues(parse()).rows.find(x=>x.strike===104)?.Net,null);
 quotes[2].top_ask_price=0;assert.equal(parse().levels,null);
 quotes[2].top_ask_price=3.05;quotes[4].top_bid_price+=4;quotes[4].top_ask_price+=4;
 assert.equal(parse().levels,null);
});

test('no exposure or opacity when the chart has no market yet',()=>{
 const empty=Reflect.get({},'marketId');
 assert.equal(exposureWidth(1120,empty),0);
 assert.equal(liquidityOpacity(empty),'');
 assert.equal(exposureWidth(1120,'dhan:NSE_EQ:7'),0);
});
