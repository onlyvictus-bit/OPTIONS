import assert from 'node:assert/strict';
import test from 'node:test';
import { OfflineAdapterSupervisor, SequenceGate, assertSupported, type AdapterCapabilities } from '../backend/phase2/phase3-adapters.ts';
import type { Instrument } from '../backend/phase2/contract-v2.ts';

const i:Instrument={key:'NSE_FNO:900003',venue:'Dhan',segment:'NSE_FNO',native_id:'900003',revision:1,currency:'INR',tick_num:5n,tick_den:100n,qty_num:1n,qty_den:1n,qty_unit:'contracts',unit_source:'fixture',lot_quanta:25n,multiplier_num:1n,multiplier_den:1n,valuation:'linear',session_calendar:'fixture',expiry_ns:null};
const c:AdapterCapabilities={channels:['book'],models:['MBP'],depths:[5,20,200],orders:false,tradeTape:false,sequence:'channel',unit:'contracts',recovery:'snapshot',maxSubscriptions:1};

test('capabilities deny padded depths and unsupported semantics',()=>{
 assert.doesNotThrow(()=>assertSupported(c,{channel:'book',model:'MBP',depth:200}));
 for(const bad of [{channel:'book',model:'MBP',depth:201},{channel:'book',model:'MBO',depth:20},{channel:'trades',model:null,depth:null}] as const)assert.throws(()=>assertSupported(c,bad));
});
test('sequence gate accepts safe overlap, drops duplicates, and requires a baseline after a gap',()=>{
 const gate=new SequenceGate<string>('channel','snapshot',Object.is,true);
 assert.deepEqual(gate.accept({first:10n,last:12n,value:'a'}),{kind:'accepted',value:'a'});
 assert.deepEqual(gate.accept({first:12n,last:14n,value:'overlap'}),{kind:'accepted',value:'overlap'});
 assert.deepEqual(gate.accept({first:12n,last:14n,value:'overlap'}),{kind:'duplicate'});
 assert.deepEqual(gate.accept({first:16n,last:16n,value:'gap'}),{kind:'recover',after:14n,reason:'gap'});
 assert.deepEqual(gate.accept({first:15n,last:15n,value:'late'}),{kind:'recover',after:14n,reason:'conflict'});
 assert.deepEqual(gate.baseline({first:20n,last:20n,value:'snapshot'}),{kind:'accepted',value:'snapshot'});
});
test('supervisor keeps state per subscription and refuses stale recovery cursors',()=>{
 const s=new OfflineAdapterSupervisor<string>(i,c),h=s.subscribe({channel:'book',model:'MBP',depth:20});
 assert.equal(s.subscribe({channel:'book',model:'MBP',depth:20}),h);s.unsubscribe(h);
 assert.equal(s.ingest(h,{first:1n,last:1n,value:'book'}).kind,'accepted');
 assert.equal(s.ingest(h,{first:3n,last:3n,value:'gap'}).kind,'recover');
 assert.throws(()=>s.recover(h,2n));
 assert.doesNotThrow(()=>s.recover(h,1n));
 s.unsubscribe(h);assert.throws(()=>s.ingest(h,{first:2n,last:2n,value:'closed'}));
});

test('different payload at same sequence is a conflict and stale recovery cannot resume',()=>{
 const g=new SequenceGate<string>('instrument','snapshot');
 g.accept({first:5n,last:5n,value:'CE'});
 assert.equal(g.accept({first:5n,last:5n,value:'PE'}).kind,'recover');
 assert.equal(g.baseline({first:4n,last:4n,value:'stale'}).kind,'recover');
 assert.equal(g.baseline({first:6n,last:6n,value:'good'}).kind,'accepted');
});
test('anonymous updates are never deduplicated by equal contents',()=>{
 const g=new SequenceGate<string>('unknown','snapshot');
 for(let i=0;i<2;i++)assert.equal(g.accept({first:null,last:null,value:'repeat'}).kind,'accepted');
 assert.equal(g.accept({first:0n,last:0n,value:'unverified'}).kind,'recover');
});

test('resend enforces cursor and authentication loss stops all retries',()=>{
 const s=new OfflineAdapterSupervisor<string>(i,{...c,recovery:'resend'});
 const h=s.subscribe({channel:'book',model:'MBP',depth:20});
 s.ingest(h,{first:1n,last:1n,value:'one'});
 assert.equal(s.ingest(h,{first:3n,last:3n,value:'three'}).kind,'recover');
 assert.throws(()=>s.resend(h,{first:3n,last:3n,value:'wrong'}));
 assert.equal(s.resend(h,{first:2n,last:2n,value:'two'}).kind,'accepted');
 assert.equal(s.ingest(h,{first:3n,last:3n,value:'three'}).kind,'accepted');
 assert.equal(s.retry('disconnect',0,0),125);
 assert.equal(s.retry('disconnect',100,0.9),28500);
 assert.equal(s.retry('auth',0,0),null);
 assert.equal(s.retry('disconnect',0,0),null);
 assert.throws(()=>s.ingest(h,{first:4n,last:4n,value:'stopped'}));
});
