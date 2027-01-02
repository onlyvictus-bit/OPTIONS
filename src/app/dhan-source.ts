import {mountExposure} from './gex-native.ts';
import {orbCommodity} from '../../backend/gex-mcx.ts';
import {sampledRange} from './gex-cockpit-model.ts';
import {mountGex,type GexCursor} from './gex-panel.ts';
import { t } from './i18n.ts';
import {createLiquidityFeature} from './liquidity-signals.ts';
import {oiStress} from './liquidity-signals.ts';
import {mergeHistory,recoverBooks,depthLimit} from './dhan-history.ts';
import {COLUMN_MS} from '../shared/recorder.ts';
import {recordedEvidence} from './dhan-evidence.ts';
import {pageNow,replaying,replayPace} from './replay/clock.ts';
import {MarketFeatures} from './market-features.ts';
import {mountStrong,clearStrong,observeStrong,Detector,showStrong} from './strong-sr.ts';
import {showCandles} from './orb-candles.ts';
import type { DataSource, LiveHandlers } from './source.ts';
import { DhanReplayConnector, INDIA_TIME_ZONE } from '../shared/dhan-replay.ts';
import { useClocks } from './replay/clock.ts';

const origin = 'http://127.0.0.1:18100';
type State = {instrument:'EQ'|'FNO'; depth:number; index:number; playing:boolean};
import {analytics,nativeProfile,oiBars,period,tickPrice,type Observation} from './dhan-analytics.ts';
type Frame={cursor?:{seq:string;stamp:string;identity:string;zones:ReturnType<Detector['update']>};mapper:{time:number;symbol:string;bids:[number,number][];asks:[number,number][]};map:{data:Observation & {opening_ms?:number;epoch?:number;ingest_ts_ns?:string;seq_no?:number|string;subindex?:number|string;wire_subindex?:number|string;source_seq?:string|null;contract?:Record<string,unknown>;dataset_revision?:string;microprice?:string;level:number;source:string;instrument:{symbol:string;security_id:string;exchange_segment:string;tick_size:number;lot_size?:number|null;strike?:number;expiry?:string;side?:string}}}};
async function read<T>(route:string):Promise<T>{
  const response=await fetch(origin+route,{cache:'no-store',signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw Error(t('Replay HTTP ')+response.status);
  return response.json();
}

const params=new URLSearchParams(location.search);
const orb=params.get('feed')==='orb';
const raw=params.get('feed')==='raw';
const archived=raw||['archive','reliance'].includes(params.get('feed')??'');
const scenario=params.get('scenario')??'sideways';
function menu(cursor:()=>GexCursor|null){
 const nav=document.createElement('div');
 nav.id='india-nav'; mountGex(nav,cursor);
 nav.style.cssText='font:600 13px system-ui;background:#071d29;color:#def3ed;position:relative;z-index:8;height:76px;overflow:auto;white-space:nowrap;line-height:24px;padding:2px 12px;box-sizing:border-box';
 const link=(label:string,url:string,external=true)=>{
   const a=document.createElement('a');a.textContent=label;a.href=url;a.style.cssText='color:#7be6cf;margin-right:19px;text-decoration:none';
   if(external){a.target='_blank';a.rel='noopener noreferrer';}nav.append(a);
 };
 link(t('LiquidityMapperFast  /  India'),'/',false);
 if(typeof window!=='undefined'&&!raw&&(orb||archived)){
   const list=document.createElement('select');list.ariaLabel=t('Recorded depth');
   list.add(new Option(t('Recordings'),''));nav.append(list);
   void fetch('/recordings').then(r=>r.ok?r.json():[]).then(items=>{
     for(const row of items){
       const name=row.symbol+' / '+row.segment+' / '+row.depth+' / '+new Date(row.end).toLocaleDateString('en-IN',{timeZone:INDIA_TIME_ZONE});
       list.add(new Option(name,row.key,false,params.get('key')===row.key));
     }
     if(!list.options[1])list.hidden=true;
   }).catch(()=>{list.hidden=true;});
   list.onchange=()=>{if(list.value)location.search='?feed=archive&key='+encodeURIComponent(list.value);};
 }
 if(!orb&&!archived)link(t('Replay & depth'),origin);
 if(!raw)link(t('ORB reader'),'/?feed=orb',false);
 if(!orb&&!archived){
 link(t('Order flow'),origin+'/map');link(t('Screener'),'http://127.0.0.1:18101/');
 link(t('NIFTY GEX · synthetic'),'http://127.0.0.1:18105/?dhan=1#/live?ticker=NIFTY');
 link(t('DepthLens · replay'),'http://127.0.0.1:18107/');
 }
 if(raw){
   nav.append(t('offline replay')+'  ·  ');
 }else if(archived){
   nav.append('Recorded market data / 1s samples');
 }else if(orb){
   const launch=document.createElement('button');
   let auto=localStorage.getItem('mapper-orb-auto')!=='off',busy=false;
   async function ensureReader(){
     launch.title=auto?'Pause the chart reader retry':'Resume the chart reader retry';launch.textContent=auto?t('Pause ORB auto-reconnect'):t('Resume ORB auto-reconnect');
     if(!auto||busy||location.host!=='127.0.0.1:18108')return;
     busy=true;
     try{await fetch('/open-orb',{method:'POST',headers:{'x-mapper':'open'},signal:AbortSignal.timeout(5000)});}
     catch{launch.textContent=t('ORB unavailable / retrying');}finally{busy=false;}
   }
   launch.onclick=()=>{auto=!auto;localStorage.setItem('mapper-orb-auto',auto?'on':'off');void ensureReader();};
   nav.append(launch);void ensureReader();setInterval(ensureReader,10000);
 }else{
   const compare=document.createElement('button');compare.textContent=t('Compare snapshot');
   const dialog=document.createElement('dialog');dialog.style.cssText='padding:22px;background:#102835;color:white;border:1px solid teal;border-radius:12px;font:15px/1.7 system-ui';
   const content=document.createElement('pre'),done=document.createElement('button');
   done.textContent=t('Close');done.onclick=()=>dialog.close();dialog.append(content,done);document.body.append(dialog);
   compare.onclick=async()=>{
     dialog.showModal();content.textContent=t('Checking linked research services…');
     try{
       if(scenario!=='sideways')throw Error('Research services use the sideways recording. Select sideways to compare.');
       const r=await fetch('/research');if(!r.ok)throw Error('Pause the baseline replay and check that Edge and DepthLens are open.');
       const x=await r.json();
       content.textContent=[t('SYNTHETIC   /   Frame ')+x.frame+'   /   '+x.time+' IST',
       t('DepthLens   ')+x.instrument+'   '+x.depth+t(' levels per side'),
       t('Historical bid ₹')+x.bid+t('   ask ₹')+x.ask,'',
       t('Separate synthetic NIFTY chain · ')+x.expiry+t(' · OI signs assumed'),
       t('GammaGEX momentum   ')+x.score+' / 100',
       t('Edge GEX Lab   ·   spot ₹')+x.spot,
       t('Call wall ')+(x.call??'—')+t('   Put wall ')+(x.put??'—')+t('   Nearest flip ')+(x.flip??'—')].join('\n');
     }catch(e){content.textContent=e instanceof Error?e.message:t('Unavailable');}
   };nav.append(compare);
   const sel=document.createElement('select');sel.setAttribute('aria-label',t('Market scenario'));
   for(const n of ['sideways','rising','falling','thin','volatile','wall'])sel.add(new Option(n,n,false,n===scenario));
   sel.onchange=()=>{location.search='?scenario='+sel.value;};nav.append(sel);
 }
 const bar=document.createElement('div'),metrics=document.createElement('div');
 bar.id='dhan-frame';metrics.id='dhan-metrics';metrics.style.color='#ffc685';
 if(typeof window!=="undefined")mountStrong(nav);nav.append(bar,metrics);document.body.prepend(nav);
 document.getElementById('app')!.style.height='calc(100dvh - 76px)';
 if(archived)bar.dataset.mode='Archive';else if(orb)bar.dataset.mode='Waiting';else bar.dataset.mode='Synthetic';bar.textContent=raw?t('Raw depth')+'…':orb?t('Waiting for ORB · No fallback data · Only the linked ORB window supplies snapshots'):t('Loading synthetic replay…');
 return {bar,metrics};
}
const rawStart=Number(params.get('start')??0);
const rawLimit=300;
const midpoint=(f:Frame)=>(f.mapper.bids[0]![0]+f.mapper.asks[0]![0])/2;
let rawLabel='';
let evidenceInput:Parameters<typeof recordedEvidence>[0]|undefined;
type Recording={key:string;level:number;sid:string;segment:string;symbol?:string;instrument_type?:string;expiry?:string;strike?:number;side?:string;lot_size?:number};
// Filter the original observations by receipt time. Never turn the selected
// window into a sampling interval or infer candles from changes in the book.
function rawRange(bar:HTMLElement,key:string,query:URLSearchParams){
  const open=document.createElement('button'),dialog=document.createElement('dialog'),form=document.createElement('form');
  const from=document.createElement('input'),duration=document.createElement('input'),unit=document.createElement('select');
  const apply=document.createElement('button'),reset=document.createElement('button'),cancel=document.createElement('button');
  const start=query.get('from_ns'),end=query.get('to_ns');
  const seconds=new Map([['s',1],['m',60],['h',3600],['d',86400]]);
  const local=(ms:number)=>new Date(ms+330*60_000).toISOString().slice(0,19);
  open.id='raw-range';open.textContent=t('Range')+' IST'+(start||end?' ●':'');
  open.onclick=()=>dialog.showModal();
  dialog.style.cssText='background:#071d29;color:#def3ed;border:1px solid #40777d;border-radius:8px;white-space:normal';
  form.style.cssText='display:grid;gap:10px';
  from.id='raw-from';from.type='datetime-local';from.step='1';from.required=true;from.ariaLabel=t('From')+' IST';
  from.min='1970-01-01T05:30';from.max='2262-04-11T23:59:59';
  duration.id='raw-duration';duration.type='number';duration.min='1';duration.step='1';duration.placeholder=t('All');duration.ariaLabel=t('Range');
  unit.id='raw-unit';unit.ariaLabel=t('Time');
  for(const suffix of seconds.keys())unit.add(new Option(suffix,suffix));
  unit.value='m';
  if(start&&/^\d{1,19}$/.test(start)){
    from.value=local(Number(BigInt(start)/1_000_000n));
    if(end&&/^\d{1,19}$/.test(end)){
      const span=BigInt(end)-BigInt(start);
      for(const [suffix,size] of seconds){
        const scale=BigInt(size)*1_000_000_000n;
        if(span>0&&span%scale===0n){duration.value=String(span/scale);unit.value=suffix;}
      }
    }
  }
  const bound=()=>{
    const ms=Date.parse(from.value+'+05:30');
    const max=Math.floor((9223372036854-ms)/(seconds.get(unit.value)!*1000));
    duration.max=String(Number.isFinite(max)?max:1);
  };
  from.oninput=unit.onchange=bound;
  apply.id='raw-apply';apply.textContent=t('Apply');apply.type='submit';
  reset.id='raw-reset';reset.textContent=t('All');reset.type='button';
  reset.onclick=()=>{location.search=new URLSearchParams({feed:'raw',key}).toString();};
  cancel.type='button';cancel.textContent=t('Cancel');cancel.onclick=()=>dialog.close();
  const span=document.createElement('div'),actions=document.createElement('div');
  span.append(duration,unit);actions.append(apply,reset,cancel);
  form.append(t('From')+' IST',from,t('Range'),span,actions);
  form.onsubmit=e=>{
    e.preventDefault();
    const ns=BigInt(Date.parse(from.value+'+05:30'))*1_000_000n;
    const target=new URLSearchParams({feed:'raw',key,from_ns:String(ns)});
    if(duration.value)target.set('to_ns',String(ns+BigInt(duration.valueAsNumber)*BigInt(seconds.get(unit.value)!)*1_000_000_000n));
    location.search=target.toString();
  };
  dialog.append(form);bar.before(open,dialog);bound();
  return (firstMs:number)=>{if(!from.value){from.value=local(firstMs);bound();}};
}
async function rawFrames(bar:HTMLElement):Promise<Frame[]>{
  const list=document.createElement('select');
  list.ariaLabel=t('Recorded depth');
  bar.before(list);
  try{
    const catalog=await fetch('/raw-index.json',{cache:'no-store'});
    if(!catalog.ok)throw Error('Raw index unavailable');
    const items:Recording[]=await catalog.json();
    if(!Array.isArray(items)||!items.length||!Number.isSafeInteger(rawStart)||rawStart<0)throw Error('No raw window');
    const key=params.get('key')??items[0]!.key;
    const query=new URLSearchParams({key});
    if(params.get('lane')==='estimated')query.set('lane','estimated');
    for(const field of ['from_ns','to_ns'])if(params.has(field))query.set(field,params.get(field)!);
    // Pages can end early at gaps or same-millisecond collisions. Remember
    // their exact boundaries within this tab, partitioned by recording/range.
    const cursor=(start:number)=>'raw-page:'+query.toString()+':'+start;
    const go=(start:number)=>{
      const target=new URLSearchParams(query);
      target.set('feed','raw');target.set('start',String(start));
      if(start>rawStart){
        target.set('back',String(rawStart));
        try{sessionStorage.setItem(cursor(start),String(rawStart));}catch{/* URL retains the immediate predecessor. */}
      }
      location.search=target.toString();
    };
    list.style.maxWidth='min(30vw,320px)';
    for(const item of items){
      const label=[item.symbol,item.instrument_type,item.expiry,item.strike,item.side,item.segment,item.sid,t('Depth')+' '+item.level,item.key.slice(-8)].filter(Boolean).join(' · ');
      list.add(new Option(label,item.key,false,item.key===key));
    }
    list.title=list.selectedOptions[0]?.text??'';
    list.onchange=()=>{
      const q=new URLSearchParams({feed:'raw',key:list.value});
      for(const flag of ['binary','speed','gpu'])if(params.has(flag))q.set(flag,params.get(flag)!);
      location.search=q.toString();
    };
    const item=items.find(i=>i.key===key);
    if(!item)throw Error('Unknown recording');
    const setFirst=rawRange(bar,key,query);
    const url='/raw.json?'+query.toString()+'&start='+rawStart+'&limit='+rawLimit;
    // A sealed archive may still need its one-time index on first access.
    const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(300_000)});
    if(!response.ok)throw Error(response.status===409?t('Recording rejected'):response.status===503?t('Reader busy'):t('Replay HTTP ')+response.status);
    const page:{key:string;frames:Frame[];start:number;more:boolean;gapBefore?:string;gapAfter?:string;evidence?:typeof evidenceInput}=await response.json();
    if(page.key!==key||page.start!==rawStart||typeof page.more!=='boolean'||!Array.isArray(page.frames)||!page.frames.length||page.frames.length>rawLimit)throw Error('Invalid raw page');
    const first=page.frames[0]!.map.data;
    if(first.instrument.security_id!==item.sid||first.instrument.exchange_segment!==item.segment||first.level!==item.level)throw Error('Raw identity mismatch');
    setFirst(page.frames[0]!.mapper.time);
    // Replay has a millisecond clock. Keep same-ms books individually reachable,
    // without changing their timestamps or letting a seek reveal a later subindex.
    const collision=page.frames.findIndex((f,i)=>i>0&&f.mapper.time===page.frames[i-1]!.mapper.time);
    if(collision>0&&params.get('binary')!=='1'){
      page.frames.length=collision;
      const end=page.frames[collision-1]!.mapper.time;
      if(page.evidence){
        page.evidence.bars=page.evidence.bars.filter(b=>b[6]!<=end);
        page.evidence.trades=page.evidence.trades.filter(r=>r.received<=end);
      }
      page.more=true;
      page.gapAfter=undefined;
    }
    rawLabel=(key.startsWith('synthetic-')?t('SYNTHETIC · '):'')+t('Raw depth')+' · '+(rawStart+1)+'–'+(rawStart+page.frames.length);
    evidenceInput=page.evidence;
    const controls=document.createElement('span');
    const prev=document.createElement('button'),next=document.createElement('button');
    prev.textContent='◀';prev.ariaLabel=t('Back');prev.disabled=!rawStart;
    next.textContent='▶';next.ariaLabel=t('Next');next.disabled=!page.more;
    prev.onclick=()=>{
      let back=params.get('back');
      try{back??=sessionStorage.getItem(cursor(rawStart));}catch{/* Storage disabled. */}
      const previous=Number(back);
      go(back&&Number.isSafeInteger(previous)&&previous>=0&&previous<rawStart?previous:Math.max(0,rawStart-rawLimit));
    };
    next.onclick=()=>go(rawStart+page.frames.length);
    if(params.get('binary')==='1')controls.append(key.startsWith('synthetic-')?t('SYNTHETIC · '):'',t('Binary depth'));
    else controls.append(prev,rawLabel,next);
    const gaps=[page.gapBefore,page.gapAfter].filter(Boolean);
    if(gaps.length)controls.append(' · '+t('Gaps: ')+gaps.join(' / '));
    bar.before(controls);
    return page.frames;
  }catch(e){
    bar.dataset.mode='Held';
    bar.textContent=t('Unavailable')+' · '+t('Raw depth')+' · '+(e instanceof Error?e.message:'');
    throw e;
  }
}
export async function dhanSource(chartTime:()=>string=()=>'1m'):Promise<DataSource>{
  let chartCursor:()=>GexCursor|null=()=>null;
  const {bar,metrics}=menu(()=>chartCursor());
  const candles=raw?undefined:showCandles(orb);
  const head=orb&&typeof window!=='undefined'?document.querySelector<HTMLElement>('#orb-candles > div'):null;
  const exposure=head?mountExposure(head,text=>orbCommodity(text,'paired'),chartTime):undefined;
  const faults=new Set<string>();
  const features=new MarketFeatures(id=>faults.add(id));
  if(!(raw&&params.get('binary')==='1'))features.register({id:'strong-sr',reset:clearStrong,observe:sample=>observeStrong(sample.book,sample.ltp)});
  if(typeof window!=="undefined")features.register(createLiquidityFeature(document.getElementById("india-nav")!));
  let provider:number[][]=[];
  const guide=orb?document.createElement('details'):null;
  const note=guide?document.createElement('div'):null;
  if(guide&&note){
    const title=document.createElement('summary');title.textContent='ORB evidence · paper only';
    guide.id='orb-evidence';guide.style.cssText='display:inline-block;vertical-align:top;cursor:pointer;color:#9de7ec;margin-right:12px';
    note.style.cssText='position:fixed;top:76px;right:8px;max-width:min(470px,90vw);white-space:pre-line;background:#071d29;color:#def3ed;padding:12px;line-height:1.55;border:1px solid #346375';
    note.textContent='BLOCKED · Waiting for a fresh underlying book';
    guide.append(title,note);
    const nav=document.getElementById('india-nav')!,more=document.getElementById('one-more');
    if(head&&more){
      const controls=document.createElement('div');controls.id='one-controls';
      head.querySelector('[aria-controls="map-analytics"]')?.after(controls);
      const scroll=document.createElement('div');scroll.className='one-scroll';
      head.prepend(scroll);
      while(scroll.nextElementSibling&&!scroll.nextElementSibling.classList.contains('one-caption'))scroll.append(scroll.nextElementSibling);
      const [heat,liquidity]=Array.from(nav.children) as HTMLElement[];
      heat.title='Toggle original heatmap and strong support or resistance';liquidity.title='Liquidity weighting and visual alerts';
      controls.append(heat,liquidity);
      for(const item of Array.from(nav.children) as HTMLElement[]){
        if(item===bar||item===metrics)continue;
        item.title=item instanceof HTMLSelectElement?'Open locally saved depth in replay':item.textContent||'Reader settings';
        more.append(item);
      }
      nav.classList.add('one-status');
      guide.removeAttribute('style');note.removeAttribute('style');
      (document.querySelector('.one-guide')??more).append(guide);
      const top=document.querySelector<HTMLElement>('.one-top')!;
      const measure=()=>{
        const height=(top?.offsetHeight??0)+nav.offsetHeight-76;
        document.getElementById('app')!.style.setProperty('--one-extra',height+'px');
      };
      const sizes=new ResizeObserver(measure);sizes.observe(nav);if(top)sizes.observe(top);measure();
    }else bar.before(guide);
  }
  let cachedBars:number[][]|undefined,minute=-1,opening=0,range:ReturnType<typeof sampledRange>=null;
  function showContext(f:Frame){
    if(!note)return;
    const d=f.map.data,at=f.mapper.time,open=d.opening_ms;
    if(recorded||interrupted||replaying()){
      exposure?.hold('No active underlying book');
      note.textContent='BLOCKED · No current underlying session';return;
    }
    const summary=stats.summary;
    exposure?.depth(d.instrument.exchange_segment==='IDX_I'?undefined:{book:f.mapper,at,symbol:d.instrument.symbol+' '+d.instrument.security_id,
      key:JSON.stringify([d.instrument.exchange_segment,d.instrument.security_id,d.instrument.expiry,d.epoch,d.opening_ms,d.dataset_revision]),
      opening:d.opening_ms,gap:!!d.gapBefore,flow:d.book_only?undefined:{cvd:summary.cvd,unknown:summary.unknown,volume:summary.volume},
      tape:d.book_only?[]:stats.trades.slice(-6).map(t=>({at:Number(t.sourceTimestamp),price:Number(t.price),side:t.side,qty:t.amount}))});
    if(d.instrument.side){
      // Preserve premium candles and the exact selection, never use its LTP or
      // opening range as an underlying input. The chain verifies the linked leg.
      exposure?.observe({...d.instrument,at,epoch:d.epoch},null,!!d.gapBefore);
      note.textContent='Selected option premium · linked analytics only · paper guidance blocked';return;
    }
    if(!d.last_trade_ms){
      exposure?.hold('No active underlying book',true);
      note.textContent='BLOCKED · No current underlying session';return;
    }
    // Completed provider candles have their own timestamps. A quiet tape
    // must not invalidate them, or supply a fabricated current trade.
    const id=Math.floor(at/60000);
    if(open&&(provider!==cachedBars||minute!==id||open!==opening)){
      // Delayed minutes in a forming bar cannot change the preceding close.
      // Still require every consecutive minute through that close.
      // The gauge uses every completed minute. openingRange separately
      // groups only complete five-minute bars for breakout decisions.
      const completed=open+Math.floor((at-open)/60000)*60000;
      range=sampledRange(provider,open,completed);minute=id;cachedBars=provider;opening=open;
    }
    if(d.book_only){
      exposure?.observe({...d.instrument,at,epoch:d.epoch},open?range:null,!!d.gapBefore);
      note.textContent='BLOCKED · Book only · trade stale or ambiguous';
      return;
    }
    if(!open){
      exposure?.observe({...d.instrument,at,epoch:d.epoch,ltp:d.ltp},null,!!d.gapBefore);
      note.textContent='Opening time unavailable · paper guidance blocked';return;
    }
    exposure?.observe({...d.instrument,at,epoch:d.epoch,ltp:d.ltp},range,!!d.gapBefore);
    const clock=(n:number)=>new Date(n).toLocaleTimeString('en-GB',{timeZone:INDIA_TIME_ZONE});
    const lines=['BLOCKED · '+d.instrument.symbol+' · '+d.instrument.security_id+' · sampled depth',
      'Book '+clock(at)+' IST · last trade '+clock(d.last_trade_ms)+' IST'+(d.gapBefore?' · gap before book':'')];
    if(range){
      const {lower,upper,mid,last,context}=range;
      lines.push('Opening 15m · '+lower+' – '+upper+' · midpoint '+mid);
      if(last&&context)lines.push('5m close '+clock(Number(BigInt(last.at)/1000000n))+' · '+last.close+' · '+context.state,
        context.structure+' · '+context.shift,
        context.trap?'Potential trap · wait for a new close':context.side?'Invalidation · close back inside the opening range':'Wait for a close outside the range');
      else lines.push('Waiting for first completed post-range candle');
    }else lines.push('Opening range unavailable · need consecutive completed minutes');
    lines.push('See GEX for option exposure. Classified flow and paper execution are unverified.');
    note.textContent=lines.join('\n');
  }
  let gaps=0,interrupted=false,lastValid=0,tradeDeadline=0;
  function tradeIdle(){
    tradeDeadline=0;features.reset();
    candles?.hold('Book only · trade stale or ambiguous');
    if(note)note.textContent='BLOCKED · Book only · trade stale or ambiguous';
    if(!replaying())exposure?.idle();
  }
  function reportOrb(at:number){
    if(orb&&typeof window!=='undefined'&&window.parent!==window&&location.origin==='http://127.0.0.1:18108')
      window.parent.postMessage({type:'lmf-book-status',at,historical:historyOnly},'http://127.0.0.1:63863');
  }
  function hold(reason:string){
    reportOrb(0);
    interrupted=true;exposure?.hold(reason);
    if(note)note.textContent='BLOCKED · '+reason+' · waiting for fresh evidence';
    if(recorded)return;
    features.reset();candles?.hold(reason);
    bar.dataset.mode='Held';bar.textContent=t('ORB / ')+reason+(historyOnly?' / HISTORICAL CANDLES · no live depth':t(' / chart held'));
    metrics.textContent=t('Depth unavailable. History remains visible. No active liquidity signals.');
  }
  let socket:WebSocket|undefined,accept:((f:Frame)=>void)|undefined,closed=false,seq=0;
  let seed:Frame[]=[],active='',loading=false,recorded=false;
  const identity=(i:Frame['map']['data']['instrument'])=>JSON.stringify([i.exchange_segment,i.security_id,i.symbol,i.expiry||'',i.strike||0,i.side||'',i.tick_size,i.lot_size??null]);
  const recovered=new WeakMap<Frame,Frame[]>();
  const pending:Frame[]=[];
  let history:[number,number][]=[];
  const restored=new WeakMap<Frame,[number,number][]>();
  function remember(f:Frame){
    const data=f.map.data,t=data.last_trade_ms??data.timestamp;
    history=restored.get(f)??history;
    if(history.at(-1)?.[0]!==t||history.at(-1)?.[1]!==data.ltp)history.push([t,data.ltp]);
    if(history.length>depthLimit(data.level))history.splice(0,history.length-depthLimit(data.level));
    restored.delete(f);
  }
  // A closed session may have real OHLCV but no matching ladder. Boot the
  // original workspace from closed minutes only. Never synthesize a book.
  type Instrument=Frame['map']['data']['instrument'];
  let useHistory:((source:DataSource)=>void)|undefined,historyOnly=false;
  function historicalSource(instrument:Instrument):DataSource|undefined{
    const {exchange_segment:segment,security_id:sid,symbol,tick_size:tick}=instrument;
    if(!symbol||!segment||!sid||!(Number.isFinite(tick)&&tick>0))return;
    const historyBars=provider;
    const saved=mergeHistory(historyBars,[],'1m',0,Infinity,Date.now());
    const latest=saved.at(-1);
    if(!latest)return;
    const id='dhan:'+segment+':'+sid,asOf=latest[0]+59999,now=()=>asOf;
    const empty=analytics([],id,tick,now);
    useClocks(()=>performance.now(),now);
    const kind=segment==='IDX_I'||segment.endsWith('_EQ')?'spot':instrument.side?'option':'future';
    const readBars=(tf:string,from:number,to:number)=>mergeHistory(historyBars,[],tf,from,to,asOf+1);
    const source:DataSource={
      kind:'server',
      venues:{catalog:async()=>({venues:[{id:'dhan',name:t('ORB reader'),selected:true,supported:true,recommended:true,status:'Historical OHLCV'}],limit:1,recommendedKnown:true}),apply:async()=>{}},
      bootstrap:async()=>({asOf,now:asOf,dataMode:'replay',markPrice:latest[4],markInstrumentId:id,
        markets:[{id,instrumentId:id,venue:'dhan',base:symbol,quote:'INR',marketType:kind,tickSize:tick,symbol}],
        layers:{},steps:{[id]:tick},recorded:{},columnMs:1000,timeframes:['1m'],oiReferences:[]}),
      connect(h){
        h.onOpen();
        h.onTick({t:'tick',price:latest[4],asOf,instrumentId:id,candles:{[id]:[latest[0],latest[1],latest[2],latest[3],latest[4],latest[5]]}});
        return {close(){closed=true;guide?.remove();exposure?.close();socket?.close();},tape(){}};
      },
      // Ask the hub to load the last 500 candles relative to this archive's clock.
      // The wall-clock window can start after every stored bar on a later day.
      replayCandles:(tf,at)=>mergeHistory(historyBars,[],tf,0,Infinity,Math.min(asOf,at)+1),
      candles:async(inst,tf,from,to)=>inst===id?readBars(tf,from,to):[],
      columns:async(_,from,to,stepMs)=>({from,to,stepMs,instruments:[]}),
      oi:async()=>[],prints:async()=>[],
      longShort:async()=>({id,population:null,periodMs:0,points:[],status:'unsupported'}),
      flow:async(ids,from,to)=>empty.flow.frame(ids,from,to),
      footprint:async(inst,tf,from,to,step,cuts)=>empty.fp.query(inst,from,to,period(tf),step,cuts),
      sizes:async(ids,windows,cuts)=>empty.fp.sizes(ids,windows,cuts),
      profile:async(ids,from,to,step)=>nativeProfile(empty.fp.profile(ids,from,to,step),[]),
      range:async(ids,from,to,band,step)=>empty.fp.range(ids,from,to,band,step),
      valueAreas:async(ids,windows,step,share)=>empty.fp.valueAreas(ids,windows,step,share),
      absorption:async(ids,mins,from,to,limit)=>empty.absorption.ask(ids,mins,from,to,limit),
      absorptionProfile:async(ids,mins,from,to,step)=>empty.absorption.profile(ids,mins,from,to,step)
    };
    return source;
  }
  function listen(){
    if(closed)return;
    let last=Date.now();
    socket=new WebSocket('ws://'+location.host+'/stream');
    const current=socket;
    const watchdog=setInterval(()=>{
      if(lastValid&&!interrupted&&Date.now()-lastValid>15000)hold(t('Stale snapshot'));
      if(!interrupted&&tradeDeadline&&Date.now()>tradeDeadline&&!replaying()){
        tradeIdle();bar.textContent+=' · Book only · trade stale or ambiguous';
      }
      if(Date.now()-last>24000)current.close();
    },1000);
    socket.onmessage=e=>{
      last=Date.now();
      try{
        const m=JSON.parse(e.data);
        if(m.status==='ORB'&&m.frame?.map?.data?.source==='orb')
          exposure?.options(m.options,m.frame.map.data.epoch);
        if(Object.prototype.hasOwnProperty.call(m,'cashVersion'))exposure?.publication(m.cashVersion);
        if(m.selection){
          const next=identity(m.selection);
          if(active&&active!==next&&(recorded||seq||historyOnly)){
            exposure?.hold('Selection changed');
            location.reload();return;
          }
          // A selection can be repeated without history. Never poison the candle
          // renderer with undefined or carry another instrument's bars forward.
          if(active!==next)exposure?.selection(m.selection);
          if(active!==next||m.archive!=null){
            provider=Array.isArray(m.archive?.bars)?m.archive.bars:[];
            if(!recorded)candles?.selectInstrument(m.selection,{...m.archive,bars:provider});
          }
          active=next;
          // Provider OHLCV remains usable when the session is unknown or the book is unavailable.
          // Keep the original websocket for validated recovery, never invent a depth frame.
          if(!historyOnly&&m.status!=='ORB'&&!seq&&!recorded&&useHistory){
            const saved=historicalSource(m.selection);
            if(saved){
              historyOnly=true;hold(m.status);candles?.minimize?.();useHistory(saved);useHistory=undefined;
              return;
            }
          }
          if(!historyOnly&&m.hasDepth&&!loading&&!seq&&!recorded&&m.status!=='ORB'){
            loading=true;
            void fetch('/recorded-depth').then(r=>r.json()).then((rows:Frame[])=>{
              if(historyOnly||seq||closed||active!==next||!rows.length||rows.some(r=>identity(r.map.data.instrument)!==active||r.map.data.source!=='archive'))return;
              seed=rows;recorded=true;
              accept?.(rows[0]!);
            }).catch(()=>{metrics.textContent=t('Recorded depth unavailable');}).finally(()=>{loading=false;});
          }
        }
        if(recorded&&m.status!=='ORB')return;
        if(m.status!=='ORB'){hold(String(m.status));return;}
        if(!Number.isSafeInteger(m.seq)||m.seq<1||m.frame?.map?.data?.source!=='orb')throw Error('Invalid sequence');
        if(m.seq<seq){location.reload();return;}
        // A heartbeat after a hold is still the same analytical event.
        // Keep waiting for a new sequence instead of reloading the chart.
        if(m.seq===seq)return;
        if(active&&identity(m.frame.map.data.instrument)!==active){hold(t('Instrument mismatch'));return;}
        const now=Date.now(),source=m.frame.map.data;
        if(!Number.isSafeInteger(source.timestamp)||!Number.isSafeInteger(source.last_trade_ms)||source.last_trade_ms<=0||
          now-source.timestamp>15000||Math.max(source.timestamp,source.last_trade_ms)>now+2000||
          source.book_only!==undefined&&typeof source.book_only!=='boolean'){
          hold(t('Stale snapshot'));return;
        }
        // accept renders synchronously. If validation throws the catch restores the hold.
        // An execution can age in transit while its independently validated book stays current.
        if(now-source.last_trade_ms>15000)source.book_only=true;
        const prefix=recoverBooks(m.backfill,seq,m.seq,(v):v is Frame=>{
          const d=(v as Frame|undefined)?.map?.data;
          return !!d&&d.source==='orb'&&identity(d.instrument)===identity(source.instrument)&&
            d.epoch===source.epoch&&d.level===source.level;
        },source.level);
        // Preflight the whole recovered window before exposing any of it. Only the head
        // must be fresh now. Earlier observations were validated at receipt by the host.
        const batch=[...prefix,m.frame as Frame];
        let prior:Frame['map']['data']|undefined;
        const check=prefix.length||!seq?new DhanReplayConnector(source.instrument.symbol):undefined;
        for(const f of batch){
          const d=f.map.data;
          if(!Number.isSafeInteger(d.last_trade_ms)||d.last_trade_ms!<=0||d.last_trade_ms!>d.timestamp+2000||
             d.book_only!==undefined&&typeof d.book_only!=='boolean'||
             d.gapBefore!==undefined&&typeof d.gapBefore!=='boolean'||
             (prior&&(d.volume<prior.volume||d.last_trade_ms!<prior.last_trade_ms!)))throw Error('Invalid recovered clocks');
          if(d.timestamp-d.last_trade_ms!>15000)d.book_only=true;
          if(prior&&d.timestamp-prior.timestamp>5000)d.gapBefore=true;
          if(check)validateBook(f,source.instrument,source.level,'orb',check);
          prior=d;
        }
        const missing=seq>0&&m.seq-prefix.length>seq+1;
        if(missing||seq&&interrupted&&!prefix.length)batch[0]!.map.data.gapBefore=true;
        if(prefix.length)recovered.set(m.frame,prefix);
        if(Array.isArray(m.history)&&m.history.length<=depthLimit(source.level)&&m.history.every((r:unknown)=>
          Array.isArray(r)&&r.length===2&&Number.isSafeInteger(r[0])&&r[0]<=source.timestamp+2000&&
          Number.isFinite(r[1])&&r[1]>0))restored.set(m.frame,m.history);
        if(historyOnly){
          validateBook(m.frame,source.instrument,source.level,'orb',new DhanReplayConnector(source.instrument.symbol));
          location.reload();return;
        }
        // accept validates and renders synchronously. Its first recovered book must
        // see the resumed state. Any validation error re-enters hold below.
        interrupted=false;
        accept?.(m.frame);
        seq=m.seq;lastValid=source.timestamp;reportOrb(lastValid);
        tradeDeadline=source.book_only?0:source.last_trade_ms+15000;
      }catch{hold(t('Invalid ORB frame'));}
    };
    socket.onclose=()=>{clearInterval(watchdog);if(!closed){hold(t('Disconnected'));setTimeout(listen,2500);}};
  }
  const loaded=orb?await new Promise<Frame|DataSource>(resolve=>{
    useHistory=resolve;
    accept=f=>{accept=next=>{if(pending.length>=depthLimit(next.map.data.level))pending.shift();pending.push(next);};resolve(f);};
    listen();
  }):undefined;
  useHistory=undefined;
  if(loaded&&'bootstrap' in loaded)return loaded;
  const frames:Frame[]=loaded?[loaded]:raw?await rawFrames(bar):archived?await (await fetch('/archive.json?key='+encodeURIComponent(params.get('key')??''))).json():await read<Frame[]>(scenario==='sideways'?'/frames':'/scenario/'+encodeURIComponent(scenario));
  const binary=raw&&params.get('binary')==='1';
  const transport=params.get('transport');
  const columns=binary&&transport==='columns';
  const bundle=binary&&transport==='bundle';
  const typed=columns||bundle;
  if(bundle){
    if(params.get('key')!=='synthetic-sync')throw Error('Invalid bundle selection');
    const response=await fetch('/api/v3/bundle-meta',{cache:'no-store'});
    if(!response.ok)throw Error('Bundle unavailable');
    const pin=await response.json();
    const d=frames[0]!.map.data,c=pin.contract,i=d.instrument;
    if(c.native_id!==i.security_id||c.segment!==i.exchange_segment||c.right!==i.side||c.expiry!==i.expiry||
       Number(c.strike)!==i.strike||c.lot!==i.lot_size||c.tick_num/c.tick_den!==i.tick_size||c.symbol!==i.symbol||
       !Array.isArray(pin.positions)||pin.positions.length!==frames.length)throw Error('Bundle seed mismatch');
    frames.forEach(({map:{data}},j)=>{
      const position=pin.positions[j];
      if(String(data.seq_no)!==position.ordinal||data.ingest_ts_ns!==position.stamp)throw Error('Bundle cursor mismatch');
      data.contract=c;data.dataset_revision=pin.dataset;data.source_seq=position.source;
      data.wire_subindex=position.part;
    });
  }
  const horizon=frames.at(-1)?.mapper.time;
  // The archive ordinal includes non-book records. Never substitute the socket counter.
  const provenance=binary?frames.map(({map:{data:d}})=>({
    epoch:d.epoch,ingest_ts_ns:d.ingest_ts_ns,seq_no:d.seq_no,subindex:d.subindex,wire_subindex:d.wire_subindex,source_seq:d.source_seq,dataset_revision:d.dataset_revision,microprice:d.microprice
  })):[];
  const detector=new Detector();
  let pinned:Frame|undefined;
  function levels(h:LiveHandlers,f:Frame){
    const {time,bids,asks}=f.mapper;
    h.onLevels({asOf:time,books:[{id,venue:'dhan',timestamp:time,coarse:false,bids:side(bids),asks:side(asks)}]});
    if(f.cursor)showStrong(time,f.cursor.zones);
  }
  if(binary){
    if(rawStart||params.has('from_ns')||params.has('to_ns'))throw Error('Binary replay needs an unfiltered stream');
    frames.length=1;
  }
  if(recorded)frames.splice(0,frames.length,...seed);
  else if(orb){
    const prefix=recovered.get(frames[0]!)??[];
    recovered.delete(frames[0]!);
    frames.unshift(...prefix);
    gaps=frames.slice(1).filter(f=>f.map.data.gapBefore).length;
  }
  let first=frames[0]!,meta=first.map.data.instrument;
  seed=[];
  const initial:State=(archived||recorded)?{index:frames.length-1,depth:first.map.data.level,instrument:meta.exchange_segment==='NSE_EQ'?'EQ':'FNO',playing:false}:orb?{index:frames.length-1,depth:first.map.data.level as State['depth'],instrument:meta.exchange_segment==='NSE_FNO'?'FNO':'EQ',playing:true}:await read<State>('/state');
  const symbol=first.mapper.symbol,checked=new DhanReplayConnector(symbol),tick=meta.tick_size;
  if(!Number.isFinite(tick)||tick<=0||!frames[initial.index])throw Error('Invalid Dhan replay');
  function validate(row:Frame){
    validateBook(row,meta,initial.depth,raw?'raw':recorded||archived?'archive':orb?'orb':'synthetic',checked);
  }
  function validateBook(row:Frame,expected:Frame['map']['data']['instrument'],depth:number,source:string,connector:DhanReplayConnector){
    const data=row.map.data,tick=expected.tick_size;
    if(!Number.isFinite(tick)||tick<=0)throw Error('Invalid tick');
    if(!Number.isSafeInteger(data.level)||data.level<1||data.level>4096||JSON.stringify(data.instrument)!==JSON.stringify(expected)||data.source!==source||(!orb&&!archived&&data.instrument.exchange_segment!=='NSE_'+initial.instrument)||
       row.mapper.time!==data.timestamp||data.level!==depth||(source==='synthetic'&&(row.mapper.bids.length!==depth||row.mapper.asks.length!==depth))||
       (!raw&&(!Number.isFinite(data.ltp)||data.ltp<=0||!Number.isSafeInteger(data.volume)||data.volume<0)))throw Error('Unexpected Dhan frame');
    for(const side of ['bids','asks'] as const){
      const original=data.depth[side==='bids'?'buy':'sell'];
      if(!original.length||original.length>depth||original.length!==row.mapper[side].length)throw Error('Depth count mismatch');
      row.mapper[side].forEach(([p,q],i)=>{
        const r=original[i] as {price:number;quantity:number;orders:number};
        if(r.price!==p||r.quantity!==q||!Number.isSafeInteger(r.orders)||r.orders<0||r.orders>4294967295||q>4294967295||Math.abs(p/tick-Math.round(p/tick))>.001)throw Error('Invalid level');
      });
    }
    if(!raw)data.ltp=tickPrice(data.ltp,tick);
    connector.onMessage(JSON.stringify(row.mapper));row.mapper={symbol:expected.symbol,...connector.snapshot()};
  }
  frames.forEach(validate);
  const id='dhan:'+meta.exchange_segment+':'+meta.security_id;
  let index=initial.index;
  const now=()=>frames[index]!.mapper.time;
  useClocks(()=>performance.now(),now);
  const tape=raw&&evidenceInput?recordedEvidence(evidenceInput,id,tick,binary?pageNow:now,first.mapper.time,params.get('lane')==='estimated',bar,horizon,binary):undefined;
  const calculate=()=>analytics(raw?[]:frames.slice(0,index+1).map(f=>f.map.data),id,tick,raw?now:undefined);
  let stats=calculate();
  let stressCache:{head:Frame;at:number;map:ReturnType<typeof oiStress>}|undefined;
  const side=(levels:[number,number][])=>{
    const prices=Float64Array.from(levels,x=>x[0]);
    return {lo:prices,hi:prices.slice(),usd:Float64Array.from(levels,x=>x[0]*x[1])};
  };

  const digits=Math.min(8,Math.max(2,String(tick).split('.')[1]?.length??0));
  const kind=meta.exchange_segment==='IDX_I'||meta.exchange_segment.endsWith('_EQ')?'spot':meta.side?'option':raw?meta.exchange_segment:'future';
  function rawMetrics(f:Frame){
    tape?.display(f.mapper.time);
    const bid=f.mapper.bids[0]!,ask=f.mapper.asks[0]!,qty=bid[1]+ask[1];
    const total=(rows:[number,number][])=>rows.reduce((sum,[price,size])=>sum+price*size,0);
    const b=total(f.mapper.bids),a=total(f.mapper.asks);
    const peak=(rows:[number,number][])=>rows.reduce((top,x)=>x[1]>top[1]?x:top);
    const wall=(rows:[number,number][])=>{const [price,size]=peak(rows);return size+' @ ₹'+price.toFixed(digits);};
    const micro=(bid[0]*ask[1]+ask[0]*bid[1])/qty;
    const verified=f.map.data.microprice;
    if(verified!==undefined&&(!Number.isFinite(Number(verified))||Math.abs(Number(verified)-micro)>Number.EPSILON*Math.abs(micro)*8))
      throw Error('DepthLens price disagreement');
    return ['MBP '+((b-a)/(b+a)*100).toFixed(2)+'%',t('Micro ₹')+(verified===undefined?micro:Number(verified)).toFixed(4),
      t('Midpoint')+' ₹'+midpoint(f).toFixed(digits+1),t('Largest bid')+' '+wall(f.mapper.bids),t('Largest ask')+' '+wall(f.mapper.asks),
      (tape?'LTP':t('LTP / OHLC / CVD'))+' · '+t('Unavailable')].join('   /   ');
  }
  function describe(s:State){
    const row=frames[index]!.mapper;
    if(guide)showContext(frames[index]!);
    const a=row.asks[0]!,b=row.bids[0]!;
    if(raw){
      bar.dataset.mode='Archive';
      bar.textContent=[symbol,new Date(row.time).toLocaleString('en-IN',{timeZone:INDIA_TIME_ZONE})+' IST',
        row.bids.length+'×'+row.asks.length,t('Bid ₹')+b[0].toFixed(digits),t('Ask ₹')+a[0].toFixed(digits),t('Spread ₹')+(a[0]-b[0]).toFixed(digits)].join(' · ');
      metrics.textContent=rawMetrics(frames[index]!);
      return;
    }
    const sum=stats.summary;
    const imbalance=(b[1]-a[1])/(b[1]+a[1]);
    const micro=(b[0]*a[1]+a[0]*b[1])/(a[1]+b[1]);
    if(archived||recorded)bar.dataset.mode='Archive';else if(orb)bar.dataset.mode='Sampled';else bar.dataset.mode='Synthetic';bar.textContent=[(archived||recorded)?t('RECORDING / ')+new Date(row.time).toLocaleDateString('en-IN',{timeZone:INDIA_TIME_ZONE}):orb?t('ORB · observed snapshots'):t('SYNTHETIC · ')+scenario,symbol,meta.exchange_segment,kind,meta.expiry,meta.strike,meta.side,meta.lot_size?'lot '+meta.lot_size:t('lot unverified'),(index+1)+' / '+frames.length,
      new Date(row.time).toLocaleTimeString('en-GB',{timeZone:INDIA_TIME_ZONE})+' IST',s.depth+' levels',row.bids.length+'×'+row.asks.length,t('Bid ₹')+b[0].toFixed(digits),t('Ask ₹')+a[0].toFixed(digits),
      recorded?t('Recorded depth / waiting for ORB'):frames[index]!.map.data.book_only?'Book only · trade stale or ambiguous · midpoint mark':orb?t('Sampled'):s.playing?t('Playing'):t('Paused')].filter(Boolean).join('   ·   ');
    if(meta.exchange_segment==='IDX_I'){
      bar.textContent=bar.textContent.split('   ·   Bid ')[0];
      metrics.textContent='Spot index · no executable index book or trade flow · linked derivatives require separate evidence';
      return;
    }
    if(frames[index]!.map.data.book_only){
      metrics.textContent=['L1 imbalance '+(imbalance*100).toFixed(2)+'%',t('Micro ₹')+micro.toFixed(4),
        t('Spread ₹')+(a[0]-b[0]).toFixed(digits),'Trade flow unavailable · guidance blocked'].join(' / ');
      return;
    }
    metrics.textContent=['L1 imbalance '+(imbalance*100).toFixed(2)+'%',t('Micro ₹')+micro.toFixed(4),t('Spread ₹')+(a[0]-b[0]).toFixed(digits),t('Volume Δ ')+sum.volume,t('Est. VWAP ')+(sum.vwap?.toFixed(4)??'—'),'POC '+(sum.poc??'—'),t('Est. CVD ')+sum.cvd,t('Unknown ')+sum.unknown,stats.label+t(' prints & footprint · INR')].join('   /   ');
  }
  function send(h:LiveHandlers,state:State,firstRun=false,recoveredCount=0){
    const previous=firstRun?0:stats.prints.length;

    const start=firstRun?0:orb?state.index-recoveredCount:index+1;
    if(firstRun){faults.clear();features.reset();}
    for(let j=start;!replaying()&&j<=state.index;j++){
      const f=frames[j]!,d=f.map.data;
      if(d.gapBefore||d.book_only)features.reset();
      if(d.book_only)continue;
      features.publish({version:1,instrument:id,epoch:d.epoch??0,source:recorded||archived?'archive':orb?'orb':'synthetic',depth:d.level,book:f.mapper,ltp:raw?midpoint(f):d.ltp,tick,volume:d.volume,...(d.last_trade_ms===undefined?{}:{lastTradeMs:d.last_trade_ms})});
    }
    index=state.index;if(!raw)stats=calculate();
    const row=frames[index]!.mapper;
    if(!replaying()){
      describe(state);
      const since=frames[start]?.mapper.time??row.time;
      const marks=stats.absorption.groups.filter(g=>g.t0>=since);
      if(marks.length)h.onAbsorption?.(marks,[]);
    }
    bar.title=raw?t('Midpoint')+t(' = (B₁ + A₁) / 2 · MBP = (ΣB − ΣA) / (ΣB + ΣA) · B,A = p × q'):t('Sampled book. Volume, VWAP, CVD and trade sizes cover retained observations only. No confirmed trade direction. Absorption is estimated. Forced liquidation, funding and long/short data unavailable.');
    if(!replaying()&&(gaps||faults.size))metrics.textContent=t('Gaps: ')+gaps+' / '+(faults.size?t('Indicator error: ')+[...faults].join(', ')+' / ':'')+metrics.textContent;
    if(replaying()){ /* Replay controls own the visible observations. */ }else if(recorded||archived){
      candles?.depth(row.bids,row.asks);
      candles?.update(frames.slice(0,index+1).map(f=>f.map.data),true);
    }else if(orb){
      const a=frames[index]!.map.data;
      candles?.depth(row.bids,row.asks);
      if(a.book_only){
        tradeIdle();levels(h,frames[index]!);markBook(h,frames[index]!);return;
      }
      remember(frames[index]!);
      candles?.update(history.map(([last_trade_ms,ltp])=>({timestamp:a.timestamp,last_trade_ms,ltp,level:a.level,instrument:meta})));
    }else candles?.update(frames.slice(0,index+1).map(f=>f.map.data));
    if(!binary||!replaying())levels(h,frames[index]!);
    if(raw){
      bar.dataset.rawBook='1';
      if(!replaying())markBook(h,frames[index]!);
      return;
    }
    if(frames[index]!.map.data.book_only)return;
    const c=stats.candles('1m',0,Infinity).at(-1)!;
    h.onTick({t:'tick',price:c[4],asOf:now(),instrumentId:id,candles:{[id]:[c[0],c[1],c[2],c[3],c[4],c[5]]}});
    const prints=orb&&!firstRun
      ?stats.prints.filter((_,i)=>stats.printRows[i]!>=start)
      :stats.prints.slice(previous);
    if(prints.length){h.onPrints(prints.map(p=>[p.t,p.id,p.side,p.price,p.usd,null,null,null,p.is_estimated]));h.onFlow?.([...stats.updates.values()].filter(u=>u[1]>=Math.floor(prints[0]!.t/1000)*1000));}
  }
  let seeking=false;
  function markBook(h:LiveHandlers,f:Frame){
    // An MBP midpoint is a reference mark only. Never synthesize a trade or OHLC bar.
    h.onTick({t:'tick',price:midpoint(f),asOf:f.mapper.time,instrumentId:id,candles:{}});
  }
  function installReplay(h:LiveHandlers){
    if(typeof window==='undefined'||(!orb&&!archived))return ()=>{};
    const slider=document.createElement('input');
    slider.type='range';slider.min='0';slider.ariaLabel=t('Depth replay seek');slider.style.cssText='width:116px;vertical-align:middle;cursor:pointer';
    const latest=document.createElement('button');latest.textContent=t('Latest depth');
    bar.before(slider,latest);
    const nav=document.getElementById('india-nav')!;
    const controls=orb?document.getElementById('one-controls'):null;
    if(controls){
      slider.title='Review a retained depth snapshot. Latest returns to the current book.';
      latest.title='Leave depth replay';controls.append(slider,latest);
      slider.id='one-depth-seek';
      slider.addEventListener('one-jump',e=>{
        const stamp=(e as CustomEvent<number>).detail;
        const n=frames.findIndex(row=>row.mapper.time===stamp);
        if(n>=0){slider.value=String(n);slider.dispatchEvent(new Event('input'));}
        else metrics.textContent='Bookmark outside retained depth';
      });
    }else{nav.insertBefore(slider,nav.children[2]??null);slider.after(latest);}
    const seek=(at:number|null)=>window.dispatchEvent(new CustomEvent('mapper-seek',{detail:at}));
    slider.oninput=()=>{const row=frames[Number(slider.value)];if(row){
      if(binary)pinned=row;
      seek(row.mapper.time);
      if(binary)sync();
    }};
    latest.onclick=()=>{seek(null);if(binary)sync();};
    let displayed:Frame|undefined;
    // Only a supervised typed replay verifies its dated option contract.
    const contract=first.map.data.contract;
    // Bind to this archive's position manifest, including the actual dataset revision,
    // epoch and source ordinals. Compute once, only if the user requests a join.
    // A receipt alone cannot select one of two events sharing that nanosecond.
    // Consult the full manifest, including future collisions outside the retained window.
    const ambiguous=new Set<string>();
    if(typed)for(let n=1;n<provenance.length;n++){
      const stamp=provenance[n].ingest_ts_ns;
      if(stamp&&stamp===provenance[n-1].ingest_ts_ns)ambiguous.add(stamp);
    }
    let capture='',started=false;
    if(typed&&contract)chartCursor=()=>{
      if(!started){
        started=true;
        const manifest=provenance.map(p=>[p.dataset_revision,p.epoch,p.ingest_ts_ns,p.seq_no,p.subindex,
          p.wire_subindex,p.source_seq].map(v=>v==null?'':String(v)));
        if(crypto.subtle)void crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(manifest)))
          .then(bytes=>{capture=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');})
          .catch(()=>{capture='';});
      }
      if(!capture)return null;
      const current=replaying()?displayed:frames[index];
      if(closed||!current?.cursor||current.map.data.gapBefore||
        document.getElementById('phase26-feed')?.dataset.state==='held'||
        (replaying()&&(!seeking||current.mapper.time>pageNow())))return null;
      return {contract,stamp:current.cursor.stamp,capture,book:current.mapper,
        epoch:String(current.map.data.epoch),uniqueReceipt:!ambiguous.has(current.cursor.stamp),
        microprice:current.map.data.microprice,
        recent:tape?(from?:number)=>tape.recent(current.mapper.time,from):undefined,
        trail:()=>{
          const out:Frame['mapper'][]=[];
          for(let j=frames.lastIndexOf(current);j>=0&&out.length<64;j--){
            const f=frames[j];if(!f.cursor||f.cursor.identity!==current.cursor!.identity)break;
            out.push(f.mapper);if(f.map.data.gapBefore)break;
          }
          return out.reverse();
        },
        first:frames[0]?.cursor?.stamp,last:frames[index]?.cursor?.stamp,
        seek:stamp=>{
          if(stamp===null){latest.click();return;}
          let i=index;
          while(i>=0&&(!frames[i]?.cursor||BigInt(frames[i].cursor!.stamp)>BigInt(stamp)))i--;
          if(i<0)throw Error('Outside retained premium history');
          slider.value=String(i);slider.dispatchEvent(new Event('input'));
        }};
    };
    let shown=-1;let lastSample=-1;
    function sync(){
      slider.max=String(index);slider.disabled=index===0;
      if(controls&&!replaying()&&slider.dataset.stamp!==String(frames[index]?.mapper.time)){
        slider.dataset.stamp=String(frames[index]?.mapper.time??'');window.dispatchEvent(new Event('one-depth-clock'));
      }
      const replay=replaying();
      if(note&&replay)note.textContent='BLOCKED · historical cursor · current guide suspended';
      latest.hidden=!replay;
      if(controls)slider.dataset.review=String(replay);
      if(!replay||replayPace()!==0)pinned=undefined;
      if(!replay&&!seeking){slider.value=String(index);return;}
      const at=pageNow();
      let n=index;while(n>0&&frames[n]!.mapper.time>at)n--;
      if(binary&&replay){
        if(pinned&&pinned.mapper.time!==at)pinned=undefined;
        if(pinned)n=frames.indexOf(pinned);
        if(n<0||frames[n]!.mapper.time>at){
          displayed=undefined;seeking=true;slider.value='0';
          slider.setAttribute('aria-valuetext',t('Outside retained depth'));
          bar.dataset.mode='Replay';
          bar.textContent=t('REPLAY / Outside retained depth')+(pinned?.cursor?' #'+pinned.cursor.seq:'');
          metrics.textContent=t('Select a retained book or Latest depth');
          return;
        }
        if(replayPace()===0&&!pinned)pinned=frames[n];
      }
      if(replay&&frames[n]!.mapper.time>at){seek(null);return;}
      slider.value=String(n);
      slider.removeAttribute('aria-valuetext');
      if(binary)tape?.advance(at);
      if(displayed===frames[n]&&replay===seeking){tape?.display(at);return;}
      const forward=replay&&seeking&&n>lastSample&&frames[lastSample]===displayed;
      displayed=frames[n];
      shown=frames[n]!.mapper.time;if(controls){slider.dataset.stamp=String(shown);window.dispatchEvent(new Event('one-depth-clock'));}seeking=replay;slider.value=String(n);
      const row=frames[n]!,prefix=frames.slice(0,n+1);
      if(!forward)features.reset();
      for(const f of forward?prefix.slice(lastSample+1):prefix){
        const d=f.map.data;
        if(d.gapBefore||d.book_only)features.reset();
        if(d.book_only)continue;
        features.publish({version:1,instrument:id,epoch:d.epoch??0,source:'archive',depth:d.level,book:f.mapper,ltp:raw?midpoint(f):d.ltp,tick,volume:d.volume,...(d.last_trade_ms===undefined?{}:{lastTradeMs:d.last_trade_ms})});
      }
      lastSample=n;
      if(binary){levels(h,row);h.onHistory?.(true);}
      if(raw||row.map.data.book_only)markBook(h,row);
      candles?.depth(row.mapper.bids,row.mapper.asks);
      const samples=prefix.map(f=>f.map.data).filter(d=>!d.book_only);
      if(samples.length)candles?.update(samples,recorded||archived||replay);
      if(row.map.data.book_only)candles?.hold('Book only · no current trade');
      if(replay){
        bar.dataset.mode='Replay';bar.textContent=t('REPLAY / ')+symbol+' / '+(n+1)+' of '+frames.length+' / '+new Date(shown).toLocaleTimeString('en-GB',{timeZone:INDIA_TIME_ZONE})+' IST';
        if(row.cursor){
          const d=row.map.data;
          bar.textContent+=' · #'+row.cursor.seq+' · '+row.cursor.stamp+' ns · '+t('Bid ₹')+row.mapper.bids[0]![0].toFixed(digits)+' · '+t('Ask ₹')+row.mapper.asks[0]![0].toFixed(digits);
          if(d.seq_no!==undefined)bar.textContent+=' · '+t('Ordinal ')+d.seq_no+'.'+d.subindex;
        }
        metrics.textContent=raw?rawMetrics(row):t('Replay paused or playing / historical depth / alerts disabled');
        tape?.display(at);
      }else if(interrupted&&!recorded)hold(t('Waiting for fresh depth'));
      else describe({...initial,index});
    }
    sync();const timer=window.setInterval(sync,120);
    return ()=>{clearInterval(timer);slider.remove();latest.remove();};
  }
  return {
    kind:'server',
    oiStress:(market,asOf)=>{
      if(market!==id)return;
      const at=Math.min(asOf,now());
      if(stressCache?.head===frames[index]&&stressCache.at===at)return stressCache.map;
      const map=oiStress(frames.slice(0,index+1).map(f=>f.map.data),at);
      stressCache={head:frames[index]!,at,map};
      return map;
    },
    ...(raw?{replayCandles:(tf:string,at:number)=>tape?.candles(tf,0,Infinity,at)??[]}:{}),
    venues:{catalog:async()=>({venues:[{id:'dhan',name:orb?t('ORB reader'):t('Dhan replay'),selected:true,supported:true,recommended:true,status:orb?t('ORB snapshots'):t('offline replay')}],limit:1,recommendedKnown:true}),apply:async()=>{}},
    bootstrap:async()=>({asOf:now(),now:now(),dataMode:'replay',markPrice:raw||frames[index]!.map.data.book_only?midpoint(frames[index]!):frames[index]!.map.data.ltp,markInstrumentId:id,
       markets:[{id,instrumentId:id,venue:'dhan',base:symbol,quote:'INR',marketType:kind,tickSize:tick,symbol}],
       layers:{},steps:{[id]:tick},recorded:{[id]:{first:first.mapper.time,last:now()}},columnMs:1000,timeframes:['1m'],oiReferences:[]}),
    connect(h){
      let timer=0;closed=false;
      h.onOpen();send(h,initial,true);
      const disposeReplay=installReplay(h);
      if(binary){
        const marker=document.createElement('span');
        marker.id='phase26-feed';marker.textContent=t('Loading…');bar.before(marker);
        const feed=new Worker(new URL('./browser/feeds.worker.ts',import.meta.url),{type:'module'});
        let prior=0n,lastRefresh=0,accepted=0n,identity='';
        const seedData=first.map.data;
        const batch=params.get('render')==='batched'&&!evidenceInput?.trades.length&&!evidenceInput?.bars.length;
        let refreshedMinute=-1,finished=false,position:readonly [bigint,bigint]|undefined;
        const stop=(state:string,detail='')=>{
          if(finished||closed)return;
          finished=true;
          if(!accepted)state='held';
          feed.terminate();h.onHistory?.(true);marker.dataset.state=state;marker.textContent=state==='complete'?'✓ #'+marker.dataset.first+'–'+accepted:t('Held')+' · '+t('Last accepted')+' #'+accepted;
          if(state==='held'){
            if(detail)marker.textContent+=' · '+detail;
            const retry=document.createElement('button');
            retry.textContent=t('Restart replay');retry.onclick=()=>location.reload();marker.after(retry);
          }};
        feed.onerror=()=>stop('held');
        feed.onmessage=(event:MessageEvent<import('./browser/phase26-feed.ts').BinaryMessage>)=>{
          const msg=event.data;
          if(finished||closed)return;
          if('status' in msg){
            const r=msg.recovery;
            stop(msg.status,r?r.reason+' '+r.ranges.map(([a,b])=>a+'–'+b).join(', '):'');
            return;
          }
          try{
            const ns=BigInt(msg.stamp),time=Number(ns/1000000n);
            const [source,market,epoch,,,step]=JSON.parse(msg.identity) as string[];
            const origin=provenance[Number(accepted)];
            if(source!=='offline'||market!==msg.market||market!==meta.exchange_segment+':'+meta.security_id||
               epoch!==String(seedData.epoch)||Number(step)!==tick||ns<prior||msg.seq!==String(accepted+1n)||
               (identity&&identity!==msg.identity)||(origin&&(origin.ingest_ts_ns!==msg.stamp||String(origin.epoch)!==epoch))||
               (!accepted&&time!==first.mapper.time))throw Error('Replay identity');
            if(typed&&(!msg.supervised||!seedData.dataset_revision||msg.dataset!==seedData.dataset_revision))throw Error('Wrong dataset');
            if(typed&&!accepted){
              const expected=seedData.contract,actual=msg.contract;
              if(!actual||!expected||Object.keys(actual).length!==Object.keys(expected).length||
                Object.entries(expected).some(([k,v])=>['tick_num','tick_den','lot'].includes(k)
                  ?!Number.isSafeInteger(v)||String(v)!==actual[k]:actual[k]!==v))throw Error('Wrong dated contract');
            }
            const p=msg.provenance;
            if(Boolean(accepted)&&Boolean(position)!==Boolean(p))throw Error('Replay metadata changed');
            if(p){
              const ordinal=BigInt(p.archiveOrdinal),sub=BigInt(p.bookSubindex);
              if(position&&(ordinal<position[0]||(ordinal===position[0]&&sub<=position[1])))throw Error('Replay order');
              if(origin&&((origin.seq_no!==undefined&&String(origin.seq_no)!==p.archiveOrdinal)||
                (origin.subindex!==undefined&&String(origin.subindex)!==p.bookSubindex)||
                (origin.wire_subindex!=null&&String(origin.wire_subindex)!==p.wireSubindex)||
                (origin.source_seq!==undefined&&origin.source_seq!==p.sourceSeq)))throw Error('Replay provenance');
              position=[ordinal,sub];
            }
            const unpack=(a:Float64Array)=>{
              const rows:{price:number;quantity:number;orders:number}[]=[];
              for(let i=0;i<a.length;i+=3)rows.push({price:a[i]!,quantity:a[i+1]!,orders:a[i+2]!});
              return rows;
            };
            const buy=unpack(msg.bids),sell=unpack(msg.asks);
            const pairs=(items:typeof buy):[number,number][]=>items.map(r=>[r.price,r.quantity]);
            const f:Frame={mapper:{time,symbol,bids:pairs(buy),asks:pairs(sell)},
              map:{data:{...origin,...(p?{seq_no:p.archiveOrdinal,subindex:p.bookSubindex,
                wire_subindex:p.wireSubindex??undefined,source_seq:p.sourceSeq}:{}),epoch:seedData.epoch,ingest_ts_ns:msg.stamp,instrument:meta,level:initial.depth,source:'raw',timestamp:time,depth:{buy,sell},ltp:NaN,volume:NaN}}};
            validate(f);
            f.cursor={seq:msg.seq,stamp:msg.stamp,identity:msg.identity,zones:detector.update(f.mapper,midpoint(f),true)};
            if(!accepted){
              if(JSON.stringify(f.mapper.bids)!==JSON.stringify(first.mapper.bids)||JSON.stringify(f.mapper.asks)!==JSON.stringify(first.mapper.asks))throw Error('Replay seed mismatch');
              for(const side of ['buy','sell'] as const){
                if(seedData.depth[side].some((v,i)=>(v as {price:number;orders:number}).orders!==(side==='buy'?buy:sell)[i]?.orders))throw Error('Replay seed orders');
              }
              frames[0]=first=f;
              showStrong(time,f.cursor.zones);
            }else{
              frames.push(f);
              if(frames.length>300){frames.shift();index--;}
            }
            prior=ns;identity=msg.identity;
            if(msg.seq!=='1'){
              if(!replaying())tape?.advance(time);
              send(h,{...initial,index:frames.length-1});
              const current=performance.now();
              // onLevels already posts every open-minute book. Refresh closed history on rollover.
              const minute=Math.floor(time/COLUMN_MS);
              if(!replaying()&&(minute!==refreshedMinute||(!batch&&current-lastRefresh>=120))){
                lastRefresh=current;refreshedMinute=minute;
                // Once the retained window slides, a tail alone would keep evicted columns.
                if(batch&&accepted<300n&&h.onReplayTail)h.onReplayTail();
                else h.onHistory?.(true);
              }
            }
            accepted++;
            marker.dataset.stamp=msg.stamp;
            marker.dataset.first=frames[0]!.cursor!.seq;
            marker.textContent='WS #'+marker.dataset.first+'–'+msg.seq;marker.dataset.seq=msg.seq;marker.dataset.state='playing';
            feed.postMessage(msg.seq);
          }catch{stop('held');}
        };
        feed.postMessage({...(columns?{columns:true}:{}),...(bundle?{transport:'bundle'}:{}),binaryReplay:params.get('speed')??'10',saved:params.get('key')!=='synthetic-memory'});
        return {close(){closed=true;feed.terminate();marker.remove();disposeReplay();},tape(){}};
      }
      if(archived)return {close(){closed=true;disposeReplay();},tape(){}};
      if(orb){
        accept=f=>{
          const d=f.map.data;
          if(identity(d.instrument)!==identity(meta)){location.reload();return;}
          const prefix=recovered.get(f)??[];
          recovered.delete(f);
          const oldest=prefix[0]??f;
          const reset=recorded||d.epoch!==first.map.data.epoch||d.level!==initial.depth;
          if(!reset&&(oldest.mapper.time<now()||oldest.map.data.volume<frames.at(-1)!.map.data.volume||
             oldest.map.data.last_trade_ms!<frames.at(-1)!.map.data.last_trade_ms!))throw Error('Regressing ORB observation');
          if(!reset&&oldest.mapper.time-now()>5000)oldest.map.data.gapBefore=true;
          if(reset){
            if(d.source!=='orb'||d.timestamp<now())throw Error('Out of order transition');
            const old={recorded,first,meta,depth:initial.depth,playing:initial.playing};
            recorded=false;first=f;meta=d.instrument;initial.depth=d.level;initial.playing=true;
            try{validate(f);}catch(e){
              recorded=old.recorded;first=old.first;meta=old.meta;initial.depth=old.depth;initial.playing=old.playing;throw e;
            }
            if(replaying())window.dispatchEvent(new CustomEvent('mapper-seek',{detail:null}));
            gaps=prefix.length?prefix.slice(1).concat(f).filter(r=>r.map.data.gapBefore).length:0;
            frames.splice(0,frames.length,...prefix,f);history=[];
            send(h,{...initial,index:frames.length-1},true);h.onHistory?.(true);return;
          }
          // Backfill updates both the live interval and the historical queries.
          validate(f);
          for(const row of prefix){
            if(row.map.data.gapBefore)gaps++;
            if(!row.map.data.book_only)remember(row);
          }
          if(d.gapBefore)gaps++;
          frames.push(...prefix,f);
          const limit=depthLimit(d.level);
          if(frames.length>limit)frames.splice(0,frames.length-limit);
          send(h,{...initial,index:frames.length-1},false,prefix.length);
          if(prefix.length)h.onLate?.(oldest.mapper.time,d.timestamp+1);
          h.onHistory?.();
        };
        for(const f of pending.splice(0))accept(f);
        return {close(){closed=true;guide?.remove();exposure?.close();disposeReplay();socket?.close();},tape(){}};
      }
      async function sync(){
        try{
          const s=await read<State>('/state');
          if(closed)return;
          if(s.instrument!==initial.instrument||s.depth!==initial.depth||s.index<index){location.reload();return;}
          if(!frames[s.index])throw Error('Missing snapshot');
          if(s.index!==index){send(h,s);h.onHistory?.();}else describe(s);
        }catch{bar.dataset.mode='Held';bar.textContent=t('Dhan replay disconnected · Last snapshot held');}
        if(!closed)timer=window.setTimeout(sync,350);
      }
      void sync();
      return {close(){closed=true;clearTimeout(timer);},tape(){}};
    },
    candles:async(inst,tf,from,to)=>{
      if(inst!==id)return [];
      if(raw)return tape?.candles(tf,from,to,pageNow())??[];
      if(!orb||recorded||period(tf)<60000||!provider.length||replaying())return stats.candles(tf,from,to);
      return mergeHistory(provider,stats.candles('1m',from,Math.min(to,now()+1)),tf,from,to,now());
    },
    columns:async(ids,from,to,stepMs)=>{
      if(!ids.includes(id))return {from,to,stepMs,instruments:[]};
      // Resolve a paused book before reducing equal chart times to their last visible state.
      const end=binary&&replaying()&&pinned?frames.indexOf(pinned):index;
      const selected:Frame[]=[];
      for(let i=0;i<=end;i++){
        const f=frames[i]!,time=f.mapper.time;
        if(time<from||time>=to||(binary&&replaying()&&time>pageNow()))continue;
        if((binary||orb)&&selected.at(-1)?.mapper.time===time)selected.pop();
        selected.push(f);
      }
      const size=selected.reduce((total,r)=>total+r.mapper.bids.length+r.mapper.asks.length,0);
      const bins=new Int32Array(size),bid=new Float32Array(size),ask=new Float32Array(size),times:number[]=[],counts:number[]=[];
      let offset=0;
      for(const {mapper:f} of selected){
        times.push(f.time);counts.push(f.bids.length+f.asks.length);
        for(let i=f.bids.length-1;i>=0;i--){const level=f.bids[i]!;bins[offset]=Math.round(level[0]/tick);bid[offset++]=level[0]*level[1];}
        for(const level of f.asks){bins[offset]=Math.round(level[0]/tick);ask[offset++]=level[0]*level[1];}
      }
      return {from,to,stepMs,instruments:[{id,step:tick,times,counts,samples:times.map(()=>1),bins,bid,ask}]};
    },

    oi:async(inst,tf,from,to,usd)=>inst!==id||usd?[]:oiBars(frames.slice(0,index+1).map(f=>f.map.data),tf,from,to),
    prints:async(from,to,min=0)=>(tape??stats).prints.filter(p=>p.t>=from&&p.t<to&&(!binary||p.t<=pageNow())&&p.usd>=min),
    longShort:async()=>({id,population:null,periodMs:0,points:[],status:'unsupported'}),
    flow:async(ids,from,to)=>(tape??stats).flow.frame(ids,from,to),
    footprint:async(inst,tf,from,to,step,cuts)=>(tape??stats).fp.query(inst,from,to,period(tf),step,cuts),
    sizes:async(ids,windows,cuts)=>(tape??stats).fp.sizes(ids,windows,cuts),
    profile:async(ids,from,to,step)=>nativeProfile((tape??stats).fp.profile(ids,from,to,step),tape?.classified??stats.trades),
    range:async(ids,from,to,band,step)=>(tape??stats).fp.range(ids,from,to,band,step),
    valueAreas:async(ids,windows,step,share)=>(tape??stats).fp.valueAreas(ids,windows,step,share),
    absorption:async(ids,mins,from,to,limit)=>stats.absorption.ask(ids,mins,from,Math.min(to,pageNow()+1),limit),
    absorptionProfile:async(ids,mins,from,to,step)=>stats.absorption.profile(ids,mins,from,Math.min(to,pageNow()+1),step)
  };
}
