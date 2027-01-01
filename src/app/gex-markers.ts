import {priceOption,black76} from '../../backend/gex.ts';

type Point={at:number;value:number;call?:number|null;put?:number|null};
type Inputs={price:number;rate:number;dividend:number;future:boolean;value:number;
 legs:{key:string;right:'CE'|'PE';iv:number;time:number;units:number}[]};

export function compareMarker(now:Point,old:Point){
 const dt=(now.at-old.at)/60000;
 if(!(dt>0)||!Number.isFinite(now.value-old.value))return null;
 // Display tolerance for the IV solver. Preserve raw exposure and genuine sign flips.
 const nearZero=(v:number)=>Math.abs(v)<1e-10?0:v;
 const a=nearZero(now.value),b=nearZero(old.value);
 const tolerance=1e-10*Math.max(1,Math.abs(a),Math.abs(b));
 const clean=(v:number)=>Math.abs(v)<=tolerance?0:v;
 const delta=clean(a-b);
 return {delta,pct:b===0?null:100*delta/Math.abs(b),
   magnitude:clean(Math.abs(a)-Math.abs(b)),reversal:a*b<0,velocity:delta/dt};
}

// Sequential repricing, matching the session engine's order. Signed units include the view convention.
export function explainChange(strike:number,old:Inputs,now:Inputs){
 if(old.future!==now.future||old.rate!==now.rate||old.dividend!==now.dividend||
    !old.legs.length||old.legs.length!==now.legs.length)return null;
 const legs=new Map(now.legs.map(o=>[o.key,o]));
 let spot=0,time=0,iv=0,oi=0;
 for(const a of old.legs){
   const b=legs.get(a.key);
   if(!b||a.right!==b.right||!(a.time>0&&b.time>0&&a.iv>0&&b.iv>0))return null;
   legs.delete(a.key);
   const unit=(s:number,t:number,v:number)=>(now.future?black76(s,strike,v,t,a.right,now.rate):
     priceOption(s,strike,v,t,a.right,now.rate,now.dividend)).gamma*s*s*.01;
   const start=unit(old.price,a.time,a.iv),move=unit(now.price,a.time,a.iv),
     decay=unit(now.price,b.time,a.iv),vol=unit(now.price,b.time,b.iv);
   spot+=(move-start)*a.units;time+=(decay-move)*a.units;iv+=(vol-decay)*a.units;oi+=vol*(b.units-a.units);
 }
 const error=Math.abs(spot+time+iv+oi-(now.value-old.value));
 return error<=1e-7*Math.max(1,Math.abs(now.value),Math.abs(old.value))?{spot,time,iv,oi}:null;
}
const ist=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const num=(x:number)=>x!==0&&Math.abs(x)<.005?x.toExponential(2):x.toLocaleString('en-IN',{maximumFractionDigits:2});
export function markerReadout(k:number,title:string,unit:string,now:Point,prior:(Point|undefined)[],
 parts?:ReturnType<typeof explainChange>){
 const scale=unit.startsWith('₹')&&Math.max(Math.abs(now.value),...prior.map(p=>Math.abs(p?.value??0)))>=1e7?1e7:1;
 const fmt=(x:number)=>num(x/scale);
 const lines=[title+' · K '+num(k)+' · '+(scale===1?unit:unit.replace('₹','₹ Cr')),
   'Now  '+ist.format(now.at)+' IST   '+fmt(now.value)];
 for(const [i,label] of ['● 15m','■ 30m','▲ 60m'].entries()){
   const x=prior[i],m=x&&compareMarker(now,x);
   if(!x||!m){lines.push(label+'  unavailable');continue;}
   lines.push(label+'  '+ist.format(x.at)+'   '+fmt(x.value)+'   Δ '+fmt(m.delta)+' ('+(m.pct===null?'—':num(m.pct)+'%')+')',
     '       Magnitude Δ '+fmt(m.magnitude)+(m.magnitude>0?' ↑':m.magnitude<0?' ↓':' unchanged')+(m.reversal?' · sign reversal':''));
 }
 const [a,b]=prior,v=a&&compareMarker(now,a),u=a&&b&&compareMarker(a,b);
 if(v&&a){
   lines.push('Velocity '+fmt(v.velocity)+' /min'+(u&&b?' · Acceleration '+fmt(120000*(v.velocity-u.velocity)/(now.at-b.at))+' /min²':''));
   const move=(x?:number|null,y?:number|null)=>x==null||y==null?'—':num(x-y);
   if(now.call!=null||now.put!=null)lines.push('15m wall Δ in points · CE '+move(now.call,a.call)+' · PE '+move(now.put,a.put));
   if(parts)lines.push('15m repricing in order · model estimates','Price '+fmt(parts.spot)+' → Time '+fmt(parts.time)+' → IV '+fmt(parts.iv)+' → OI '+fmt(parts.oi));
 }
 lines.push('Δ% uses |prior| · times IST');
 return lines.join('\n');
}

// One floating readout per chart. Use viewport coordinates even inside scrolling panes.
export function markerTip(){
 const tip=document.createElement('div');
 tip.role='tooltip';tip.dataset.gexMarker='';
 tip.style.cssText='position:fixed;pointer-events:none;z-index:2147483646;background:#08131af7;color:#e3f4ff;border:1px solid #4983a1;border-radius:6px;padding:9px 12px;font:12px/1.45 Consolas,monospace;white-space:pre-wrap;max-width:calc(100vw - 16px);width:max-content;box-sizing:border-box;box-shadow:0 3px 18px #0005';
 return {hide:()=>tip.remove(),show:(x:number,y:number,content:string)=>{
   if(!tip.isConnected)document.body.append(tip);
   if(tip.textContent!==content)tip.textContent=content;
   const w=tip.offsetWidth;
   tip.style.left=Math.max(5,x>w+18?x-w-14:Math.min(innerWidth-w-5,x+14))+'px';
   tip.style.top=Math.max(5,Math.min(y-55,innerHeight-tip.offsetHeight-6))+'px';
 }};
}

// Cache display history only. A fresh, matched chain is required before reading it.
// The timestamp index bounds disk use across instrument switches and browser sessions.
const databases=new Map<string,Promise<IDBDatabase>>();
function markerDatabase(session=false){
 const name=session?'lmf-gex-session-v1':'lmf-gex-observations-v1';
 const prior=databases.get(name);
 if(prior)return prior;
 const opening=new Promise<IDBDatabase>((resolve,reject)=>{
   const open=indexedDB.open(name,1);
   open.onupgradeneeded=()=>{
     const store=open.result.createObjectStore('samples',{keyPath:['scope','at']});
     store.createIndex('time','at');
   };
   open.onsuccess=()=>{
     open.result.onversionchange=()=>{open.result.close();databases.delete(name);};
     resolve(open.result);
   };
   open.onerror=open.onblocked=()=>reject(Error('History storage unavailable'));
 });
 databases.set(name,opening);
 void opening.catch(()=>databases.delete(name));
 return opening;
}
const horizon=61*60000;
const day=86400000;
export async function sessionKey(scope:string,contracts:readonly {key:string;strike:number;right:string;lot:number;tick:number}[]){
 const keys=contracts.map(c=>JSON.stringify([c.key,c.strike,c.right,c.lot,c.tick])).sort();
 return checksum(JSON.stringify([scope,keys]));
}
async function checksum(value:string){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return Array.from(new Uint8Array(digest)).join('.');
}
export async function saveMarker(scope:string,at:number,body:string|null,session=false){
 const db=await markerDatabase(session);
 const hash=await checksum(JSON.stringify([scope,at,body]));
 await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction('samples','readwrite'),store=tx.objectStore('samples');
   tx.oncomplete=()=>resolve();
   tx.onabort=()=>reject(tx.error);
   // A missing observation ends the preceding sample without erasing valid history.
   store.put({scope,at,body,hash});
   const prune=store.index('time').openKeyCursor(IDBKeyRange.upperBound(at-(session?day:horizon)));
   prune.onsuccess=()=>{const cursor=prune.result;if(cursor){store.delete(cursor.primaryKey);cursor.continue();}};
 });
}
export async function loadMarkers(scope:string,at:number){
 const db=await markerDatabase();
 const rows=await new Promise<{at:number;body:string|null;hash:string}[]>((resolve,reject)=>{
   const q=db.transaction('samples').objectStore('samples')
     .getAll(IDBKeyRange.bound([scope,at-horizon],[scope,at],true,true),740);
   q.onsuccess=()=>resolve(q.result);
   q.onerror=()=>reject(q.error);
 });
 const valid=await Promise.all(rows.map(async r=>Number.isSafeInteger(r.at)&&(r.body===null||typeof r.body==='string')&&
   r.hash===await checksum(JSON.stringify([scope,r.at,r.body]))));
 return rows.map((r,i)=>valid[i]?r:{at:r.at,body:null});
}

/** Newest first, limited pages. Keep reading older pages only while the display archive fits. */
export async function* sessionPages(key:string,at:number){
 const db=await markerDatabase(true);
 const since=at-day;
 let before=at-horizon+1;
 for(;;){
   const rows=await new Promise<{at:number;body:string|null;hash:string}[]>((resolve,reject)=>{
     const batch:{at:number;body:string|null;hash:string}[]=[];
     const q=db.transaction('samples').objectStore('samples').openCursor(
       IDBKeyRange.bound([key,since],[key,before],true,true),'prev');
     q.onsuccess=()=>{
       const cursor=q.result;
       if(!cursor){resolve(batch);return;}
       batch.push(cursor.value);
       if(batch.length===48)resolve(batch);else cursor.continue();
     };
     q.onerror=()=>reject(q.error);
   });
   if(!rows.length)return;
   yield await Promise.all(rows.map(async r=>{
     const ok=Number.isSafeInteger(r.at)&&(r.body===null||typeof r.body==='string')&&
       r.hash===await checksum(JSON.stringify([key,r.at,r.body]));
     return {at:r.at,body:ok?r.body:null,ok};
   }));
   before=rows[rows.length-1].at;
   if(rows.length<48)return;
 }
}
