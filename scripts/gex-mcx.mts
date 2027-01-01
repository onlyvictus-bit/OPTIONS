/** Prepare an isolated MCX market-watch capture with an explicit dated policy.
 * node scripts/gex-mcx.mts archive.json policy.json output.json
 * Output must be a new file. No network or broker access.
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {mcxArchive,checkLocalRecords} from '../backend/gex-mcx.ts';
import {compareDisplayedDepth} from '../backend/gex-paper.ts';

// Read-only audit modes consume explicitly supplied local copies and emit JSON to stdout.
// --depth frames.json quantity delayMs maxAgeMs
// --oi normalized-dhan.json normalized-mcx.json
// --fill normalized-execution.json   {book, fills, decision, maxAge, expected}
// --charges normalized-note.json    {audit, tariff, at, entryPaise, exitPaise}
// See compareFinalOi, compareExecution and reconcileCharges for the normalized fields.
// Clocks in normalized inputs are nanoseconds. This script cannot verify authorship.
function local(path:string){
 const data=readFileSync(path);
 return {hash:createHash('sha256').update(data).digest('hex'),input:JSON.parse(data.toString('utf8').replace(/^\uFEFF/,''))};
}
function depthWindow(path:string,quantity:number,delay:number,age:number){
 if(![quantity,delay,age].every(x=>Number.isSafeInteger(x)&&x>0))throw Error('Expected positive size, delay and age');
 const {hash,input}=local(path);
 type Leg={symbol:string;security_id:string;expiry:string;exchange_segment:string;tick_size:number};
 type Frame={mapper:{time:number;symbol:string;bids:number[][];asks:number[][]};
   map:{data:{timestamp:number;instrument:Leg;epoch:number;depth:{buy:{price:number;quantity:number}[];sell:{price:number;quantity:number}[]}}}};
 const rows:Frame[]=input.frames;
 if(!Array.isArray(rows)||!rows.length)throw Error('Missing frames');
 const ns=(ms:number)=>String(BigInt(ms)*1000000n);
 const first=rows[0].map.data,inst=first.instrument;
 let previous=0,epoch=0,sourceEpoch=first.epoch;
 const books=rows.map(({mapper,map:{data}})=>{
   const i=data.instrument,t=mapper.time;
   if(!Number.isSafeInteger(t)||t<=previous||!Number.isSafeInteger(t+delay)||data.timestamp!==t||!Number.isSafeInteger(data.epoch)||
      i.symbol!==mapper.symbol||i.exchange_segment!=='MCX_COMM'||!i.symbol||!i.expiry||
      i.symbol!==inst.symbol||i.security_id!==inst.security_id||i.expiry!==inst.expiry||i.tick_size!==inst.tick_size)
     throw Error('Inconsistent market or clock');
   if(data.epoch!==sourceEpoch||t-previous>age)epoch++;
   sourceEpoch=data.epoch;
   const side=(levels:number[][],raw:{price:number;quantity:number}[])=>{
     if(levels.length!==raw.length||levels.some(([p,q],j)=>p!==raw[j].price||q!==raw[j].quantity))
       throw Error('Mapped ladder differs from source');
     return levels;
   };
   previous=t;
   const book={key:'MCX_COMM:'+inst.security_id,tick:i.tick_size,received:ns(t),
     bids:side(mapper.bids,data.depth.buy),asks:side(mapper.asks,data.depth.sell)};
   compareDisplayedDepth(book,book,1,book.received,'0');
   return {book,t,epoch};
 });
 let j=0,unavailable=0,short=0;
 const values=[];
 for(const a of books){
   const target=a.t+delay;
   if(target>previous){unavailable++;continue;}
   while(j+1<books.length&&books[j+1].t<=target)j++;
   const b=books[j];
   if(b.epoch!==a.epoch||b.t===a.t||target-b.t>age){unavailable++;continue;}
   try{
     values.push({from:a.t,used:b.t,...compareDisplayedDepth(a.book,b.book,quantity,ns(target),ns(age))});
   }catch(e){if(!(e instanceof Error)||e.message!=='Insufficient displayed quantity')throw e;short++;}
 }
 return {hash,symbol:inst.symbol,expiry:inst.expiry,security:inst.security_id,quantity,delay,age,
    unit:'quoted points per reported quantity, simulated',frames:rows.length,unavailable,short,values};
}
function audit(args:string[]){
 const [mode,path,next,delay,age]=args;
 if(mode==='--depth')return depthWindow(path,Number(next),Number(delay),Number(age));
 const {hash,input:x}=local(path);
 if(mode==='--depth-batch')return {hash,...checkLocalRecords({...x,kind:'depth-batch'})};
 if(mode==='--estimated-flow')return {hash,...checkLocalRecords({...x,kind:'estimated-flow'})};
 if(mode==='--futures-tape')return {hash,...checkLocalRecords({...x,kind:'futures-tape'})};
 if(mode==='--flow')return {hash,...checkLocalRecords({...x,kind:'flow'})};
 if(mode==='--oi'||mode==='--depth-units'){
   const exchange=local(next);
   return {hash,exchangeHash:exchange.hash,...checkLocalRecords({kind:mode.slice(2),dhan:x,mcx:exchange.input})};
 }
 if(mode==='--fill'||mode==='--charges')return {hash,...checkLocalRecords({...x,kind:mode.slice(2)})};
 throw Error('Unknown audit mode');
}
if(process.argv[2]?.startsWith('--')){
 console.log(JSON.stringify(audit(process.argv.slice(2))));
}else{


const [source,policyFile,destination]=process.argv.slice(2);
if(!source||!policyFile||!destination)throw Error('Expected archive, dated policy and new output path');
const bytes=readFileSync(source);
const hash=createHash('sha256').update(bytes).digest('hex');
const policy=JSON.parse(readFileSync(policyFile,'utf8').replace(/^\uFEFF/,'')) as
 {sourceSha256:string;symbol:string;asOf:string;count:number};
if(hash!==policy.sourceSha256)throw Error('Source hash differs from policy');
const capture=JSON.parse(bytes.toString('utf8')) as
 {success:boolean;data:{Summary:{AsOn:string;Count:number};Data:{Symbol:string;InstrumentName:string}[]}};
const {Summary,Data}=capture.data;
if(capture.success!==true||!Array.isArray(Data)||Data.length!==Summary.Count||Summary.AsOn!==policy.asOf)
 throw Error('Capture status, clock or row count mismatch');
const rows=Data.filter(r=>r.Symbol===policy.symbol&&['OPTFUT','FUTCOM'].includes(r.InstrumentName));
const payload=JSON.stringify({policy,rows});
const result=mcxArchive(payload);
writeFileSync(destination,payload,{flag:'wx'});
console.log(JSON.stringify({hash,symbol:result.symbol,rows:rows.length,expiries:result.series.map(r=>({
 expiry:r.expiry,future:r.future,coverage:r.coverage,net:r.levels?.net??null,roots:r.levels?.flips??null
}))}));
}
