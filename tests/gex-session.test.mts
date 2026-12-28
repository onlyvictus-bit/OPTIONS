import {readReports,verifyExposure} from '../src/app/gex-panel.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('dated official-format synthetic master to offline 91-minute replay',()=>{
 const dir=process.env.GEX_TEST_DIR??mkdtempSync(join(tmpdir(),'gex-'));
 mkdirSync(dir,{recursive:true});
 const day='2025-12-30',later='2026-01-06';
 const at=(d:string,h:string)=>String(BigInt(Date.parse(d+'T'+h+':00+05:30'))*1000000n);
 const start=at(day,'09:15'),minute=60000000000n;
 const csv=['EXCH_ID,SEGMENT,SECURITY_ID,INSTRUMENT,SYMBOL_NAME,LOT_SIZE,TICK_SIZE,SM_EXPIRY_DATE,UNDERLYING_SYMBOL,OPTION_TYPE,STRIKE_PRICE',
 'NSE,D,999,FUTIDX,F,25,5,'+later+',DEMO,,'];
 for(const exp of [day,later])for(const strike of [990,1000,1010])for(const side of ['CE','PE'])
   csv.push(['NSE','D',csv.length,'OPTIDX','D'+csv.length,exp===day?25:50,5,exp,'DEMO',side,strike].join(','));
 const source=join(dir,'master.csv');
 writeFileSync(source,csv.join('\n'));
 const master=execFileSync('python',['-B','backend/phase1_master.py',dir,day,'--source',source]).toString().split(/\s/)[0];
 const identity={segment:'NSE_FNO',calendar:'demo',master,underlying:'DEMO'};
 const policy={volumePolicy:{kind:'session-cumulative',unit:'underlying',source:'fixture'},sequenceResets:[{previousDomain:'connection-a',domain:'connection-b',value:'1',asOf:String(BigInt(start)+minute)}],day,...identity,open:start,close:at(day,'15:30'),futureId:'999',futureEnd:at(later,'15:30'),driftExpiry:later,
   settlement:{[day]:at(day,'15:30'),[later]:at(later,'15:30')},oiUnit:'contracts',unitSource:'fixture',maxQuoteAge:'1000000000',maxOiAge:'60000000000',
   expectedMoveAnnualization:{tradingDays:252,source:'fixture annual IV'}};
 const bytes=JSON.stringify(policy),pin=createHash('sha256').update(bytes).digest('hex'),path=join(dir,'policy.json');
 writeFileSync(path,bytes);writeFileSync(join(dir,'pin.txt'),pin);
 const stamp=(i:number)=>String(BigInt(start)+BigInt(i)*minute);
 const frames=Array.from({length:91},(_,i)=>{
  const asOf=stamp(i),clock={available:asOf,observed:asOf};
  return {...identity,id:String(i),asOf,spot:{...clock,underlying:'DEMO',price:1000+i%3},
    future:{...clock,key:'NSE_FNO:999',price:1002+i%3},
    bars:i<15?[]:[0,5,10].map(m=>({start:stamp(m),available:stamp(m+5),high:1005,low:995,close:1001})),
    quotes:csv.slice(2).map((_,j)=>({...clock,key:'NSE_FNO:'+(j+2),revision:1,oiObserved:asOf,
      oi:String(100+j*5+i),volumeObserved:asOf,volume:String(100+i),iv:.2+i/10000,bid:10+i,ask:10.1+i}))};
 });
 const input=frames.map(f=>JSON.stringify(f)).join('\n');
 writeFileSync(join(dir,'session.ndjson'),input);
 const run=(data:string,hash=pin)=>spawnSync(process.execPath,['scripts/gex-session.mts',dir,path,hash],{input:data,encoding:'utf8',maxBuffer:16<<20});
 const a=run(input);assert.equal(a.status,0,a.stderr+a.stdout.slice(0,240));
 assert.equal(run(input).stdout,a.stdout);
 writeFileSync(join(dir,'report.ndjson'),a.stdout);
 const rows=a.stdout.trim().split('\n').map(s=>JSON.parse(s)),r=rows[90].metrics;
 // Independent NormalDist and central-difference regression values at session open.
 const report=readReports(a.stdout)[0];
 verifyExposure(report);
 for(const field of ['net','gross','nearestZeroGamma','callWall','putWall','maxPain','strike','flip']){
   const changed=structuredClone(report);
   const l=changed.levels!;
   if(field==='maxPain')l.expiries[0].maxPain.levels[0]+=1;
   else if(field==='strike')l.strikes[0].CE+=1e5;
   else if(field==='flip')l.flips.push(l.spot);
   else if(field==='net'||field==='gross'||field==='nearestZeroGamma'||field==='callWall'||field==='putWall')l[field]=(l[field]??0)+100;
   assert.throws(()=>verifyExposure(changed),/disagrees/,field);
 }
 const first=rows[0].metrics;
 assert.ok(Math.abs(first.charmUnitsPerDay+347.526424)<.0001);
 assert.ok(Math.abs(first.vannaUnitsPerIV-3309.503303)<.0001);
 assert.ok(Math.abs(first.dexINR+1043862.486586)<.0001);
 assert.equal(rows.length,91);assert.equal(rows[14].metrics.orbHigh,null);
 assert.equal(r.orbHigh,1005);assert.equal(r.orbLow,995);
 assert.equal(r.expectedUpper,1050.1);assert.equal(r.expectedLower,949.9);
 assert.equal(r.coveragePct,100);assert.equal(r.oiWeightedCoveragePct,100);assert.equal(r.gexWeightedCoveragePct,100);
 assert.equal(first.positionModes.oi.status,'AVAILABLE');
 assert.equal(first.positionModes.oiPlusVolume.status,'UNAVAILABLE');
 assert.equal(r.positionModes.oiPlusVolume.status,'AVAILABLE');
 assert.ok(r.positionModes.oiPlusVolume.exposure.gross>r.positionModes.oi.exposure.gross);
 assert.equal(r.options.length,12);assert.equal(r.options[0].settlement,policy.settlement[day]);
 assert.equal(r.options[0].tick,.05);assert.ok(r.options[0].vega>0);assert.ok(r.options[0].theta<0);
 assert.equal(r.validUntil,String(BigInt(rows[90].asOf)+1000000000n));
 assert.ok(r.expectedMoveIv>0);assert.ok(r.orbPctExpectedMove>0);
 assert.equal(r.basis,2);assert.ok(Math.abs(r.driftVolPoints-.9)<1e-8);
 assert.equal(r.history[2].net,rows[30].levels.net);
 assert.ok(Math.abs(Object.values<number>(r.attribution).reduce((a,b)=>a+b,0)-(rows[90].levels.net-rows[89].levels.net))<1e-7);
 assert.equal(run(input,'wrong').status,1);
 const gap=run([frames[0],{...frames[1],quotes:frames[1].quotes.slice(1)},frames[2]].map(v=>JSON.stringify(v)).join('\n'));
 const recovered=gap.stdout.trim().split('\n').map(v=>JSON.parse(v));
 assert.deepEqual(recovered.map(r=>r.status),['RESEARCH','BLOCKED','RESEARCH']);
 assert.equal(recovered[2].metrics.flowProxy,null);
 assert.deepEqual(recovered[0],rows[0]);
 const reset=structuredClone(frames[1]);
 reset.quotes[0].volume='0';
 const interval=run([frames[0],reset].map(v=>JSON.stringify(v)).join('\n'));
 assert.equal(JSON.parse(interval.stdout.trim().split('\n')[1]).metrics.flowProxy,null);
 const changed=structuredClone(frames[2]);changed.quotes[0].volume='10';
 const gaps=run([frames[0],reset,changed].map(v=>JSON.stringify(v)).join('\n')).stdout.trim().split('\n').map(v=>JSON.parse(v));
 assert.equal(gaps[2].metrics.volumeMode,null,'counter reset cannot recover today total merely by increasing');
 const stale=structuredClone(frames[1]);stale.quotes[0].volumeObserved=frames[0].asOf;
 assert.equal(JSON.parse(run([frames[0],stale].map(v=>JSON.stringify(v)).join('\n')).stdout.trim().split('\n')[1]).metrics.volumeMode,null);
 const sequenced=frames.slice(0,3).map((f,i)=>({...f,sequence:{domain:'connection-a',value:String(i+1)}}));
 assert.deepEqual(run(sequenced.map(v=>JSON.stringify(v)).join('\n')).stdout.trim().split('\n').map(v=>JSON.parse(v).status),
   ['RESEARCH','RESEARCH','RESEARCH']);
 const filtered=structuredClone(sequenced.slice(0,2));
 filtered[1].sequence.value='3';
 const filteredBytes=JSON.stringify({...policy,sequenceCoverage:'filtered',filter:'CE and PE only'});
 writeFileSync(path,filteredBytes);
 const exportRows=run(filtered.map(v=>JSON.stringify(v)).join('\n'),createHash('sha256').update(filteredBytes).digest('hex')).stdout.trim().split('\n').map(v=>JSON.parse(v));
 assert.deepEqual(exportRows.map(v=>v.status),['RESEARCH','RESEARCH']);
 assert.equal(exportRows[1].metrics.sequenceCoverage,'filtered');
 writeFileSync(path,bytes);
 const deltaPolicy={...policy,sequenceCoverage:'complete',volumePolicy:{kind:'incremental',unit:'lots',source:'fixture'}};
 const deltaBytes=JSON.stringify(deltaPolicy);
 writeFileSync(path,deltaBytes);
 const deltaResult=run(sequenced.map(v=>JSON.stringify(v)).join('\n'),createHash('sha256').update(deltaBytes).digest('hex'));
 writeFileSync(path,bytes);
 assert.equal(deltaResult.status,0);
 const increments=deltaResult.stdout.trim().split('\n').map(v=>JSON.parse(v));
 assert.equal(increments[2].metrics.volumeMode['NSE_FNO:2'],String(303*25));
 const sequenceGap=structuredClone(sequenced);sequenceGap[1].sequence.value='3';sequenceGap[2].sequence.value='4';
 const missingCounter=run(sequenceGap.map(v=>JSON.stringify(v)).join('\n')).stdout.trim().split('\n').map(v=>JSON.parse(v));
 assert.deepEqual(missingCounter.map(r=>r.status),['RESEARCH','BLOCKED','BLOCKED']);
 assert.equal(missingCounter[1].reason,'sequence gap, duplicate or ambiguous reset');
 const resetDomain=structuredClone(sequenced.slice(0,2));
 Object.assign(resetDomain[1].sequence,{domain:'connection-b',value:'1',reset:{previousDomain:'connection-a',reason:'provider reconnect'}});
 assert.equal(JSON.parse(run([sequenced[0],frames[1]].map(v=>JSON.stringify(v)).join('\n')).stdout.trim().split('\n')[1]).status,'BLOCKED');
 assert.deepEqual(run(resetDomain.map(v=>JSON.stringify(v)).join('\n')).stdout.trim().split('\n').map(v=>JSON.parse(v).status),
   ['RESEARCH','RESEARCH']);
 const fabricated=structuredClone(resetDomain);fabricated[1].sequence.domain='unlisted';
 assert.equal(JSON.parse(run(fabricated.map(v=>JSON.stringify(v)).join('\n')).stdout.trim().split('\n')[1]).status,'BLOCKED');
 const closed={start:stamp(15),available:stamp(20),high:1008,low:997,close:1007};
 const withBar=(correction:Partial<typeof closed>)=>JSON.parse(run(JSON.stringify({...frames[20],completedBar:{...closed,...correction}})).stdout);
 assert.deepEqual(withBar({}).metrics.completedBar,closed);
 for(const correction of [{start:stamp(14)},{start:stamp(16)},{available:stamp(19)},{available:stamp(21)},{close:1009},{low:1008}]){
   assert.equal(withBar(correction).status,'BLOCKED');
 }
 const rejects=[{future:{...frames[0].future,key:'other'}},{quotes:frames[0].quotes.slice(1)},{master:'stale'},
   {spot:{...frames[0].spot,available:stamp(1)}},{bars:[],asOf:stamp(15),...{future:frames[15].future,spot:frames[15].spot,quotes:frames[15].quotes}}];
 for(const change of rejects){
   const bad=run(JSON.stringify({...frames[0],...change}));
   assert.equal(bad.status,1);assert.equal(JSON.parse(bad.stdout).levels,null);
 }
});



import {synchronizedDepth} from '../backend/gex-session.ts';
test('same-cut futures and CE/PE require complete pairs, provenance, prices and bounded source clocks',()=>{
 const clock={master:'m',calendar:'c',asOf:'100',open:'10',spotAt:'100',futureAt:'99',futureKey:'f',futureTick:1,maxAge:'10',maxSkew:'3'};
 const options=(['CE','PE'] as const).map(right=>({key:right,right,expiry:'2026-07-29',strike:100,tick:1,observed:'99',bid:10,ask:11}));
 const book=(market:string,received_ns=98)=>JSON.stringify({schema_version:2,source_version:2,epoch:1,ordinal:1,subindex:0,market,
  master_revision:'m',calendar_revision:'c',dataset_revision:'archive',exchange_ns:null,received_ns,source_depth:5,recorded_depth:5,
  qty_unit:'unknown',sequence_scope:'unknown',tick:'1',truncated:false,display_bids:1,display_asks:1,saved_bids:1,saved_asks:1,
  rows:[{side:'bid',px_ticks:10,qty:4,orders:1},{side:'ask',px_ticks:11,qty:8,orders:2}]});
 const lines=[book('CE'),book('PE'),book('f')];
 assert.throws(()=>synchronizedDepth([lines[0].replace('archive','different'),...lines.slice(1)],clock,options),/identity/);
 const r=synchronizedDepth(lines,clock,options);
 assert.equal(r.skewNs,'2');assert.equal(r.validUntil,'108');
 assert.deepEqual(r.books.map(b=>b.kind),['CE','PE','FUT']);
 for(const bad of [lines.slice(0,2),[lines[0],lines[0],lines[2]],...['unknown','f'].map(k=>[lines[0],lines[1],book(k,101)]),
   [lines[0],lines[1],book('f',96)],[lines[0],lines[1],book('f',89)]])
  assert.throws(()=>synchronizedDepth(bad,clock,options));
 for(const patch of [{strike:101},{expiry:'2026-09-25'},{tick:2},{bid:9},{observed:'101'}])
   assert.throws(()=>synchronizedDepth(lines,clock,[options[0],{...options[1],...patch}]));
});
