import type {Model} from './gex-native.ts';
import {type DepthBook,depthStats,premiumLadder,paperGates} from './gex-cockpit-model.ts';
import {matchFlowReview,type FlowFile,canNotify,pressureTrail,atCursor,balance,bookPressure,clockChange,durations,events,shockPrice,type scenario} from './gex-one.ts';

export type FrameDepth={book:DepthBook;at:number;symbol:string;key:string;opening?:number;gap:boolean;
 flow?:{cvd:number;unknown:number;volume:number};tape:{at:number;price:number;side:string;qty:number}[]};
type Point=Model['history'][number];
type Result=ReturnType<typeof scenario>;
const fmt=(v?:number|null)=>v==null||!Number.isFinite(v)?'—':v.toLocaleString('en-US',{maximumFractionDigits:2});
const sign=(v?:number|null)=>(v!=null&&v>0?'+':'')+fmt(v);
const time=(at:number)=>new Date(at+19800000).toISOString().slice(11,19);
const write=(el:HTMLElement,s:string)=>{if(el.textContent!==s)el.textContent=s;};
function node<K extends keyof HTMLElementTagNameMap>(p:HTMLElement,k:K,text='',cls=''){
 const el=document.createElement(k);el.className=cls;el.textContent=text;p.append(el);return el;
}
function button(p:HTMLElement,label:string,action:()=>void){
 const el=node(p,'button',label);el.type='button';el.onclick=action;return el;
}
function input(p:HTMLElement,label:string,type='number',value='0'){
 const el=node(p,'input');el.ariaLabel=el.title=label;el.type=type;el.value=value;return el;
}
type PremiumLeg={key:string;bid?:number;ask?:number;depth?:DepthBook;received?:number;last?:number|null;full?:boolean;lastTrades?:import("../../backend/gex-mcx.ts").LatestTrade[];trades?:{id:string;at:number;price:number;qty:number}[]};
export type PremiumView={symbol:string;expiry:string;strike:number;at:number;CE?:PremiumLeg;PE?:PremiumLeg;
 manual:boolean;busy:boolean;note:string};
type Evidence={checks:ReturnType<typeof paperGates>;reasons:string[];room:number|null;risk:number|null};
export function oneDesk(strip:HTMLElement,second:HTMLElement,tools:HTMLElement,choose:(at?:number)=>void,redraw:()=>void,readBooks:()=>void,expiry:HTMLSelectElement,mode:HTMLSelectElement,report:typeof import('./gex-native.ts').summaryInput){
 const app=document.getElementById('app')!;
 const top=node(document.body,'div','','one-top');
 document.getElementById('india-nav')!.before(top);
 const control=document.querySelector<HTMLElement>('.one-head')!;
 const replay=node(top,'div','','one-play'),cards=node(top,'div','','one-cards');
 function fold(label:string,target:HTMLElement,key:string,initial=false){
   let closed=initial;
   try{closed=(localStorage.getItem(key)??String(initial))==='true';}catch{}
   const b=button(control,label,()=>{
     closed=!closed;apply();try{localStorage.setItem(key,String(closed));}catch{}
     window.dispatchEvent(new Event('resize'));
   });
   control.querySelector('.one-caption')!.before(b);
   function apply(){
     target.classList.toggle('one-folded',closed);
     b.textContent=label+(closed?' +':' −');b.ariaExpanded=String(!closed);
     b.title=(closed?'Show ':'Hide ')+label.toLowerCase()+' controls';
     if(target===second)document.body.style.setProperty('--one-adjust',closed?'-30px':'0px');
   }
   apply();return b;
 }
 const toggles=[fold('Replay',replay,'one-play-fold'),fold('Summary',cards,'one-card-fold'),fold('Layers',second,'one-layers-fold',innerHeight<830)];
 second.classList.add('one-layers');
 const badge=node(replay,'strong','Chart linked');
 badge.title='Review only the selected instrument. The outer synthetic replay stays separate.';
 const play=button(replay,'▶ Play',()=>startPlay());
 play.title='Play retained GEX observations, or recorded depth when no GEX history is available';
 const reportTime=node(replay,'span'),depthTime=node(replay,'span');
 reportTime.title='Selected option-chain observation in IST';depthTime.title='Visible book receipt in IST';
 const mark=button(replay,'☆ Bookmark',()=>bookmark());
 mark.title='Save this observation until the instrument changes or the page closes';
 const saved=node(replay,'select');saved.title=saved.ariaLabel='Jump to a saved observation';saved.hidden=true;
 expiry.title='Chart expiry for strikes, overlays and checks';
 const scope=node(replay,'select');scope.ariaLabel='Summary expiry group';scope.title='Exposure summary only. Chart and paper checks keep their selected expiry.';
 for(const name of ['Chart expiry','All expiries','Nearest expiry','Weekly','Monthly','Select expiries'])scope.add(new Option(name));
 const custom=node(replay,'select');custom.multiple=true;custom.size=2;custom.hidden=true;custom.ariaLabel=custom.title='Select dates for summary with Ctrl or Shift';
 const oi=button(replay,'OI',()=>weight(false)),plus=button(replay,'OI + Volume',()=>weight(true));
 oi.title='Use open interest only';plus.title='Research summary only. Requires matched volume units and timestamps. Volume is not open positions.';
 const signed=button(replay,'Signed',()=>setMode('Net')),gross=button(replay,'Unsigned',()=>setMode('Unsigned'));
 signed.title='Net GEX with assumed positive calls and negative puts';gross.title='Gross GEX without cancelling calls against puts';
 function setMode(value:string){mode.value=value;mode.dispatchEvent(new Event('change'));render(true);}
 const cells=['ORB status','Futures','Net GEX / 1% move','Nearest zero γ','Chain health'].map(label=>{
   const cell=node(cards,'div');return {cell,label:node(cell,'small',label),value:node(cell,'b','—'),hint:node(cell,'span','Waiting for data')};
 });
 function card(i:number,value:string,hint:string){
   const c=cells[i]!;write(c.value,value);write(c.hint,hint);c.cell.title=c.label.textContent+' · '+value+' · '+hint;
 }
 const summary=node(strip,'div','','one-summary'),headline=node(summary,'strong'),net=node(summary,'b'),location=node(summary,'span'),pressure=node(summary,'span');
 const moments=node(document.body,'div','','one-moments');moments.popover='auto';
 const eventsMenu=button(replay,'Moments',()=>moments.togglePopover());
 eventsMenu.title='Review significant changes in this instrument’s GEX history';
 const jumps=node(moments,'div'),seek=input(moments,'Observation replay','range');
 eventsMenu.disabled=true;seek.disabled=true;seek.min='0';seek.step='1';seek.max='0';
 const latest=button(moments,'Latest',()=>{stopPlay();pin();document.querySelector<HTMLButtonElement>('#one-depth-seek + button')?.click();});
 latest.title='Return to the newest available observations';replay.insertBefore(seek,reportTime);replay.insertBefore(latest,mark);
 replay.insertBefore(eventsMenu,mark);
 const rail=node(strip,'aside','','one-guide'),level=node(rail,'section');
 const title=node(level,'strong','Decision guide'),condition=node(level,'div'),levels=node(level,'div','','one-levels');
 rail.setAttribute('aria-label','Decision guide');
 const proof=node(level,'small');
 const gates=node(rail,'details','','one-checks'),gateTitle=node(gates,'summary','Eight paper checks · BLOCKED');
 const gateList=node(gates,'div'),gateHint=node(gates,'small');
 const compass=node(rail,'section');
 node(compass,'strong','Market compass');
 const axis=node(compass,'canvas'),axes=node(compass,'small');
 const sim=node(rail,'section'),caption=node(sim,'strong','If price moves'),move=input(sim,'Price move in points','range');
 const values=node(sim,'div','','one-values');
 const price=input(values,'Scenario price'),vol=input(values,'IV shift in percentage points'),elapsed=input(values,'Elapsed minutes');
 vol.step='0.25';elapsed.min='0';
 const controls=node(sim,'div','','one-values');
 const reset=button(controls,'Reset',()=>{anchor=undefined;clearScenario();render(true);});
 const overlay=button(controls,'Show on chart',()=>{project=!project;overlay.ariaPressed=String(project);redraw();});
 const answer=node(sim,'output');
 const clock=node(rail,'section');node(clock,'strong','Charm & Vanna');
 const clockText=node(clock,'div'),clockHint=node(clock,'small');
 const audit=node(rail,'details');node(audit,'summary','Source, gates & risk');
 const details=node(audit,'div');
 const lower=node(strip,'div','','one-lower'),canvas=node(lower,'canvas'),labels=node(lower,'div'),flow=node(labels,'div'),change=node(labels,'div'),state=node(labels,'div');
 const tape=node(strip,'div','','one-book'),bookText=node(tape,'div'),prints=node(tape,'div');
 const hide=button(tools,'Guide −',()=>{rail.hidden=!rail.hidden;if(!rail.hidden&&innerWidth<=560)visible=false;position();});
 const premium=node(strip,'aside','','one-premium');
 premium.setAttribute('aria-label','Premium tape and depth');
 const head=node(premium,'header');
 node(head,'strong','Premium');
 let side:'CE'|'PE'='CE',visible:boolean|undefined,quotes:PremiumView|undefined,evidence:Evidence|undefined;
 let previousPremium='',previousGates='',sourceIssue='';
 const ce=button(head,'CE',()=>{side='CE';renderPanels();});
 const pe=button(head,'PE',()=>{side='PE';renderPanels();});
 const closePremium=button(head,'−',()=>{visible=false;position();premiumToggle.focus();});
 closePremium.ariaLabel=closePremium.title='Collapse premium tape and depth';
 const instrument=node(premium,'small','','one-instrument');
 const contract=node(premium,'small'),action=button(premium,'Read CE / PE depth',readBooks);
 action.title='Request the selected future and both option books once. No subscription change.';
 const content=node(premium,'div');
 const premiumToggle=button(tools,'Premium +',()=>{visible=premium.hidden;if(visible&&innerWidth<=560)rail.hidden=true;position();});
 premiumToggle.title='Show or hide CE / PE premium tape and depth';
 hide.title='Show or hide the decision guide and eight paper checks';
 tools.prepend(premiumToggle,hide);
 const pair=node(summary,'div','','one-pair');
 pair.setAttribute('role','group');pair.ariaLabel='Option depth and premium tape';
 headline.after(pair);
 function shortcut(name:'CE'|'PE'){
   const el=button(pair,name,()=>{
     side=name;visible=true;
     if(innerWidth<=560)rail.hidden=true;
     position();renderPanels();premium.scrollTop=0;
   });
   el.title='Show '+name+' premium. Depth counts are bid × ask levels. Prints are reported trades only.';
   return el;
 }
 const call=shortcut('CE'),put=shortcut('PE');
 const wide=matchMedia('(min-width: 1300px)');
 wide.addEventListener('change',position);
 function status(el:HTMLButtonElement,name:'CE'|'PE',leg:PremiumLeg|undefined,review:boolean){
   const depth=leg?.received?leg.depth:undefined,prints=leg?.trades?.length;
   const levels=depth?depth.bids.length+'×'+depth.asks.length:'No depth';
   const tape=prints===undefined?leg?.lastTrades?.length?'Last trades':'No tape':prints+(prints===1?' print':' prints');
   write(el,name+' · '+(review?'Review':levels+' · '+tape));
   el.classList.toggle('has-depth',!!depth);
   el.ariaPressed=String(!premium.hidden&&side===name);
 }
 const alerts=button(second,'γ alerts off',()=>{enabled=!enabled;live.textContent='';alerts.ariaPressed=String(enabled);alerts.textContent=enabled?'γ alerts on':'γ alerts off';});
 alerts.title='Visual price crossings · one minute cooldown · silent on inspection';
 let audible=false;
 const bell=button(second,'γ sound off',()=>{
   audible=!audible;bell.ariaPressed=String(audible);bell.textContent=audible?'γ sound on':'γ sound off';
 });
 bell.ariaPressed='false';
 bell.title='Optional local crossing chime. Enable γ alerts and the main Sounds switch. Silent during review.';
 net.className='one-old-net';
 const live=node(summary,'span');live.setAttribute('role','status');
 const bookToggle=button(second,'Book −',()=>{showBook=!showBook;position();});
 let showBook=true,enabled=false,active=false,expanded=false,held=false,project=false;
 const clocks=new WeakMap<Point,string>();
 let model:Model|undefined,locked:number|undefined,hoverTime:number|undefined,anchor:Point|undefined;
 let lastPoint:Point|undefined,lastDepth:FrameDepth|undefined,history:Point[]=[],list:ReturnType<typeof events>=[];
 let trailData=pressureTrail();
 let books:FrameDepth[]=[],result:Result|undefined,worker:Worker|undefined,job=0,delay=0,pointer=0,lastAlert=0;
 let lastIdentity='',lastChoice='',lastPaint='',serial=0;
 const depthAt=(t:number)=>{
   let i=books.length-1;while(i>=0&&books[i].at>t)i--;
   const d=books[i];
   return d&&t-d.at<=15000?d:undefined;
 };
 let volume=false,playing=0,projection:Worker|undefined,revision=0,requested='';
 const depthSeek=()=>document.querySelector<HTMLInputElement>('#one-depth-seek');
 function stopPlay(){clearInterval(playing);playing=0;write(play,'▶ Play');}
 function startPlay(){
   if(playing){stopPlay();return;}
   const gex=!seek.disabled&&history.length>1,track=gex?seek:depthSeek();
   if(!track||track.disabled)return;
   let i=track.valueAsNumber>=Number(track.max)?0:track.valueAsNumber;
   function step(){
     if(!track||track.disabled||!active||document.hidden||i>Number(track.max)){stopPlay();return;}
     if(gex)pin(history[i]?.at);
     else{track.value=String(i);track.dispatchEvent(new Event('input'));}
     if(i++>=Number(track.max))stopPlay();
   }
   write(play,'Ⅱ Pause');playing=window.setInterval(step,gex?900:350);step();
 }
 function clearChainMarks(){
   for(const option of Array.from(saved.options))if(option.value.startsWith('GEX '))option.remove();
   saved.hidden=saved.options.length<2;
 }
 function bookmark(){
   const depth=depthSeek(),gex=!seek.disabled&&history.length>0;
   const at=gex?history[seek.valueAsNumber]?.at:Number(depth?.dataset.stamp);
   if(!at)return;
   if(!saved.options.length)saved.add(new Option('Saved',''));
   const id=(gex?'GEX':'Depth')+' '+at;
   if(!Array.from(saved.options).some(o=>o.value===id))saved.add(new Option(id.split(' ')[0]+' '+time(at),id));
   if(saved.options.length>101)saved.remove(1);
   saved.hidden=false;
 }
 saved.onchange=()=>{
   stopPlay();const [type,stamp]=saved.value.split(' ');saved.selectedIndex=0;
   const at=Number(stamp);
   if(type==='GEX'&&!held&&history.some(p=>p.at===at&&p.source))pin(at);
   else if(type==='Depth')depthSeek()?.dispatchEvent(new CustomEvent('one-jump',{detail:at}));
   else write(live,'Observation no longer available');
 };
 function weight(on:boolean){volume=on;render(true);}
 scope.onchange=()=>{custom.hidden=scope.value!=='Select expiries';render(true);};
 custom.onchange=()=>render(true);
 function clocksOnly(){
   seek.hidden=seek.disabled;
   const track=depthSeek(),stamp=Number(track?.dataset.stamp);
   write(badge,!seek.disabled?'GEX linked':track&&!track.disabled?'Depth replay':'Chart linked');
   write(depthTime,'Depth '+(stamp?time(stamp)+' IST':'—'));
   play.disabled=mark.disabled=(seek.disabled||history.length<2)&&(!track||track.disabled);
 }
 const onDepth=()=>clocksOnly();
 function hint(e:Event){
   const el=e.target;
   if(!(el instanceof HTMLElement))return;
   const text=el.closest<HTMLElement>('[title]')?.title;
   if(!text||!el.closest('.one-top,.one-head,#one-more,.one-layers'))return;
   const rect=el.getBoundingClientRect();
   tip.textContent=text;tip.hidden=false;
   tip.style.top=Math.min(innerHeight-tip.offsetHeight-5,rect.bottom+5)+'px';
   tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-6,rect.left))+'px';
 }
 const tip=node(document.body,'div','','one-hint');tip.hidden=true;
 const unhint=()=>{tip.hidden=true;};
 for(const type of ['mouseover','focusin'])document.addEventListener(type,hint);
 for(const type of ['mouseout','focusout','pointerdown','keydown'])document.addEventListener(type,unhint);

 window.addEventListener('one-depth-clock',onDepth);
 function summaryRows(p:Point|undefined,d:FrameDepth|undefined,at:number,cut?:number){
   const r=p?.source,m=model;
   clocksOnly();
   if(d&&!seek.disabled)write(depthTime,'Depth '+time(d.at)+' IST');
   write(reportTime,'Report '+(p?time(p.at)+' IST':'—'));
   const unsigned=mode.value==='Unsigned';
   signed.ariaPressed=String(mode.value==='Net');gross.ariaPressed=String(unsigned);
   write(cells[2]!.label,(unsigned?'Gross':'Net')+' GEX / 1% move');
   const input=r?report(r,cut??Date.now()):undefined;
   plus.disabled=!input?.volume;if(plus.disabled)volume=false;
   plus.title=plus.disabled?'Unavailable without verified volume units and fresh timestamps':'Research summary only. Volume is not open positions.';
   oi.ariaPressed=String(!volume);plus.ariaPressed=String(volume);
   scope.disabled=!input;custom.disabled=!input;
   if(!input){scope.selectedIndex=0;custom.hidden=true;}
   const dates=input?.levels.expiries.map(e=>e.expiry).sort()??[];
   if(custom.dataset.dates!==dates.join()){
     custom.dataset.dates=dates.join();custom.replaceChildren(...dates.map(x=>new Option(x,x)));
   }
   for(const opt of Array.from(scope.options).slice(3,5))opt.disabled=!dates.some(x=>input?.kinds?.[x]?.toLowerCase()===opt.value.toLowerCase());
   if(!p||!r||!m||!r.levels||held){
     if(!history.length||held){seek.disabled=true;eventsMenu.disabled=true;}
     revision++;requested='';
     cells[2]!.value.style.color='';card(0,'Waiting','Paper checks blocked');card(1,'—','No matching future');card(2,'—','No valid chain');
     card(3,'—','Awaiting signed GEX');card(4,'Unavailable',depthSeek()?'Depth only':'Waiting for data');return;
   }
   const range=cut===undefined?m.range:p.range;
   card(0,range?.context?.state??(range?'Range set':'Unconfirmed'),cut===undefined?evidence?.checks.state??'BLOCKED':'Historical review');
   card(1,fmt(input?input.future:r.price),input?'Basis '+sign(input.basis):'Fitted future · '+r.future);
   card(4,r.audit.length+' legs · '+r.expiry,fmt(100*r.coverage)+'% OI · '+time(r.received)+' IST');
   const group=scope.value,chosen=group==='Chart expiry'?[r.expiry]:group==='All expiries'?dates:group==='Nearest expiry'?dates.slice(0,1):
     group==='Select expiries'?Array.from(custom.selectedOptions,o=>o.value):dates.filter(x=>input?.kinds?.[x]?.toLowerCase()===group.toLowerCase());
   const key=[m.scope,p.at,chosen.join(),volume,unsigned,group].join('|');
   if(requested===key)return;
   requested=key;const token=++revision;
   const show=(v:number,z:number|null,n:number,hint:string)=>{
     card(2,fmt(v),hint);cells[2]!.value.style.color=v<0?'#d12a75':'#078979';
     card(3,fmt(z),n+' crossings · '+(z===null?'—':sign(z-p.price))+' · signed');
   };
   if(!volume&&group==='Chart expiry'){
     show(unsigned?p.gross:p.net,p.flip,p.roots.length,(unsigned?'Unsigned':r.levels.regime)+' · '+r.levels.units);return;
   }
   const empty=(why:string)=>{cells[2]!.value.style.color='';card(2,'—',why);card(3,'—',why);};
   if(!input||!chosen.length){empty('Select eligible dates');return;}
   empty('Calculating…');
   projection??=new Worker(new URL('./gex-selection.worker.ts',import.meta.url),{type:'module'});
   projection.onmessage=({data})=>{
     if(data.token!==revision||token!==revision)return;
     const result=data.results?.[0]?.levels;
     if(!result){empty('Projection unavailable');return;}
     show(unsigned?result.gross:result.net,result.nearestZeroGamma,result.flips.length,
       (volume?'Volume proxy':'OI')+' · '+chosen.length+' exp · summary only');
   };
   projection.onerror=()=>{if(token===revision)empty('Projection unavailable');};
   projection.postMessage({token,dates:chosen,plus:volume,source:[{key,levels:input.levels,options:input.options,volume:volume?input.volume:null}]});
 }
 function position(){
   const main=app.querySelector('main'),left=main?.querySelector('.pane.cvd');
   if(main&&rail.parentElement!==main)main.append(rail);
   if(main&&premium.parentElement!==main)main.append(premium);
   premium.hidden=!active||!(visible??wide.matches);
   call.ariaPressed=String(!premium.hidden&&side==='CE');
   put.ariaPressed=String(!premium.hidden&&side==='PE');
   main?.classList.toggle('one-premium-open',!premium.hidden);
   write(premiumToggle,premium.hidden?'Premium +':'Premium −');
   premiumToggle.ariaExpanded=String(!premium.hidden);hide.ariaExpanded=String(!rail.hidden);
   if(left&&tape.parentElement!==left)left.append(tape);
   if(main)main.classList.toggle('one-open',active&&!rail.hidden);
   rail.style.display=active&&!rail.hidden?'':'none';
   lower.hidden=!active||!expanded;tape.hidden=!active||!showBook;
   write(hide,rail.hidden?'Guide +':'Guide −');write(bookToggle,showBook?'Book −':'Book +');
   top.hidden=!active;for(const t of toggles)t.hidden=!active;
   if(!active){stopPlay();moments.hidePopover();}
   app.classList.toggle('one-mode',active);
   document.body.classList.toggle('one-active',active);
   lastPaint='';redraw();
 }
 function renderPanels(){
   const reviewing=(locked??hoverTime)!==undefined;
   const g=reviewing?undefined:evidence;
   const stamp=JSON.stringify([reviewing,sourceIssue,g?.checks,g?.reasons,g?.room,g?.risk]);
   if(stamp!==previousGates){
     previousGates=stamp;
     const state=reviewing?'REVIEW':g?.checks.state??'BLOCKED';
     write(gateTitle,'Eight paper checks · '+state);
     gateList.replaceChildren();
     // Keep unavailable checks distinct from a failed measurement.
     const rows=g?.checks.gates??paperGates({healthy:false,side:null,trap:false,room:false,flow:false,
       environment:false,contract:false,risk:false,history:false}).gates;
     rows.forEach(([label,ok],i)=>{
       const line=node(gateList,'div');node(line,'span',label);
       node(line,'b',ok?'Pass':g?'Hold':'—');
       if(!ok&&g)node(line,'small',g.reasons[i]);
     });
     write(gateHint,(g?'Wall room '+fmt(g.room)+' · OR midpoint distance '+fmt(g.risk)+' pts. ':
       reviewing?'Review only. ':sourceIssue?sourceIssue+' · ':'Waiting for a fresh matched chain. ')+'Premium risk and exit unverified. No paper entry.');
   }
   const q=reviewing?undefined:quotes,leg=q?.[side];
   status(call,'CE',q?.CE,reviewing);
   status(put,'PE',q?.PE,reviewing);
   const file=fileReview&&fileReview.at===locked?fileReview.file:undefined;
   const tapeLeg=side==='CE'?file?.ce:file?.pe;
   const key=JSON.stringify([side,reviewing,sourceIssue,q?.symbol,q?.expiry,q?.strike,q?.at,q?.note,q?.busy,q?.manual,
     leg?.key,leg?.bid,leg?.ask,leg?.trades,leg?.lastTrades,leg?.last,leg?.received,leg?.depth?.asks.slice(0,5),leg?.depth?.bids.slice(0,5),
     file?.through,tapeLeg?.key,tapeLeg?.recent]);
   if(key===previousPremium)return;
   previousPremium=key;
   ce.ariaPressed=String(side==='CE');pe.ariaPressed=String(side==='PE');
   action.hidden=!q?.manual;action.disabled=!!q?.busy;
   write(action,q?.busy?'Reading…':'Read CE / PE depth');
   content.replaceChildren();
   const id=file??q;
   write(contract,id?id.symbol+' · '+id.expiry+'\nK '+fmt(id.strike)+' '+side+' · '+(tapeLeg?.key??leg?.key??'Unlisted'):
     reviewing?'Historical review':sourceIssue||'Waiting for a matched option chain');
   node(content,'strong','Premium tape');
   if(tapeLeg?.recent.length){
     node(content,'small','ESTIMATED · matched file only');
     const grid=node(content,'div','','one-ladder');
     for(const x of ['IST','Price ₹','Qty'])node(grid,'small',x);
     for(const x of [...tapeLeg.recent].reverse()){
       node(grid,'span',time(x.at));node(grid,'span',fmt(x.price));
       node(grid,'span',(x.side==='buy'?'B ':x.side==='sell'?'S ':'? ')+fmt(x.qty));
     }
   }else if(leg?.trades){
     node(content,'small',leg.trades.length?'Reported prints · side unknown':'No prints in the reported window.');
     if(leg.trades.length){
       const grid=node(content,'div','','one-ladder');
       for(const x of ['IST','Price ₹','Qty'])node(grid,'small',x);
       for(const x of [...leg.trades].reverse()){
         node(grid,'span',time(x.at));node(grid,'span',fmt(x.price));node(grid,'span',fmt(x.qty));
       }
     }
   }else if(leg?.lastTrades?.length){
     node(content,'small','Dhan Full · latest trades sampled · gaps possible · side unknown');
     const grid=node(content,'div','','one-ladder');
     for(const x of ['IST','Price ₹','Last qty'])node(grid,'small',x);
     for(const x of [...leg.lastTrades].reverse()){
       node(grid,'span',time(x.at));node(grid,'span',fmt(x.price));node(grid,'span',fmt(x.quantity));
     }
   }else node(content,'small',file?'No attributed trades in this file.':reviewing?'No matched tape at this time.':
     'Live option tape unavailable. No matched option trades loaded. Use Check records for estimates.');
   node(content,'strong','Premium depth');
   if(q&&leg)node(content,'small','Chain bid / ask ₹ '+fmt(leg.bid)+' / '+fmt(leg.ask)+' · '+time(q.at)+' IST');
   if(q?.note)node(content,'small',q.note);
   if(!leg?.depth||!leg.received){
     node(content,'small',reviewing?'Live books hidden during review.':q?.busy?'Waiting for books…':q?.manual?'Read the selected CE and PE books on demand.':!q?'Depth needs a fresh underlying and matching option chain.':'No synchronized option book.');
     return;
   }
   // A quote's last-trade clock is not a print, quantity or aggressor side.
   if(leg.last!==undefined)node(content,'small','Last trade · '+(leg.last===null?'unavailable':
     new Date(leg.last).toLocaleString('en-GB',{timeZone:'Asia/Kolkata'})+' IST'));
   const levels=premiumLadder(leg.depth);
   node(content,'small','Received '+time(leg.received)+' IST · reported qty');
   for(const [name,rows] of [['Ask',levels.asks],['Bid',levels.bids]] as const){
     const grid=node(content,'div','','one-ladder');
     grid.dataset.side=name;
     for(const x of [name+' ₹','Qty','Σ'])node(grid,'small',x);
     if(!rows.length)node(grid,'span','—');
     for(const row of rows)for(const x of row)node(grid,'span',fmt(x));
   }
   const st=levels.reading;
   if(!st){node(content,'small','Two-sided depth unavailable.');return;}
   const metric=(name:string,v:string)=>{const line=node(content,'div','','one-metric');node(line,'span',name);node(line,'b',v);};
   metric('Microprice',st.micro.toFixed(4));metric('Spread',fmt(st.ask.touch-st.bid.touch));
   metric('LT · 25 bp',fmt(st.bid.weighted)+' / '+fmt(st.ask.weighted));
   metric('0–1%'+(st.nearComplete?'':' partial'),fmt(st.imbalance)+'%');
   metric('1–2.5%'+(st.complete?'':' partial'),fmt(st.bid.far)+' / '+fmt(st.ask.far));
 }
 function clearScenario(){
   clearTimeout(delay);job++;result=undefined;project=false;overlay.ariaPressed='false';
   vol.value=elapsed.value=move.value='0';answer.textContent='';price.value='';write(caption,'If price moves');
 }
 function run(exact=false){
   const p=anchor??lastPoint,m=model;
   if(!m||!p?.source||held||!lastPoint)return;
   anchor=p;
   const tick=(m.separateAxis?m.referenceTick:m.book.tick_size)??0;
   const diff=exact?price.valueAsNumber-p.price:move.valueAsNumber;
   const trial=shockPrice(p.price,diff,tick),minutes=elapsed.valueAsNumber,iv=vol.valueAsNumber;
   const id=++job;clearTimeout(delay);result=undefined;redraw();
   if(!trial||!Number.isFinite(minutes+iv)||minutes<0||minutes>=p.time*525600){write(answer,'Unavailable · price, IV or expiry');return;}
   price.value=String(trial);if(exact)move.value=String(trial-p.price);
   write(caption,'If price moves  '+sign(trial-p.price)+' pts');
   write(answer,'Repricing · '+time(p.at));
   delay=window.setTimeout(()=>{
     worker??=new Worker(new URL('./gex-scenario.worker.ts',import.meta.url),{type:'module'});
     worker.onmessage=({data}:{data:{id:number;result:Result|null}})=>{
       if(job!==data.id)return;
       const r=data.result;
       if(!r){write(answer,'Unavailable · IV or unresolved curve');return;}
       result=r;
       write(answer,time(p.at)+' · Net '+fmt(r.net)+' · Gross '+fmt(r.gross)+'\nZero γ '+(r.flip===null?'—':sign(r.flip-r.price))+' · Δ change '+sign(r.delta)+'\nCE '+fmt(r.ce)+' / PE '+fmt(r.pe)+' · K '+fmt(m.selected||p.profile.atm));
       answer.title='Modeled premiums · fixed OI · CE wall '+fmt(r.call)+' · PE wall '+fmt(r.put)+' · '+r.profile.length+' modeled strikes';
       redraw();
     };
     worker.onerror=()=>{if(id===job)write(answer,'Repricing unavailable');};
     worker.postMessage({id,args:[p.source,trial,minutes,iv,m.selected||p.profile.atm]});
   },85);
 }
 move.oninput=()=>run();price.onchange=()=>run(true);vol.onchange=elapsed.onchange=()=>run(true);
 let fileReview:ReturnType<typeof matchFlowReview>;
 function reviewFlow(file?:FlowFile){
   if(!file){if(fileReview)pin();return false;}
   if(!active||!expanded||held||!model)return false;
   const m=model;
   const match=matchFlowReview(file,{scope:m.scope,symbol:m.book.symbol,
     segment:m.book.exchange_segment==='MCX_COMM'?'MCX_COMM':m.row.levels!.segment,
     strike:m.selected||m.profile.atm},history);
   if(!match)return false;
   pin(match.at,match);return true;
 }
 function pin(at?:number,match?:typeof fileReview){
   fileReview=match;
   locked=at;hoverTime=undefined;anchor=undefined;clearScenario();choose(at);render(true);
 }
 seek.oninput=()=>{stopPlay();pin(history[seek.valueAsNumber]?.at);};
 function hover(at?:number){
   if(!active||!model||locked!==undefined)return;
   cancelAnimationFrame(pointer);
   pointer=requestAnimationFrame(()=>{
     if(locked!==undefined||!active||!model||held)return;
     const t=at!==undefined&&at<=model.asOf?Math.floor(at):undefined;
     if(t===hoverTime)return;
     if(t!==undefined&&hoverTime!==undefined&&atCursor(history,t)===atCursor(history,hoverTime)&&depthAt(t)===depthAt(hoverTime))return;
     hoverTime=t;choose(t);render();
   });
 }
 function capture(d?:FrameDepth){
   if(!d){trailData=pressureTrail();books=[];lastDepth=undefined;serial++;return;}
   const prev=books.at(-1);
   if(prev&&(prev.key!==d.key||prev.at>d.at)){books=[];trailData=pressureTrail();}
   let value:number|null=null;
   if(!d.gap)try{value=bookPressure(depthStats(d.book,25));}catch{/* Unknown pressure stays unavailable. */}
   trailData.push(d.at,value);
   if(books.at(-1)?.at===d.at)books.pop();
   books.push(d);
   while(books.length>3600||books[0].at<d.at-3600000)books.shift();
   serial++;
 }
 function drawCompass(p:Point,d:FrameDepth|undefined){
   const ctx=axis.getContext('2d')!;
   axis.width=460;axis.height=72;ctx.scale(2,2);
   ctx.strokeStyle='#93a9bb';ctx.beginPath();ctx.moveTo(6,18);ctx.lineTo(224,18);ctx.moveTo(115,1);ctx.lineTo(115,35);ctx.stroke();
   const x=balance(p),y=pressureAt(p,d);
   if(x!==null){
     ctx.fillStyle=x>=0?'#00976e':'#ce227e';
     if(y!==null){
       const trail=[30,15,5,0].map(n=>{
         const t=p.at-n*60000,q=n?atCursor(history,t):p;
         const b=q&&balance(q),v=q&&(n?trailData.get(t,q.at):y);
         return b==null||v==null?null:[115+b*1.09,18-v*.16];
       });
       ctx.beginPath();let start=true;
       for(const pair of trail){if(!pair){start=true;continue;}if(start)ctx.moveTo(pair[0],pair[1]);else ctx.lineTo(pair[0],pair[1]);start=false;}
       ctx.stroke();ctx.beginPath();ctx.arc(115+x*1.09,18-y*.16,4,0,Math.PI*2);ctx.fill();
     }else ctx.fillRect(113+x*1.09,9,4,18);
   }
   write(axes,'Net / gross '+sign(x)+'% · '+(y===null?'Book axis unavailable':'Near book '+sign(y)+'%'));
   axes.title='X · CE+ PE− model balance. Y · complete near-band resting imbalance within 15s, not trade direction or OFI. Trail 30, 15, 5 minutes where available.';
 }
 function pressureAt(p:Point,d?:FrameDepth){
   if(!d||Math.abs(d.at-p.at)>15000||!model?.book.expiry||model.separateAxis||d.gap)return null;
   try{return bookPressure(depthStats(d.book,25));}catch{return null;}
 }
 function bars(cards:HTMLElement,half:number,d:FrameDepth,stat:ReturnType<typeof depthStats>){
   const cells=cards.children;
   for(let i=0;i<3;i++){
     const target=cells[i]!,el=target.querySelector('canvas')??node(target as HTMLElement,'canvas');
     el.width=380;el.height=18;
     const ctx=el.getContext('2d')!;
     const colors=['#008c74','#c62a71'];
     if(!i){
       const trace=books.filter(q=>q.at<=d.at).slice(-90).map(q=>{try{return {...depthStats(q.book,half),at:q.at,gap:q.gap};}catch{return null;}});
       const max=Math.max(1,...trace.map(q=>q?Math.max(q.bid.weighted,q.ask.weighted):0));
       for(const side of ['bid','ask'] as const){
         ctx.strokeStyle=colors[side==='bid'?0:1];ctx.lineWidth=2;ctx.beginPath();
         let prior=0;
         trace.forEach((q,j)=>{if(!q){prior=0;return;}
           const x=380*j/Math.max(1,trace.length-1),y=16-14*q[side].weighted/max;
           if(q.gap||q.at-prior>15000)ctx.moveTo(x,y);else ctx.lineTo(x,y);ctx.fillStyle=ctx.strokeStyle;ctx.fillRect(x-2,y,4,3);prior=q.at;});
         ctx.stroke();
       }
     }else if(i===1?stat.nearComplete:stat.complete){
       const k=i===1?'near':'far',a=stat.bid[k],b=stat.ask[k];
       if(a+b>0){ctx.fillStyle=colors[1];ctx.fillRect(0,5,380,8);ctx.fillStyle=colors[0];ctx.fillRect(0,5,380*a/(a+b),8);}
     }
   }
 }
 function render(force=false){
   const m=model,cut=locked??hoverTime,at=cut??m?.asOf??Date.now();
   const p=m&&!held?atCursor(history,at):undefined,d=depthAt(cut??Date.now());
   strip.classList.toggle('one-review',cut!==undefined);
   renderPanels();
   summaryRows(p,d,at,cut);
   if(!force&&p===lastPoint&&d===lastDepth&&!m?.linked)return;
   lastPoint=p;lastDepth=d;serial++;
   latest.ariaPressed=String(cut===undefined);
   const shown=history.filter(q=>q.at<=at);
   seek.value=String(Math.max(0,shown.length-1));
   const f=d?.flow;
   const est=f&&f.volume>0;
   write(flow,(m?.book.side?'Option':m?.book.expiry?'Futures':'Underlying')+' · '+(est?'Est. CVD '+sign(f.cvd)+' · unknown '+fmt(f.unknown):'CVD unavailable')+' · bursts unverified');
   write(pressure,est?'Estimated flow only':'Trade direction unknown');
   write(bookText,m?.book.exchange_segment==='IDX_I'?'Index · no executable book':d?'Visible book   '+time(d.at)+' IST\nBid × qty         Ask × qty\n'+
     Array.from({length:Math.min(5,Math.max(d.book.bids.length,d.book.asks.length))},(_,i)=>{
       const side=(q?:[number,number])=>q?fmt(q[0])+' × '+fmt(q[1]):'—';
       return side(d.book.bids[i]).padEnd(18)+side(d.book.asks[i]);
     }).join('\n'):'Book unavailable');
   write(prints,d?.tape.length?'Estimated prints\n'+d.tape.map(x=>time(x.at)+'   '+fmt(x.price)+'  '+x.side+' '+fmt(x.qty)).join('\n'):'No estimated prints');
   if(!p||!m||!p.source){
     canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);lastPaint='';
     write(headline,held?'BLOCKED · Waiting for fresh data':'No chain at cursor');
     for(const el of [net,location,levels,proof,axes,clockText,clockHint,change,state,details])write(el,'—');
     write(title,'Decision guide · BLOCKED');
     write(condition,'Wait for matched prices and option quotes.');axis.width=460;
     anchor=undefined;clearScenario();
     for(const el of [move,price,vol,elapsed,overlay])el.disabled=true;
     return;
   }
   const r=p.source,l=r.levels!,b=balance(p),prev=shown.at(-2),vel=p.sample.velocity,old=prev?.sample.velocity;
   const accel=vel!=null&&old!=null&&prev&&p.at>prev.at?(vel-old)*60000/(p.at-prev.at):null;
   const dist=(v:number|null)=>v===null?'—':sign(v-p.price);
   const seconds=durations([...m.past,...shown],at);
   write(headline,(cut===undefined?evidence?.checks.state??'BLOCKED':'REVIEW')+'  ·  '+m.book.symbol+(m.separateAxis?(m.book.exchange_segment==='MCX_COMM'?' linked future ':' linked spot '):'  ')+fmt(p.price)+'   '+time(p.at)+' IST');
   write(net,'Net GEX  '+fmt(p.net)+'  ·  '+l.regime+'  '+sign(b)+'%');
   write(location,'To Zero γ  '+dist(p.flip)+'   /   CE wall  '+dist(p.call)+'   /   PE wall  '+dist(p.put));
   write(change,'Net γ/min '+sign(vel)+' · a '+sign(accel));

   state.title='Exposure and volume changes do not establish executed option flow';
   write(title,cut===undefined?'Decision guide · '+(evidence?.checks.state??'BLOCKED'):'Historical review · '+time(at));
   const range=cut===undefined?m.range:p.range;
   write(condition,m.separateAxis?'Separate price scales · paper guidance blocked':range?'OR '+fmt(range.lower)+' – '+fmt(range.upper)+' · '+(range.context?.state??'wait for close'):'Opening range unconfirmed');
   const priceRows=[['Major +',p.plus],['Major −',p.minus],['CE wall',p.call],['PE wall',p.put],['Zero γ',p.flip]] as const;
   levels.replaceChildren();
   for(const [label,v] of priceRows){
     const line=node(levels,'div');node(line,'span',label);node(line,'b',fmt(v));node(line,'span',dist(v));
     const info=v===null?undefined:p.profile.byStrike.get(v);
     line.title=label+' · '+r.expiry+' · '+time(p.at)+' IST · '+fmt(100*r.coverage)+'% OI · '+(info?'net '+fmt(info.Net):'roots '+(p.roots.map(fmt).join(', ')||'none in ±10%'));
   }
   const pair=p.profile.byStrike.get(m.selected||p.profile.atm);
   const quote=(q:NonNullable<typeof pair>['CE'])=>q?.quoted?fmt(q.bid)+' / '+fmt(q.ask):'—';
   write(proof,'K '+fmt(m.selected||p.profile.atm)+' · CE '+quote(pair?.CE)+' · PE '+quote(pair?.PE)+'\nDepth unverified · paper blocked');
   const matched=cut===undefined&&m.linked&&BigInt(m.linked.validUntil)>=BigInt(Date.now())*1000000n?
     m.linked.books.filter(x=>x.kind==='FUT'||x.expiry===r.expiry&&x.strike===(m.selected||p.profile.atm)):[];
   if(matched.length===3)write(proof,matched.map(x=>x.kind+' '+fmt(x.bids[0]?.[1])+' / '+fmt(x.asks[0]?.[1])).join(' · ')+' bid / ask qty · paper blocked');
   if(cut===undefined&&quotes?.manual&&quotes.CE?.depth&&quotes.PE?.depth)write(proof,
     'K '+fmt(quotes.strike)+' · CE / PE snapshot · execution unverified');
   proof.title='Confirm classified trades and synchronized futures, CE and PE size.';
   const span=at-(m.past[0]??history[0]).at;
   const share=(ms:number)=>seconds.covered?fmt(100*ms/seconds.covered)+'%':'—';
   const elapsedSession=d?.opening&&d.opening<at&&d.opening<=(m.past[0]??history[0]).at?at-d.opening:null;
   const historyText=(m.past.length?m.past.length+' older interval'+(m.past.length===1?'':'s')+' · ':'')+(m.trimmed?'History capped · ':'')+'Below zero '+share(seconds.negative)+' · negative regime '+share(seconds.regime)+' · covered '+fmt(seconds.covered/1000)+' / '+fmt(span/1000)+' s'+(elapsedSession?' · '+fmt(seconds.covered*100/elapsedSession)+'% of elapsed session':'');
   change.title='Acceleration per min² · '+historyText;
   const dv=p.sample.volumeChange;
   write(state,'CE / PE Δvol '+fmt(dv?.CE)+' / '+fmt(dv?.PE)+' · proxy '+sign(p.sample.flow)+' · fills —');
   state.title='Changes in cumulative volume and delta × volume only. Classified CE / PE executions unavailable.';
   if(fileReview&&fileReview.at===locked){
     const {file,marks}=fileReview;
     write(state,'FILE · EST CVD · CE '+sign(file.ce.delta)+' / PE '+sign(file.pe.delta)+' · '+marks.length+' burst starts');
     state.title='File only · '+file.reference+' · K '+fmt(file.strike)+' · unknown CE / PE '+fmt(file.ce.unknown)+' / '+fmt(file.pe.unknown);
   }
   write(details,[m.market+' · '+r.expiry+' · '+l.model,'Master '+l.master+' · generation '+m.book.epoch,
     time(p.at)+' IST · '+fmt(100*r.coverage)+'% OI · '+l.units,'CE+ / PE− assumed · missing pairs excluded',historyText,
     'Look for a completed break with confirmed trades. A close back inside invalidates that break.',
     'No verified execution, cost-adjusted premium risk, exit or historical edge. No paper entry.'].join('\n'));
   drawCompass(p,d);
   // orb20 supplies the active session window separately from the contract date.
   const closeAt=r.sessionClose??Date.parse(new Date(p.at+19800000).toISOString().slice(0,10)+'T'+r.clock+':00+05:30');
   const close=closeAt>p.at?clockChange(r,(closeAt-p.at)/60000):null;
   if(!clocks.has(p))clocks.set(p,[15,30,60].map(n=>n+'m '+sign(clockChange(r,n))).join('   ')+'\nIV −1 / +1 pp   '+sign(clockChange(r,0,-1))+' / '+sign(clockChange(r,0,1)));
   write(clockText,clocks.get(p)!);
   write(clockHint,'Δ × OI · '+(Number.isFinite(closeAt)?time(closeAt).slice(0,5):'close')+' '+sign(close)+' · expiry —');
   clockHint.title='Full repricing at fixed price. Expiry Greeks undefined. Uses the supplied session window. Close and settlement calendar not independently certified.';
   const tick=(m.separateAxis?m.referenceTick:m.book.tick_size)??0;
   for(const el of [move,price,vol,elapsed])el.disabled=!(tick>0);
   overlay.disabled=!!m.separateAxis||!(tick>0);
   overlay.title=m.separateAxis?'Linked reference and candle prices use separate scales':'Project on the candle price scale';
   if(!anchor){
     const width=Math.ceil(.02*p.price/(tick||1))*(tick||1);
     move.min=String(-width);move.max=String(width);move.step=price.step=String(tick||1);
     price.value=String(p.price);move.value='0';
     write(answer,'Price   /   IV pp   /   minutes\nFixed OI · K '+fmt(m.selected||p.profile.atm)+' · modeled only');
   }
 }
 function update(m:Model|undefined,frozen:boolean,q?:PremiumView,g?:Evidence,issue=''){
   if(!active)return;
   const priorState=evidence?.checks.state,priorReceipt=quotes?.CE?.received;
   quotes=q;evidence=g;sourceIssue=q?'':issue;
   if((rail.parentElement===strip||tape.parentElement===strip)&&app.querySelector('main'))position();
   const key=m?.scope??'',choice=key+'|'+m?.selected;
   const changed=key!==lastIdentity||m?.row.at!==model?.row.at||m?.history.length!==history.length||m?.past!==model?.past&&!!m?.past.length||held!==frozen;
   if(fileReview&&(choice!==lastChoice||frozen||!m?.history.some(p=>p.at===locked&&p.source)||
     (!m.selected&&m.profile.atm!==fileReview.file.strike))){fileReview=undefined;locked=undefined;choose();}
   if(key!==lastIdentity||frozen&&!held){
     stopPlay();clearChainMarks();scope.selectedIndex=0;custom.hidden=true;volume=false;locked=hoverTime=undefined;lastAlert=0;live.textContent='';choose();}
   if(choice!==lastChoice||frozen&&!held){anchor=undefined;clearScenario();}
   const force=changed||choice!==lastChoice||priorState!==g?.checks.state||priorReceipt!==q?.CE?.received;
   lastIdentity=key;lastChoice=choice;held=frozen;model=m;
   if(changed){
     const announce=!held&&canNotify(history,m?.history??[]);
     history=m?.history.slice()??[];
     list=events([...(m?.past??[]),...history]);
     const namesByTime=new Map<number,string[]>();
     for(const e of list){
       const names=namesByTime.get(e.at)??[];
       names.push(e.name);namesByTime.set(e.at,names);
     }
     jumps.replaceChildren();eventsMenu.disabled=!history.length||held;
     seek.max=String(Math.max(0,history.length-1));seek.disabled=held||history.length<2;
     for(const [i,p] of history.entries()){
       if(!p.source)continue;
       const names=namesByTime.get(p.at)??[];
       if(p.range&&!history[i-1]?.range)names.push('OR fixed');
       if(i===0||names.length||i===history.length-1||history.length<6){
         const b=button(jumps,time(p.at)+'  '+(names.join(' · ')||(i?'Snapshot':'First sample')),()=>{stopPlay();pin(p.at);moments.hidePopover();});
         b.disabled=held;b.title='Review '+time(p.at)+' IST · '+fmt(p.price)+' · net '+fmt(p.net);
       }
     }
     const alert=list.filter(e=>e.alert).at(-1);
     if(alert&&alert.at>lastAlert){
       if(enabled&&announce&&locked===undefined&&hoverTime===undefined&&alert.at===m?.row.at&&
          !document.hidden&&m?.history.at(-1)?.source&&history.at(-2)?.source){
         const muted=audible&&window.dispatchEvent(new Event('mapper-gex-chime',{cancelable:true}));
         write(live,time(alert.at)+' '+alert.name+(muted?' · sound unavailable':''));
       }
       lastAlert=alert.at;
     }
   }
   render(force);
 }
 function paint(c:CanvasRenderingContext2D,w:number,h:number,x:(t:number)=>number,y:(v:number)=>number,dark:boolean,a:Model){
   if(!active||!expanded)return;
   const cut=locked??hoverTime;
   c.save();c.beginPath();c.rect(0,0,w,h);c.clip();
   if(cut!==undefined||project&&result){
     c.strokeStyle=dark?'#f5ba46':'#21458c';c.setLineDash([3,3]);c.beginPath();
     if(cut!==undefined){c.moveTo(x(cut),0);c.lineTo(x(cut),h);}
     if(project&&result){c.moveTo(0,y(result.price));c.lineTo(w,y(result.price));}
     c.stroke();
   }
   if(fileReview&&fileReview.at===locked&&a.scope===model?.scope){
     c.fillStyle=dark?'#ffd485':'#814400';c.font='bold 11px system-ui';c.textAlign='center';
     const right={CE:-Infinity,PE:-Infinity};
     for(const mark of fileReview.marks){
       const px=x(mark.at);
       if(px<0||px>w||px<right[mark.side])continue;
       right[mark.side]=px+56;
       c.fillText('Est '+mark.side+(mark.delta>0?' ▲':' ▼'),px,h-(mark.side==='CE'?23:8));
     }
   }
   for(const e of list){
     if(e.at>a.asOf||x(e.at)<0||x(e.at)>w||e.name==='Gap')continue;
     const q=atCursor(history,e.at)??atCursor(a.past,e.at);if(!q)continue;
     c.fillStyle=dark?'#efbc4a':'#8a5200';c.font='bold 13px system-ui';c.textAlign='center';
     c.fillText(e.name.includes('wall')?e.name.slice(-1):e.name.includes('Regime')?'│':'◆',x(e.at),y(q.price)-9);
   }
   c.restore();
   const scale=devicePixelRatio||1,mat=c.getTransform();
   const key=[serial,w,h,x(0),x(60000),mat.e,dark,scale,cut,innerWidth,innerHeight].join('/');
   if(key===lastPaint)return;
   lastPaint=key;
   const origin=c.canvas.getBoundingClientRect().left+mat.e/mat.a;
   canvas.style.left=origin+'px';canvas.style.width=w+'px';
   const height=lower.clientHeight;
   canvas.width=Math.round(w*scale);canvas.height=Math.round(height*scale);
   const ctx=canvas.getContext('2d')!;ctx.scale(scale,scale);
   const half=height/2,base=half*.5,mid=half*1.43;
   ctx.fillStyle='#8ca0b455';ctx.fillRect(0,base,w,1);ctx.fillRect(0,mid,w,1);
   const timeline=[...a.past,...a.history];
   const peak=timeline.reduce((v,q)=>Math.max(v,Math.abs(q.net)),1);
   const pos=dark?'#47dbb3':'#008566',neg=dark?'#fa79b5':'#b81775';
   timeline.forEach((q,i)=>{
     const left=x(q.at),right=x(Math.min(q.until,timeline[i+1]?.at??a.asOf));
     if(left>w||right<=0)return;
     ctx.fillStyle=q.net>=0?pos:neg;
     ctx.fillRect(left,mid,Math.max(1,right-left-1),-q.net/peak*half*.33);
     if(Math.abs(q.net)<.02*q.gross)ctx.fillStyle='#8298ad';
     ctx.fillRect(left,height-6,Math.max(0,right-left-1),5);
   });
   const rows=books.filter(d=>d.at<=a.asOf&&x(d.at)>=0&&x(d.at)<=w);
   let max=1;
   for(const d of rows)max=Math.max(max,Math.abs(d.flow?.cvd??0));
   let prior:FrameDepth|undefined;
   for(const d of rows){
     const f=d.flow,b=prior?.flow;
     if(f&&b&&prior&&!d.gap&&f.volume>=b.volume&&d.at-prior.at<=15000&&f.volume){
       const delta=f.cvd-b.cvd,px=x(d.at);
       ctx.fillStyle=delta>0?pos:neg;ctx.fillRect(px,base,2,-delta/max*base*.42);
       ctx.strokeStyle=dark?'#62b9ff':'#235797';ctx.beginPath();ctx.moveTo(x(prior.at),base-b.cvd/max*base*.85);ctx.lineTo(px,base-f.cvd/max*base*.85);ctx.stroke();
     }
     prior=d;
   }
   if(cut!==undefined){ctx.fillStyle='#8b9fb2';ctx.fillRect(x(cut),0,1,height);}
   if(origin>110){labels.style.left='8px';labels.style.width=(origin-16)+'px';}
   else {labels.style.left=(origin+w+5)+'px';labels.style.width=Math.max(100,innerWidth-origin-w-8)+'px';}
 }
 return {reviewFlow,reviewingFile:()=>!!fileReview,update,hover,capture,depthAt,bars,paint,trial:()=>project&&!held?result:undefined,
   leg(value:typeof side){side=value;renderPanels();},
   selection(label:string){
     if(label!==instrument.textContent){stopPlay();saved.replaceChildren();saved.hidden=true;}
     write(instrument,label);
   },
   layout(on:boolean,show:boolean){active=on;expanded=show;position();},
   reset(){stopPlay();clearChainMarks();volume=false;scope.selectedIndex=0;custom.hidden=true;sourceIssue='';quotes=evidence=undefined;fileReview=undefined;trailData=pressureTrail();books=[];model=undefined;history=[];locked=hoverTime=anchor=undefined;lastIdentity='';lastChoice='';clearScenario();choose();lastPaint='';render(true);},
   destroy(){
     for(const type of ['mouseover','focusin'])document.removeEventListener(type,hint);
     for(const type of ['mouseout','focusout','pointerdown','keydown'])document.removeEventListener(type,unhint);
     moments.remove();tip.remove();window.removeEventListener('one-depth-clock',onDepth);stopPlay();projection?.terminate();top.remove();for(const t of toggles)t.remove();wide.removeEventListener('change',position);clearTimeout(delay);cancelAnimationFrame(pointer);worker?.terminate();tape.remove();rail.remove();premium.remove();document.body.classList.remove('one-active','one-detail');app.classList.remove('one-mode');app.querySelector('main')?.classList.remove('one-open','one-premium-open');}};
}
