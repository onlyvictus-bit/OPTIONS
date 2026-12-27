/** One immutable snapshot per NDJSON line. No network or provider dependencies. */
import { createInterface } from 'node:readline';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { calculateGex, readChain } from '../backend/gex.ts';

let ordinal=0;
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})) {
  const inputHash=createHash('sha256').update(line).digest('hex');
  const source={schema:'india-gex-v1',ordinal:++ordinal,inputHash};
  let result;
  try {
    result={...source,status:'RESEARCH',levels:calculateGex(readChain(line))};
  } catch(error) {
    result={...source,status:'BLOCKED',levels:null,reason:error instanceof Error?error.message:'invalid snapshot'};
    process.exitCode=1;
  }
  if(!process.stdout.write(JSON.stringify(result)+'\n')) await once(process.stdout,'drain');
}
if(!ordinal) { console.error('Expected offline NDJSON snapshots'); process.exitCode=1; }
