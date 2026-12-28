// Tape to Edge MIT components loaded through scripts/gex-edge.mts.
import type {Session} from '../../backend/gex-session.ts';
import {priceOption,exposureCurve} from '../../backend/gex.ts';
import {edgeSessionStamp} from './gex-cockpit-model.ts';
export type Snapshot=ReturnType<Session['push']>;
export type Mode='Net'|'Call'|'Put'|'Unsigned';
export type View='combined'|'map'|'profiles'|'session'|'pane'|'board';
export type EdgeMount={setModel(model:object):void;destroy():void};
const iso=(ns:string)=>new Date(Number(BigInt(ns)/1000000n)).toISOString();
type EdgeTimelineModel={view:View;cursorTimes:string[]};
export async function mountEdge(host:HTMLElement,model:object,pick:(c:{strike:number;expiry:string})=>void,seek?:(stamp:string)=>void):Promise<EdgeMount|undefined>{
 // @ts-expect-error virtual module resolved by Vite, no provider or server dependency
 const api=await import('virtual:india-edge');
 if(!host.isConnected)return;
 const shadow=host.attachShadow({mode:'open'}),style=document.createElement('style'),root=document.createElement('div');
 style.textContent=api.edgeStyle+`
 :host{display:block;min-width:0;--muted:#93adc3;--line:#25374b;--text:#e0f1ff;--panel:#091420;--bg:#091420;--mono:Consolas,monospace;color:#d7eaff}
 *{box-sizing:border-box}canvas{display:block}svg{max-width:100%}table{width:100%;color:inherit}
 td:focus,td[tabindex]:hover{outline:1px solid cyan;cursor:pointer}.heat-board th{position:sticky;top:0;background:#101e2c}
 .heat-board td,.heat-board th{font-size:var(--board-size,12px)!important} .heat-board .k{position:sticky;left:0;background:#101e2c}.muted{color:#91aabd}
 `;
 shadow.append(style,root);
 let active=model as EdgeTimelineModel;
 const onClick=(event:MouseEvent)=>{
   if(!seek||!(event.target instanceof HTMLCanvasElement)||(active.view!=='combined'&&active.view!=='session'))return;
   const box=event.target.getBoundingClientRect();
   const stamp=edgeSessionStamp(active.cursorTimes,active.view,event.clientX-box.left,box.width);
   if(stamp)seek(stamp);
 };
 root.addEventListener('click',onClick);
 const mounted=api.mountEdgeResearch(root,model,pick);
 return {setModel(next:object){active=next as EdgeTimelineModel;mounted.setModel(next);},destroy(){root.removeEventListener('click',onClick);mounted.destroy();}};
}

export function edgeModel(rows:Snapshot[],view:View,mode:Mode,plus:boolean,tf:number,fit:boolean,layers:Set<string>,focus:number|null,height:number){
 const {levels:l,metrics:m}=rows.at(-1)!;
 const signed=mode==='Net',ks=l.strikes.map(r=>r.strike).reverse();
 const value=(r:{CE:number;PE:number})=>mode==='Unsigned'?r.CE-r.PE:mode==='Call'?r.CE:mode==='Put'?r.PE:r.CE+r.PE;
 const times=rows.map(r=>iso(r.levels.asOf));
 const vector=(r:Snapshot)=>{
   const by=new Map(r.levels.strikes.map(s=>[s.strike,value(s)]));
   return ks.map(k=>by.get(k)??null);
 };

 function profile(r:Snapshot){
   const input=r.metrics.modelInputs,charm=new Map<number,number>();
   for(const o of r.metrics.options){
     const g=priceOption(r.levels.spot,o.strike,o.iv,Number(BigInt(o.settlement)-BigInt(r.levels.asOf))/31536000e9,o.right,input.rate,input.dividend);
     const q=o.units+(plus?Number(r.metrics.volumeMode![o.key]):0);
     charm.set(o.strike,(charm.get(o.strike)??0)+g.charm*q);
   }
   return {gex:vector(r),charm:ks.map(k=>charm.get(k)??null)};
 }
 const ago:Record<string,ReturnType<typeof profile>>={};
 for(const min of [15,30,60]){
   const r=rows.find(r=>BigInt(r.levels.asOf)===BigInt(l.asOf)-BigInt(min)*60000000000n);
   if(r)ago[min]=profile(r);
 }
 const exp=l.expiries.map(e=>{
   const by=new Map(e.strikes.map(s=>[s.strike,s]));
   return {expiry:e.expiry,call:ks.map(k=>by.get(k)?.CE??null),put:ks.map(k=>by.get(k)?.PE??null)};
 });
 const bars:{t:string;o:number;h:number;l:number;c:number}[]=[];
 for(const {levels:{spot,asOf}} of rows){
   const t=iso(String(BigInt(asOf)/60000000000n*60000000000n)),b=bars.at(-1);
   if(!b||t!==b.t)bars.push({t,o:spot,h:spot,l:spot,c:spot});
   else{b.c=spot;b.h=Math.max(b.h,spot);b.l=Math.min(b.l,spot);}
 }
 const extra:unknown[]=[];
 function mark(n:number|null,name:string,c:string){if(n!=null)extra.push([n,name,c,[4,3]]);}
 if(layers.has('ORB')){mark(m.orbHigh,'ORH','#06b6d4');mark(m.orbLow,'ORL','#06b6d4');}
 if(layers.has('EM')){mark(m.expectedUpper,'EM+','#cad5df');mark(m.expectedLower,'EM−','#cad5df');}
 if(layers.has('Max pain'))for(const e of l.expiries)for(const n of e.maxPain.levels)mark(n,'MP '+e.expiry.slice(5),'#a5b4ce');
 mark(focus,'Selected','#fff');
 const walls=layers.has('Walls'),flip=signed&&layers.has('Zero γ');
 const levels={extra,call_wall:walls?l.callWall:null,put_wall:walls?l.putWall:null,flip:flip?l.nearestZeroGamma:null,
   nearest_zero_gamma:flip?l.nearestZeroGamma:null,zero_gamma:flip?l.flips:[]};
 const heat={ticker:l.underlying,as_of:times.at(-1),kind:mode.toLowerCase(),spot:l.spot,strikes:ks,levels,positions_used:plus?'oi_vol':'oi',range_pct:l.band*100,
  expiries:exp,candles:{bars,open:bars[0].t,close:new Date(Date.parse(bars.at(-1)!.t)+60000).toISOString()},now:profile(rows.at(-1)!),ago,
  session:{times,net:rows.map(vector),kind:rows.map(()=>'modeled'),coverage:rows.map(()=>1),coverage_min:.8,
  spot:rows.map(r=>r.levels.spot),call_wall:rows.map(r=>walls?r.levels.callWall:null),put_wall:rows.map(r=>walls?r.levels.putWall:null),
  flip:rows.map(r=>flip?r.levels.nearestZeroGamma:null)}};
 const rangePct=100*Math.max(.003,...ks.map(k=>Math.abs(k/l.spot-1)));
 const curve=(view==='map'||view==='combined')&&signed?
   exposureCurve(l,m.options,plus?m.volumeMode:null,Array.from({length:121},(_,i)=>l.spot*(1+(i-60)*rangePct/6000))):[];
 const map={ticker:l.underlying,spot:{price:l.spot,basis:'spot'},signed,profile_curve:curve,strikes:l.strikes.map(r=>{
   const at=m.options.filter(o=>o.strike===r.strike);
   const oi=(side:string)=>at.reduce((s,o)=>s+(o.right===side?o.units:0),0);
   return {strike:r.strike,call_gex:mode==='Put'?0:r.CE,put_gex:mode==='Call'?0:mode==='Unsigned'?-r.PE:r.PE,
    net_gex:value(r),call_oi:oi('CE'),put_oi:oi('PE')};
 })};
 return {view,rangePct,tf,fit,height,levels,map,heat:{...heat,curve},cursorTimes:rows.map(r=>r.levels.asOf),selectedExpiries:exp.map(e=>e.expiry)};
}
