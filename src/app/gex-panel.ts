// Local, read-only reports. Keep the underlying on its own scale on CE/PE charts.
import {repriceSelection} from '../../backend/gex.ts';
import {validOptionSpread,type Session} from '../../backend/gex-session.ts';
import {comparePaperContracts,type PaperOption} from '../../backend/gex-paper.ts';
import {boardStyle,drawSession,expiryBoard,type ExposureView} from './gex-heat.ts';

type Result=ReturnType<Session['push']>;
export type Report={schema:string;policyHash:string;inputHash:string;ordinal:number;asOf:string;underlying:string}&
  ((Result&{status:'RESEARCH'})|{status:'BLOCKED';levels:null;reason:string});
type Point={asOf:string;levels:{segment:string;underlying:string;master:string;calendar:string}|null;
  metrics?:{validUntil:string;capture:string|null;sequenceCoverage:string;options:Pick<PaperOption,'key'|'strike'|'expiry'|'right'|'lot'|'tick'>[]}};
export type GexCursor={contract:Record<string,unknown>;stamp:string;capture:string;epoch?:string;uniqueReceipt?:boolean;book?:import('./gex-cockpit-model.ts').DepthBook;
  recent?:(from?:number)=>{time:number;price:number;qty:number;side:string;estimated:boolean}[];
  trail?:()=>(import('./gex-cockpit-model.ts').DepthBook & {time:number})[];microprice?:string;
  seek?:(stamp:string|null)=>void;first?:string;last?:string};

const time=(x:string)=>/^\d{1,19}$/.test(x)&&typeof x==='string';
export function atCursor(rows:Point[],cursor:GexCursor){
  const c=cursor.contract,stamp=BigInt(cursor.stamp);
  let lo=0,hi=rows.length;
  while(lo<hi){
    const mid=Math.floor((lo+hi)/2);
    if(BigInt(rows[mid].asOf)<=stamp)lo=mid+1;else hi=mid;
  }
  const r=rows[lo-1],l=r?.levels,m=r?.metrics;
  if(!l||!m)throw Error('No available snapshot or a gap at this cursor');
  if(c.segment!==l.segment||c.underlying!==l.underlying||c.master!==l.master||c.calendar!==l.calendar||
    !m.options?.some(a=>a.key===c.segment+':'+c.native_id&&a.expiry===c.expiry&&a.right===c.right&&
      a.strike===Number(c.strike)&&a.lot===c.lot&&a.tick===Number(c.tick_num)/Number(c.tick_den)))
    throw Error('Chart contract, master or calendar mismatch');
  if(!cursor.capture||m.capture!==cursor.capture||m.sequenceCoverage!=='complete')throw Error('Archive provenance or sequence coverage mismatch');
  if(!time(m.validUntil)||stamp>BigInt(m.validUntil))throw Error('Snapshot has expired at this cursor');
  return lo-1;
}

// Parsed reports are immutable for the life of the loaded file. Verify each displayed
// observation once, including the independent research and legacy popup paths.
const checked=new WeakSet<Report>();
export function verifyExposure(row:Report){
 if(!row.levels||checked.has(row)||!row.metrics.options)return;
 const l=row.levels;
 const projected=repriceSelection(l,row.metrics.options,l.expiries.map(e=>e.expiry),null);
 const close=(a:number,b:number)=>Number.isFinite(a)&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b));
 const match=(a:typeof l|typeof l.expiries[number],b:typeof a)=>
   a.callWall===b.callWall&&a.putWall===b.putWall&&close(a.net,b.net)&&close(a.gross,b.gross)&&
   a.strikes.length===b.strikes.length&&a.strikes.every((r,i)=>r.strike===b.strikes[i].strike&&
     close(r.CE,b.strikes[i].CE)&&close(r.PE,b.strikes[i].PE))&&
   a.flips.length===b.flips.length&&a.flips.every((v,i)=>Math.abs(v-b.flips[i])<=l.tolerance);
 if(!match(l,projected)||l.nearestZeroGamma!==projected.nearestZeroGamma||l.regime!==projected.regime||
   l.expiries.length!==projected.expiries.length||l.expiries.some((e,i)=>{
     const x=projected.expiries[i];
     return e.expiry!==x.expiry||!match(e,x)||e.maxPain.levels.length!==x.maxPain.levels.length||
       e.maxPain.levels.some((k,j)=>k!==x.maxPain.levels[j]);
   }))throw Error('Reported exposure disagrees with repriced contracts');
 checked.add(row);
}

export function readReports(text:string,mode:'archive'|'publication'='archive'){
  const rows:Report[]=text.trim().split(/\r?\n/).map(s=>JSON.parse(s));
  let pin='',last=0n,domain='',previous=0n;
  const digest=(v:string)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
  for(const [i,r] of rows.entries()){
    if(r?.schema!=='india-session-v1'||typeof r.underlying!=='string'||!r.underlying||
      (mode==='publication'&&rows.length===1?(!Number.isSafeInteger(r.ordinal)||r.ordinal<1):r.ordinal!==i+1)||!digest(r.inputHash)||!digest(r.policyHash)||r.policyHash!==rows[0].policyHash||
      r.underlying!==rows[0].underlying||!time(r.asOf)||BigInt(r.asOf)<=last)throw Error('Invalid or mixed session, time or order');
    last=BigInt(r.asOf);
    if(r.status==='BLOCKED'&&r.levels===null&&typeof r.reason==='string')continue;
    if(r.status!=='RESEARCH'||!r.metrics)throw Error('Unknown report state');
    const l=r.levels,m=r.metrics;
    const identity=JSON.stringify([l.segment,l.master,l.calendar,m.capture,m.sequenceCoverage,m.filter,m.futureKey,m.sessionOpen,m.sessionClose,m.futureEnd]);
    if(m.capture!=null&&!digest(m.capture))throw Error('Invalid capture');
    if(m.depthGroup){
      const {clock,lines}=m.depthGroup;
      if(!m.capture||m.sequenceCoverage!=='complete'||clock.asOf!==r.asOf||clock.master!==l.master||clock.calendar!==l.calendar||
        clock.open!==m.sessionOpen||clock.futureKey!==m.futureKey||clock.maxAge!==m.maxQuoteAgeNs||
        !Array.isArray(lines)||lines.some(line=>JSON.parse(line).dataset_revision!==m.capture))throw Error('Unrelated depth capture');
    }
    if(!pin)pin=identity;
    if(identity!==pin||!l.master||!l.calendar||l.guidance!==false||l.asOf!==r.asOf||l.underlying!==r.underlying||
      ![l.spot,l.net,l.gross].every(Number.isFinite)||l.spot<=0||l.gross<=0||
      !Array.isArray(l.flips)||!l.flips.every(Number.isFinite)||!Array.isArray(l.expiries)||!l.expiries.length||
      !Array.isArray(l.strikes)||!l.strikes.length||!Array.isArray(m.history)||
      ![l,...l.expiries].every(e=>Array.isArray(e.strikes)&&e.strikes.every(s=>[s.strike,s.CE,s.PE].every(Number.isFinite)))||
      !Number.isFinite(m.coveragePct)||m.coveragePct!==100)throw Error('Invalid levels or incomplete declared universe');
    if(m.sequenceCoverage==='complete'){
      const seq=m.sequence;
      if(!seq?.domain||!time(seq.value)||BigInt(seq.value)<1n||
        (!domain&&seq.reset!==undefined)||(domain===seq.domain&&(seq.reset!==undefined||BigInt(seq.value)!==previous+1n))||
        (domain&&domain!==seq.domain&&(typeof seq.reset?.reason!=='string'||!seq.reset.reason.trim()))||
        (domain&&domain!==seq.domain&&seq.reset?.previousDomain!==domain))throw Error('Gap in complete report');
      domain=seq.domain;previous=BigInt(seq.value);
    }
    if(m.options!==undefined&&(!Array.isArray(m.options)||m.options.length!==l.contractCount||
      new Set(m.options.map(o=>o.key)).size!==m.options.length||!time(m.validUntil)||BigInt(m.validUntil)<last||
      m.options.some(o=>!o.key.startsWith(l.segment+':')||!['CE','PE'].includes(o.right)||!time(o.observed)||
        BigInt(o.observed)>last||!time(o.settlement)||BigInt(o.settlement)<=last||!Number.isSafeInteger(o.lot)||
        !Number.isSafeInteger(o.units)||o.units<0||![o.delta,o.gamma,o.theta,o.vega].every(Number.isFinite)||
        o.gamma<0||o.vega<0||(o.right==='CE'?o.delta<0:o.delta>0)||!l.expiries.some(e=>e.expiry===o.expiry)||
        !time(m.maxQuoteAgeNs)||last-BigInt(o.observed)>BigInt(m.maxQuoteAgeNs)||
        ((o.bid!==null||o.ask!==null)&&!validOptionSpread(o.bid,o.ask,o.tick))||
        ![o.strike,o.iv,o.tick,o.lot].every(v=>Number.isFinite(v)&&v>0))))throw Error('Invalid or expired contract details');
  }
  return rows;
}

const fmt=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)?x.toLocaleString('en-IN',{maximumFractionDigits:5}):'—';
const ist=(x:string)=>new Date(Number(BigInt(x)/1000000n)).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',hour12:false});
function el<K extends keyof HTMLElementTagNameMap>(tag:K,label=''){
  const e=document.createElement(tag);e.textContent=label;return e;
}
function button(title:string,action:()=>void){
  const b=el('button',title);b.onclick=action;return b;
}

export function mountGex(nav:HTMLElement,cursor:()=>GexCursor|null=()=>null){
  const open=button('GEX · Offline',show);
  open.style.cssText='margin-right:12px;background:#102633;color:#8ce4ee;border:1px solid #36768a;border-radius:5px;cursor:pointer';
  const dock=button('One chart',async()=>{
    dock.disabled=true;
    try{const {openCockpit}=await import('./gex-cockpit.ts');openCockpit(nav,cursor);}
    finally{dock.disabled=false;}
  });
  dock.style.cssText=open.style.cssText;
  if(location.origin==='http://127.0.0.1:63863'&&new URLSearchParams(location.search).get('feed')==='raw'){
    const live=button('LIVE',async()=>{
      const {openCockpit}=await import('./gex-cockpit.ts');
      openCockpit(nav,cursor,true);
    });
    live.style.cssText=open.style.cssText+';font-weight:700;color:#75f4cc';
    live.title='Open ORB • show saved candles if disconnected';
    nav.append(live);
  }
  nav.append(dock,open);
  function show(){
    if(document.getElementById('gex-session'))return;
    const d=el('dialog');d.id='gex-session';d.setAttribute('aria-label','GEX research');
    const style=el('style',boardStyle+`
#gex-session{--muted:#9daec2;background:#0b0e14;color:#deebf6;border:1px solid #334155;border-radius:10px;padding:16px;width:min(1040px,91vw);max-height:87vh;font:13px/1.5 system-ui;overflow:auto;white-space:normal;box-sizing:border-box}
#gex-session::backdrop{background:#02061788}
#gex-session button,#gex-session input,#gex-session select{font:inherit;border:1px solid #344158;background:#11161f;color:#d8e5f0;padding:4px 8px;border-radius:5px;max-width:100%;box-sizing:border-box}
#gex-session button{cursor:pointer}
#gex-session button:hover,#gex-session [aria-pressed=true]{color:#8eeaff;border-color:#06b6d4;background:#102633}
#gex-session header,#gex-session nav,#gex-session section{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:9px}
#gex-session header strong{letter-spacing:1.1px;margin-right:auto}
#gex-session pre{background:#11161f;padding:12px;overflow:auto;max-height:43vh;font:13px/1.65 ui-monospace,Consolas,monospace}
#gex-session pre:empty{display:none}
#gex-session canvas{display:block;box-sizing:border-box;background:#101620;width:100%;height:clamp(230px,39vh,430px);touch-action:none}
#gex-session label{font-size:12px;color:#b6c5d5;display:grid;gap:3px}
#gex-session input[type=number]{width:104px}
#gex-session p{margin:6px 0;color:#adbed1}
#gex-session[data-blocked=true]{border:2px solid #f59e0b}
#gex-session[data-blocked=true] p{color:#fbb946}
#gex-session input[type=range]{padding:0;width:100%;accent-color:#06b6d4}
#gex-session small{color:#98a9be}
`);
    const header=el('header'),input=el('input'),status=el('p','Load an offline GEX session report · independent clock');
    input.type='file';input.accept='.ndjson,.jsonl';input.ariaLabel='Local GEX session';
    const slider=el('input');slider.type='range';slider.min='0';slider.hidden=true;slider.ariaLabel='GEX snapshot';
    const tabs=el('nav'),surface=el('div'),body=el('pre'),tools=el('section');
    const follow=button('Follow chart',()=>{linked=!linked;update();});
    follow.hidden=true;
    header.append(el('strong','OPTIONS   /   GEX RESEARCH'),input,follow,button('Close',()=>d.close()));
    d.append(style,header,status,slider,tabs,tools,surface,body);document.body.append(d);d.showModal();
    let generation=0,rows:Report[]=[],view='Overview',linked=false,zoom=1,pan=0;
    let lastCursor='',mode:ExposureView='Net',locked='',observer:ResizeObserver|undefined;
    const journal:{index:number;time:string;id:string;status:string;note:string;inputHash:string;policyHash:string}[]=[];
    const plan=new Map<string,string>();
    const timer=window.setInterval(()=>{
      if(!linked)return;
      const stamp=cursor()?.stamp??'';
      if(stamp!==lastCursor)update();
    },150);
    d.onclose=()=>{generation++;clearInterval(timer);observer?.disconnect();d.remove();};
    function clear(){
      observer?.disconnect();tools.replaceChildren();surface.replaceChildren();body.textContent='';d.dataset.blocked='false';
    }
    function block(reason:string){clear();d.dataset.blocked='true';status.textContent='BLOCKED · '+reason;}
    input.onchange=async()=>{
      const file=input.files?.[0],id=++generation;
      clear();tabs.replaceChildren();slider.hidden=true;follow.hidden=true;linked=false;rows=[];locked='';plan.clear();journal.length=0;
      status.textContent='Choose a local session report';
      if(!file)return;
      try{
        if(file.size>32*1024*1024)throw Error('File exceeds 32 MiB');
        const text=await file.text();if(id!==generation)return;
        rows=readReports(text);
        slider.max=String(rows.length-1);slider.value=slider.max;follow.hidden=false;
        view='Overview';mode='Net';zoom=1;pan=0;
        for(const title of ['Overview','Profiles','Session heat','Expiry board','Strikes','Expiries','Paper plan','Journal','History','Audit']){
          tabs.append(button(title,()=>{view=title;update();}));
        }
        update();
      }catch(e){if(id===generation)block(e instanceof Error?e.message:'Invalid session report');}
    };
    slider.oninput=update;
    function update(){
      clear();
      slider.hidden=linked;follow.textContent=linked?'Independent clock':'Follow chart';
      for(const b of tabs.querySelectorAll('button'))b.ariaPressed=String(b.textContent===view);
      try{
        let index=Number(slider.value);
        if(linked){
          const c=cursor();lastCursor=c?.stamp??'';
          if(!c)throw Error('A verified typed archive book is required');
          index=atCursor(rows,c);
        }
        const r=rows[index];
        if(!r.levels){block(r.reason);return;}
        verifyExposure(r);const {levels:l,metrics:m}=r;
        status.textContent=[r.underlying,ist(r.asOf)+' IST',linked?'Chart book · '+lastCursor+' ns':'Independent clock',
          'OI age '+fmt(m.oiAgeSeconds)+'s','Quotes '+fmt(m.quoteAgeSeconds)+'s',fmt(m.coveragePct)+'% selected legs','Sign assumed CE+ PE−'].join('  /  ');
        if(view==='Audit'||view==='History'){
          body.textContent=JSON.stringify(view==='History'?m:{inputHash:r.inputHash,policyHash:r.policyHash,master:l.master,
            calendar:l.calendar,model:l.model,modelInputs:m.modelInputs,books:l.books,flips:l.flipDiagnostics},null,2);return;
        }
        if(view==='Strikes'||view==='Expiries'){
          body.textContent=view==='Strikes'?l.strikes.map(a=>[fmt(a.strike),'CE '+fmt(a.CE),'PE '+fmt(a.PE)].join('    ')).join('\n'):
            l.expiries.map(a=>[a.expiry,'Net '+fmt(a.net),'Call '+fmt(a.callWall),'Put '+fmt(a.putWall),
            'Zero γ '+(a.flips?.map(fmt).join(' / ')||'—'),'Pain '+(a.maxPain?.levels.map(fmt).join(' / ')||'—'),
            '25Δ skew (pp) '+fmt(a.skew25d==null?null:a.skew25d*100)].join('    ')).join('\n');return;
        }
        if(view==='Overview'){
          body.textContent=['Spot   '+fmt(l.spot)+'     '+l.regime+'     '+l.units,'Net   '+fmt(l.net)+'     Gross   '+fmt(l.gross),
            'Call wall   '+fmt(l.callWall)+'     Put wall   '+fmt(l.putWall),'Zero gamma   '+(l.flips.map(fmt).join(' / ')||'No crossing in tested band'),
            ...Object.entries(m).filter(([,v])=>typeof v!=='object'||v===null).map(([k,v])=>k.padEnd(25)+(typeof v==='string'?v:fmt(v)))].join('\n');return;
        }
        if(view==='Journal'){
          tools.append(button('Bookmark snapshot',()=>{record('BOOKMARK','',index);update();}),button('Save journal',()=>{
            const url=URL.createObjectURL(new Blob([JSON.stringify(journal,null,2)],{type:'application/json'}));
            const a=el('a');a.href=url;a.download='gex-paper.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
          }));
          surface.append(el('p','Local paper notes · Save before closing or changing reports.'));
          for(const j of journal.filter(x=>!linked||x.index<=index)){
            surface.append(button(ist(j.time)+' · '+j.status+' '+j.id,()=>{linked=false;slider.value=String(j.index);view='Profiles';update();}),el('p',j.note));
          }
          return;
        }
        const paper=view==='Paper plan';
        if(!paper){
          for(const kind of ['Net','Call','Put','Unsigned'] as const){
            const b=button(kind,()=>{mode=kind;update();});b.ariaPressed=String(mode===kind);tools.append(b);
          }
          tools.append(el('small','INR / 1% move · positive in green · negative in red'));
        }
        if(view==='Expiry board'){expiryBoard(surface,l,mode);return;}
        const canvas=el('canvas');
        canvas.ariaLabel='Underlying spot and GEX by strike';
        const caption=el('p','Spot '+fmt(l.spot)+'   /   CE wall '+fmt(l.callWall)+'   /   PE wall '+fmt(l.putWall)+
          (mode==='Unsigned'&&!paper?'':'   /   Zero γ '+(l.flips.map(fmt).join(' · ')||'none in band'))+
          '   /   Basis '+fmt(m.basis)+'   /   ORB '+fmt(m.orbLow)+' – '+fmt(m.orbHigh));
        const hint=el('small','Underlying only · White spot   /   Red call wall   /   Green put wall   /   Amber nearest zero γ   /   ● 15m   ■ 30m   ▲ 60m');
        surface.append(caption,canvas,hint);
        const marks:{price:number;label:string;color:string}[]=[];
        const mark=(price:number|null,label:string,color:string)=>{if(price!=null)marks.push({price,label,color});};
        if(!paper){
          mark(m.orbHigh,'ORH','#06b6d4');mark(m.orbLow,'ORL','#06b6d4');
          mark(m.expectedUpper,'EM+','#cbd5e1');mark(m.expectedLower,'EM−','#cbd5e1');
        }
        let inverse:((py:number)=>number)|undefined;
        const draw=()=>{inverse=drawSession(canvas,rows.slice(0,index+1),l,m.history,paper?'Net':mode,view==='Session heat',marks,zoom,pan);};
        tools.append(button('−',()=>{zoom=Math.max(.25,zoom/1.4);draw();}),button('+',()=>{zoom=Math.min(50,zoom*1.4);draw();}),
          button('↑',()=>{pan+=.2;draw();}),button('↓',()=>{pan-=.2;draw();}),button('Fit',()=>{zoom=1;pan=0;draw();}));
        if(paper){
          if(!m.options||!m.modelInputs)throw Error('Recalculate this older report for paper comparisons');
          paperPlan(index,r,draw,marks,canvas,py=>inverse?.(py));
        }
        observer=new ResizeObserver(draw);observer.observe(canvas);draw();
      }catch(e){block(e instanceof Error?e.message:'Unavailable snapshot');}
    }
    function record(state:string,note:string,index:number){
      const r=rows[index];
      journal.push({index,time:r.asOf,id:locked,status:state,note,inputHash:r.inputHash,policyHash:r.policyHash});
    }
    function paperPlan(index:number,r:Report&Result,draw:()=>void,marks:{price:number;label:string;color:string}[],
      canvas:HTMLCanvasElement,price:(py:number)=>number|undefined){
      const {levels:l,metrics:m}=r;
      const inputs=el('section'),choice=el('select'),result=el('section'),note=el('p');
      choice.ariaLabel='Option side';
      for(const side of ['CE','PE'])choice.append(el('option',side));
      choice.value=plan.get('side')??'CE';
      inputs.append(choice);
      const field=(title:string,initial='')=>{
        const label=el('label',title),input=el('input');
        input.type='number';input.step='any';input.value=plan.get(title)??initial;
        input.oninput=()=>{plan.set(title,input.value);reprice();};
        label.append(input);inputs.append(label);return input;
      };
      const target=field('Spot target'),stop=field('Spot stop'),minutes=field('Hold · min','15'),lots=field('Lots','1'),
        rr=field('Min net R:R','1'),fees=field('Fees ₹ · total'),slip=field('Slip ₹/unit/side');
      surface.append(el('p','Paper only · Snapshot ask entry · modeled exit at theoretical mid less half the current spread, rounded down. Set total round-trip charges and per-side slippage. Depth and fills unverified. Drag the target or stop, or enter spot prices.'),inputs,note,result);
      choice.onchange=()=>{plan.set('side',choice.value);reprice();};
      let dragging:HTMLInputElement|undefined;
      canvas.onpointerdown=e=>{
        const v=price(e.offsetY);if(v===undefined)return;
        dragging=(v>l.spot)===(choice.value==='CE')?target:stop;
        canvas.setPointerCapture(e.pointerId);move(e);
      };
      function move(e:PointerEvent){
        const v=price(e.offsetY);
        if(!dragging||v===undefined||v<=0)return;
        dragging.value=String(Number(v.toFixed(6)));dragging.dispatchEvent(new Event('input'));
      }
      canvas.onpointermove=move;canvas.onlostpointercapture=()=>{dragging=undefined;};
      function reprice(){
        result.replaceChildren();body.textContent='';marks.length=0;
        if(target.valueAsNumber>0)marks.push({price:target.valueAsNumber,label:'Target',color:'#10b981'});
        if(stop.valueAsNumber>0)marks.push({price:stop.valueAsNumber,label:'Stop',color:'#ef4444'});
        draw();d.dataset.blocked='true';
        const hold=minutes.valueAsNumber;
        if(![target,stop,minutes,lots,rr,fees,slip].every(f=>f.value!==''&&Number.isFinite(f.valueAsNumber))||
          !Number.isInteger(hold)||hold<=0||hold>1440||fees.valueAsNumber<0||slip.valueAsNumber<0||rr.valueAsNumber<1){
          note.textContent='WAIT · Enter valid levels, whole minutes, nonnegative costs and minimum R:R ≥ 1.';return;
        }
        const at=String(BigInt(r.asOf)+BigInt(hold)*60000000000n);
        const request={underlying:r.underlying,right:choice.value==='CE'?'CE' as const:'PE' as const,
          spotEntry:l.spot,spotTarget:target.valueAsNumber,spotStop:stop.valueAsNumber,
          entryAt:r.asOf,targetAt:at,stopAt:at,lots:lots.valueAsNumber,minimumNetRR:rr.valueAsNumber,
          costs:{entryFixed:fees.valueAsNumber,exitFixed:0,perUnitSlippage:slip.valueAsNumber},
          maxQuoteAgeNs:m.maxQuoteAgeNs,rate:m.modelInputs.rate,dividend:m.modelInputs.dividend,
          options:m.options,ivShocks:[-.02,0,.02]};
        try{
          const report=comparePaperContracts(request);
          const selected=report.candidates.find(a=>a.key===locked);
          const invalid=locked&&selected?.status!=='ELIGIBLE';
          const state=invalid?'INVALIDATED':report.status;
          note.textContent=[state,locked?'Locked '+locked:'No selection',...report.reasons].join(' · ');
          d.dataset.blocked=String(state!=='PAPER');
          const noteText=JSON.stringify({entry:l.spot,target:request.spotTarget,stop:request.spotStop,hold,lots:request.lots,
            costs:request.costs,minimumRR:request.minimumNetRR,selection:selected??null,reasons:report.reasons});
          result.append(button('Log scenario',()=>{record(state,noteText,index);note.textContent+=' · Saved in Journal';}));
          if(locked)result.append(button('Unlock',()=>{locked='';reprice();}));
          const byKey=new Map(m.options.map(o=>[o.key,o]));
          const lines=['Strike · expiry · ID    Ask → modeled target / stop    Net ₹ gain / loss    R:R    Stress target −2 / flat / +2 IV points'];
          for(const a of report.candidates){
            const o=byKey.get(a.key)!;
            const text=[fmt(a.strike),a.right,a.expiry,a.key].join(' ');
            if(a.status==='ELIGIBLE'&&!locked)result.append(button('Lock '+text,()=>{locked=a.key;reprice();}));
            lines.push(text+'    '+(a.status==='BLOCKED'?a.reasons.join(', '):
              [fmt(a.entryPremium)+' → '+fmt(a.target.premium)+' / '+fmt(a.stop.premium),
              fmt(a.target.net)+' / '+fmt(a.stop.net),fmt(a.netRiskReward),a.stress.map(x=>fmt(x.target)).join(' / ')].join('    ')));
            if(a.key===locked&&a.status==='ELIGIBLE')lines.push('Δ '+fmt(o.delta)+'   Γ '+fmt(o.gamma)+'   θ/day '+fmt(o.theta)+'   ν/pp '+fmt(o.vega)+'   IV '+fmt(o.iv*100)+'%   Spread '+fmt(o.ask!-o.bid!));
          }
          body.textContent=lines.join('\n');
        }catch{note.textContent='BLOCKED · Invalid scenario or report data';}
      }
      reprice();
    }
  }
}
