/*!
MIT License

Copyright (c) 2026 Tape to Edge

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
// Adapted from simonro/Edge-GEX-Lab d606559, web/src/components/HeatViews.tsx and HeatViews.css.
// Reuse the canvas routines directly, without React, provider code or US conventions.
const COL={green:[16,185,129],purple:[239,68,68],axis:"#64748b"};
export function heatColor(v: number | null | undefined, max: number, alphaMax = 0.9): string {
  if (v === null || v === undefined || !Number.isFinite(v) || max <= 0) return "transparent";
  const t = Math.min(1, Math.abs(v) / max);
  const a = alphaMax * Math.pow(t, 0.7);
  const c = v >= 0 ? COL.green : COL.purple;
  return `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;
}

function absMax(rows: (number | null)[][]): number {
  let m = 0;
  for (const r of rows) for (const v of r) if (v !== null && Number.isFinite(v)) m = Math.max(m, Math.abs(v));
  return m;
}
/** Price to y on a strike axis (strikes highest first), half a strike step of room at each end. */
function priceScale(strikes: number[], top: number, bottom: number) {
  const hi = strikes[0];
  const lo = strikes[strikes.length - 1];
  const step = strikes.length > 1 ? (hi - lo) / (strikes.length - 1) : 1;
  const max = hi + step / 2;
  const min = lo - step / 2;
  const y = (p: number) => top + ((max - p) / (max - min)) * (bottom - top);
  const rowH = (bottom - top) / Math.max(1, strikes.length);
  return { y, rowH, min, max };
}

/** Each strike's row: from halfway to the strike above to halfway to the strike below (uneven ladders included). */
export function bands(ks: number[], y: (p: number) => number): { top: number; bot: number }[] {
  return ks.map((k, i) => {
    const yk = y(k);
    const up = i > 0 ? (y(ks[i - 1]) + yk) / 2 : null;
    const dn = i < ks.length - 1 ? (yk + y(ks[i + 1])) / 2 : null;
    const top = up ?? yk - ((dn ?? yk + 1) - yk);
    const bot = dn ?? yk + (yk - (up ?? yk - 1));
    return { top, bot };
  });
}
/** Rows that get a text label: at least `gap` px apart (strike steps can be uneven). `must` strikes always keep theirs. */
export function labelRows(strikes: number[], y: (p: number) => number, must: (number | null)[] = [], gap = 13): Set<number> {
  const out = new Set<number>();
  strikes.forEach((k, i) => must.includes(k) && out.add(i));
  const kept = [...out].map((i) => y(strikes[i]));
  let last = -Infinity;
  strikes.forEach((k, i) => {
    const yk = y(k);
    if (out.has(i)) last = yk;
    else if (yk - last >= gap && kept.every((q) => Math.abs(q - yk) >= gap)) {
      out.add(i);
      last = yk;
    }
  });
  return out;
}
function tag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, bg: string, fg = "#000", align: "left" | "right" = "left") {
  ctx.save();
  ctx.font = "bold 10px JetBrains Mono, ui-monospace, Consolas, monospace";
  const w = ctx.measureText(text).width + 8;
  const x0 = align === "left" ? x : x - w;
  ctx.fillStyle = bg;
  ctx.fillRect(x0, y - 8, w, 16);
  ctx.fillStyle = fg;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x0 + 4, y);
  ctx.restore();
}
/** Profiles: where each bar ended 15, 30 and 60 minutes ago. Shape and color both differ, so neither has to carry it alone. */
type PastMark = "circle" | "square" | "triangle";
const PAST: { ago: "15" | "30" | "60"; mark: PastMark; color: string }[] = [
  { ago: "15", mark: "circle", color: "#FFFFFF" },
  { ago: "30", mark: "square", color: "#FFE04A" },
  { ago: "60", mark: "triangle", color: "#FF8A3D" },
];

function pastMark(ctx: CanvasRenderingContext2D, mark: PastMark, x: number, y: number, r: number, color: string) {
  ctx.beginPath();
  if (mark === "circle") ctx.arc(x, y, r, 0, Math.PI * 2);
  else if (mark === "square") ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  else {
    ctx.moveTo(x, y - r * 1.2);
    ctx.lineTo(x + r * 1.15, y + r * 0.9);
    ctx.lineTo(x - r * 1.15, y + r * 0.9);
    ctx.closePath();
  }
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
}

function barsPanel(ctx: CanvasRenderingContext2D, strikes: number[], vals: (number | null)[], y: (p: number) => number, rowH: number,
                   x0: number, x1: number, ghosts: { vals: (number | null)[] | null; color: string; mark: PastMark | "tick" }[]) {
  let max = 0;
  for (const v of vals) if (v !== null) max = Math.max(max, Math.abs(v));
  for (const g of ghosts) for (const v of g.vals ?? []) if (v !== null) max = Math.max(max, Math.abs(v));
  if (max <= 0) return;
  const mid = (x0 + x1) / 2;
  const half = (x1 - x0) / 2 - 6;
  ctx.strokeStyle = COL.axis;
  ctx.beginPath();
  ctx.moveTo(mid, y(strikes[0]) - rowH / 2);
  ctx.lineTo(mid, y(strikes[strikes.length - 1]) + rowH / 2);
  ctx.stroke();
  const rows = bands(strikes, y);
  const bhOf = (i: number) => Math.max(1, (rows[i].bot - rows[i].top) * 0.72);
  const bh = Math.max(1, rowH * 0.72);
  strikes.forEach((k, i) => {
    const v = vals[i];
    if (v === null || v === 0) return;
    const len = (v / max) * half;
    const h = bhOf(i);
    ctx.fillStyle = v >= 0 ? "#10b981" : "#ef4444";
    ctx.fillRect(len >= 0 ? mid : mid + len, y(k) - h / 2, Math.abs(len), h);
  });
  for (const g of ghosts) {
    if (!g.vals) continue;
    ctx.fillStyle = g.color;
    strikes.forEach((k, i) => {
      const v = g.vals![i];
      if (v === null || v === 0) return;
      const x = mid + (v / max) * half;
      if (g.mark !== "tick") {
        // Strikes with next to nothing, now and then, would stack their marks on the axis and hide the ones that matter.
        if (Math.abs(x - mid) < 4 && Math.abs(((vals[i] ?? 0) / max) * half) < 4) return;
        pastMark(ctx, g.mark, x, y(k), Math.max(2.2, Math.min(4.5, rowH * 0.36)), g.color);
      } else ctx.fillRect(x - 1, y(k) - bh / 2 - 1, 2, bh + 2);
    });
  }
}
export const boardStyle=`#gex-session .heat-board { overflow: auto; }
#gex-session .heat-board table { border-collapse: separate; border-spacing: 0; font: 11px "JetBrains Mono", ui-monospace, monospace; width: 100%; }
#gex-session .heat-board th { position: sticky; top: 0; background: #11161f; color: var(--muted); font-weight: 500; padding: 4px 6px; text-align: right; border-bottom: 1px solid var(--line-2, #2a2235); z-index: 1; box-shadow: 0 -3px 0 #11161f; }
#gex-session .heat-board th small { display: block; color: var(--muted-2, #5c5966); font-size: 10px; }
#gex-session .heat-board th.k, #gex-session .heat-board td.k { text-align: left; position: sticky; left: 0; background: #0b0e14; z-index: 1; white-space: nowrap; width: 1%; }
#gex-session .heat-board th.k, #gex-session .heat-board td.k { padding-right: 18px; }
#gex-session .heat-board th.k { z-index: 2; background: #11161f; }
#gex-session .heat-board td { padding: 3px 6px; text-align: right; color: #e8e6ee; border-bottom: 1px solid #1f2937; white-space: nowrap; }
#gex-session .heat-board td.net { border-left: 1px solid var(--line-2, #2a2235); font-weight: 600; }
#gex-session .heat-board td.max { outline: 2px solid #fff; outline-offset: -2px; }
#gex-session .heat-board tr.spot td { border-top: 1px dashed rgba(255, 255, 255, 0.6); }`;

type Strike={strike:number;CE:number;PE:number};
type Profile={strikes:Strike[];callWall:number|null;putWall:number|null;flips:number[];spot:number};
export type ExposureView='Net'|'Call'|'Put'|'Unsigned';
function value(row:Strike,kind:ExposureView){
  return kind==='Call'?row.CE:kind==='Put'?row.PE:kind==='Unsigned'?row.CE-row.PE:row.CE+row.PE;
}
const compact=new Intl.NumberFormat('en-IN',{notation:'compact',maximumFractionDigits:2});
export function expiryBoard(container:HTMLElement,levels:Profile&{expiries:{expiry:string;strikes:Strike[]}[]},kind:ExposureView){
  const wrap=document.createElement('div'),table=document.createElement('table');
  wrap.className='heat-board';wrap.style.maxHeight='46vh';
  wrap.append(table);container.append(wrap);
  const columns=levels.expiries.map(e=>new Map(e.strikes.map(r=>[r.strike,value(r,kind)])));
  const ks=levels.strikes.map(r=>r.strike).reverse();
  const cells=ks.map(k=>columns.map(c=>c.get(k)??null));
  const totals=cells.map(r=>r.reduce<number>((sum,n)=>sum+(n??0),0));
  const max=absMax(cells),netMax=absMax([totals]);
  const header=table.createTHead().insertRow();
  for(const title of ['Strike',...levels.expiries.map(e=>e.expiry),'All expiries']){
    const th=document.createElement('th');th.textContent=title;header.append(th);
  }
  const body=table.createTBody(),spotIdx=ks.findIndex(k=>k<=levels.spot);
  cells.forEach((values,i)=>{
    const row=body.insertRow(),label=row.insertCell();
    if(i===spotIdx)row.className='spot';
    label.className='k';
    label.textContent=[ks[i],ks[i]===levels.callWall?'CE wall':'',ks[i]===levels.putWall?'PE wall':''].join(' ');
    [...values,totals[i]].forEach((v,j)=>{
      const td=row.insertCell(),sum=j===columns.length;
      td.textContent=v===null?'—':compact.format(v);
      td.title=v===null?'No listed value':String(v)+' INR / 1%';
      td.style.backgroundColor=heatColor(v,sum?netMax:max);
      if(sum)td.className='net';
      else if(v!==null&&max>0&&Math.abs(v)===max)td.className='max';
    });
  });
}

type Point={asOf:string;levels:Profile|null};
type Mark={price:number;label:string;color:string};
const minute=60_000_000_000n;
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'});
// One independent underlying scale. The host chart can be an option premium.
export function drawSession(canvas:HTMLCanvasElement,rows:Point[],now:Profile,
  history:{minutes:number;strikes:Strike[]|null}[],kind:ExposureView,heat:boolean,marks:Mark[],zoom:number,pan:number){
  const ctx=canvas.getContext('2d');
  const width=canvas.clientWidth,height=canvas.clientHeight,dpr=window.devicePixelRatio||1;
  if(!ctx||width<250)return;
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.font='11px ui-monospace, Consolas, monospace';
  const ks=now.strikes.map(r=>r.strike).reverse(),top=26,bottom=height-26;
  const {min,max}=priceScale(ks,top,bottom);
  const hi=Math.max(max,now.spot),lo=Math.min(min,now.spot);
  const span=(hi-lo)/zoom,center=(hi+lo)/2+pan*span;
  const y=(k:number)=>top+(.5+(center-k)/span)*(bottom-top);
  const inverse=(py:number)=>center+(.5-(py-top)/(bottom-top))*span;
  const rowH=(bottom-top)*zoom/ks.length;
  const left=74,right=Math.floor(width*.73);
  const end=BigInt(rows[rows.length-1].asOf),start=BigInt(rows[0].asOf);
  const dt=Number(end-start+minute);
  const x=(stamp:string)=>left+Number(BigInt(stamp)-start)/dt*(right-left);
  const col=(right-left)*Number(minute)/dt;
  const grid=bands(ks,y),label=labelRows(ks,y,[],16);
  ctx.fillStyle='#98a9be';ctx.textBaseline='middle';
  ctx.fillText(heat?'SESSION HEAT  /  IST':'SPOT  /  IST',left,12);
  ctx.fillText(kind.toUpperCase()+' GEX',right+12,12);
  ctx.save();ctx.beginPath();ctx.rect(0,top,width,bottom-top);ctx.clip();
  ks.forEach((k,i)=>{
    if(!label.has(i))return;
    ctx.fillStyle='#b9c4d2';ctx.fillText(k.toLocaleString('en-IN',{maximumFractionDigits:6}),4,y(k));
    ctx.fillStyle='#213042';ctx.fillRect(left,y(k),width-left,1);
  });
  const series=(a:Strike[])=>{
    const indexed=new Map(a.map(r=>[r.strike,value(r,kind)]));
    return ks.map(k=>indexed.get(k)??null);
  };
  if(heat){
    const cells=rows.map(r=>r.levels?series(r.levels.strikes):[]);
    const peak=absMax(cells);
    cells.forEach((values,j)=>{
      const x0=x(rows[j].asOf),x1=rows[j+1]?x(rows[j+1].asOf):right;
      values.forEach((v,i)=>{
        ctx.fillStyle=heatColor(v,peak);
        ctx.fillRect(x0,grid[i].top,Math.min(x1-x0,col),grid[i].bot-grid[i].top);
      });
    });
  }
  const path=(read:(l:Profile)=>number|null,color:string,dash:number[]=[])=>{
    ctx.beginPath();ctx.lineWidth=2;ctx.strokeStyle=color;ctx.setLineDash(dash);
    let last:bigint|undefined;
    for(const r of rows){
      const v=r.levels&&read(r.levels),t=BigInt(r.asOf);
      if(v==null){last=undefined;continue;}
      if(last===undefined||t-last>minute)ctx.moveTo(x(r.asOf),y(v));
      else ctx.lineTo(x(r.asOf),y(v));
      last=t;
    }
    ctx.stroke();ctx.setLineDash([]);
  };
  path(l=>l.callWall,'#ef4444');path(l=>l.putWall,'#10b981');
  if(kind!=='Unsigned')path(l=>l.flips.reduce<number|null>((a,b)=>a===null||Math.abs(b-l.spot)<Math.abs(a-l.spot)?b:a,null),'#f59e0b',[5,4]);
  path(l=>l.spot,'#ffffff');
  barsPanel(ctx,ks,series(now.strikes),y,rowH,right+8,width-6,PAST.map(g=>{
    const a=history.find(h=>String(h.minutes)===g.ago)?.strikes;
    return {...g,vals:a?series(a):null};
  }));
  for(const m of marks){
    ctx.fillStyle=m.color;
    for(let i=left;i<right;i+=7)ctx.fillRect(i,y(m.price),4,1);
    tag(ctx,m.label+' '+Number(m.price.toFixed(4)),right,y(m.price),m.color,'#0b0e14','right');
  }
  tag(ctx,String(now.spot),left,y(now.spot),'#ffffff');
  ctx.restore();ctx.fillStyle='#9baebf';
  ctx.fillText(clock.format(Number(start/1000000n)),left,height-11);
  ctx.fillText(clock.format(Number(end/1000000n)),right-38,height-11);
  return inverse;
}
