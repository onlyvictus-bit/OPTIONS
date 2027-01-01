import {ltWeight} from '../shared/lt-sample.ts';
import {gammaGexScore,type GammaGexFrame} from '../../backend/gex-study.ts';

export const chartStudies=['Momentum','Depth sync','ORB study'] as const;
// Keep the three specialised renderers distinct from native chart detail views.
export const liveViews=[...chartStudies,'Map','Profiles','Session heat','Price pane','Expiry board','Paper plan','Audit','Strikes','Journal'] as const;
export function studyRequest(value:unknown,origin:string,parent:boolean){
 if(!parent||origin!=='http://127.0.0.1:63863'||!value||typeof value!=='object'||
    !('type' in value)||value.type!=='lmf-study'||!('name' in value))return null;
 return value.name===''?'':liveViews.find(n=>n===value.name)??null;
}
export function depthReading(b:DepthBook,half=25){
 const stats=depthStats(b,half),[bid,bq]=b.bids[0],[ask,aq]=b.asks[0];
 return {...stats,micro:(bid*aq+ask*bq)/(bq+aq)};
}
// Display only published levels, with each side accumulated from its own touch.
export function premiumLadder(book:DepthBook,halfLife=25){
 const side=(rows:DepthBook['asks'])=>{
   let total=0;
   return rows.slice(0,5).map(([p,q])=>[p,q,total+=q] as const);
 };
 return {bids:side(book.bids),asks:side(book.asks),
   reading:book.bids.length&&book.asks.length?depthReading(book,halfLife):undefined};
}
type DatedFrame=Omit<GammaGexFrame,'options'>&{options:readonly (GammaGexFrame['options'][number]&{expiry:string})[]};
export function expiryScores(frames:readonly DatedFrame[]){
 const dates=[...new Set(frames.at(-1)?.options.map(o=>o.expiry))].sort();
 return dates.map(expiry=>{
   const input=frames.slice(-2).map(f=>({...f,options:f.options.filter(o=>o.expiry===expiry)}));
   return {expiry,score:gammaGexScore(input)};
 });
}

export type DepthBook={bids:[number,number][];asks:[number,number][]};
export function depthStats(book:DepthBook,halfLife:number,inner=1,outer=2.5){
 if(!(halfLife>0&&inner>0&&outer>inner&&Number.isFinite(halfLife+outer)))throw Error('Invalid depth settings');
 const side=(rows:[number,number][],sign:number)=>{
   const touch=rows[0]?.[0];
   if(!(touch>0))throw Error('Missing book side');
   let weighted=0,near=0,far=0,reach=-1;
   for(const [p,q] of rows){
     const distance=sign*(p-touch)*100/touch;
     if(!Number.isFinite(distance+q)||p<=0||q<0||distance<=reach)throw Error('Invalid ladder');
     reach=distance;weighted+=q*ltWeight(distance*100,halfLife);
     if(distance<inner)near+=q;else if(distance<outer)far+=q;
   }
   return {touch,weighted,near,far,reach};
 };
 const bid=side(book.bids,-1),ask=side(book.asks,1);
 if(bid.touch>=ask.touch)throw Error('Crossed ladder');
 const reach=Math.min(bid.reach,ask.reach);
 return {bid,ask,complete:reach>=outer,nearComplete:reach>=inner,
   imbalance:bid.near+ask.near?100*(bid.near-ask.near)/(bid.near+ask.near):null};
}

export function asOfIndex(times:readonly string[],time:string){
 const at=BigInt(time);
 let lo=0,hi=times.length;
 while(lo<hi){
   const mid=(lo+hi)>>>1;
   if(BigInt(times[mid])<=at)lo=mid+1;else hi=mid;
 }
 return lo-1;
}

/**
 * Translate a click in the original Edge session canvas into the retained
 * report timestamp.  The constants deliberately match HeatSession's public
 * canvas geometry.  A click on the strike axis or exposure rail is rejected,
 * so it can never move the premium replay from a non-temporal control.
 */
export function edgeSessionStamp(times:readonly string[],view:'combined'|'session',x:number,width:number){
  if(!times.length||!Number.isFinite(x)||!Number.isFinite(width)||width<=0)return null;
  const left=62,right=width-(view==='combined'?Math.min(330,Math.round(width*.32)):66);
  if(x<left||x>=right||right<=left)return null;
  const first=BigInt(times[0]),last=BigInt(times.at(-1)!);
  if(last<first)return null;
  // HeatSession groups visual columns by the minute containing each snapshot.
  const minute=60_000_000_000n,open=first/minute*minute,close=last/minute*minute+minute;
  const numerator=BigInt(Math.floor((x-left)*1_000_000));
  const target=open+(close-open)*numerator/BigInt(Math.floor((right-left)*1_000_000));
  const index=asOfIndex(times,String(target));
  return index<0?null:times[index]!;
}
type Reading={spot:number;high:number|null;low:number|null;nearestZeroGamma:number|null;regime:string;callWall:number|null;putWall:number|null};
export function observations(a:Reading|null,b:Reading|null){
 if(!b)return a?['Gap']:[];
 if(!a)return ['Available'];
 const changes:string[]=[];
 if(a.high===null&&b.high!==null)changes.push('Range fixed');
 if(a.regime!==b.regime)changes.push('Regime change');
 for(const k of ['callWall','putWall'] as const)if(a[k]!==b[k])changes.push((k==='callWall'?'CE':'PE')+' wall '+(b[k]??'lost'));
 if(a.nearestZeroGamma!==null&&b.nearestZeroGamma!==null&&(a.spot-a.nearestZeroGamma)*(b.spot-b.nearestZeroGamma)<0)changes.push('Zero γ side change');
 if(b.high!==null&&b.low!==null&&a.high!==null&&a.low!==null){
   if(a.spot<=a.high&&b.spot>b.high)changes.push('Above range');
   if(a.spot>=a.low&&b.spot<b.low)changes.push('Below range');
   if((a.spot>a.high||a.spot<a.low)&&b.spot>=b.low&&b.spot<=b.high)changes.push('Back inside');
 }
 return changes;
}

// Same-contract snapshots in source order. Quote changes cannot identify a participant
// or distinguish a cancellation from a fill. Count recoveries only up to prior depletion.
export function touchFlow(books:readonly (DepthBook & {time?:number})[],
 prints:readonly {time:number;price:number;qty:number;side:string;estimated:boolean}[]){
 if(books.length<2)return null;
 const out={ofi:0,bidRefill:0,askRefill:0,bidHeld:0,askHeld:0};
 const depleted={bids:0,asks:0};
 for(let i=1;i<books.length;i++){
   const a=books[i-1],b=books[i],t=a.time,u=b.time;
   if(t===undefined||u===undefined||!Number.isFinite(t+u)||u<t)return null;
   for(const side of ['bids','asks'] as const){
     const bid=side==='bids',sign=bid?1:-1;
     const prev=a[side][0],next=b[side][0];
     if(!prev||!next)return null;
     const [p,q]=prev,[price,qty]=next;
     if(!(p>0&&price>0&&Number.isFinite(p+price)&&Number.isSafeInteger(q)&&Number.isSafeInteger(qty)&&q>0&&qty>0))return null;
     const move=sign*(price-p);
     out.ofi+=sign*((move>=0?qty:0)-(move<=0?q:0));
     if(move!==0){depleted[side]=0;continue;}
     out[bid?'bidRefill':'askRefill']+=Math.min(depleted[side],Math.max(0,qty-q));
     depleted[side]=Math.max(0,depleted[side]+q-qty);
     // No same-ms cross-channel sequence. Only strictly enclosed observed prints qualify.
     for(const r of prints)if(r.estimated===false&&r.side===(bid?'sell':'buy')&&r.price===price&&
       Math.floor(t)<r.time&&r.time<Math.floor(u)&&Number.isSafeInteger(r.qty)&&r.qty>0)
       out[bid?'bidHeld':'askHeld']+=r.qty;
   }
 }
 return out;
}

type ClosedRangeBar={start:string;available:string;high:number;low:number;close:number;at:string;upper:number;lower:number};
/** First close outside after being inside. One open observation at a time, re-arm inside.
 * An OHLC bar cannot resolve which barrier was touched first. */
export function orbOutcomes(bars:readonly ClosedRangeBar[]){
 const step=300000000000n;
 type Trial={at:string;side:'CE'|'PE';entry:number;stop:number;target:number;state:string;end:string|null};
 const trials:Trial[]=[];
 let last:ClosedRangeBar|undefined,active:Trial|undefined,armed=true;
 for(const b of bars){
   const start=BigInt(b.start);
   if(![b.low,b.high,b.close,b.upper,b.lower].every(v=>Number.isFinite(v)&&v>0)||b.low>b.close||b.close>b.high||
      b.lower>b.upper||BigInt(b.available)<start+step||BigInt(b.at)<BigInt(b.available))throw Error('Invalid outcome bar');
   if(last){
     if(start<=BigInt(last.start)||last.upper!==b.upper||last.lower!==b.lower)throw Error('Unordered bars or changed opening range');
     if(start!==BigInt(last.start)+step){
       if(active)active.state='Missing candle';
       active=undefined;armed=false;
     }
   }
   last=b;
   if(active){
     const up=active.side==='CE';
     const stop=up?b.low<=active.stop:b.high>=active.stop;
     const target=up?b.high>=active.target:b.low<=active.target;
     if(stop||target){
       active.state=stop&&target?'Both · order unknown':stop?'Stop touched':'2R touched';
       active.end=b.at;active=undefined;
     }
   }
   const side=b.close>b.upper?'CE':b.close<b.lower?'PE':null;
   if(!side){armed=!active;continue;}
   if(active||!armed)continue;
   armed=false;
   const stop=(b.upper+b.lower)/2,target=b.close+2*(b.close-stop);
   const valid=BigInt(b.at)===start+step&&target>0;
   const trial:Trial={at:b.at,side,entry:b.close,stop,target,state:valid?'Open at cursor':'Late or invalid reference',end:null};
   trials.push(trial);
   if(valid)active=trial;
 }
 return trials;
}

/** Conservative overlap of visible depletion, same-side aggressor prints and
 * immediately following refill at an unchanged touch. No inferred fills. */
export function pairedRefill(books:readonly (DepthBook & {time?:number})[],
 prints:readonly {time:number;price:number;qty:number;side:string;estimated:boolean}[]){
 const out={bid:0,ask:0,episodes:0};
 for(let i=2;i<books.length;i++){
   const a=books[i-2],b=books[i-1],c=books[i];
   if(a.time===undefined||b.time===undefined||c.time===undefined||!(a.time<b.time&&b.time<c.time))continue;
   for(const key of ['bids','asks'] as const){
     const x=a[key][0],y=b[key][0],z=c[key][0];
     if(!x||!y||!z||x[0]!==y[0]||x[0]!==z[0]||y[1]>=x[1]||z[1]<=y[1])continue;
     const from=Math.floor(a.time),to=Math.floor(b.time);
     let hit=0;
     for(const r of prints)if(r.estimated===false&&r.side===(key==='bids'?'sell':'buy')&&r.time>from&&r.time<to&&
       r.price===x[0]&&Number.isSafeInteger(r.qty)&&r.qty>0)hit+=r.qty;
     const overlap=Math.min(hit,x[1]-y[1],z[1]-y[1]);
     if(overlap>0){out[key==='bids'?'bid':'ask']+=overlap;out.episodes++;}
   }
 }
 return out;
}

/** Independent ORB snapshot research. A repeated last-trade value in a quote
 * is not a print. Collapse same-ms observations to the last received state. */
type RangeMinute={time:number;high:number;low:number;close:number};
function openingRange(minutes:RangeMinute[]){
 const high=(rows:RangeMinute[])=>Math.max(...rows.map(b=>b.high)),low=(rows:RangeMinute[])=>Math.min(...rows.map(b=>b.low));
 const upper=high(minutes.slice(0,15)),lower=low(minutes.slice(0,15)),bars:ClosedRangeBar[]=[];
 const ns=(s:number)=>String(BigInt(s)*1000000000n);
 for(let j=15;j+5<=minutes.length;j+=5){
   const run=minutes.slice(j,j+5),end=ns(run[0].time+300);
   bars.push({start:ns(run[0].time),at:end,available:end,high:high(run),low:low(run),close:run[4].close,upper,lower});
 }
 return {upper,lower,bars,high,low};
}

// Only completed bars through this book. A sampled future is never an option chain.
export function sampledRange(rows:readonly number[][],opening:number,receipt:number){
 if(!Number.isSafeInteger(opening)||opening<=0||opening%60000||!Number.isSafeInteger(receipt)||receipt<opening)return null;
 const count=Math.floor((receipt-opening)/60000);
 if(count<15||count>1440)return null;
 const minutes:RangeMinute[]=[];
 for(const [time,open,high,low,close] of rows){
   if(time<opening||time+60000>receipt)continue;
   if(time!==opening+minutes.length*60000||![open,high,low,close].every(n=>Number.isFinite(n)&&n>0)||
     high<Math.max(open,close)||low>Math.min(open,close))return null;
   minutes.push({time:time/1000,high,low,close});
 }
 if(minutes.length!==count)return null;
 const {upper,lower,bars}=openingRange(minutes);
 const last=bars.at(-1),context=rangeSequence(bars.slice(-3)).at(-1);
 const session={from:opening,to:opening+count*60000,open:rows.find(r=>r[0]===opening)![1],
   high:Math.max(...minutes.map(m=>m.high)),low:Math.min(...minutes.map(m=>m.low)),close:minutes.at(-1)!.close};
 return {upper,lower,mid:(upper+lower)/2,last,context,bars,session};
}

export function orbWindow(text:string){
 type Level={price:number;quantity:number;orders:number};
 type Tick={received_at_ms:number;time:number;volume:number;price:number;bids:Level[];asks:Level[]};
 type Bar={time:number;symbol:string;volume?:number;high:number;low:number;open:number;close:number};
 const {schema,at,inst:i,feed:f,open}=JSON.parse(text) as {schema:string;at:number;open:number;
   inst:{security_id:string;symbol:string;exchange_segment:string;expiry?:string;tick_size:number;side?:string};
   feed:{security_id:string;symbol:string;exchange_segment:string;depth_level:number;ticks:Tick[];provider_bars:Bar[]}};
 const day=(ms:number)=>Math.floor((ms+19800000)/86400000);
 if(schema!=='orb-window-v1'||!Number.isSafeInteger(at)||!Number.isSafeInteger(open)||open%60||open<=0||day(at)!==day(open*1000)||
    !i.symbol||i.symbol!==f.symbol||!i.exchange_segment||i.exchange_segment!==f.exchange_segment||i.security_id!==f.security_id||
    !/^[1-9]\d*$/.test(i.security_id)||!Number.isFinite(i.tick_size)||i.tick_size<=0||i.side||
    !Number.isInteger(f.depth_level)||f.depth_level<1||f.depth_level>4096||
    !Array.isArray(f.ticks)||!f.ticks.length||f.ticks.length>100000||!Array.isArray(f.provider_bars)||f.provider_bars.length>1440)
   throw Error('Invalid underlying window');
 if(i.expiry!=null&&(!/^\d{4}-\d{2}-\d{2}$/.test(i.expiry)||!Number.isFinite(Date.parse(i.expiry))||
   new Date(i.expiry).toISOString().slice(0,10)!==i.expiry||day(at)>day(Date.parse(i.expiry))))throw Error('Invalid or expired future');
 const states=new Map<number,DepthBook & {time:number}>();
 const rejected=new Set<number>();let invalid=0;
 let last=0;
 const ladder=(rows:Level[])=>{
   if(!Array.isArray(rows)||!rows.length||rows.length>f.depth_level)throw Error('Missing or oversized ladder');
   return rows.map(({price,quantity,orders}):[number,number]=>{
     if(!Number.isFinite(price)||price<=0||Math.abs(Math.round(price/i.tick_size)*i.tick_size-price)>i.tick_size*1e-6||
       !Number.isSafeInteger(quantity)||quantity<=0||quantity>4294967295||!Number.isSafeInteger(orders)||orders<0)throw Error('Bad depth row');
     return [price,quantity];
   });
 };
 for(const t of f.ticks){
   const time=t.received_at_ms;
   if(!Number.isSafeInteger(time)||time<last||time>at||time<open*1000||!Number.isSafeInteger(t.time)||t.time<=0||t.time*1000>time+2000||
      !Number.isFinite(t.price)||t.price<=0||!Number.isSafeInteger(t.volume)||t.volume<0)throw Error('Invalid observation');
   const book={time,bids:ladder(t.bids),asks:ladder(t.asks)};
   last=time;
   // Validate every observation, including intermediate rows sharing a receipt.
   // Weighting and band statistics are only consumed for the retained book.
   try{
     if(book.bids[0][0]>=book.asks[0][0]||
        book.bids.some(([p],j)=>j>0&&p>=book.bids[j-1][0])||
        book.asks.some(([p],j)=>j>0&&p<=book.asks[j-1][0]))throw Error('Invalid ladder');
   }
   catch{rejected.add(time);invalid++;states.delete(time);continue;}
   if(!rejected.has(time))states.set(time,book);
 }
 const books=[...states.values()],top=books[books.length-1],tick=f.ticks[f.ticks.length-1];
 if(!top||top.time!==last)throw Error('Latest book invalid');
 // Never bridge a rejected group or an extended outage with an OFI or refill transition.
 const cuts=[...rejected];let next=0,start=0,transitions=0;
 const sum={ofi:0,bidRefill:0,askRefill:0};
 for(let j=1;j<=books.length;j++){
   const t=books[j-1].time;
   while(next<cuts.length&&cuts[next]<=t)next++;
   if(j<books.length&&books[j].time-t<=5000&&!(cuts[next]<books[j].time))continue;
   const part=touchFlow(books.slice(start,j),[]);
   if(part){sum.ofi+=part.ofi;sum.bidRefill+=part.bidRefill;sum.askRefill+=part.askRefill;transitions+=j-start-1;}
   start=j;
 }
 const [bid,bq]=top.bids[0],[ask,aq]=top.asks[0];
 const minutes=f.provider_bars;
 for(const [n,b] of minutes.entries()){
   if((b.volume!==undefined&&(!Number.isSafeInteger(b.volume)||b.volume<0))||b.time!==open+n*60||b.symbol!==i.symbol||(b.time+60)*1000>at||
     ![b.open,b.close,b.high,b.low].every(v=>Number.isFinite(v)&&v>0)||b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close))
     throw Error('Incomplete or invalid minute history');
 }
 if(minutes.length<15)throw Error('Opening minutes unavailable');
 const {upper,lower,bars,high,low}=openingRange(minutes);
 const visible=(book:DepthBook)=>{
   const bidQuantity=book.bids.reduce((sum,row)=>sum+row[1],0),askQuantity=book.asks.reduce((sum,row)=>sum+row[1],0);
   return {bidQuantity,askQuantity,imbalance:bidQuantity+askQuantity?100*(bidQuantity-askQuantity)/(bidQuantity+askQuantity):null};
 };
 const first=books[0],lastVisible=visible(top),firstVisible=visible(first);
 const movement=()=>({up:0,down:0,pull:0,stack:0,run:1});
 const shifts={bids:movement(),asks:movement()};
 let cut=0;
 for(let index=1;index<books.length;index++){
   const previous=books[index-1],current=books[index];
   while(cut<cuts.length&&cuts[cut]<=previous.time)cut++;
   if(current.time-previous.time>5000||cuts[cut]<current.time){shifts.bids.run=shifts.asks.run=1;continue;}
   for(const side of ['bids','asks'] as const){
     const [price,qty]=previous[side][0],[next,size]=current[side][0],x=shifts[side];
     if(next!==price){x.run=1;if(next>price)x.up++;else x.down++;continue;}
     x.run++;x.pull+=Math.max(0,qty-size);x.stack+=Math.max(0,size-qty);
   }
 }
 const {bids:B,asks:A}=shifts;
 const concentration=(levels:[number,number][],total:number)=>levels.reduce((s,[,q])=>s+(q/total)**2,0);
 const max=(levels:[number,number][])=>levels.reduce((best,row)=>row[1]>best[1]?row:best);
 const cluster=(levels:[number,number][])=>{const [p,q]=max(levels);return q+' @ '+p;};
 const complete=minutes.length;
 const tail=minutes.slice(Math.max(0,complete-14));
 let atr:number|null=null;
 if(tail.length===14){
   let total=0;
   for(let index=0;index<tail.length;index++){
     const before=minutes[complete-14+index-1];
     total+=Math.max(tail[index].high-tail[index].low,before?Math.abs(tail[index].high-before.close):0,before?Math.abs(tail[index].low-before.close):0);
   }
   atr=total/tail.length;
 }
 const volumeTotal=minutes.every(b=>b.volume!==undefined)?minutes.reduce((s,b)=>s+b.volume!,0):0;
 const typical=(b:Bar)=>(b.high+b.low+b.close)/3;
 const vwap=volumeTotal?minutes.reduce((sum,b)=>sum+typical(b)*b.volume!,0)/volumeTotal:null;
 const sigma=vwap===null?null:Math.sqrt(minutes.reduce((s,b)=>s+b.volume!*(typical(b)-vwap)**2,0)/volumeTotal);
 const prior=minutes.slice(-15,-1),latest=minutes.at(-1)!;
 const breakout=latest.close>high(prior)?'Above prior high':latest.close<low(prior)?'Below prior low':'Inside prior range';
 const width=high(tail)-low(tail);
 const previousWidth=minutes.length>=28?high(minutes.slice(-28,-14))-low(minutes.slice(-28,-14)):null;
 const latest5=bars.at(-1),prior5=bars.at(-2);
 const outside=(b:ClosedRangeBar)=>b.close>upper?1:b.close<lower?-1:0;
 const signal=!latest5?'Waiting for close':!outside(latest5)?prior5&&outside(prior5)?'Potential trap · back inside':'Inside opening range':
   prior5&&outside(prior5)===outside(latest5)?'Two closes outside':'Breakout watch';
 const recent=minutes.slice(-3);
 const structure=recent.length===3&&recent[2].high>recent[1].high&&recent[1].high>recent[0].high&&recent[2].low>recent[1].low&&recent[1].low>recent[0].low?'Higher highs / higher lows':
   recent.length===3&&recent[2].high<recent[1].high&&recent[1].high<recent[0].high&&recent[2].low<recent[1].low&&recent[1].low<recent[0].low?'Lower highs / lower lows':'No three-bar directional structure';
 const percent=(value:number|null)=>value===null?'Unavailable':value.toFixed(2)+'%';
 const number=(value:number|null)=>value===null?'Unavailable':value.toFixed(2);
 const details:[string,string,string][]=[
   ['Opening range status',signal,'Last completed five-minute close · no execution inference'],
   ['Break of 14-minute range',breakout,'Close versus prior 14 completed minutes'],
   ['Realized range',number(high(minutes)-low(minutes)),'Session high minus low'],
   ['Range expansion',previousWidth?number(width/previousWidth)+'×':'Unavailable','Last 14 minutes versus preceding 14'],
   ['Midpoint / spread',number((bid+ask)/2)+' / '+number(ask-bid),'Best displayed prices'],
   ['Largest bid / ask',cluster(top.bids)+' / '+cluster(top.asks),'Displayed quantity @ price · no intent inferred'],
   ['Depth HHI · bid / ask',concentration(top.bids,lastVisible.bidQuantity).toFixed(4)+' / '+concentration(top.asks,lastVisible.askQuantity).toFixed(4),'Sum of squared visible quantity shares'],
   ['Same touch · bid / ask',B.run+' / '+A.run,'Consecutive sampled states, not individual orders'],
   ['VWAP dispersion',number(sigma),'Volume-weighted standard deviation of minute typical prices'],
   ['Book imbalance, visible',percent(lastVisible.imbalance),top.bids.length===top.asks.length?'top '+top.bids.length+' levels per side':top.bids.length+' bids / '+top.asks.length+' asks'],
   ['Visible depth, bid / ask',lastVisible.bidQuantity+' / '+lastVisible.askQuantity,top.bids.length===top.asks.length?'top '+top.bids.length+' levels per side':top.bids.length+' bids / '+top.asks.length+' asks'],
   ['Microprice versus midpoint',number(((bid*aq+ask*bq)/(bq+aq))-(bid+ask)/2),'visible best bid and ask only'],
   ['Bid movement','up '+B.up+' / down '+B.down,transitions+' adjacent valid receipt states'],
   ['Ask movement','up '+A.up+' / down '+A.down,transitions+' adjacent valid receipt states'],
   ['Visible bid pull / stack',B.pull+' / '+B.stack,'same best bid price only'],
   ['Visible ask pull / stack',A.pull+' / '+A.stack,'same best ask price only'],
   ['Visible depth change',((lastVisible.bidQuantity+lastVisible.askQuantity)-(firstVisible.bidQuantity+firstVisible.askQuantity)).toFixed(0),'first to last valid retained book'],
   ['Aggressor CVD','Unavailable','no confirmed aggressor-side trades'],
   ['Absorption','Unavailable','requires eligible prints plus same-touch depletion and refill'],
   ['ATR 14, completed minutes',number(atr),'Arithmetic true range mean, latest 14 complete minutes'],
   ['VWAP proxy, completed minutes',number(vwap),'reported bar volume, not a trade-by-trade VWAP'],
   ['Structure, completed minutes',structure,'last 3 complete minute bars']
 ];
 return {i,at,open,top,tick,upper,lower,bars:minutes.length,trials:orbOutcomes(bars),observations:f.ticks.length,
   receipts:books.length,invalid,quarantined:rejected.size,transitions,flow:transitions?sum:null,micro:(bid*aq+ask*bq)/(bq+aq),details};
}

/** One bounded receipt window. Displayed reductions are upper bounds on consumption.
 * Only prints strictly between books with the matching side and price overlap them. */
export function flowWindow(books:readonly (DepthBook & {time:number})[],prints:Parameters<typeof touchFlow>[1]){
 if(books.length<2||!touchFlow(books,[]))throw Error('Invalid flow history');
 const side=()=>({persist:1,consumed:0,unmatched:0});
 const bid=side(),ask=side(),start=Math.floor(books[0].time),end=Math.floor(books.at(-1)!.time);
 const tape=prints.filter(r=>r.estimated===false&&r.time>start&&r.time<end&&
   (r.side==='buy'||r.side==='sell')&&r.price>0&&Number.isSafeInteger(r.qty)&&r.qty>0).sort((a,b)=>a.time-b.time);
 let cursor=0,buy=0,sell=0,early=0,late=0,n=0;
 for(let i=1;i<books.length;i++){
   const a=books[i-1],b=books[i],from=Math.floor(a.time),to=Math.floor(b.time);
   let atBid=0,atAsk=0;
   while(cursor<tape.length&&tape[cursor].time<to){
     const t=tape[cursor++];if(t.time<=from)continue;
     n++;
     if(t.side==='buy'){buy+=t.qty;if(t.price===a.asks[0][0])atAsk+=t.qty;}
     else{sell+=t.qty;if(t.price===a.bids[0][0])atBid+=t.qty;}
     if(t.time<(start+end)/2)early+=t.qty;else late+=t.qty;
   }
   for(const key of ['bids','asks'] as const){
     const s=key==='bids'?bid:ask,[p,q]=a[key][0],[next,size]=b[key][0];
     if(p!==next){s.persist=1;continue;}
     s.persist++;
     const reduction=Math.max(0,q-size),matched=Math.min(reduction,key==='bids'?atBid:atAsk);
     s.consumed+=matched;s.unmatched+=reduction-matched;
   }
 }
 if(!Number.isSafeInteger(buy+sell)||![bid,ask].every(s=>Number.isSafeInteger(s.consumed+s.unmatched)))throw Error('Flow overflow');
 const mid=(b:DepthBook)=>(b.bids[0][0]+b.asks[0][0])/2;
 const move=mid(books.at(-1)!)-mid(books[0]),delta=n?buy-sell:null;
 return {bid,ask,buy,sell,delta,n,move,speed:n?1000*n/(end-start):null,
   divergence:delta!==null&&move*delta<0,slowing:early>0&&late>0&&late<early,
   volumeChange:early&&late?late-early:null};
}

/** Prefix-only classification. A missing or delayed close breaks confirmation. */
export function rangeSequence(bars:readonly ClosedRangeBar[]){
 orbOutcomes(bars);
 return bars.map((b,i)=>{
   const prev=bars[i-1],older=bars[i-2],step=300000000000n;
   const timely=(x:ClosedRangeBar)=>BigInt(x.at)===BigInt(x.start)+step;
   const contiguous=(x:ClosedRangeBar,y:ClosedRangeBar)=>timely(x)&&timely(y)&&BigInt(y.start)-BigInt(x.start)===step;
   const side=b.close>b.upper?'CE':b.close<b.lower?'PE':null;
   const before=prev&&contiguous(prev,b)?prev:undefined;
   const up=before&&before.close>b.upper,down=before&&before.close<b.lower;
   const state=!timely(b)?'Late':prev&&!before?'Gap':up&&side!=='CE'?'Failed breakout':down&&side!=='PE'?'Failed breakdown':
     side==='CE'?up?b.low<=b.upper?'Retest':'Two closes above':'Breakout watch':
     side==='PE'?down?b.high>=b.lower?'Retest':'Two closes below':'Breakdown watch':
     b.high>b.upper||b.low<b.lower?'Rejected excursion':'Inside';
   const trend=(a:ClosedRangeBar,c:ClosedRangeBar)=>c.high>a.high&&c.low>a.low?1:c.high<a.high&&c.low<a.low?-1:0;
   const direction=before?trend(before,b):null;
   const prior=before&&older&&contiguous(older,before)?trend(older,before):0;
   const structure=direction===null?'—':direction===1?'HH / HL':direction===-1?'LH / LL':'Mixed';
   const shift=!before||!prior?'—':b.close>before.high?prior===1?'BOS up':'CHoCH up':
     b.close<before.low?prior===-1?'BOS down':'CHoCH down':'No close break';
   return {state,structure,shift,side,at:b.at,trap:state.startsWith('Failed')||state==='Rejected excursion'};
 });
}

export function paperGates(g:{healthy:boolean;side:'CE'|'PE'|null;trap:boolean;room:boolean;flow:boolean;environment:boolean;contract:boolean;risk:boolean;history:boolean;invalidated?:boolean;caution?:boolean}){
 const gates:[string,boolean][]=[['Fresh linked data',g.healthy],['Outside close',!!g.side&&!g.trap],['Room to wall ≥ 2R',g.room],
   ['Confirmed futures flow',g.flow],['Signed OI and IV',g.environment],['Execution depth',g.contract],['Costed risk',g.risk],['Historical validation',g.history]];
 const missing=gates.filter(([,ok])=>!ok).map(([name])=>name);
 const state=!g.healthy?'BLOCKED':g.trap?'POTENTIAL TRAP':g.invalidated?'INVALIDATED':g.caution?'CAUTION':!g.side||!g.room||!g.flow||!g.environment?'WAIT':
   !g.contract||!g.risk||!g.history?'WATCH '+g.side:g.side+' PAPER SETUP';
 return {state,gates,missing};
}

/** Simple trailing mean of true ranges. A gap invalidates the window. */
export function completedATR(bars:readonly {start:string;high:number;low:number;close:number}[],period=14){
 if(!Number.isSafeInteger(period)||period<1||bars.length<=period)return null;
 let total=0;
 for(let i=bars.length-period;i<bars.length;i++){
   const b=bars[i],a=bars[i-1];
   if(BigInt(b.start)-BigInt(a.start)!==300000000000n||!(b.high>=b.close&&b.close>=b.low&&b.low>0&&a.close>0))return null;
   total+=Math.max(b.high,a.close)-Math.min(b.low,a.close);
 }
 return Number.isFinite(total)?total/period:null;
}

type SetupContext={call?:number|null;put?:number|null;zero?:number|null;net?:number;previousNet?:number;
 score?:number;priorScore?:number;flow?:number;volumeChange?:number;consumed?:'ask'|'bid';
 sweep?:'bid'|'ask'|null};
export function setupChecks(bars:readonly ClosedRangeBar[],x:SetupContext){
 const state=rangeSequence(bars).at(-1),b=bars.at(-1),a=bars.at(-2);
 const ok=!!(b&&state&&state.state!=='Gap'&&state.state!=='Late');
 const pair=ok&&!!a&&BigInt(a.at)===BigInt(a.start)+300000000000n;
 const up=!!(b&&b.close>b.upper),down=!!(b&&b.close<b.lower),dir=up?1:down?-1:0;
 const mid=b?(b.upper+b.lower)/2:0;
 const row=(name:string,available:boolean,signal:number,rule:string)=>({name,available:ok&&available,
   side:ok&&available?(signal>0?'CE':signal<0?'PE':null):null,rule});
 const sweep=x.sweep;
 return [
   row('A · Breakout',true,up&&(!a||a.close<=b!.upper)?1:0,'First close above range'),
   row('B · Breakdown',true,down&&(!a||a.close>=b!.lower)?-1:0,'First close below range'),
   row('C · Retest',pair,state?.state==='Retest'?dir:0,'Boundary touched and held'),
   row('D · Failed breakout',pair,state?.state==='Failed breakout'&&!down?-1:0,'Return inside from above'),
   row('E · Failed breakdown',pair,state?.state==='Failed breakdown'&&!up?1:0,'Return inside from below'),
   row('F · Call rejection',x.call!=null,b&&b.high>=x.call!&&b.close<x.call!?-1:0,'Prior call wall rejected'),
   row('G · Put rejection',x.put!=null,b&&b.low<=x.put!&&b.close>x.put!?1:0,'Prior put wall rejected'),
   row('H · Zero crossing',pair&&x.zero!=null,a&&b&&(a.close-x.zero!)*(b.close-x.zero!)<0?Math.sign(b.close-a.close):0,'Close across prior modeled zero'),
   row('I · Sweep reversal',sweep!==undefined&&x.flow!=null,
     sweep==='bid'&&x.flow!>0?1:sweep==='ask'&&x.flow!<0?-1:0,'Futures prints through touch, return and opposite net flow'),
   row('J · Expansion watch',pair&&x.flow!=null&&x.volumeChange!=null&&x.net!=null&&x.previousNet!=null&&!!x.consumed,
     x.net!<0&&x.net!<x.previousNet!&&x.volumeChange!>0&&dir*x.flow!>0&&x.consumed===(up?'ask':'bid')&&
     (state?.state==='Two closes above'||state?.state==='Two closes below')?dir:0,'Two closes, depletion, flow, increasing volume and more negative modeled gamma'),
   row('K · Momentum',pair&&x.score!=null&&x.priorScore!=null,
     up&&x.score!>60&&x.score!>x.priorScore!?1:down&&x.score!<40&&x.score!<x.priorScore!?-1:0,'Experimental 60 / 40 score and change'),
   row('L · Range return',pair,!dir&&a&&b&&a.close<=b.upper&&a.close>=b.lower&&Math.abs(b.close-mid)<Math.abs(a.close-mid)?
     Math.sign(mid-a.close):0,'Two inside closes approaching midpoint')
 ];
}

/** Report age permits inspection. A paper decision additionally needs the active book. */
export function linkedBookReady(cursor:{stamp:string;epoch?:string;uniqueReceipt?:boolean;book?:DepthBook},
 active:DepthBook & {received:string;tick:number;epoch:string}){
 if(!cursor.book||active.received!==cursor.stamp||cursor.epoch!==active.epoch||cursor.uniqueReceipt!==true)return false;
 for(const side of ['bids','asks'] as const){
   const native=cursor.book[side];
   if(!active[side].length||active[side].some(([p,q],i)=>!native[i]||!Number.isFinite(native[i][0])||
     Math.abs(native[i][0]-p)>active.tick*1e-6||native[i][1]!==q))throw Error('Synchronized levels disagree with chart');
 }
 return true;
}

import {classifiedTape,reconcileCharges,type SourceAudit} from '../../backend/gex-paper.ts';

// A file can support offline reconciliation. It cannot attest to its own origin or open live gates.
type McxProof={
 schema:string;inputHash:string;futureKey:string;expiry:string;asOf:string;
 tape?:{source:string;classification:string;tick:number;start:string;through:string;bookUnit:string;tradeUnit:string;
   books:(DepthBook&{time:number})[];trades:Parameters<typeof classifiedTape>[0]};
 cost?:{id:string;unitSource:string;unit:string;contractSize:number;quotationSize:number;
   lots:number;entry:number;exit:number;audit:SourceAudit};
};
export function mcxEvidence(value:unknown,context:{hash:string;key:string;expiry:string;at:number;ids:string[]}){
 const p=value as McxProof,at=String(BigInt(context.at)*1000000n);
 if(!p||p.schema!=='mcx-paper-v1'||!/^([a-f0-9]{64})$/.test(context.hash)||p.inputHash!==context.hash||
    p.futureKey!==context.key||p.expiry!==context.expiry||p.asOf!==at||(!p.tape&&!p.cost))throw Error('MCX evidence binding mismatch');
 const flow=(()=>{
   const t=p.tape;if(!t)return null;
   if(t.classification!=='venue-side'||!['contracts','units'].includes(t.bookUnit)||t.bookUnit!==t.tradeUnit||!t.source.trim()||t.through!==at||!/^\d{1,19}$/.test(t.start)||
     !Array.isArray(t.trades)||!t.trades.length||!Array.isArray(t.books)||t.books.length<3||
     BigInt(t.books[0].time)*1000000n!==BigInt(t.start)||t.books.at(-1)?.time!==context.at)throw Error('Incomplete classified window');
   let prev=t.books[0].time-1;
   for(const b of t.books){
     if(!Number.isSafeInteger(b.time)||b.time<=prev||b.time-prev>3000||!(b.bids[0][0]<b.asks[0][0]))throw Error('Book gap or crossing');
     for(const [price,q] of [b.bids[0],b.asks[0]])if(!Number.isFinite(price)||price<=0||Math.abs(price/t.tick-Math.round(price/t.tick))>1e-6||
       !Number.isSafeInteger(q)||q<1)throw Error('Invalid book touch');
     prev=b.time;
   }
   const tape=classifiedTape(t.trades,p.futureKey,BigInt(t.start),BigInt(at),t.tick);
   const seen=new Set<string>();
   let bookIndex=0;
   const prints=t.trades.flatMap(r=>{
     if(seen.has(r.id))return [];
     seen.add(r.id);
     const time=Number(BigInt(r.exchange)/1000000n);
     // A late print cannot confirm depletion at an earlier snapshot.
     while(bookIndex<t.books.length&&t.books[bookIndex].time<=time)bookIndex++;
     const next=t.books[bookIndex];
     if(!next||BigInt(r.received)>BigInt(next.time)*1000000n)return [];
     return [{time,price:r.price,qty:r.qty,side:r.side,estimated:false}];
   });
   return {source:t.source,delta:tape.delta,count:tape.count,refill:pairedRefill(t.books,prints)};
 })();
 const cost=(()=>{
   const c=p.cost;if(!c)return null;
   const multiplier=c.contractSize/c.quotationSize;
   if(!context.ids.includes(c.id)||!c.unitSource.trim()||!c.unit.trim()||c.lots!==1||c.audit.kind!=='contract-note'||
     ![c.contractSize,c.quotationSize,multiplier].every(v=>Number.isSafeInteger(v)&&v>0))throw Error('Unverified one-lot contract units');
   const charges=reconcileCharges(c.audit,c.entry,c.exit);
   return {id:c.id,source:c.unitSource,broker:c.audit.broker,multiplier,roundTrip:charges.total/100};
 })();
 return {flow,cost};
}
