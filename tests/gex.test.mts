import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateGex,readChain,type Chain} from '../backend/gex.ts';

function fixture():Chain {
  const day='2025-12-30',segment='NSE_FNO',underlying='INDEX-DEMO';
  const asOf=String(BigInt(Date.parse(day+'T15:20:00+05:30'))*1000000n);
  const clock={observed:asOf,available:asOf};
  const end=BigInt(asOf)+600000000000n;
  const c:Chain={id:'near-expiry',day,segment,underlying,master:'m',calendar:'cal',asOf,
    maxQuoteAge:'1000000000',maxOiAge:'60000000000',spot:{underlying,...clock,price:25000},
    oiUnit:'contracts',unitSource:'generated',settlement:{[day]:String(end)},contracts:[],quotes:[]};
  for(const [index,k] of [25000,25100,25200].entries()) {
    const native_id=String(100+index),key=segment+':'+native_id;
    c.contracts.push({instrument:{key,native_id,segment,venue:'Dhan',revision:1,currency:'INR',
      tick_num:1n,tick_den:20n,qty_num:1n,qty_den:1n,qty_unit:'unknown',unit_source:null,
      lot_quanta:25n,multiplier_num:1n,multiplier_den:1n,valuation:'linear',session_calendar:'cal',expiry_ns:null},
      extension:{key,revision:1,underlying,master:'m',calendar:'cal',trading_date:day,kind:'option',
        code:'OPTIDX',expiry:day,strike:String(k),right:index===1?'PE':'CE'}});
    c.quotes.push({key,revision:1,...clock,oi:'1000',oiObserved:asOf,iv:0.16});
  }
  return c;
}
test('near-expiry pair hidden inside one coarse interval',()=>{
  const r=calculateGex(fixture());
  assert.equal(r.flips.length,2);
  assert.ok(Math.abs(r.flips[0]-25049.944)<0.002);
  assert.ok(Math.abs(r.flips[1]-25149.944)<0.002);
});
test('per-leg size and non-index identity on BSE with exact NDJSON roundtrip',()=>{
  const c=fixture(),a=calculateGex(c);
  c.segment='BSE_FNO';
  c.spot.underlying=c.underlying='STOCK-X';
  c.contracts.forEach(({instrument:i,extension:e},j)=>{
    e.underlying=c.underlying;e.code='OPTSTK';i.segment=c.segment;
    i.key=e.key=c.quotes[j].key=c.segment+':'+i.native_id;
    i.lot_quanta=50n;
  });
  assert.equal(calculateGex(c).net,2*a.net);
  c.oiUnit='units';
  for(const q of c.quotes) q.oi='25000';
  const b=readChain(JSON.stringify(c,(_,v)=>typeof v==='bigint'?String(v):v));
  assert.equal(calculateGex(b).net,a.net);
  b.quotes.reverse();b.contracts.reverse();
  assert.deepEqual(calculateGex(b),calculateGex(c));
});
test('expiry aggregation and no fabricated crossing',()=>{
  const c=fixture();
  c.contracts.splice(1);c.quotes.splice(1);
  const a=calculateGex(c);
  assert.deepEqual(a.flips,[]);
  assert.equal(a.putWall,null);
  const d=structuredClone(c);
  const e=d.contracts[0];
  e.instrument.native_id='900';
  e.instrument.key=e.extension.key=d.quotes[0].key=c.segment+':900';
  e.extension.expiry='2026-01-06';
  d.settlement[e.extension.expiry]=String(BigInt(c.settlement[c.day])+604800000000000n);
  c.settlement=d.settlement;
  const b=calculateGex(d);
  c.contracts.push(e);c.quotes.push(d.quotes[0]);
  const r=calculateGex(c);
  assert.equal(r.expiries.length,2);
  assert.equal(r.net,a.net+b.net);
  assert.equal(r.strikes.length,1);
});
const cases:Record<string,(c:Chain)=>void>={
  stale:c=>c.quotes[0].oiObserved=String(BigInt(c.asOf)-60000000001n),
  future:c=>c.spot.available=String(BigInt(c.asOf)+1n),
  invalidIV:c=>c.quotes[0].iv=0,
  mismatch:c=>c.contracts[0].extension.underlying='other',
  revision:c=>c.quotes[1].revision++,
  expired:c=>c.settlement[c.day]=c.asOf,
  missing:c=>c.quotes.pop(),
  duplicate:c=>c.quotes[1]=c.quotes[0],
  unsafe:c=>c.quotes[0].oi='9007199254740992',
  wrongDay:c=>c.day='2025-12-29',
  missingUnits:c=>c.unitSource='',
  empty:c=>c.quotes.forEach(q=>q.oi='0'),
  badLot:c=>c.contracts[0].instrument.lot_quanta=0n,
  wrongMaster:c=>c.master='wrong',
};
for(const [name,change] of Object.entries(cases)) test('blocks '+name,()=>{
  const c=fixture();change(c);assert.throws(()=>calculateGex(c));
});
function book(c:Chain,depth:number) {
  const levels=Math.min(20,depth);
  const rows=['bid','ask'].flatMap(side=>Array.from({length:levels},(_,j)=>({
    side,px_ticks:side==='bid'?200-j:202+j,qty:25,orders:null})));
  return JSON.stringify({schema_version:2,source_version:2,market:c.contracts[0].instrument.key,
    master_revision:c.master,calendar_revision:c.calendar,epoch:1,ordinal:1,exchange_ns:null,
    received_ns:0,source_depth:depth,recorded_depth:levels,qty_unit:'unknown',sequence_scope:'unknown',
    display_bids:depth,display_asks:depth,saved_bids:levels,saved_asks:levels,rows,truncated:depth>levels,
    tick:'0.05'}).replace('"received_ns":0','"received_ns":'+c.asOf);
}
test('optional projection joins preserve 5/20/200 depth provenance without changing GEX',()=>{
  const c=fixture(),a=calculateGex(c);
  for(const d of [5,20,200]) {
    c.optionBooks=[book(c,d)];
    const b=calculateGex(c);
    assert.equal(b.net,a.net);
    assert.equal(b.books[0].sourceDepth,d);
    assert.equal(b.books[0].bids,Math.min(d,20));
    assert.equal(b.books[0].received,c.asOf);
  }
  c.optionBooks=[book(c,20).replace('NSE_FNO:100','NSE_FNO:999')];
  assert.throws(()=>calculateGex(c),/book identity/);
  c.optionBooks=[book(c,20).replace(c.asOf,String(BigInt(c.asOf)+1n))];
  assert.throws(()=>calculateGex(c),/book clock/);
});
