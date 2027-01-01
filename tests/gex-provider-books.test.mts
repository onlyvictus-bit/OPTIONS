import test from 'node:test';
import assert from 'node:assert/strict';
import {RelayBooks,type NativeSelection} from '../backend/gex-dhan.ts';
import {providerBooks,readProviderBooks} from '../backend/gex-provider-books.ts';
import type {Universe} from '../backend/gex-session.ts';

const day='2026-12-29',open=BigInt(Date.parse(day+'T09:15:00+05:30'))*1000000n;
const close=String(open+22500000000000n),at=open+5000000000n;
function fixture(segment='NSE_FNO'){
 const u:Universe={master:'demo',calendar:'cal',segment,day,underlying:'DEMO',open:String(open),close,
   settlement:{[day]:close},oiUnit:'contracts',unitSource:'synthetic',maxQuoteAge:'1000000000',maxOiAge:'60000000000',
   futureKey:segment+':1',futureTick:.05,futureLot:25,futureEnd:close,spotKey:'IDX_I:10',spotTick:.05,driftExpiry:day,contracts:[]};
 const source:NativeSelection={fresh:true,instrument:{symbol:u.underlying,exchange_segment:'IDX_I',security_id:'10',tick_size:.05}};
 for(const strike of ['100','110'])for(const right of ['CE','PE'] as const){
   const native_id=String(2+u.contracts.length),key=segment+':'+native_id;
   u.contracts.push({instrument:{key,native_id,segment,venue:'Dhan',revision:1,currency:'INR',
     tick_num:1n,tick_den:20n,qty_num:1n,qty_den:1n,qty_unit:'unknown',unit_source:null,
     lot_quanta:25n,multiplier_num:1n,multiplier_den:1n,valuation:'linear',session_calendar:'cal',expiry_ns:null},
     extension:{key,revision:1,underlying:u.underlying,master:u.master,calendar:u.calendar,trading_date:day,
       kind:'option',code:'OPTIDX',expiry:day,strike,right}});
 }
 const feeds=[1,2,3,4,5].map(id=>({segment:segment==='NSE_FNO'?2:8,name:segment,id,key:segment+':'+id,tick:.05,depth:5 as const}));
 const relay=new RelayBooks(feeds,100n,'unknown');
 const events=new Map(feeds.map(f=>{
   const x=Buffer.alloc(162);x[0]=8;x.writeUInt16LE(162,1);x[3]=f.segment;x.writeUInt32LE(f.id,4);
   x.writeFloatLE(10,8);x.writeUInt16LE(25,12);x.writeUInt32LE(200,22);
   if(f.id!==3)x.writeUInt32LE(Number(at/1000000000n),14);
   x.writeUInt32LE(50,62);x.writeUInt32LE(75,66);x.writeFloatLE(10,74);x.writeFloatLE(10.05,78);
   return [f.key,relay.push(x,at)[0]] as const;
 }));
 const expected={asOf:String(at),open:u.open,maxAge:u.maxQuoteAge,expiry:day,strike:100,
   legs:feeds.slice(0,3).map(({key,tick})=>({key,tick}))};
 return {u,source,events,expected};
}
for(const segment of ['NSE_FNO','BSE_FNO'])test(segment+' Full packets retain separate trade clocks and only the matching pair',()=>{
 const {u,source,events,expected}=fixture(segment);
 const raw=providerBooks(u,events,at,source,104);
 assert.ok(raw);
 const read=readProviderBooks(JSON.parse(JSON.stringify(raw)),expected);
 assert.deepEqual(read.books.map(b=>b.key),expected.legs.map(x=>x.key));
 assert.deepEqual(read.books[1].bids,[[10,50]]);
 assert.equal(read.books[1].last,Number(at/1000000n));
 assert.equal(read.books[2].last,null);
 assert.equal(read.validUntil,String(at+1000000000n));
 const option={fresh:true,instrument:{...source.instrument!,exchange_segment:segment,security_id:'5',strike:110,side:'PUT',lot_size:25,expiry:day}};
 const explicit=providerBooks(u,events,at,option,104);
 assert.deepEqual(explicit?.books.map(b=>b.key),[1,4,5].map(n=>segment+':'+n));
 assert.equal(providerBooks(u,events,at,{...option,instrument:{...option.instrument,side:'CE'}},104),undefined);
 assert.throws(()=>readProviderBooks(explicit,expected));
});
test('an incomplete, stale, mismatched or non-Full group cannot supply display depth',()=>{
 const {u,events,source}=fixture();
 const get=()=>providerBooks(u,events,at,source,100);
 const key='NSE_FNO:2',e=events.get(key)!;
 for(const change of [{received:at+1n},{firstReceipt:at-1n},{tick:1},{volume:undefined},{lastQuantity:undefined},
   {received:at-1000000001n,firstReceipt:at-1000000001n},{key:u.futureKey},{asks:[]}]){
   events.set(key,{...e,...change});assert.equal(get(),undefined);
 }
 events.set(key,e);assert.ok(get());
 source.fresh=false;assert.equal(get(),undefined);
 source.fresh=true;events.delete(u.futureKey);assert.equal(get(),undefined);
});
test('untrusted display books reject crossed, future, stale or relabelled levels',()=>{
 const {u,events,source,expected}=fixture(),raw=providerBooks(u,events,at,source,100)!;
 for(const change of [{bids:[[11,1]]},{asks:[[10.01,1]]},{bids:[[10,0]]},{received:String(at+1n)},
    {received:String(at-1000000001n)},{last:Number(at/1000000n)+1000},{tick:1},{key:u.futureKey}]){
   const bad=structuredClone(raw);Object.assign(bad.books[1],change);
   assert.throws(()=>readProviderBooks(bad,expected));
 }
});
