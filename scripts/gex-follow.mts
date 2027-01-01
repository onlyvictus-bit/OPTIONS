// Independent Dhan relay driver. This module has no import-time network or file I/O.
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {readChain} from '../backend/gex.ts';
import type {Universe,Frame} from '../backend/gex-session.ts';
import {DatedRelay,loopbackPort,resolveRelated,subscriptions,listedSeries,
 type Feed,type Binding,type Revision,type NativeSelection,type Policy} from '../backend/gex-dhan.ts';

const segment:Record<string,number>={IDX_I:0,NSE_EQ:1,NSE_FNO:2,BSE_EQ:4,MCX_COMM:5,BSE_FNO:8};
const policy:Policy={sparseFull:true,depths:[0,5],batch:100,total:5000,scope:'unknown',skewNs:1000000000n,
 staleMs:15000,retryMs:1500,capMs:30000,chainIntervalMs:3100};
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const encode=(v:unknown)=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x);
function check(x:unknown,msg:string):asserts x{if(!x)throw Error(msg);}
function feed(key:string,tick:number,depth:0|5):Feed{
 const [name,id]=key.split(':');
 check(Object.hasOwn(segment,name)&&/^[1-9]\d*$/.test(id)&&key===name+':'+id,'Invalid master feed');
 return {name,id:Number(id),tick,key,segment:segment[name],depth};
}
export function providerBinding(u:Universe):Binding{
 const mcx=u.segment==='MCX_COMM',future=feed(u.futureKey,u.futureTick,5);
 check(['MCX_COMM','NSE_FNO','BSE_FNO'].includes(u.segment)&&future.name===u.segment&&
   Number.isSafeInteger(u.futureLot)&&u.futureLot!>0&&(!u.sequenceCoverage||u.sequenceCoverage==='unknown')&&
   !u.capture&&u.volumePolicy?.kind!=='incremental','Invalid future or unsupported sequence claim');
 const underlying=mcx?future:feed(u.spotKey!,u.spotTick!,0);
 check(mcx||underlying.name===u.segment.replace('_FNO','_EQ')||underlying.name==='IDX_I','Wrong underlying');
 const dates=Object.keys(u.settlement);
 check(dates.length&&BigInt(u.maxQuoteAge)>BigInt(dates.length-1)*3100000000n,'Chain rotation exceeds dated age budget');
 const feeds=mcx?[future]:[underlying,future];
 for(const date of dates){
   for(const leg of listedSeries(u,date,1,BigInt(u.open))){
     check(leg.key.startsWith(u.segment+':'),'Unrelated leg');
     feeds.push(feed(leg.key,leg.tick,5));
   }
 }
 check(feeds.length===u.contracts.length+(mcx?1:2)&&new Set(feeds.map(f=>f.key)).size===feeds.length,'Duplicate or missing feeds');
 subscriptions(feeds,policy);
 return {feeds,underlying,ivUnit:'percent',...(mcx?{independentMcx:true}:{})};
}

export function readProviderPlan(path:string,pin:string){
 const info=lstatSync(path);
 check(info.isFile()&&info.size<=256*1024*1024,'Invalid provider plan');
 const raw=readFileSync(path);
 check(sha(raw)===pin,'Provider plan pin mismatch');
 const p=JSON.parse(raw.toString('utf8')),port:number=p.port;
 check(p.schema==='dhan-independent-v1'&&Number.isInteger(port)&&port>=1024&&port<=65535&&
   ![8771,18108,5197,63863].includes(port)&&Array.isArray(p.revisions)&&p.revisions.length,'Invalid provider port or catalog');
 const pins=new Set<string>(),bindings=new Map<Universe,Binding>();
 const revisions:Revision[]=p.revisions.map((rev:Record<string,unknown>)=>{
   const times=['available','validFrom','validUntil'].map(k=>{
     const n=rev[k];check(typeof n==='string'&&/^[1-9]\d{0,18}$/.test(n),'Invalid revision time');return BigInt(n);
   });
   const [available,validFrom,validUntil]=times;
   check(validFrom<validUntil&&available<validUntil&&Array.isArray(rev.series)&&rev.series.length,'Invalid revision');
   const series=rev.series.map(item=>{
     check(item&&typeof item.open==='string'&&typeof item.close==='string'&&typeof item.futureEnd==='string'&&
       typeof item.futureKey==='string'&&item.open.length===19&&item.close.length===19&&BigInt(item.close)>BigInt(item.open),'Invalid dated session');
     const u:Universe={...item,contracts:readChain(JSON.stringify(item)).contracts};
     bindings.set(u,providerBinding(u));
     pins.add(sha(encode(u)));
     return u;
   });
   return {available,validFrom,validUntil,series};
 });
 return {port,revisions,pins:[...pins].sort(),bindings};
}
type Plan=ReturnType<typeof readProviderPlan>;
type Source=NativeSelection&{generation:number};
const invalidate='{"kind":"invalidate"}';
async function chartSource():Promise<Source>{
 const response=await fetch('http://127.0.0.1:18108/source',{redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(1500)});
 check(response.ok,'Chart host unavailable');
 const {fresh,instrument,epoch,generation,passive_map,options_mode}=await response.json();
 check(passive_map&&options_mode==='independent','Independent chart host required');
 return {fresh,instrument,epoch,generation};
}
async function opening(port:number,u:Universe,b:Binding):Promise<Frame['bars']>{
 const {id:UnderlyingScrip,name:UnderlyingSeg}=b.underlying;
 const body={UnderlyingScrip,UnderlyingSeg,day:u.day,open:u.open};
 const response=await fetch('http://127.0.0.1:'+port+'/p0f/opening',{method:'POST',body:JSON.stringify(body),
   headers:{'Content-Type':'application/json'},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(7000)});
 check(response.ok,'Opening candles unavailable');
 const {request,bars}=await response.json();
 check(Object.entries(body).every(([k,v])=>request?.[k]===v)&&Array.isArray(bars)&&bars.length===3,'Opening candle mismatch');
 return bars;
}
// One ordered producer. Re-read the selection after asynchronous network work.
// Stop/revoke on source loss rather than retaining a previous session.
export async function* followChart(plan:Plan,read=chartSource,clock=()=>BigInt(Date.now())*1000000n,signal?:AbortSignal){
 let active=true,state:Source={fresh:false,generation:0},key='',published=false,reason='';
 const stop=()=>{active=false;};
 if(!signal){process.once('SIGINT',stop);process.once('SIGTERM',stop);}
 const relay=new DatedRelay({catalog:()=>plan.revisions,follow:()=>state,bind:u=>plan.bindings.get(u)!,
    policy,port:loopbackPort(plan.port,()=>active&&!signal?.aborted,7000,clock)},true);
 let bars:Frame['bars']=[],nextOpening=0;
 try{
   while(active&&!signal?.aborted){
     try{
       const current=await read(),at=clock();
       check(current.fresh&&Number.isSafeInteger(current.epoch)&&Number.isSafeInteger(current.generation)&&current.generation>0,'Chart source stale or generation unavailable');
       const {current:u,revision}=resolveRelated(plan.revisions,current,at);
       const identity=encode([current,revision.validFrom,revision.available,u.futureKey]);
       if(identity!==key){
         key=identity;bars=[];nextOpening=0;
         if(published){published=false;yield invalidate;}
       }
       state=current;
       await relay.poll(at);
       if(relay.state==='locked')throw Error('Authorization locked');
       if(relay.state==='streaming'&&u.segment!=='MCX_COMM'&&!bars.length&&at>=BigInt(u.open)+900000000000n){
         check(Date.now()>=nextOpening,'Waiting for opening candles');
         nextOpening=Date.now()+5000;
         bars=await opening(plan.port,u,plan.bindings.get(u)!);
       }
       check(encode(await read())===encode(current),'Selection changed');
       const now=clock();
       check(resolveRelated(plan.revisions,current,now).current===u,'Master changed during read');
       await relay.poll(now,false);
       const line=await relay.publish({asOf:String(now),id:'dhan-'+now,bars},undefined,current);
       if(!active||signal?.aborted)break;
       if(reason)console.error('Publishing',u.segment,u.underlying);
       reason='';published=true;yield line;
     }catch(e){
       const message=e instanceof Error?e.message:'Input unavailable';
       if(message!==reason){console.error('Waiting:',message.slice(0,140));reason=message;}
       if(published){published=false;yield invalidate;}
       if(relay.state==='locked')break;
       // Preserve subscription and the existing reconnect backoff during warm-up.
       const latest=await read().catch(()=>undefined);
       if(!latest?.fresh||encode(latest)!==encode(state)||!key){
         state={fresh:false,generation:0};key='';
         await relay.poll(clock(),false).catch(()=>{});
       }
     }
     await wait(500);
   }
 }finally{
   active=false;relay.stop();
   if(!signal){process.off('SIGINT',stop);process.off('SIGTERM',stop);}
 }
}