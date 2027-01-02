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
import {renameSync,writeFileSync,statSync,lstatSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {randomUUID} from 'node:crypto';


// A single trusted writer receives ChartPublisher lines on stdin. No network,
// automatic subscriptions or fallback to the replay workspace.
async function publishCash(folder:string,policy:string,linked=false,stream?:AsyncIterable<string>){
 if(!isAbsolute(folder)||!statSync(folder).isDirectory())throw Error('Expected private absolute directory');
 let allowed:unknown=[policy];
 if(policy.startsWith('catalog:')){
   const file=resolve(folder,'policies.json'),info=lstatSync(file);
   if(!info.isFile()||info.size>4194304)throw Error('Invalid policy catalog');
   const bytes=readFileSync(file);
   if(policy!=='catalog:'+sha(bytes))throw Error('Policy catalog changed');
   allowed=JSON.parse(bytes.toString('utf8'));
 }
 if(!Array.isArray(allowed)||!allowed.length||!allowed.every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x))||
    new Set(allowed).size!==allowed.length)throw Error('Expected independent policy pins');
 const pins=new Set<string>(allowed);
 const {publicationCopy}=await import('../backend/gex-dhan.ts');
 const {readReports,verifyExposure}=await import('../src/app/gex-panel.ts');
 const dst=resolve(folder,'current.gex');
 const mcx=resolve(folder,'current.mcx');
 const validate=linked?(await import('../backend/gex-mcx.ts')).checkLocalRecords:undefined;
 function replace(value:string,target=dst){
   const temp=target+'.'+randomUUID();
   writeFileSync(temp,value,{flag:'wx',mode:0o600});
   renameSync(temp,target);
 }
 let last=0n,active='';
 const sessions=new Map<string,{ordinal:number;identity:string}>();
 replace('BLOCKED');
 if(linked)replace('BLOCKED',mcx);
 try{for await(const line of stream??createInterface({input:process.stdin,crlfDelay:Infinity})){
   try{
     if(!line||line.length>128*1024*1024)throw Error('Invalid line');
     if(validate){
       const doc=JSON.parse(line);
       if(stream&&doc.kind==='invalidate'){
         replace('BLOCKED');replace('BLOCKED',mcx);active='';continue;
       }
       if(doc.kind==='depth-batch'){
         const clock=BigInt(doc.asOf)*1000000n;
         if(clock<=last||Buffer.byteLength(line)>32*1024*1024||doc.asOf<doc.batch.received_at_ms||
            doc.batch.received_at_ms<doc.chain.at)throw Error('Invalid MCX handoff');
         validate(doc);
         if(active!=='mcx')replace('BLOCKED');
         replace(sha(line)+'\n'+line,mcx);
         active='mcx';last=clock;
         continue;
       }
     }
     const r=readReports(line,'publication');
     const row=r[0];
     if(!row?.levels||row.status!=='RESEARCH')throw Error('No qualified levels');
     const m=row.metrics as typeof row.metrics&{spotKey?:string};
     if(r.length!==1||!pins.has(row.policyHash)||!row.levels||row.status!=='RESEARCH'||
        !['NSE_FNO','BSE_FNO'].includes(m.segment)||(!m.spotKey?.startsWith(m.segment.replace('_FNO','_EQ')+':')&&!m.spotKey?.startsWith('IDX_I:'))||
        !/^(?:(?:NSE|BSE)_EQ|IDX_I):[1-9]\d{0,14}$/.test(m.spotKey)||m.missingLegs!==0||!m.options?.length||
        m.expectedLegs!==m.options.length||BigInt(row.asOf)<=last||BigInt(m.validUntil)<BigInt(row.asOf))throw Error('Unlinked cash publication');
     const binding=JSON.stringify([row.underlying,m.spotKey,m.futureKey,row.levels.master,row.levels.calendar,
       m.sessionOpen,m.sessionClose,m.capture,m.expectedLegs]);
     const prior=sessions.get(row.policyHash);
     if((prior&&(row.ordinal!==prior.ordinal+1||binding!==prior.identity))||row.levels.segment!==m.segment||
        !m.futureKey.startsWith(m.segment+':')||BigInt(row.asOf)<BigInt(m.sessionOpen)||
        BigInt(m.validUntil)>=BigInt(m.sessionClose))throw Error('Cash session changed or discontinuous');
     verifyExposure(row);
     sessions.set(row.policyHash,{ordinal:row.ordinal,identity:binding});
     const {pin,body}=await publicationCopy(line);
     if(active==='mcx')replace('BLOCKED',mcx);
     replace(pin+'\n'+body);
     active='cash';
     last=BigInt(row.asOf);
   }catch{
     replace('BLOCKED');
     if(linked)replace('BLOCKED',mcx);
     throw Error('Handoff invalidated. Check policy, market, sequence and exposure.');
   }
 }
 }finally{
   if(stream){replace('BLOCKED');replace('BLOCKED',mcx);}
 }
 if(!last&&!stream)throw Error('Empty session');
}

function dated(root:string,p:Record<string,any>,linked=false,catalog?:string){
const bytes=JSON.stringify(p);
// Reuse the existing CSV interpretation, calendar and tick conversions.
// One local Python invocation per session, never per quote.
const loader=String.raw`
import sys,json
from phase1_master import load_master,session_at,IST,cash_binding
from phase3_contract import binding
from datetime import datetime
p=json.load(sys.stdin)
derived=cash_binding(sys.argv[1],p,sys.argv[2]) if len(sys.argv)>2 else {}
p.update(derived)
m=load_master(sys.argv[1],p['day'],p['master'])
seg=p['segment']
def instant(s):
    if not isinstance(s,str) or not s.isdigit():raise ValueError('clock')
    return datetime.fromtimestamp(int(s)//1000000000,IST)
def time(s):return instant(s).strftime('%H:%M')
if any(instant(p[k]).date().isoformat()!=m.trading_date or int(p[k])%60000000000 for k in ('open','close')):raise ValueError('calendar date')
calendar={p['day']:{seg:[['CONTINUOUS',time(p['open']),time(p['close'])]]}}
if not session_at(instant(p['open']),seg,calendar)['continuous']:raise ValueError('not open')
if seg not in ('NSE_FNO','BSE_FNO','MCX_COMM') or not p['calendar'] or not p['master']:raise ValueError('identity')
rows=[r for r in m.instruments.values() if r['exchange_segment']==seg and r['underlying']==p['underlying']]
future=m.lookup(seg,p['futureId'])
kinds=('FUTCOM',) if seg=='MCX_COMM' else ('FUTSTK','FUTIDX')
if future not in rows or future['instrument'] not in kinds or future['expiry']!=instant(p['futureEnd']).date().isoformat():raise ValueError('future identity')
kind='OPTFUT' if seg=='MCX_COMM' else 'OPT'+future['instrument'][3:]
if p.get('spotKey'):
    market,sid=p['spotKey'].split(':')
    if kind=='OPTSTK':
        cash=m.select(market,security_id=sid,symbol=p['underlying'],instrument='EQUITY')
        if market!=seg[:3]+'_EQ' or float(cash['tick_size'])!=p['spotTick']:raise ValueError('cash binding')
    elif kind!='OPTIDX' or market!='IDX_I' or not p.get('indexSource'):raise ValueError('pinned index required')
legs=[binding(r,5,p['calendar']) for r in rows if r['instrument']==kind and r['expiry'] in p['settlement']]
if not legs or set(p['settlement'])!={l['expiry'] for l in legs}:raise ValueError('missing series')
if p.get('driftExpiry') and (p['driftExpiry'] not in p['settlement'] or p['driftExpiry']<=p['day']):raise ValueError('drift tenor')
print(json.dumps(dict(derived=derived,legs=legs,futureLot=int(future['lot_size']),futureTick=float(future['tick_size']),futureKey=seg+':'+future['security_id'])))
`;
type Leg={segment:string;native_id:string;tick_num:number;tick_den:number;lot:number;code:string;right:string;expiry:string;strike:string};
const m:{derived:Partial<Universe>;legs:Leg[];futureKey:string;futureTick:number;futureLot:number}=JSON.parse(execFileSync('python',
  ['-B','-c',loader,resolve(root),...(catalog?[catalog]:[])],{cwd:fileURLToPath(new URL('../backend/',import.meta.url)),input:bytes,maxBuffer:64<<20}).toString());
p={...p,...m.derived};
const contracts=m.legs.map(l=>{
  if(![l.tick_num,l.tick_den,l.lot].every(Number.isSafeInteger))throw Error('unsafe master precision');
  const key=l.segment+':'+l.native_id;
  return {instrument:{key,segment:l.segment,native_id:l.native_id,venue:'Dhan',revision:1,currency:'INR',
    tick_num:String(l.tick_num),tick_den:String(l.tick_den),qty_num:'1',qty_den:'1',qty_unit:'unknown',unit_source:null,
    lot_quanta:String(l.lot),multiplier_num:'1',multiplier_den:'1',valuation:'linear',session_calendar:p.calendar,expiry_ns:null},
    extension:{key,revision:1,underlying:p.underlying,master:p.master,calendar:p.calendar,trading_date:p.day,
      kind:'option',code:l.code,expiry:l.expiry,strike:l.strike,right:l.right}};
});
const u:Universe={...(p as Universe),contracts:readChain(JSON.stringify({contracts})).contracts,futureKey:m.futureKey,futureTick:m.futureTick,futureLot:m.futureLot};
if(linked&&u.segment!=='MCX_COMM'&&(!u.spotKey||!u.spotTick))throw Error('Missing spot binding');
return u;
}


const encode=(v:unknown)=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x);
if(root==='--publish'||root==='--publish-linked'){
 const extra=process.argv.slice(5);
 if(extra.length){
   if(root!=='--publish-linked'||extra.length!==3||extra[0]!=='--follow')throw Error('Expected --follow plan.json SHA256');
   const {followChart,readProviderPlan}=await import("./gex-follow.mts");
   const plan=readProviderPlan(extra[1],extra[2]);
   if(pin!=='catalog:'+sha(JSON.stringify(plan.pins)))throw Error('Unrelated provider policies');
   await publishCash(path,pin,true,followChart(plan));
 }else await publishCash(path,pin,root==='--publish-linked');
}else if(root==='--prepare-linked'){
 // Materialize a separately approved set of session policies from the existing
 // dated CSV loader. No remote master lookup and no self-approval of revisions.
 const folder=process.argv[5];
 const bytes=readFileSync(path);
 if(sha(bytes)!==pin||!isAbsolute(folder)||!statSync(folder).isDirectory())throw Error('Manifest or directory');
 const source=JSON.parse(bytes.toString('utf8'));
 if('cashCatalog' in source&&(typeof source.cashCatalog!=='string'||!/^[0-9a-f]{64}$/.test(source.cashCatalog)))throw Error('Invalid cash catalog pin');
 const revisions=source.revisions.map((r:{series:Record<string,unknown>[]})=>({...r,
   series:r.series.map(u=>dated(source.masterRoot,u,true,u.segment==='MCX_COMM'?undefined:source.cashCatalog))}));
 const plan=encode({schema:'dhan-independent-v1',port:source.port,revisions});
 const file=resolve(folder,'provider.json');
 writeFileSync(file,plan,{flag:'wx',mode:0o600});
 const {readProviderPlan}=await import("./gex-follow.mts");
 const policies=JSON.stringify(readProviderPlan(file,sha(plan)).pins);
 writeFileSync(resolve(folder,'policies.json'),policies,{flag:'wx',mode:0o600});
 console.log('catalog:'+sha(policies),'--follow',file,sha(plan));
}else{
const bytes=readFileSync(path);
if(sha(bytes)!==pin)throw Error('policy pin mismatch');
const p=JSON.parse(bytes.toString('utf8'));
const u=dated(root,p);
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
}
