/** Offline replay qualification. No provider or filesystem input. */
import {strict as assert} from 'node:assert';
import {crc32,deflateRawSync,inflateRawSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {closeSync,openSync,readSync,writeSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {ColumnDecoder} from '../src/shared/phase26.ts';
import {OfflineReplayRuntime} from '../src/app/browser/phase26-feed.ts';
import {touchFlow,asOfIndex} from '../src/app/gex-cockpit-model.ts';

const directory=process.argv[2];
if(!directory)throw Error('Provide an existing scratch directory');
const count=1_000_000,size=256,epoch=1766547900000000000n,seed=917315;
const decoder=new ColumnDecoder(true),runtime=new OfflineReplayRuntime();
const h={version:2,run:'scale',instrument:'NSE_FNO:900003',epoch:'1',ordinal:'',subindex:0,revision:1,
 received_ns:'',elapsed_ns:'',receipt_precision_ns:'1',first_seq:'',last_seq:'',sequence_scope:'connection',source:'synthetic',
 time_basis:'receipt',channel:'book',exchange_ns:null,watermark_ns:null,adapter_revision:'fixture',feature_revision:'1',dataset_revision:'scale',
 session:{phase:'continuous',master_revision:'m',calendar_revision:'cal',trading_date:'2025-12-24'}};
const c={segment:'NSE_FNO',native_id:'900003',source_depth:200,lot:'50',qty_unit:'unknown',tick_num:'1',tick_den:'20',
 trading_date:'2025-12-24',master:'m',calendar:'cal'};
const id=['offline',h.instrument,'1','scale','0','0.05'];
const hash=createHash('sha256'),start=performance.now(),memory:number[]=[];
let state=seed;
const targets=Array.from({length:1000},()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;
 return epoch+BigInt(state%500000)*1000000n+BigInt(state%1000000);});
const queries=targets.slice().sort((a,b)=>Number(a-b)),answers=new Map<bigint,string>();
const index:{first:string;offset:number;length:number;crc:number}[]=[],times:string[]=[];
const file=join(directory,'replay-'+randomUUID()+'.tmp'),fd=openSync(file,'wx+');
let offset=0,done=0,previous='',page:string[]=[];
// Save the pre-block analytical state. The independent streaming oracle uses
// integer ticks, while random reads rebuild touch OFI from decoded columns.
type Touch={time:number;bids:[number,number][];asks:[number,number][]};
const checkpoints:{volume:bigint;ofi:number;prev?:Touch}[]=[],expected=new Map<bigint,number>();
// Accumulated displayed bid minus ask quantity across all levels. Never trade volume.
const balances=new Map<bigint,bigint>();
let balance=0n;
let prev:Touch|undefined,ofi=0,reference=0;
function top(a:number[],n:number,t:number):Touch{
 return {time:t,bids:[[a[0],a[1]]],asks:[[a[n*3],a[n*3+1]]]};
}
const depths:Record<string,number>={};
try{
 for(let i=0;i<count;i++){
  const seq=String(i+1),stamp=epoch+BigInt(i>>1)*1000000n;
  // Streaming oracle consumes the original generated prices, not decoded seek output.
  while(done<queries.length&&queries[done]<stamp){balances.set(queries[done],balance);expected.set(queries[done],reference);answers.set(queries[done++],previous);}
  h.ordinal=String(9007199254740993n+BigInt(i));h.subindex=i%2;h.first_seq=h.last_seq=seq;h.received_ns=String(stamp);h.elapsed_ns=String(stamp-epoch);
  const depth=i%100===0?200:i%10===0?5:20,n=depth*2,mid=500000+(i%97);
  depths[depth]=(depths[depth]??0)+1;
  const meta=Buffer.from(JSON.stringify([1,h,c,id,seq,h.ordinal,String(h.subindex),n,depth,n*20,[['px_ticks',0,n*8],['qty',n*8,n*8],['orders',n*16,n*4]]]));
  const base=Math.ceil((meta.length+4)/8)*8,data=new ArrayBuffer(base+20*n+4),b=Buffer.from(data);
  b.writeUInt32LE(meta.length);b.set(meta,4);
  const values:number[]=[];
  for(let j=0;j<n;j++){
   const tick=mid+(j<depth?-j:j-depth+1),qty=(17*i+j)%10000+1,orders=(j+i)%8;
   b.writeUInt32LE(tick,base+j*8);b.writeUInt32LE(qty,base+8*n+j*8);b.writeUInt32LE(orders,base+16*n+j*4);
   values.push(tick/20,qty,orders);
  }
  b.writeUInt32LE(crc32(b.subarray(base,-4),crc32(meta)),b.length-4);
  hash.update(b);
  const r=decoder.push(data);runtime.accept(r);
  const identity=[seq,h.received_ns,h.ordinal,String(i%2),seq,h.instrument];
  previous=JSON.stringify([...identity,...values]);
  const line=JSON.stringify([r.seq,r.stamp,r.provenance?.archiveOrdinal,r.provenance?.bookSubindex,r.provenance?.sourceSeq,r.market,...r.columns!.bids,...r.columns!.asks]);
  assert.equal(line,previous);
  if(!page.length){times.push(r.stamp);checkpoints.push({volume:balance,ofi,prev});}
  const book=top(values,depth,i);
  if(prev){
   ofi+=touchFlow([prev,book],[])!.ofi;
   const priorDepth=(i-1)%100===0?200:(i-1)%10===0?5:20;
   reference+=i%97===0?-((i-1)*17%10000+1)-((i*17+depth)%10000+1):
     (i*17%10000+1)+(((i-1)*17+priorDepth)%10000+1);
  }
  // Independent generator reference, without relying on decoder state.
  let change=0;
  for(let j=0;j<depth;j++)change+=(17*i+j)%10000-(17*i+j+depth)%10000;
  balance+=BigInt(change);
  prev=book;
  assert.equal(ofi,reference);
  page.push(line);
  if(page.length===size||i===count-1){
   const buf=deflateRawSync(page.join('\n'),{level:1});
   index.push({first:times.at(-1)!,offset,length:buf.length,crc:crc32(buf)});
   assert.equal(writeSync(fd,buf),buf.length);offset+=buf.length;page=[];
  }
  if((i+1)%100000===0){memory.push(process.memoryUsage().rss);console.log(i+1,memory.at(-1));}
 }
 while(done<queries.length){balances.set(queries[done],balance);expected.set(queries[done],reference);answers.set(queries[done++],previous);}
 const decoded=performance.now();
 for(const target of targets){
  const block=asOfIndex(times,String(target)),entry=index[block],buf=Buffer.alloc(entry.length);
  assert.equal(readSync(fd,buf,0,entry.length,entry.offset),entry.length);assert.equal(crc32(buf),entry.crc);
  const lines=inflateRawSync(buf).toString().split('\n');
  const pos=asOfIndex(lines.map(l=>l.split('"',5)[3]),String(target));
  assert.equal(lines[pos],answers.get(target));
  let {prev,ofi,volume}=checkpoints[block];
  for(let j=0;j<=pos;j++){
    const decoded=JSON.parse(lines[j]).slice(6) as number[];
    let change=0;
    for(let k=1;k<decoded.length/2;k+=3)change+=decoded[k]-decoded[k+decoded.length/2];
    volume+=BigInt(change);
    const current=top(decoded,decoded.length/6,block*size+j);
    if(prev)ofi+=touchFlow([prev,current],[])!.ofi;
    prev=current;
  }
  assert.equal(ofi,expected.get(target));assert.equal(volume,balances.get(target));
 }
 console.log(JSON.stringify({count,depths,seed,finalOFI:ofi,displayBalance:String(balance),balanceChecks:balances.size,reconstructedOFI:expected.size,seeks:targets.length,unique:answers.size,blocks:index.length,bytes:offset,
  decodeAndWriteMs:decoded-start,seekMs:performance.now()-decoded,rss:memory,peakKiB:process.resourceUsage().maxRSS,sha256:hash.digest('hex')}));
}finally{closeSync(fd);unlinkSync(file);}

