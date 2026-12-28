import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {Session,type Universe,type Frame} from '../backend/gex-session.ts';
import {readChain} from '../backend/gex.ts';

const sha=(b:string|Buffer)=>createHash('sha256').update(b).digest('hex');
const [root,path,pin]=process.argv.slice(2);
const bytes=readFileSync(path);
if(sha(bytes)!==pin)throw Error('policy pin mismatch');
const p=JSON.parse(bytes.toString('utf8'));
// Reuse the existing CSV interpretation, calendar and tick conversions.
// One local Python invocation per session, never per quote.
const loader=String.raw`
import sys,json
from phase1_master import load_master,session_at,IST
from phase3_contract import binding
from datetime import datetime
p=json.load(sys.stdin)
m=load_master(sys.argv[1],p['day'],p['master'])
seg=p['segment']
def instant(s):
    if not isinstance(s,str) or not s.isdigit():raise ValueError('clock')
    return datetime.fromtimestamp(int(s)//1000000000,IST)
def time(s):return instant(s).strftime('%H:%M')
if any(instant(p[k]).date().isoformat()!=m.trading_date or int(p[k])%60000000000 for k in ('open','close')):raise ValueError('calendar date')
calendar={p['day']:{seg:[['CONTINUOUS',time(p['open']),time(p['close'])]]}}
if not session_at(instant(p['open']),seg,calendar)['continuous']:raise ValueError('not open')
if seg not in ('NSE_FNO','BSE_FNO') or not p['calendar'] or not p['master']:raise ValueError('identity')
rows=[r for r in m.instruments.values() if r['exchange_segment']==seg and r['underlying']==p['underlying']]
future=m.lookup(seg,p['futureId'])
if future not in rows or future['instrument'] not in ('FUTSTK','FUTIDX') or future['expiry']!=instant(p['futureEnd']).date().isoformat():raise ValueError('future identity')
legs=[binding(r,5,p['calendar']) for r in rows if r['instrument']=='OPT'+future['instrument'][3:] and r['expiry'] in p['settlement']]
if not legs or set(p['settlement'])!={l['expiry'] for l in legs}:raise ValueError('missing series')
if p.get('driftExpiry') and (p['driftExpiry'] not in p['settlement'] or p['driftExpiry']<=p['day']):raise ValueError('drift tenor')
print(json.dumps(dict(legs=legs,futureTick=float(future['tick_size']),futureKey=seg+':'+future['security_id'])))
`;
type Leg={segment:string;native_id:string;tick_num:number;tick_den:number;lot:number;code:string;right:string;expiry:string;strike:string};
const m:{legs:Leg[];futureKey:string;futureTick:number}=JSON.parse(execFileSync('python',
  ['-B','-c',loader,resolve(root)],{cwd:fileURLToPath(new URL('../backend/',import.meta.url)),input:bytes,maxBuffer:64<<20}).toString());
const contracts=m.legs.map(l=>{
  if(![l.tick_num,l.tick_den,l.lot].every(Number.isSafeInteger))throw Error('unsafe master precision');
  const key=l.segment+':'+l.native_id;
  return {instrument:{key,segment:l.segment,native_id:l.native_id,venue:'Dhan',revision:1,currency:'INR',
    tick_num:String(l.tick_num),tick_den:String(l.tick_den),qty_num:'1',qty_den:'1',qty_unit:'unknown',unit_source:null,
    lot_quanta:String(l.lot),multiplier_num:'1',multiplier_den:'1',valuation:'linear',session_calendar:p.calendar,expiry_ns:null},
    extension:{key,revision:1,underlying:p.underlying,master:p.master,calendar:p.calendar,trading_date:p.day,
      kind:'option',code:l.code,expiry:l.expiry,strike:l.strike,right:l.right}};
});
const u:Universe={...p,contracts:readChain(JSON.stringify({contracts})).contracts,futureKey:m.futureKey,futureTick:m.futureTick};
const session=new Session(u);
let ordinal=0;
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  const source={schema:'india-session-v1',policyHash:pin,ordinal:++ordinal,inputHash:sha(line),underlying:p.underlying,asOf:'0'};
  let result;
  try{
    const f:Frame=JSON.parse(line);
    if(typeof f.asOf==='string'&&/^\d{1,19}$/.test(f.asOf))source.asOf=f.asOf;
    if(f.master!==u.master||f.calendar!==u.calendar||f.segment!==u.segment)throw Error('frame identity');
    result={...source,status:'RESEARCH',...session.push(f)};
  }catch(e){
    session.breakContinuity();
    result={...source,status:'BLOCKED',levels:null,reason:e instanceof Error?e.message:'bad frame'};
    process.exitCode=1;
  }
  if(!process.stdout.write(JSON.stringify(result)+'\n'))await once(process.stdout,'drain');
}
if(!ordinal)throw Error('empty stream');
