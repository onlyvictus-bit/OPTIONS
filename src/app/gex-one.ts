// Native chart research only. None of these results are decision-gate inputs.
import {priceOption,repriceSelection} from '../../backend/gex.ts';
import type {orbCommodity} from '../../backend/gex-mcx.ts';
import type {depthStats} from './gex-cockpit-model.ts';

export type FlowFile=ReturnType<typeof import('../../backend/gex-mcx.ts').estimatedFlow>;
type Quote={key:string;tick:number;volume:number};
type FlowPoint={scope:string;at:number;until:number;source?:{expiry:string};
 profile:{byStrike:ReadonlyMap<number,{CE?:Quote;PE?:Quote}>}};
// Review only. Bracket the file by two independent chain observations, never project onto live data.
export function matchFlowReview(file:FlowFile,ctx:{scope:string;symbol:string;segment:string;strike:number},points:readonly FlowPoint[]){
 if(file.symbol!==ctx.symbol||file.segment!==ctx.segment||file.strike!==ctx.strike)return;
 const start=Number(BigInt(file.start)/1000000n),end=Number(BigInt(file.through)/1000000n);
 const first=atCursor(points,start),last=points.find(p=>p.at>=end);
 if(!first||!last||start-first.at>1000||last.at-end>1000)return;
 let until=first.until;
 for(const p of points){
   if(p.at<first.at||p.at>last.at)continue;
   if(p.scope!==ctx.scope||p.source?.expiry!==file.expiry||p.at>until)return;
   until=p.until;
   const pair=p.profile.byStrike.get(file.strike);
   for(const side of ['CE','PE'] as const){
     const leg=side==='CE'?file.ce:file.pe,q=pair?.[side];
     if(!q||leg.tick!==q.tick||leg.key!==(q.key.includes(':')?q.key:file.segment+':'+q.key)||
       !Number.isSafeInteger(q.volume)||q.volume<leg.initial||q.volume>leg.final||
       (p===first&&leg.initial!==q.volume)||(p===last&&leg.final!==q.volume))return;
   }
 }
 const marks:{at:number;side:'CE'|'PE';delta:number}[]=[];
 for(const side of ['CE','PE'] as const){
   const leg=side==='CE'?file.ce:file.pe;
   if(leg.correction)return;
   let previous=false;
   for(const w of leg.windows){
     if(w.burst&&!previous)marks.push({at:w.at,side,delta:w.burst.delta});
     previous=!!w.burst;
   }
 }
 return {at:last.at,marks:marks.sort((a,b)=>a.at-b.at),file};
}

export function extremes<T extends {strike:number;net:number|null}>(rows:readonly T[]){
 let plus:T|null=null,minus:T|null=null;
 for(const r of rows){
   if(r.net===null||!Number.isFinite(r.net))continue;
   if(r.net>0&&(!plus||r.net>plus.net!||r.net===plus.net&&r.strike<plus.strike))plus=r;
   if(r.net<0&&(!minus||r.net<minus.net!||r.net===minus.net&&r.strike<minus.strike))minus=r;
 }
 return {plus,minus};
}
type Point={at:number;until:number;net:number;gross:number;scope:string;price:number;flip:number|null;
 roots:number[];call:number|null;put:number|null};
export function atCursor<T extends {at:number;until:number}>(points:readonly T[],t:number){
 let i=points.length-1;while(i>=0&&points[i].at>t)i--;
 const p=points[i];
 return p&&t<=p.until?p:undefined;
}
export const balance=(p:Pick<Point,'net'|'gross'>)=>p.gross>0&&Number.isFinite(p.net+p.gross)?100*p.net/p.gross:null;
export function durations(points:readonly Point[],until:number){
 let covered=0,negative=0,regime=0;
 for(let i=0;i<points.length;i++){
   const p=points[i],next=points[i+1],x=balance(p);
   if(x===null||p.scope!==points.at(-1)?.scope||p.scope!==points[0].scope)continue;
   const ms=Math.max(0,Math.min(p.until,until,next?.at??until)-p.at);
   covered+=ms;
   if(x<0)negative+=ms;
   if(x<=-2)regime+=ms;
 }
 return {covered,negative,regime};
}
export function transition(a:Point,b:Point){
 if(a.scope!==b.scope||a.at>=b.at)return null;
 if(b.at>a.until)return 'Gap';
 if(a.roots.length!==b.roots.length||a.roots.indexOf(a.flip!)!==b.roots.indexOf(b.flip!))return 'Roots changed';
 if(a.flip===null||b.flip===null)return null;
 const prev=a.price-a.flip,next=b.price-b.flip;
 if(!next&&prev)return 'Zero γ touch';
 if(prev*next>=0)return null;
 if(a.flip===b.flip)return 'Price crossed Zero γ';
 const throughOld=(b.price-a.flip)*prev<0,throughPrice=(a.price-b.flip)*prev<0;
 if(throughOld&&!throughPrice)return 'Price crossed Zero γ';
 return throughPrice&&!throughOld?'Zero γ moved across':'Mixed side change';
}
export function events(points:readonly Point[]){
 const list:{at:number;name:string;alert:boolean}[]=[];
 let last=-Infinity;
 for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],name=transition(a,b);
   if(a.scope!==b.scope){last=-Infinity;continue;}
   if(name){
     const alert=name==='Price crossed Zero γ'&&b.at-last>=60000;
     if(alert)last=b.at;
     list.push({at:b.at,name,alert});
   }
   if(b.at>a.until)continue;
   for(const k of ['call','put'] as const){
     const v=b[k],old=a[k];
     if(v!==old&&v!==null&&old!==null)list.push({at:b.at,name:(k==='call'?'CE':'PE')+' wall '+(v>old?'↑':'↓'),alert:false});
   }
   const regime=(p:Point)=>Math.abs(p.net)<.02*p.gross?0:Math.sign(p.net);
   if(regime(a)!==regime(b))list.push({at:b.at,name:'Regime change',alert:false});
 }
 return list;
}
export function shockPrice(price:number,move:number,tick:number){
 if(!(price>0&&tick>0&&Number.isFinite(price+move+tick)))return null;
 const p=move===0?price:Number((Math.round((price+move)/tick)*tick).toFixed(9));
 return p>0?p:null;
}
export const bookPressure=(d:ReturnType<typeof depthStats>)=>d.nearComplete?d.imbalance:null;
type Series=ReturnType<typeof orbCommodity>['series'][number];
const year=365*1440;
function shifted(r:Series,price:number,minutes:number,points:number){
 const time=r.time-minutes/year,model=r.levels?.modelInputs;
 if(!model||!(time>0&&minutes>=0&&price>0&&Number.isFinite(price+time+points)))throw Error('Outside valuation horizon');
 const settlement=String(BigInt(r.levels!.asOf)+BigInt(Math.round(time*31536000e9)));
 let delta=0;
 const options=r.audit.flatMap(x=>{
   if(x.iv===null)return [];
   const iv=x.iv+points/100;
   if(!x.greeks||!(iv>0))throw Error('Missing sensitivity');
   const g=priceOption(price,x.strike,iv,time,x.right,model.rate,model.dividend);
   delta+=(x.right==='CE'?1:-1)*x.units*(g.delta-x.greeks.delta);
   return [{key:x.key,expiry:r.expiry,strike:x.strike,right:x.right,units:x.units,iv,settlement,premium:g.price}];
 });
 if(!options.length||!Number.isFinite(delta))throw Error('No signed delta');
 return {options,delta};
}
export function clockChange(r:Series,minutes:number,points=0){
 try{return shifted(r,r.price,minutes,points).delta;}catch{return null;}
}
export function scenario(r:Series,price:number,minutes:number,points:number,strike:number){
 const {options,delta}=shifted(r,price,minutes,points);
 const level=repriceSelection({...r.levels!,spot:price},options,[r.expiry],null);
 const premium=(right:'CE'|'PE')=>options.find(x=>x.strike===strike&&x.right===right)?.premium??null;
 return {price,net:level.net,gross:level.gross,delta,call:level.callWall,put:level.putWall,flip:level.nearestZeroGamma,
   profile:level.strikes.map(x=>({strike:x.strike,net:x.CE+x.PE})),ce:premium('CE'),pe:premium('PE')};
}

export const heatModes=['Net','Calls','Puts','Unsigned','OI','Volume','Δ OI'] as const;
type HeatRow={strike:number}&Record<typeof heatModes[number],number|null>;
type Levels=Point&{plus:number|null;minus:number|null};
export type Archived=Levels&{cells:Float64Array};
// Keep exact observed intervals and signed heat values. Never archive a quote,
// depth, fitted model, scenario input or decision as a reusable live source.
type Detailed=Levels&{profile:{rows:readonly HeatRow[]}};
function compact(p:Detailed):Archived{
 const {scope,at,until,net,gross,call,put,plus,minus,price,flip,roots}=p;
 const rows=p.profile.rows,cells=new Float64Array(rows.length*8);
 for(let i=0;i<rows.length;i++){
   cells[8*i]=rows[i].strike;
   for(let j=0;j<heatModes.length;j++)cells[8*i+j+1]=rows[i][heatModes[j]]??NaN;
 }
 return {scope,at,until,net,gross,call,put,plus,minus,price,flip,roots:[...roots],cells};
}
export function encodeArchive(p:Detailed){
 const value=compact(p);
 return JSON.stringify({...value,cells:Array.from(value.cells)});
}
export function decodeArchive(body:string,scope:string,at:number,strikes:readonly number[]):Archived{
 const p=JSON.parse(body) as Levels&{cells:(number|null)[]};
 const positive=(n:number)=>Number.isFinite(n)&&n>0;
 if(p.scope!==scope||p.at!==at||!Number.isSafeInteger(at)||!Number.isSafeInteger(p.until)||
   p.until<at||p.until>at+60000||!positive(p.price)||!Number.isFinite(p.net)||!positive(p.gross)||
   Math.abs(p.net)>p.gross*1.00000001||![p.call,p.put,p.plus,p.minus,p.flip].every(n=>n===null||positive(n))||
   !Array.isArray(p.roots)||!p.roots.every(positive)||(p.flip===null?p.roots.length>0:!p.roots.includes(p.flip))||
   !Array.isArray(p.cells)||!strikes.length||p.cells.length!==8*strikes.length||
   !p.cells.every((v,i)=>i%8===0?v===strikes[i/8]:v===null||Number.isFinite(v)))throw Error('Invalid session observation');
 const {until,net,gross,call,put,plus,minus,price,flip,roots}=p;
 return {scope,at,until,net,gross,call,put,plus,minus,price,flip,roots,cells:Float64Array.from(p.cells,v=>v??NaN)};
}
export function sessionArchive(limit=32*1024*1024){
 const items:Archived[]=[];
 let bytes=0,trimmed=false;
 return {items,get trimmed(){return trimmed;},
   keep(p:Detailed|Archived){
     if(items.length&&items[0].scope!==p.scope){items.length=0;bytes=0;trimmed=false;}
     const last=items.at(-1);
     if(last&&last.at>=p.at||p.until<p.at)return;
     const entry='cells' in p?p:compact(p);
     items.push(entry);bytes+=entry.cells.byteLength;
     while(items.length&&(bytes>limit||items.length>4096)){
       bytes-=items.shift()!.cells.byteLength;trimmed=true;
     }
   }};
}
export function canNotify(previous:readonly Point[],next:readonly Point[]){
 const a=previous.at(-1),b=next.at(-1);
 return !!a&&!!b&&a.scope===b.scope&&a.at<b.at&&next.at(-2)?.at===a.at&&b.at<=a.until;
}
export function curveProbe(points:readonly {spot:number;net_gex:number}[],roots:readonly number[],price:number){
 if(!points.length||!Number.isFinite(price)||price<points[0].spot||price>points[points.length-1].spot)return null;
 const pt=points.reduce((a,b)=>Math.abs(a.spot-price)<=Math.abs(b.spot-price)?a:b);
 const zero=roots.reduce<number|null>((a,v)=>a===null||Math.abs(v-price)<Math.abs(a-price)?v:a,null);
 return {pt,zero};
}
// Retain one scalar per second for the compass even when thousands of book
// refreshes evict detailed depth. A missing measurement breaks the trail.
export function pressureTrail(){
 const points:{at:number;v:number|null}[]=[];
 return {push(at:number,v:number|null){
   const last=points.at(-1);
   if(last&&at<last.at)points.length=0;
   else if(last&&Math.floor(last.at/1000)===Math.floor(at/1000))points.pop();
   points.push({at,v});
   while(points[0].at<at-1860000)points.shift();
 },get(t:number,anchor=t){
   let i=points.length-1;
   while(i>=0&&points[i].at>t)i--;
   const p=points[i];
   return p&&t-p.at<=15000&&Math.abs(anchor-p.at)<=15000?p.v:null;
 }};
}
