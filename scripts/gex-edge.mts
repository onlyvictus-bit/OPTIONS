// Build only the offline Edge components. Never import LiveMap, a provider or the feed client at runtime.
import type {Plugin} from 'vite';
import {readFileSync,existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';

// Use the original profiles painter and the same price transform as HeatSession.
const rail=`
 const split=x1+GEX_W*.55;
 const ghosts=[...PAST].reverse().map(p=>({vals:d.ago[p.ago]?fit.idx.map(i=>d.ago[p.ago].gex[i]):null,color:p.color,mark:p.mark}));
 barsPanel(ctx,ks,fit.idx.map(i=>d.now.gex[i]),y,rowH,x1+4,split,ghosts);
 ctx.fillStyle=COL.muted;ctx.textAlign="center";ctx.fillText(d.kind.toUpperCase()+" GEX",(x1+split)/2,bottom+12);
 if(d.curve?.length){
   const mid=(split+w)/2,limit=Math.max(...d.curve.map(p=>Math.abs(p.net_gex)));
   ctx.strokeStyle="#466079";ctx.beginPath();ctx.moveTo(mid,top);ctx.lineTo(mid,bottom);ctx.stroke();
   if(limit>0){
     ctx.beginPath();
     for(const p of d.curve)if(p.spot>=min&&p.spot<=pmax)ctx.lineTo(mid+p.net_gex/limit*((w-split)/2-6),y(p.spot));
     ctx.strokeStyle="#ffc068";ctx.lineWidth=2;ctx.stroke();
   }
   ctx.fillText("ZERO CURVE",mid,bottom+12);
 }else{
   barsPanel(ctx,ks,fit.idx.map(i=>d.now.charm[i]),y,rowH,split,w-4,[]);
   ctx.fillText("CHARM",(split+w)/2,bottom+12);
 }
`;
// Scope unit formatting to one chart. Other panes can still carry INR exposure.
const normalizedFormatter=(owner:string)=>`
 const gex=(v,opts)=>${owner}.normalized
   ? (Number.isFinite(v)?(opts?.sign&&v>0?"+":"")+v.toLocaleString("en-IN",{maximumFractionDigits:2}):"—")
   : formatExposure(v,opts);`;
const entry=`
import React from 'react';
import {createRoot} from 'react-dom/client';
import GexProfile from './src/components/GexProfile';
import {HeatBoard,HeatSession,HeatPane,HeatProfiles} from './src/components/HeatViews';
import './src/components/HeatViews.css';
export function mountEdgeResearch(host,model,onSelect){
 const root=createRoot(host);
 function draw(m){
   const d={...m.heat,pick:onSelect,combined:m.view==='combined'},props={d,height:m.height,tf:m.tf,fitDay:m.fit,selected:m.selectedExpiries};
   const Chart={session:HeatSession,pane:HeatPane,profiles:HeatProfiles,board:HeatBoard,combined:HeatSession}[m.view];
   root.render(m.view==='map'?<GexProfile map={m.map} levels={m.levels} rangePct={m.rangePct} height={m.height} showCurve={m.map.signed} frozen={false} present={false}/>:<Chart {...props}/>);
 }
 draw(model);return {setModel:draw,destroy:()=>root.unmount()};
}
`;
export function edgeCharts():Plugin{
 const web=path.resolve('../Edge-GEX-Lab/web'),id='virtual:india-edge';
 return {name:'india-edge',resolveId(source){if(source===id)return '\0'+id;},
 async load(key){
  if(key!=='\0'+id)return;
  if(!existsSync(path.join(web,'node_modules/esbuild')))return 'export function mountEdgeResearch(){throw Error("Local Edge-GEX-Lab web source and existing dependencies required")}';
  const es=createRequire(import.meta.url)(path.join(web,'node_modules/esbuild'));
  const result=await es.build({stdin:{contents:entry,resolveDir:web,loader:'jsx'},write:false,bundle:true,format:'esm',jsx:'automatic',outdir:'virtual',
    define:{'import.meta.env.DEV':'false','import.meta.env.VITE_MOCK':'"0"','process.env.NODE_ENV':'"production"'},
    plugins:[{name:'india',setup(b:{onLoad(filter:object,fn:(a:{path:string})=>object):void}){
     b.onLoad({filter:/(GexProfile\.tsx|HeatViews\.tsx|format\.ts)$/},({path:file})=>({
       loader:file.endsWith('tsx')?'tsx':'ts',contents:readFileSync(file,'utf8')
        .replace('import { distText, gex,','import { distText, gex as formatExposure,')
        .replace('import { gex, nyTime,','import { gex, gex as formatExposure, nyTime,')
        .replace(/export default function GexProfile.*?\) \{/,m=>m+normalizedFormatter('map'))
        .replace(/export function HeatBoard.*?\) \{/,m=>m+normalizedFormatter('d'))
        // Feed the existing extra levels to GexProfile's own price and tag layout.
        .replace('const smv = map.straddle_move;', `
          const grouped=new Map();
          for(const [price,name,color,dashes] of levels.extra??[]){
            if(!Number.isFinite(price)||!inRange(price))continue;
            const row=grouped.get(price);
            if(row)row.names.push(name);
            else grouped.set(price,{names:[name],color,dashes});
          }
          for(const [price,{names,color,dashes}] of grouped){
            const label=names.every(n=>n.startsWith("MP "))?"MAX PAIN"+(names.length>1?" ×"+names.length:" "+names[0].slice(3)):names.join(" / ");
            tags.push({key:"extra-"+price,y:y(price),label,value:fw(price,price.toLocaleString("en-IN",{maximumFractionDigits:8})),fill:"#000",ink:color,stroke:color,line:color,dash:dashes.join(" "),w:1.25});
          }
          const smv = map.straddle_move;`)
        .replace('label: fut ?','label: map.implied ? "IMP F" : map.spot.basis==="future" ? "FUT" : fut ?')
        .replaceAll('spotRef(map.spot.basis)','map.spot.basis==="future"?"future":spotRef(map.spot.basis)')
        .replace('>SPOT {levelText(d.spot','>{d.implied?"IMP F":d.future?"FUT":"SPOT"} {levelText(d.spot')
        .replace(/export const india = .+?;/,'export const india = true;')
        // Export the original painter's row boundaries for hit testing, including zero values.
        .replace('ctx.clearRect(0, 0, size.width, height);','ctx.canvas.gexRail=null;ctx.clearRect(0, 0, size.width, height);')
        .replace('for (const v of vals) if (v !== null) max', 'ctx.canvas.gexRail??={x0,x1,strikes,rows:bands(strikes,y)};for (const v of vals) if (v !== null) max')
        .replace('"Net GEX ($ per 1% move)"','d.kind.toUpperCase()+" GEX"+(d.normalized?" (reported OI / 1%)":" (₹ per 1%)")')
        .replace('"Charm ($ of dealer delta per hour)"','d.normalized?"Charm (Δ × reported OI / day)":"Charm (Δ units / day)"')
        .replaceAll('America/New_York','Asia/Kolkata').replaceAll(' ET',' IST').replaceAll('$ per','₹ per')
        .replace('if (india) body = body.replace("$", "₹");','if(india)body="₹"+(a>=1e7?(a/1e7).toLocaleString("en-IN",{maximumFractionDigits:2})+"cr":a.toLocaleString("en-IN",{maximumFractionDigits:0}));')
        .replace(/new Date\(.*?e\.expiry.*?\)\.toLocaleDateString\("en-US".*?\)/,'e.expiry')
        .replace('Every expiry in the 0 to 7 day window','Selected listed expiries')
        .replace('const [kind, setKind] = useState<BoardKind>("net");','const kind=d.kind;')
        .replace(/<div className="seg" role="group" aria-label="Board values">[\s\S]*?<\/div>/,'')
        .replace('return kind === "net"','return kind==="unsigned"?c-p:kind === "net"')
        .replace('<td key={j} className=', '<td key={j} tabIndex={exps[j].call[i]==null?-1:0} onClick={()=>exps[j].call[i]!=null&&d.pick?.({strike:k,expiry:exps[j].expiry})} onKeyDown={ev=>{if(ev.key==="Enter")ev.currentTarget.click()}} className=')
        .replace('{gex(v)}','{exps[j].call[i]==null?"—":gex(v)}')
        .replace('Net<small>all','{kind}<small>selected')
        .replace('const x1 = w - GEX_W;', 'const GEX_W=d.combined?Math.min(330,Math.round(w*.32)):66; const x1=w-GEX_W;')
        .replace('if (hj >= 0) {', 'if(d.combined){'+rail+'}else if (hj >= 0) {')
        .replace('const cwPath = steadyPath(s.call_wall);','const cwPath = s.call_wall;')
        .replace('const pwPath = steadyPath(s.put_wall);','const pwPath = s.put_wall;')
        .replace('path(s.flip, COL.flip, [5, 4]);','path(s.flip, COL.flip, [5, 4]); for(const [p,name,c,dashes] of d.levels.extra){if(p>=min&&p<=pmax){hLine(ctx,y(p),x0,x1,c,dashes);tag(ctx,name,x1-6,y(p),c,"#00101a","right");}}')

        .replace('[L.flip, "FLIP", COL.flip, [5, 4]],','[L.flip, "FLIP", COL.flip, [5, 4]], ...(L.extra??[]),')
     }));
    }}]});
  const js=result.outputFiles.find((f:{path:string})=>f.path.endsWith('.js')).text;
  const css=result.outputFiles.find((f:{path:string})=>f.path.endsWith('.css')).text;
  return js+'\nexport const edgeStyle='+JSON.stringify(css)+';';
 }};
}
