import {test} from 'node:test';
import {clockChange,scenario,matchFlowReview} from '../src/app/gex-one.ts';
import assert from 'node:assert/strict';
import {mcxArchive} from '../backend/gex-mcx.ts';
import {black76} from '../backend/gex.ts';

import {compareFinalOi} from '../backend/gex-mcx.ts';
import {premiumOrderCharges,compareExecution,compareDisplayedDepth} from '../backend/gex-paper.ts';

test('final OI comparison requires independent sessions, both sides, exact keys and counts',()=>{
 const rows=['2026-12-28','2026-12-29'].flatMap(day=>['CE','PE'].map(right=>({
   symbol:'GOLD',expiry:'2026-12-31',strike:123000,day,right,oi:45,stage:'final',source:'fixture-'+day
 })));
 const mcx=rows.map(r=>({...r,source:'mcx-'+r.day,unit:'lots'}));
 assert.equal(compareFinalOi(rows,mcx).status,'COUNTS_MATCH');
 assert.equal(compareFinalOi(rows.slice(0,2),mcx.slice(0,2)).status,'INSUFFICIENT');
 assert.equal(compareFinalOi(rows,[...mcx.slice(1)]).status,'MISMATCH');
 for(const extra of [{oi:46},{expiry:'2027-01-29'},{strike:122500}]){
   assert.equal(compareFinalOi(rows,[{...mcx[0],...extra},...mcx.slice(1)]).status,'MISMATCH');
 }
 assert.throws(()=>compareFinalOi(rows.concat(rows),mcx));
 assert.throws(()=>compareFinalOi(rows.map(r=>({...r,stage:'intraday'})),mcx));
 assert.throws(()=>compareFinalOi(rows,mcx.map(r=>({...r,unit:'unknown'}))));
 assert.equal(compareFinalOi(rows.filter(r=>r.right==='CE'),mcx.filter(r=>r.right==='CE')).status,'INSUFFICIENT');
 assert.equal(compareFinalOi(rows.map(r=>({...r,oi:0})),mcx.map(r=>({...r,oi:0}))).status,'INSUFFICIENT');
});

test('delayed depth separates signed price movement from book impact, rejects gaps and short size',()=>{
 const first={key:'MCX_COMM:123',received:'1000',tick:1,bids:[[99,2],[98,2]],asks:[[100,1],[101,3]]};
 const later={...first,received:'1500',bids:[[100,2],[99,1]],asks:[[102,1],[103,2]]};
 for(const key of ['NSE_FNO:123','BSE_FNO:123']){
   const a={...first,key},b={...later,key};
   assert.equal(compareDisplayedDepth(a,b,2,'1600','200').buy.average,102.5);
   assert.throws(()=>compareDisplayedDepth(first,b,2,'1600','200'));
 }
 const r=compareDisplayedDepth(first,later,2,'1600','200');
 assert.equal(r.buy.average,102.5);assert.equal(r.buy.impact,.5);assert.equal(r.buy.total,2.5);
 assert.equal(r.sell.average,100);assert.equal(r.sell.total,-1);
 for(const bad of [{key:'MCX_COMM:321'},{received:'1601'},{received:'1399'},{tick:.5},{bids:[[99,1]]},{asks:[[99,3]]}])
   assert.throws(()=>compareDisplayedDepth(first,{...later,...bad},2,'1600','200'));
});

test('execution comparison weights fills, rejects duplicate trades and stale or unrelated benchmarks',()=>{
 const b={key:'MCX_COMM:123',received:'1000',tick:1,bids:[[99,2]],asks:[[100,1]]};
 const rows=[101,102].map((price,i)=>({id:String(i),order:'A',key:b.key,side:'BUY',at:'1100',quantity:i?3:1,price}));
 const r=compareExecution(b,rows,'1050','100',4);
 assert.deepEqual(checkLocalRecords({kind:'fill',book:b,fills:rows,decision:'1050',maxAge:'100',expected:4}),r);
 assert.throws(()=>checkLocalRecords({kind:'oi',dhan:[],mcx:[]}));
 assert.throws(()=>checkLocalRecords({kind:'charges'}));
 assert.equal(r.average,101.75);assert.equal(r.points,1.75);assert.equal(r.quantity,4);
 assert.equal(compareExecution(b,rows.map(x=>({...x,side:'SELL',price:98})),'1050','100',4).points,1);
 for(const bad of [{id:'0'},{at:'1049'},{side:'SELL'},{order:'B'},{key:'MCX_COMM:1'},{quantity:0},{price:101.5}]){
   assert.throws(()=>compareExecution(b,[rows[0],{...rows[1],...bad}],'1050','100',4));
 }
 assert.throws(()=>compareExecution(b,rows,'1050','49',4));
 assert.throws(()=>compareExecution(b,rows,'1050','100',5));
});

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

import {quoteReadiness,wallRoom,chartSample,chartBuckets,exposureWidth, liquidityOpacity, nativeSnapshot, strikeValues, stageExposure} from '../src/app/gex-native.ts';
import {checkLocalRecords,commodityTerms,commodityCost,commodityDepth,orbCommodity,mcxInterval} from '../backend/gex-mcx.ts';
test('independent commodity units, dated paper cost and conditional OI conversion',()=>{
 const at=Date.parse('2026-12-30T18:30:00+05:30'),expiry='2026-12-31';
 const x={key:'4',tick:.5,lot:1,quoted:true,bid:700,ask:701,contracts:8,gex:50};
 const link={symbol:'GOLD',expiry,future:'2027-02-05',at};
 const book={key:'4',received:at,last:null,bids:[[700,2],[699,1]] as [number,number][],asks:[[701,1],[702,2]] as [number,number][]};
 for(const [symbol,expiry,future,point] of [['SILVER','2027-01-25','2027-03-05',30],['CRUDEOIL','2027-01-15','2027-01-19',100]] as const){
   const terms=commodityTerms({symbol,expiry,future,at});
   assert.ok(terms);assert.equal(terms.point,point);
   assert.equal(commodityCost(terms,x,at,book).premium,701*point);
   assert.equal(commodityCost(terms,x,at,book).impact,null);
   assert.equal(commodityTerms({symbol:symbol+'M',expiry,future,at}),null);
 }
 const unit=commodityTerms(link)!;
 assert.equal(unit.point,100);
 const time=String(BigInt(at)*1000000n);
 const capped={...unit.tariff,brokerageCapPpm:300};
 assert.equal(premiumOrderCharges(capped,'MCX_COMM',time,100000,100000).buy,85);
 assert.throws(()=>premiumOrderCharges({...capped,brokerageCapPpm:-1},'MCX_COMM',time,100000,100000));
 const cash=commodityCost(unit,x,at,book);
 assert.equal(cash.premium,70100);
 assert.equal(cash.impact,null,'unknown book units cannot certify slippage');
 assert.equal(cash.spread,100);assert.equal(cash.lotScenario,5000);
 assert.equal(cash.fees,153.47);
 assert.throws(()=>commodityCost(unit,{...x,tick:.001,ask:701.001},at));
 for(const bad of [{symbol:'GOLDM'},{expiry:'2027-01-29'},{future:'2027-04-05'},{at:at+86400000}])
   assert.equal(commodityTerms({...link,...bad}),null);
 assert.throws(()=>commodityCost(unit,{...x,lot:10},at,book));
 assert.throws(()=>commodityCost(unit,x,at+86400000,book));
 const t={...unit,sizeUnit:'contracts' as const,sizeSource:'fixture'};
 assert.equal(commodityCost(t,x,at,book,3).impact,300);
 // Independently supplied ladders can be deeper than the Dhan MCX quote API.
 const levels=(px:number,step:number)=>Array.from({length:200},(_,i):[number,number]=>[px+step*i,1]);
 const deep={...book,bids:levels(700,-.5),asks:levels(701,.5)};
 assert.equal(commodityCost(t,x,at,deep,200).impact,1990000);
 assert.equal(commodityCost(t,x,at,deep,201).impact,null);
 assert.equal(commodityCost(t,x,at,{...book,asks:[[701,1]]},3).impact,null);
 assert.equal(commodityCost(t,x,at,{...book,key:'5'}).impact,null);
 assert.equal(commodityCost(t,x,at+16000,book).impact,null);
 assert.equal(commodityCost(t,x,at,{...book,received:at+1}).impact,null);
 assert.equal(commodityCost({...t,sizeSource:''},x,at,book).impact,null);
 assert.equal(commodityCost({...t,sizeUnit:'quote-units'},x,at,
   {...book,bids:[[700,200]],asks:[[701,200]]},2).impact,0);
});
test('MCX selected strike quote batch preserves distinct trade times and partial depth',()=>{
 const received=Date.parse('2026-12-29T12:00:00+05:30');
 const expected={symbol:'TEST',future:'3',expiry:'2026-12-31',strike:100,ce:'1',pe:'2',chainAt:received-1000};
 const books=Object.fromEntries(['3','1','2'].map((k,i)=>[k,{last_trade_time:'29/12/2026 11:59:5'+i,
   bids:[[100,2],[99.5,3]],asks:[[100.5,4]]}]));
 const input={...expected,received_at_ms:received,books};
 const parse=(change={},now=received)=>commodityDepth({...input,...change},expected,[.5,.5,.5],now);
 assert.throws(()=>parse({chainAt:received-70001},received));
 assert.throws(()=>commodityDepth({...input,chainAt:received-70001},{...expected,chainAt:received-70001},[.5,.5,.5],received));
 const q=parse();
 assert.equal(q[1].last,received-9000);assert.equal(q[2].last,received-8000);
 assert.deepEqual(q[0].bids,books['3'].bids);
 for(const bad of [{future:'33'},{ce:'2'},{chainAt:received+1},{received_at_ms:received+1},{books:{...books,other:{}}}])
   assert.throws(()=>parse(bad));
 assert.throws(()=>parse({},received+16000));
 const leg=(c:object)=>parse({books:{...books,'1':{...books['1'],...c}}});
 for(const c of [{last_trade_time:'29/12/2026 12:00:01'},{bids:[[100,2],[100,1]]},{asks:[[99,1]]},
   {bids:[[99.1,1]]},{bids:[[100,4294967296]]},{bids:[[100,0]]},{asks:Array(6).fill([101,1])}])assert.throws(()=>leg(c));
 assert.equal(leg({last_trade_time:'01/01/1980 00:00:00'})[1].last,null);
 const trade={key:'1',id:'print-1',at:received-9000,price:101,qty:4};
 assert.equal(q[1].trades,undefined);
 assert.deepEqual(leg({trades:[trade]})[1].trades,[trade]);
 assert.deepEqual(leg({trades:[]})[1].trades,[]);
 for(const trades of [[trade,trade],[{...trade,key:'2'}],[{...trade,qty:0}],[{...trade,price:101.1}],
   [{...trade,at:received+1}],[{...trade,at:received-16000}],[{...trade,id:''}],
   [trade,{...trade,id:'previous',at:trade.at-1}],[{...trade,side:'buyer'}]])assert.throws(()=>leg({trades}));

});
test('verified MCX link, paired identity, quote time and normalized gamma fail closed',()=>{
 const at=Date.parse('2026-12-29T12:00:00+05:30'),expiry='2026-12-31',future='2027-02-05';
 const legs=['CALL','PUT'].map((side,i)=>({side,expiry,strike:100,security_id:String(i+1),tick_size:.05,lot_size:1}));
 const contracts=legs.map(x=>({...x,open_interest:x.side==='CALL'?20:10,volume:8,implied_volatility:20,
   contract_verified:true,top_bid_price:1,top_ask_price:1.1}));
 const d={schema:'orb-mcx-v1',symbol:'TEST',id:'3',future,closeMinute:1435,at,matched:[expiry],series:[{at,received_at:at/1000,contracts:legs,
   options:{symbol:'TEST',expiry,basis:'MCX_FUTURE',reference_id:'3',future_expiry:future,spot:100,contracts}}]};
 const parse=()=>orbCommodity(JSON.stringify(d));
 const row=parse().series[0];assert.equal(row.levels?.callWall,100);assert.equal(row.levels?.putWall,100);
 const batch={future:'3',ce:'1',pe:'2',chainAt:at,symbol:'TEST',strike:100,expiry,received_at_ms:at+500,generation:2,
   books:Object.fromEntries(['1','2','3'].map(id=>[id,{bids:[[1,2]],asks:[[1.05,3]]}]))};
 const file={kind:'depth-batch',chain:{...d,generation:2},batch,futureTick:.05,asOf:at+600,source:'fixture'};
 const result=checkLocalRecords(file);
 assert.ok('kind' in result&&result.kind==='depth-batch');
 assert.equal(result.books.length,3);assert.equal(result.complete,false);
 assert.equal(result.books[1].last,null);
 for(const changes of [{ce:'2'},{future:'1'},{strike:101},{generation:3},{expiry:'2027-01-15'}])
   assert.throws(()=>checkLocalRecords({...file,batch:{...batch,...changes}}));
 assert.throws(()=>checkLocalRecords({...file,asOf:at+30000}));
 assert.throws(()=>checkLocalRecords({...file,futureTick:1}));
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
 assert.equal(quoteReadiness(s,100),null);
 assert.match(quoteReadiness(s,101)!,/missing/i);
 assert.match(quoteReadiness({...s,audit:s.audit.map(x=>x.strike===100&&x.right==='PE'?{...x,iv:null}:x)},100)!,/PE/);
 assert.match(quoteReadiness({...s,audit:s.audit.map(x=>x.strike===100?{...x,consistent:false}:x)},100)!,/CE.*PE/);
 assert.equal(wallRoom('CE',102,100,110,103),true);
 assert.equal(wallRoom('CE',102,100,110,105),false);
 assert.equal(wallRoom('CE',102,100,110,100),false);
 assert.equal(wallRoom('PE',98,100,90,97),true);
 assert.equal(wallRoom('PE',98,100,90,95),false);
 assert.equal(wallRoom('PE',98,100,90,undefined),false);
 const book={symbol:'TEST',exchange_segment:'MCX_COMM',security_id:'3',expiry:future,at};
 const snapshot=orbCommodity(JSON.stringify(data),'paired');
 const before=JSON.stringify(s);
 const zero=scenario(s,s.price,0,0,100);
 assert.ok(Math.abs(zero.net-s.levels.net)<1e-7&&Math.abs(zero.gross-s.levels.gross)<1e-7);
 assert.equal(zero.delta,0);
 assert.equal(clockChange(s,15),scenario(s,100,15,0,100).delta);
 assert.equal(clockChange(s,0,1),scenario(s,100,0,1,100).delta);
 assert.equal(clockChange(s,525600),null);
 assert.equal(clockChange(s,0,-1000),null);
 assert.equal(clockChange({...s,audit:s.audit.map(x=>({...x,greeks:null}))},30),null);
 assert.equal(scenario(s,101,0,0,101).ce,null);
 assert.equal(JSON.stringify(s),before);
 const sized=structuredClone(data);
 const [bidOnly,askOnly,both]=sized.series[0].options.contracts;
 Object.assign(bidOnly,{top_bid_quantity:17,top_ask_quantity:-1});
 Object.assign(askOnly,{top_ask_quantity:0,top_bid_quantity:1.5});
 Object.assign(both,{top_bid_quantity:3,top_ask_quantity:6});
 const sizes=orbCommodity(JSON.stringify(sized),'paired').series[0];
 assert.deepEqual(sizes.audit.slice(0,3).map(x=>[x.bidQty,x.askQty]),[[17,undefined],[undefined,0],[3,6]]);
 assert.equal(sizes.levels!.net,s.levels.net);
 // OI and quote fitting must not depend on a missing volume counter.
 const noCounter=structuredClone(data);
 Reflect.deleteProperty(noCounter.series[0].options.contracts[0],'volume');
 const sparse=orbCommodity(JSON.stringify(noCounter),'paired').series[0];
 assert.equal(sparse.levels?.net,s.levels.net);
 assert.equal(strikeValues(sparse).byStrike.get(98)?.Volume,null);
 const laterChain={...s,at:s.at+30000,received:s.received+30000,audit:s.audit.map((leg,i)=>({...leg,volume:leg.volume+(i===0?4:i===1?2:0)}))};
 const interval=mcxInterval(laterChain,s);
 assert.match(mcxInterval(laterChain,sparse).reason,/counter/);
 assert.equal(chartSample(laterChain,sparse).flow,null);
 for(const value of [-1,1.5,Number.MAX_SAFE_INTEGER+1,'0']){
   Reflect.set(noCounter.series[0].options.contracts[0],'volume',value);
   assert.throws(()=>orbCommodity(JSON.stringify(noCounter),'paired'),/quantity/);
 }
 assert.equal(interval.calls,4);assert.equal(interval.puts,2);
 assert.equal(interval.seconds,30);assert.ok(interval.score);
 assert.equal(mcxInterval(laterChain,laterChain).score,null);
 assert.equal(mcxInterval(laterChain).score,null);
 assert.equal(mcxInterval({...laterChain,received:s.received},s).score,null);
 assert.equal(mcxInterval({...laterChain,expiry:'2027-01-28'},s).score,null);
 const revise=(changes:Partial<typeof laterChain.audit[number]>)=>({...laterChain,audit:laterChain.audit.map((x,i)=>i===0?{...x,...changes}:x)});
 for(const invalid of [revise({volume:0}),revise({lot:2}),revise({key:'777'}),revise({greeks:null}),revise({tick:.1})])
   assert.equal(mcxInterval(invalid,s).score,null);
 const conflict=structuredClone(data);
 Object.assign(conflict.series[0].options.contracts[6],{top_bid_price:4,top_ask_price:4.1});
 const brokenPrior=orbCommodity(JSON.stringify(conflict),'paired').series[0];
 const moved={...laterChain,audit:s.audit.map(x=>({...x,volume:x.strike===104?(x.right==='CE'?28:2):1}))};
 const incomplete=mcxInterval(moved,brokenPrior);
 assert.equal(incomplete.score,null);
 assert.ok(incomplete.midpoint?.total!=null);
 assert.equal(interval.midpoint,null);
 assert.equal(mcxInterval(moved,{...brokenPrior,audit:brokenPrior.audit.map(x=>
   x.strike===104&&x.right==='CE'?{...x,quoted:false}:x)}).midpoint,null);
 assert.equal(mcxInterval(moved,{...brokenPrior,levels:null}).midpoint,null);
 assert.match(incomplete.reason,/previous.*104 CE.*27.*104 PE.*1/i);
 assert.match(incomplete.reason,/parity/i);
 assert.match(mcxInterval({...brokenPrior,received:moved.received,at:moved.at,
   audit:brokenPrior.audit.map((x,i)=>({...x,volume:moved.audit[i].volume}))},s).reason,/current.*104 CE/i);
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
 assert.deepEqual(second.volumeChange,{CE:4,PE:0});
 assert.equal(first.volumeChange,null);
 assert.equal(chartSample({...changed,audit:changed.audit.map(x=>({...x,volume:0}))},s).volumeChange,null);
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
 assert.equal(nativeSnapshot(snapshot,{...book,at:at+1000},at),'Waiting for next book');
 assert.equal(stageExposure(undefined,snapshot,{...book,at:at+1000},at),'pending');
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
 assert.ok(parse().coverage>.99);
 assert.match(quoteReadiness(parse(),104)!,/CE.*PE/);
 assert.equal(quoteReadiness(parse(),100),null);
 Object.assign(thin,saved);
 // Two alternative three-way overlaps with equal widths cannot select a direction.
 const shift=(n:number,x:number)=>{quotes[n].top_bid_price+=x;quotes[n].top_ask_price+=x;};
 shift(0,-.15);shift(6,.15);
 assert.equal(parse().parity,null);
 assert.ok(Number.isNaN(strikeValues(parse()).atm),'unpriced series cannot select its lowest strike');
 assert.equal(strikeValues(parse()).move,null);
 assert.equal(parse().fitIssue,'Ambiguous futures price · tied support 3/4 pairs');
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

test('quantity scale separates final open interest and same-event bid/ask evidence',()=>{
 const keys=['2026-12-28','2026-12-29'].flatMap(day=>['CE','PE'].map(right=>({day,right,symbol:'GOLD',expiry:'2026-12-31',strike:123000})));
 const a=keys.map(x=>({...x,stage:'final',source:'feed',oi:300}));
 const b=keys.map(x=>({...x,stage:'final',source:'exchange',unit:'lots',oi:3}));
 const versioned=a.map(x=>({...x,revision:'master-A'}));
 assert.equal(compareFinalOi(versioned,b.map(x=>({...x,revision:'master-B'}))).scale.reportedPerLot,null);
 assert.equal(compareFinalOi(versioned,b).scale.reportedPerLot,null);
 assert.equal(compareFinalOi(versioned,b.map(x=>({...x,revision:'master-A'}))).scale.reportedPerLot,100);
 assert.equal(compareFinalOi(a,b).scale.reportedPerLot,100);
 assert.equal(compareFinalOi(a,b).scale.pairedDays,2);
 assert.equal(compareFinalOi(a,b).pairedDays.length,0);
 assert.equal(compareFinalOi(a,[b[0],{...b[1],oi:0},...b.slice(2)]).scale.pairedDays,1);
 assert.equal(compareFinalOi(a,b).status,'MISMATCH');
 assert.equal(compareFinalOi(a,[...b.slice(0,3),{...b[3],oi:2}]).scale.reportedPerLot,null);
 assert.equal(compareFinalOi(a,b.slice(1)).scale.reportedPerLot,null);
 assert.equal(compareFinalOi(a.slice(0,2),b.slice(0,2)).scale.reportedPerLot,null);
 const rows=keys.flatMap(x=>['bid','ask'].map(side=>({...x,side,level:1,price:side==='bid'?110:111,
    time:String(BigInt(Date.parse(x.day+'T10:00:00+05:30'))*1000000n),id:x.right==='CE'?'1001':'1002',revision:'dated-master',tick:.05})));
 const provider=rows.map(x=>({...x,source:'feed',quantity:60}));
 const exchange=rows.map(x=>({...x,source:'exchange',unit:'lots',quantity:2}));
 const ok=compareDepthUnits(provider,exchange);
 assert.equal(ok.scale.reportedPerLot,30);
 assert.throws(()=>compareDepthUnits(provider,exchange.map(r=>({...r,price:r.side==='ask'?109:110}))));
 assert.throws(()=>compareDepthUnits(provider,exchange.map(r=>({...r,source:'feed'}))));
 assert.equal(ok.verified,false);
 assert.equal(compareDepthUnits(provider,exchange.slice(1)).scale.reportedPerLot,null);
 assert.throws(()=>compareDepthUnits(provider,exchange.concat(exchange[0])));
 assert.equal(compareDepthUnits(provider,exchange.map(x=>({...x,id:'77'}))).scale.reportedPerLot,null);
 assert.equal(compareDepthUnits(provider,exchange.map(x=>({...x,time:String(BigInt(x.time)+1n)}))).scale.reportedPerLot,null);
});
import {compareDepthUnits,optionFlowAudit} from '../backend/gex-mcx.ts';
test('Indian option bursts require venue-side contiguous paired tape and a complete baseline',()=>{
 const start=BigInt(Date.parse('2026-12-29T10:00:00+05:30'))*1000000n;
 const stamp=(i:number)=>String(start+BigInt(i)*1000000000n);
 const leg=(right:string,id:string)=>({right,key:'MCX_COMM:'+id,tick:.05,first:'1',last:'13',trades:Array.from({length:13},(_,i)=>({
   id:String(i+1),key:'MCX_COMM:'+id,source:'classified',sequence:String(i+1),exchange:stamp(i+1),received:stamp(i+1),
   price:100,qty:i===12?100:1+i%2,side:right==='CE'?'buy':'sell'}))});
 const packet={kind:'flow',segment:'MCX_COMM',symbol:'GOLD',expiry:'2026-12-31',strike:123000,source:'test',
    classification:'venue-side',unit:'reported',coverage:'complete',start:stamp(0),through:stamp(13),
    policy:{windowSec:1,baselineSec:12,k:4,minQuantity:20,reference:'test'},ce:leg('CE','101'),pe:leg('PE','102')};
 const file={...packet,kind:'futures-tape',contract:{...leg('FUT','500'),right:'FUT'}};
 const result=checkLocalRecords(file);
 assert.ok('kind' in result&&result.kind==='futures-tape');
 assert.equal(result.delta,-118);assert.equal(result.verified,false);
 assert.throws(()=>checkLocalRecords({...file,classification:'estimated'}));
 assert.throws(()=>checkLocalRecords({...file,contract:{...file.contract,last:'14'}}));
 assert.throws(()=>checkLocalRecords({...file,contract:{...file.contract,right:'CE'}}));
 const cooling=structuredClone(packet);
 for(const leg of [cooling.ce,cooling.pe])leg.trades.forEach((q,i)=>{q.qty=i===12?30:100;});
 const reduced=optionFlowAudit(cooling);
 assert.equal(reduced.ce.burst,null);assert.equal(reduced.pe.burst,null);
 const r=optionFlowAudit(packet);
 assert.equal(r.ce.delta,118);assert.equal(r.pe.delta,-118);assert.equal(r.ce.burst?.delta,100);
 assert.equal(r.pe.burst?.delta,-100);assert.equal(r.verified,false);
 for(const bad of [{classification:'estimated'},{coverage:'unknown'},{ce:packet.pe},{through:stamp(12)},
   {pe:{...packet.pe,last:'12'}},{ce:{...packet.ce,trades:packet.ce.trades.slice(1)}},
   {policy:{...packet.policy,baselineSec:11}},{policy:{...packet.policy,k:NaN}},
   {ce:{...packet.ce,trades:packet.ce.trades.map(x=>({...x,source:'inferred'}))}}]){
   assert.throws(()=>optionFlowAudit({...packet,...bad}));
 }
});

import {depthFailureText,expiryWait,expiryWatch} from '../src/app/gex-native.ts';

test('expiry board distinguishes a stalled publisher from pending sync without borrowing another selection',()=>{
 const stock={symbol:'SBIN',exchange_segment:'NSE_EQ',security_id:'3045'};
 const health={selected:'SBIN',segment:'NSE_EQ',fresh:false,cash_publisher:'unconfigured',recorded_depth:true};
 const result=expiryWait('Waiting for next book',stock,health);
 assert.match(result.label,/SBIN.*NSE_EQ.*3045/);
 assert.match(result.book,/stale/i);
 assert.match(result.chain,/not configured/i);
 assert.match(result.next,/publisher/i);
 for(const wrong of [{...health,selected:'OTHER'},{...health,segment:'BSE_EQ'},null,[]]){
   const alt=expiryWait('Waiting for next book',stock,wrong);
   assert.doesNotMatch(alt.chain,/not configured/i);
   assert.doesNotMatch(alt.book,/stale/i);
 }
 const option={symbol:'SILVER',exchange_segment:'MCX_COMM',security_id:'84',strike:150000,side:'CE',expiry:'2027-01-04'};
 const mcx=expiryWait('Waiting for next book',option,{...health,selected:'SILVER',segment:'MCX_COMM'});
 assert.doesNotMatch(mcx.chain,/not configured/i);
 assert.match(mcx.label,/2027-01-04.*150,000.*CE/);
 assert.match(expiryWait('Waiting for next book',stock).next,/bid and ask/i);
});

test('expiry board treats failed breaks as risk, excludes gaps and never calls a trap proof of intent',()=>{
 assert.match(expiryWatch('Failed breakout',true,false,false),/failed|rejected/i);
 assert.match(expiryWatch('Rejected excursion',true,false,false),/failed|rejected/i);
 assert.match(expiryWatch('Gap',false,true,true),/gap/i);
 assert.match(expiryWatch('Two closes above',false,false,true),/inside/i);
 assert.match(expiryWatch('Two closes below',false,true,false),/room/i);
 assert.match(expiryWatch('Two closes below',false,true,true),/flow/i);
});
test('depth refusals distinguish generation, link, malformed batch and untrusted relay text',()=>{
 assert.match(depthFailureText(409,'Commodity session changed'),/session/i);
 assert.match(depthFailureText(409,'Contract mapping changed'),/link/i);
 assert.match(depthFailureText(502,'Invalid quote batch'),/invalid/i);
 assert.ok(!depthFailureText(502,'private upstream message').includes('private'));
 assert.match(depthFailureText(429,{}),/cooldown/i);
});

test('estimated matched option updates use prior prices, high water and explicit unknown volume, never verified flow',()=>{
 const start=Date.parse('2026-12-31T10:00:00+05:30');
 const side=(right:string,id:string,dir:number)=>({right,key:'MCX_COMM:'+id,tick:.5,stream:id,
   samples:Array.from({length:14},(_,i)=>({received:start+i*1000,time:start+i*1000,volume:100+Math.floor(i/2)*3+i%2+(i===13?99:0),
     price:100+dir*i,quantity:i===13?80:2,bid:99+dir*i,ask:101+dir*i,bidQty:2,askQty:2}))});
 const x={kind:'estimated-flow',segment:'MCX_COMM',symbol:'GOLD',expiry:'2026-12-31',strike:123000,source:'fixture',unit:'reported',
   start:String(BigInt(start)*1000000n),through:String(BigInt(start+13000)*1000000n),policy:{reference:'fixture',windowSec:1,baselineSec:12,k:4,minQuantity:20},
   ce:side('CE','579123',1),pe:side('PE','579195',-1)};
 const run=(v:unknown)=>JSON.parse(JSON.stringify(checkLocalRecords(v)));
 const stream=structuredClone(x);
 stream.through=String(BigInt(x.through)+2000000000n);
 for(const leg of [stream.ce,stream.pe]){
   const last=leg.samples[13];
   for(const j of [1,2])leg.samples.push({...last,time:last.time+j*1000,received:last.received+j*1000,volume:last.volume+j,quantity:1});
 }
 const extended=run(stream);
 const point=(offset:number,volume:number)=>({at:start+offset,until:start+offset+30000,scope:'A',source:{expiry:x.expiry},
   profile:{byStrike:new Map([[x.strike,{CE:{key:'579123',tick:.5,volume},PE:{key:'579195',tick:.5,volume}}]])}});
 const begin=point(0,100),end=point(15000,220);
 const context={scope:'A',symbol:'GOLD',segment:'MCX_COMM',strike:x.strike};
 const matched=matchFlowReview(extended,context,[begin,end]);
 assert.deepEqual(matched?.marks.map(m=>[m.at,m.side,m.delta]),[[start+13000,'CE',80],[start+13000,'PE',-80]]);
 for(const diff of [{scope:'B'},{symbol:'SILVER'},{segment:'NSE_FNO'},{strike:124000}])
   assert.equal(matchFlowReview(extended,{...context,...diff},[begin,end]),undefined);
 for(const points of [[begin],[{...begin,until:start+1000},end],[begin,point(15000,221)],[begin,point(14999,220)],
   [begin,{...end,source:{expiry:'2027-01-15'}}],[begin,{...end,source:undefined}]])
   assert.equal(matchFlowReview(extended,context,points),undefined);
 assert.equal(matchFlowReview({...extended,ce:{...extended.ce,key:'MCX_COMM:1'}},context,[begin,end]),undefined);
 const quiet=structuredClone(x);
 for(const leg of [quiet.ce,quiet.pe])leg.samples.forEach((s,i)=>{s.volume=100+i*100-(i===13?70:0);});
 assert.equal(run(quiet).ce.volumeBurst,null);
 assert.equal(extended.ce.windows.length,3);
 assert.equal(extended.ce.windows[0].at,start+13000);
 assert.equal(extended.ce.windows[0].burst.delta,80);
 assert.equal(extended.ce.windows[0].volumeBurst.delta,100);
 assert.equal(extended.ce.windows[2].burst,null);
 assert.equal(extended.ce.windows[2].unknown,22);
 assert.equal(extended.pe.windows[2].cvd,-98);
 assert.throws(()=>run({...stream,ce:x.ce}));
 const stale=structuredClone(x);
 stale.ce.samples[13].time=stale.ce.samples[12].time;
 assert.equal(run(stale).ce.unknown,100);
 const a=run(x);
 assert.equal(a.ce.recent.length,8);
 assert.deepEqual(a.ce.recent.at(-1),{at:start+13000,price:113,qty:80,side:'buy'});
 assert.deepEqual(a.pe.recent.at(-1),{at:start+13000,price:87,qty:80,side:'sell'});
 assert.equal(a.kind,'estimated-flow');assert.equal(a.verified,false);assert.equal(a.ce.captured,118);
 assert.equal(a.ce.buy,98);assert.equal(a.ce.unknown,20);assert.equal(a.pe.delta,-98);
 assert.equal(a.ce.volumeBurst.delta,100);assert.equal(a.pe.burst.delta,-80);
 assert.throws(()=>optionFlowAudit(x));
 for(const change of [{pe:x.ce},{pe:{...x.pe,key:x.ce.key}},{unit:'lots'},{through:x.start}])assert.throws(()=>run({...x,...change}));
 const y=structuredClone(x);y.ce.samples[2].volume=99;
 const c=run(y);assert.equal(c.ce.captured,118);assert.equal(c.ce.correction,2);assert.equal(c.ce.burst,null);assert.deepEqual(c.ce.recent,[]);
 const z=structuredClone(x);z.pe.samples[12].bid=z.pe.samples[12].ask;assert.throws(()=>run(z));
 const q=structuredClone(x);q.ce.samples[13].time-=5000;assert.equal(run(q).ce.unknown,100);
 const r=structuredClone(x);r.ce.samples.splice(5,1);assert.throws(()=>run(r));
 const u=structuredClone(x);u.ce.samples[13].price=u.ce.samples[12].price;assert.equal(run(u).ce.unknown,100);
});

test('premium ladder keeps the best five per side, cumulative quantities and no invented liquidity',async()=>{
 const {premiumLadder}=await import('../src/app/gex-cockpit-model.ts');
 const bids:[number,number][]=[[10,2],[9,5]],asks:[number,number][]=[[11,3],[12,4],[13,6],[14,7],[15,8],[16,9]];
 const panel=premiumLadder({bids,asks});
 assert.deepEqual(panel.bids,[[10,2,2],[9,5,7]]);
 assert.deepEqual(panel.asks.at(-1),[15,8,28]);
 assert.equal(panel.reading?.micro,10.4);
 assert.equal(panel.reading?.ask.touch,11);
 assert.equal(premiumLadder({bids,asks:[]}).reading,undefined);
 assert.equal(premiumLadder({bids:[],asks:[]}).bids.length,0);
 assert.throws(()=>premiumLadder({bids,asks:[[9,1]]}));
});
