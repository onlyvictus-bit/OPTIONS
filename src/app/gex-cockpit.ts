import {verifiedCopy,mcxBoard} from '../../backend/gex-dhan.ts';
import {black76,readChain} from '../../backend/gex.ts';
import {decisionEvidence,type DecisionEvidence} from '../../backend/gex-paper.ts';
import {synchronizedDepth} from '../../backend/gex-session.ts';
import {extremes} from './gex-one.ts';
import {contractDirectory,mcxTopOfBook,mcxArchive,orbCommodity} from '../../backend/gex-mcx.ts';
import './gex-edge.css';
import {openMenu,type MenuItem} from './menu.ts';
import {setTip} from './tip.ts';
import {verifyExposure,atCursor,readReports,type GexCursor,type Report} from './gex-panel.ts';
import {liveViews,premiumLadder,depthReading,expiryScores,mcxEvidence,linkedBookReady,completedATR,setupChecks,flowWindow,rangeSequence,paperGates,orbWindow,orbOutcomes,pairedRefill,touchFlow,depthStats,observations,asOfIndex} from './gex-cockpit-model.ts';
import {mountPaperDesk,type PaperDesk} from './gex-paper-desk.ts';
import {edgeModel,mountEdge,type EdgeMount,type Snapshot,type View,type Mode} from './gex-edge.ts';
import {gammaGexScore,study,participation} from '../../backend/gex-study.ts';
import {historyMarkers,repriceSelection,priceOption} from '../../backend/gex.ts';
import {LT_HALF_LIVES} from '../shared/lt-sample.ts';

function el<K extends keyof HTMLElementTagNameMap>(k:K,t='',cls=''){
 const e=document.createElement(k);e.textContent=t;e.className=cls;return e;
}
function btn(t:string,fn:()=>void,on?:boolean){
 const b=el('button',t);b.onclick=fn;if(on!==undefined)b.ariaPressed=String(on);return b;
}
function select(title:string,items:string[],value:string,fn:(v:string)=>void){
 const s=el('select');s.ariaLabel=title;for(const i of items)s.add(new Option(i,i));s.value=value;s.onchange=()=>fn(s.value);return s;
}
const fmt=(n:number|null|undefined)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('en-IN',{maximumFractionDigits:2});
const cr=(n:number|null)=>n==null?'—':'₹'+fmt(n/1e7)+' cr';
const clock=(ns:string)=>new Date(Number(BigInt(ns)/1000000n)).toLocaleString('en-GB',{timeZone:'Asia/Kolkata',hour12:false});
function pair(t:string,v:string){const row=el('div',t,'pair');row.append(el('b',v));return row;}
function card(t:string,v:string,sub:string,color=''){
 const a=el('article'),h=el('h3',v);h.style.color=color;a.append(el('small',t.toUpperCase()),h,el('small',sub));return a;
}
function spark(series:(number|null)[],name:string){
 const plot=el('canvas','','plot');plot.width=1200;plot.height=150;plot.ariaLabel=name;
 const ctx=plot.getContext('2d')!,values=series.filter((n):n is number=>n!==null);
 if(!values.length)return el('small','Unavailable · '+name);
 const lo=Math.min(...values,0),hi=Math.max(...values,0),scale=136/(hi-lo||1),w=1200/series.length;
 series.forEach((n,i)=>{if(n===null)return;ctx.fillStyle=n>0?'#10b981':'#ef5350';ctx.fillRect(i*w,7+hi*scale,Math.max(1,w-2),-n*scale);});
 return plot;
}
type Good=Report&Snapshot;
const reading=(r:Report)=>r.levels?{...r.levels,high:r.metrics.orbHigh,low:r.metrics.orbLow}:null;
const views=[['combined','One chart'],['map','Map'],['profiles','Profiles'],['session','Session heat'],['pane','Price pane'],['board','Expiry board'],['paper','Paper plan'],['audit','Audit'],['strikes','Strikes'],['momentum','Momentum'],['sync','Depth sync'],['study','ORB study'],['journal','Journal']] as const;
type Page=typeof views[number][0];
// One Chart already offers these studies in Layers → Chart views. Replay needs its own tabs.
const chartMenuOnly=new Set(['Map','Profiles','Session heat','Price pane']);
const chartTab=(study:string)=>!study||chartMenuOnly.has(study)?'One chart':study;
export function openCockpit(nav:HTMLElement,cursor:()=>GexCursor|null,startLive=false){
 const existing=document.getElementById('gex-dock');if(existing){existing.scrollTop=0;if(startLive)existing.querySelector<HTMLButtonElement>('[data-orb-live]')?.click();return;}
 const app=document.getElementById('app')!,saved=app.style.height,root=el('section');
 root.id='gex-dock';root.ariaLabel='Offline underlying research';nav.after(root);
 let expanded=localStorage.getItem('gex-size')!=='split',linked=true,playing=false,rows:Report[]=[],index=0,stamp='',epoch=0,
   page:Page='combined',mode:Mode='Net',plus=false,expiry='All expiries',tf=5,fit=true,half=25,focus:number|null=null,
   flow='Net GEX',range='Session',mount:EdgeMount|undefined,paper:PaperDesk|undefined,serial=0,custom:string[]=[],size=50;
 const layers=new Set(['Walls','ORB','Zero γ']),file=el('input'),header=el('header'),content=el('div'),tools=el('nav'),status=el('div'),paperHost=el('div');
 let retainedChart:HTMLElement|undefined,retainedView:Page|undefined;
 const collapsed={left:localStorage.getItem('gex-hide-left')==='1',right:localStorage.getItem('gex-hide-right')==='1'};
 function sidebar(desk:HTMLElement,panel:HTMLElement,side:'left'|'right',label:string){
   const bar=el('div','','side-heading'),heading=panel.querySelector('h3')!;
   const toggle=btn('',()=>{
     collapsed[side]=!collapsed[side];
     update();
     try{localStorage.setItem('gex-hide-'+side,collapsed[side]?'1':'0');}catch{/* Session state still works. */}
   });
   function update(){
     const hidden=collapsed[side];
     desk.classList.toggle('hide-'+side,hidden);
     panel.classList.toggle('minimized',hidden);
     toggle.ariaExpanded=String(!hidden);
     toggle.title=toggle.ariaLabel=(hidden?'Restore ':'Minimize ')+label;
     toggle.replaceChildren(el('span',hidden?(side==='left'?'›':'‹'):'−'));
     if(hidden)toggle.append(el('span',side==='left'?'Premium':'Guide','side-label'));
   }
   panel.ariaLabel=label;
   bar.append(heading,toggle);panel.prepend(bar);update();
 }

 let times:string[]=[];
 let job:Worker|undefined;let zoom=100;
 const cache=new Map<string,Snapshot['levels']>(),bookmarks=new Set<number>();
 // The replay and the independent ORB chart must never share market state.
 const orbDesk=location.origin==='http://127.0.0.1:63863'&&new URLSearchParams(location.search).get('feed')==='raw';
 const orbUrl='http://127.0.0.1:18108/?feed=orb';
 let orbFrame:HTMLIFrameElement|undefined,slot:HTMLElement|undefined,focusOrb=false,showOrb=orbDesk;
 let requestedStudy='';
 const fullChart=btn('',()=>setFocus(!focusOrb));
 fullChart.className='orb-expand';fullChart.hidden=true;
 const glyph=document.createElementNS('http://www.w3.org/2000/svg','svg');
 glyph.setAttribute('viewBox','0 0 20 20');glyph.setAttribute('aria-hidden','true');
 const corners=document.createElementNS(glyph.namespaceURI,'path');
 glyph.append(corners);fullChart.append(glyph);
 function chartHint(){
   const source='Source 18108'+(requestedStudy?' · '+requestedStudy:'');
   setTip(fullChart,focusOrb?'Restore workspace':'Full chart · '+source);
 }
 function setFocus(next:boolean){
   if(!slot?.parentElement)return;
   focusOrb=next;slot.parentElement.classList.toggle('orb-focus',next);
   fullChart.ariaLabel=next?'Restore workspace':'Full chart';
   fullChart.ariaPressed=String(next);
   corners.setAttribute('d',next?'M2 7h5V2m6 0v5h5M2 13h5v5m6 0v-5h5':'M3 8V3h5m4 0h5v5M3 12v5h5m4 0h5v-5');
   chartHint();positionOrb();
 }
 const orbOrigin=new URL(orbUrl).origin;
 function sendStudy(){
   if(showOrb&&page==='combined'&&orbFrame?.contentWindow)
     orbFrame.contentWindow.postMessage({type:'lmf-study',name:requestedStudy},orbOrigin);
 }
 let freshUntil=0,historyShown=false;
 const connection=btn('DISCONNECTED',()=>{
   if(orbFrame){freshUntil=0;historyShown=false;orbFrame.src=orbUrl;showMode();}
 });
 connection.title='Retry the chart connection. The data provider is unchanged.';
 const liveMode=btn('LIVE',()=>navigate('combined',true));
 liveMode.dataset.orbLive='';liveMode.title='Request the ORB chart. Check the adjacent feed status.';
 const replayMode=btn('REPLAY',()=>{
   if(!rows.length){close();return;}
   navigate('combined');
 });
 replayMode.title='View the independent synthetic replay';
 function showMode(){
   if(!orbDesk)return;
   const active=showOrb&&page==='combined',fresh=Date.now()<freshUntil;
   liveMode.ariaPressed=String(active);
   replayMode.ariaPressed=String(!active);
   connection.hidden=!active;
   connection.disabled=fresh;
   const msg=fresh?'LIVE BOOK':historyShown?'DISCONNECTED · HISTORY':'DISCONNECTED';
   if(connection.textContent!==msg)connection.textContent=msg;
   connection.style.color=fresh?'#67f2c0':'#ffc16b';
 }
 function onStudy(event:MessageEvent){
   if(orbFrame&&event.origin===orbOrigin&&event.source===orbFrame.contentWindow&&event.data?.type==='lmf-book-status'){
     const at=event.data.at,now=Date.now();
     freshUntil=Number.isSafeInteger(at)&&at>0&&at<=now+2000?Math.min(now,at)+15000:0;
     historyShown=!freshUntil&&event.data.historical===true;
     showMode();return;
   }
   if(!orbFrame||event.origin!==orbOrigin||event.source!==orbFrame.contentWindow||!showOrb||page!=='combined')return;
   if(event.data?.type==='lmf-study-ready'){sendStudy();return;}
   if(event.data?.type!=='lmf-study-active')return;
   const name=event.data.name;
   if(name!==''&&!liveViews.includes(name))return;
   requestedStudy=name;
   chartHint();
   const buttons=content.querySelectorAll<HTMLButtonElement>('nav[aria-label="Chart and replay views"] button');
   buttons.forEach(button=>{
     if(button.textContent==='One chart'||liveViews.some(x=>x===button.textContent)){
       const active=button.textContent===chartTab(name);
       button.ariaPressed=String(active);
     }
   });
 }
 if(orbDesk)window.addEventListener('message',onStudy);
 function navigate(next:Page,orb=false,study=''){
   requestedStudy=study;
   showOrb=orb;page=next;focusOrb=false;playing=false;root.scrollTop=0;render();
 }
 function tabs(oneChart=false){
   const bar=el('nav');bar.ariaLabel='Chart and replay views';
   for(const [id,title] of views){
     if(oneChart&&chartMenuOnly.has(title))continue;
     const inChart=orbDesk&&showOrb&&liveViews.some(name=>name===title);
     bar.append(btn(title,()=>inChart?navigate('combined',true,title):navigate(id,orbDesk&&id==='combined'),
       oneChart?chartTab(requestedStudy)===title:page===id&&(id!=='combined'||!orbDesk||showOrb&&!requestedStudy)));
     if(orbDesk&&!oneChart&&id==='combined')bar.append(btn('Replay chart',()=>navigate('combined'),!showOrb&&page==='combined'));
   }
   return bar;
 }
 function showStrike(strike:number,date:string){
   focus=strike;expiry=date;fit=false;
   navigate('combined');
 }
 function positionOrb(){
   if(!orbFrame||!slot?.isConnected)return;
   const a=slot.getBoundingClientRect(),b=root.getBoundingClientRect();
   // Keep the desktop toolbar at split widths. Focus mode uses the whole viewport.
   const scale=Math.min(1,a.width/1190);
   if(scale<=0||a.height<=0)return;
   Object.assign(orbFrame.style,{position:focusOrb?'fixed':'absolute',
     top:(focusOrb?a.top:a.top-b.top+root.scrollTop)+'px',left:(focusOrb?a.left:a.left-b.left+root.scrollLeft)+'px',
     width:a.width/scale+'px',height:a.height/scale+'px',transform:'scale('+scale+')'});
   orbFrame.hidden=false;
 }
 const observeSlot=new ResizeObserver(positionOrb);
 function displayOrb(main:HTMLElement){
   main.classList.add('orb-centre');
   fullChart.hidden=false;
   slot=el('div','','orb-slot');main.append(slot);
   // The replay refreshes its cards on every seek. Keep the actual chart outside
   // those replaceChildren calls so tool settings, drawings and the socket survive.
   if(!orbFrame){
     orbFrame=el('iframe');orbFrame.className='orb-workspace';orbFrame.title='LiquidityMapperFast · ORB 18108';
     orbFrame.allowFullscreen=true;orbFrame.addEventListener('load',sendStudy);orbFrame.src=orbUrl;root.append(orbFrame);
   }
   setFocus(focusOrb);
   observeSlot.observe(slot);sendStudy();
 }
 root.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&focusOrb&&!event.defaultPrevented)setFocus(false);
 });
 const expand=btn('',()=>{expanded=!expanded;localStorage.setItem('gex-size',expanded?'full':'split');layout();render();});
 const resize=el('input');resize.type='range';resize.min='28';resize.max='70';resize.value=String(size);resize.ariaLabel='Underlying pane height';
 resize.oninput=()=>{size=Number(resize.value);layout();};
 function layout(){
   if(orbDesk){
     app.classList.add('orb-replay-hidden');
     expand.hidden=resize.hidden=true;
     root.style.height='calc(100dvh - '+nav.offsetHeight+'px)';
     window.dispatchEvent(new Event('resize'));return;
   }
   const h=expanded?'calc(100dvh - '+nav.offsetHeight+'px)':size+'dvh';
   root.style.height=h;app.style.height=expanded?'0px':'calc(100dvh - '+nav.offsetHeight+'px - '+h+')';
   expand.textContent=expanded?'Split · premium':'Expand';resize.hidden=expanded;window.dispatchEvent(new Event('resize'));
 }
 const sizing=new ResizeObserver(()=>{
   if(page==='combined'&&rows.length&&!archive&&!job&&root.isConnected)render();
 });
 sizing.observe(root);
 let menu:ReturnType<typeof openMenu>|undefined;
 function close(){menu?.close();window.removeEventListener('message',onStudy);observeSlot.disconnect();nav.classList.remove('orb-source-hidden');if(orbDesk)app.classList.remove('orb-replay-hidden');sizing.disconnect();epoch++;serial++;job?.terminate();clearInterval(timer);mount?.destroy();paper?.destroy();root.remove();app.style.height=saved;window.dispatchEvent(new Event('resize'));}
 const link=btn('Follow chart',()=>{linked=!linked;playing=false;stamp='';showOrb=false;render();});
 let windowStudy:ReturnType<typeof orbWindow>|undefined;
 let directory:Awaited<ReturnType<typeof contractDirectory>>|undefined,contractExpiry='';
 let topBook:Awaited<ReturnType<typeof mcxTopOfBook>>|undefined,filterL1="Two-sided";
 let archive:ReturnType<typeof mcxArchive>|undefined,month=0,board=false;
 file.type='file';file.accept='.ndjson,.jsonl,.json';file.ariaLabel='Load GEX chain';
 header.append(el('strong','OPTIONS  /  LMF     ·     OFFLINE'));
 const controls=orbDesk?el('span'):header;
 if(orbDesk){controls.hidden=true;header.append(liveMode,replayMode,connection,controls);showMode();}
 controls.append(file,link,resize,expand,btn('Close',close));
 root.append(header,tools,status,content);layout();
 function clear(keep=false){
   serial++;job?.terminate();job=undefined;
   if(!keep){mount?.destroy();mount=undefined;retainedChart=undefined;retainedView=undefined;}
   fullChart.hidden=true;
   if(orbFrame){observeSlot.disconnect();slot=undefined;orbFrame.hidden=true;if(page!=='combined'||!showOrb)focusOrb=false;}
   content.replaceChildren();status.replaceChildren();
 }
 function block(reason:string){
   clear();nav.classList.remove('orb-source-hidden');root.classList.remove('orb-only');
   delete root.dataset.time;header.querySelector('strong')!.textContent='OPTIONS / LMF · OFFLINE';playing=false;root.dataset.state='blocked';status.append(el('div','BLOCKED · '+reason,'warn'));
   if(orbDesk&&rows.length)status.append(btn('Return to ORB',()=>navigate('combined',true)));
 }
 const evidenceFile=el('input');evidenceFile.type='file';evidenceFile.accept='.json';
 evidenceFile.ariaLabel='Local paper evidence';
 let evidence:DecisionEvidence|undefined,evidenceError='',loadId=0;
 evidenceFile.onchange=async()=>{
   const id=++loadId,selected=evidenceFile.files?.[0];
   pinned=false;evidence=undefined;evidenceError='';render();
   if(!selected)return;
   try{
     if(selected.size>8*1024*1024)throw Error('Paper evidence exceeds 8 MiB');
     const raw=await selected.text();if(id!==loadId)return;
     const data=JSON.parse(raw);
     if(!data?.inputHash||!data?.capture||!data?.asOf)throw Error('Missing report binding');
     evidence=data;
   }catch(err){if(id!==loadId)return;evidenceError=String(err);}
   render();
 };
 let relayMCX=false,pinned=false;
 const pin=/^#gex-copy=([a-f0-9]{64})$/.exec(location.hash)?.[1];
 const reload=pin&&location.hostname==='127.0.0.1'&&location.protocol==='http:'?()=>void load(undefined,pin):undefined;
 // The existing replay launcher clicks this exact label once its feed is ready.
 if(reload)controls.insertBefore(btn('Relay copy',reload),link);
 if(orbDesk){
   const dismiss=()=>menu?.close();
   const more=btn('\u22ee More',()=>{
     if(menu){dismiss();return;}
     const items:MenuItem[]=[{id:'import',label:'Import historical GEX',tip:'Open a saved GEX report or option chain.'}];
     if(reload)items.push({id:'reload',label:'Reload research data',tip:'Reload the saved research copy from this chart server.'});
     if(!link.hidden)items.push({id:'link',label:link.textContent!,tip:linked?
       'Explore past reports without following replay depth.':'Match research time to the replay chart again.'});
     items.push({id:'open',label:'Open 18108',tip:'Open the original chart in a new tab.'});
     items.push({id:'close',label:'Close dashboard',action:true,tip:'Return to the underlying replay workspace.'});
     menu=openMenu(more,items,'',{onPreview:()=>{},onSelect(id){
       if(id==='import')file.click();
       if(id==='reload')reload?.();
       if(id==='link')link.click();
       if(id==='open')window.open(orbUrl,'_blank','noopener,noreferrer');
       if(id==='close')close();
     }},'right',{title:'Chart tools',keepPanel:true,onClose(){
       window.removeEventListener('blur',dismiss);menu=undefined;more.ariaExpanded='false';
     }});
     more.ariaExpanded='true';
     window.addEventListener('blur',dismiss);
   });
   more.ariaLabel='More';more.ariaExpanded='false';more.setAttribute('aria-haspopup','listbox');
   setTip(more,'Import data, review history or close the dashboard.');
   header.append(fullChart,more);
 }
 file.onchange=()=>{const selected=file.files?.[0];file.value='';if(selected)void load(selected);};
 let orbChain:ReturnType<typeof orbCommodity>|undefined;
 let chainText='',chainHash='',chainPull=false;
 let chargeProof:ReturnType<typeof mcxEvidence>|undefined;
 const proofFile=el('input');proofFile.type='file';proofFile.accept='.json';proofFile.ariaLabel='MCX supporting records';
 function clearProof(){chargeProof=undefined;proofFile.value='';evidenceError='';loadId++;}
 proofFile.onchange=async()=>{
   const snap=orbChain?.series[month],id=++loadId,f=proofFile.files?.[0];
   chargeProof=undefined;evidenceError='';render();
   if(!f||!snap)return;
   try{
     if(f.size>8*1024*1024)throw Error('Evidence file too large');
     const input=JSON.parse(await f.text());if(id!==loadId)return;
     chargeProof=mcxEvidence(input,{hash:chainHash,key:'MCX_COMM:'+JSON.parse(chainText).id,expiry:snap.expiry,at:snap.at,ids:snap.audit.map(x=>x.key)});
   }catch{if(id!==loadId)return;evidenceError='Invalid records or snapshot mismatch';}
   render();
 };
 if(location.hostname==='127.0.0.1'&&new URLSearchParams(location.search).get('feed')==='orb')
   header.insertBefore(btn('Read MCX chain',()=>void load(undefined,undefined,true)),link);
 async function load(f?:File,copyPin?:string,pull=false){
   orbChain=undefined;chainText='';chainHash='';chainPull=false;clearProof();
   relayMCX=false;pinned=false;
   loadId++;evidence=undefined;evidenceError='';evidenceFile.value='';
   const id=++epoch;header.querySelector('strong')!.textContent='OPTIONS / LMF · OFFLINE';delete root.dataset.time;windowStudy=undefined;directory=undefined;topBook=undefined;archive=undefined;link.hidden=false;rows=[];playing=false;bookmarks.clear();cache.clear();paper?.destroy();paper=undefined;
   plus=false;mode='Net';focus=null;expiry='All expiries';custom=[];page='combined';showOrb=orbDesk;stamp='';tools.replaceChildren();clear();
   try{
     if(pull){
       status.textContent='Reading matched MCX expiries · paper blocked';
       const response=await fetch('/orb-mcx',{method:'POST',headers:{'x-mapper':'mcx-read'},credentials:'omit',redirect:'error',mode:'same-origin',cache:'no-store',signal:AbortSignal.timeout(90000)});
       if(!response.ok)throw Error('MCX read unavailable · verify active future, session and bridge ('+response.status+')');
       f=new File([await response.text()],'mcx.json');
       if(id!==epoch)return;
     }
     if(copyPin){
       linked=true;
       const response=await fetch('/api/v3/gex/publication',{mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
       const size=Number(response.headers.get('content-length'));
       if(!response.ok||!Number.isSafeInteger(size)||size<1||size>128*1024*1024||response.headers.has('content-encoding'))throw Error('Invalid publication transport');
       const payload=await verifiedCopy(await response.text(),copyPin);
       if(id!==epoch)return;
       if(payload.schema!=='gex-publication-v1'||typeof payload.report!=='string')throw Error('Unknown relay publication');
       if(payload.evidence){
         if(JSON.stringify(payload.evidence).length>8*1024*1024)throw Error('Oversized evidence');
         evidence=payload.evidence as DecisionEvidence;
       }
       pinned=true;
       f=new File([payload.report],payload.kind==='mcx'?'relay.json':'relay.ndjson');
     }
     if(!f||f.size>128*1024*1024)throw Error('Select a local report up to 128 MiB');
     const text=await f.text();if(id!==epoch)return;
     if(f.name.toLowerCase().endsWith('.json')){
       const schema=JSON.parse(text)?.schema;
       if(schema==='orb-mcx-v1'){
         const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
         if(id!==epoch)return;
         if(pull&&(!Number.isSafeInteger(JSON.parse(text).at)||Math.abs(Date.now()-JSON.parse(text).at)>15000))throw Error('Stale MCX response');
         orbChain=orbCommodity(text,'paired');chainText=text;chainPull=pull;
         chainHash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
         archive=orbChain;linked=false;link.hidden=true;month=0;board=false;render();return;
       }
       if(schema==='mcx-relay-v1'){
         const {data}=JSON.parse(text);
         for(const item of data){
           item.u.contracts=readChain(JSON.stringify(item.u)).contracts;
           item.at=BigInt(item.at);
         }
         archive=mcxBoard(data);relayMCX=true;
         linked=false;link.hidden=true;month=0;board=false;render();return;
       }
       if(schema==='orb-window-v1'){
         windowStudy=orbWindow(text);linked=false;link.hidden=true;render();return;
       }
       if(schema==='dhan-contracts-v1'){
         const parsed=await contractDirectory(text);
         if(id!==epoch)return;
         directory=parsed;contractExpiry=parsed.months[0];linked=false;link.hidden=true;render();return;
       }
       if(schema==='mcx-chain-l1-v1'){
         const parsed=await mcxTopOfBook(text);
         if(id!==epoch)return;
         topBook=parsed;filterL1='Two-sided';linked=false;link.hidden=true;render();return;
       }
       archive=mcxArchive(text);linked=false;link.hidden=true;month=0;board=false;render();return;
     }
     rows=readReports(text);times=rows.map(a=>a.asOf);index=rows.length-1;render();
   }catch(e){if(id===epoch)block(String(e));}
 };
 function seek(i:number){
   if(!rows[i])return;
   if(linked){
     const c=cursor();if(!c?.seek||!c.first||BigInt(rows[i].asOf)<BigInt(c.first)){block('Outside retained premium history. Choose independent research to inspect this time.');return;}
     c.seek(rows[i].asOf);
   }else index=i;
   render();
 }
 function commodity(a:ReturnType<typeof mcxArchive>){
   const r=a.series[month],l=r.levels,snap=orbChain?.series[month],at=snap?.at??a.at;
   root.dataset.state=l?'research':'blocked';
   header.querySelector('strong')!.textContent='MCX / '+a.symbol+(snap?(chainPull?' · ORB SNAPSHOT':' · FILE REPLAY'):relayMCX?' · RELAY COPY':' · HISTORICAL FUTURES OPTIONS');
   tools.append(el('b',clock(String(BigInt(at)*1000000n))+' IST'),select('MCX option expiry',a.series.map(v=>v.expiry),r.expiry,v=>{clearProof();month=a.series.findIndex(x=>x.expiry===v);render();}),
     btn('Exposure map',()=>{board=false;render();},!board),btn('Expiry board',()=>{board=true;render();},board));
   if(snap)tools.append(select('MCX valuation',['Paired quotes','Reported IV'],snap.paired?'Paired quotes':'Reported IV',v=>{
     try{archive=orbChain=orbCommodity(chainText,v==='Paired quotes'?'paired':'reported');render();}
     catch{block('MCX valuation failed');}
   }),btn('Save snapshot',()=>{
     const a=el('a');a.href=URL.createObjectURL(new Blob([chainText],{type:'application/json'}));
     a.download='mcx-'+chainHash.slice(0,12)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
   }));
   status.append(el('div',snap?'BLOCKED · Independent receipt '+clock(String(BigInt(snap.received)*1000000n))+' IST · Leg/OI times, fills, tape and costs unverified. No entry or exit. Black-76 · rate 0 · '+r.clock+' IST close proxy · CE+ PE− assumed.':relayMCX?'Black-76 · quoted IV · OI contracts · CE+ PE− assumed · rate '+fmt(a.rate*100)+'% · '+r.clock+' IST · independent futures scale · no guidance':'Independent snapshot · Last trades ≤ '+a.age+'s · OI in contracts assumed · CE+ PE− assumed · Black-76 · rate '+fmt(a.rate*100)+'% · expiry '+r.clock+' IST assumed · No depth or guidance','warn'));
   const cards=el('div','','cards');
   cards.append(card((snap?.paired?'Implied F · ':'Underlying future · ')+r.future,Number.isFinite(r.price)?'₹'+fmt(r.price):'—',snap?'Chain header '+fmt(snap.header):a.unit+' · ×'+a.factor+' per contract'),
     card('OI coverage',r.oi?fmt(r.coverage*100)+'%':'—',fmt(r.used)+' / '+fmt(r.oi)+' reported'),
     card('Net GEX',l?(snap?fmt(l.net):cr(l.net)):'Withheld',snap?'Γ × OI × F² × 1% · unscaled':'INR per 1% futures move'),
     card('CE / PE walls',l?fmt(l.callWall)+' / '+fmt(l.putWall):'—','Priced subset only'),
     card('Nearest zero γ',l?fmt(l.nearestZeroGamma):'—',l?l.flips.length+(l.flips.length===1?' crossing':' crossings')+' within ±10%':'Insufficient data'));
   content.append(cards);
   if(snap){
     const skew=l?.expiries[0].skew25d;
     const parity=snap.parity;
     const mismatch=parity&&(snap.header<parity.low||snap.header>parity.high);
     content.append(el('div',(parity?'Parity range '+fmt(parity.low)+'–'+fmt(parity.high)+(mismatch?' · Header outside range':''):'No three-strike parity consensus')+
       (snap.paired?' · '+snap.fitPairs+' CE/PE pairs fitted · Model reference only':' · Reported IV audit only'),'warn'));
     const guide=el('details');guide.style.overflowWrap='anywhere';guide.open=!!chargeProof||!!evidenceError;
     guide.append(el('summary','Paper checks · BLOCKED · Why and what changes this'),
       el('p','Wait for synchronized leg and OI times, classified futures trades, executable size, verified fees and risk. A stale or changed contract invalidates the comparison. No stop or exit fill assumed.'),
       el('p','K + CE bid − PE ask to K + CE ask − PE bid bounds F at rate zero. Require the largest overlap with at least three strikes and a strict majority of quoted pairs. Ties require unique agreement of the three tightest spreads. Fit one IV per strike inside both spreads at the interval midpoint. This is a fit, not an observed future or confirmation of a trade.'),
       el('p','Future '+a.source+' · '+r.expiry+' · '+String(BigInt(snap.at)*1000000n)+' ns · SHA-256 '+chainHash),
       el('small','Optional local records · provenance unverified · cannot unlock guidance'),proofFile);
     if(evidenceError)guide.append(el('p',evidenceError,'warn'));
     const flow=chargeProof?.flow,cost=chargeProof?.cost;
     guide.append(el('p',flow?'File classifier '+flow.source+' · '+flow.count+' trades · Δ '+fmt(flow.delta)+' · matched bid / ask refill '+fmt(flow.refill.bid)+' / '+fmt(flow.refill.ask)+' · absorption unconfirmed':'Classified trades and absorption unavailable. Volume and book changes alone do not establish trade side.'),
       el('p',cost?'File broker '+cost.broker+' · ID '+cost.id+' · ×'+fmt(cost.multiplier)+' per point · recorded charges ₹'+fmt(cost.roundTrip)+' for one lot':'Quantity multiplier, actual charges and net R:R unavailable. Raw lot size alone cannot establish rupees per point.'));
     content.append(guide);
     content.append(el('div',(snap.paired?'Fitted legs ':'Reported model inside spread ')+snap.audit.filter(x=>x.consistent).length+' / '+snap.audit.length+' · Gross '+fmt(l?.gross)+' · Zero γ '+(l?.flips.map(fmt).join(' / ')||'—')+' · Max pain (all OI) '+(snap.pain?.levels.map(fmt).join(' / ')||'—')+' · 25Δ put − call IV '+(skew==null?'—':fmt(skew*100)+' pts')));
     const panel=el('details'),grid=el('table');panel.className='mcx-stress';
     panel.append(el('summary','CE / PE stress · scenario points · no fills or verified net R:R'));
     grid.className='board';
     const scroller=el('div');scroller.style.overflow='auto';scroller.style.maxHeight='52vh';scroller.append(grid);
     const add=(values:string[])=>{
       const tr=el('tr'),tag=grid.childElementCount?'td':'th';
       for(const v of values)tr.append(el(tag,v));grid.append(tr);
     };
     let minutes=15,shift=0;
     const update=()=>{
     grid.replaceChildren();
     add(['ID','Strike','Side','Bid / ask','Spread','OI','Volume','Raw IV %','Used IV %','Δ','Γ','Θ/day','Vega','Model','F−1%','F+1%',...(cost?['File ₹ − / + after fees']:[])]);
     for(const x of [...snap.audit].sort((a,b)=>Math.abs(a.strike-r.price)-Math.abs(b.strike-r.price)||a.strike-b.strike)){
       const g=x.greeks;
       const stress=(move:number)=>snap.paired&&x.iv&&x.iv+shift>0&&snap.time>minutes/525600&&x.consistent?
         black76(r.price*(1+move),x.strike,x.iv+shift,snap.time-minutes/525600,x.right,0).price-x.ask:NaN;
       const down=stress(-.01),up=stress(.01);
       const cash=cost&&cost.id===x.key?fmt(down*cost.multiplier-cost.roundTrip)+' / '+fmt(up*cost.multiplier-cost.roundTrip):'—';
       add([x.key,fmt(x.strike),x.right,x.quoted?fmt(x.bid)+' / '+fmt(x.ask):'—',x.quoted?fmt(x.ask-x.bid):'—',fmt(x.contracts),fmt(x.volume),
         fmt(x.reportedIV===null?null:x.reportedIV*100),fmt(x.iv===null?null:x.iv*100),fmt(g?.delta),g?.gamma.toPrecision(5)??'—',fmt(g?.theta),fmt(g?.vega),fmt(g?.price)+(g&&!x.consistent?' ⚠':''),fmt(down),fmt(up),...(cost?[cash]:[])]);
     }
     };
     panel.ontoggle=()=>{if(panel.open&&!grid.childElementCount)update();};
     panel.append('Hold (min) ',select('Hold minutes',['5','15','30','60'],'15',v=>{minutes=Number(v);update();}),
       ' IV change (pts) ',select('IV change',['-3','-2','-1','0','1','2','3'],'0',v=>{shift=Number(v)/100;update();}),
       el('p','Paired mode only · scenario price minus displayed ask. No exit slippage included. ⚠ No valid spread or model outside spread. Stress withheld. Unknown exit liquidity. Wait for fresh paired quotes, verified multiplier, costs and flow. No entry or exit.'),scroller);
     content.append(panel);
   }
   if(l){
     const chart=el('div','','underlying'),id=serial;
     const levels={call_wall:l.callWall,put_wall:l.putWall,nearest_zero_gamma:l.nearestZeroGamma,flip:l.nearestZeroGamma,zero_gamma:l.flips};
     const ks=l.strikes.map(v=>v.strike).reverse(),by=new Map(l.strikes.map(v=>[v.strike,v]));
     const oi=new Map(r.audit.map(v=>[v.right+v.strike,v.contracts]));
     const exp={expiry:r.expiry,call:ks.map(k=>by.get(k)!.CE),put:ks.map(k=>by.get(k)!.PE)};
     const heat={implied:snap?.paired,normalized:!!snap,ticker:a.symbol,future:true,kind:'net',spot:r.price,levels,as_of:new Date(at).toISOString(),range_pct:10,expiries:[exp],strikes:ks};
     const map={implied:snap?.paired,normalized:!!snap,ticker:a.symbol,spot:{price:r.price,basis:'future'},signed:true,profile_curve:l.curve,strikes:l.strikes.map(v=>({
       strike:v.strike,call_gex:v.CE,put_gex:v.PE,net_gex:v.CE+v.PE,call_oi:oi.get('CE'+v.strike)??0,put_oi:oi.get('PE'+v.strike)??0}))};
     content.append(chart);
     const model={view:board?'board':'map',rangePct:Math.max(1,...ks.map(k=>100*Math.abs(k/r.price-1))),height:Math.max(330,innerHeight-320),levels,map,heat,selectedExpiries:[r.expiry]};
     void mountEdge(chart,model,v=>{if(snap)return;status.textContent='Historical only · '+r.expiry+' · '+fmt(v.strike)+' · Net '+cr((by.get(v.strike)?.CE??0)+(by.get(v.strike)?.PE??0));})
       .then(m=>{if(id===serial)mount=m;else m?.destroy();}).catch(e=>{if(id===serial)block(String(e));});
   }else content.append(el('h3','BLOCKED · Requires ≥80% reported OI coverage and priced calls and puts.'));
   const details=el('details'),table=el('table');
   details.append(el('summary','Inspect '+r.audit.length+' option records · '+(snap?'Source ':relayMCX?'Master revision ':'Declared source SHA-256 ')+a.source));
   if(snap||relayMCX){table.className='board';details.style.overflow='auto';details.style.maxHeight='55vh';}
   details.ontoggle=()=>{
   if(!details.open||table.childElementCount)return;
   type Leg=ReturnType<typeof import('../../backend/gex-dhan.ts').mcxBoard>['series'][number]['audit'][number];
   const optionRows=r.audit.map(v=>{
     const b=relayMCX?(v as Partial<Leg>).book:undefined;
     const ladder=(rows:[number,number][])=>rows.map(([p,n])=>fmt(p)+' × '+fmt(n)).join(' · ');
     return [fmt(v.strike),v.right,fmt(v.contracts),fmt(v.price),v.last,fmt(v.iv===null?null:v.iv*100),fmt(v.gex),v.reason,
       ...relayMCX?(b?[clock(b.received),ladder(b.bids),ladder(b.asks)]:['—','—','—']):[]];
   });
   for(const row of [['Strike','Side','OI',relayMCX?'Mid':'LTP','Last trade IST','IV %',snap?'GEX unscaled':'GEX ₹','Eligibility',
     ...relayMCX?['Book receipt IST','Bids × published qty','Asks × published qty']:[]],...optionRows]){
     const tr=el('tr');for(const value of row)tr.append(el((snap||relayMCX)&&!table.childElementCount?'th':'td',value));table.append(tr);
   }
   };
   details.append(table);content.append(details);
 }
 function render(){
   showMode();
   const independent=showOrb&&page==='combined'&&!archive&&!windowStudy&&!directory&&(rows.length>0||orbDesk);
   nav.classList.toggle('orb-source-hidden',independent);
   root.classList.toggle('orb-only',independent);
   clear(!!mount&&!!retainedChart&&retainedView===page&&rows.length>0);tools.replaceChildren();link.textContent=linked?'Independent research':'Follow chart';
   if(windowStudy){
     const a=windowStudy,top=a.top,flow=a.flow;
     const ist=(ms:number)=>clock(String(BigInt(ms)*1000000n));
     header.querySelector('strong')!.textContent=a.i.symbol+' · '+a.i.security_id+' · ORB HISTORY';
     root.dataset.state='historical';
     tools.append(el('b',a.i.exchange_segment+' · '+(a.i.expiry??'')+' · Snapshot '+ist(a.at)+' IST'));
     const cards=el('div','','cards');
     cards.append(card('Microprice',a.micro.toFixed(4),'Book '+ist(top.time).slice(-8)),
       card('Bid / ask refill',flow?fmt(flow.bidRefill)+' / '+fmt(flow.askRefill):'—','Visible quantity only'),
       card('Touch OFI',fmt(flow?.ofi),a.receipts+' receipt times'),
       card('Opening range',fmt(a.lower)+' – '+fmt(a.upper),ist(a.open*1000).slice(-8)+' IST · 15 min'),
       card('5m trials',String(a.trials.length),a.bars+' minute bars'));
     content.append(cards,el('div',a.observations+' observations · '+a.invalid+' invalid · '+a.quarantined+' receipt groups excluded · '+a.transitions+' transitions · Last trade '+ist(a.tick.time*1000)+' IST · Age at capture '+fmt((a.at-a.tick.time*1000)/1000)+' s · No confirmed trade tape or absorption.','warn'));
     const host=el('div','','centre');content.append(host);
     table(host,['Level','Bid qty','Bid','Ask','Ask qty'],Array.from({length:Math.max(top.bids.length,top.asks.length)},(_,j)=>
       [String(j+1),fmt(top.bids[j]?.[1]),fmt(top.bids[j]?.[0]),fmt(top.asks[j]?.[0]),fmt(top.asks[j]?.[1])]));
     host.append(el('h3','Underlying only · Historical barrier touches · No fills'),
       el('small','Declared session open. Completed bars assumed available at close. Last state per receipt millisecond. Data gaps between snapshots are possible.'));
     table(host,['Entry IST','Direction','Close','Midpoint','2R','Outcome','Bar end IST'],a.trials.map(t=>[clock(t.at).slice(-8),t.side==='CE'?'Up':'Down',fmt(t.entry),fmt(t.stop),fmt(t.target),t.state,t.end?clock(t.end).slice(-8):'—']));
     host.append(el('h3','Structure and liquidity · historical observations'));
     table(host,['Measure','Value','Evidence'],a.details);
     return;
   }
   if(directory){
     const a=directory;
     root.dataset.state='reference';
     header.querySelector('strong')!.textContent=a.segment+' / '+a.symbol+' · CONTRACTS';
     tools.append(el('b','Reference only · '+a.day),select('Contract expiry',a.months,contractExpiry,v=>{contractExpiry=v;render();}));
     const futures=a.rows.filter(r=>!r.option).sort((x,y)=>x.expiry.localeCompare(y.expiry));
     const options=a.rows.filter(r=>r.option&&r.expiry===contractExpiry);
     const strikes=[...new Set(options.map(r=>Number(r.strike)))].sort((x,y)=>x-y);
     const legs=new Map(options.map(r=>[Number(r.strike)+'/'+r.side,r]));
     const pairs=strikes.filter(k=>legs.has(k+'/CE')&&legs.has(k+'/PE')).length;
     const cards=el('div','','cards');
     cards.append(card('Contracts',String(a.rows.length),'Underlying ID '+a.root),card('Futures',String(futures.length),'Independent expiries'),
       card('Option expiries',String(a.months.length),'Selected '+contractExpiry),card('CE / PE pairs',String(pairs),String(strikes.length-pairs)+' incomplete'));
     content.append(cards,el('div','Instrument master only · No market quotes or trade signals. Raw tick units. Futures linkage requires explicit confirmation.','warn'));
     const host=el('div','','centre');content.append(host);
     if(futures.length)table(host,['Futures expiry','Type','Security ID','Lot','Raw tick'],futures.map(r=>[r.expiry,r.kind,r.id,r.lot,r.tick]));
     table(host,['Strike','CE ID','CE lot','CE tick','PE ID','PE lot','PE tick'],strikes.map(k=>{
       const fields=(side:string)=>{const r=legs.get(k+'/'+side);return r?[r.id,r.lot,r.tick]:['—','—','—'];};
       return [legs.get(k+'/CE')?.strike??legs.get(k+'/PE')!.strike,...fields('CE'),...fields('PE')];
     }));
     content.append(el('small','Declared master SHA-256 '+a.source));return;
   }
   if(topBook){
     const a=topBook,when=(t:number)=>clock(String(BigInt(t)*1000000n));
     root.dataset.state='research';root.dataset.time=String(BigInt(a.at)*1000000n);
     header.querySelector('strong')!.textContent='MCX / '+a.symbol+' · HISTORICAL OPTION QUOTES';
     tools.append(el('b',when(a.at)+' IST'),el('b','Expiry '+a.expiry));
     for(const mode of ['Two-sided','Last trades','All legs'])tools.append(btn(mode,()=>{filterL1=mode;render();},mode===filterL1));
     const two=a.legs.filter(r=>r.both),traded=a.legs.filter(r=>r.last!==null);
     const shown=filterL1==='Two-sided'?two:filterL1==='Last trades'?traded:a.legs;
     const ordered=[...shown].sort((x,y)=>filterL1==='Last trades'?Number(y.last)-Number(x.last):Math.abs(x.strike-a.underlying)-Math.abs(y.strike-a.underlying));
     const cards=el('div','','cards');
     cards.append(card('Underlying reference',fmt(a.underlying),'Independent snapshot · L1'),
       card('Two-sided quotes',String(two.length),a.legs.length+' legs'),
       card('Calls',String(two.filter(r=>r.side==='CE').length),'Two-sided CE'),
       card('Puts',String(two.filter(r=>r.side==='PE').length),'Two-sided PE'),
       card('Last trades',String(traded.length),'Legs with price and volume'));
     content.append(cards,el('div','One observation · reported quantity units · volume is cumulative. No trade tape, refill, absorption or ORB inference. Identity from archived request.','warn'));
     const host=el('div','','centre');host.style.overflowX='auto';content.append(host);
     table(host,['Strike','Side','Bid qty','Bid','Ask','Ask qty','Spread','Queue imbalance','Last','Last IST','Volume','OI'],ordered.map(r=>[
       fmt(r.strike),r.side,fmt(r.bq||null),fmt(r.bid||null),fmt(r.ask||null),fmt(r.aq||null),fmt(r.spread),r.imbalance===null?'—':fmt(r.imbalance)+'%',
       fmt(r.last?r.ltp:null),r.last?when(r.last):'—',fmt(r.volume),fmt(r.oi)]));
     content.append(el('small','Response SHA-256 '+a.source));return;
   }
   if(archive){commodity(archive);return;}
   if(!independent&&!rows.length){header.querySelector('strong')!.textContent='OPTIONS / LMF · OFFLINE';status.textContent='Load a local india-session-v1 report or an MCX archive (.json). Linked mode requires matching typed depth replay.';return;}
   if(independent){
     // Never attach replay prices, options, paper gates or a clock to the ORB frame.
     playing=false;delete root.dataset.time;root.dataset.state='research';
     header.querySelector('strong')!.textContent='ONE CHART  /  ORB 18108';
     const bar=tabs(true),desk=el('div','','desk orb-desk'),main=el('div','','centre');
     desk.style.display='block';desk.append(main);content.append(bar,desk);
     desk.style.setProperty('--orb-height',Math.max(340,root.clientHeight-desk.offsetTop-18)+'px');
     displayOrb(main);positionOrb();return;
   }
   const c=linked?cursor():null;
   stamp=c?.stamp??'';
   try{
     if(linked){
       if(!c)throw Error('Waiting for a verified typed premium book');
       const active=rows[asOfIndex(times,c.stamp)];
       if(active?.status==='BLOCKED')throw Error(active.reason);
       index=atCursor(rows,c);
     }
     const r=rows[index];
     const slider=el('input');slider.type='range';slider.min='0';slider.max=String(linked&&c?.last?asOfIndex(times,c.last):rows.length-1);
     slider.value=String(index);slider.ariaLabel='Chain replay';slider.oninput=()=>{playing=false;seek(Number(slider.value));};
     const replay=btn(playing?'Pause':'Play',()=>{if(!playing&&index>=Number(slider.max)){seek(linked&&c?.first?rows.findIndex(a=>BigInt(a.asOf)>=BigInt(c.first!)):0);}playing=!playing;render();});
     tools.append(el('b',linked?'CHART LINKED':'INDEPENDENT · NO DEPTH'),replay,slider,el('b',(linked?'Report ':'')+clock(r.asOf)+' IST'),
       ...(linked?[el('small','Depth '+clock(stamp)+' IST')]:[]),
       btn('Latest',()=>{playing=false;if(linked)c?.seek?.(null);else index=rows.length-1;render();}),
       btn('Bookmark',()=>{bookmarks.add(index);render();}));
     if(!r.levels)throw Error(r.reason);
     verifyExposure(r);const l=r.levels,m=r.metrics;
     if(!m.options?.length)throw Error('Regenerate this legacy report for the integrated view');
     const group=m.depthGroup;
     const joined=group?synchronizedDepth(group.lines,group.clock,m.options):null;
     let linkedBook=false;
     if(group&&joined){
       const k=group.clock;
       if(k.asOf!==r.asOf||k.master!==l.master||k.calendar!==l.calendar||k.futureKey!==m.futureKey||
          k.maxAge!==m.maxQuoteAgeNs||k.open!==m.sessionOpen||!m.capture||m.sequenceCoverage!=='complete'||
          BigInt(stamp||r.asOf)>BigInt(joined.validUntil))throw Error('Invalid depth group binding or clock');
       if(c?.book){
         const active=joined.books.find(b=>b.key===l.segment+':'+c.contract.native_id);
         if(!active)throw Error('Chart contract absent from synchronized depth');
         linkedBook=linkedBookReady(c,active);
       }
     }
     const dates=l.expiries.map(e=>e.expiry);
     const filters=['All expiries','Nearest expiry','Weekly','Monthly','Select expiries',...dates];
     const filter=select('Expiry selection',filters,expiry,v=>{expiry=v;focus=null;custom=dates.slice();render();});
     const bar=tabs();tools.append(filter,btn('Open interest',()=>{plus=false;render();},!plus),btn('OI + today’s volume',()=>{plus=true;render();},plus),
      btn('Signed',()=>{mode='Net';render();},mode==='Net'),btn('Unsigned',()=>{mode='Unsigned';render();},mode==='Unsigned'));
     if(expiry==='Select expiries')for(const d of dates)tools.append(btn(d,()=>{custom=custom.includes(d)?custom.filter(e=>e!==d):[...custom,d];render();},custom.includes(d)));
     const chosen=expiry==='All expiries'?dates:expiry==='Nearest expiry'?dates.slice(0,1):expiry==='Select expiries'?custom:
       dates.filter(d=>d===expiry||m.expiryKinds?.[d]?.toLowerCase()===expiry.toLowerCase());
     if(!chosen.length)throw Error('No selected series with a verified matching expiry label');
     if(plus&&!m.volumeMode)throw Error('Volume unavailable · missing unit policy, first sample, stale counter or reset');
     if(plus&&(!m.volumeDeadline||BigInt(stamp||r.asOf)>BigInt(m.volumeDeadline)))throw Error('Volume time outside policy');
     const projected=plus||chosen.length!==dates.length||dates.some(d=>!chosen.includes(d));
     const cacheKey=(a:Good)=>[a.asOf,a.inputHash,plus,...chosen].join('|');
     // The viewport can be shorter than the oldest marker. Resolve only the three
     // additional snapshots, using the same expiry projection and worker cache.
     const past=historyMarkers(rows,index,BigInt(r.asOf),a=>
       a.levels&&a.metrics.sequence?.domain===m.sequence?.domain&&(!plus||a.metrics.volumeMode)?BigInt(a.asOf):null,
       a=>{
         if(!a.levels||!a.metrics.validUntil)return 0n;
         const end=BigInt(a.metrics.validUntil);
         return plus&&BigInt(a.metrics.volumeDeadline??0)<end?BigInt(a.metrics.volumeDeadline??0):end;
       }).map(({sample:a})=>a?.levels&&chosen.every(d=>a.levels.expiries.some(e=>e.expiry===d))?a as Good:undefined);
     const history:Snapshot[]=[];
     let start=index;
     for(;start>0;start--){
       if(projected&&index-start>=511)break;
       const a=rows[start-1];if(!a.levels||plus&&!a.metrics.volumeMode||a.metrics.sequence?.domain!==m.sequence?.domain)break;
       if(range!=='Session'&&BigInt(r.asOf)-BigInt(a.asOf)>BigInt(parseInt(range))*60000000000n)break;
     }
     // Only display work may be superseded. Each accepted report remains addressable by ordinal.
     const source:{key:string;levels:Snapshot['levels'];options:Snapshot['metrics']['options'];volume:Record<string,string>|null}[]=[];
     const token=serial;
     const samples=new Map<string,Snapshot>();
     const visible=rows.slice(start,index+1) as Good[];
     const required=new Set(visible);
     for(const a of past)if(a){verifyExposure(a);required.add(a);}
     for(const a of required){
       if(!projected){samples.set(a.asOf,a);continue;}
       const key=cacheKey(a),options=a.metrics.options.filter(o=>chosen.includes(o.expiry));
       const levels=cache.get(key);
       if(!levels)source.push({key,levels:a.levels,options,volume:plus?a.metrics.volumeMode:null});
       else samples.set(a.asOf,{levels,metrics:{...a.metrics,options}});
     }
     if(source.length){
       root.dataset.state='calculating';status.textContent='Repricing '+source.length+' selected snapshots · guidance held';
       
       job=new Worker(new URL('./gex-selection.worker.ts',import.meta.url),{type:'module'});
       job.onerror=()=>{if(serial===token)block('Exposure worker failed');};
       job.onmessage=({data})=>{
         if(token!==serial||data.token!==serial||!root.isConnected)return;
         if(data.error){block(data.error);return;}
         const retain=new Set([...required].map(cacheKey));

         for(const key of cache.keys())if(!retain.has(key)&&cache.size+data.results.length>512)cache.delete(key);
         for(const item of data.results)cache.set(item.key,item.levels);
         render();
       };
       job.postMessage({token,dates:chosen,plus,source});return;
     }
     for(const a of visible)history.push(samples.get(a.asOf)!);
     const anchors=past.map(a=>a?samples.get(a.asOf):undefined);
     const now=history.at(-1)!,v=now.levels,primary=plus?repriceSelection(l,now.metrics.options,chosen,null):v;
     if(focus!==null&&!v.strikes.some(row=>row.strike===focus))focus=null;
     const signed=mode==='Net',net=mode==='Call'?v.strikes.reduce((s,a)=>s+a.CE,0):mode==='Put'?v.strikes.reduce((s,a)=>s+a.PE,0):signed?v.net:v.gross;
     // Use separately bound evidence only. A chain cannot prove classified futures flow.
     const completed:Snapshot[]=[];
     for(let i=history.length-1;i>=0&&completed.length<15;i--){
       const snapshot=history[i],bar=snapshot.metrics.completedBar;
       if(!bar)continue;
       if(BigInt(bar.available)>BigInt(snapshot.levels.asOf)||BigInt(bar.start)+300000000000n>BigInt(bar.available)||
          BigInt(bar.start)<BigInt(m.sessionOpen)+900000000000n||(BigInt(bar.start)-BigInt(m.sessionOpen))%300000000000n!==0n||
          ![bar.high,bar.low,bar.close].every(v=>Number.isFinite(v)&&v>0)||bar.low>bar.close||bar.close>bar.high)
         throw Error('Invalid decision candle');
       const seen=completed[0]?.metrics.completedBar;
       if(seen?.start===bar.start){
         if(seen.close!==bar.close||seen.high!==bar.high||seen.low!==bar.low||seen.available!==bar.available)throw Error('Conflicting decision candle');
         continue;
       }
       completed.unshift(snapshot);
     }
     const recent=completed.at(-1)?.metrics.completedBar,priorClose=completed.at(-2)?.metrics.completedBar;
     const fresh=recent&&BigInt(recent.available)<=BigInt(r.asOf)&&BigInt(r.asOf)-BigInt(recent.start)<600000000000n&&BigInt(recent.start)+300000000000n<=BigInt(recent.available);
     const hi=m.orbHigh,lo=m.orbLow;
     const close=fresh&&recent?recent.close:null;
     const direction=close!=null&&hi!=null&&lo!=null?close>hi?'CE':close<lo?'PE':null:null;
     const trap=!!(recent&&fresh&&hi!=null&&lo!=null&&priorClose&&BigInt(priorClose.start)+300000000000n===BigInt(recent.start)&&
        ((priorClose.close>hi&&recent.close<=hi)||(priorClose.close<lo&&recent.close>=lo)));
     const barrier=direction==='CE'?primary.callWall:primary.putWall;
     const distance=barrier!=null&&close!=null&&direction?(barrier-close)*(direction==='CE'?1:-1):null;
     const atr=completedATR(completed.map(a=>a.metrics.completedBar!));
     const stop=lo!=null&&hi!=null?(lo+hi)/2:null;
     const active=direction==='CE'?v.spot>hi!:direction==='PE'?v.spot<lo!:false;
     const room=active&&distance!=null&&close!=null&&stop!=null&&barrier!=null&&
       distance>=2*Math.abs(close-stop)&&(barrier-v.spot)*(direction==='CE'?1:-1)>=2*Math.abs(v.spot-stop);
     const activeLeg=c&&now.metrics.options.find(o=>o.key===l.segment+':'+c.contract.native_id);
     const matchesSelection=!!activeLeg&&(focus===null||activeLeg.strike===focus);
     const healthy=!!(matchesSelection&&linked&&linkedBook&&joined&&m.capture&&m.sequenceCoverage==='complete'&&BigInt(stamp||r.asOf)<=BigInt(m.validUntil));
     const proof=decisionEvidence({inputHash:r.inputHash,capture:m.capture,asOf:r.asOf,sessionOpen:m.sessionOpen,
       sessionClose:m.sessionClose,futureKey:m.futureKey,underlying:r.underlying,side:direction,spot:v.spot,stop,target:barrier,
       maxAge:m.maxQuoteAgeNs,books:joined?.books??[],options:now.metrics.options,rate:m.modelInputs.rate,dividend:m.modelInputs.dividend,
       volume:m.volumeMode,modelVersion:l.model},healthy&&!projected&&signed&&focus===null?evidence:undefined);
     const gates=paperGates({healthy,side:direction,trap,room,flow:proof.flow,
       environment:!!(signed&&!plus&&!projected&&m.atmIv&&primary.gross>0),contract:proof.contract,risk:proof.risk,history:proof.history,
       invalidated:!!direction&&!active,caution:!!proof.tape&&(proof.tape.divergence||proof.tape.exhaustionWatch)});
     const state=m.orbHigh==null?'Opening range pending':v.spot>m.orbHigh?'Above opening range':v.spot<m.orbLow!?'Below opening range':'Inside opening range';
     root.dataset.state='research';root.dataset.time=r.asOf;
     header.querySelector('strong')!.textContent='OPTIONS  /  LMF    ·    '+r.underlying+'    '+fmt(v.spot)+'   /   OFFLINE';
     const cards=el('div','','cards');
     cards.append(card(gates.state+'   /   '+(plus?'Volume proxy':'OI only'),state,evidence?'Local inputs · unverified · paper only':'Local paper research · no fill confirmation'),
       card('Futures · '+m.futureKey,fmt(m.future),'Basis '+fmt(m.basis)+(proof.tape?' · classified Δ '+fmt(proof.tape.delta):' · no verified flow')),
       card(mode+' γ  /  1% move',cr(net),signed?v.regime+' · sign assumed':'No direction',net>=0?'#25e9bc':'#ff7676'),
       card('Nearest zero γ',signed?fmt(v.nearestZeroGamma):'Withheld',signed?v.flips.length+' crossings in ±'+fmt(v.band*100)+'%':'Signed net only','#ffbf69'),
       card('Chain health',v.contractCount+' legs','OI '+fmt(m.oiAgeSeconds)+'s · quotes '+fmt(m.quoteAgeSeconds)+'s','#54dff6'));
     const moments=el('nav','','moments');moments.append(el('small','MOMENTS'));
     for(let i=0;i<=index;i++){
       const changes=observations(i?reading(rows[i-1]):null,reading(rows[i]));
       if(bookmarks.has(i))changes.push('Bookmark');
       if(changes.length)moments.append(btn(clock(rows[i].asOf).slice(-8,-3)+' '+changes.join(' / '),()=>seek(i)));
     }
     content.append(cards,moments,bar);
     const desk=el('div','','desk'),left=el('aside'),main=el('div','','centre'),right=el('aside');
     if(page==='combined'){desk.style.setProperty('--rail',Math.max(460,root.clientHeight-365)+'px');desk.append(left,main,right);}else{desk.style.display='block';desk.append(main);}
     content.append(desk);
     const option=matchesSelection?c?.contract:undefined;
     left.append(el('h3',option?'Premium depth':'Chain liquidity'),el('small',option?String(option.native_id)+' · '+option.right+' · ₹ premium':'No linked premium book'),el('hr'));
     if(matchesSelection&&c?.book){
       const prints=c.recent?.()??[];
       left.prepend(el('h3','Premium tape'),el('small',prints.length?(prints[0].estimated?'Estimated · quantity':'Observed · quantity'):'No eligible prints at this time'));
       if(prints.length){
         const tape=el('div','','ladder');
         for(const k of ['IST','Price','Qty'])tape.append(el('small',k));
         for(const trade of prints){
           const t=new Date(trade.time+19800000).toISOString().slice(11,19);
           const qty=el('span',(trade.side==='buy'?'▲ ':'▼ ')+fmt(trade.qty));
           qty.style.color=trade.side==='buy'?'var(--green)':'#ff7676';tape.append(el('span',t),el('span',fmt(trade.price)),qty);
         }
         left.insertBefore(tape,left.children[2]);
       }
       const ladder=premiumLadder(c.book,half),stats=ladder.reading!,grid=el('div','','ladder');
       for(const [side,items,color] of [['Ask',ladder.asks,'#ff7474'],['Bid',ladder.bids,'#25e9bc']] as const){
         grid.append(el('small',side),el('small','Qty'),el('small','Σ'));
         for(const row of items)for(const val of row){const cell=el('span',fmt(val));cell.style.color=color;grid.append(cell);}
       }
       const micro=stats.micro;
       if(c.microprice!==undefined&&(!Number.isFinite(Number(c.microprice))||Math.abs(micro-Number(c.microprice))>8*Number.EPSILON*micro))throw Error('DepthLens price disagreement');
       left.append(grid,pair(c.microprice===undefined?'Local microprice':'DepthLens microprice',micro.toFixed(4)),pair('Spread',fmt(stats.ask.touch-stats.bid.touch)),el('hr'),el('h3','LT weighted depth'),
         select('Half-life bp',LT_HALF_LIVES.map(x=>x+' bp'),half+' bp',v=>{half=parseInt(v);render();}),
         pair('Bid / ask',fmt(stats.bid.weighted)+' / '+fmt(stats.ask.weighted)),
         pair('0–1% '+(stats.nearComplete?'':'partial'),fmt(stats.imbalance)+'%'),
         pair('1–2.5% '+(stats.complete?'':'partial'),fmt(stats.bid.far)+' / '+fmt(stats.ask.far)),
         el('small','Published quantity · measured from each touch.'));
       const books=c.trail?.()??[],pressure=touchFlow(books,prints);
         if(pressure){
           const observed=prints.some(r=>!r.estimated);
           const held=observed?fmt(pressure.bidHeld)+' / '+fmt(pressure.askHeld):'Unavailable';
           const flowBox=el('section','','pressure'),paired=pairedRefill(books,prints);
           flowBox.append(el('h3','Premium order flow'),pair('Touch OFI',fmt(pressure.ofi)),
             pair('Refill · bid / ask',fmt(pressure.bidRefill)+' / '+fmt(pressure.askRefill)),
             pair('Held · bid / ask',held),
             pair('Paired refill · bid / ask',observed?fmt(paired.bid)+' / '+fmt(paired.ask):'Unavailable'),
             el('small','Overlap of observed trades, visible depletion and next-book refill at a stable touch. '+paired.episodes+' side intervals. '),
             el('small',books.length+' books · Visible refill after depletion at the same price. Held quantity uses only observed prints between unchanged touches in the last eight prints. Absorption proxy only.'));
           const all=c.recent?.(Math.floor(books[0].time))??[],w=flowWindow(books,all);
           flowBox.append(el('hr'),el('h3','Full book window · premium'),
             pair('Same touch · bid / ask',w.bid.persist+' / '+w.ask.persist+' books'),
             pair('Reduction without print match',fmt(w.bid.unmatched)+' / '+fmt(w.ask.unmatched)),
             pair('Overlapping depletion',w.n?fmt(w.bid.consumed)+' / '+fmt(w.ask.consumed):'Unavailable'),
             pair('Classified buy / sell',w.n?fmt(w.buy)+' / '+fmt(w.sell):'Unavailable'),
             pair('Window delta',fmt(w.delta)),pair('Prints per second',fmt(w.speed)),
             pair('Volume change · half windows',fmt(w.volumeChange)),
             el('small',w.n?(w.divergence?'Midpoint and delta diverge. ':'')+(w.slowing?'Participation slowed. Check for exhaustion. ':'')+'Strictly bracketed receipts only. Depletion can include cancellations.':'No eligible classified prints. No absorption inference.'));
           right.append(flowBox);
         }
       if(page==='combined'){
         const strip=el('div','','cards depth-strip'),lt=card('LT weighted depth',fmt(stats.bid.weighted)+' / '+fmt(stats.ask.weighted),half+' bp · bid / ask');
         const trail=(books.length?books:[c.book]).map(book=>depthStats(book,half));
         const plot=el('canvas');plot.width=440;plot.height=68;plot.style.cssText='width:100%;height:42px';plot.ariaLabel='Weighted depth history';
         const ctx=plot.getContext('2d')!,peak=Math.max(1,...trail.flatMap(d=>[d.bid.weighted,d.ask.weighted]));
         for(const k of ['bid','ask'] as const){
           ctx.beginPath();ctx.strokeStyle=k==='bid'?'#25e9bc':'#ff7676';ctx.lineWidth=2;
           trail.forEach((d,i)=>ctx.lineTo(439*i/Math.max(1,trail.length-1),65-62*d[k].weighted/peak));ctx.stroke();
         }
         lt.append(plot);
         const band=(name:string,b:number,a:number,complete:boolean)=>{
           const n=b+a,box=card(name,n?fmt(100*(b-a)/n)+'%':'—',fmt(b)+' bid / '+fmt(a)+' ask · '+(complete?'covered':'partial'));
           const line=el('div');line.style.cssText='margin:10px 0;height:5px;border-radius:3px;background:'+(n?'linear-gradient(to right,#25e9bc '+100*b/n+'%,#ff7676 '+100*b/n+'%)':'#213448');box.append(line);return box;
         };
         const prices=history.map(a=>a.levels.spot);
         strip.append(lt,band('0–1% band imbalance',stats.bid.near,stats.ask.near,stats.nearComplete),
           band('1–2.5% resting depth',stats.bid.far,stats.ask.far,stats.complete),
           card('Options context',fmt(m.atmIv==null?null:m.atmIv*100)+'% ATM IV','IV drift '+fmt(m.driftVolPoints)+' pp'),
           card('Sampled spot range',fmt(Math.min(...prices))+' – '+fmt(Math.max(...prices)),prices.length+' samples · selected window'));
         content.append(strip);
       }
     }else left.append(el('small',c&&!matchesSelection?'Depth unavailable for this selection. The replay book belongs to a different contract.':'Switch to linked replay to inspect the actual selected CE or PE book.'));
     const details=el('details');details.open=!!evidence||!!evidenceError;details.append(el('summary','Eight paper checks · '+gates.state));
     for(const [label,ok] of gates.gates)details.append(pair(label,ok?'Pass':'Unmet'));
     details.append(el('small',pinned?'Relay copy · SHA-256 matched · origin unverified':'Optional local paper evidence · input file provenance unverified'),evidenceFile);
     if(evidenceError)details.append(el('small',evidenceError));
     if(!proof.tape)details.append(el('small','Trade classifier unavailable'));
     if(!proof.selected)details.append(el('small','Broker charges unavailable for this selection'));
     for(const note of proof.notes)details.append(el('div',note));
     if(proof.selected){
       const p=proof.selected;
       if(proof.plan){
         const q=proof.plan.request;
         details.append(pair('Hold · min / spot stop / target',[Number(BigInt(q.targetAt)-BigInt(q.entryAt))/60e9,q.spotStop,q.spotTarget].map(n=>fmt(n)).join(' / ')));
       }
       details.append(pair('Paper candidate',p.key),pair('Ask / stop / target ₹',[p.entryPremium,p.stop.premium,p.target.premium].map(x=>fmt(x)).join(' / ')),
         pair('Net R:R',fmt(p.netRiskReward)),pair('Premium + costs at risk ₹',fmt(proof.maximumLoss)),el('small','Displayed depth can change. Stops and fills are not assured.'));
     }
     details.append(pair('Room at close / midpoint',fmt(distance)+' / '+fmt(stop)),pair('ATR 14 · completed 5m',fmt(atr)));
     details.append(el('small','Unmet includes unavailable evidence. Watch the next close against the ORB edge. A return inside invalidates continuation. No calibrated probability.'));
     right.prepend(el('h3','Decision guide   /   '+gates.state),details,pair('Opening range',fmt(m.orbLow)+' – '+fmt(m.orbHigh)),
       pair('CE wall',fmt(v.callWall)),pair('PE wall',fmt(v.putWall)),pair('Gross γ',cr(v.gross)),
       pair('ATM IV',fmt(m.atmIv==null?null:m.atmIv*100)+'%'),pair('IV drift · pp',fmt(m.driftVolPoints)),
       pair('ORB / IV move',fmt(m.orbPctExpectedMove)+'%'),pair('Frozen EM',fmt(m.expectedLower)+' – '+fmt(m.expectedUpper)),
       el('div',!healthy?'No exact synchronized premium book at this cursor. Research only.':trap?'Close returned through the opening boundary. Recheck the next completed candle.':plus||!signed?'Exploratory view. Paper setup withheld.':gates.missing.length?'Check '+gates.missing.join(' · '):'Local evidence only. Uncalibrated paper scenario.','warn'),
       btn('Stress a paper scenario',()=>{page='paper';render();}),el('hr'),el('h3','Market compass'),
       pair('Net / gross · OI',signed?fmt(100*primary.net/primary.gross)+'%':'—'),pair('Futures OFI','Unavailable'),el('small','No inferred aggressor direction from resting quotes.'));
     if(plus)main.append(el('div','Sensitivity only · traded units need not create positions. OI net '+cr(primary.net)+' → '+cr(v.net)+' · gross '+cr(primary.gross)+' → '+cr(v.gross),'warn'));
     if(page==='combined'){
       sidebar(desk,left,'left','premium tape and depth');
       sidebar(desk,right,'right','decision guide');
     }
     if(page==='paper'||page==='journal'){
       if(plus||!signed){main.append(el('div','BLOCKED · select signed open interest for paper research.','warn'));return;}
       const snapshot={guide:proof.plan,identity:[r.policyHash,chosen.join(),focus,loadId].join('|'),asOf:r.asOf,underlying:r.underlying,spot:v.spot,rate:m.modelInputs.rate,
         dividend:m.modelInputs.dividend,maxQuoteAgeNs:m.maxQuoteAgeNs,options:now.metrics.options.filter(o=>focus===null||o.strike===focus)
           .map(o=>proof.plan?.request.options.find(valid=>valid.key===o.key)??o),modelVersion:l.model,inputHash:r.inputHash,
         marks:{atr:atr??undefined,orbHigh:m.orbHigh??undefined,orbLow:m.orbLow??undefined,callWall:v.callWall??undefined,putWall:v.putWall??undefined}};
       if(page==='paper'){main.append(paperHost);if(paper)paper.update(snapshot);else paper=mountPaperDesk(paperHost,snapshot);}
       else{
         main.append(el('h3','Journal · local modeled scenarios'),el('small','Session memory only. No broker orders or observed fills.'));
         for(const i of bookmarks)if(i<=index)main.append(btn(clock(rows[i].asOf),()=>seek(i)));
         main.append(el('pre',JSON.stringify(paper?.records().filter(x=>BigInt(x.at)<=BigInt(r.asOf))??[],null,2)));
       }return;
     }
     if(page==='audit'){
       main.append(el('h3','Input provenance · '+r.schema),el('p','GEX = assumed side × Γ × underlying units × spot² × 0.01. Zero γ reprices every selected option at each test spot with frozen IV.'),
        el('pre',JSON.stringify({policy:r.policyHash,input:r.inputHash,capture:m.capture,sequence:m.sequence,master:l.master,calendar:l.calendar,model:l.modelInputs,
          sourceTime:r.asOf,bookTime:stamp,validUntil:m.validUntil,selected:chosen,roots:v.flipDiagnostics,tolerance:v.tolerance,attribution:m.attribution},null,2)));return;
     }
     if(page==='momentum'){
       if(!signed||plus){main.append(el('div','Return to signed open interest for GammaGEX-compatible momentum.','warn'));return;}
       const scores=expiryScores(history.slice(-2).map(({levels,metrics})=>({spot:levels.spot,options:metrics.options,volume:metrics.volumeMode})));
       if(!scores.length)throw Error('No selected expiry');
       const date=scores[0].expiry;
       main.append(el('h3','Replay · '+r.underlying+' · '+clock(r.asOf)+' IST'));
       if(scores.length>1)table(main,['Expiry','Score / 100','Direction'],scores.map(({expiry,score})=>[expiry,score?fmt(score.total):'Incomplete',score?.direction??'—']));
       main.append(el('p',(scores.length>1?'Nearest selected expiry · ':'Selected expiry · ')+date+' · signed OI only'));
       momentum(main,history,date);return;
     }
     if(page==='sync'){
       main.append(el('h3','Depth sync · '+r.underlying+' · '+clock(r.asOf)+' IST'));
       if(!joined||!group){main.append(el('div','No synchronized futures and option books at this observation.','warn'));return;}
       main.append(el('p','Spot '+fmt(v.spot)+' · Futures '+fmt(m.future)+' · Source skew '+fmt(Number(joined.skewNs)/1e6)+' ms · All captured pairs · published quantities'));
       const prior=rows[index-1],pg=prior?.levels?prior.metrics.depthGroup:undefined;
       const previous=pg&&prior?.levels&&prior.metrics.capture===m.capture&&prior.metrics.sequence?.domain===m.sequence?.domain?
         synchronizedDepth(pg.lines,pg.clock,prior.metrics.options):null;
       table(main,['Instrument','Contract','Received IST','Bid × qty','Ask × qty','Levels B / A','Microprice','Touch OFI','Near imbalance'],joined.books.map(b=>{
         const [bp,bq]=b.bids[0],[ap,aq]=b.asks[0],old=previous?.books.find(x=>x.key===b.key);
         const change=old&&old.dataset===b.dataset&&old.epoch===b.epoch&&BigInt(old.received)<BigInt(b.received)&&BigInt(old.ordinal)<BigInt(b.ordinal)?
          touchFlow([{...old,time:0},{...b,time:1}],[]):null;
         const reading=depthReading(b,half);
         return [b.key,b.kind==='FUT'?'FUT':b.expiry+' · '+fmt(b.strike)+' '+b.kind,clock(b.received).slice(-8)+'.'+b.received.slice(-9,-6),
           fmt(bp)+' × '+fmt(bq),fmt(ap)+' × '+fmt(aq),b.bids.length+' / '+b.asks.length,
           reading.micro.toFixed(4),fmt(change?.ofi),fmt(reading.imbalance)+'%'+(reading.nearComplete?'':' · partial')];
       }));
       main.append(el('hr'),el('small','Partial = visible levels only, under 1% reach. OFI compares sampled touches within the same stream. Unknown native sequence scope. Missing increments and executions cannot be inferred.'));
       if(c?.book){
         const rail=el('div','','cards');
         rail.style.gridTemplateColumns='repeat(auto-fit,minmax(min(100%,270px),1fr))';
         const evidence=el('article');evidence.append(right.querySelector('.pressure')??el('small','No eligible premium window.'));
         rail.append(evidence);
         for(const b of joined.books){
           const stats=depthStats(b,half);
           const box=card(b.kind+' · '+b.key,fmt(stats.bid.weighted)+' / '+fmt(stats.ask.weighted),'Weighted bid / ask · '+half+' bp');
           const ladder=el('div','','ladder');
           for(const v of ['Bid qty','Price','Ask qty'])ladder.append(el('small',v));
           for(const [price,qty] of b.asks.slice(0,5).reverse())for(const v of ['',fmt(price),fmt(qty)])ladder.append(el('span',v));
           ladder.append(el('hr'),el('hr'),el('hr'));
           for(const [price,qty] of b.bids.slice(0,5))for(const v of [fmt(qty),fmt(price),''])ladder.append(el('span',v));
           box.append(ladder);rail.append(box);
         }
         main.append(el('hr'),rail);
       }
       return;
     }
     if(page==='study'){
       main.append(el('h3','ORB · Replay · '+r.underlying+' · '+clock(r.asOf)+' IST · OI baseline / sampled observations'),el('small','Research only. Samples are not exchange candle closes. No inference of fills, profitability or order flow.'));
       if(!signed||plus){main.append(el('p','Select signed open interest to compare hypotheses.'));return;}
       const cases:string[][]=[];
       const closes=history.filter(x=>x.metrics.completedBar);
       if(closes.length){
         const seen=new Map<string,string>(),confirmed:string[][]=[],bars:Parameters<typeof orbOutcomes>[0][number][]=[];
         for(const {metrics:q,levels:z} of closes){
           const b=q.completedBar!;
           const fingerprint=JSON.stringify([b.high,b.low,b.close,b.available,q.orbHigh,q.orbLow]);
           if(seen.has(b.start)){
             if(seen.get(b.start)!==fingerprint)throw Error('Conflicting completed candle');
             continue;
           }
           if(q.orbHigh==null||q.orbLow==null||(BigInt(b.start)-BigInt(q.sessionOpen))%300000000000n!==0n||BigInt(z.asOf)-BigInt(b.start)>=600000000000n||BigInt(b.start)<BigInt(q.sessionOpen)+900000000000n||
             BigInt(b.available)>BigInt(z.asOf)||BigInt(b.start)+300000000000n>BigInt(b.available)||
             !(b.low>0&&b.low<=b.close&&b.close<=b.high))throw Error('Invalid completed bar');
           seen.set(b.start,fingerprint);bars.push({...b,at:z.asOf,upper:q.orbHigh,lower:q.orbLow});
           const a=study({id:z.asOf,close:b.close,high:q.orbHigh,low:q.orbLow,move:q.expectedMoveIv,call:z.callWall,put:z.putWall,net:z.net,flow:null,flip:z.nearestZeroGamma});
           confirmed.push([clock(b.available).slice(-8),fmt(b.close),fmt(q.orbLow)+' – '+fmt(q.orbHigh),a.side??'Inside',fmt(a.room),fmt(a.stop.midpoint),a.side?fmt(a.target2R):'—']);
         }
         main.append(el('h3','Completed 5-minute spot candles · paper only'),el('small','First available observation per bar. A close beyond the range is an observation, not an order.'));
         table(main,['Available IST','Close','Frozen ORB','Side','Wall room','Mid stop','2R reference'],confirmed.reverse());
         const trials=orbOutcomes(bars);
         main.append(el('hr'),el('h3','ORB outcomes · underlying only'),el('small','First close outside, re-arm inside. One open observation. Later candles only. Midpoint stop and 2R target. Touches are not fills. No premium P&L.'));
         table(main,['Entry IST','Side','Close','Stop','Target','Outcome','Known IST'],trials.map(t=>[clock(t.at).slice(-8),t.side,fmt(t.entry),fmt(t.stop),fmt(t.target),t.state,t.end?clock(t.end).slice(-8):'—']));
         main.append(el('h3','Structure and traps · completed bars'),el('small','A retest touches the broken boundary and closes outside. A failure closes back through it. BOS and CHoCH use a close beyond the preceding bar after a two-bar trend.'));
         const lastBar=bars.at(-1)!;
         const prior=[...history].reverse().find(x=>BigInt(x.levels.asOf)<=BigInt(lastBar.start)&&BigInt(x.metrics.validUntil)>=BigInt(lastBar.start));
         const prefix=history.filter(x=>BigInt(x.levels.asOf)<=BigInt(lastBar.at)).slice(-3);
         const scores=scoreInputs(prefix);
         // A futures print must never be compared to a spot or premium price.
         const pg=prior?.metrics.depthGroup,tape=proof.tape;
         const startBook=pg&&prior&&prior.metrics.sequence?.domain===m.sequence?.domain?
           synchronizedDepth(pg.lines,pg.clock,prior.metrics.options).books.find(b=>b.key===m.futureKey):undefined;
         const endBook=joined?.books.find(b=>b.key===m.futureKey);
         const match=startBook&&endBook&&tape?.count&&prior&&startBook.epoch===endBook.epoch&&
           startBook.dataset===endBook.dataset&&startBook.received===lastBar.start&&endBook.received===lastBar.at&&
           evidence?.tape?.start===lastBar.start&&lastBar.at===r.asOf;
         let pressure:Parameters<typeof setupChecks>[1]={};
         if(match){
           const [bid,bq]=startBook.bids[0],[ask,aq]=startBook.asks[0],tick=tape.tick;
           const below=[...tape.levels].some(([k,t])=>k<Math.round(bid/tick)&&t.sell>0);
           const above=[...tape.levels].some(([k,t])=>k>Math.round(ask/tick)&&t.buy>0);
           const buy=tape.levels.get(Math.round(ask/tick))?.buy??0,sell=tape.levels.get(Math.round(bid/tick))?.sell??0;
           pressure={flow:tape.delta,volumeChange:tape.volumeChange,net:v.net,previousNet:prior.levels.net,
             sweep:below&&!above&&tape.final>bid?'bid':above&&!below&&tape.final<ask?'ask':null,
             consumed:buy>=aq&&endBook.asks[0][0]>ask?'ask':sell>=bq&&endBook.bids[0][0]<bid?'bid':undefined};
         }
         const checks=setupChecks(bars,{...pressure,call:prior?.levels.callWall,put:prior?.levels.putWall,zero:prior?.levels.nearestZeroGamma,
           score:scores.length>1?gammaGexScore(scores.slice(-2))?.total:undefined,priorScore:scores.length>2?gammaGexScore(scores.slice(0,2))?.total:undefined});
         main.append(el('h3','Twelve research setups · last completed bar'),el('small','Directional observations only. Sweep and expansion need classified evidence at that bar.'));
         table(main,['Setup','Observation','Condition'],checks.map(x=>[x.name,x.available?x.side??'No match':'Unavailable',x.rule]));
         table(main,['Known IST','Opening range','Structure','Close break'],rangeSequence(bars).reverse().map(b=>[clock(b.at).slice(-8),b.state,b.structure,b.shift]));
       }else main.append(el('div','No completed post-range candle supplied.','warn'));
       for(const {metrics:q,levels:z} of history){
         if(q.orbHigh==null||q.orbLow==null||!q.sessionOpen||BigInt(z.asOf)<BigInt(q.sessionOpen)+1200000000000n)continue;
         const a=study({id:z.asOf,close:z.spot,high:q.orbHigh,low:q.orbLow,move:q.expectedMoveIv,call:z.callWall,put:z.putWall,net:z.net,flow:null,flip:z.nearestZeroGamma,
           volumeNet:chosen.length===dates.length?q.positionModes?.oiPlusVolume.exposure?.net:undefined});
         if(a.side)cases.push([clock(a.id).slice(-8),a.side,fmt(z.spot),fmt(a.room),fmt(a.used),fmt(a.stop.midpoint),fmt(a.stop.opposite),fmt(a.target2R),...a.fixed.map(f=>f.pass==null?'—':f.pass?'Y':'N'),a.variants.map(f=>f.pass==null?'·':f.pass?'Y':'N').join(' ')]);
       }
       main.append(el('p','A range · B flow · C OI room · D negative γ · E flip · F γ + flow · G + score · H + execution · I volume · J reversed · K unsigned room · L range under 60% and 2R room. Dots indicate missing evidence.'));
       table(main,['IST','Side','Spot','Room','ORB %','Mid stop','Far stop','2R','80','100','A → L'],cases.reverse());return;
     }
     function advanced(o:Snapshot['metrics']['options'][number]){
       const g=priceOption(v.spot,o.strike,o.iv,Number(BigInt(o.settlement)-BigInt(v.asOf))/31536000e9,o.right,m.modelInputs.rate,m.modelInputs.dividend);
       const mid=o.bid!==null&&o.ask!==null?(o.bid+o.ask)/2:null;
       return [fmt(g.rho),g.volga.toPrecision(3),g.speed.toPrecision(3),g.vanna.toPrecision(4),g.charm.toPrecision(4),fmt(g.price),fmt(mid===null?null:mid-g.price),cr(g.delta*o.units*v.spot)];
     }
     if(page==='strikes'){table(main,['ID','Expiry','Strike','Right','Lot','Bid','Ask','Spread','OI units','Δ','Γ','θ/day','ν/pp','ρ/pp','Volga/pp²','Speed','Vanna / IV','Charm / day','Model ₹','Mid − model','DEX · OI'],
       now.metrics.options.map(o=>[o.key,o.expiry,fmt(o.strike),o.right,fmt(o.lot),fmt(o.bid),fmt(o.ask),fmt(o.ask&&o.bid?o.ask-o.bid:null),fmt(o.units),fmt(o.delta),o.gamma.toPrecision(4),fmt(o.theta),fmt(o.vega),...advanced(o)]));return;}
     {
     const chartTools=el('nav'),chart=retainedChart??el('div');main.append(chartTools,chart);
     chartTools.append(el('b','UNDERLYING · IST'),select('Timeframe',['1m','3m','5m','15m','30m','60m'],tf+'m',x=>{tf=parseInt(x);render();}),
       select('Range',['30 min','60 min','Session'],range,x=>{range=x;render();}),
       select('Exposure',['Net','Call','Put','Unsigned'],mode,x=>{mode=x as Mode;render();}),btn(fit?'All strikes':'Fit day',()=>{fit=!fit;render();}));
     if(focus!==null)chartTools.append(btn('Clear strike',()=>{focus=null;render();}));
     for(const name of ['Walls','Zero γ','ORB','EM','Max pain'])chartTools.append(btn(name,()=>{if(layers.has(name))layers.delete(name);else layers.add(name);render();},layers.has(name)));
     const id=serial;
     if(page==='board'){
       const ranked=v.expiries.flatMap(e=>e.strikes.map(s=>({expiry:e.expiry,strike:s.strike,net:s.CE+s.PE}))).sort((a,b)=>b.net-a.net);
       const {plus,minus}=extremes(ranked);
       const extreme=ranked.slice().sort((a,b)=>Math.abs(b.net)-Math.abs(a.net));
       const stat=(name:string,a:typeof ranked[number]|undefined)=>card(name,a?cr(a.net):'—',a?fmt(a.strike)+' · '+a.expiry:'No matching exposure');
       const totals=el('div','','cards');
       totals.append(card('Selected net',cr(v.net),cr(v.gross)+' gross'),stat('Largest positive',plus??undefined),stat('Largest negative',minus??undefined),
         stat('Strongest absolute',extreme[0]),card('Expiry concentration',fmt(100*v.expiries.reduce((s,e)=>s+(e.gross/v.gross)**2,0))+'%','Gross-share HHI'));
       if(signed)main.append(totals);
       const prior=history.at(-2),older=history.at(-3);
       const rate=(x:Snapshot,y:Snapshot)=>(y.levels.net-x.levels.net)*60e9/Number(BigInt(y.levels.asOf)-BigInt(x.levels.asOf));
       const velocity=prior?rate(prior,now):null;
       const acceleration=prior&&older?2*(rate(prior,now)-rate(older,prior))*60e9/Number(BigInt(v.asOf)-BigInt(older.levels.asOf)):null;
       if(signed)main.append(el('small','Net γ / min '+cr(velocity)+' · Acceleration / min² '+cr(acceleration)+' · Sensitivity under CE+ PE−. No dealer inventory observed.'));

       const top=el('nav');top.append(el('small','Top |net| · select strike'));
       if(signed)for(const a of extreme.slice(0,5))top.append(btn(fmt(a.strike)+' · '+a.expiry,()=>showStrike(a.strike,a.expiry)));
       const scale=select('Board zoom',['75%','100%','125%','150%'],zoom+'%',v=>{zoom=parseInt(v);chart.style.fontSize=zoom+'%';chart.style.setProperty('--board-size',12*zoom/100+'px');});
       chart.style.setProperty('--board-size',12*zoom/100+'px');chartTools.append(scale);
       if(signed)main.append(top);
     }
     chart.className='underlying';const model=edgeModel(history,page as View,mode,plus,tf,fit,layers,focus,Math.max(300,Math.min(680,root.clientHeight-(page==='combined'?540:260))),anchors);
     if(mount&&retainedChart===chart)mount.setModel(model);
     else void mountEdge(chart,model,x=>showStrike(x.strike,x.expiry),target=>{
       const targetIndex=asOfIndex(times,target);
       if(targetIndex>=0){playing=false;seek(targetIndex);}
     }).then(a=>{if(id===serial){mount=a;retainedChart=chart;retainedView=page;}else a?.destroy();}).catch(e=>{if(id===serial)block(String(e));});
     }
     main.append(el('small',(projected&&index-start===511?'512 most recent samples · ':'')+'Spot samples grouped by time · modeled exposure · ₹ per 1% · independent premium scale'+(['combined','profiles','pane'].includes(page)?' · Hover GEX bars for 15/30/60m changes':'')+(focus?' · selected '+fmt(focus)+' · '+expiry:'')));
     if(page==='board'){
       table(main,['Expiry','Cycle','Time remaining','CE','PE','Net','Gross','Share','Zero γ','Max pain · OI','25Δ skew pp'],v.expiries.map((e,i)=>{
          const opt=now.metrics.options.find(o=>o.expiry===e.expiry)!;
          const mins=Number((BigInt(opt.settlement)-BigInt(v.asOf))/60000000000n);
          return [e.expiry,m.expiryKinds?.[e.expiry]??'Unclassified',Math.floor(mins/1440)+'d '+Math.floor(mins/60)%24+'h '+mins%60+'m',
        cr(e.strikes.reduce((s,a)=>s+a.CE,0)),cr(e.strikes.reduce((s,a)=>s+a.PE,0)),cr(e.net),cr(e.gross),fmt(e.gross/v.gross*100)+'%',
        signed?e.flips.map(fmt).join(' / ')||'None':'—',primary.expiries[i].maxPain.levels.map(fmt).join(' / '),fmt(e.skew25d==null?null:e.skew25d*100)];}));
       const prev=history.at(-2);
       const dt=prev?Number(BigInt(v.asOf)-BigInt(prev.levels.asOf))/60e9:0;
       main.append(el('h3','Participation · OI and volume in underlying units'));
       table(main,['Expiry','CE OI','PE OI','PCR','CE OI wall','PE OI wall','Δ OI/min','Volume','Δ Vol/min','CE γ wall','PE γ wall','Gross change'],v.expiries.map(e=>{
         const part=(x:Snapshot)=>participation(x.metrics.options.filter(o=>o.expiry===e.expiry),x.levels.spot,x.metrics.volumeMode);
         const a=part(now),old=prev?.levels.expiries.find(x=>x.expiry===e.expiry),b=prev&&old?part(prev):null;
         const change=b&&a.traded!=null&&b.traded!=null&&a.traded>=b.traded?(a.traded-b.traded)/dt:null;
         return [e.expiry,fmt(a.CE),fmt(a.PE),fmt(a.pcr),fmt(a.call),fmt(a.put),fmt(b?(a.CE+a.PE-b.CE-b.PE)/dt:null),
           fmt(a.traded),fmt(change),fmt(e.callWall),fmt(e.putWall),cr(old?e.gross-old.gross:null)];
       }));
       const part=participation(now.metrics.options,v.spot,m.volumeMode);
       const wall=(side:'CE'|'PE',k:number|null)=>{
         const prior=side==='CE'?prev?.levels.callWall:prev?.levels.putWall;
         const value=prior!=null?prev?.levels.strikes.find(x=>x.strike===prior)?.[side]:undefined;
         const current=v.strikes.find(x=>x.strike===prior)?.[side];
         return [side,fmt(k),fmt(k==null?null:k-v.spot),fmt(k!=null&&prior!=null?k-prior:null),
           fmt(value&&current!==undefined?100*(Math.abs(current/value)-1):null)];
       };
       table(main,['Wall','Strike','Strike − spot','Migration','Strength change at prior strike %'],[wall('CE',v.callWall),wall('PE',v.putWall)]);
       const rankedStrikes=v.strikes.slice().sort((a,b)=>(b.CE-b.PE)-(a.CE-a.PE));
       table(main,['Strike','CE OI','PE OI','PCR','Gross γ share %','Expiries','Opposing net signs'],rankedStrikes.map(a=>{
         const oi=part.by.get(a.strike)!;
         const nets=v.expiries.flatMap(e=>e.strikes.filter(r=>r.strike===a.strike).map(r=>r.CE+r.PE));
         return [fmt(a.strike),fmt(oi.CE),fmt(oi.PE),fmt(oi.CE?oi.PE/oi.CE:null),fmt(100*(a.CE-a.PE)/v.gross),
           String(nets.length),signed?nets.some(x=>x>0)&&nets.some(x=>x<0)?'Yes':'No':'—'];
       }));
     }else{
       const map={ 'Net GEX':(s:Snapshot)=>s.levels.net,'Gross GEX':(s:Snapshot)=>s.levels.gross,
        'Δγ/min':(s:Snapshot)=>s.metrics.gexPerMinute,'Delta proxy':(s:Snapshot)=>s.metrics.flowProxy,'OI change':(s:Snapshot)=>s.metrics.oiChangeUnits,
        'IV drift':(s:Snapshot)=>s.metrics.driftVolPoints};
       main.append(el('hr'),select('Options history',Object.keys(map),flow,x=>{flow=x;render();}),el('small','   Changes and flow use full OI universe · proxy only'),
         spark(history.map(map[flow as keyof typeof map]),flow));
     }
   }catch(e){block(e instanceof Error?e.message:'Snapshot unavailable');}
 }
 const timer=window.setInterval(()=>{
   if(freshUntil&&Date.now()>=freshUntil){freshUntil=0;showMode();}
   if(!rows.length||showOrb&&page==='combined')return;
   if(playing&&!job){if(index+1<rows.length&&(!linked||BigInt(rows[index+1].asOf)<=BigInt(cursor()?.last??'0')))seek(index+1);else{playing=false;render();}}
   else if(linked&&(cursor()?.stamp??'')!==stamp)render();
 },250);
 render();
 if(startLive&&orbDesk)reload?.();
}
function table(host:HTMLElement,keys:string[],data:string[][]){
 const t=el('table','','board'),h=t.createTHead().insertRow();
 for(const k of keys)h.append(el('th',k));
 const body=t.createTBody();
 for(const row of data){const tr=body.insertRow();for(const val of row)tr.insertCell().textContent=val;}
 host.append(t);
}
function scoreInputs(history:Snapshot[]){
 return history.map(({levels,metrics})=>({spot:levels.spot,options:metrics.options.map(o=>({key:o.key,strike:o.strike,right:o.right,iv:o.iv,delta:o.delta,gamma:o.gamma,theta:o.theta,vega:o.vega,units:o.units,lot:o.lot})),volume:metrics.volumeMode}));
}
function momentum(host:HTMLElement,history:Snapshot[],date:string){
 const input=history.map(({levels,metrics})=>({spot:levels.spot,options:metrics.options.filter(o=>o.expiry===date),volume:metrics.volumeMode}));
 const score=gammaGexScore(input);
 host.append(el('h3','GammaGEX-compatible calculation · '+(score?fmt(score.total)+' / 100':'UNAVAILABLE')),
  el('div','Formula-compatible reconstruction from local chain inputs. It needs a complete snapshot and a declared volume unit policy. A preceding snapshot refines its trend and skew inputs. Volume is a directional proxy, not confirmed buy/sell flow. Score is research only.','warn'));
 if(!score){host.append(el('p','Need a selected-expiry snapshot with whole-contract OI and volume values. A predecessor refines trend and skew. Missing, reset or non-contract-normalizable volume remains unavailable.'));return;}
 const labels=['GEX regime','Delta-weighted volume','Gamma squeeze','Vanna / charm','IV skew'];
 table(host,['Input','Weight','Score','Contribution'],labels.map((name,i)=>[name,[30,25,20,15,10][i]+'%',fmt(score.values[i]),fmt(score.contributions[i])]));
 host.append(el('p','Source behavior thresholds: '+score.direction+' at '+fmt(score.total)+' / 100 · confidence '+fmt(score.confidence*100)+'% · squeeze '+score.diagnostics.squeeze+' · legacy cumulative γ zero '+fmt(score.diagnostics.zeroGamma)+' · skew change '+fmt(score.diagnostics.skewChange)+'. This diagnostic differs from the repriced sweep Zero γ on the map.'));
 const historyScore=history.map((_,i)=>gammaGexScore(i?[input[i-1],input[i]]:[input[0]])?.total??null);
 const [first,previous,current]=historyScore.slice(-3);
 const last=historyScore.at(-1),prior=historyScore.at(-2);
 const delta=prior==null||last==null?null:last-prior;
 const dt=(i:number)=>Number(BigInt(history.at(i)!.levels.asOf)-BigInt(history.at(i-1)!.levels.asOf))/60e9;
 const accel=first==null||previous==null||current==null?null:2*((current-previous)/dt(-1)-(previous-first)/dt(-2))/(dt(-1)+dt(-2));
 const move=history.length>1?history.at(-1)!.levels.spot-history.at(-2)!.levels.spot:null;
 host.append(el('small','EXPERIMENTAL · Previous '+fmt(prior)+' · Change '+fmt(delta)+' · Acceleration '+fmt(accel)+' points/min² · Strength '+fmt(100*score.strength)+'% · '+(move===null||delta===null||!move||!delta?'No directional comparison':move*delta<0?'Score and price diverge':'Score and price move together')+' · Probability unavailable'));
 host.append(spark(historyScore,'GammaGEX-compatible score history'));
}

