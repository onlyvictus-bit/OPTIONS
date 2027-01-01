import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {RelayBooks,type Commodity} from '../backend/gex-dhan.ts';
import {linkedCommodity} from '../backend/gex-provider-mcx.ts';
import {checkLocalRecords,orbCommodity} from '../backend/gex-mcx.ts';

const day='2026-12-29',expiry='2026-12-31',end='2027-02-05',venue='MCX_COMM';
const ns=(date:string,hhmm:string)=>BigInt(Date.parse(date+'T'+hhmm+':00+05:30'))*1000000n;
const t=ns(day,'12:00'),at=t+800000000n;
const selection={fresh:true,generation:7,instrument:{symbol:'TEST',exchange_segment:venue,security_id:'999',tick_size:.5,lot_size:1,expiry:end}};
const selectedPut={...selection,instrument:{...selection.instrument,security_id:'105',side:'PUT',strike:110,expiry}};
function packet(id:number,price:number,offset:number,trade=true){
 const feed={segment:5,name:venue,id,key:venue+':'+id,tick:.5,depth:5 as const};
 const bytes=Buffer.alloc(162);
 bytes[0]=8;bytes.writeUInt16LE(bytes.length,1);bytes[3]=5;bytes.writeUInt32LE(id,4);
 if(trade){
   bytes.writeFloatLE(price,8);bytes.writeUInt16LE(3,12);bytes.writeUInt32LE(Number(t/1000000000n),14);bytes.writeUInt32LE(40,22);
 }
 bytes.writeUInt32LE(6,62);bytes.writeUInt32LE(9,66);
 bytes.writeUInt16LE(2,70);bytes.writeUInt16LE(1,72);
 bytes.writeFloatLE(price-.5,74);bytes.writeFloatLE(price+.5,78);
 return new RelayBooks([feed],1000000000n,'unknown').push(bytes,t+BigInt(offset)*1000000n)[0]!;
}
function fixture():Commodity{
 const u:Commodity['u']={master:'dated-m',calendar:'mcx',segment:venue,day,underlying:'TEST',open:String(ns(day,'09:00')),
   close:String(ns(day,'23:55')),settlement:{[expiry]:String(ns(expiry,'23:55'))},oiUnit:'units',unitSource:'unconfirmed',
   maxQuoteAge:'10000000000',maxOiAge:'60000000000',futureKey:venue+':999',futureTick:.5,futureLot:1,
   futureEnd:String(ns(end,'23:55')),driftExpiry:expiry,contracts:[]};
 const oc:Commodity['reply']['data']['oc']={},books:NonNullable<Commodity['futureBook']>[]=[];
 for(const strike of [90,100,110]){
   const name=strike+'.000000';oc[name]={};
   for(const right of ['CE','PE'] as const){
     const id=100+u.contracts.length,native_id=String(id),key=venue+':'+id;
     u.contracts.push({instrument:{key,native_id,segment:venue,venue:'Dhan',revision:1,currency:'INR',
       tick_num:1n,tick_den:2n,qty_num:1n,qty_den:1n,qty_unit:'unknown',unit_source:null,lot_quanta:1n,
       multiplier_num:1n,multiplier_den:1n,valuation:'linear',session_calendar:'mcx',expiry_ns:null},
       extension:{key,revision:1,underlying:'TEST',master:u.master,calendar:u.calendar,trading_date:day,kind:'option',
         code:'OPTFUT',expiry,strike:String(strike),right}});
     const px=2+Math.max(0,(100-strike)*(right==='CE'?1:-1));
     oc[name][right==='CE'?'ce':'pe']={oi:id,implied_volatility:.2,security_id:id,
       ...(strike!==90?{top_bid_price:px-.5,top_ask_price:px+.5,volume:40}:{})};
     books.push(packet(id,px,100+id,id!==103));
   }
 }
 const futureBook=packet(999,100,700);
 return {u,expiry,at,futureBook,books,future:{key:u.futureKey,price:100,observed:String(t),available:String(futureBook.received)},
   reply:{status:'success',data:{last_price:101,oc}},stamp:{observed:String(t),available:String(t+400000000n),oiObserved:String(t)},
   ivUnit:'decimal',rate:0,unit:'unverified',contractSize:1,quotationSize:1};
}

test('decoded Full packets → sparse reported chain, one exact ATM pair, independent clocks and no inferred fills',()=>{
 const d=fixture(),doc=linkedCommodity([d],selection);
 const {batch,chain}=doc;
 assert.deepEqual([batch.strike,batch.ce,batch.pe],[100,'102','103']);
 assert.equal(batch.generation,7);assert.equal(chain.generation,7);
 assert.equal(batch.books['102'].received_at_ms,Number(t/1000000n)+202);
 assert.equal(batch.books['102'].last_trade_time,'29/12/2026 12:00:00');
 assert.equal(batch.books['103'].last_trade_time,undefined);
 assert.deepEqual(batch.books['102'].bids,[[1.5,6]]);assert.equal('trades' in batch.books['102'],false);
 const row=orbCommodity(JSON.stringify(chain),'paired').series[0];
 assert.equal(row.header,101);assert.equal(row.levels,null);assert.equal(row.audit[0].quoted,false);
 assert.equal(row.audit[0].contracts,100);assert.equal(row.audit[0].reportedIV,.2);assert.ok(Number.isNaN(row.audit[0].volume));
 const result=checkLocalRecords(JSON.parse(JSON.stringify(doc)));
 assert.ok('kind' in result&&result.kind==='depth-batch'&&!result.verified&&!result.complete);
});
test('explicit non-ATM put → real linked writer, checksum and stable handoff bytes',()=>{
 const doc=linkedCommodity([fixture()],selectedPut);
 assert.deepEqual([doc.batch.strike,doc.batch.ce,doc.batch.pe],[110,'104','105']);
 const folder=mkdtempSync(join(tmpdir(),'linked-mcx-')),line=JSON.stringify(doc);
 const result=spawnSync(process.execPath,['--experimental-transform-types','scripts/gex-session.mts','--publish-linked',folder,'a'.repeat(64)],
   {input:line+'\n',encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
 assert.equal(readFileSync(join(folder,'current.gex'),'utf8'),'BLOCKED');
 assert.equal(readFileSync(join(folder,'current.mcx'),'utf8'),createHash('sha256').update(line).digest('hex')+'\n'+line);
});
test('stale, wrong, incomplete, duplicate and crossed packets cannot substitute for a selected contract',()=>{
 const d=fixture(),p=d.books!.find(x=>x.key===venue+':105')!;
 for(const patch of [{strike:100},{side:'CALL'},{expiry:end},{tick_size:1},{lot_size:2},{security_id:'104'}])
   assert.throws(()=>linkedCommodity([d],{...selectedPut,instrument:{...selectedPut.instrument,...patch}}));
 for(const patch of [{generation:0},{generation:NaN},{fresh:false}])assert.throws(()=>linkedCommodity([d],{...selection,...patch}));
 for(const patch of [{futureBook:undefined},{books:d.books!.slice(0,-1)},{books:[...d.books!,p]},{at:t+16000000000n}])
   assert.throws(()=>linkedCommodity([{...d,...patch}],selectedPut));
 for(const patch of [{tick:1},{received:at+1n,firstReceipt:at+1n},{received:t-16000000000n,firstReceipt:t-16000000000n},
   {asks:p.bids},{bids:[]},{lastTradeSeconds:Number(t/1000000000n)+1}]){
   const books=d.books!.map(x=>x===p?{...p,...patch}:x);
   assert.throws(()=>linkedCommodity([{...d,books}],selectedPut));
 }
 d.u.maxBookSkewNs='100000000';assert.throws(()=>linkedCommodity([d],selection),/skew/);
});
test('ambiguous, partial and stale chain input fails closed',()=>{
 for(const alter of [
   (d:Commodity)=>{delete d.reply.data.oc['90.000000'].pe;},
   (d:Commodity)=>{d.reply.data.oc['90']=d.reply.data.oc['90.000000'];},
   (d:Commodity)=>{d.reply.data.oc['110.000000'].pe!.security_id=104;},
   (d:Commodity)=>{d.reply.data.oc['110.000000'].pe!.oi=-1;},
   (d:Commodity)=>{d.stamp.oiObserved=String(t-61000000000n);},
   (d:Commodity)=>{d.stamp.available=String(at+1n);},
   (d:Commodity)=>{d.u.settlement[end]=d.u.futureEnd;}
 ]){
   const d=fixture();alter(d);assert.throws(()=>linkedCommodity([d],selection));
 }
});
