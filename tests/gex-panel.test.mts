import {test} from 'node:test';
import assert from 'node:assert/strict';
import {atCursor, type GexCursor} from '../src/app/gex-panel.ts';

test('GEX seeks only to available, matching, still valid premium snapshots',()=>{
  const contract={segment:'NSE_FNO',underlying:'X',native_id:'5',right:'PE',strike:'355',expiry:'2027-02-01',
    master:'h',calendar:'c',tick_num:1,tick_den:20,lot:32};
  const capture='a'.repeat(64);
  const cursor:GexCursor={contract,stamp:'106',capture};
  const leg={key:'NSE_FNO:5',strike:355,right:'PE' as const,lot:32,tick:.05,expiry:contract.expiry};
  const levels={segment:'NSE_FNO',underlying:'X',master:'h',calendar:'c'};
  const row={asOf:'100',levels,metrics:{validUntil:'108',options:[leg],capture,sequenceCoverage:'complete' as const}};
  const rows=[row,{...row,asOf:'110',metrics:{...row.metrics,validUntil:'118'}}];
  assert.equal(atCursor(rows,cursor),0);
  assert.equal(atCursor(rows,{...cursor,stamp:'110'}),1);
  assert.equal(atCursor(rows,cursor),0);
  assert.throws(()=>atCursor(rows,{...cursor,capture:'b'.repeat(64)}));
  assert.throws(()=>atCursor([{...row,metrics:{...row.metrics,sequenceCoverage:'unknown'}}],cursor));
  for(const stamp of ['99','109','119'])assert.throws(()=>atCursor(rows,{...cursor,stamp}));
  for(const name of Object.keys(contract))assert.throws(()=>atCursor(rows,{...cursor,contract:{...contract,[name]:'wrong'}}));
  assert.throws(()=>atCursor([row,{asOf:'101',levels:null}],cursor));
});
import {readReports} from '../src/app/gex-panel.ts';
test('a file cannot change capture, coverage or future identity halfway through',()=>{
 const row=(ordinal:number)=>({schema:'india-session-v1',ordinal,asOf:String(100+ordinal),inputHash:'a'.repeat(64),policyHash:'b'.repeat(64),
  status:'RESEARCH',underlying:'IND',levels:{segment:'NSE_FNO',master:'m',calendar:'c',underlying:'IND',guidance:false,asOf:String(100+ordinal),
  spot:100,net:1,gross:2,flips:[],strikes:[{strike:100,CE:1.5,PE:-.5}],expiries:[{strikes:[]}]},
  metrics:{history:[],coveragePct:100,sequenceCoverage:'complete',sequence:{domain:'one',value:String(ordinal)},capture:'c'.repeat(64),futureKey:'NSE_FNO:1'}});
 const parse=(change:object)=>readReports([row(1),{...row(2),metrics:{...row(2).metrics,...change}}].map(v=>JSON.stringify(v)).join('\n'));
 assert.equal(parse({}).length,2);
 for(const v of [{capture:'d'.repeat(64)},{futureKey:'NSE_FNO:2'},{sequenceCoverage:'unknown'},
   {sequence:{domain:'one',value:'2',reset:{previousDomain:'one',reason:'invalid'}}}])assert.throws(()=>parse(v));
});
test('import rejects fabricated option quantities, invalid greeks, quotes and stale observations',()=>{
 const option={key:'NSE_FNO:2',expiry:'2026-01-01',settlement:'500',observed:'99',strike:100,iv:.2,tick:.05,lot:50,right:'CE',
  units:100,delta:.5,gamma:.01,theta:-1,vega:2,bid:1,ask:1.05};
 const parse=(change:object)=>readReports(JSON.stringify({schema:'india-session-v1',ordinal:1,asOf:'100',inputHash:'a'.repeat(64),policyHash:'b'.repeat(64),
  status:'RESEARCH',underlying:'IND',levels:{segment:'NSE_FNO',master:'m',calendar:'c',underlying:'IND',guidance:false,asOf:'100',contractCount:1,
  spot:100,net:1,gross:1,flips:[],strikes:[{strike:100,CE:1,PE:0}],expiries:[{expiry:option.expiry,strikes:[]}]},
  metrics:{options:[{...option,...change}],history:[],validUntil:'101',maxQuoteAgeNs:'2',coveragePct:100,sequenceCoverage:'unknown'}}));
 assert.equal(parse({}).length,1);
 assert.equal(parse({bid:null,ask:null}).length,1);
 for(const v of [{units:-1},{units:1.5},{gamma:-1},{vega:null},{delta:-.1},{bid:1.05},{ask:1.03},{ask:null},{observed:'97'},{expiry:'2025-12-25'}])
  assert.throws(()=>parse(v),JSON.stringify(v));
});
