// Integrated, offline-only paper planner. It renders inside the cockpit and does
// not create a modal, contact a broker, or place an order.
import {paperWhatIf,comparePaperContracts,type PaperInput,type PaperOption} from '../../backend/gex-paper.ts';
import {priceOption} from '../../backend/gex.ts';
import {summarizeResearch,type ResearchRecord} from '../../backend/gex-research.ts';

export interface PaperDeskSnapshot {
  guide?:{key:string;request:PaperInput}|null;
  identity:string; asOf:string; underlying:string; spot:number; rate:number; dividend:number;
  maxQuoteAgeNs:string; options:PaperOption[]; modelVersion:string; inputHash:string;
  marks?:{orbHigh?:number;orbLow?:number;callWall?:number;putWall?:number;atr?:number};
}
export interface PaperDesk {
  update(snapshot:PaperDeskSnapshot):void;
  /** A chart drag adapter may set underlying handles. Option premiums are never used as chart levels. */
  setSpotLevel(level:'entry'|'stop'|'target1'|'target2',value:number):void;
  destroy():void; records():readonly ResearchRecord[];
}
const element=<K extends keyof HTMLElementTagNameMap>(tag:K,text='')=>{const node=document.createElement(tag);node.textContent=text;return node;};
const number=(value:number|null)=>value===null?'—':value.toLocaleString('en-IN',{maximumFractionDigits:2});
const asNs=(value:string,label:string)=>{if(!/^[1-9]\d{0,18}$/.test(value))throw Error('invalid '+label);return BigInt(value);};

/** Creates a synchronized paper desk. `update` must be called with one immutable report snapshot. */
export function mountPaperDesk(host:HTMLElement,initial:PaperDeskSnapshot):PaperDesk {
  const root=element('section');root.className='gex-paper-desk';
  root.style.cssText='display:grid;gap:8px;color:#dce7f3;background:#11161f;border:1px solid #334155;border-radius:7px;padding:9px;font:12px/1.4 system-ui';
  const controls=element('div'),summary=element('p'),output=element('pre'),journal=element('pre');
  controls.style.cssText='display:flex;flex-wrap:wrap;gap:6px;align-items:end';output.style.cssText=journal.style.cssText='margin:0;white-space:pre-wrap;overflow:auto';
  root.append(element('strong','PAPER PLAN · OFFLINE RESEARCH'),controls,summary,output,journal);host.replaceChildren(root);
  let snapshot=initial,selected='',manual=false;const records:ResearchRecord[]=[];
  const side=element('select');for(const value of ['CE','PE'])side.append(element('option',value));
  const field=(name:string,value:string)=>{const label=element('label',name+' '),input=element('input') as HTMLInputElement;input.type='number';input.step='any';input.value=value;input.style.width='82px';label.append(input);controls.append(label);return input;};
  controls.append(element('label','Side '));controls.lastElementChild!.append(side);
  const entry=field('Entry',String(initial.spot)),stop=field('Stop',String(initial.marks?.orbLow??initial.spot*.995));
  const target1=field('Target 1',String(initial.marks?.callWall??initial.spot*1.005)),target2=field('Target 2',String(initial.spot*1.01));
  const hold=field('Hold min','15'),lots=field('Lots','1'),fees=field('Fees ₹','0'),slippage=field('Slip/unit','0'),minimumRR=field('Min R:R','1');
  const shock=field('IV shock pp','2'),budget=field('Debit cap ₹','');
  budget.placeholder='Optional';
  const depth=element('input');depth.type='checkbox';
  const depthLabel=element('label','Require ask depth ');depthLabel.append(depth);controls.append(depthLabel);
  const select=element('select') as HTMLSelectElement, log=element('button','Log selected scenario');
  select.ariaLabel='Eligible paper contract';controls.append(select,log);
  const chart=element('canvas'),stress=element('div'),help=element('small','Underlying points · drag any line or edit the level. Quotes are observed at snapshot spot. Other entries use modeled ask. Depth and impact unverified. Enter round-trip fees and per-side slippage.');
  chart.width=1400;chart.height=220;chart.style.cssText='display:block;width:100%;height:220px;touch-action:none;cursor:ns-resize;background:#08111c';
  root.insertBefore(help,summary);root.insertBefore(chart,summary);root.append(stress);
  const handles=[entry,stop,target1,target2];
  const origin=element('small'),restore=element('button','Use decision guide');
  controls.append(restore);root.insertBefore(origin,help);
  function defaults(){
    const g=snapshot.guide,q=g?.request;
    selected=g?.key??'';manual=false;drag=undefined;
    side.value=q?.right??'CE';
    entry.value=String(snapshot.spot);
    stop.value=String(q?.spotStop??snapshot.marks?.orbLow??snapshot.spot*.995);
    target1.value=String(q?.spotTarget??snapshot.marks?.callWall??snapshot.spot*1.005);
    const second=q?q.spotTarget+(q.spotTarget-q.spotEntry)*.5:snapshot.spot*1.01;
    target2.value=String(second>0?second:target1.value);
    hold.value=String(q?Number(BigInt(q.targetAt)-BigInt(q.entryAt))/60e9:15);
    lots.value=String(q?.lots??1);minimumRR.value=String(q?.minimumNetRR??1);
    fees.value=String(q?q.costs.entryFixed+q.costs.exitFixed:0);
    slippage.value=String(q?.costs.perUnitSlippage??0);
    budget.value=q?.maxDebit==null?'':String(q.maxDebit);
    depth.checked=!!q?.requireAskDepth;
  }
  function edit(){manual=true;redraw();}
  restore.onclick=()=>{if(snapshot.guide){defaults();redraw();}};
  let drag:HTMLInputElement|undefined,lo=0,hi=0;
  const y=(n:number)=>200-(n-lo)*180/(hi-lo);
  function paint(){
    const values=handles.map(a=>a.valueAsNumber);
    const ctx=chart.getContext('2d')!;ctx.clearRect(0,0,1400,220);
    if(values.some(n=>!Number.isFinite(n)))return;
    if(!drag){lo=Math.min(...values,snapshot.spot);hi=Math.max(...values,snapshot.spot);const pad=Math.max((hi-lo)*.12,.01);lo-=pad;hi+=pad;}
    ctx.font='bold 15px Consolas';ctx.textBaseline='middle';
    values.forEach((n,i)=>{
      ctx.fillStyle=['#55dcff','#ff6475','#31e5b0','#a1cf68'][i];
      ctx.fillRect(0,y(n),1400,2);ctx.fillRect(10+330*i,y(n)-12,210,24);
      ctx.fillStyle='#091018';ctx.fillText(['ENTRY','STOP','TARGET 1','TARGET 2'][i]+'   '+number(n),20+330*i,y(n));
    });
  }
  chart.onpointerdown=e=>{
    drag=handles.slice().sort((a,b)=>Math.abs(y(a.valueAsNumber)-e.offsetY)-Math.abs(y(b.valueAsNumber)-e.offsetY))[0];
    chart.setPointerCapture(e.pointerId);
  };
  chart.onpointermove=e=>{if(drag){drag.value=String(Number((lo+(200-e.offsetY)*(hi-lo)/180).toFixed(4)));edit();}};
  chart.onlostpointercapture=()=>{drag=undefined;paint();};
  for(const minutes of [5,15,30,60]){
    const b=element('button',minutes+'m');b.onclick=()=>{hold.value=String(minutes);edit();};controls.append(b);
  }
  for(const [title,level] of [['ORB midpoint','mid'],['Opposite edge','edge'],['Next wall','wall'],['2R','rr']]){
    const b=element('button',title);b.onclick=()=>{
      const m=snapshot.marks,ce=side.value==='CE';
      const v=level==='mid'?m?.orbHigh&&m.orbLow?(m.orbHigh+m.orbLow)/2:undefined:level==='edge'?ce?m?.orbLow:m?.orbHigh:
        level==='wall'?ce?m?.callWall:m?.putWall:3*entry.valueAsNumber-2*stop.valueAsNumber;
      if(v==null){summary.textContent='Unavailable reference';return;}
      (level==='mid'||level==='edge'?stop:target1).value=String(v);edit();
    };controls.append(b);
  }
  const inputValue=(input:HTMLInputElement,label:string)=>{if(input.value===''||!Number.isFinite(input.valueAsNumber))throw Error('enter '+label);return input.valueAsNumber;};
  function request(target:number):PaperInput {
    const guide=snapshot.guide?.request;
    const ivShocks=[-inputValue(shock,'IV shock')/100,0,inputValue(shock,'IV shock')/100];
    if(guide&&!manual)return {...guide,spotTarget:target,ivShocks};
    const duration=inputValue(hold,'hold duration');if(!Number.isInteger(duration)||duration<1||duration>1440)throw Error('hold duration must be whole minutes from 1 to 1440');
    const sideValue=side.value as 'CE'|'PE', at=asNs(snapshot.asOf,'snapshot time'), exit=String(at+BigInt(duration)*60_000_000_000n);
    return {underlying:snapshot.underlying,right:sideValue,spotEntry:inputValue(entry,'entry'),spotTarget:target,spotStop:inputValue(stop,'stop'),entryAt:snapshot.asOf,targetAt:exit,stopAt:exit,
      lots:inputValue(lots,'lots'),requireAskDepth:depth.checked,maxDebit:budget.value===''&&!budget.validity.badInput?undefined:inputValue(budget,'debit cap'),minimumNetRR:inputValue(minimumRR,'minimum R:R'),maxQuoteAgeNs:snapshot.maxQuoteAgeNs,
      costs:{entryFixed:inputValue(fees,'fees'),exitFixed:0,perUnitSlippage:inputValue(slippage,'slippage')},rate:snapshot.rate,dividend:snapshot.dividend,options:snapshot.options.map(o=>{
        if(snapshot.spot===entry.valueAsNumber||!o.ask||!o.bid)return o;
        const t=Number(BigInt(o.settlement)-at)/31536000e9;
        const mid=priceOption(entry.valueAsNumber,o.strike,o.iv,t,o.right,snapshot.rate,snapshot.dividend).price;
        const half=(o.ask-o.bid)/2;
        return {...o,askUnits:undefined,ask:Math.ceil((mid+half)/o.tick)*o.tick,bid:Math.floor((mid-half)/o.tick)*o.tick};
      }),ivShocks};
  }
  function redraw(){
    restore.disabled=!snapshot.guide||!manual;
    origin.textContent=snapshot.guide&&!manual?'Decision guide · same contract, T1, stop, hold and costs. Target 2 is an extra scenario.':
      'Manual scenario · independent of guide. Check costs and execution depth before comparing.';
    paint();stress.replaceChildren();select.replaceChildren();log.disabled=true;
    try {
      const shift=inputValue(shock,'IV shock')/100;
      if(!(shift>0&&shift<=1))throw Error('Use an IV shock above zero and at most 100 points');
      const first=comparePaperContracts(request(inputValue(target1,'target 1'))), second=comparePaperContracts(request(inputValue(target2,'target 2')));
      const eligible=first.candidates.filter(candidate=>candidate.status==='ELIGIBLE');
      if(selected&&!eligible.some(candidate=>candidate.key===selected))selected='';
      const placeholder=element('option',selected?'Locked '+selected:'Select eligible contract');placeholder.value='';select.replaceChildren(placeholder);
      for(const candidate of eligible){const option=element('option',`${candidate.key} · ${number(candidate.strike)} · ₹${number(candidate.entryPremium)} · R:R ${number(candidate.netRiskReward)}`);option.value=candidate.key;option.selected=candidate.key===selected;select.append(option);}
      const pick=(report:typeof first)=>report.candidates.find(candidate=>candidate.key===selected);
      const a=pick(first),b=pick(second);
      summary.textContent=first.status==='PAPER'?'PAPER ONLY · modelled exits, no fills or execution':'BLOCKED · '+first.reasons.join(' · ');
      root.dataset.state=first.status;
      output.textContent=['T1 '+number(inputValue(target1,'target 1'))+' · '+(a?`₹${number(a.target.net)} / R:R ${number(a.netRiskReward)}`:'choose an eligible contract'),
        'T2 '+number(inputValue(target2,'target 2'))+' · '+(b?`₹${number(b.target.net)} / R:R ${number(b.netRiskReward)}`:'same selected contract unavailable'),
        'Stop '+number(inputValue(stop,'stop'))+' · '+(a?`₹${number(a.stop.net)}`:'—'),
        selected?'Contract is locked until explicitly changed.':'Selection is required before logging.',
        'Stress (− / flat / + IV shock) ₹ '+(a?.stress.map(value=>number(value.target)).join(' / ')??'—')].join('\n');
      log.disabled=!selected||a?.status!=='ELIGIBLE'||b?.status!=='ELIGIBLE';renderJournal();
      const risk=Math.abs(entry.valueAsNumber-stop.valueAsNumber);
      stress.append(element('p','Underlying risk '+number(risk)+' points · T1 reward '+number(Math.abs(target1.valueAsNumber-entry.valueAsNumber))+' · T1 index R:R '+(risk?number(Math.abs(target1.valueAsNumber-entry.valueAsNumber)/risk):'—')));
      const ranking=element('details'),list=element('table');list.className='board';
      ranking.append(element('summary','Contract comparison · '+eligible.length+' eligible of '+first.candidates.length+' · ranked by T1 net R:R'),list);
      const head=list.createTHead().insertRow();
      for(const title of ['Expiry','Strike','Delta','Spread','Ask depth','Net R:R','Assessment'])head.append(element('th',title));
      const entries=new Map(snapshot.options.map(o=>[o.key,o]));
      const bodyRows=list.createTBody();
      for(const item of first.candidates){
        const o=entries.get(item.key)!;
        const vals=[item.expiry,number(item.strike),number(o.delta),number(o.ask&&o.bid?o.ask-o.bid:null),
          entry.valueAsNumber===snapshot.spot?number(o.askUnits??null):'—',number(item.netRiskReward),item.reasons.join(' · ')||'Model eligible'];
        const tr=bodyRows.insertRow();for(const v of vals)tr.insertCell().textContent=v;
      }
      ranking.append(element('small','Delta and spread use the snapshot. Unknown depth cannot establish a fill. Use Require ask depth to exclude unknowns.'));
      stress.append(ranking);
      if(a&&selected){
        const req=request(target1.valueAsNumber),o=req.options.find(x=>x.key===selected)!;
        const units=o.lot*req.lots,base=req.spotEntry;
        const move=base*o.iv*Math.sqrt(hold.valueAsNumber/(365*1440));
        const atr=snapshot.marks?.atr;
        const spots=[...new Set([-100,-50,-move,0,move,50,100,...(atr?[-atr,atr]:[])].map(n=>base+n).concat([req.spotTarget,req.spotStop,target2.valueAsNumber]))].filter(n=>n>0).sort((a,b)=>a-b);
        const grid=paperWhatIf(req,selected,spots,[-shift,0,shift]);
        const feesTotal=req.costs.entryFixed+req.costs.exitFixed+2*units*req.costs.perUnitSlippage;
        const debit=o.ask!*units+feesTotal;
        const loss=a.stop.net==null?null:Math.max(0,-a.stop.net);
        stress.append(element('p','Long premium at risk ₹'+number(o.ask!*units)+' · Including entered friction ₹'+number(debit)+
          ' · Modeled stop loss per unit ₹'+number(loss==null?null:loss/units)+' / lot ₹'+number(loss==null?null:loss/req.lots)+
          ' · Exit depth unverified. A gap may lose the full premium.'));
        const horizons=element('details'),matrix=element('table');matrix.className='board';
        horizons.append(element('summary','Time and IV stress · net ₹ after costs'),matrix);
        const hdr=matrix.createTHead().insertRow(),shifts=[-.03,-.02,-.01,0,.01,.02,.03];
        for(const key of ['Minutes','Spot',...shifts.map(v=>String(Math.round(v*100))+' pp')])hdr.append(element('th',key));
        const tbody=matrix.createTBody(),gap=req.spotStop+(req.spotStop-base);
        const levels=[...new Set([base,req.spotStop,req.spotTarget,gap,...spots])].filter(x=>x>0);
        for(const minutes of [5,15,30,60]){
          const time=String(BigInt(req.entryAt)+BigInt(minutes)*60_000_000_000n);
          const test=paperWhatIf(req,selected,levels,shifts,time);
          if(test.status==='BLOCKED'){const cell=tbody.insertRow().insertCell();cell.colSpan=9;cell.textContent=minutes+'m · '+test.reason;continue;}
          for(const [i,level] of levels.entries()){
            const tr=tbody.insertRow();tr.insertCell().textContent=String(minutes);tr.insertCell().textContent=number(level);
            for(const pt of test.points.slice(i*7,i*7+7))tr.insertCell().textContent=number(pt.pnl);
          }
        }
        stress.append(horizons);
        const expiryNet=(spot:number)=>(Math.max(0,(spot-o.strike)*(o.right==='CE'?1:-1))-o.ask!)*units-feesTotal;
        const radius=Math.max(2*move,Math.abs(req.spotStop-base),Math.abs(req.spotTarget-base),Math.abs(target2.valueAsNumber-base),o.tick*10);
        const lo=Math.max(o.tick,base-radius*1.1),hi=base+radius*1.1;
        const path=Array.from({length:101},(_,i)=>lo+(hi-lo)*i/100);
        const line=paperWhatIf(req,selected,path,[0]).points;
        const pay=element('canvas');pay.ariaLabel='Net payoff at hold horizon and expiry';pay.width=1200;pay.height=225;
        pay.style.cssText='width:100%;height:190px;display:block;background:#08111c';
        const ctx=pay.getContext('2d')!,vals=[0,...line.map(q=>q.pnl??0),...path.map(expiryNet)];
        const floor=Math.min(...vals),ceiling=Math.max(...vals);
        const X=(v:number)=>105+(v-lo)*1050/(hi-lo),Y=(v:number)=>190-(v-floor)*166/(ceiling-floor||1);
        ctx.font='14px Consolas';ctx.fillStyle='#aac2d8';ctx.strokeStyle='#385064';
        for(const v of [floor,ceiling,0]){
          ctx.beginPath();ctx.moveTo(105,Y(v));ctx.lineTo(1155,Y(v));ctx.stroke();ctx.fillText(number(v),4,Y(v)+4);
        }
        for(const v of [lo,base,hi])ctx.fillText(number(v),X(v)-30,215);
        for(const expiry of [true,false]){
          ctx.beginPath();ctx.strokeStyle=expiry?'#ffbf69':'#54dff6';ctx.lineWidth=2;
          let first=true;
          for(const q of line){const v=expiry?expiryNet(q.spot):q.pnl;if(v===null){first=true;continue;}
            if(first)ctx.moveTo(X(q.spot),Y(v));else ctx.lineTo(X(q.spot),Y(v));first=false;}
          ctx.stroke();
        }
        stress.append(element('p','Net payoff · ₹   /   Cyan '+hold.value+' min at unchanged IV   /   Amber expiry intrinsic   /   Costs ₹'+number(feesTotal)+'   /   One IV move ±'+number(move)),pay);
        stress.append(element('b',selected+' · '+o.expiry+' · '+o.right+' '+number(o.strike)+' · '+o.lot*req.lots+' units · entry ₹'+number(a.entryPremium)+' → stop ₹'+number(a.stop.premium)+' / target ₹'+number(a.target.premium)));
        const t=element('table');t.className='board';const h=t.createTHead().insertRow();
        for(const key of ['Spot','IV −'+shock.value+' pp','Unchanged IV','IV +'+shock.value+' pp','Expiry net ₹'])h.append(element('th',key));
        const body=t.createTBody();
        for(const price of spots){
          const tr=body.insertRow();tr.insertCell().textContent=number(price);
          for(const point of grid.points.filter(z=>z.spot===price)){
            const cell=tr.insertCell();cell.textContent=number(point.pnl);
            cell.style.background=point.pnl==null?'':point.pnl>=0?'#0b4039':'#51252d';
            cell.title=JSON.stringify(point.attribution);
          }
          tr.insertCell().textContent=number(expiryNet(price));
        }
        stress.append(t,element('small','Net modeled ₹ at selected horizon. Hover cells for local Δ, Γ, θ, vega and residual per unit. Expiry includes the same entered costs. No additional impact or settlement charges modeled.'));
      }
    }catch(error){root.dataset.state='BLOCKED';summary.textContent='WAIT · '+(error instanceof Error?error.message:'invalid paper plan');output.textContent='Enter valid spot levels, costs, integer lots and a forward duration.';log.disabled=true;}
  }
  function renderJournal(){const report=summarizeResearch(records.filter(r=>BigInt(r.at)<=BigInt(snapshot.asOf)));journal.textContent=report.total?`Journal · ${report.total} scenarios · modeled ${report.modeled} · observed ${report.realized} · net ₹${number(report.netPnl)}\n${report.sampleWarning??'Research-only results. Compare unseen sessions before inference.'}`:'';}
  select.onchange=()=>{selected=select.value;edit();};log.onclick=()=>{
    const result=comparePaperContracts(request(inputValue(target1,'target 1'))).candidates.find(candidate=>candidate.key===selected);if(!result)return;
    records.push({id:crypto.randomUUID(),at:snapshot.asOf,underlying:snapshot.underlying,strategy:snapshot.guide&&!manual?'guide-paper-plan':'manual-paper-plan',outcome:'SIMULATED_EXIT',right:side.value as 'CE'|'PE',expiry:result.expiry,strike:result.strike,modelVersion:snapshot.modelVersion,entryPremium:result.entryPremium,exitPremium:result.target.premium,units:(snapshot.options.find(option=>option.key===selected)?.lot??0)*inputValue(lots,'lots'),costs:inputValue(fees,'fees')+2*inputValue(slippage,'slippage')*(snapshot.options.find(o=>o.key===selected)?.lot??0)*lots.valueAsNumber,observedExit:false,maximumAdverse:null,maximumFavorable:null,holdMinutes:inputValue(hold,'hold duration'),reason:'modelled scenario',inputHash:snapshot.inputHash});renderJournal();};
  for(const input of [side,entry,stop,target1,target2,hold,lots,fees,slippage,minimumRR,shock,depth,budget])input.addEventListener('input',edit);
  defaults();redraw();
  return {
    update(next){
      const changed=next.identity!==snapshot.identity||next.inputHash!==snapshot.inputHash||next.asOf!==snapshot.asOf||
        next.guide?.key!==snapshot.guide?.key||next.guide?.request.targetAt!==snapshot.guide?.request.targetAt;
      snapshot=next;
      if(changed||!manual)defaults();
      redraw();
    },
    setSpotLevel(level,value){
      if(!Number.isFinite(value)||value<=0)throw Error('invalid underlying level');
      const input={entry,stop,target1,target2}[level];input.value=String(value);edit();
    },
    destroy(){root.remove();},records(){return records;}
  };
}
