import assert from 'node:assert/strict';
import test from 'node:test';
import {crc32} from 'node:zlib';
import {ColumnDecoder} from '../src/shared/phase26.ts';
import {OfflineReplayRuntime} from '../src/app/browser/phase26-feed.ts';

function fixture(change:Record<number,unknown>={}){
 const h={version:2,run:'test',instrument:'NSE_FNO:900003',epoch:'1',ordinal:'9007199254740993',
  subindex:1,revision:1,received_ns:'1766547900000000001',elapsed_ns:'1',receipt_precision_ns:'1',
  first_seq:'1',last_seq:'1',sequence_scope:'connection',source:'synthetic',time_basis:'receipt',channel:'book',
  exchange_ns:null,watermark_ns:null,adapter_revision:'test',feature_revision:'a',dataset_revision:'data',
  session:{phase:'continuous',master_revision:'m',calendar_revision:'cal',trading_date:'2025-12-24'}};
 const c={segment:'NSE_FNO',native_id:'900003',source_depth:200,lot:'50',qty_unit:'unknown',tick_num:'1',tick_den:'20',
  trading_date:'2025-12-24',master:'m',calendar:'cal'};
 const id=['offline',h.instrument,'1','test','0','0.05'];
 const spans=[['px_ticks',0,16],['qty',16,16],['orders',32,8]];
 const meta=Buffer.from(JSON.stringify(Object.assign([1,h,c,id,'1',h.ordinal,'0',2,1,40,spans],change)));
 const offset=Math.ceil((meta.length+4)/8)*8;
 const data=new ArrayBuffer(offset+44),b=Buffer.from(data);
 b.writeUInt32LE(meta.length);b.set(meta,4);
 [2000n,2001n,21n,32n].forEach((v,i)=>b.writeBigUInt64LE(v,offset+i*8));
 b.writeUInt32LE(crc32(b.subarray(offset,-4),crc32(meta)),offset+40);
 return data;
}
test('exact positions and short ladders survive projection without padding',()=>{
 const d=new ColumnDecoder(),v=d.push(fixture());
 assert.deepEqual(v.asks,[[100.05,32,0]]);
  assert.deepEqual([...v.columns!.bids],[100,21,0]);
  assert.deepEqual([...v.columns!.asks],[100.05,32,0]);
 assert.equal(v.provenance?.archiveOrdinal,'9007199254740993');
 assert.throws(()=>d.push(fixture()));
});
test('typed replay activates the supervisor and rejects a connection gap',()=>{
 const base=new ColumnDecoder().push(fixture());
 const runtime=new OfflineReplayRuntime();
 runtime.accept(base);
 const next={...base,seq:'2',contract:undefined,provenance:{...base.provenance!,sourceSeq:'2'}};
 runtime.accept(next);
 assert.throws(()=>runtime.accept({...next,seq:'3',provenance:{...next.provenance!,sourceSeq:'4'}}));
 runtime.stop();
});
test('reject valid-CRC overlapping, unaligned, missing, oversized, and reordered columns',()=>{
 for(const bad of [fixture({0:3}),fixture({7:3}),fixture({9:80}),fixture({10:[]}),
  fixture({10:[['px_ticks',0,16],['qty',8,16],['orders',32,8]]}),
  fixture({10:[['px_ticks',0,16],['qty',17,16],['orders',32,8]]}),
  fixture({4:'2'}),fixture().slice(0,-2)]){
  const d=new ColumnDecoder();assert.throws(()=>d.push(bad));assert.throws(()=>d.push(fixture()));
 }
 const raw=fixture();new Uint8Array(raw)[raw.byteLength-5]^=1;
 assert.throws(()=>new ColumnDecoder().push(raw),/checksum/);
});
