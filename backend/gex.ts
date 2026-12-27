// Offline INR analytics. Adapted from Tape to Edge, Edge-GEX-Lab gexlab/engine/gex.py
// (contract_gex, _pick_wall, sweep and zero-run handling). MIT notice below.
import { readProjection, assertInstrument, type Instrument } from './phase2/contract-v2.ts';

export interface Contract {
  instrument: Instrument;
  extension: {
    key:string; revision:number; underlying:string; master:string; calendar:string;
    trading_date:string; kind:'option'; code:string; expiry:string; strike:string; right:'CE'|'PE';
  };
}
type Clock = { observed:string; available:string };
export type Chain = {
  id:string; underlying:string; segment:string; day:string; master:string; calendar:string;
  asOf:string; maxQuoteAge:string; maxOiAge:string; spot:Clock & {underlying:string; price:number};
  settlement:Record<string,string>; oiUnit:'contracts'|'units'; unitSource:string;
  contracts:Contract[];
  optionBooks?:string[]; // unmodified Phase 3 Rust projection lines
  quotes:(Clock & {key:string; revision:number; oi:string; oiObserved:string; iv:number})[];
};
function requireValid(ok:unknown, message:string):asserts ok {
  if (!ok) throw Error(message);
}
function text(s:string) {
  requireValid(typeof s==='string' && s.trim() && s===s.trim(),'invalid identity');
}
function integer(v:unknown) {
  requireValid(typeof v==='string' && /^(0|[1-9]\d{0,19})$/.test(v),'expected exact unsigned integer string');
  const n=BigInt(v);
  requireValid(n < 1n<<64n,'integer overflow');
  return n;
}
function instant(s:string) {
  const n=integer(s);
  requireValid(n>0n && n<1n<<63n,'invalid instant');
  return n;
}
function day(n:bigint) {
  return new Date(Number(n/1000000n)+19800000).toISOString().slice(0,10);
}
function positive(v:number) {
  requireValid(Number.isFinite(v) && v>0,'invalid positive number');
  return v;
}
type Leg={key:string;expiry:string;strike:number;right:'CE'|'PE';units:number;volTime:number;logK:number};
function validate(c:Chain) {
  for(const s of [c.id,c.underlying,c.calendar,c.master,c.unitSource]) text(s);
  requireValid(['NSE_FNO','BSE_FNO'].includes(c.segment),'Indian equity derivatives only');
  requireValid(c.oiUnit==='contracts'||c.oiUnit==='units','unknown OI unit');
  const t=instant(c.asOf), qa=integer(c.maxQuoteAge), oa=integer(c.maxOiAge);
  requireValid(c.day===day(t) && c.spot.underlying===c.underlying,'session or underlying mismatch');
  function clock(a:Clock) {
    const observed=instant(a.observed), available=instant(a.available);
    requireValid(observed<=available && available<=t && day(observed)===c.day && t-observed<=qa,'stale or future quote');
    return available;
  }
  clock(c.spot);
  positive(c.spot.price);
  requireValid(Array.isArray(c.contracts)&&Array.isArray(c.quotes)&&c.contracts.length>0,'empty universe');
  const quotes=new Map(c.quotes.map(q=>[q.key,q]));
  requireValid(quotes.size===c.quotes.length && quotes.size===c.contracts.length,'duplicate or incomplete chain');
  const seen=new Set<string>();
  const legs:Leg[]=[];
  for(const {instrument:i,extension:e} of c.contracts) {
    assertInstrument(i);
    requireValid(typeof i.native_id==='string' && /^[1-9]\d{0,9}$/.test(i.native_id) &&
      Number(i.native_id)<=4294967295 && i.venue===c.contracts[0].instrument.venue &&
      e.code===c.contracts[0].extension.code,'inconsistent instrument family');
    const q=quotes.get(i.key);
    requireValid(q && q.revision===i.revision && e.revision===i.revision && e.key===i.key &&
      i.key===c.segment+':'+i.native_id && i.segment===c.segment && i.currency==='INR' &&
      i.valuation==='linear' && i.session_calendar===c.calendar && e.calendar===c.calendar &&
      e.trading_date===c.day && e.master===c.master && e.underlying===c.underlying &&
      e.kind==='option' && ['OPTIDX','OPTSTK'].includes(e.code) &&
      (e.right==='CE'||e.right==='PE'),'master mismatch');
    quotes.delete(i.key);
    const available=clock(q), oiTime=instant(q.oiObserved);
    requireValid(oiTime<=available && t-oiTime<=oa,'stale or future OI');
    const end=instant(c.settlement[e.expiry]);
    requireValid(end>t && day(end)===e.expiry && (i.expiry_ns===null||end===i.expiry_ns),'expiry mismatch');
    requireValid(typeof e.strike==='string' && /^\d{1,12}(\.\d{1,12})?$/.test(e.strike),'invalid strike');
    const strike=positive(Number(e.strike)), id=[e.expiry,strike,e.right].join('/');
    requireValid(!seen.has(id),'duplicate contract');
    seen.add(id);
    const units=integer(q.oi)*(c.oiUnit==='contracts'?i.lot_quanta:1n);
    requireValid(units<=BigInt(Number.MAX_SAFE_INTEGER),'OI precision overflow');
    const volTime=positive(positive(q.iv)*Math.sqrt(Number(end-t)/31536000e9));
    legs.push({key:i.key,expiry:e.expiry,strike,right:e.right,units:Number(units),volTime,logK:Math.log(strike)});
  }
  return legs.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
}
function exposure(l:Leg,s:number,logS:number) {
  const v=l.volTime, d=(logS-l.logK)/v+v/2;
  const gamma=Math.exp(-d*d/2)/(Math.sqrt(2*Math.PI)*s*v);
  const amount=gamma*l.units*s*s*0.01;
  requireValid(Number.isFinite(amount),'model range');
  return l.right==='CE'?amount:-amount;
}
function total(legs:Leg[],s:number) {
  const logS=Math.log(s);
  let sum=0, correction=0;
  for(const leg of legs) {
    const x=exposure(leg,s,logS)-correction;
    const next=sum+x;
    correction=(next-sum)-x;
    sum=next;
  }
  return sum;
}
type Row={strike:number;CE:number;PE:number};
function wall(rows:Row[],side:'CE'|'PE',s:number) {
  let best:Row|undefined;
  for(const row of rows) {
    const value=Math.abs(row[side]);
    if(!value) continue;
    const prev=best?Math.abs(best[side]):0, tol=1e-9*Math.max(value,prev);
    // Rows are ascending, so equal distances retain the lower strike.
    if(!best || value>prev+tol || (Math.abs(value-prev)<=tol && Math.abs(row.strike-s)<Math.abs(best.strike-s)))
      best=row;
  }
  return best?.strike??null;
}
function profile(legs:Leg[],s:number) {
  const rows=new Map<number,Row>();
  let gross=0;
  for(const l of legs) {
    const row=rows.get(l.strike)??{strike:l.strike,CE:0,PE:0};
    const g=exposure(l,s,Math.log(s));
    row[l.right]+=g;
    gross+=Math.abs(g);
    rows.set(l.strike,row);
  }
  const strikes=[...rows.values()].sort((a,b)=>a.strike-b.strike);
  const net=total(legs,s);
  requireValid(Number.isFinite(gross)&&Number.isFinite(net),'aggregate overflow');
  return {net,gross,callWall:wall(strikes,'CE',s),putWall:wall(strikes,'PE',s),strikes};
}

// Sample around individual gamma peaks as well as across the full band.
// Repeat at double density and refuse unstable sign changes.
function sweep(legs:Leg[],s:number,band:number,tolerance:number,density:number) {
  const lo=s*(1-band),hi=s*(1+band),grid=new Set<number>([lo,hi,s]);
  const add=(p:number)=>{if(p>lo&&p<hi) grid.add(p);};
  for(let i=1;i<256*density;i++) add(lo+(hi-lo)*i/(256*density));
  for(const l of legs) {
    if(!l.units) continue;
    add(l.strike);
    const v=l.volTime;
    for(let j=-8*density;j<=8*density;j++) add(l.strike*Math.exp(v*(j/density-v/2)));
    requireValid(grid.size*legs.length<=50000000,'sweep budget exceeded');
  }
  let left=0,previous=0;
  const roots:number[]=[];
  for(const right of [...grid].sort((a,b)=>a-b)) {
    const value=total(legs,right);
    if(!value) continue;
    if(previous && Math.sign(previous)!==Math.sign(value)) {
      let a=left,b=right;
      for(let step=0;b-a>tolerance/4;step++) {
        requireValid(step<80,'root resolution');
        const mid=(a+b)/2,m=total(legs,mid);
        if(m===0) {
          // Distinguish an exact root from numerical underflow across a gap.
          requireValid(legs.some(l=>exposure(l,mid,Math.log(mid))!==0),'unresolved zero plateau');
          a=b=mid;
        } else if(Math.sign(m)===Math.sign(previous)) a=mid;
        else b=mid;
      }
      roots.push((a+b)/2);
    }
    left=right;
    previous=value;
  }
  return roots;
}
function bookContext(c:Chain) {
  if(c.optionBooks===undefined) return [];
  requireValid(Array.isArray(c.optionBooks),'invalid book list');
  const instruments=new Map(c.contracts.map(r=>[r.instrument.key,r.instrument]));
  const now=instant(c.asOf);
  return c.optionBooks.map(line=>{
    requireValid(typeof line==='string','expected Rust projection');
    const p=readProjection(line), i=instruments.get(p.market);
    requireValid(i && p.master_revision===c.master && p.calendar_revision===c.calendar &&
      typeof p.tick==='string' && Number(p.tick)===Number(i.tick_num)/Number(i.tick_den),'book identity');
    instruments.delete(p.market);
    requireValid(day(p.received_ns)===c.day && p.received_ns<=now &&
      now-p.received_ns<=integer(c.maxQuoteAge) && (p.exchange_ns===null ||
       (p.exchange_ns>0n && p.exchange_ns<=p.received_ns && now-p.exchange_ns<=integer(c.maxQuoteAge))),
       'book clock');
    return {key:p.market,ordinal:String(p.ordinal),epoch:String(p.epoch),received:String(p.received_ns),
      sourceDepth:p.source_depth,recordedDepth:p.recorded_depth,bids:p.saved_bids,asks:p.saved_asks,
      bidTicks:String(p.rows[0].px_ticks),askTicks:String(p.rows[p.saved_bids].px_ticks)};
  });
}
export function calculateGex(c:Chain,band=0.10,tolerance=0.0001) {
  const legs=validate(c),s=c.spot.price;
  requireValid(positive(band)<1 && positive(tolerance)<s*band,'sweep parameters');
  const books=bookContext(c),summary=profile(legs,s);
  requireValid(summary.gross>0,'no usable exposure');
  const groups=new Map<string,Leg[]>();
  for(const leg of legs) {
    const g=groups.get(leg.expiry)??[];
    g.push(leg);
    groups.set(leg.expiry,g);
  }
  const expiries=[...groups.keys()].sort().map(expiry=>({expiry,...profile(groups.get(expiry)!,s)}));
  const coarse=sweep(legs,s,band,tolerance,1),flips=sweep(legs,s,band,tolerance,2);
  requireValid(coarse.length===flips.length && flips.every((v,i)=>Math.abs(v-coarse[i])<=tolerance),'unstable sweep');
  return {id:c.id,asOf:c.asOf,underlying:c.underlying,segment:c.segment,master:c.master,calendar:c.calendar,
    spot:s,model:'BSM r=q=0 ACT/365 frozen IV',units:'INR per 1% move',sign:'assumed CE+ PE-',
    contractCount:legs.length,coverage:'declared universe only',...summary,expiries,band,tolerance,flips,
    regime:Math.abs(summary.net)<0.02*summary.gross?'neutral':summary.net>0?'positive':'negative',
    books,guidance:false};
}

// JSON transports nanoseconds, integer quanta and OI as decimal strings.
export function readChain(line:string):Chain {
  const c=JSON.parse(line);
  for(const {instrument:i} of c.contracts) {
    for(const key of ['tick_num','tick_den','qty_num','qty_den','lot_quanta','multiplier_num','multiplier_den'])
      i[key]=integer(i[key]);
    if(i.expiry_ns!==null) i.expiry_ns=instant(i.expiry_ns);
  }
  return c;
}

/*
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
