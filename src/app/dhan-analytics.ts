import { t } from './i18n.ts';
import { FootprintRecorder, type TradeLike } from '../shared/footprint.ts';
import { FlowRecorder, type FlowUpdate } from '../shared/flow.ts';
import type { Print } from './prints.ts';
import type { CandleRow, OiBar } from './types.ts';

export interface Observation {
 timestamp:number; gapBefore?:boolean; last_trade_ms?:number; ltp:number; volume:number; oi?:number;
 depth:{buy:{price:number}[];sell:{price:number}[]};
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
   if(qty<0)throw Error('Cumulative volume reset inside session');
   if(!qty||r.gapBefore)continue;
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
     const t=r.last_trade_ms??r.timestamp;
     if(t<from||t>=to)continue;
     const k=Math.floor((t+19800000)/step)*step-19800000,p=prices[i]!;
     const c:CandleRow=bins.get(k)??[k,p,p,p,p,0];
     c[2]=Math.max(c[2],p);c[3]=Math.min(c[3],p);c[4]=p;c[5]+=i&&!r.gapBefore?r.volume-rows[i-1]!.volume:0;
     bins.set(k,c);
   }
   return [...bins.values()];
 };
 return {fp,flow,prints,trades,label,is_estimated:true as const,printRows,updates,candles,tick,summary:{volume,cvd,unknown,poc,vwap:volume?total/volume:null}};
}

export function oiBars(rows:Observation[],tf:string,from:number,to:number):OiBar[]{
 const step=period(tf),bars=new Map<number,OiBar>();
 for(const row of rows){
   const oi=row.oi,t=row.timestamp;
   if(oi===undefined||!Number.isSafeInteger(oi)||oi<0||t<from||t>=to)continue;
   const start=Math.floor((t+19800000)/step)*step-19800000;
   const bar:OiBar=bars.get(start)??[start,oi,oi,oi,oi];
   bar[2]=Math.max(bar[2],oi);bar[3]=Math.min(bar[3],oi);bar[4]=oi;
   bars.set(start,bar);
 }
 return [...bars.values()];
}
