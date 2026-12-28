/** Prepare an isolated MCX market-watch capture with an explicit dated policy.
 * node scripts/gex-mcx.mts archive.json policy.json output.json
 * Output must be a new file. No network or broker access.
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {mcxArchive} from '../backend/gex-mcx.ts';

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
