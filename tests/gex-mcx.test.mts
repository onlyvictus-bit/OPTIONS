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
