// Offline GEX paper-research records.  This module deliberately has no network,
// storage, broker, or order-routing dependency.
export type ResearchOutcome='QUALIFIED'|'SKIPPED'|'BLOCKED'|'MISSED'|'INVALIDATED'|'SIMULATED_EXIT';
export interface ResearchRecord {
  id:string; at:string; underlying:string; strategy:string; outcome:ResearchOutcome;
  right:'CE'|'PE'|null; expiry:string|null; strike:number|null; modelVersion:string;
  entryPremium:number|null; exitPremium:number|null; units:number; costs:number;
  observedExit:boolean; maximumAdverse:number|null; maximumFavorable:number|null;
  holdMinutes:number|null; reason:string; inputHash:string;
}
export interface ResearchSummary {
  total:number; realized:number; modeled:number; netPnl:number; wins:number; losses:number;
  blocked:number; invalidated:number; missed:number; averageWin:number|null;
  averageLoss:number|null; expectancy:number|null; sampleWarning:string|null;
}
const finite=(value:number,label:string)=>{if(!Number.isFinite(value))throw Error('invalid '+label);};
const ns=(value:string,label:string)=>{if(!/^[1-9]\d{0,18}$/.test(value))throw Error('invalid '+label);};

/** Summarises explicit paper outcomes without presenting modeled exits as fills. */
export function summarizeResearch(records:readonly ResearchRecord[]):ResearchSummary {
  const seen=new Set<string>();let netPnl=0,wins=0,losses=0,winTotal=0,lossTotal=0,realized=0,modeled=0,blocked=0,invalidated=0,missed=0;
  for(const row of records){
    if(!row.id||seen.has(row.id)||!row.underlying||!row.strategy||!row.modelVersion||!row.inputHash)throw Error('invalid or duplicate research identity');
    seen.add(row.id);ns(row.at,'research time');finite(row.costs,'research costs');
    if(row.costs<0||!Number.isSafeInteger(row.units)||row.units<0)throw Error('invalid research quantity or cost');
    if(row.maximumAdverse!==null)finite(row.maximumAdverse,'maximum adverse');
    if(row.maximumFavorable!==null)finite(row.maximumFavorable,'maximum favorable');
    if(row.holdMinutes!==null&&(!Number.isInteger(row.holdMinutes)||row.holdMinutes<0))throw Error('invalid research duration');
    if(row.outcome==='BLOCKED')blocked++;if(row.outcome==='INVALIDATED')invalidated++;if(row.outcome==='MISSED')missed++;
    if(row.entryPremium===null||row.exitPremium===null)continue;
    finite(row.entryPremium,'research entry');finite(row.exitPremium,'research exit');
    if(row.units<1)throw Error('missing research quantity');
    const pnl=(row.exitPremium-row.entryPremium)*row.units-row.costs;
    netPnl+=pnl;
    if(row.observedExit)realized++;else modeled++;
    if(pnl>0){wins++;winTotal+=pnl;}else if(pnl<0){losses++;lossTotal+=pnl;}
  }
  const settled=realized+modeled;
  return {total:records.length,realized,modeled,netPnl,wins,losses,blocked,invalidated,missed,
    averageWin:wins?winTotal/wins:null,averageLoss:losses?lossTotal/losses:null,
    expectancy:settled?netPnl/settled:null,sampleWarning:settled<30?'Research sample is below 30 settled scenarios. No performance inference.':null};
}

/** Groups the same strict summary by strategy without mixing opportunities. */
export function summarizeResearchStrategies(records:readonly ResearchRecord[]) {
  const grouped=new Map<string,ResearchRecord[]>();
  for(const row of records){const bucket=grouped.get(row.strategy)??[];bucket.push(row);grouped.set(row.strategy,bucket);}
  return [...grouped.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([strategy,rows])=>({strategy,...summarizeResearch(rows)}));
}

/** Fixed-policy, expanding-window evaluation. An opportunity ID is shared across
 * strategies. No training or threshold selection is performed by this function.
 * Rows require externally verified quote outcomes and explicit label horizons. */
export function walkForward(records:readonly (ResearchRecord & {end:string})[],warmup:number,width:number,requireObservationHash=false){
 if(!Number.isSafeInteger(warmup)||warmup<1||!Number.isSafeInteger(width)||width<1)throw Error('Invalid window');
 const buckets=new Map<string,Map<string,typeof records[number]>>(),strategies=new Set<string>();
 const opportunities=new Map<string,string>();
 for(const row of records){
   const prior=opportunities.get(row.inputHash);
   // A bulk archive may share a file digest. Decision evidence needs distinct snapshots.
   if(requireObservationHash&&prior!==undefined&&prior!==row.id)throw Error('Repeated input under a different opportunity');
   opportunities.set(row.inputHash,row.id);
   summarizeResearch([row]);ns(row.end,'outcome horizon');
   const group=buckets.get(row.id)??new Map<string,typeof row>();
   const base=group.values().next().value;
   if(group.has(row.strategy)||BigInt(row.end)<=BigInt(row.at)||base&&
      (base.at!==row.at||base.underlying!==row.underlying||base.inputHash!==row.inputHash))throw Error('Mismatched opportunity');
   const skipped=['BLOCKED','SKIPPED','MISSED'].includes(row.outcome);
   if(skipped?(row.entryPremium!==null||row.exitPremium!==null||row.observedExit):
     (!row.observedExit||row.entryPremium===null||row.exitPremium===null||row.entryPremium<=0||row.exitPremium<0))
      throw Error('Observed prices or explicit abstention required');
   group.set(row.strategy,row);buckets.set(row.id,group);strategies.add(row.strategy);
 }
 const names=[...strategies];
 if(names.length<2)throw Error('Baseline and comparator required');
 const ordered=[...buckets].map(([id,b])=>{
   if(b.size!==names.length)throw Error('Missing opportunity');
   const rows=names.map(n=>b.get(n)!);
   return {id,rows,at:BigInt(rows[0].at),end:rows.reduce((m,r)=>BigInt(r.end)>m?BigInt(r.end):m,0n)};
 }).sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:0);
 if(ordered.length<=warmup)throw Error('No evaluation opportunities');
 // Sweep the end times once. No future observation can mature before its own start.
 const ends=ordered.map(o=>o.end).sort((a,b)=>a<b?-1:a>b?1:0);
 let training=0;
 const results=[];
 for(let i=warmup;i<ordered.length;i+=width){
   const start=ordered[i].at,test=ordered.slice(i,i+width);
   while(training<ends.length&&ends[training]<start)training++;
   if(!training)throw Error('No mature training labels');
   const scores=names.map((strategy,j)=>{
     let net=0,peak=0,drawdown=0,profit=0,loss=0,negative=0,streak=0,settled=0,wins=0;
     for(const [k,event] of test.entries()){
       const prev=ordered[i+k-1];
       if(i+k>warmup&&prev.end>=event.at)throw Error('Overlapping test horizons');
       const r=event.rows[j];
       if(r.entryPremium===null||r.exitPremium===null)continue;
       const pnl=(r.exitPremium-r.entryPremium)*r.units-r.costs;
       settled++;net+=pnl;finite(net,'net outcome');
       peak=Math.max(peak,net);drawdown=Math.max(drawdown,peak-net);
       if(pnl>0){wins++;profit+=pnl;}
       if(pnl<0){loss-=pnl;negative++;streak=Math.max(streak,negative);}else negative=0;
     }
     return {strategy,settled,net,perOpportunity:net/test.length,drawdown,streak,
       winRate:settled?wins/settled:null,profitFactor:loss?profit/loss:null};
   });
   results.push({training,at:String(start),ids:test.map(t=>t.id),scores});
 }
 return results;
}
