import { ReplayDecoder } from '../../shared/phase26.ts';

export type BinaryMessage = { seq:string; stamp:string; market:string; bids:Float64Array; asks:Float64Array } | {status:'complete'|'held'};
const worker = self as unknown as {postMessage(value:BinaryMessage, transfer:Transferable[]):void};
export function offlineFeed(speed:unknown, saved:unknown): (ack:unknown)=>void {
  if(location.hostname!=='127.0.0.1'||location.protocol!=='http:'||
      typeof speed!=='string'||!/^([1-9]|10)$/.test(speed)||typeof saved!=='boolean')throw Error('Invalid replay origin or rate');
  const socket=new WebSocket('ws://'+location.host+(saved?'/api/v3/ws/saved':'/api/v3/ws')+'?speed='+speed);
  const decoder=new ReplayDecoder();
  socket.binaryType='arraybuffer';
  let waiting='',failed=false;
  const fail=()=>{if(!failed){failed=true;worker.postMessage({status:'held'},[]);socket.close();}};
  socket.onerror=fail;
  socket.onclose=e=>{
    if(e.code===1000&&!failed&&!waiting)worker.postMessage({status:'complete'},[]);
    else fail();
  };
  socket.onmessage=e=>{
    try{
      if(waiting||failed||!(e.data instanceof ArrayBuffer))throw Error('Discontinuity');
      const {market,stamp,seq,bids,asks}=decoder.push(e.data);
      const pack=(rows:typeof bids)=>{
        const data=new Float64Array(rows.length*3);
        rows.forEach((r,i)=>data.set(r,3*i));
        return data;
      };
      const b=pack(bids),a=pack(asks);
      waiting=seq;
      worker.postMessage({market,seq,stamp,bids:b,asks:a},[b.buffer,a.buffer]);
    }catch{fail();}
  };
  return ack=>{
    if(!waiting||ack!==waiting||socket.readyState!==WebSocket.OPEN){fail();return;}
    socket.send(waiting); waiting='';
  };
}
