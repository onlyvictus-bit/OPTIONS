import { INDIA_TIME_ZONE } from '../shared/dhan-replay.ts';
const remainingHeight = (px: number) => `calc(100dvh - ${px}px)`;
import { t } from './i18n.ts';
import {strong} from './strong-sr.ts';
type Point={timestamp:number;last_trade_ms?:number;ltp:number;level:number;instrument:{symbol:string;tick_size:number}};
type Archive={origin?:string;bars?:number[][];ticks?:[number,number][]};
export function showCandles(live:boolean){
 if(typeof window==='undefined')return;
 const app=document.getElementById('app')!,wrap=document.createElement('section'),head=document.createElement('div'),canvas=document.createElement('canvas'),label=document.createElement('span'),select=document.createElement('select');
 wrap.id='orb-candles';wrap.style.cssText='background:#101d2b;color:#edf5fb;font:600 13px/26px system-ui;padding:0 12px;overflow:hidden';
 head.style.cssText='display:flex;align-items:center;gap:6px;height:30px';
 label.style.cssText='flex:1;min-width:0;white-space:nowrap;text-overflow:ellipsis;overflow:hidden';
 for(const s of [5,15,60,300])select.add(new Option(s<60?s+' sec':s/60+' min',String(s)));
 head.append(select,label);wrap.append(head,canvas);app.before(wrap);
 const css=document.createElement('style');css.textContent='#app{height:calc(100dvh - 264px - var(--map-gex-height, 0px))!important} #orb-candles button{background:#203649;color:#e6f5ff;border:1px solid #50718a;border-radius:4px;font:16px/20px system-ui;min-width:30px;cursor:pointer} #orb-candles button:hover{background:#386180}'+(live?'#app:empty{display:none}body{background:#101d2b}':'');document.head.append(css);
 let mode=live?'min':'normal',offset=0,limit=0,hover=-1,precision=2,stepSize=.1,name='',status=t('Waiting for ORB'),last=0,key='',archive:Archive={};
 let walls:{price:number;quantity:number}[]=[];
 const pts:{t:number;p:number}[]=[];
 function button(title:string,text:string,fn:()=>void){
   const b=document.createElement('button');b.type='button';b.title=title;b.setAttribute('aria-label',title);b.textContent=text;b.onclick=fn;head.append(b);return b;
 }
 const reset=button(t('Latest'),t('Latest'),()=>{offset=0;hover=-1;draw();});
 const min=button(t('Minimize candles'),'\u2212',()=>resize('min'));
 const restore=button(t('Restore candles'),'\u2750',()=>resize('normal'));
 const max=button(t('Maximize candles'),'\u25a1',()=>resize('max'));
 if(live){
   head.className='one-head';
   label.className='one-caption';select.title='Secondary candle interval';
   restore.remove();max.remove();
   min.onclick=()=>resize(mode==='min'?'normal':mode==='normal'?'max':'min');
   const more=button('Chart sources, recordings and reader settings','⋮ More',()=>{menu.style.setProperty('--menu-top',Math.min(innerHeight*.45,more.getBoundingClientRect().bottom+4)+'px');menu.togglePopover();});
   const menu=document.createElement('div');menu.id='one-more';menu.popover='auto';
   document.body.append(menu);more.setAttribute('aria-controls',menu.id);
   menu.ontoggle=()=>{more.ariaExpanded=String(menu.matches(':popover-open'));};
   more.className='one-more-button';
 }
 function resize(next:string){
   mode=next;hover=-1;wrap.dataset.size=mode;
   app.style.setProperty('height','calc(100dvh - '+(mode==='min'?106:264)+'px - var(--map-gex-height, 0px) - var(--one-extra,0px))','important');
   app.style.visibility=mode==='max'?'hidden':'';app.inert=mode==='max';
   wrap.style.position=mode==='max'?'fixed':'';wrap.style.inset=mode==='max'?(live?'0':'76px 0 0'):'';wrap.style.zIndex=mode==='max'?'1000':'';
   draw();window.dispatchEvent(new Event('resize'));
 }
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&mode==='max')resize('normal');});
 if(live)resize('min');
 const ist=(t:number)=>new Date(t).toLocaleTimeString('en-GB',{timeZone:INDIA_TIME_ZONE,hour12:false});
 const day=(t:number)=>new Date(t).toLocaleDateString('en-IN',{timeZone:INDIA_TIME_ZONE});
 canvas.onwheel=e=>{if(!limit)return;e.preventDefault();offset=Math.min(limit,Math.max(0,offset+Math.sign(e.deltaY)*8));hover=-1;draw();};
 canvas.onmousemove=e=>{hover=e.offsetX;draw();};
 canvas.onmouseleave=()=>{hover=-1;draw();};
 function draw(){
 // A fresh ladder can arrive before the first trade. Keep the native
 // analytics and order book visible in that state, including after a reload.
 const full=mode==='max'||(mode==='normal'&&live&&!last&&!walls.length);
 if(live){
   min.title=mode==='min'?'Restore candles':mode==='normal'?'Maximize candles':'Minimize candles';
   min.ariaLabel=min.title;min.textContent=mode==='min'?'◩':mode==='normal'?'⛶':'−';
 }else min.hidden=mode==='min';max.hidden=mode==='max';restore.hidden=mode==='normal';
 canvas.style.display=mode==='min'?'none':'block';
 wrap.style.height=mode==='min'?'30px':full?remainingHeight(live?0:76):'188px';
 reset.hidden=!offset;
 const w=Math.max(120,wrap.clientWidth-24),height=full?Math.max(154,wrap.clientHeight-38):154;
 canvas.width=w;canvas.height=height;
 const plot=height-39,g=canvas.getContext('2d')!,step=Number(select.value)*1000;
 const bars=new Map<number,number[]>(),official=new Set<number>();
 const cutoff=pts[0]?.t??Date.now(),bucket=Math.floor(cutoff/step)*step;
 if(status!=='Recorded depth'&&step>=60000)for(const row of archive.bars??[]){
   const t=row[0]!,k=Math.floor(t/step)*step;
   if(t+60000>Date.now())continue;
   official.add(t);
   const b=bars.get(k)??row.slice(1,5);
   b[1]=Math.max(b[1]!,row[2]!);b[2]=Math.min(b[2]!,row[3]!);b[3]=row[4]!;bars.set(k,b);
 }
 const prior=(status==='Recorded depth'?[]:archive.ticks??[]).filter(([t])=>t<cutoff).map(([t,p])=>({t,p}));
 for(const {t,p} of [...prior,...pts]){
   if(official.has(Math.floor(t/60000)*60000))continue;
   const k=Math.floor(t/step)*step,b=bars.get(k)??[p,p,p,p];b[1]=Math.max(b[1]!,p);b[2]=Math.min(b[2]!,p);b[3]=p;bars.set(k,b);
 }
 const ordered=[...bars].sort((a,b)=>a[0]-b[0]);
 if(!ordered.length){canvas.dataset.bars='0';label.textContent=name+' / '+status+t(' / No matching history');return;}
 const count=Math.max(6,Math.floor((w-100)/22));
 limit=Math.max(0,ordered.length-count);offset=Math.min(offset,limit);
 const data=ordered.slice(Math.max(0,ordered.length-offset-count),ordered.length-offset);
 const dx=(w-84)/count;
 const idx=hover<0?data.length-1:Math.max(0,Math.min(data.length-1,data.length-1-Math.round((w-94-hover)/dx)));
 const [shown,b]=data[idx]!;
 const stale=live&&status==='ORB'&&Date.now()-last>15000;
 label.textContent=name+' / '+(stale?'STALE':status)+' / '+(official.size?(archive.origin??t('Recorded'))+t(' OHLC / sampled LTP'):t('Sampled LTP'))+' / '+day(shown)+' '+ist(shown)+t(' IST / ')+b.map((p,i)=>['O','H','L','C'][i]+' '+p.toFixed(precision)).join('    ');
 const levels=strong.on?(offset?[]:strong.zones):!offset&&(status==='Recorded depth'||live&&status==='ORB'&&!stale)?walls:[];
 const hi=Math.max(...levels.map(r=>r.price),...data.map(x=>x[1][1]!))+stepSize,lo=Math.min(...levels.map(r=>r.price),...data.map(x=>x[1][2]!))-stepSize;
 const y=(v:number)=>8+plot*(hi-v)/(hi-lo);
 g.font='12px monospace';
 for(let i=0;i<5;i++){const p=lo+(hi-lo)*i/4;g.fillStyle='#23394b';g.fillRect(0,y(p),w-74,1);g.fillStyle='#adc3d8';g.fillText(p.toFixed(precision),w-67,y(p)+4);}
 if(hover>=0){g.fillStyle='#80aaff40';g.fillRect(w-94-(data.length-1-idx)*dx-9,0,18,plot+12);}
 let prev=-100,previous=0;
 for(const [i,[t,a]] of data.entries()){
   const x=w-94-(data.length-1-i)*dx;
   if(previous&&(t-previous>step||(previous<bucket&&t>=bucket))){
     g.fillStyle='#ffc685';g.fillRect(x-dx/2,0,2,plot+11);g.fillText(status==='ORB'&&t>=bucket&&previous<bucket?'ORB':'gap',x-26,11);
   }
   previous=t;g.globalAlpha=t<bucket&&live?.68:1;g.fillStyle=a[3]!>=a[0]!?'#39dfb2':'#ff727e';
   g.fillRect(x-1,y(a[1]!),2,Math.max(2,y(a[2]!)-y(a[1]!)));g.fillRect(x-7,Math.min(y(a[0]!),y(a[3]!)),14,Math.max(3,Math.abs(y(a[0]!)-y(a[3]!))));g.globalAlpha=1;
   if(x-prev>80){g.fillStyle='#adc3d8';g.fillText(ist(t),Math.max(0,x-28),height-7);prev=x;}
 }
 canvas.dataset.levels=String(levels.length);
 const captions:number[]=[];
 levels.forEach((r,i)=>{
   const pos=y(r.price);
   g.fillStyle=strong.on?'#ff3349':i?'#ff987a':'#55efc4';g.fillRect(0,pos,w-75,1);
   const text=(strong.on?strong.zones[i]!.side+' ':i?t('Ask '):t('Bid '))+r.price.toFixed(precision)+' x '+r.quantity;
   const ty=i?Math.max(12,pos-5):Math.min(height-19,pos+13);
   if(strong.on&&captions.some(y=>Math.abs(y-ty)<15))return;
   captions.push(ty);
   const color=g.fillStyle;g.fillStyle='#101d2b';g.fillRect(0,ty-11,160,14);g.fillStyle=color;g.fillText(text,4,ty);
 });
 canvas.dataset.bars=String(data.length);
 }
 select.onchange=()=>{offset=0;draw();};window.addEventListener('mapper-sr',draw);window.addEventListener('resize',draw);setInterval(draw,2000);draw();
 return {
 minimize(){resize('min');},
 selectInstrument(i:{symbol:string;tick_size:number},saved:Archive){
   const id=JSON.stringify(i);
   if(key!==id){offset=0;walls=[];pts.length=0;last=0;name=i.symbol;key=id;stepSize=i.tick_size;precision=Math.min(8,Math.max(2,String(stepSize).split('.')[1]?.length??0));if(saved.bars?.length)select.value='60';}
   if(!archive.bars?.length&&saved.bars?.length)select.value='60';archive=saved;draw();
 },
 depth(bids:[number,number][],asks:[number,number][]){
   walls=[bids,asks].map(rows=>{const [price,quantity]=rows.reduce((a,b)=>b[1]>a[1]?b:a);return {price,quantity};});
 },
 hold(reason:string){status=reason;draw();},
 update(rows:Point[],recording=false){
   if(!last)offset=0;const a=rows.at(-1)!;last=a.timestamp;name=a.instrument.symbol+' / '+a.level+' levels';status=recording?t('Recorded depth'):live?'ORB':t('Replay');
   stepSize=a.instrument.tick_size;precision=Math.min(8,Math.max(2,String(stepSize).split('.')[1]?.length??0));
   pts.length=0;
   for(const r of rows){const t=r.last_trade_ms??r.timestamp;if(Number.isSafeInteger(t)&&t>=(pts.at(-1)?.t??0))pts.push({t,p:r.ltp});}
   draw();
 }
 };
}
