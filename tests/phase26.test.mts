import assert from 'node:assert/strict';
import test from 'node:test';
import { ReplayDecoder } from '../src/shared/phase26.ts';

// Generated with phase25_ring.Ring.publish and phase24_codec. Consecutive
// deltas use the CRC of the previous canonical snapshot instead of the edit.
const payloads = [
  '424b314b000000008aac8aa930f8ffffffffffff07000000020000000231f8ffffffffffff050000000200000002d107000000000000090000000200000002',
  '424b31448aac8aa9a8002cba30f8ffffffffffff080000000200000002',
  '424b3144c0d2c09b3340d999d1070000000000000c0000000200000002',
  '424b31449c99836a70d4977731f8ffffffffffff000000000000000000',
  '424b31443ef58f148300cbc4',
];
function frame(n: number, change: Record<number, string> = {}): ArrayBuffer {
  const meta = Object.assign([1,'offline','NSE_EQ:900001','1','test','0','0.05',String(n+1),String(n),
    String(1766547900000000000n + BigInt(n)), n ? 'delta' : 'key'], change);
  const bytes = Buffer.from(JSON.stringify(meta));
  const offset = Math.ceil((bytes.length + 4) / 8) * 8;
  const raw = Buffer.from(payloads[n], 'hex');
  const data = new ArrayBuffer(offset + raw.length);
  new DataView(data).setUint32(0, bytes.length, true);
  new Uint8Array(data).set(bytes, 4);
  new Uint8Array(data).set(raw, offset);
  return data;
}
test('Python key, chained deltas, deletion, no-op and exact nanoseconds', () => {
  const d = new ReplayDecoder();
  const first = d.push(frame(0));
  assert.deepEqual(first.bids, [[100,7,2],[99.95,5,2]]);
  first.bids[1][0] = 0;
  assert.deepEqual(d.push(frame(1)).bids, [[100,8,2],[99.95,5,2]]);
  assert.deepEqual(d.push(frame(2)).asks, [[100.05,12,2]]);
  assert.deepEqual(d.push(frame(3)).bids, [[100,8,2]]);
  assert.deepEqual(d.push(frame(4)), {market:'NSE_EQ:900001',seq:'5',stamp:'1766547900000000004',bids:[[100,8,2]],asks:[[100.05,12,2]]});
});
test('fail closed on corruption, wrong stream, clock regression and sequence gaps', () => {
  const corrupt = frame(1);
  const bytes = new Uint8Array(corrupt);
  bytes[bytes.length-3] ^= 1;
  for (const bad of [frame(0), frame(2), corrupt, frame(1).slice(0,-1), frame(1,{1:'other'}),frame(1,{2:'NSE_EQ:900002'}),
    frame(1,{3:'2'}),frame(1,{4:'other'}),frame(1,{5:'1'}),frame(1,{6:'0.10'}),frame(1,{7:'3'}),frame(1,{8:'0'}),
    frame(1,{9:'1766547899999999999'}),frame(1,{9:'1766547900000000002'}),frame(1,{10:'key'})]) {
    const d = new ReplayDecoder();
    d.push(frame(0));
    assert.throws(()=>d.push(bad));
    assert.throws(()=>d.push(frame(1)),/reconnect/);
  }
});
test('requires key on first frame, accepts a fresh snapshot on reconnect', () => {
  assert.throws(()=>new ReplayDecoder().push(frame(1)));
  assert.equal(new ReplayDecoder().push(frame(0,{7:'9007199254740993'})).seq,'9007199254740993');
});
