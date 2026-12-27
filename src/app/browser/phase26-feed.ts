import { ColumnDecoder, ReplayDecoder, type Provenance, type ReplayBook } from '../../shared/phase26.ts';
import { OfflineAdapterSupervisor, type AdapterCapabilities } from '../../../backend/phase2/phase3-adapters.ts';
import type { Instrument } from '../../../backend/phase2/contract-v2.ts';

type Recovery={reason:string;ranges:[string,string][]};
function recovery(text:string):Recovery{
  if(text.length>8192)throw Error('Oversized recovery');
  const v=JSON.parse(text);
  if(v?.kind!=='ResyncRequired'||typeof v.reason!=='string'||!/^[A-Za-z ]{1,80}$/.test(v.reason)||
     !Array.isArray(v.ranges)||v.ranges.length>128)throw Error('Invalid recovery');
  let last=0n;
  for(const pair of v.ranges){
    if(!Array.isArray(pair)||pair.length!==2||!pair.every(x=>typeof x==='string'&&/^[1-9][0-9]{0,19}$/.test(x))||
      BigInt(pair[0])<=last||BigInt(pair[1])<BigInt(pair[0])||BigInt(pair[1])>=1n<<64n)throw Error('Invalid range');
    last=BigInt(pair[1]);
  }
  return {reason:v.reason,ranges:v.ranges};
}
export type BinaryMessage = { supervised?:boolean; contract?:Record<string,unknown>; dataset?:string; provenance?:Provenance; identity:string; seq:string; stamp:string; market:string; bids:Float64Array; asks:Float64Array } | {status:'complete'|'held';recovery?:Recovery};
const worker = globalThis as unknown as {postMessage(value:BinaryMessage, transfer:Transferable[]):void};
export type ReplayTransport=false|'columns'|'bundle';

function positiveInteger(value:unknown,label:string):bigint{
  if(typeof value!=='string'||!/^[1-9][0-9]{0,19}$/.test(value))throw Error('Invalid '+label);
  const n=BigInt(value);
  if(n>=1n<<64n)throw Error('Invalid '+label);
  return n;
}
function sourceDepth(contract:Record<string,unknown>):5|20|200{
  const depth=contract.source_depth;
  if(depth===5||depth===20||depth===200)return depth;
  throw Error('Unsupported source depth');
}
function instrumentFor(book:ReplayBook):Instrument{
  const c=book.contract;
  if(!c)throw Error('Missing initial typed contract');
  const [segment,nativeId,...rest]=book.market.split(':');
  if(!segment||!nativeId||rest.length)throw Error('Invalid market');
  return {key:book.market,venue:'offline',segment,native_id:nativeId,revision:book.revision??0,currency:'INR',
    tick_num:positiveInteger(c.tick_num,'tick numerator'),tick_den:positiveInteger(c.tick_den,'tick denominator'),
    qty_num:1n,qty_den:1n,qty_unit:'unknown',unit_source:null,lot_quanta:positiveInteger(c.lot,'lot'),
    multiplier_num:1n,multiplier_den:1n,valuation:'linear',session_calendar:String(c.calendar),expiry_ns:null};
}

/** The typed local-only replay owns one validated book subscription. */
export class OfflineReplayRuntime {
  #supervisor:OfflineAdapterSupervisor<ReplayBook>|undefined;
  #handle:string|undefined;
  accept(book:ReplayBook):void{
    if(!this.#supervisor){
      const source=book.provenance?.sourceSeq;
      const capabilities:AdapterCapabilities={channels:['book'],models:['MBP'],depths:[sourceDepth(book.contract??{})],
        orders:false,tradeTape:false,sequence:source===null?'unknown':'connection',unit:'unknown',recovery:'none',maxSubscriptions:1};
      this.#supervisor=new OfflineAdapterSupervisor(instrumentFor(book),capabilities);
      this.#handle=this.#supervisor.subscribe({channel:'book',model:'MBP',depth:capabilities.depths[0]!});
    }
    const source=book.provenance?.sourceSeq;
    if(source===undefined)throw Error('Missing provenance');
    const sequence=source===null?null:BigInt(source);
    const outcome=this.#supervisor.ingest(this.#handle!,{first:sequence,last:sequence,value:book},book.seq==='1');
    if(outcome.kind!=='accepted')throw Error('Typed replay sequence '+outcome.kind);
  }
  stop():void{this.#supervisor?.stop();}
}

export function offlineFeed(speed:unknown, saved:unknown, transport:ReplayTransport=false): (ack:unknown)=>void {
  if(location.hostname!=='127.0.0.1'||location.protocol!=='http:'||
      typeof speed!=='string'||!/^([1-9]|10)$/.test(speed)||typeof saved!=='boolean')throw Error('Invalid replay origin or rate');
  if(transport==='columns'&&saved)throw Error("Full columns unavailable for saved depth");
  if(transport==='bundle'&&!saved)throw Error('Bundle replay requires saved depth');
  const path=transport==='columns'?'/api/v3/ws/columns':transport==='bundle'?'/api/v3/ws/bundle':saved?'/api/v3/ws/saved':'/api/v3/ws';
  const socket=new WebSocket('ws://'+location.host+path+'?speed='+speed);
  const decoder=transport?new ColumnDecoder(true):new ReplayDecoder();
  const runtime=transport?new OfflineReplayRuntime():undefined;
  socket.binaryType='arraybuffer';
  let waiting='',failed=false;
  const fail=(detail?:Recovery)=>{if(!failed){failed=true;runtime?.stop();worker.postMessage({status:'held',...(detail?{recovery:detail}:{})},[]);socket.close();}};
  socket.onerror=()=>fail();
  socket.onclose=e=>{
    if(e.code===1000&&!failed&&!waiting)worker.postMessage({status:'complete'},[]);
    else fail();
  };
  socket.onmessage=e=>{
    try{
      if(!failed&&typeof e.data==='string'){fail(recovery(e.data));return;}
      if(waiting||failed||!(e.data instanceof ArrayBuffer))throw Error('Discontinuity');
      const book=decoder.push(e.data);
      runtime?.accept(book);
      const {market,stamp,seq,bids,asks,provenance,dataset,contract}=book;
      const pack=(rows:typeof bids)=>{
        const data=new Float64Array(rows.length*3);
        rows.forEach((r,i)=>data.set(r,3*i));
        return data;
      };
      const b=book.columns?.bids??pack(bids),a=book.columns?.asks??pack(asks);
      waiting=seq;
      worker.postMessage({supervised:!!runtime,identity:decoder.identity,...(contract?{contract}:{}),...(dataset?{dataset}:{}),...(provenance?{provenance}:{}),market,seq,stamp,bids:b,asks:a},[b.buffer,a.buffer]);
    }catch{fail();}
  };
  return ack=>{
    if(!waiting||ack!==waiting||socket.readyState!==WebSocket.OPEN){fail();return;}
    socket.send(waiting); waiting='';
  };
}
