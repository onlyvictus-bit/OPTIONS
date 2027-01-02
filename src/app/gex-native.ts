// The white map owns time, price, zoom and drawing. No secondary chart or price scale.
import {readReports,verifyExposure,type Report} from './gex-panel.ts';
import {compareDisplayedDepth} from '../../backend/gex-paper.ts';
import {checkLocalRecords,mcxInterval,reportedExposureUnit,commodityDepth,optionPrints,observedTrades,commodityTerms,commodityCost,depthLifetime,type orbCommodity} from '../../backend/gex-mcx.ts';
import type {readProviderBooks} from '../../backend/gex-provider-books.ts';
import {period} from './dhan-analytics.ts';
import {atmValue,synchronizedDepth} from '../../backend/gex-session.ts';
import {paperGates,depthStats,chartStudies,liveViews,studyRequest,depthReading,expiryScores,type DepthBook,type sampledRange} from './gex-cockpit-model.ts';
import {saveMarker,loadMarkers,sessionPages,sessionKey,markerReadout,markerTip,explainChange} from './gex-markers.ts';
import {priceOption,futureModelName,historyMarkers,exposureCurve,repriceSelection} from '../../backend/gex.ts';
import {extremes,atCursor,sessionArchive,encodeArchive,decodeArchive,curveProbe,heatModes as modes,type Archived} from './gex-one.ts';
import {oneDesk,type FrameDepth,type PremiumView} from './gex-desk.ts';
import {replaying} from './replay/clock.ts';

type Snapshot=ReturnType<typeof orbCommodity>;
type Series=Snapshot['series'][number]&{validTo?:number;sessionClose?:number};
const deadline=(row:Series)=>Math.min(row.received+lifetime,row.validTo??Infinity);
type Book={strike?:number;lot_size?:number|null;tick_size?:number;symbol:string;exchange_segment:string;security_id:string;expiry?:string;side?:string;at:number;epoch?:number;ltp?:number};
type Range=ReturnType<typeof sampledRange>;
type Mode=typeof modes[number];
const lifetime=60000;
const fmt=(n:number|null|undefined)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('en-US',{maximumFractionDigits:2});
type BoardSelection=Pick<Book,'symbol'|'exchange_segment'|'security_id'|'expiry'|'side'|'strike'>;
const boardLabel=(i:BoardSelection)=>[i.symbol,i.exchange_segment+':'+i.security_id,i.expiry,i.strike?fmt(i.strike):'',i.side].filter(Boolean).join(' · ');

// Host diagnostics have no contract ID. They can explain a block, never establish a match.
export function expiryWait(message:string,i?:BoardSelection,source?:unknown){
 const s=source&&typeof source==='object'&&i&&'selected' in source&&source.selected===i.symbol&&
   'segment' in source&&source.segment===i.exchange_segment?source:undefined;
 const stale=s&&'fresh' in s&&s.fresh===false;
 const missing=s&&i&&['NSE_EQ','BSE_EQ','NSE_FNO','BSE_FNO','IDX_I'].includes(i.exchange_segment)&&
   'cash_publisher' in s&&s.cash_publisher==='unconfigured';
 const replay=/replay/i.test(message);
 const book=replay?'Replay · live checks paused':stale?'Stale or unavailable · no fresh book':/Stale book|Stale ORB receipt/i.test(message)?'No current market snapshot':'Awaiting a synchronized quote';
 const chain=missing?'Cash option publisher not configured':'No usable matched chain';
 const next=replay?'Return to the current chart to check fresh data.':missing?
   'Connect the cash option publisher and wait for fresh matching quotes. Reloading alone cannot provide a chain.':
   /select a listed date/i.test(message)?'Choose a listed expiry. The board will never switch dates for you.':
   /coverage|fit|no oi|pairs/i.test(message)?'Wait for reliable CE and PE quotes, open interest and a valid fit. Low coverage can distort the levels.':
   'Wait for a fresh bid and ask for this instrument, timed at or after the matching option chain.';
 return {label:i?boardLabel(i):'Waiting for the chart selection',book,chain,next};
}

export function expiryWatch(state:string,trap:boolean,outside:boolean,room:boolean){
 if(state==='Gap'||state==='Late')return 'Wait for consecutive, on-time closes. A gap makes this break unreliable.';
 if(trap)return 'Failed or rejected break. Wait for a new close outside the range and a retest. This does not establish manipulation.';
 if(!outside)return 'Price is back inside or no longer confirms the close. Wait for another completed break.';
 if(!room)return 'Room to the wall is below 2R or unknown. Check both the close and latest price against the range midpoint.';
 return 'Check classified futures flow and executable depth. A return inside the range invalidates this break.';
}

function boardLine(host:HTMLElement,tag:string,value:string,kind=''){
 const node=document.createElement(tag);node.className=kind;node.textContent=value;host.append(node);return node;
}
function boardFacts(host:HTMLElement,items:[string,string][]){
 const grid=boardLine(host,'dl','','board-facts');
 for(const [term,value] of items){
   const cell=boardLine(grid,'div','');
   boardLine(cell,'dt',term);boardLine(cell,'dd',value);
 }
}
function waitingBoard(host:HTMLElement,message:string,i?:BoardSelection,partial?:{data:Snapshot;row:Series}){
 const box=document.createElement('div');host.replaceChildren(box);
 function draw(source?:unknown,stamp=''){
   const w=expiryWait(message,i,source);
   box.replaceChildren();
   boardLine(box,'div',w.label,'board-id');
   boardLine(box,'strong','WAIT · Paper guidance blocked','board-state');
   boardLine(box,'h3','What needs to change');
   boardLine(box,'p',w.next);
   boardFacts(box,[['Market book',partial?'Matched · check option coverage':w.book],['Option chain',partial?'Selected expiry unqualified':w.chain]]);
   boardLine(box,'p','Chart status · '+message,'board-note');
   if(partial){
     boardLine(box,'h3','Selected expiry '+partial.row.expiry+' · insufficient evidence');
     boardLine(box,'p','Only eligible series show levels. Use the chart expiry selector to inspect a different date.');
     expiryComparison(box,partial.data,partial.row);
   }
   boardLine(box,'h3','Before comparing expiries');
   boardLine(box,'p','1. Match the symbol, contract and fresh bid / ask. Recorded depth is historical only.');
   boardLine(box,'p','2. Check the expiry, strike and both CE / PE quotes. Missing levels stay blank.');
   boardLine(box,'p','3. Confirm a completed opening-range break, room to the wall, flow, depth and costed risk.');
   if(partial||replaying()||location.port!=='18108'||!i)return;
   const refresh=boardLine(box,'button','Check source') as HTMLButtonElement;
   refresh.type='button';refresh.title='Read chart host status only. No subscription changes.';
   const note=boardLine(box,'span',stamp,'board-note');
   refresh.onclick=async()=>{
     refresh.disabled=true;note.textContent=' Checking…';
     try{
       const response=await fetch('/source',{cache:'no-store',mode:'same-origin',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(4000)});
       if(!response.ok)throw Error();
       const state:unknown=await response.json();
       if(!refresh.isConnected||replaying())return;
       draw(state,' Host checked '+ist(Date.now())+' IST');
     }catch{note.textContent=' Host status unavailable';refresh.disabled=false;}
   };
   if(!stamp)refresh.click();
 }
 draw();
}

const cashBook=(b:Book)=>!b.side&&!b.expiry&&['NSE_EQ','BSE_EQ','IDX_I'].includes(b.exchange_segment);
const rightOf=(b:Book)=>b.side==='CALL'||b.side==='CE'?'CE':b.side==='PUT'||b.side==='PE'?'PE':undefined;
const equityDerivative=(b:Book)=>['NSE_FNO','BSE_FNO'].includes(b.exchange_segment);
const linkedAxis=(b:Book)=>equityDerivative(b)||!!b.side;
const supportedBook=(b:Book)=>cashBook(b)||((equityDerivative(b)||b.exchange_segment==='MCX_COMM')&&!!b.expiry&&
  (!b.side||!!rightOf(b)&&Number.isFinite(b.strike)&&b.strike!>0));
type FutureLink={id:string;expiry:string;tick:number};
const futureLinks=new WeakMap<Snapshot,FutureLink>();
function selectedLeg(b:Book,rows:Series[]){
 const pair=rows.find(r=>r.expiry===b.expiry)?.audit.filter(x=>x.strike===b.strike);
 const key=b.exchange_segment==='MCX_COMM'?b.security_id:b.exchange_segment+':'+b.security_id;
 return pair?.length===2&&new Set(pair.map(x=>x.right)).size===2&&pair.some(x=>
   x.key===key&&x.right===rightOf(b)&&x.tick===b.tick_size&&x.lot===b.lot_size);
}
function attachFuture(s:Snapshot,b:Book,ref?:FutureLink){
 if(!b.side)return;
 if(!ref||s.symbol!==b.symbol||s.source!=='ORB / MCX_COMM / '+ref.id||!Number.isFinite(ref.tick)||ref.tick<=0||
   !s.series.every(r=>r.future===ref.expiry)||!selectedLeg(b,s.series))throw Error('Unlinked commodity option');
 futureLinks.set(s,ref);
}
const cashSource=(b:Book)=>'ORB / '+b.exchange_segment+' / '+b.security_id;
const isCash=(s:Series)=>s.validTo!==undefined;

// Never put spot strikes on a futures or option-premium axis. Only the same-origin
// publication belonging to the chart's exact cash security can populate this rail.
export async function cashExposure(raw:string,pin:string,b:Book):Promise<Snapshot>{
 if(!supportedBook(b)||b.exchange_segment==='MCX_COMM'||raw.length>128*1024*1024)throw Error('Unsupported underlying');
 const {verifiedCopy}=await import('../../backend/gex-dhan.ts');
 const payload=await verifiedCopy(raw,pin);
 if(payload.schema!=='gex-publication-v1'||payload.kind!=='session'||typeof payload.report!=='string')throw Error('Invalid publication');
 const reports=readReports(payload.report,'publication'),last=reports.at(-1);
 if(!last?.levels)throw Error('No accepted session');
 const {levels:l,metrics:m}=last;
 const source=m as typeof m & {spotKey?:string;futureTick?:number;futureLot?:number;futureEnd:string;
   providerBooks?:unknown;lastTrades?:unknown;chainClock?:unknown};
 const venue=l.segment;
 if(!['NSE_FNO','BSE_FNO'].includes(venue)||m.segment!==venue||l.underlying!==b.symbol||
   !source.spotKey||!new RegExp('^(?:'+venue.slice(0,3)+'_EQ|IDX_I):[1-9][0-9]{0,14}$').test(source.spotKey)||
   (equityDerivative(b)?venue!==b.exchange_segment:source.spotKey!==b.exchange_segment+':'+b.security_id)||
   (equityDerivative(b)&&!b.side&&(m.futureKey!==venue+':'+b.security_id||!b.tick_size||!b.lot_size||
      source.futureTick!==b.tick_size||source.futureLot!==b.lot_size||BigInt(source.futureEnd)<=BigInt(l.asOf)||
      new Date(Number(BigInt(source.futureEnd)/1000000n)+19800000).toISOString().slice(0,10)!==b.expiry))||
   !m.options?.length||!m.futureKey.startsWith(venue+':')||m.expectedLegs!==m.options.length||
   m.missingLegs!==0||l.units!=='INR per 1% move'||l.sign!=='assumed CE+ PE-'||
   BigInt(m.sessionOpen)>BigInt(l.asOf)||BigInt(m.sessionClose)<=BigInt(l.asOf))throw Error('Unlinked session');
 verifyExposure(last);
 const at=Number((BigInt(l.asOf)+999999n)/1000000n),validTo=Number(BigInt(m.validUntil)/1000000n);
 const {rate,dividend}=l.modelInputs;
 if(validTo<at||![rate,dividend].every(Number.isFinite))throw Error('Invalid market clock or model');
 const series=l.expiries.map(({expiry}):Series=>{
   const options=m.options.filter(o=>o.expiry===expiry);
   const settlement=options[0]?.settlement;
   const time=Number(BigInt(settlement)-BigInt(l.asOf))/31536000e9;
   const base=repriceSelection(l,options,[expiry],null);
   const curve=exposureCurve(base,options,null,Array.from({length:201},(_,i)=>l.spot*(1+base.band*(i-100)/100)));
   const seen=new Set<string>();
   const audit=options.map(o=>{
     const key=o.right+o.strike;
     if(seen.has(key)||o.settlement!==settlement)throw Error('Ambiguous contract');
     seen.add(key);
     const greeks=priceOption(l.spot,o.strike,o.iv,time,o.right,rate,dividend);
     const quoted=o.ask!=null&&o.bid!=null,bid=o.bid??NaN,ask=o.ask??NaN;
     const consistent=quoted&&greeks.price>=bid-1e-7&&greeks.price<=ask+1e-7;
     const gex=greeks.gamma*l.spot*l.spot*.01*o.units*(o.right==='CE'?1:-1);
     return {right:o.right,strike:o.strike,contracts:o.units,units:o.units,price:NaN,reportedIV:o.iv,
       volume:m.volumeMode?Number(m.volumeMode[o.key]):NaN,bid,ask,quoted,tick:o.tick,lot:o.lot,key:o.key,
       last:'Unknown',iv:o.iv,gex,greeks,consistent,reason:!quoted?'No valid spread':consistent?'Within spread':'Model outside spread'};
   });
   if(audit.length!==base.strikes.length*2)throw Error('Incomplete CE/PE pairs');
   const oi=audit.reduce((sum,x)=>sum+x.units,0);
   if(!Number.isSafeInteger(oi))throw Error('Invalid OI units');
   return {expiry,future:m.futureKey,price:l.spot,clock:settlement,coverage:1,used:oi,oi,audit,
     levels:{...base,curve},at,received:at,time,pain:base.expiries[0].maxPain,parity:null,fitIssue:null,header:l.spot,paired:false,
     fitPairs:base.strikes.length,validTo,sessionClose:Number(BigInt(m.sessionClose)/1000000n)};
 });
 for(const row of series)reportAt.set(row,last);
 if(b.side&&!selectedLeg(b,series))throw Error('Unlinked selected option');
 const snapshot={symbol:l.underlying,unit:'underlying units',rate,at,source:cashSource(b),factor:1,age:0,series};
 const prior=reports.at(-2),group=m.depthGroup;
 if(prior?.levels)verifyExposure(prior);
 const prints=new Map<string,ReturnType<typeof optionPrints>>();
 const executions=(m as typeof m&{optionPrints?:Record<string,unknown>}).optionPrints;
 if(executions!==undefined){
   if(!executions||typeof executions!=='object'||Array.isArray(executions))throw Error('Invalid option prints');
   const legs=new Map(m.options.map(o=>[o.key,o]));
   for(const [key,items] of Object.entries(executions)){
     const leg=legs.get(key);
     if(!leg)throw Error('Unknown execution contract');
     prints.set(key,optionPrints(items,key,leg.tick,Math.floor(Number(BigInt(l.asOf)/1000000n)),at));
   }
 }
 const observations=new Map<string,ReturnType<typeof observedTrades>>();
 if(source.lastTrades!==undefined){
   if(!source.lastTrades||typeof source.lastTrades!=='object'||Array.isArray(source.lastTrades))throw Error('Invalid last trades');
   const legs=new Map(m.options.map(o=>[o.key,o]));
   for(const [key,items] of Object.entries(source.lastTrades)){
     const leg=legs.get(key);
     if(!leg)throw Error('Unknown last trade contract');
     observations.set(key,observedTrades(items,leg.tick,Number(BigInt(l.asOf)/1000000n)));
   }
 }
 let full:ReturnType<typeof readProviderBooks>|undefined;
 if(source.providerBooks!==undefined){
   const {readProviderBooks}=await import('../../backend/gex-provider-books.ts');
   const row=b.side?series.find(s=>s.expiry===b.expiry):series[0];
   if(!row||!source.futureTick)throw Error('Unlinked Full depth');
   const profile=strikeValues(row),strike=b.side?b.strike!:profile.atm,pair=profile.byStrike.get(strike);
   if(!pair?.CE||!pair.PE)throw Error('Incomplete Full pair');
   full=readProviderBooks(source.providerBooks,{asOf:l.asOf,open:m.sessionOpen,maxAge:m.maxQuoteAgeNs,
     expiry:row.expiry,strike,legs:[{key:m.futureKey,tick:source.futureTick},pair.CE,pair.PE]});
 }
 // Keep provider snapshots and last-trade observations out of synchronized
 // depth, the execution tape, the model and all paper checks.
 premiumInputs.set(snapshot,{full,observations,localClock:source.chainClock==='local-receipt'});
 studyInputs.set(snapshot,{report:last,prints,pin,prior:prior?.levels?prior:undefined,
   depth:group?synchronizedDepth(group.lines,group.clock,m.options):undefined});
 return snapshot;
}

export function depthFailureText(status:number,detail:unknown){
 if(status===409){
   if(detail==='Commodity session changed')return 'Active MCX session or generation changed. Refresh the selected future.';
   if(detail==='Contract mapping changed')return 'Expiry link changed. Refresh the master and chain.';
   if(detail==='Invalid contract identity')return 'Contract IDs or pair rejected. Refresh the chain.';
   return 'Selection changed or expired. Wait for a fresh chain.';
 }
 if(status===502&&detail==='Invalid quote batch')return 'Invalid quote batch. Verify all three ladders and their IDs.';
 const reasons:Record<number,string>={
   404:'Chart depth route missing.',405:'Chart depth route inactive.',
   429:'Quote cooldown. Wait before another read.',
   501:'Running ORB relay does not support commodity depth.',
   502:'ORB relay rejected this batch. Exact reason unavailable.',
   503:'Quote transport unavailable. No depth confirmed.'
 };
 return reasons[status]??'Depth unavailable · HTTP '+status;
}

export function nativeSnapshot(s:Snapshot,b:Book,now:number){
 const ref=futureLinks.get(s);
 if(!supportedBook(b)||s.symbol!==b.symbol||s.source!==(ref?'ORB / MCX_COMM / '+ref.id:cashSource(b))||!s.series.length||
   (!!ref!==(!!b.side&&b.exchange_segment==='MCX_COMM'))||
   s.series.some(r=>isCash(r)!==(b.exchange_segment!=='MCX_COMM')||!isCash(r)&&r.future!==(ref?.expiry??b.expiry)))return 'Different futures contract';
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(b.at)||b.at>now||s.at>b.at||s.at>now)return 'Waiting for next book';
 if(now-b.at>15000||s.series.some(r=>now>deadline(r)))return 'Stale book or chain';
 return '';
}

// An option response may arrive ahead of the sampled book. Keep one pending
// response separate from the last joined pair. Never advance either clock.
export function stageExposure(last:Snapshot|undefined,incoming:Snapshot,b:Book,now:number){
 const issue=nativeSnapshot(incoming,b,now);
 if(issue==='Different futures contract')return 'mismatch';
 if(incoming.at>now+2000)return 'clock';
 if(last&&(incoming.at<=last.at||incoming.series.some(row=>{
   const old=last.series.find(x=>x.expiry===row.expiry);
   return old&&(row.received<old.received||row.at<old.at);
 })))return 'regression';
 if(incoming.series.some(row=>now>deadline(row)))return 'stale';
 return issue?'pending':'ready';
}

function nearestStrike<T extends {strike:number}>(rows:T[],price:number){
 if(!rows.length||!Number.isFinite(price)||price<=0)return;
 return rows.reduce((a,b)=>Math.abs(b.strike-price)<Math.abs(a.strike-price)?b:a);
}
export function strikeValues(r:Series){
 type Pair=Partial<Record<'CE'|'PE',Series['audit'][number]>>;
 const pairs=new Map<number,Pair>();
 for(const leg of r.audit){
   const p=pairs.get(leg.strike)??{};
   p[leg.right]=leg;pairs.set(leg.strike,p);
 }
 const rows=[...pairs].sort(([a],[b])=>a-b).map(([strike,{CE,PE}])=>{
   const Calls=CE?.gex??null,Puts=PE?.gex??null;
   return {strike,CE,PE,Calls,Puts,OI:CE&&PE?CE.contracts+PE.contracts:null,
     Volume:CE&&PE&&Number.isFinite(CE.volume+PE.volume)?CE.volume+PE.volume:null,'Δ OI':null as number|null,Net:Calls===null||Puts===null?null:Calls+Puts,
     Unsigned:Calls===null||Puts===null?null:Calls-Puts};
 });
 const atm=nearestStrike(rows,r.price);
 const {CE,PE}=atm??{};
 const move=CE?.consistent&&PE?.consistent?(CE.bid+CE.ask+PE.bid+PE.ask)/2:null;
 return {rows,move,net:r.levels?.net,coverage:r.coverage,atm:atm?.strike??NaN,byStrike:new Map(rows.map(r=>[r.strike,r]))};
}

type Profile=ReturnType<typeof strikeValues>;
function commodityEstimate(b:Book,r:Series,pair:ReturnType<Profile['byStrike']['get']>,now:number,
 batch?:ReturnType<typeof commodityDepth>){
 if(isCash(r)||b.exchange_segment!=='MCX_COMM'||b.side||r.future!==b.expiry)return [];
 const terms=commodityTerms({symbol:b.symbol,expiry:r.expiry,future:r.future,at:r.at});
 if(!terms)return ['No matching dated contract and fee schedule. Cash estimates unavailable.'];
 if(!pair||now<r.at||now<r.received||now>=deadline(r)||Math.abs(now-b.at)>lifetime)
   return ['Fresh matching chart and option quotes needed for cost estimates.'];
 const lines=[terms.day+' · '+fmt(pair.strike)+' · ₹'+fmt(terms.point)+' per point per lot · '+terms.contractSize+' '+terms.unit+' / '+terms.quotationSize+' '+terms.unit];
 for(const leg of [pair.CE,pair.PE]){
   if(!leg)continue;
   try{
     const cost=commodityCost(terms,leg,now,batch?.find(x=>x.key===leg.key));
     lines.push(leg.right+' · ask premium ₹'+fmt(cost.premium)+' · spread ₹'+fmt(cost.spread)+
       ' · estimated fees ₹'+fmt(cost.fees)+(cost.impact===null?' · impact unavailable':' · estimated impact ₹'+fmt(cost.impact)));
   }catch{lines.push(leg.right+' · no valid priced round trip');}
 }
 lines.push('One lot at quoted ask then bid · two executed orders assumed · indicative Dhan rates. Actual fees, fills and OI units unverified.');
 return lines;
}


// Overall coverage cannot certify the selected strike. Require a valid quoted pair for the options gate.
export function quoteReadiness(row:Series,strike:number){
 const missing:string[]=[];
 for(const right of ['CE','PE']){
   const x=row.audit.find(o=>o.strike===strike&&o.right===right);
   if(!x?.quoted||!Number.isFinite(x.ask)||!(x.ask>x.bid&&x.bid>0))missing.push(right+' missing valid spread');
   else if(!x.consistent||!x.greeks||!x.iv||!Number.isFinite(x.iv)||x.iv<=0)
     missing.push(right+' missing valid IV fit');
   else if(!Number.isSafeInteger(x.contracts)||x.contracts<=0)missing.push(right+' no positive OI');
 }
 return missing.length?missing.join(' · '):null;
}

// The midpoint is the paper invalidation reference. Check both the closed
// candle and the latest observed underlying, as in the linked replay guide.
export function wallRoom(side:string|null|undefined,close:number|undefined,mid:number|undefined,
 wall:number|null|undefined,mark:number|undefined){
 if((side!=='CE'&&side!=='PE')||!close||!mid||!wall||!mark)return false;
 const sign=side==='CE'?1:-1;
 return [close,mark].every(x=>Number.isFinite(x)&&x>0&&(x-mid)*sign>0&&(wall-x)*sign>=2*Math.abs(x-mid));
}
function guideLocation(range:Range,levels:NonNullable<Series['levels']>,ltp:Book['ltp']){
 const side=range?.context?.side;
 const wall=side==='CE'?levels.callWall:side==='PE'?levels.putWall:null;
 const outside=!!range&&ltp!=null&&(side==='CE'?ltp>range.upper:side==='PE'&&ltp<range.lower);
 const room=outside&&wallRoom(side,range?.last?.close,range?.mid,wall,ltp);
 return {wall,outside,room};
}
// A chain update is an observation, never an executed order. Stock variables
// use the last sample per bucket. Differences and flow are accumulated once.
export function chartSample(row:Series,prev?:Series|Observation,p=strikeValues(row)){
 const levels=row.levels;
 if(!levels)throw Error('Unqualified chain');
 const old=prev&&('profile' in prev?prev.profile:strikeValues(prev));
 const dt=prev?row.at-prev.at:0;
 const linked=!!(prev&&old&&dt>0&&dt<=lifetime&&
   ('profile' in prev?row.at<=prev.until:prev.expiry===row.expiry&&prev.future===row.future&&row.at<=deadline(prev))&&
   old.rows.length===p.rows.length&&p.rows.every(x=>comparable(old,p,x.strike)));
 const iv=atmValue(p.byStrike,row.price,'iv');
 let flow:number|null=null,oi:number|null=null,velocity:number|null=null;
 let volumeChange:{CE:number;PE:number}|null=null;
 if(linked&&old&&old.net!=null){
   velocity=(levels.net-old.net)*60000/dt;
   oi=0;flow=0;volumeChange={CE:0,PE:0};
   for(const pair of p.rows){
     const prior=old.byStrike.get(pair.strike)!;
     for(const side of ['CE','PE'] as const){
       const leg=pair[side]!,before=prior[side]!;
       oi+=leg.contracts-before.contracts;
       const dv=leg.volume-before.volume;
       const valid=Number.isSafeInteger(leg.volume)&&Number.isSafeInteger(before.volume)&&before.volume>=0&&dv>=0;
       if(volumeChange&&valid&&Number.isSafeInteger(volumeChange[side]+dv))volumeChange[side]+=dv;
       else volumeChange=null;
       if(!valid||dv>0&&!leg.greeks)flow=null;
       else if(flow!==null&&dv>0)flow+=leg.greeks!.delta*dv;
     }
   }
 }
 return {at:row.at,net:levels.net,gross:levels.gross,iv,velocity,oi,flow,volumeChange,price:row.price};
}
type Sample=ReturnType<typeof chartSample>;
export function chartBuckets(samples:readonly Sample[],step:number){
 if(!Number.isSafeInteger(step)||step<1)throw Error('Invalid chart timeframe');
 const bars:(Sample&{start:number})[]=[];
 for(const point of samples){
   const start=Math.floor((point.at+19800000)/step)*step-19800000,last=bars.at(-1);
   if(!Number.isSafeInteger(point.at)||last&&last.at>=point.at)throw Error('Unordered chart samples');
   const bar={...point,start};
   if(last?.start===start){
     for(const key of ['flow','oi'] as const){
       const a=last[key],b=bar[key];
       bar[key]=a===null||b===null?null:a+b;
     }
     const a=last.volumeChange,b=bar.volumeChange;
     bar.volumeChange=a&&b&&Number.isSafeInteger(a.CE+b.CE)&&Number.isSafeInteger(a.PE+b.PE)?{CE:a.CE+b.CE,PE:a.PE+b.PE}:null;
     bars.pop();
   }
   bars.push(bar);
 }
 return bars;
}

export type Model={referenceTick?:number;separateAxis?:boolean;linked?:ReturnType<typeof synchronizedDepth>;scope:string;book:Book;market:string;row:Series;profile:Profile;mode:Mode;selected:number;range:Range;asOf:number;
 past:Archived[];trimmed:boolean;layers:Set<string>;history:{net:number;gross:number;roots:number[];scope:string;plus:number|null;minus:number|null;
   source?:Series;range?:Range;sample:Sample;at:number;until:number;received:number;time:number;profile:Profile;call:number|null;put:number|null;flip:number|null;price:number}[];
 heat:number;liquidity:number;paths:string;until:number;held:boolean;hover:(s:string)=>void};
let current:Model|undefined,desk:ReturnType<typeof oneDesk>|undefined;
let inspectAt:number|undefined,review:Model|undefined;
// A linked spot/future model is never painted on a derivative price scale.
const displayed=()=>current&&linkedAxis(current.book)?undefined:inspectAt===undefined?current:review;
export function inspectExposure(at?:number){desk?.hover(at);}
const frozen=(a:Model)=>a.held||Date.now()>a.until;
const redraw=()=>window.dispatchEvent(new Event('mapper-exposure'));
export function liquidityOpacity(market:string){
 return current&&current.market===market&&!frozen(current)&&!replaying()?String(current.liquidity):'';
}
type Observation=Model['history'][number];
const historyWindow=61*60000;
function scopeOf(b:Book,row:Series){
 // Failed paired fits still belong to the same underlying, expiry and valuation model.
 const l=row.levels??(row.paired?{master:cashSource(b),calendar:'scenario',model:futureModelName,
   units:reportedExposureUnit,modelInputs:{rate:0,dividend:0}}:null);
 const tradingDay=new Date(row.at+19800000).toISOString().slice(0,10);
 return JSON.stringify([b.exchange_segment,b.symbol,b.security_id,b.expiry,b.epoch,tradingDay,row.expiry,row.future,
   l?.master,l?.calendar,l?.model,l?.units,l?.modelInputs.rate,l?.modelInputs.dividend,row.clock]);
}
function endHistory(history:Observation[]|undefined,at:number){
 const last=history?.at(-1);
 if(last&&last.at<at)last.until=Math.min(last.until,at-1);
}
function observation(row:Series,prev?:Observation,scope=''):Observation{
 const profile=strikeValues(row);
 if(prev&&row.at>prev.at&&row.at<=prev.until&&row.at-prev.at<=lifetime)for(const r of profile.rows){
   const old=prev.profile.byStrike.get(r.strike);
   if(old?.OI!=null&&r.OI!=null&&comparable(prev.profile,profile,r.strike))r['Δ OI']=r.OI-old.OI;
 }
 const {plus,minus}=extremes(profile.rows.map(x=>({strike:x.strike,net:x.Net})));
 return {net:row.levels!.net,gross:row.levels!.gross,roots:row.levels!.flips,scope,
   plus:plus?.strike??null,minus:minus?.strike??null,sample:chartSample(row,prev,profile),at:row.at,received:row.received,time:row.time,profile,price:row.price,call:row.levels!.callWall,
   put:row.levels!.putWall,flip:row.levels!.nearestZeroGamma,until:deadline(row)};
}
function packed(row:Series){
 const l=row.levels!;
 return JSON.stringify({at:row.at,received:row.received,time:row.time,price:row.price,coverage:row.coverage,
   until:deadline(row),roots:l.flips,gross:l.gross,net:l.net,callWall:l.callWall,putWall:l.putWall,nearestZeroGamma:l.nearestZeroGamma,
   audit:row.audit.map(x=>[x.key,x.strike,x.right,x.lot,x.tick,x.contracts,x.volume,x.iv,x.bid,x.ask,x.quoted,x.consistent])});
}
// Rebuild only model history from the recorded inputs. Never restore a live book or paper approval.
function unpacked(body:string,at:number,row:Series,scope:string,prev?:Observation){
 const v=JSON.parse(body) as {at:number;received:number;price:number;time:number;coverage:number;until:number;
   roots?:number[];gross?:number;net:number;callWall:number|null;putWall:number|null;nearestZeroGamma:number|null;
   audit:[string,number,string,number,number,number,number|null,number|null,number|null,number|null,boolean,boolean][]};
 if(v.at!==at||!(at<row.at&&at>row.at-historyWindow&&v.received<=at&&v.received+lifetime>=at&&
   v.until>=at&&v.until<=v.received+lifetime&&v.price>0&&v.time>0&&v.coverage>=.8&&v.coverage<=1)||
   !Number.isFinite(v.net)||v.audit.length!==row.audit.length)throw Error('Invalid history');
 const byId=new Map(row.audit.map(x=>[x.key,x]));
 const audit=v.audit.map(([key,strike,right,lot,tick,contracts,volume,iv,bid,ask,quoted,consistent])=>{
   const x=byId.get(key);
   if(!x||x.strike!==strike||x.right!==right||x.lot!==lot||x.tick!==tick||!Number.isSafeInteger(contracts)||contracts<0||
     !(iv===null||Number.isFinite(iv)&&iv>0))throw Error('Contract revision');
   byId.delete(key);
   const greeks=iv==null?null:priceOption(v.price,strike,iv,v.time,x.right,row.levels!.modelInputs.rate,row.levels!.modelInputs.dividend);
   const gex=greeks?greeks.gamma*v.price*v.price*.01*contracts*(right==='CE'?1:-1):null;
   return {...x,bidQty:undefined,askQty:undefined,contracts,units:contracts,volume:volume??NaN,bid:bid??NaN,ask:ask??NaN,iv,quoted,consistent,gex,greeks};
 });
 const gross=audit.reduce((sum,x)=>sum+Math.abs(x.gex??0),0);
 if(v.gross!==undefined&&Math.abs(v.gross-gross)>1e-7*Math.max(1,gross))throw Error('Gross exposure mismatch');
 const result=observation({...row,...v,audit,levels:{...row.levels!,gross,net:v.net,callWall:v.callWall,putWall:v.putWall,nearestZeroGamma:v.nearestZeroGamma,
   flips:v.roots??(v.nearestZeroGamma===null?[]:[v.nearestZeroGamma])}},prev,scope);
 result.until=v.until;
 return result;
}
function priorProfiles(h:Model['history'],at:number){
 return historyMarkers(h,h.length-1,BigInt(at)*1000000n,x=>BigInt(x.at)*1000000n,
   x=>BigInt(x.until)*1000000n).map(x=>x.sample);
}
function comparable(a:Profile,b:Profile,k:number){
 const old=a.byStrike.get(k),now=b.byStrike.get(k);
 return !!(old&&now&&old.CE?.key===now.CE?.key&&old.PE?.key===now.PE?.key&&
   old.CE?.lot===now.CE?.lot&&old.PE?.lot===now.PE?.lot&&old.CE?.tick===now.CE?.tick&&old.PE?.tick===now.PE?.tick);
}
function inspectNative(a:Model,k:number,mode:Mode){
 const {row,profile:p}=a;
 const value=p.byStrike.get(k)?.[mode];
 if(value==null)return mode+' · K '+fmt(k)+' · unavailable';
 const past=priorProfiles(a.history,row.at);
 const prior=past.map(x=>{
   const n=x?.profile.byStrike.get(k)?.[mode];
   return x&&n!=null&&comparable(x.profile,p,k)?{at:x.at,value:n,call:x.call,put:x.put}:undefined;
 });
 const input=(x:Pick<Observation,'price'|'time'|'profile'>,v:number)=>{
   const pair=x.profile.byStrike.get(k);
   const legs=[pair?.CE,pair?.PE].flatMap(o=>o?.iv&&(mode!=='Calls'||o.right==='CE')&&(mode!=='Puts'||o.right==='PE')?
     [{key:o.key,right:o.right,iv:o.iv,time:x.time,units:o.contracts*(o.right==='PE'&&mode!=='Unsigned'?-1:1)}]:[]);
   return {value:v,legs,price:x.price,future:!isCash(row),rate:row.levels!.modelInputs.rate,dividend:row.levels!.modelInputs.dividend};
 };
 const gex=modes.indexOf(mode)<4;
 return markerReadout(k,mode+(gex?' GEX':''),gex?(isCash(row)?'₹ / 1%':'reported OI / 1%'):isCash(row)?'underlying units':'reported units',
   {at:row.at,value,call:row.levels?.callWall,put:row.levels?.putWall},prior,
   gex&&prior[0]&&past[0]?explainChange(k,input(past[0],prior[0].value),input({...row,profile:p},value)):null);
}
let tip:ReturnType<typeof markerTip>|undefined;
let hoverModel:Model|undefined,hoverStrike:number|undefined,hoverContent='';
export function hideExposureTip(){tip?.hide();hoverModel=undefined;}
const curveFraction=.42;
export function probeExposure(py:number,h:number,lo:number,hi:number,event:PointerEvent,fromRight:number){
 const current=displayed();
 if(!current||!h||py<20||py>h||replaying()||frozen(current))return hideExposureTip();
 const price=hi-py/h*(hi-lo);
 if(current.layers.has('Zero curve')&&fromRight<=curveFraction){
   const l=current.row.levels!;
   const result=curveProbe(l.curve,l.flips,price);
   if(!result)return hideExposureTip();
   const {pt,zero}=result;
   const text=['Zero curve · frozen IV · '+current.row.expiry,
     'Nearest modeled price '+fmt(pt.spot),'Chain net GEX '+fmt(pt.net_gex)+' · '+l.units,
     'Nearest crossing '+fmt(zero)+' · '+l.flips.length+' eligible'].join('\n');
   (tip??=markerTip()).show(event.clientX,event.clientY,text);
   return;
 }
 const r=current.profile.rows.reduce((a,b)=>Math.abs(a.strike-price)<=Math.abs(b.strike-price)?a:b);
 if(r.strike<lo||r.strike>hi||current.selected&&current.selected!==r.strike)return hideExposureTip();
 if(hoverModel!==current||hoverStrike!==r.strike){
   hoverContent=inspectNative(current,r.strike,current.mode);hoverModel=current;hoverStrike=r.strike;
 }
 (tip??=markerTip()).show(event.clientX,event.clientY,hoverContent);
 current.hover('K '+fmt(r.strike)+' · CE '+fmt(r.Calls)+' · PE '+fmt(r.Puts)+' · Net '+fmt(r.Net)+' · Gross '+fmt(r.Unsigned)+' · OI '+fmt(r.OI)+' · Vol '+fmt(r.Volume)+' · Δ OI '+fmt(r['Δ OI']));
}
export function exposureWidth(w:number,market:string){
 return current&&current.market===market&&!replaying()&&w>=540?Math.min(196,Math.floor(w*.175)):0;
}

// Uses the chart's own frame and accepted expiry. Never borrow the outer replay book.
function dashboard(root:HTMLElement,chartTime:()=>string){
 const area=document.createElement('section');area.id='map-analytics';
 const row=document.createElement('div'),cards=document.createElement('div');
 area.append(row,cards);root.append(area);
 const select=(label:string,choices:string[])=>{
   const el=document.createElement('select');el.ariaLabel=label;el.title=label;
   for(const v of choices)el.add(new Option(v,v));
   row.append(el);return el;
 };
 const metrics={'Net GEX':'net','Gross GEX':'gross','Δγ/min':'velocity','Delta proxy':'flow','OI change':'oi','IV drift':'drift'} as const;
 const metric=select('Options history',Object.keys(metrics));
 const tf=select('Analytics timeframe',['Chart','5s','15s','1m','5m','15m','30m','1h','4h','1d']);
 const windowSize=select('Observation window',['60 min','30 min','15 min']);
 const half=select('Depth half-life',['25 bp','10 bp','50 bp','100 bp']);
 const value=document.createElement('b'),hist=document.createElement('div');
 hist.className='gex-histogram';row.append(value,hist);
 function card(label:string){
   const c=document.createElement('div'),h=document.createElement('div'),v=document.createElement('b'),sub=document.createElement('small');
   h.textContent=label;c.append(h,v,sub);cards.append(c);
   return (n:string,detail:string,name=label)=>{
     h.textContent=name;v.textContent=n;sub.textContent=detail;c.title=[name,n,detail].join(' · ');
   };
 }
 const lt=card('LT weighted depth'),near=card('0–1% band imbalance'),far=card('1–2.5% resting depth');
 const options=card('Options context'),range=card('Sampled spot range');
 let lastDepth:FrameDepth|undefined,seen:typeof lastDepth,signature='';
 const empty='—';
 function render(model:Model|undefined,force=false){
   if(area.hidden||root.hidden)return;
   const now=Date.now(),paused=replaying();
   const depth=!paused?desk?.depthAt(inspectAt??now):undefined;
   if(force||seen!==depth||!ltReady){
     seen=depth;ltReady=true;
     try{
       if(!depth)throw Error('No depth');
       const d=depthStats(depth.book,parseInt(half.value)),bid=d.bid,ask=d.ask;
       lt(fmt(bid.weighted)+' / '+fmt(ask.weighted),depth.symbol+' · bid / ask · '+ist(depth.at));
       const band=(display:typeof near,b:number,a:number,complete:boolean)=>{
         const reach=bid.reach.toFixed(5)+' / '+ask.reach.toFixed(5)+'%';
         if(display===far&&Math.max(bid.reach,ask.reach)<1){display('Unseen','Reach '+reach);return;}
         if(display===far&&complete){display(fmt(b)+' / '+fmt(a),'Bid / ask · covered');return;}
         display(!complete?'Partial':b+a?fmt(100*(b-a)/(b+a))+'%':empty,
           (display===far&&bid.reach<1?'—':fmt(b))+' / '+(display===far&&ask.reach<1?'—':fmt(a))+(complete?' · covered':' visible · '+reach));
       };
       band(near,bid.near,ask.near,d.nearComplete);band(far,bid.far,ask.far,d.complete);desk?.bars(cards,parseInt(half.value),depth,d);
     }catch{cards.querySelectorAll('canvas').forEach(c=>c.remove());for(const cell of [lt,near,far])cell(empty,'Depth unavailable');}
   }
   // History is time-based and remains usable when the price overlay is
   // suppressed on a premium or futures axis.
   if(current?.separateAxis)model=inspectAt===undefined?current:review;
   const active=model&&!paused&&(inspectAt!==undefined||!frozen(model))?model:undefined;
   const interval=tf.value==='Chart'?chartTime():tf.value;
   tf.options[0].text='Chart · '+chartTime();
   const key=[active?.scope,active?.market,active?.row.at,active?.row.expiry,active?.history.length,active?.range?.session.to,interval,metric.value,windowSize.value].join('/');
   if(!force&&signature===key)return;
   signature=key;hist.replaceChildren();hist.title='';value.title='';
   if(!active){
     cards.lastElementChild?.querySelector('canvas')?.remove();value.textContent='Waiting for matched chain';
     options(empty,'No fresh matched chain');range(empty,'No matched observations','Sampled range');return;
   }
   const {row:r,history}=active,step=period(interval),cash=isCash(r);
   const samples=history.filter(x=>x.at<=r.at&&x.at>=r.at-parseInt(windowSize.value)*60000).map(x=>x.sample);
   const bars=chartBuckets(samples,step),first=samples[0],end=samples.at(-1);
   if(!first||!end){signature='';value.textContent='No samples';options(empty,'No samples');range(empty,'No samples');return;}
   const drift=(x:Sample)=>x.iv===null||first.iv===null||x.at===first.at?null:(x.iv-first.iv)*100;
   const pct=(x:number|null,s:string)=>x===null?empty:fmt(x)+s;
   options(pct(end.iv===null?null:end.iv*100,'% ATM IV'),'Drift '+pct(drift(end),' pp')+' · '+ist(first.at)+' · 25Δ '+pct(r.levels!.expiries[0].skew25d===null?null:r.levels!.expiries[0].skew25d*100,' pp'));
   const prices=samples.map(x=>x.price);
   const day=active.range?.session;
   if(day)range(fmt(day.low)+' – '+fmt(day.high),'O '+fmt(day.open)+' · C '+fmt(day.close)+' · '+ist(day.to),'Today · completed bars');
   else range(fmt(Math.min(...prices))+' – '+fmt(Math.max(...prices)),samples.length+' samples · '+r.expiry,
     cash?'Sampled spot range':'Fitted futures range');
   const gauge=cards.lastElementChild as HTMLElement;
   const line=gauge.querySelector('canvas')??document.createElement('canvas');
   line.width=380;line.height=18;if(!line.parentElement)gauge.append(line);
   const gc=line.getContext('2d')!;
   const lo=day?.low??Math.min(...prices),hi=day?.high??Math.max(...prices);
   const move=active.profile.move;
   const marks=[['CE wall',r.levels!.callWall,'#008b86'],['PE wall',r.levels!.putWall,'#7951c4'],
     ['EM−',move?r.price-move:null,'#4568b0'],['EM+',move?r.price+move:null,'#4568b0']] as const;
   line.title=marks.map(([name,value])=>name+' '+fmt(value)+(value!==null&&(value<lo||value>hi)?' outside range':'')).join(' · ');
   if(hi>lo){
     gc.fillStyle='#96b9cd';gc.fillRect(5,7,370,4);gc.fillStyle='#008c74';
     for(const [name,v,color] of marks)if(v!==null&&v>=lo&&v<=hi){
       gc.fillStyle=color;gc.fillRect(4+370*(v-lo)/(hi-lo),name.startsWith('EM')?12:0,2,6);
     }
     gc.fillStyle='#008c74';
     gc.fillRect(2+370*((day?.close??end.price)-lo)/(hi-lo),0,6,18);
   }
   const k=metrics[metric.value as keyof typeof metrics];
   const unit=k==='drift'?'pp from first sample':k==='flow'?'Δ × volume change · proxy only':k==='oi'?cash?'underlying units':'reported OI':
     r.levels!.units+(k==='velocity'?' per minute':'');
   const values=bars.map(b=>k==='drift'?drift(b):b[k]);
   value.textContent=(active.separateAxis?(cash?'Linked spot · ':'Linked future · '):'')+fmt(values.at(-1))+' · '+interval;
   hist.title=value.title=r.expiry+' · '+metric.value+' · '+unit+' · '+bars.length+' observed intervals · missing data left blank';
   const peak=Math.max(0,...values.map(x=>Math.abs(x??0)))||1;
   const span=bars.at(-1)!.start-bars[0].start+step;
   for(const [i,bar] of bars.entries()){
     const n=values[i];if(n==null)continue;
     const el=document.createElement('i');
     el.style.cssText='left:'+100*(bar.start-bars[0].start)/span+'%;width:'+95*step/span+'%;height:'+48*Math.abs(n)/peak+
       '%;'+(n>=0?'bottom:50%;background:#10b981':'top:50%;background:#ef5555');
     el.title=ist(bar.at)+' IST · '+metric.value+' '+fmt(n)+' · '+unit;hist.append(el);
   }
 }
 let ltReady=false;
 return {area,render,depth:(d?:typeof lastDepth)=>{lastDepth=d;desk?.capture(d);},latest:()=>lastDepth};
}

// The parent can select a study, never supply a symbol, clock, book or score.
const replayOrigin='http://127.0.0.1:63863';
type CashReport=Extract<Report,{status:'RESEARCH'}>;
const premiumInputs=new WeakMap<Snapshot,{full?:ReturnType<typeof readProviderBooks>;
 observations:Map<string,ReturnType<typeof observedTrades>>;localClock:boolean}>();
const studyInputs=new WeakMap<Snapshot,{prints?:Map<string,ReturnType<typeof optionPrints>>;pin?:string;report:CashReport;prior?:CashReport;depth?:ReturnType<typeof synchronizedDepth>}>();
// Only consecutive validated chain receipts may form an interval. Do not
// use stored ghost markers as a new session's volume baseline.
const intervals=new WeakMap<Snapshot,ReturnType<typeof mcxInterval>[]>();
export function commodityIntervals(snapshot:Snapshot,prior?:Snapshot){
 const same=prior&&snapshot.source===prior.source&&snapshot.symbol===prior.symbol&&snapshot.at>prior.at;
 const scores=snapshot.series.map(row=>mcxInterval(row,same?prior.series.find(x=>x.expiry===row.expiry):undefined));
 intervals.set(snapshot,scores);
 return scores;
}
function chartScores(snapshot:Snapshot,at:number){
 const input=studyInputs.get(snapshot);
 if(!input){
   const results=intervals.get(snapshot);
   return snapshot.series.map((row,i)=>({expiry:row.expiry,score:results?.[i]?.score??null}));
 }
 const frame=scoreFrame;
 const {report,prior}=input;
 const frames=[frame(report,BigInt(at)*1000000n)];
 if(prior&&prior.metrics.sequence?.domain===report.metrics.sequence?.domain&&
    BigInt(prior.metrics.validUntil)>=BigInt(report.asOf))frames.unshift(frame(prior,BigInt(prior.asOf)));
 return expiryScores(frames);
}
function scoreFrame(r:CashReport,clock:bigint){
   const m=r.metrics,p=m.volumePolicy;
   const ok=p&&['session-cumulative','incremental'].includes(p.kind)&&['contracts','lots','underlying'].includes(p.unit)&&
     !!p.source?.trim()&&m.volumeMode&&m.volumeDeadline&&BigInt(m.volumeDeadline)>=clock&&
     m.options.every(o=>{
       const stamp=m.volumeTimes?.[o.key];
       return stamp&&BigInt(stamp)>=BigInt(m.sessionOpen)&&BigInt(stamp)<=BigInt(r.asOf)&&clock-BigInt(stamp)<=BigInt(m.maxQuoteAgeNs);
     });
   return {spot:r.levels.spot,options:m.options,volume:ok?m.volumeMode:null};
}
const reportAt=new WeakMap<Series,CashReport>();
const usableVolume=new WeakMap<CashReport,bigint>();
export function summaryInput(row:Series,at:number){
 const report=reportAt.get(row);
 if(!report)return;
 const m=report.metrics;
 let limit=usableVolume.get(report);
 if(limit===undefined){
   limit=scoreFrame(report,BigInt(report.asOf)).volume?BigInt(m.volumeDeadline!):0n;
   if(limit)for(const o of m.options){
     const end=BigInt(m.volumeTimes![o.key]!)+BigInt(m.maxQuoteAgeNs);
     if(end<limit)limit=end;
   }
   usableVolume.set(report,limit);
 }
 return {future:m.future,basis:m.basis,kinds:m.expiryKinds,levels:report.levels,options:m.options,
   volume:limit>=BigInt(Math.floor(at))*1000000n?m.volumeMode:null};
}
function chartStudy(host:HTMLElement,name:string,b:Book,range:Range,book:DepthBook|undefined,
  snapshot:Snapshot|undefined,active:Model|undefined,why:string,now:number,batch?:ReturnType<typeof commodityDepth>,batchNote?:string,
  quote?:Pick<Model,'row'|'profile'|'selected'>,quantity=1,independent=false){
 const fragment=document.createDocumentFragment();
 const text=(value:string,heading=false)=>{
   const el=document.createElement(heading?'h3':'p');el.textContent=value;fragment.append(el);
 };
 const grid=(headers:string[])=>{
   const table=document.createElement('table');fragment.append(table);
   const head=table.createTHead().insertRow();
   for(const label of headers)head.insertCell().textContent=label;
   const body=table.createTBody();
   return (...values:string[])=>{
     const row=body.insertRow();
     for(const v of values)row.insertCell().textContent=v;
   };
 };
 const r=active?.row;
 text(b.symbol+' · '+b.exchange_segment+':'+b.security_id+' · '+ist(b.at)+' IST',true);
 if(!b.side&&b.ltp===undefined)text('Book only · no fresh trade. Paper guidance blocked.');
 text((b.side?rightOf(b)+' '+fmt(b.strike)+' · '+b.expiry:b.expiry?'Future '+b.expiry:'Underlying')+(r?' · Options '+r.expiry+' · received '+ist(r.received):' · Chain unavailable · '+why));
 if(name==='Depth sync'){
   const showBook=(label:string,x:DepthBook)=>{
     const d=depthReading(x);
     text(label+' · '+x.bids.length+' × '+x.asks.length+' levels',true);
     text('Bid '+fmt(d.bid.touch)+' × '+fmt(x.bids[0][1])+' · Ask '+fmt(d.ask.touch)+' × '+fmt(x.asks[0][1]));
     text('Microprice '+d.micro.toFixed(4)+' · Near imbalance '+fmt(d.imbalance)+'% · '+(d.nearComplete?'1% covered':'Partial · visible levels only'));
     text('25 bp weighted bid / ask '+fmt(d.bid.weighted)+' / '+fmt(d.ask.weighted));
   };
   if(book)showBook('Chart book',book);else text('Current chart depth unavailable');
   if(b.exchange_segment==='MCX_COMM')text('ORB · '+(book?book.bids.length+' bids / '+book.asks.length+' asks received':'no current depth')+
     ' · Dhan MCX Full supplies up to 5 per side. ORB 20/200 is NSE only.');
   const depth=snapshot&&studyInputs.get(snapshot)?.depth;
   const matches=depth&&r&&BigInt(depth.validUntil)>=BigInt(now)*1000000n?
     depth.books.filter(x=>x.kind==='FUT'||x.expiry===r.expiry&&x.strike===(active?.selected||active?.profile.atm)):[];
   if(batch){
     text((independent?'Independent':'Dhan')+' quote snapshot · '+ist(batch[0].received)+' IST · '+fmt((now-batch[0].received)/1000)+'s old',true);
     text('One batch · last trade times interpreted in IST. Displayed quantities are not fills.');
     const summary=grid(['Leg','Last trade','Bid × qty','Ask × qty']);
     const touch=(x:[number,number]|undefined)=>x?fmt(x[0])+' × '+fmt(x[1]):'—';
     const label=['FUT','CE','PE'];
     batch.forEach((x,i)=>summary(label[i],x.last===null?'—':
       Math.floor((x.last+19800000)/86400000)===Math.floor((now+19800000)/86400000)?ist(x.last):'Prior day',
       touch(x.bids[0]),touch(x.asks[0])));
     for(const [i,x] of batch.entries()){
       const title=label[i]+' · '+x.key;
       if(x.bids.length&&x.asks.length)showBook(title,x);
       else text(title+' · incomplete book',true);
       text('Last trade · '+(x.last===null?'unavailable':new Date(x.last).toLocaleString('en-GB',{timeZone:'Asia/Kolkata'})+' IST'));
       const row=grid(['Bid','Qty','Ask','Qty']);
       for(let n=0;n<Math.max(x.bids.length,x.asks.length);n++)
         row(fmt(x.bids[n]?.[0]),fmt(x.bids[n]?.[1]),fmt(x.asks[n]?.[0]),fmt(x.asks[n]?.[1]));
     }
   }else if(batchNote)text(batchNote);
   else if(matches.length===3&&depth){
     text('Matched futures + CE + PE · '+fmt(Number(depth.skewNs)/1e6)+' ms source skew');
     const metrics=snapshot&&studyInputs.get(snapshot)?.report.metrics;
     const clocks=(metrics as {tradeSeconds?:Record<string,number>}|undefined)?.tradeSeconds;
     for(const x of matches){
       showBook(x.key+' · '+x.kind+(x.strike?' '+fmt(x.strike):''),x);
       const t=clocks?.[x.key];
       text('Last trade IST · '+(typeof t==='number'&&Number.isSafeInteger(t)&&t>0&&BigInt(t)*1000000000n<=BigInt(x.received)?
         new Date(t*1000).toLocaleString('en-GB',{timeZone:'Asia/Kolkata'}):'unknown'));
     }
   }else text('No synchronized futures + CE + PE books for this selection. Chain quotes are not depth or executed trades.');
   const context=active??quote;
   if(!context&&b.exchange_segment==='MCX_COMM')text('Select a listed strike or wait for a fresh matched chain and futures price.');
   if(context){
     if(!active)text('Quotes only · GEX and paper guidance unavailable',true);
     if(!Number.isFinite(context.profile.atm))text('No fitted future · explicit strike or nearest chart price only.');
     const k=context.selected||context.profile.atm,pair=context.profile.byStrike.get(k);
     text('Option quotes · '+fmt(k)+' · book minus chain receipt '+fmt((b.at-context.row.received)/1000)+'s');
     const row=grid(['Leg','ID','Bid','Ask','OI','Lot']);
     for(const leg of [pair?.CE,pair?.PE])if(leg){
       row(leg.right,leg.key,fmt(leg.quoted?leg.bid:null),fmt(leg.quoted?leg.ask:null),fmt(leg.contracts),fmt(leg.lot));
       if(leg.bidQty!=null||leg.askQty!=null)text(leg.right+' reported bid / ask size '+fmt(leg.bidQty)+' / '+fmt(leg.askQty));
     }
     for(const line of commodityEstimate(b,context.row,pair,now,batch))text(line);
     if(batch){
       text('Book walk · '+fmt(quantity)+' reported units · points only, no assumed fills');
       for(const leg of [pair?.CE,pair?.PE]){
         const x=batch.find(t=>t.key===leg?.key);
         if(!leg||!x)continue;
         const clock=(ms:number)=>String(BigInt(ms)*1000000n);
         const ladder={...x,key:b.exchange_segment+':'+x.key,tick:leg.tick,received:clock(x.received)};
         try{
           const d=compareDisplayedDepth(ladder,ladder,quantity,clock(now),clock(depthLifetime));
           text(leg.right+' buy / sell VWAP '+fmt(d.buy.average)+' / '+fmt(d.sell.average)+' · impact '+fmt(d.buy.impact)+' / '+fmt(d.sell.impact)+' pts');
         }catch{text(leg.right+' · insufficient or invalid displayed size');}
       }
     }
     text(batch?'Separate chain quotes · last trades shown above come from the quote snapshot.':
       'One chain receipt · individual leg clocks unverified. Reported sizes are not fills. — means unavailable.');
   }
 }else if(name==='ORB study'){
   if(!range)text('Opening range unavailable · need consecutive completed session minutes.');
   else{
     text('Opening 15m · '+fmt(range.lower)+' – '+fmt(range.upper)+' · midpoint '+fmt(range.mid),true);
     const close=range.last?.close,side=range.context?.side;
     if(close!=null){
       text('Last completed 5m · '+fmt(close)+' · '+(range.context?.state??'Inside'));
       const wall=side==='CE'?r?.levels?.callWall:side==='PE'?r?.levels?.putWall:null;
       if(side)text('Current room to wall '+fmt(wall!=null?(wall-close)*(side==='CE'?1:-1):null)+' · 2R reference '+fmt(close+2*(close-range.mid)));
       if(range.context?.trap)text('Potential trap · price returned inside the opening range');
       const row=grid(['Close IST','Price','Side','Midpoint','2R']);
       for(const bar of range.bars.slice().reverse()){
         const dir=bar.close>range.upper?'CE':bar.close<range.lower?'PE':'Inside';
         row(ist(Number(BigInt(bar.at)/1000000n)),fmt(bar.close),dir,fmt(range.mid),dir==='Inside'?'—':fmt(bar.close*3-2*range.mid));
       }
     }else text('Waiting for the first completed 5-minute bar after the opening range.');
     text('Chart candles · paper references only. Historical rows do not use current walls.');
   }
 }else if(name==='Momentum'){
   const scores=snapshot?chartScores(snapshot,now):[];
   const score=scores.find(s=>s.expiry===r?.expiry)?.score;
   text(score?'Experimental · '+fmt(score.total)+' / 100 · '+score.direction:'INCOMPLETE · five-factor score',true);
   const measured=snapshot&&r?intervals.get(snapshot)?.[snapshot.series.indexOf(r)]:undefined;
   if(!score)text(!snapshot?'Fresh matched option chain required.':measured?.reason||'Fresh normalized volume and a complete expiry are required.');
   if(measured?.midpoint){
     text('Experimental midpoint comparison · '+fmt(measured.midpoint.total)+' / 100',true);
     text('Each affected call and put uses its own midpoint IV at both times. Paired score remains incomplete. Excluded from guidance and GEX.');
   }
   if(measured&&r){
     text(r.audit.every(x=>x.lot===1)?'Listed lot 1 · OI and displayed size units unverified.':'Reported counts · conversion unverified.');
     if(measured.calls!=null&&measured.puts!=null){
       text(fmt(measured.seconds)+'s counter change · CE '+fmt(measured.calls)+' / PE '+fmt(measured.puts)+' · total '+fmt(measured.calls+measured.puts),true);
       text(fmt(measured.pairs)+' common fitted pairs · minimum OI coverage '+fmt(100*measured.coverage)+'%');
     }
     text('Research only · cumulative volume assumed. Delta proxy uses changes, not trade direction. ATM skew uses separate midpoint IVs.');
   }
   if(scores.length){
     const row=grid(['Expiry','Score / 100','Direction']);
     for(const s of scores)row(s.expiry,fmt(s.score?.total),s.score?.direction??'Incomplete');
   }
   if(score){
     const row=grid(['Factor','Weight','Score','Points']);
     ['GEX','Delta proxy','Squeeze','Vanna / charm','IV skew'].forEach((key,i)=>row(key,[30,25,20,15,10][i]+'%',fmt(score.values[i]),fmt(score.contributions[i])));
   }
   if(active){
     text('Observed exposure · signed OI · no directional signal');
     const row=grid(['IST','Price','CE wall','PE wall','Net GEX']);
     for(const x of active.history.slice(-60).reverse())row(ist(x.at),fmt(x.price),fmt(x.call),fmt(x.put),fmt(x.profile.net));
   }
 }
 host.replaceChildren(fragment);
}

export function mountExposure(head:HTMLElement,load:(text:string)=>Snapshot,chartTime:()=>string=()=>'1m'){
 const toggle=document.createElement('button'),strip=document.createElement('section'),tools=document.createElement('div'),info=document.createElement('div');
 toggle.type='button';toggle.textContent='GEX';toggle.ariaExpanded='false';toggle.title='Option exposure on this chart';
 head.prepend(toggle);strip.id='map-exposure';strip.hidden=true;
 strip.style.cssText='height:85px;box-sizing:border-box;background:#edf4fa;color:#163853;font:600 12px/22px system-ui;padding:2px 10px;border-bottom:1px solid #a5bacc';
 tools.style.cssText='display:flex;gap:5px;align-items:center;height:30px;overflow-x:auto;white-space:nowrap;scrollbar-width:thin';
 info.style.cssText='white-space:nowrap;overflow-x:auto;scrollbar-width:thin;height:23px';
 info.className='one-info';strip.append(tools,info);head.parentElement!.after(strip);
 function picker(name:string){
   const el=document.createElement('select');el.ariaLabel=name;el.title=name;el.style.cssText='height:25px;border:1px solid #93adc3;background:white;color:#173451;border-radius:4px;max-width:165px';
   tools.append(el);return el;
 }
 const expiry=picker('GEX expiry'),mode=picker('GEX mode'),strike=picker('GEX strike');
 for(const name of modes)mode.add(new Option(name+' GEX',name));
 const fit=document.createElement('button');
 fit.type='button';fit.textContent='Fit GEX';fit.disabled=true;
 fit.style.cssText='flex:none;border:1px solid #88aabd;background:white;border-radius:4px;padding:3px 8px;font:600 12px system-ui;cursor:pointer';
 fit.title='Fit nearby strikes and displayed levels. Recenter restores the candle view.';
 fit.onclick=()=>window.dispatchEvent(new Event('mapper-fit-exposure'));tools.append(fit);
 const layers=new Set<string>();
 for(const text of ['Heat','Walls','Major ±','Zero γ','Zero curve','ORB','EM','Max pain']){
   const b=document.createElement('button');b.type='button';b.textContent=text;
   b.style.cssText='flex:none;border-radius:4px;border:1px solid #88aabd;padding:3px 8px;font:600 12px system-ui;cursor:pointer';
   const style=()=>{
     const on=layers.has(text);b.setAttribute('aria-pressed',String(on));
     b.style.background=on?'#07546c':'white';b.style.color=on?'white':'#25445c';
   };
   if(text!=='EM'&&text!=='Max pain')layers.add(text);
   style();b.onclick=()=>{if(layers.has(text))layers.delete(text);else layers.add(text);style();show();};
   tools.append(b);
 }
 const second=document.createElement('div');second.style.cssText=tools.style.cssText;strip.insertBefore(second,info);
 function command(text:string,fn:()=>void){
   const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;second.append(b);return b;
 }
 function choice(label:string,values:string[]){
   const s=picker(label);second.append(s);
   for(const v of values)s.add(new Option(v,v));s.onchange=()=>show();return s;
 }
 function slider(label:string,start:number){
   const el=document.createElement('input');el.type='range';el.ariaLabel=label;el.title=label;
   el.min='0';el.max='100';el.value=String(start);el.style.width='64px';el.oninput=()=>show();second.append(label,el);return el;
 }
 const style=document.createElement('style');
 style.textContent=`
 #map-analytics{box-sizing:border-box;height:110px;overflow:auto;scrollbar-width:thin;border-top:1px solid #738da64d}
 #map-analytics>div{display:flex;min-width:900px;align-items:center;gap:6px;font:12px/18px system-ui}
 #map-analytics>div:first-child{height:36px}
 #map-analytics select{height:24px;color:inherit;background:inherit;border:1px solid #718ba8;border-radius:4px}
 #map-analytics option{background:#f3f8fc;color:#19354d}
 #map-analytics>div+div{gap:0;border-top:1px solid #738da64d}
 #map-analytics>div+div>div{flex:1;min-width:0;border-left:1px solid #738da64d;padding:4px 10px}
 #map-analytics>div+div>div:first-child{border-left:none;box-shadow:inset 0 2px #06b6d4}
 #map-analytics>div+div>div>*{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 #map-analytics>div+div>div>div{text-transform:uppercase;font-size:11px;letter-spacing:.035em;opacity:.85}
 #map-analytics b{font-variant-numeric:tabular-nums;font-size:13px}
 #map-analytics small{font-size:11px;opacity:.85}
 #map-analytics .gex-histogram{flex:1;height:32px;position:relative;background:linear-gradient(transparent 48%,#8299aa66 49%,#8299aa66 51%,transparent 52%)}
 #map-analytics i{position:absolute;min-height:1px;min-width:1px}
 #map-analytics i:hover{outline:1px solid currentColor}
 #map-exposure button,#map-exposure select{cursor:pointer;line-height:18px;flex:none}
 #map-exposure button:disabled{cursor:default;opacity:.55}
 #map-exposure>div:nth-child(2) button,#native-study button,#native-study select{border:1px solid #92acbf;color:#174365;background:#fff;border-radius:4px;font:600 12px system-ui;padding:4px 8px}
 #map-exposure>div:nth-child(2) button[aria-pressed=true]{background:#07546c;color:white}
 #native-study{position:absolute;right:0;top:0;bottom:0;z-index:7;width:min(430px,100%);overflow:auto;box-sizing:border-box;background:#f6fafe;color:#143550;border-left:1px solid #96afc1;font:12px/1.55 system-ui;padding:0 10px 8px;box-shadow:-3px 0 12px #102f421e}
 #native-study header{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;background:inherit;padding:6px 0;border-bottom:1px solid #99b4c7}
 #native-study table{border-collapse:collapse;width:100%;color:inherit;font:11px/1.7 Consolas,monospace;text-align:right;white-space:nowrap}
 #native-study td,#native-study th{padding:2px 4px;border-bottom:1px solid #99b4c747}
 #native-study tbody tr:hover{background:#0d9fbd22}
 #native-study p{margin:7px 0;white-space:normal}
 #native-study h3{font:700 14px system-ui;margin:10px 0 4px}
 #native-study .edge{background:#091420;border-radius:4px}
 body:has(.pane.heat[data-map-theme=dark]) #map-exposure,body:has(.pane.heat[data-map-theme=dark]) #native-study{background:#102433!important;color:#d7ebf5!important}
 body:has(.pane.heat[data-map-theme=dark]) #map-exposure span{color:#ffca77!important}`;
 strip.append(style);
 command('Light / Dark',()=>window.dispatchEvent(new Event('mapper-toggle-theme')));
 const blend=choice('Heat layers',['Combined','Liquidity only','GEX only']);
 const depth=slider('Liquidity',100),heat=slider('GEX',38);
 const path=choice('Level history',['Lines + history','Latest lines','History only']);
 command('Trading view',()=>window.dispatchEvent(new Event('mapper-fit-trading')));
 const all=command('All strikes',()=>window.dispatchEvent(new Event('mapper-fit-all')));
 const study=choice('Chart views',['Chart views','Map','Profiles','Session heat','Price pane','Expiry board','Strikes','Premium','Depth sync','ORB study','Momentum','Paper plan','Journal','Audit']);
 const guide=command('Decision guide',()=>{study.value='Chart views';openView(view==='Decision guide'?'': 'Decision guide');});
 const pick=document.createElement('input'),output=document.createElement('output');
 pick.type='file';pick.accept='.json';pick.hidden=true;output.hidden=true;
 const verify=command('Check records',()=>pick.click());
 verify.title='Local normalized JSON only · kind depth-batch (chain, batch, source, futureTick, asOf), oi or depth-units (dhan, mcx), estimated-flow (paired 1s observations), flow (venue-side CE and PE records), futures-tape (classified futures prints), charges (audit, tariff, at, entryPaise, exitPaise) or fill (book, fills, decision, maxAge, expected)';
 let flowFile:import('./gex-one.ts').FlowFile|undefined;
 const inspectFile=command('Review bursts',()=>{
   if(!flowFile)return;
   output.textContent=desk?.reviewFlow(flowFile)?'ESTIMATED file only · pinned to matched chain · Latest to exit':
     'File only · no matching continuous chain, strike and volumes within 1 s, or chart unavailable.';
 });
 const clearFile=()=>{flowFile=undefined;inspectFile.hidden=true;desk?.reviewFlow();};
 inspectFile.hidden=true;
 const dismiss=command('Dismiss',()=>{clearFile();output.textContent='';output.hidden=dismiss.hidden=true;});
 dismiss.hidden=true;second.insertBefore(output,dismiss);second.append(pick);
 pick.onchange=async()=>{
   const file=pick.files?.[0];pick.value='';if(!file)return;
   clearFile();verify.disabled=true;
   try{
     if(file.size>4*1024*1024)throw Error();
     const result=checkLocalRecords(JSON.parse(await file.text()));
     let note:string;
     if('scale' in result){
       const ratio=result.scale.reportedPerLot;
       note=('differences' in result?result.symbol+' OI · '+result.status+' · revision '+result.revision+' · '+result.differences.length+' differences':
         'Depth · '+result.unmatched+' unmatched')+' · '+result.scale.pairedDays+' paired days · '+
         (ratio===null?'no supported scale':fmt(ratio)+' reported per lot (observed only)');
     }else if('kind' in result&&result.kind==='depth-batch'){
       const q=result.expected;
       note=q.symbol+' '+q.expiry+' K '+fmt(q.strike)+' · '+(result.complete?'5×5':'partial')+' · '+
         result.books.map((b,i)=>['FUT','CE','PE'][i]+' '+b.key+' '+b.bids.length+'/'+b.asks.length+
           ' · '+fmt(b.bids[0]?.[0])+' / '+fmt(b.asks[0]?.[0])+' · last '+(b.last===null?'unknown':ist(b.last))).join(' · ')+
         ' · receipt '+ist(result.books[0].received)+' IST · no exchange clock proof';
     }else if('kind' in result&&result.kind==='futures-tape'){
       note='Submitted futures tape · '+result.symbol+' '+result.expiry+' '+result.key+' · '+result.count+
         ' prints · B/S '+fmt(result.buy)+' / '+fmt(result.sell)+' · CVD '+fmt(result.delta)+' · reported units';
     }else if('kind' in result&&result.kind==='estimated-flow'){
       flowFile=result;inspectFile.hidden=false;
       const leg=(x:typeof result.ce)=>'B/S '+fmt(x.buy)+'/'+fmt(x.sell)+' · unknown '+fmt(x.unknown)+' · CVD '+fmt(x.delta)+
         (x.pressure===null?'':' · pressure '+fmt(x.pressure*100)+'%')+(x.correction?' · counter correction, bursts withheld':
         (x.volumeBurst?' · vol burst '+fmt(x.volumeBurst.delta):'')+(x.burst?' · flow burst '+fmt(x.burst.delta):''));
       note='ESTIMATED · '+result.segment+' '+result.symbol+' '+result.expiry+' K '+fmt(result.strike)+' · CE '+leg(result.ce)+' · PE '+leg(result.pe)+
         ' · reported units · '+new Date(Number(BigInt(result.through)/1000000n)).toLocaleString('en-GB',{timeZone:'Asia/Kolkata'})+' IST';
     }else if('kind' in result&&result.kind==='flow'){
       const leg=(x:typeof result.ce)=>fmt(x.delta)+(x.burst?' (burst '+fmt(x.burst.delta)+')':'');
       note=result.segment+' '+result.symbol+' '+result.expiry+' K '+fmt(result.strike)+' · CE / PE Δ '+leg(result.ce)+' / '+leg(result.pe)+' reported · '+
         new Date(Number(BigInt(result.through)/1000000n)).toLocaleString('en-GB',{timeZone:'Asia/Kolkata'})+' IST';
     }else note='points' in result?'Fill slippage '+fmt(result.points)+' pts':'Reported charges reconcile with supplied tariff';
     output.textContent='File audit only · unverified · '+note;
   }catch{output.textContent='Records invalid or inconsistent. Check dates, units and schema (JSON up to 4 MiB).';}
   finally{verify.disabled=false;output.hidden=dismiss.hidden=false;}
 };
 const panel=document.createElement('aside');panel.id='native-study';panel.hidden=true;
 const panelHead=document.createElement('header'),panelTitle=document.createElement('strong'),body=document.createElement('div');
 const hide=command('− Minimize',()=>{study.value='Chart views';openView('');});
 panelHead.append(panelTitle,hide);panel.append(panelHead,body);
 for(const ev of ['wheel','pointerdown','mousedown','click','dblclick','keydown','pointermove'])panel.addEventListener(ev,e=>e.stopPropagation());
 let view='',version=0,unmount:(()=>void)|undefined,previous='',hoverUntil=0;
 const embedded=window.parent!==window&&location.origin==='http://127.0.0.1:18108'&&new URLSearchParams(location.search).get('feed')==='orb';
 const isStudy=()=>chartStudies.some(n=>n===view);
 function receiveStudy(e:MessageEvent){
   const name=studyRequest(e.data,e.origin,embedded&&e.source===window.parent);
   if(name===null||name===view||!name&&!liveViews.some(n=>n===view))return;
   if(name&&strip.hidden)toggleMap();
   study.value=name||'Chart views';openView(name);
 }
 const pull=document.createElement('button');pull.type='button';pull.hidden=true;pull.textContent='Read 5 levels';
 const size=document.createElement('input');size.type='number';size.min='1';size.step='1';size.value='1';
 size.style.width='64px';size.title='Book walk quantity in reported units';size.ariaLabel=size.title;size.hidden=true;
 size.oninput=()=>{previous='';show();};
 panelHead.insertBefore(size,hide);
 panelHead.insertBefore(pull,hide);
 type Batch=ReturnType<typeof commodityDepth>;
 type Shared={reference?:FutureLink;mode:'shared'|'independent';epoch:number;at:number;error:number;
   pair:import('../../backend/gex-mcx.ts').CommoditySelection|null;batch:unknown};
 let shared:Shared|undefined,requestedAt=0,appliedPair='',appliedBatch:unknown;
 function linkedOptions(){
   return book&&book.exchange_segment==='MCX_COMM'&&shared?.epoch===book.epoch?shared:undefined;
 }
 let pairKey='',batch:Batch|undefined,batchNote='',inflight:AbortController|undefined;
 function discardDepth(){
   appliedBatch=undefined;inflight?.abort();inflight=undefined;pairKey='';batch=undefined;batchNote='';pull.hidden=size.hidden=true;size.value='1';pull.disabled=false;
 }
 // A low-IV-coverage chain may still identify a valid listed pair for a separate
 // quote read. Never turn it into an active exposure model or guidance input.
 function quoteContext(){
   if(!data||!book?.tick_size||book.exchange_segment!=='MCX_COMM'||
     pending||warning||suspended||replaying()||strip.hidden||document.hidden||nativeSnapshot(data,book,Date.now())||
     !rendered||!profile||!data.series.includes(rendered)||rendered.expiry!==expiry.value||
     Date.now()>=deadline(rendered))return;
   let selected=Number(strike.value);
   if(!selected&&!Number.isFinite(profile.atm)&&!book.side){
     const latest=analytics.latest();
     const linked=latest?.at===book.at&&latest.symbol===book.symbol+' '+book.security_id?latest.book:undefined;
     const bid=linked?.bids[0]?.[0],ask=linked?.asks[0]?.[0];
     const reference=bid&&ask&&ask>bid?(bid+ask)/2:book.ltp;
     selected=nearestStrike(profile.rows,reference??NaN)?.strike??0;
     if(!selected)return;
   }
   return {row:rendered,profile,selected};
 }
 function selection(){
   const active=quoteContext();
   if(!active||!book?.tick_size||!data)return;
   const strike=book.side?book.strike!:active.selected||active.profile.atm,p=active.profile.byStrike.get(strike);
   if(!p?.CE||!p.PE)return;
   const ref=futureLinks.get(data);
   const request={symbol:book.symbol,future:ref?.id??book.security_id,expiry:active.row.expiry,strike,ce:p.CE.key,pe:p.PE.key,chainAt:data.at};
   return {key:JSON.stringify([request,book.epoch]),request,ticks:[ref?.tick??book.tick_size,p.CE.tick,p.PE.tick]};
 }
 pull.onclick=async()=>{
   const sel=selection();
   if(!sel||sel.key!==pairKey||inflight)return;
   if(linkedOptions()?.mode==='independent'){
     batchNote='Independent input · waiting for matching books.';previous='';show();return;
   }
   const run=inflight=new AbortController();
   const timer=window.setTimeout(()=>run.abort(),32000);
   batch=undefined;batchNote='Reading selected books…';pull.disabled=true;previous='';show();
   try{
     const response=await fetch('/orb-option-depth',{method:'POST',headers:{'x-mapper':'depth-read','content-type':'application/json'},
       credentials:'omit',redirect:'error',cache:'no-store',mode:'same-origin',body:JSON.stringify(sel.request),signal:run.signal});
     if(!response.ok){
       const error:unknown=await response.json().catch(()=>null);
       const detail=error&&typeof error==='object'&&'detail' in error?error.detail:null;
       if(inflight===run)batchNote=depthFailureText(response.status,detail);
       return;
     }
     const parsed=commodityDepth(await response.json(),sel.request,sel.ticks,Date.now());
     if(inflight===run&&sel.key===selection()?.key){batch=parsed;batchNote='';}
   }catch{
     if(inflight===run)batchNote='Selected depth unavailable. Check relay support and refresh the chain.';
   }finally{
     clearTimeout(timer);
     if(inflight===run){inflight=undefined;pull.disabled=false;previous='';show();}
   }
 };
 function openView(name:string){
   // A tab change is not a contract change. syncSelection enforces identity and age.
   panel.style.width='';panel.dataset.wide='false';view=name;panel.hidden=!view;panelTitle.textContent=view;previous='';guide.ariaPressed=String(name==='Decision guide');
   panel.scrollTop=0;
   if(name){
     if(name==='Expiry board'||isStudy()||!document.querySelector('.pane.heat')){
       // Keep the study readable even when the heat pane is shorter than its toolbar.
       panel.style.cssText='position:fixed;top:40px;bottom:25px;right:0;z-index:10000;width:min(430px,95vw)';
       if(name==='Expiry board')panel.style.width='min(508px,96vw)';
       document.body.append(panel);
     }else{
       panel.style.cssText='';
       document.querySelector('.pane.heat')?.append(panel);
     }
   }
   unmount?.();unmount=undefined;version++;body.replaceChildren();
   if(name)show();
   if(embedded)window.parent.postMessage({type:'lmf-study-active',name:liveViews.some(n=>n===name)?name:''},replayOrigin);
 }
 study.onchange=()=>openView(study.selectedIndex?study.value:'');
 const status=document.createElement('span');status.style.cssText='flex:none;color:#735002';tools.append(status);
 let suspended=false,pending:Snapshot|undefined,warning='',failures=0;
 // A held picture is historical only. The normal freshness checks never change.
 const historyLimit=5*60000;
 function block(message:string,retainQuote=false,partial?:{data:Snapshot;row:Series}){
   if(isStudy()&&book&&!suspended&&!replaying()&&Date.now()>=book.at&&Date.now()-book.at<=15000)return;
   if(!retainQuote)discardDepth();
   const key=partial&&view==='Expiry board'?[message,partial.row.expiry,partial.data.at].join('/'):message;
   if(view&&previous!==key){
     version++;unmount?.();unmount=undefined;previous=key;
     if(view==='Expiry board')waitingBoard(body,message,book??boardSelection,partial);
     else body.textContent='BLOCKED · '+message;
   }
 }
 function badge(message:string,held:boolean){
   status.textContent=message;
   strip.dataset.state=held?'held':'matched';
   info.style.background=held?'#ffe7b3':'';
   info.style.color=held?'#643300':'';
 }
 function syncOptions(el:HTMLSelectElement,values:string[],label:(i:number)=>string,value:string){
   // Keep native dropdowns open while values change in the background.
   if(el.length!==values.length||values.some((v,i)=>el.options[i].value!==v)){
     el.replaceChildren(...values.map((v,i)=>new Option(label(i),v)));
   }else values.forEach((_,i)=>{
     const text=label(i);
     if(el.options[i].text!==text)el.options[i].text=text;
   });
   if(el.value!==value)el.value=value;
 }
 let book:Book|undefined,range:Range=null,data:Snapshot|undefined,request:AbortController|undefined;
 let boardSelection:BoardSelection|undefined;
 let desiredExpiry='',desiredStrike='';
 let next=0,reason='Waiting for a matched underlying',timer=0,rendered:Series|undefined,profile:Profile|undefined;
 const archives=new Map<string,ReturnType<typeof sessionArchive>>();
 const histories=new Map<string,Model['history']>();
 let storageWarning='',activeScope='';
 // Read display-only history only after a live matching series arrives.
 async function restorePast(key:string,row:Series,list:Observation[],id:Promise<string>){
   const strikes=[...new Set(row.audit.map(x=>x.strike))].sort((a,b)=>a-b);
   const result:Archived[]=[];
   let boundary=row.at,bytes=0,capped=false;
   outer:for await(const page of sessionPages(await id,row.at)){
     if(histories.get(key)!==list)return;
     for(const rec of page){
       if(!rec.ok)storageWarning=' · Corrupt history skipped';
       if(rec.body===null){boundary=rec.at-1;continue;}
       try{
         const sample=decodeArchive(rec.body,key,rec.at,strikes);
         if(result.length>=4096||bytes+sample.cells.byteLength>32*1024*1024){capped=true;break outer;}
         sample.until=Math.min(sample.until,boundary);
         result.push(sample);bytes+=sample.cells.byteLength;
       }catch{boundary=rec.at-1;storageWarning=' · Invalid session history skipped';}
     }
   }
   if(histories.get(key)!==list||!result.length)return;
   const archive=sessionArchive();
   for(const item of result.reverse())archive.keep(item);
   for(const item of archives.get(key)?.items??[])archive.keep(item);
   archives.set(key,archive);
   if(capped)storageWarning=' · Session history capped';
   if(activeScope===key&&current?.history===list){previous='';show();}
 }
 function remember(snapshot:Snapshot,b:Book){
   const scopes=new Set(snapshot.series.map(row=>scopeOf(b,row)));
   for(const key of histories.keys())if(!scopes.has(key)){histories.delete(key);archives.delete(key);}
   for(const row of snapshot.series){
     const key=scopeOf(b,row);
     const id=sessionKey(key,row.audit);
     const storageIssue=()=>{storageWarning=' · History cache unavailable';};
     if(!row.levels){
       endHistory(histories.get(key),row.at);
       void id.then(k=>saveMarker(k,row.at,null,true)).catch(storageIssue);
       void saveMarker(key,row.at,null).catch(storageIssue);continue;
     }
     let entries=histories.get(key);
     if(!entries){
       const list:Observation[]=[];
       histories.set(key,list);entries=list;
       void restorePast(key,row,list,id).catch(storageIssue);
       void loadMarkers(key,row.at).then(records=>{
         if(histories.get(key)!==list||!list.length||!records.length)return;
         const older:Observation[]=[];
         for(const rec of records){
           if(rec.at<=list.at(-1)!.at-historyWindow||rec.at>=list[0].at)continue;
           if(rec.body===null){endHistory(older,rec.at);continue;}
           try{older.push(unpacked(rec.body,rec.at,row,key,older.at(-1)));}
           catch{older.length=0;}
         }
         if(!older.length)return;
         list.unshift(...older);
         if(activeScope===key&&current?.history===list){
           previous='';hideExposureTip();show();
         }
       }).catch(storageIssue);
     }
     const prev=entries.at(-1);
     if(prev&&prev.at>=row.at){void id.catch(storageIssue);continue;}
     entries.push({...observation(row,prev,key),source:row,range});
     while(entries.length&&entries[0].at<=row.at-historyWindow){
       let archive=archives.get(key);
       if(!archive){archive=sessionArchive();archives.set(key,archive);}
       archive.keep(entries.shift()!);
     }
     const summary=encodeArchive(entries.at(-1)!);
     void id.then(k=>saveMarker(k,row.at,summary,true)).catch(storageIssue);
     void saveMarker(key,row.at,packed(row)).catch(storageIssue);
   }
 }
 function clear(message:string){
   hideExposureTip();
   fit.disabled=all.disabled=true;
   block(message);
   if(current){current=undefined;redraw();}
   badge(message,true);info.textContent='GEX unavailable · '+message;info.title=message;hoverUntil=0;
   if(rendered||!data){expiry.replaceChildren();strike.replaceChildren();rendered=undefined;profile=undefined;}
 }
 function show(){
   if(strip.hidden)return;
   try{
     showChart();
     syncSelection(Date.now());
     if(isStudy()){
       if(!panel.isConnected)document.querySelector('.pane.heat')?.append(panel);
       const now=Date.now();
       if(!book||suspended||replaying()||now<book.at||now-book.at>15000){block(replaying()?'Replay paused':!book||suspended?reason:'Stale book');return;}
       const active=current&&!frozen(current)&&data&&current.asOf<=book.at?current:undefined;
       const d=analytics.latest();
       const key=[view,view==='Depth sync'?book.at:Math.floor(book.at/1000),active?.row.at,active?.row.expiry,active?.selected,range?.last?.at,book.ltp===undefined,
         active?Math.floor(now/1000):status.textContent].join('/');
       if(previous!==key){
         previous=key;
         chartStudy(body,view,book,range,d?.at===book.at&&d.symbol===book.symbol+' '+book.security_id?d.book:undefined,
           active?data:undefined,active,status.textContent??reason,now,batch,batchNote,quoteContext(),size.valueAsNumber,linkedOptions()?.mode==='independent');
       }
     }
   }catch(error){
     if(!isStudy())throw error;
     previous='';body.textContent='BLOCKED · Invalid chart study data';
   }finally{updateDesk();}
 }
 function showChart(){
   const now=Date.now();
   if(!book||replaying())return clear(replaying()?'Paused in replay':reason);
   if(pending&&!suspended){
     const state=stageExposure(data,pending,book,now);
     if(state==='ready'){
       const old=data&&studyInputs.get(data)?.report,fresh=studyInputs.get(pending);
       if(old&&fresh&&!fresh.prior){
         const a=old.metrics,b=fresh.report.metrics;
         if(a.sequence?.domain&&a.sequence.domain===b.sequence?.domain&&a.futureKey===b.futureKey&&
            a.sessionOpen===b.sessionOpen&&a.capture===b.capture&&old.levels.master===fresh.report.levels.master&&
            old.levels.calendar===fresh.report.levels.calendar&&BigInt(a.sequence.value)+1n===BigInt(b.sequence.value))fresh.prior=old;
       }
       if(!fresh)commodityIntervals(pending,warning?undefined:data);
       data=pending;pending=undefined;warning='';failures=0;remember(data,book);
     }else if(state!=='pending'){
       pending=undefined;warning='Chain rejected · '+state;
       if(state==='mismatch'||state==='clock')return reset(warning);
     }
   }
   if(!data)return clear(suspended?reason:pending?'Waiting for next book':warning||reason);
   if(book.at>now)return clear('Waiting for book receipt time');
   const issue=nativeSnapshot(data,book,now);
   if(issue==='Different futures contract'||issue==='Waiting for next book')return reset(issue);
   const held=suspended?reason:issue||warning;
   if(now-data.at>historyLimit){
     clear('Last match over 5 min old · '+held);return;
   }
   const owner=linkedOptions(),target=book.side?undefined:owner?.pair;
   if(target&&target.chainAt===data.at&&target.symbol===book.symbol&&target.future===book.security_id){
     const stamp=JSON.stringify([book.epoch,target]);
     if(appliedPair!==stamp){
       const r=data.series.find(s=>s.expiry===target.expiry);
       if(r&&r.audit.some(t=>t.strike===target.strike&&t.right==='CE'&&t.key===target.ce)&&
          r.audit.some(t=>t.strike===target.strike&&t.right==='PE'&&t.key===target.pe)){
         appliedPair=stamp;
         const alreadySelected=selection()?.request;
         if((alreadySelected?.ce!==target.ce||alreadySelected?.pe!==target.pe)&&
            (expiry.value!==target.expiry||Number(strike.value)!==target.strike)){
           desiredExpiry=target.expiry;desiredStrike=String(target.strike);
           expiry.value=desiredExpiry;rendered=undefined;
         }
       }
     }
   }
   expiry.disabled=strike.disabled=!!book.side;
   if(book.side){desiredStrike=String(book.strike);desiredExpiry=book.expiry!;}
   const wanted=book.side?desiredExpiry:expiry.value||desiredExpiry;
   const row=wanted?data.series.find(s=>s.expiry===wanted):data.series[0];
   if(!row){
     // A missing expiry must never silently move the trader to another series.
     clear('Expiry '+wanted+' unavailable · select a listed date');
     const dates=data.series.map(s=>s.expiry);
     syncOptions(expiry,['',...dates],i=>i?dates[i-1]:'Select expiry','');
     return;
   }
   desiredExpiry=row.expiry;
   activeScope=scopeOf(book,row);
   const history=histories.get(activeScope)??[];
   if(rendered!==row){
     syncOptions(expiry,data.series.map(s=>s.expiry),i=>data!.series[i].expiry,row.expiry);
     hoverUntil=0;
     profile=row.levels&&history.at(-1)?.at===row.at?history.at(-1)!.profile:strikeValues(row);rendered=row;
     const rows=profile.rows;
     if(desiredStrike&&!profile.byStrike.has(Number(desiredStrike))){
       if(book.side)return clear('Selected option absent from this expiry');
       desiredStrike='';
     }
     syncOptions(strike,['',...rows.map(x=>String(x.strike))],i=>{
       if(!i)return 'All strikes ('+rows.length+')';
       const x=rows[i-1];
       return fmt(x.strike)+'   CE '+fmt(x.Calls)+'   PE '+fmt(x.Puts);
     },desiredStrike);
   }
   const l=row.levels,p=profile!,which=mode.value as Mode,x=p.rows.find(k=>k.strike===Number(strike.value));
   const age=Math.floor((Date.now()-row.received)/1000);
   const stamp=ist(row.received)+' IST';
   const prefix=(held?'HELD · '+stamp+' · '+held+' · ':'')+(linkedAxis(book)?'Linked '+(isCash(row)?'spot':'future')+' · separate scale · ':'');
   badge((held?'HELD · ':'')+'Chain '+age+'s · '+(100*row.coverage).toFixed(1)+(isCash(row)?'% declared OI coverage':'% OI fitted')+(pending?' · syncing':''),!!held);
   const details=x?['K '+fmt(x.strike),'CE '+fmt(x.Calls),'PE '+fmt(x.Puts),'Net '+fmt(x.Net),'Unsigned '+fmt(x.Unsigned),
     'CE / PE OI '+fmt(x.CE?.contracts)+' / '+fmt(x.PE?.contracts)]:[];
   fit.disabled=all.disabled=!l||linkedAxis(book);
   if(!l){
     hideExposureTip();
     const why=!row.parity?row.fitIssue??'No unique majority of 3+ CE/PE pairs':!row.oi?'No OI':
       row.coverage<.8?'Below 80% OI coverage':'Need fitted OI on both sides';
     // Keep only an explicitly frozen same-contract view. Never refresh its
     // receipt, feed it to guidance, or bridge an invalid history interval.
     if(current&&(current.row.expiry!==row.expiry||now-current.row.received>historyLimit||
        current.mode!==which||current.selected!==Number(strike.value)))current=undefined;
     if(current)current.held=true;
     redraw();
     const label=current?'HELD '+ist(current.row.received)+' IST':'GEX unavailable';
     badge(label+' · '+(100*row.coverage).toFixed(1)+'% OI fitted',true);
     block(view==='Expiry board'&&(held||pending)?'Waiting for fresh matched quotes · '+(held||'syncing'):why,true,
       !held&&!pending&&view==='Expiry board'?{data,row}:undefined);
     info.title=info.textContent=prefix+[why,row.used+' / '+row.oi+' OI fitted',row.fitPairs+' pairs',
       'Max pain (OI) '+(row.pain?.levels.map(fmt).join(' / ')||'—'),...details].join('   ·   ');return;
   }
   const text=[...details,'Net '+fmt(l.net),'Gross '+fmt(l.gross),'Call wall '+fmt(l.callWall),'Put wall '+fmt(l.putWall),
      'Zero γ '+(l.flips.map(fmt).join(' / ')||'none in ±10%'),'Max pain '+(row.pain?.levels.map(fmt).join(' / ')||'—'),
      'EM ±'+fmt(p.move)+' to expiry','ORB '+(range?fmt(range.lower)+'–'+fmt(range.upper):'—'),
      (isCash(row)?'Spot ':'Fitted future ')+fmt(row.price),'CE+ PE− assumed · '+l.units+' · '+row.fitPairs+' / '+p.rows.length+' modeled pairs'].join('   ·   ');
   if(held||Date.now()>hoverUntil||current?.held)info.textContent=prefix+text+storageWarning;
   info.title=prefix+text+' · Hover GEX bars for 15/30/60m changes. EM uses the ATM '+fmt(p.atm)+' call + put quote midpoints. Zero curve uses signed OI and frozen IV.';
   if(held||current?.row!==row||current.mode!==which)hideExposureTip();
   const referenceTick=futureLinks.get(data)?.tick??(studyInputs.get(data)?.report.metrics as {spotTick?:number}|undefined)?.spotTick;
   current={book,referenceTick:typeof referenceTick==='number'&&Number.isFinite(referenceTick)&&referenceTick>0?referenceTick:undefined,separateAxis:linkedAxis(book),linked:studyInputs.get(data)?.depth,scope:activeScope,market:linkedAxis(book)?'':'dhan:'+book.exchange_segment+':'+book.security_id,row,profile:p,selected:x?.strike??0,
     mode:which,layers,history,past:archives.get(activeScope)?.items??[],trimmed:archives.get(activeScope)?.trimmed??false,range:held?current?.range??null:range,held:!!held,
     asOf:held?current?.asOf??data.at:book.at,paths:path.value,
     liquidity:blend.value==='GEX only'?0:Number(depth.value)/100,
     heat:blend.value==='Liquidity only'?0:Number(heat.value)/100,
     hover:s=>{info.textContent=prefix+s;hoverUntil=Date.now()+1300;},until:Math.min(book.at+15000,...data.series.map(deadline))};
   if(held)block(prefix+'waiting for fresh data');
   else if(view==='Expiry board'&&pending)block('Waiting for next book',true);
   else if(isStudy()){redraw();return;}
   else if(linkedAxis(book)&&['Paper plan','Journal','Decision guide'].includes(view))
     block('Linked analysis only · separate price scales · paper guidance disabled',true);
   else if(book.ltp===undefined&&['Paper plan','Journal'].includes(view))
     block('Book only · trade stale or ambiguous');
   else if(view){
     const location=view==='Decision guide'||view==='Expiry board'?guideLocation(range,l,book.ltp):undefined;
     const key=[view,row.expiry,row.at,which,x?.strike,range?.last?.at,book.ltp===undefined,
       location?.outside,location?.room,Array.from(layers).join()].join('/');
     if(previous!==key){
       previous=key;const token=++version;
       unmount?.();unmount=undefined;
       const expanded=view==='Expiry board'?Array.from(body.querySelectorAll('details'),node=>node.open):[];
       const target=document.createElement('div');body.replaceChildren(target);
       const selected=current;
       void displayStudy(view,target,selected,data,book,k=>{
         if(version!==token||frozen(selected)||selected.book.side||pending)return;
         if(!data?.series.find(s=>s.expiry===(k.expiry||row.expiry))?.audit.some(leg=>leg.strike===k.strike))return;
         if(k.expiry)desiredExpiry=expiry.value=k.expiry;
         show();desiredStrike=strike.value=String(k.strike);show();publishChoice();
       }).then(destroy=>{if(version===token)unmount=destroy;else destroy?.();}).catch(()=>{
         if(version===token)target.textContent='View unavailable · check the current input';
       });
       if(expanded.length)target.querySelectorAll('details').forEach((node,i)=>node.open=!!expanded[i]);
     }
   }
   redraw();
 }
 function reset(message:string){
   if(message==='Selection changed')boardSelection=undefined;
   desk?.reset();discardDepth();
   suspended=false;request?.abort();request=undefined;book=undefined;data=undefined;histories.clear();archives.clear();activeScope='';next=0;
   pending=undefined;warning='';failures=0;next=0;
   reason=message;clear(reason);analytics.render(current);
 }
 async function refresh(){
   if(suspended||strip.hidden||document.hidden||replaying()||pending)return;
   if(!book||Date.now()-book.at>15000||!supportedBook(book)||request||Date.now()<next)return;
   const basis=book,cash=basis.exchange_segment!=='MCX_COMM',owner=linkedOptions();
   if(basis.side&&!cash&&(!owner?.reference||owner.mode!=='independent'))return;
   if(owner&&(!owner.at||owner.at===data?.at))return;
   next=Date.now()+30000;
   const run=request=new AbortController();
   const timeout=window.setTimeout(()=>run.abort(),90000);
   if(!data){reason=cash?'Reading linked option publication…':'Reading MCX chain…';clear(reason);}
   try{
     const response=cash?await fetch('/api/v3/gex/publication',{credentials:'omit',mode:'same-origin',cache:'no-store',redirect:'error',signal:run.signal}):await fetch('/orb-mcx',{method:'POST',headers:{'x-mapper':'mcx-read'},credentials:'omit',mode:'same-origin',cache:'no-store',redirect:'error',signal:run.signal});
     if(!response.ok)throw Error(String(response.status));
     if(cash&&!response.headers.has('x-gex-sha256'))throw Error('Missing publication pin');
     const text=await response.text();
     if(request!==run)return;
     if(replaying()||document.hidden){next=0;return;}
     const snapshot=cash?await cashExposure(text,response.headers.get('x-gex-sha256')??'',basis):load(text);
     if(!book||request!==run)return;
     if(document.hidden||replaying()){next=0;return;}
     if(cash&&cashVersion!==undefined&&cashVersion!==studyInputs.get(snapshot)?.pin){next=0;return;}
     if(!cash)attachFuture(snapshot,basis,owner?.reference);
     if(owner&&snapshot.at!==linkedOptions()?.at){next=0;return;}
     if(cash&&data&&snapshot.at===data.at&&studyInputs.get(snapshot)?.pin===studyInputs.get(data)?.pin){
       next=Date.now()+1000;return;
     }
     if(cash)next=Date.now()+Math.max(1000,Math.min(30000,Math.floor((deadline(snapshot.series[0])-Date.now())/2)));
     pending=snapshot;
     show();
   }catch(e){
     if(request!==run)return;
     const code=e instanceof Error?e.message:'';
     if(cash&&code==='503'){
       reset('Cash publisher unavailable. Waiting for a fresh, policy-matched session.');next=Date.now()+5000;return;
     }
     if(['404','405'].includes(code)){
       reset(cash?'Linked NSE/BSE publication unavailable':'Host lacks MCX chain route');next=Date.now()+60000;return;
     }
     if(['403','409'].includes(code)){reset('Session or contract unavailable');next=Date.now()+30000;return;}
     warning=code==='429'?'Chain busy · retrying':cash?'Linked cash publication unavailable or invalid · retrying':'Chain read failed · retrying';
     next=Date.now()+Math.min(30000,5000*2**Math.min(3,failures++));
     show();
   }finally{
     clearTimeout(timeout);
     if(request===run){request=undefined;next=Math.max(next,Date.now()+(cash?1000:5000));}
   }
 }
 function tick(){
   if(pending&&Date.now()-pending.at>lifetime)pending=undefined;
   if(isStudy()||view==='Expiry board'||!current||!data||!book||replaying()||pending||frozen(current)||hoverUntil&&Date.now()>hoverUntil){
     if(hoverUntil&&Date.now()>hoverUntil)hoverUntil=0;
     show();
   }else{
     status.textContent='Chain '+Math.floor((Date.now()-current.row.received)/1000)+'s · '+(100*current.row.coverage).toFixed(1)+(isCash(current.row)?'% declared OI coverage':'% OI fitted');
   }
   updateDesk();
   void refresh();
 }
 // Only a deliberate selection may replace a running shared pair.
 function publishChoice(){
   const owner=linkedOptions(),req=selection();
   if(owner?.mode!=='shared'||!req||owner.at!==req.request.chainAt)return;
   if(!owner.pair||owner.pair.ce!==req.request.ce||owner.pair.pe!==req.request.pe)pull.click();
 }
 expiry.onchange=()=>{desiredExpiry=expiry.value;show();publishChoice();fit.click();};
 mode.onchange=()=>{hoverUntil=0;show();};
 strike.onchange=()=>{desiredStrike=strike.value;hoverUntil=0;show();publishChoice();if(desiredStrike)fit.click();};
 const analytics=dashboard(strip,chartTime);
 const expand=document.createElement('button');expand.type='button';
 expand.title='Show or hide the lower analytics and liquidity panels';expand.setAttribute('aria-controls','map-analytics');toggle.after(expand);
 let expanded=true;
 const chooseTime=(at?:number)=>{
   if(flowFile&&desk&&!desk.reviewingFile())output.textContent='ESTIMATED file only · Review bursts to match again';
   inspectAt=at;review=undefined;
   const point=current&&at!==undefined?atCursor(current.history,at):undefined;
   if(point?.source&&current&&at!==undefined){
     review={...current,linked:undefined,row:point.source,profile:point.profile,history:current.history.filter(x=>x.at<=at),
       range:point.range??null,asOf:at,held:false,until:Infinity};
   }
   analytics.render(displayed(),true);redraw();
 };
 function syncSelection(now:number){
       const selected=selection();
       if((selected?.key??'')!==pairKey){
         discardDepth();pairKey=selected?.key??'';previous='';
       }
       size.hidden=view!=='Depth sync'||!selected;pull.hidden=size.hidden||linkedOptions()?.mode==='independent';
       if(batch&&(batch[0].received>now||now-batch[0].received>depthLifetime)){
         batch=undefined;batchNote='Quote snapshot expired. Read again for fresh books.';previous='';
       }
   const owner=linkedOptions();
   if(owner&&owner.at!==selected?.request.chainAt)batch=undefined;
   if(owner&&selected&&owner.at===selected.request.chainAt&&!inflight){
     if(owner.batch&&owner.batch!==appliedBatch){
       appliedBatch=owner.batch;
       try{
         batch=commodityDepth(owner.batch,selected.request,selected.ticks,now);batchNote='';previous='';
       }catch{batch=undefined;batchNote='No fresh shared books for this selection.';}
     }else if(!owner.batch){
       batch=undefined;appliedBatch=undefined;
       if(owner.error)batchNote=depthFailureText(owner.error,null);
       if(owner.mode==='shared'&&!owner.pair&&!owner.error&&requestedAt!==owner.at){
         requestedAt=owner.at;
         queueMicrotask(()=>{if(linkedOptions()===owner&&pairKey===selected.key)pull.click();});
       }
     }
   }
   return selected;
 }
 function premiumView(now:number):PremiumView|undefined{
   if(strip.hidden||suspended||document.hidden||replaying()||!book||!data||pending||warning||
      now<book.at||now-book.at>15000)return;
   const sel=syncSelection(now);
   const live=current&&!frozen(current)&&current.row===rendered?current:undefined;
   const r=sel?rendered:live?.row;
   const k=book.side?book.strike:sel?.request.strike??(live?.selected||live?.profile.atm);
   if(!r||!k||!profile||!data.series.includes(r)||now>=deadline(r)||nativeSnapshot(data,book,now))return;
   const pair=profile.byStrike.get(k);
   if(!pair)return;
   const sync=live?.linked;
   const linked=sync&&BigInt(sync.validUntil)>=BigInt(now)*1000000n?sync.books:undefined;
   const display=premiumInputs.get(data),full=display?.full;
   const snapshots=full&&full.expiry===r.expiry&&full.strike===k&&BigInt(full.validUntil)>=BigInt(now)*1000000n?full.books:undefined;
   const leg=(side:'CE'|'PE')=>{
     const quote=pair[side];
     if(!quote)return;
     const cash=linked?.find(x=>x.kind===side&&x.key===quote.key&&x.expiry===r.expiry&&x.strike===k);
     const mcx=sel&&batch?.find(x=>x.key===quote.key);
     const provider=!cash?snapshots?.find(x=>x.key===quote.key):undefined;
     const depth=cash??provider??mcx;
     const lastTrades=(mcx?.lastTrades??display?.observations.get(quote.key))?.filter(t=>now>=t.received&&now-t.at<=depthLifetime).slice(-8);
     const clock=(studyInputs.get(data!)?.report.metrics as {tradeSeconds?:Record<string,number>}|undefined)?.tradeSeconds?.[quote.key];
     const last=cash?typeof clock==='number'&&Number.isSafeInteger(clock)&&clock>0&&BigInt(clock)*1000000000n<=BigInt(cash.received)?
       clock*1000:null:provider?provider.last:mcx?.last;
     return {key:quote.key,bid:quote.quoted?quote.bid:undefined,ask:quote.quoted?quote.ask:undefined,
       depth,last,lastTrades,full:!!provider,trades:(mcx?.trades??studyInputs.get(data!)?.prints?.get(quote.key))?.filter(t=>now>=t.at&&now-t.at<=depthLifetime),
       received:cash||provider?Number(BigInt((cash??provider)!.received)/1000000n):mcx?.received};
   };
   return {symbol:book.symbol,strike:k,expiry:r.expiry,at:r.received,CE:leg('CE'),PE:leg('PE'),
     manual:!!sel&&linkedOptions()?.mode!=='independent',busy:!!inflight,note:sel?batchNote:display?.localClock?'Chain clock · local receipt only':''};
 }
 desk=oneDesk(strip,second,tools,chooseTime,redraw,()=>pull.click(),expiry,mode,summaryInput);
 function updateDesk(){
   const live=!replaying()&&current&&!frozen(current)&&data&&book&&current.row===rendered
     &&data.series.includes(current.row)&&!pending&&!warning&&!suspended&&!document.hidden;
   const evidence=live&&current&&data&&book&&!linkedAxis(book)?guideEvidence(current,data,book):undefined;
   desk?.update(replaying()?undefined:current,current?frozen(current):true,premiumView(Date.now()),evidence,
     replaying()?'Replay · live option books paused':suspended?reason:!data?(warning||reason):
       !book||Date.now()-book.at>15000?'No fresh underlying book':warning||'');
   analytics.render(displayed());
 }

 try{expanded=(localStorage.getItem('mapper-analytics')??String(expanded))==='true';}catch{/* local storage optional */}
 function layout(){
   analytics.area.hidden=!expanded;
   expand.hidden=strip.hidden;expand.ariaExpanded=String(expanded);expand.textContent=expanded?'Analytics −':'Analytics +';
   desk?.layout(!strip.hidden,expanded);
   const size=expanded?'calc(119px + var(--one-floor) - var(--one-save,0px))':'calc(119px - var(--one-save,0px))';
   strip.style.height='119px';
   document.getElementById('app')!.style.setProperty('--map-gex-height',strip.hidden?'0px':('calc('+size+' + var(--one-adjust,0px))'));
   analytics.render(displayed(),true);
   window.dispatchEvent(new Event('resize'));
 }
 expand.onclick=()=>{
   expanded=!expanded;layout();
   try{localStorage.setItem('mapper-analytics',String(expanded));}catch{/* optional */}
 };
 analytics.area.onchange=()=>analytics.render(displayed(),true);
 function toggleMap(){
   strip.hidden=!strip.hidden;toggle.ariaExpanded=String(!strip.hidden);
   toggle.textContent=strip.hidden?'GEX':'GEX −';
   layout();
   if(strip.hidden){clearInterval(timer);openView('');study.value='Chart views';const saved=book;reset('Waiting for next book');book=saved;}
   else{next=0;tick();timer=window.setInterval(tick,1000);}
   window.dispatchEvent(new Event('resize'));
 }
 const resumeVisible=()=>{
   if(document.hidden||strip.hidden||replaying())return;
   next=0;tick();
 };
 document.addEventListener('visibilitychange',resumeVisible);
 toggle.onclick=()=>{
   toggleMap();
   try{sessionStorage.setItem('mapper-gex-collapsed',String(strip.hidden));}catch{/* private browsing */}
 };
 let collapsed=false;
 try{collapsed=sessionStorage.getItem('mapper-gex-collapsed')==='true';}catch{/* private browsing */}
 if(!collapsed)toggleMap();else layout();
 if(embedded){
   window.addEventListener('message',receiveStudy);
   window.parent.postMessage({type:'lmf-study-ready'},replayOrigin);
 }
 let cashVersion:string|undefined;
 return {
   publication(token:unknown){
     const version=typeof token==='string'&&/^[a-f0-9]{64}$/.test(token)?token:'';
     if(cashVersion===version)return;
     cashVersion=version;
     if(book&&book.exchange_segment!=='MCX_COMM'){
       next=0;
       if(!version&&(data||pending||request)){
         const keep=book;reset('Waiting for a current cash publication');book=keep;updateDesk();
       }
     }
   },
   depth:analytics.depth,
   selection(i:Pick<Book,'symbol'|'exchange_segment'|'security_id'|'expiry'|'side'>&{strike?:number}){
     // A selection identifies the chart. It never establishes quote freshness.
     boardSelection=i;
     if(view==='Expiry board'&&!book){previous='';show();}
     desk?.selection([i.symbol,i.exchange_segment+':'+i.security_id,i.expiry,i.strike||'',i.side].filter(Boolean).join(' · '));
   },
   options(value:unknown,epoch:unknown){
     const incoming=value as Shared|undefined;
     if(!incoming||!Number.isSafeInteger(epoch)||incoming.epoch!==epoch||
       !['shared','independent'].includes(incoming.mode)||!Number.isSafeInteger(incoming.at)||incoming.at<0){
       if(shared){shared=undefined;reset('Shared option source changed');}
       return;
     }
     const changed=!shared||shared.epoch!==epoch||shared.at!==incoming.at;
     if(changed){
       next=0;requestedAt=0;appliedPair='';discardDepth();
       if(pending&&pending.at!==incoming.at)pending=undefined;
     }
     const pairChanged=JSON.stringify(shared?.pair)!==JSON.stringify(incoming.pair);
     shared=incoming;
     if(!changed&&pairChanged&&book?.epoch===epoch)queueMicrotask(show);
     if(!incoming.at){
       if(data||pending||request)reset('Waiting for a fresh shared option chain');
       reason='Waiting for a fresh shared option chain';
     }
   },
   observe(b:Book,r:Range,gap:boolean){
     boardSelection=b;
     if(book&&(b.epoch!==book.epoch||b.symbol!==book.symbol||b.exchange_segment!==book.exchange_segment||b.security_id!==book.security_id||b.expiry!==book.expiry||b.at<book.at))reset('Book changed');
     // Depth gaps invalidate flow. The independent, dated option snapshot
     // remains usable on the same future and epoch when its own checks pass.
     if(gap){discardDepth();previous='';if(view==='Depth sync')body.textContent='Waiting for fresh depth after a gap';}
     if(b.epoch!==book?.epoch||b.security_id!==book?.security_id){
       desiredExpiry='';desiredStrike='';
       if(b.side)desk?.leg(rightOf(b)??'CE');
     }
     const resume=suspended||current?.held||b.ltp!==undefined&&book?.ltp===undefined||b.ltp===undefined&&book?.ltp!==undefined;
     suspended=false;book=b;range=linkedAxis(b)?null:r;
     if(!supportedBook(b))reset('Select a supported chart contract');
     if(!book||strip.hidden)return;
     if(gap||pending||resume||data&&(!current||current.range!==range)||isStudy()&&(!previous||gap)||view==='Decision guide')show();
     if(current&&data&&!frozen(current)){
       current.book=b;
       current.asOf=b.at;
       current.until=Math.min(b.at+15000,...data.series.map(deadline));
     }
   },
   idle(){
     if(!book||book.ltp===undefined)return;
     book={...book};delete book.ltp;previous='';show();
   },
   hold(message:string,keepDepth=false){
     if(!keepDepth)analytics.depth();
     // The book can outlive the last trade. Freeze the last matched picture,
     // retaining an in-flight independent read only for a transient stale hold.
     // Recovery must satisfy identity, epoch, book, receipt and chain clocks.
     if(book&&/^(Stale ORB trade|Stale last trade|Stale snapshot|Stale ORB snapshot|Stale book time)$/.test(message)){
       suspended=true;reason=message;show();
     }else reset(message);
   },
   close(){document.removeEventListener('visibilitychange',resumeVisible);desk?.destroy();desk=undefined;window.removeEventListener('message',receiveStudy);clearInterval(timer);reset('Closed');panel.remove();strip.remove();toggle.remove();}
 };
}

export function exposureBounds(market:string,mark:number,all=false){
 const a=current;
 if(!a||a.market!==market||replaying()||!(mark>0))return null;
 const {profile,row,layers,range,selected}=a,l=row.levels!;
 const major=a.history.at(-1);
 const nearest=profile.rows.filter(r=>r.Net!==null).map(r=>r.strike)
   .sort((u,v)=>Math.abs(u-mark)-Math.abs(v-mark)).slice(0,9);
 const prices=all?[mark,profile.rows[0].strike,profile.rows.at(-1)!.strike]:[mark,...nearest];
 if(selected)prices.push(selected);
 if(layers.has('Walls'))prices.push(l.callWall??mark,l.putWall??mark);
 if(layers.has('Major ±')&&major)prices.push(major.plus??mark,major.minus??mark);
 if(layers.has('Zero γ'))prices.push(...l.flips);
 if(layers.has('EM')&&profile.move)prices.push(row.price-profile.move,row.price+profile.move);
 if(layers.has('Max pain'))prices.push(...row.pain?.levels??[]);
 if(layers.has('ORB')&&range)prices.push(range.upper,range.lower);
 const lo=Math.min(...prices),hi=Math.max(...prices),pad=(hi-lo)*.16;
 return hi>lo?{p0:Math.max(0,lo-pad),p1:hi+pad}:null;
}

// CSS pixel coordinates supplied by HeatPane, including on pan, zoom and resize.
export function paintSessionHeat(c:CanvasRenderingContext2D,market:string,w:number,h:number,x:(at:number)=>number,y:(price:number)=>number,dark=false){
 const a=displayed();
 if(!a||market!==a.market||replaying())return;
 const {profile,mode,layers,selected}=a,history=[...a.past,...a.history];
 const visible=(k:number)=>!selected||selected===k;
 const scale=profile.rows.reduce((m,r)=>Math.max(m,Math.abs(r[mode]??0)),0)||1;
 const green=dark?'#68cf7a':'#087853',purple=dark?'#cd81ea':'#b51d79';
 c.save();c.beginPath();c.rect(0,0,w,h);c.clip();
 // Only paint observed intervals. Leave gaps and pre-load history empty.
 if(a.heat&&layers.has('Heat')){
   for(let i=0;i<history.length;i++){
     const item=history[i],left=x(item.at),right=x(Math.min(item.until,history[i+1]?.at??a.asOf));
     if(left>w||right<=0||right<=left)continue;
     const rows='profile' in item?item.profile.rows:null,cells='cells' in item?item.cells:null;
     const n=rows?rows.length:cells!.length/8,col=1+modes.indexOf(mode);
     const strike=(j:number)=>rows?rows[j].strike:cells![8*j];
     for(let j=0;j<n;j++){
       const v=rows?rows[j][mode]:cells![8*j+col],k=strike(j);
       if(!v||!visible(k))continue;
       const top=j+1<n?y((k+strike(j+1))/2):y(k)-2;
       const bottom=j?y((k+strike(j-1))/2):y(k)+2;
       c.globalAlpha=a.heat*Math.min(1,Math.abs(v)/scale);c.fillStyle=v<0?purple:green;
       c.fillRect(left,top,right-left,bottom-top);
     }
   }
   c.globalAlpha=1;
 }
 c.restore();
}
export function paintExposure(c:CanvasRenderingContext2D,market:string,w:number,h:number,end:number,
 width:number,x:(at:number)=>number,y:(price:number)=>number,dark=false){
 const a=displayed();
 if(!a||market!==a.market||replaying())return;
 desk?.paint(c,w,h,x,y,dark,a);
 const {row,profile,mode,layers,range,selected,history}=a,l=row.levels!;
 const visible=(k:number)=>!selected||selected===k;
 const green=dark?'#68cf7a':'#087853',purple=dark?'#cd81ea':'#843fa3',gold=dark?'#ffc16b':'#a44d00',blue=dark?'#39afdc':'#006d98';
 const peak=(p:Profile)=>p.rows.reduce((m,r)=>Math.max(m,Math.abs(r[mode]??0)),0);
 const scale=peak(profile)||1;
 const line=(x0:number,y0:number,x1:number,y1:number,color:string)=>{
   c.strokeStyle=color;c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke();
 };
 c.save();c.beginPath();c.rect(0,0,w,h);c.clip();
 c.font='600 10px system-ui';c.textBaseline='middle';c.textAlign='right';
 if(a.paths!=='Latest lines'){
   const timeline=[...a.past,...history];
   for(const [field,color] of [['call','#008b86'],['put','#7951c4'],['plus',green],['minus','#bd1977'],['flip',gold]] as const){
     if(!layers.has(field==='flip'?'Zero γ':field==='plus'||field==='minus'?'Major ±':'Walls'))continue;
     c.setLineDash(field==='flip'?[5,4]:[]);c.lineWidth=1.7;
     for(let i=0;i<timeline.length;i++){
       const r=timeline[i],price=r[field],next=timeline[i+1];if(price==null||x(r.until)<0||x(r.at)>w||r.at>a.asOf)continue;
       const right=Math.min(r.until,next?.at??a.asOf);
       line(x(r.at),y(price),x(right),y(price),color);
       if(next&&next.at===right&&next[field]!=null)line(x(right),y(price),x(right),y(next[field]!),color);
     }
     c.setLineDash([]);c.lineWidth=1;
   }
 }
 const levels=new Map<number,{label:string;color:string}>();
 function add(k:number|null,label:string,color:string){
   if(k===null||!Number.isFinite(k))return;
   const old=levels.get(k);levels.set(k,{label:old?old.label+' / '+label:label,color});
 }
 if(a.paths!=='History only'&&layers.has('Walls')){add(l.callWall,'CE wall','#007770');add(l.putWall,'PE wall','#7042ad');}
 const now=history.at(-1);
 if(a.paths!=='History only'&&layers.has('Major ±')&&now){add(now.plus,'Major +','#00734e');add(now.minus,'Major −','#af176e');}
 if(a.paths!=='History only'&&layers.has('Zero γ'))for(const k of l.flips)add(k,k===l.nearestZeroGamma?'Zero γ':'Other γ',gold);
 if(layers.has('ORB')&&range){add(range.upper,'ORH',blue);add(range.lower,'ORL',blue);}
 if(layers.has('EM')&&profile.move){add(row.price+profile.move,'EM+',blue);add(row.price-profile.move,'EM−',blue);}
 if(layers.has('Max pain'))for(const k of row.pain?.levels??[])add(k,'Max pain','#4e5768');
 if(selected)add(selected,'K',purple);
 const tags:number[]=[];
 for(const [price,{label,color}] of levels){
   const py=y(price);if(py<0||py>h)continue;
   c.setLineDash(label.includes('Zero')||label.startsWith('OR')?[5,4]:[]);
   line(a.paths==='Latest lines'||label.startsWith('OR')?0:Math.max(0,x(row.at)),py,w,py,color);c.setLineDash([]);
   const text=label+' '+fmt(price),tw=c.measureText(text).width+8;
   const tx=w-14;
   let labelY=Math.max(8,Math.min(h-8,py));
   for(let step=1;step<=tags.length+1&&tags.some(y=>Math.abs(y-labelY)<15);step++){
     const free=[py+15*step,py-15*step].find(q=>q>7&&q<h-7&&tags.every(y=>Math.abs(y-q)>=15));
     if(free!==undefined){labelY=free;break;}
   }
   if(tx<tw||tags.some(y=>Math.abs(y-labelY)<15))continue;
   if(labelY!==py)line(tx,labelY,w-2,py,color);
   tags.push(labelY);c.fillStyle=color;c.fillRect(tx-tw,labelY-7,tw,14);c.fillStyle='white';c.fillText(text,tx-4,labelY);
 }
 c.restore();
 if(inspectAt===undefined&&frozen(a)){
   c.save();c.fillStyle='#ffe7b3';c.fillRect(4,h-24,170,20);
   c.font='bold 11px system-ui';c.fillStyle='#643300';c.textAlign='left';
   c.fillText('GEX HELD · '+ist(row.received)+' IST',10,h-10);c.restore();
 }
 if(!width)return;
 c.save();const left=end-width,split=end-(layers.has('Zero curve')?width*curveFraction:0),mid=(left+split)/2;
 c.beginPath();c.rect(left,0,width,h);c.clip();
 c.fillStyle=dark?'#102333':'#f5f8fc';c.fillRect(left,0,width,h);
 for(const v of [left,mid,split])line(v,0,v,h,'#bdccdb');
 const trial=desk?.trial();
 const ghosts=priorProfiles(history,row.at).map(x=>x?.profile).reverse();
 const span=Math.max(scale,...(mode==='Net'&&trial?trial.profile.map(k=>Math.abs(k.net)):[]),...ghosts.map(p=>p?peak(p):0)),project=(v:number)=>mid+(mid-left-4)*v/span;
 for(const r of profile.rows){
   const py=y(r.strike);if(py<0||py>h||!visible(r.strike))continue;
   const value=r[mode];
   if(value===null){c.fillStyle='#96a6b8';c.fillRect(mid-2,py-1,4,2);continue;}
   c.fillStyle=value<0?purple:green;c.fillRect(mid,py-3,project(value)-mid,6);
   ghosts.forEach((p,i)=>{
     const past=p?.byStrike.get(r.strike)?.[mode];
     if(!p||past==null||!comparable(p,profile,r.strike))return;
     const px=project(past);c.fillStyle=['#FF8A3D','#FFE04A','#FFFFFF'][i];
     c.beginPath();
     if(i===2)c.arc(px,py,2.5,0,2*Math.PI);
     if(i===1)c.rect(px-2,py-2,4,4);
     if(i===0){c.moveTo(px,py-3);c.lineTo(px+3,py+3);c.lineTo(px-3,py+3);c.closePath();}
     c.fill();c.strokeStyle='#142435';c.lineWidth=.8;c.stroke();
   });
 }
 if(trial&&mode==='Net'){
   c.fillStyle=dark?'#ffb936':'#125cc3';
   for(const q of trial.profile)if(visible(q.strike))c.fillRect(project(q.net)-1.5,y(q.strike)-4,3,8);
 }
 if(split<end){
   const zero=(split+end)/2,limit=Math.max(...l.curve.map(p=>Math.abs(p.net_gex)))||1;
   line(zero,0,zero,h,'#9aacc1');c.beginPath();
   for(const p of l.curve)c.lineTo(zero+(end-zero-3)*p.net_gex/limit,y(p.spot));
   c.strokeStyle=gold;c.lineWidth=1.8;c.stroke();
   for(const k of l.flips){c.fillStyle=gold;c.beginPath();c.arc(zero,y(k),3,0,2*Math.PI);c.fill();}
 }
 c.fillStyle=dark?'#162e40':'#edf3fa';c.fillRect(left,0,width,20);c.textAlign='center';c.textBaseline='middle';
 c.font='600 10px system-ui';c.fillStyle=dark?'#d7e6ef':'#203957';c.fillText(modes.indexOf(mode)<4?mode+' GEX':mode,mid,10,split-left-4);
 if(split<end)c.fillText('Zero curve',(split+end)/2,10,end-split-4);
 c.restore();
}


// Reuse the original Edge painters with linked, timestamped MCX quotes.
// No synthetic ticks, no interpolation of unavailable option observations.
const ist=(at:number)=>new Date(at).toLocaleTimeString('en-GB',{timeZone:'Asia/Kolkata'});
const iso=(at:number)=>new Date(at).toISOString();
const journal:string[]=[];
let holdMinutes=15,ivChange=0;
let studyMinutes=1;
function guideEvidence(a:Model,data:Snapshot,b:Book){
 const {row:r,range}=a,l=r.levels!,k=a.selected||a.profile.atm;
 const ctx=range?.context,side=ctx?.side,close=range?.last?.close;
 const {wall:ceiling,outside,room:roomOK}=guideLocation(range,l,b.ltp);
 const room=close&&ceiling?(ceiling-close)*(side==='CE'?1:-1):null;
 const risk=close&&range?Math.abs(close-range.mid):null;
 const fitGap=quoteReadiness(r,k);
 const environment=!fitGap&&l.gross>0&&r.coverage>=.8;
 const study=studyInputs.get(data),m=study?.report.metrics;
 // A bridge receipt alone cannot prove OI and leg freshness. Only verified
 // session publications carry a supported capture/sequence and depth proof.
 const healthy=!!(m?.capture&&m.sequenceCoverage==='complete'&&study?.depth&&
   BigInt(study.depth.validUntil)>=BigInt(Date.now())*1000000n&&b.ltp!=null&&
   !nativeSnapshot(data,b,Date.now())&&!frozen(a));
 const checks=paperGates({healthy,side:side==='CE'||side==='PE'?side:null,trap:!!ctx?.trap,
   room:roomOK,environment,
   // This endpoint supplies quotes only. It cannot prove these four gates.
   flow:false,contract:false,risk:false,history:false});
 const reasons=['Source clocks or continuity unverified','No valid outside close','Insufficient or unknown at close or latest price',
     'No classified tape',fitGap??'Insufficient exposure','No verified executable depth','Unverified costs or slippage','No linked validation'];
 return {ctx,side,close,outside,room,risk,fitGap,checks,reasons};
}

function boardGrid(root:HTMLElement,headings:string[]){
 const table=document.createElement('table');boardLine(root,'div','','board-scroll').append(table);
 const head=table.createTHead().insertRow();
 for(const value of headings){const th=document.createElement('th');th.textContent=value;head.append(th);}
 const rows=table.createTBody();
 return (values:string[])=>{
   const row=rows.insertRow();
   for(const value of values)row.insertCell().textContent=value;
   return row;
 };
}
function expiryComparison(host:HTMLElement,data:Snapshot,r:Series){
 const scores=chartScores(data,Date.now());
 const compare=boardGrid(host,['Expiry','OI cover','Net GEX','Zero γ','Momentum']);
 const details=document.createElement('details');host.append(details);
 boardLine(details,'summary','Time left, gross exposure and levels');
 const levels=boardGrid(details,['Expiry','Time left','Gross GEX','Max pain']);
 const walls=boardGrid(details,['Expiry','Call wall','Put wall','Chain IST']);
 for(const s of data.series){
   const score=s.levels?scores.find(x=>x.expiry===s.expiry)?.score:null;
   const tr=compare([s.expiry,fmt(100*s.coverage)+'%',s.levels?fmt(s.levels.net):'Unready',fmt(s.levels?.nearestZeroGamma),score?fmt(score.total):'—']);
   if(s===r)tr.setAttribute('aria-current','true');
   const minutes=Math.max(0,Math.floor(s.time*365*1440));
   levels([s.expiry,Math.floor(minutes/1440)+'d '+Math.floor(minutes%1440/60)+'h '+minutes%60+'m',fmt(s.levels?.gross),
     s.levels&&s.pain?.levels.map(fmt).join(' / ')||'—']);
   walls([s.expiry,fmt(s.levels?.callWall),fmt(s.levels?.putWall),ist(s.received)]);
 }
 boardLine(details,'p','Time remaining at the chain observation. Walls and max pain are reference levels, not targets.');
 boardLine(host,'p','Highlighted expiry is selected. Momentum is experimental. A dash means unavailable. Compare each expiry separately.','board-note');
}

function expiryGuide(host:HTMLElement,a:Model,data:Snapshot,b:Book){
 const {row:r,profile:p,range,history}=a,l=r.levels!,k=a.selected||p.atm,pair=p.byStrike.get(k);
 const {checks,ctx,close,room,fitGap,outside,reasons}=guideEvidence(a,data,b);
 const last=history.at(-1),major=last?.at===r.at?last:undefined;
 const zero=l.nearestZeroGamma,mark=r.price;
 const distance=(n:number|null|undefined)=>n==null?'—':fmt(n)+' ('+(n>mark?'+':'')+fmt(n-mark)+')';
 const section=(title:string)=>{
   const el=document.createElement('details');host.append(el);boardLine(el,'summary',title);return el;
 };
 const line=(value:string,kind='')=>boardLine(host,'p',value,kind);
 const title=(value:string)=>boardLine(host,'h3',value);
 boardLine(host,'div',boardLabel(b),'board-id');
 const caution=ctx?.trap?'Possible trap · ':ctx?.state?ctx.state+' · ':'';
 boardLine(host,'strong',caution+checks.state+' · '+checks.missing.length+' of 8 checks unmet','board-state');
 line(linkedAxis(b)?'Linked reference only. Premium, spot and futures use separate scales. Check the underlying chart for an opening-range break.':
   !ctx?'Wait for a complete opening range and a closed 5-minute candle.':
   b.ltp==null?'No fresh trade to confirm the close. Wait for a matching trade.':
   expiryWatch(ctx.state,ctx.trap,outside,checks.gates[2][1]));
 line('No entry signal. Verify futures flow, tradable CE / PE depth and premium risk in Depth sync and the Decision guide.','board-note');
 const gate=section('Eight paper checks · why to wait');
 checks.gates.forEach(([label,pass],i)=>{
   boardLine(gate,'div',label+' · '+(pass?'Pass':reasons[i]),pass?'':'board-missing');
 });
 if(!linkedAxis(b)){
   boardFacts(gate,[['Opening range',range?fmt(range.lower)+' – '+fmt(range.upper):'Incomplete'],
     ['5m close / midpoint',fmt(close)+' / '+fmt(range?.mid)],['Room at close',fmt(room)],
     ['Structure',ctx?ctx.structure+' · '+ctx.shift:'Unavailable']]);
   boardLine(gate,'p','2R requires room to the wall of at least twice the distance to the range midpoint, at both the close and latest price. This measures underlying points, not premium loss.');
 }
 title('Expiry '+r.expiry+' · '+(b.side?'Locked':a.selected?'Selected':'ATM')+' '+fmt(k));
 line((isCash(r)?'Spot ':'Fitted future ')+fmt(mark)+' · '+fmt(100*r.coverage)+(isCash(r)?'% declared OI coverage':'% OI fitted')+
   ' · Chain '+ist(r.received)+' IST','board-note');
 boardFacts(host,[['Net GEX',fmt(l.net)],['Gross GEX',fmt(l.gross)],
   ['Zero γ (distance)',distance(zero)],['Expected move',p.move==null?'—':'±'+fmt(p.move)],
   ['Call wall',distance(l.callWall)],['Put wall',distance(l.putWall)],
   ['Major + / −',fmt(major?.plus)+' / '+fmt(major?.minus)],['Max pain',r.pain?.levels.map(fmt).join(' / ')||'—']]);
 line(l.units+' · Assumes CE+ / PE−. '+(l.net<0?'Negative gamma can amplify moves in either direction.':l.net>0?'Positive gamma can dampen moves.':'No net gamma bias.')+' Dealer positions are unknown.','board-note');
 const change=section('Exposure changes and strike concentration');
 const v=major?.sample,prior=history.at(-2);
 const shift=(now:number|null|undefined,old:number|null|undefined)=>v?.velocity!=null&&now!=null&&old!=null?fmt(now-old):'—';
 boardFacts(change,[['Net GEX / minute',fmt(v?.velocity)],['Change in expiry OI',fmt(v?.oi)],
   ['Call wall change',shift(l.callWall,prior?.call)],['Put wall change',shift(l.putWall,prior?.put)],
   ['CE / PE volume change',fmt(v?.volumeChange?.CE)+' / '+fmt(v?.volumeChange?.PE)],['Selected strike Δ OI',fmt(pair?.['Δ OI'])]]);
 boardLine(change,'p','Changes require comparable snapshots. Volume alone cannot identify buyers or sellers.');
 const top=boardGrid(change,['Strike','CE GEX','PE GEX','Net GEX','Gross share']);
 const ranked=p.rows.flatMap(x=>x.Net==null||x.Unsigned==null?[]:[{...x,net:x.Net,gross:x.Unsigned}])
   .sort((x,y)=>Math.abs(y.net)-Math.abs(x.net)||x.strike-y.strike);
 for(const x of ranked.slice(0,5))top([fmt(x.strike),fmt(x.Calls),fmt(x.Puts),fmt(x.net),l.gross>0?fmt(100*x.gross/l.gross)+'%':'—']);
 boardLine(change,'p','Top five by absolute net exposure. Gross share measures this strike’s contribution to the selected expiry. Concentration alone cannot confirm a breakout or manipulation.');
 const add=boardGrid(host,['Leg / ID','Bid','Ask','Spread','IV','OI']);
 for(const [right,o] of [['CE',pair?.CE],['PE',pair?.PE]] as const){
   const valid=o?.quoted&&o.ask>o.bid&&o.bid>0;
   add([right+' '+(o?.key??'—'),fmt(valid?o.bid:null),fmt(valid?o.ask:null),fmt(valid?o.ask-o.bid:null),
     o?.consistent&&o.iv&&o.iv>0?fmt(100*o.iv)+'%':'—',fmt(o?.contracts)]);
 }
 if(fitGap)line(fitGap,'board-missing');
 line((isCash(r)?'OI in underlying units.':'Reported OI units and individual quote times unverified.')+' Bid / ask quotes do not prove fill size.','board-note');
 const risk=section('Contract details and indicative costs');
 for(const o of [pair?.CE,pair?.PE])if(o)boardLine(risk,'div',o.right+' · Tick '+fmt(o.tick)+' · Lot '+fmt(o.lot)+' · Volume '+fmt(o.volume));
 const costs=commodityEstimate(b,r,pair,Date.now());
 for(const note of costs.length?costs:['Verified cost and exit liquidity unavailable.'])boardLine(risk,'p',note);
 boardLine(risk,'p','A long option can lose the full premium plus charges. Expected move uses the ATM straddle midpoint, not a price target.');
 title('Compare expiries');
 expiryComparison(host,data,r);
 title('Strike × expiry');
 line(b.side?'This option locks the expiry and strike.':'Choose a populated cell to inspect that expiry and strike.');
}

async function displayStudy(name:string,host:HTMLElement,a:Model,data:Snapshot,b:Book,
  pick:(v:{strike:number;expiry?:string})=>void):Promise<undefined|(()=>void)>{
 const {profile:p,row:r,range,history:h}=a,l=r.levels!,k=a.selected||p.atm,pair=p.byStrike.get(k);
 function text(value:string,tag='p'){
   const el=document.createElement(tag);el.textContent=value;host.append(el);return el;
 }
 function table(headers:string[]){
   const grid=document.createElement('table');host.append(grid);
   const tr=grid.createTHead().insertRow();
   for(const label of headers)tr.insertCell().textContent=label;
   const body=grid.createTBody();
   return (values:string[],strike?:number)=>{
     const row=body.insertRow();
     for(const v of values)row.insertCell().textContent=v;
     if(strike!=null){
       row.tabIndex=0;row.style.cursor='pointer';row.onclick=()=>pick({strike});
       row.onkeydown=e=>{if(e.key==='Enter')pick({strike});};
       if(strike===k)row.style.background='#16abbe30';
     }
   };
 }
 const mark=r.price;
 const stamp=data.symbol+' · '+r.expiry+' · '+ist(r.received)+' IST';
 if(name==='Expiry board')expiryGuide(host,a,data,b);
 else text(stamp+' · '+fmt(100*r.coverage)+'% OI fitted');
 if(['Map','Profiles','Session heat','Price pane','Expiry board'].includes(name)){
   const {mountEdge}=await import('./gex-edge.ts');
   if(!host.isConnected)return;
   const view=({'Map':'map','Profiles':'profiles','Session heat':'session','Price pane':'pane','Expiry board':'board'} as Record<string,string>)[name];
   const mode=modes.indexOf(a.mode)<4?a.mode:'Net';
   const kind=mode==='Calls'?'call':mode==='Puts'?'put':mode.toLowerCase();
   const ks=(view==='board'?[...new Set(data.series.flatMap(s=>s.audit.map(x=>x.strike)))]:p.rows.map(x=>x.strike)).sort((x,y)=>y-x);
   const expiries=data.series.map(s=>{
     const m=new Map(s.levels?.strikes.map(x=>[x.strike,x]));
     return {expiry:s.expiry,call:ks.map(i=>m.get(i)?.CE??null),put:ks.map(i=>m.get(i)?.PE??null)};
   });
   const vector=(q:Profile)=>ks.map(i=>q.byStrike.get(i)?.[mode]??null);
   const makeProfile=(q:Profile,at:number)=>({t:iso(at),kind:'modeled',
     gex:ks.map(i=>comparable(q,p,i)?q.byStrike.get(i)?.[mode]??null:null),charm:ks.map(i=>{
     if(!comparable(q,p,i))return null;
     const z=q.byStrike.get(i);
     return z?.CE?.greeks&&z.PE?.greeks?z.CE.greeks.charm*z.CE.contracts+z.PE.greeks.charm*z.PE.contracts:null;
   })});
   const ago:Record<string,ReturnType<typeof makeProfile>>={};
   priorProfiles(h,r.at).forEach((past,i)=>{
     if(past)ago[[15,30,60][i]]=makeProfile(past.profile,past.at);
   });
   const levels={call_wall:l.callWall,put_wall:l.putWall,flip:l.nearestZeroGamma,nearest_zero_gamma:l.nearestZeroGamma,zero_gamma:l.flips,extra:[]};
   // The upstream renderer joins adjacent columns. Only join contiguous observations.
   let start=h.length-1;
   while(start>0&&h[start-1].until>=h[start].at)start--;
   const segment=start>0?h.slice(start):h;
   const session={times:segment.map(x=>iso(x.at)),net:segment.map(x=>vector(x.profile)),spot:segment.map(x=>x.price),
     kind:segment.map(()=>'observed'),coverage:segment.map(x=>x.profile.coverage),coverage_min:.8,
     call_wall:segment.map(x=>x.call),put_wall:segment.map(x=>x.put),flip:segment.map(x=>x.flip)};
   const bars=segment.map(x=>({t:iso(x.at),o:x.price,h:x.price,l:x.price,c:x.price}));
   const heat={implied:!isCash(r),normalized:!isCash(r),ticker:data.symbol,future:!isCash(r),kind,spot:mark,levels,as_of:iso(r.at),range_pct:10,
     expiries,strikes:ks,now:makeProfile(p,r.at),ago,session,curve:l.curve,
     candles:{bars,open:iso(segment[0].at),close:iso(r.at+60000)}};
   const map={implied:!isCash(r),normalized:!isCash(r),ticker:data.symbol,spot:{price:mark,basis:isCash(r)?'spot':'future'},signed:mode==='Net',profile_curve:l.curve,
     strikes:p.rows.filter(x=>x.Net!=null).map(x=>({strike:x.strike,call_gex:mode==='Puts'?0:x.Calls,
       put_gex:mode==='Calls'?0:mode==='Unsigned'?-x.Puts!:x.Puts,net_gex:x[mode],call_oi:x.CE!.contracts,put_oi:x.PE!.contracts}))};
   text((view==='board'?'Expiry receipts '+data.series.map(x=>x.expiry+' '+ist(x.received)).join(' · '):(start>0?'Since last gap · ':'')+segment.length+(isCash(r)?' spot snapshots':' paired snapshot(s) · implied futures samples'))+
     ' · '+mode+' GEX · '+l.units+(['profiles','pane'].includes(view)?' · Hover GEX bars for 15/30/60m changes':''));
   const chart=text('','div');chart.className='edge';
   const model={view,inspect:(i:number)=>inspectNative(a,i,mode),levels,map,heat,tf:studyMinutes,fit:false,rangePct:Math.max(1,...ks.map(i=>100*Math.abs(i/mark-1))),height:330,
     selectedExpiries:expiries.map(e=>e.expiry),cursorTimes:segment.map(x=>String(BigInt(x.at)*1000000n))};
   const mounted=await mountEdge(chart,model,pick);
   if(mounted&&['profiles','session','pane'].includes(view)){
     const interval=document.createElement('select');
     interval.ariaLabel='Study timeframe';
     for(const n of [1,3,5,15,30,60])interval.add(new Option(n+'m',String(n),false,n===studyMinutes));
     interval.onchange=()=>{studyMinutes=Number(interval.value);mounted.setModel({...model,tf:studyMinutes});};
     chart.before(interval);
   }
   return ()=>mounted?.destroy();
 }
 if(name==='Strikes'){
   text('Select a strike to highlight it on the main chart. '+(isCash(r)?'OI and eligible volume in underlying units.':'OI and volume are reported totals.'));
   const add=table(['Strike','Calls','Puts','Net','Unsigned','OI','Δ OI','Volume']);
   for(const x of p.rows)add([x.strike,x.Calls,x.Puts,x.Net,x.Unsigned,x.OI,x['Δ OI'],x.Volume].map(fmt),x.strike);
   return;
 }
 if(name==='Audit'){
   text('Book '+b.security_id+' · '+ist(b.at)+' IST · '+b.exchange_segment+' · '+(b.expiry??b.symbol));
   text('Chain received before book by '+fmt((b.at-r.received)/1000)+'s · per-leg and OI clocks unavailable');
   if(isCash(r)){
     text('Spot '+fmt(mark)+' · '+l.model+' · Γ × underlying OI units × S² × 0.01 · ₹ per 1%');
   }else{
   text('Futures print '+fmt(b.ltp)+' · paired estimate '+fmt(mark)+' · header '+fmt(r.header)+' · '+r.fitPairs+' IV fits');
   text('Black-76 · zero rate · close proxy '+r.clock+' IST · CE+ PE− assumed. Γ × reported OI × F² × 0.01. OI unit unverified.');
   }
   text('EM uses ATM call + put mids to expiry. Zero γ reprices the signed chain with IV frozen. No dealer identity inferred.');
   const add=table(['Strike','Side','Bid','Ask','Feed IV%','Fit IV%','Quality']);
   for(const x of r.audit)add([fmt(x.strike),x.right,fmt(x.bid),fmt(x.ask),fmt(x.reportedIV==null?null:x.reportedIV*100),fmt(x.iv==null?null:x.iv*100),x.reason],x.strike);
   return;
 }
 const {ctx,side,close,outside,room,risk,fitGap,checks,reasons}=guideEvidence(a,data,b);
 const summary=stamp+' · '+fmt(k)+' · '+checks.state+' · '+(ctx?.state??'Incomplete range')+' · net '+fmt(l.net);
 if(name==='Journal'){
   const save=text('Save observation','button');
   save.onclick=()=>{if(Date.now()>a.until||current?.row!==r||journal[0]===summary)return;
     journal.unshift(summary);if(journal.length>100)journal.pop();save.textContent='Saved';text(summary);};
   text('This tab only · up to 100 observations · no fills');
   journal.forEach(line=>text(line));return;
 }
 if(name==='Decision guide'){
   text(checks.state+' · '+(ctx?.state??'Opening range unavailable'),'h3');
   if(!isCash(r))text('MCX chain receipt · leg and OI timestamps unknown. OI unit unverified.');
   text('Last closed 5m '+fmt(close)+' · '+(ctx?.structure??'—')+' · '+(ctx?.shift??'—'));
   text('ORB '+fmt(range?.lower)+' – '+fmt(range?.upper)+' · midpoint '+fmt(range?.mid)+' · width / expiry EM '+(p.move&&range?fmt(100*(range.upper-range.lower)/p.move)+'%':'—'));
   text('Room to wall '+fmt(room)+' · midpoint distance '+fmt(risk)+' · signed gamma '+(l.net>0?'positive':l.net<0?'negative':'neutral'));
   if(!b.side&&b.ltp===undefined)text('Book only · no fresh trade. Paper guidance blocked.');
   else if(side)text(outside?'A return inside the range invalidates the breakout hypothesis.':
     'Latest price no longer confirms the outside close. Wait for a new completed close.');
   else text('Wait for a completed close outside the opening range.');
   if(fitGap)text('Strike '+fmt(k)+' · '+fitGap+'. Chain coverage alone cannot qualify this pair.');
   const add=table(['Paper checks','Evidence']);
   checks.gates.forEach(([label,pass],i)=>add([label,pass?'Pass':reasons[i]]));
   text('No entry or exit. The chain time is a receipt time. No fill or cost estimate is assumed.');
   if(b.ltp===undefined)return;
 }
 if(!pair)return;
 text('Strike '+fmt(k)+' · separate premium scale','h3');
 const add=table(['Side','Bid','Ask','Spread','IV %','Delta','OI','Vol']);
 for(const x of [pair.CE,pair.PE])if(x)add([x.right,...[x.bid,x.ask,x.quoted?x.ask-x.bid:null,x.iv==null?null:x.iv*100,x.greeks?.delta,x.contracts,x.volume].map(fmt)]);
 if(name==='Premium'){
   const expand=text('Expand premium','button');
   const panel=host.closest<HTMLElement>('#native-study')!;
   const resize=()=>{
     const wide=panel.dataset.wide==='true';
     panel.style.width=wide?'100%':'';
     expand.textContent=wide?'Split premium':'Expand premium';
   };
   expand.onclick=()=>{panel.dataset.wide=String(panel.dataset.wide!=='true');resize();};resize();
   const series=h.map(x=>({at:x.at,until:x.until,k:x.profile.byStrike.get(k)}));
   const points=text('','canvas') as HTMLCanvasElement;
   points.style.cssText='width:100%;height:164px;background:#0c2136;border-radius:4px';
   const dpr=window.devicePixelRatio||1;points.width=400*dpr;points.height=164*dpr;
   const c=points.getContext('2d')!;c.scale(dpr,dpr);
   const mid=(z:typeof pair.CE)=>z?.quoted?(z.bid+z.ask)/2:null;
   const all=series.flatMap(x=>[mid(x.k?.CE),mid(x.k?.PE)]).filter((q):q is number=>q!=null);
   if(!all.length){text('No two-sided quotes');return;}
   const lo=Math.min(...all),hi=Math.max(...all),span=hi-lo||1;
   const first=series[0].at,dx=(t:number)=>34+306*(t-first)/Math.max(1,r.at-first);
   c.font='11px system-ui';
   for(const right of ['CE','PE'] as const){
     c.fillStyle=c.strokeStyle=right==='CE'?'#65ead6':'#ffa984';c.beginPath();
     let last=0;
     for(const x of series){
       const v=mid(x.k?.[right]);if(v==null){last=0;continue;}
       const y=128-(v-lo)/span*96,px=dx(x.at);
       if(last&&x.at<=last)c.lineTo(px,y);else c.moveTo(px,y);
       last=x.until;c.fillRect(px-2,y-2,4,4);
     }
     c.stroke();c.fillText(right+' '+fmt(mid(pair[right])),right==='CE'?10:200,16);
   }
   c.fillStyle='#dbeeff';c.fillText(ist(first),10,153);c.fillText(ist(r.at),310,153);
   c.fillText(fmt(hi),345,35);c.fillText(fmt(lo),345,128);
   const readout=text('Move over the premium history · quote midpoints only');
   points.onpointermove=e=>{
     const t=first+Math.max(0,Math.min(1,(e.offsetX/points.clientWidth*400-34)/306))*(r.at-first);
     const x=series.slice().reverse().find(z=>z.at<=t&&t<=z.until);
     if(!x)readout.textContent='Quote unavailable';else readout.textContent=ist(x.at)+' · CE '+fmt(mid(x.k?.CE))+' · PE '+fmt(mid(x.k?.PE));
   };
 }
 if(name==='Paper plan'||name==='Decision guide'){
   for(const line of commodityEstimate(b,r,pair,Date.now()))text(line);
   text('Paper stress · premium points','h3');
   if(fitGap&&name==='Paper plan')text(fitGap);
   const select=(label:string,list:number[],v:number)=>{
     const el=document.createElement('select');el.ariaLabel=label;host.append(label+' ',el,' ');
     for(const n of list)el.add(new Option(String(n),String(n),false,n===v));return el;
   };
   const hold=select('Minutes',[5,15,30,60],holdMinutes),iv=select('IV pts',[-3,-2,-1,0,1,2,3],ivChange);
   const result=text('');
   const stress=()=>{
     holdMinutes=Number(hold.value);ivChange=Number(iv.value);
     const t=r.time-holdMinutes/525600;
     const both=[pair.CE,pair.PE].map(x=>{
       if(!x?.consistent||!x.iv||x.iv+ivChange/100<=0||t<=0)return (x?.right??'')+' —';
       const price=(move:number)=>priceOption(mark+move,k,x.iv!+ivChange/100,t,x.right,l.modelInputs.rate,l.modelInputs.dividend).price-x.ask;
       return x.right+' '+[-100,-50,0,50,100].map(m=>m+mark>0?fmt(price(m)):'—').join(' / ');
     });
     result.textContent=(isCash(r)?'S':'F')+' −100 / −50 / flat / +50 / +100 · model change from ask · '+both.join(' · ');
   };
   hold.onchange=iv.onchange=stress;stress();
   text('No assumed fills. Exit liquidity, actual fees and slippage unknown. Net R:R unavailable.');
 }
}

