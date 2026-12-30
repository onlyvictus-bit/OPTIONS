import { t } from './i18n.ts';
import { LiquidityTracker } from './liquidity-signals.ts';
import { AbsorptionProfile, largerFirst, peakOf, type AbsorptionGroup, type AbsorptionAnswer } from '../shared/absorption.ts';
import { FootprintRecorder, binOf, type ProfileAnswer, type TradeLike } from '../shared/footprint.ts';
import { FlowRecorder, type FlowUpdate } from '../shared/flow.ts';
import type { Print } from './prints.ts';
import type { CandleRow, OiBar } from './types.ts';

export interface Observation {
 timestamp:number; book_only?:boolean; gapBefore?:boolean; last_trade_ms?:number; ltp:number; volume:number; oi?:number;
 epoch?:number; depth:{buy:{price:number;quantity?:number}[];sell:{price:number;quantity?:number}[]};
}
export function period(tf:string):number {
 const m=/^(\d+)([smhd])$/.exec(tf);
 return m ? Math.max(1, Number(m[1]))*({s:1000,m:60000,h:3600000,d:86400000}[m[2]!]??60000):60000;
}

// Accept a canonical tick or the unique float32 encoding of that tick.
// Never round an arbitrary off-grid market price onto the book.
export function tickPrice(raw:number,tick:number):number {
 const units=Math.round(raw/tick);
 if(!(Number.isFinite(tick)&&tick>0&&Number.isSafeInteger(units)&&units>0))throw Error('Invalid Dhan price or tick');
 const price=Number((units*tick).toFixed(8));
 const eps=Number.EPSILON*Math.abs(price)*4;
 if(price<=0||Math.abs(units*tick-price)>eps||eps>=tick/2)throw Error('Unsupported Dhan precision');
 if(Math.abs(raw-price)<=eps)return price;
 if(raw!==Math.fround(price)||Math.fround(price-tick)===raw||Math.fround(price+tick)===raw)
   throw Error('Off-grid or ambiguous Dhan price');
 return price;
}

export type ClassifiedTrade=TradeLike & {
 instrumentId:string; amount:number; side:'buy'|'sell'; is_estimated:boolean;
};
export function evidenceLane(events:readonly ClassifiedTrade[],estimated:boolean,now:()=>number){
 const fp=new FootprintRecorder(null,now);
 const selected=events.filter(event=>event.is_estimated===estimated);
 fp.ingest(selected);
 const cvd=selected.reduce((sum,t)=>sum+(t.side==='buy'?t.amount:-t.amount),0);
 return {fp,cvd,is_estimated:estimated,label:estimated?t('~ Estimated'):t('Observed')};
}
// Preserve the upstream notional profile and exact raw sizes separately. Reversing
// notional at the bin midpoint invents a delta even for equal buy and sell quantities.
export function nativeProfile(answer:ProfileAnswer,trades:readonly ClassifiedTrade[]):ProfileAnswer {
 for(const inst of answer.instruments){
   if(!(inst.step>0)||!inst.rows.length)continue;
   const amounts=new Map<number,[number,number]>();
   for(const trade of trades){
     if(trade.instrumentId!==inst.id||typeof trade.sourceTimestamp!=='number'||typeof trade.price!=='number')continue;
     const minute=Math.floor(trade.sourceTimestamp/60000)*60000;
     if(minute<answer.from||minute>=answer.to)continue;
     const bin=binOf(trade.price,inst.step),pair=amounts.get(bin)??[0,0];
     pair[trade.side==='buy'?0:1]+=trade.amount;
     amounts.set(bin,pair);
   }
   const sizes=inst.rows.map(([p])=>amounts.get(binOf(p,inst.step)));
   if(sizes.every((pair):pair is [number,number]=>!!pair))inst.nativeAmounts=sizes;
 }
 return answer;
}

// Cumulative volume only identifies a sampled interval. Its direction remains inferred.
function usableTrade(r:Observation){
 return !r.book_only&&(r.last_trade_ms===undefined||
   Number.isSafeInteger(r.last_trade_ms)&&r.last_trade_ms>0&&r.last_trade_ms<=r.timestamp);
}
function continuous(a:Observation,r:Observation){
 return !r.gapBefore&&r.epoch===a.epoch&&r.timestamp>a.timestamp&&usableTrade(a)&&usableTrade(r)&&
   (r.last_trade_ms??r.timestamp)>=(a.last_trade_ms??a.timestamp);
}
// Reuse the same held-touch rule as the liquidity badge. A mark accounts for
// only the new interval at confirmation, never the entire overlapping run.
function sampledAbsorption(rows:Observation[],id:string,tick:number){
 const tracker=new LiquidityTracker(),groups:AbsorptionGroup[]=[];
 for(let i=0;i<rows.length;i++){
   const r=rows[i]!,buy=r.depth.buy[0]!,sell=r.depth.sell[0]!;
   if(i&&!continuous(rows[i-1]!,r))tracker.reset();
   if(!usableTrade(r)||!Number.isSafeInteger(buy.quantity)||!Number.isSafeInteger(sell.quantity)||
      !(buy.quantity!>0&&sell.quantity!>0)||!r.last_trade_ms||Math.abs(r.last_trade_ms-r.timestamp)>3000){
     tracker.reset();continue;
   }
   const hit=tracker.observe({version:1,epoch:r.epoch??0,instrument:id,depth:1,source:'archive',
     book:{time:r.timestamp,bids:[[buy.price,buy.quantity!]],asks:[[sell.price,sell.quantity!]]},
     ltp:r.ltp,volume:r.volume,lastTradeMs:r.last_trade_ms,tick});
   if(!hit.estimated)continue;
   const value=(r.volume-rows[i-1]!.volume)*hit.level;
   groups.push({id,price:hit.level,side:hit.direction==='asks'?'buy':'sell',t0:r.timestamp,
     steps:[[value,value,1,r.timestamp,r.timestamp]]});
 }
 return {groups,
   ask(ids:string[],mins:number[],from:number,to:number,limit:number):AbsorptionAnswer {
     const idx=ids.indexOf(id),min=mins[idx];
     const matches=idx<0?[]:groups.filter(g=>g.t0>=from&&g.t0<to&&peakOf(g)>=min).sort(largerFirst);
     return {groups:matches.slice(0,limit),floors:{},minutes:[],capped:matches.length>limit?[id]:[]};
   },
   profile(ids:string[],thresholds:number[],from:number,to:number,step:number){
     const profile=new AbsorptionProfile(new Map(ids.map((k,i)=>[k,thresholds[i]??null])),from,to,step);
     for(const g of groups)profile.add(g);
     return profile.answer();
   }};
}
export function analytics(rows:Observation[],id:string,tick:number,bookClock?:()=>number){
 const now=bookClock??(()=>rows.at(-1)!.timestamp);
 const flow=new FlowRecorder(null,now);
 const prices=rows.map(r=>tickPrice(r.ltp,tick));
 const printRows:number[]=[];
 const prints:(Print & {is_estimated:true})[]=[],trades:ClassifiedTrade[]=[],profile=new Map<number,number>();
 let volume=0,unknown=0,total=0,poc:number|null=null,peak=0;
 const updates=new Map<number,FlowUpdate>();
 for(let i=1;i<rows.length;i++){
   const a=rows[i-1]!,r=rows[i]!,qty=r.volume-a.volume,price=prices[i]!;
   if(!continuous(a,r))continue;
   if(qty<0)throw Error('Cumulative volume reset inside session');
   if(!qty)continue;
   const usd=price*qty,t=r.last_trade_ms??r.timestamp;
   const count=(profile.get(price)??0)+qty;
   profile.set(price,count);
   if(count>peak){peak=count;poc=price;}
   total+=usd;volume+=qty;
   const side=price>=tickPrice(a.depth.sell[0]!.price,tick)?'buy':price<=tickPrice(a.depth.buy[0]!.price,tick)?'sell':price>prices[i-1]!?'buy':price<prices[i-1]!?'sell':null;
   if(!side){unknown+=qty;continue;}
   printRows.push(i);prints.push({t,id,side,price,usd,is_estimated:true});
   trades.push({is_estimated:true,instrumentId:id,tradeId:String(i),side,price,amount:qty,notionalUsd:usd,sourceTimestamp:t});
   const sec=Math.floor(t/1000)*1000;
   const u:FlowUpdate=updates.get(sec)??[id,sec,0,0];
   u[side==='buy'?2:3]+=usd;updates.set(sec,u);
 }
 const {fp,cvd,label}=evidenceLane(trades,true,now);
 flow.ingest(trades);
 const candles=(tf:string,from:number,to:number)=>{
   const bins=new Map<number,CandleRow>(),step=period(tf);
   for(const [i,r] of rows.entries()){
     if(!usableTrade(r))continue;
     const t=r.last_trade_ms??r.timestamp;
     if(t<from||t>=to)continue;
     const k=Math.floor((t+19800000)/step)*step-19800000,p=prices[i]!;
     const c:CandleRow=bins.get(k)??[k,p,p,p,p,0];
     c[2]=Math.max(c[2],p);c[3]=Math.min(c[3],p);c[4]=p;c[5]+=i&&continuous(rows[i-1]!,r)?r.volume-rows[i-1]!.volume:0;
     bins.set(k,c);
   }
   return [...bins.values()];
 };
 return {fp,flow,prints,trades,absorption:sampledAbsorption(rows,id,tick),label,is_estimated:true as const,printRows,updates,candles,tick,summary:{volume,cvd,unknown,poc,vwap:volume?total/volume:null}};
}

export function oiBars(rows:Observation[],tf:string,from:number,to:number):OiBar[]{
 const step=period(tf),bars=new Map<number,OiBar>();
 for(const row of rows){
   const oi=row.oi,t=row.timestamp;
   if(row.book_only||oi===undefined||!Number.isSafeInteger(oi)||oi<0||t<from||t>=to)continue;
   const start=Math.floor((t+19800000)/step)*step-19800000;
   const bar:OiBar=bars.get(start)??[start,oi,oi,oi,oi];
   bar[2]=Math.max(bar[2],oi);bar[3]=Math.min(bar[3],oi);bar[4]=oi;
   bars.set(start,bar);
 }
 return [...bars.values()];
}
