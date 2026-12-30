/** Separate point-in-time minute bars and directed tape, never inferred from depth.
 * The chart plots prints at receipt time, never before they were available.
 * Each lane gets a new chart instance to avoid cached mixed-source bars. */
import { evidenceLane, tickPrice, type ClassifiedTrade } from './dhan-analytics.ts';
import { mergeHistory } from './dhan-history.ts';
import { FlowRecorder } from '../shared/flow.ts';
import type { Print } from './prints.ts';
import { t } from './i18n.ts';

type Tape = ClassifiedTrade & {sourceTimestamp:number; price:number; notionalUsd:number};
type Input = {bars: number[][]; trades: {id:string; price:number; quantity:number; side:'buy'|'sell'; is_estimated:boolean; received:number; exchange:number}[]};
export function recordedEvidence(input:Input, id:string, tick:number, now:()=>number, first:number, estimated:boolean, anchor:HTMLElement, horizon=now(),strict=false){
  if(!Array.isArray(input.bars)||!Array.isArray(input.trades))throw Error('Missing evidence');
  let last=-1;
  for(const b of input.bars){
    if(!Array.isArray(b)||b.length!==7||!b.every(Number.isFinite)||!Number.isSafeInteger(b[6])||
      b[0]!<=last||b[6]!<b[0]!+60000||b[6]!>horizon||!mergeHistory([b],[],'1m',0,Infinity,b[6]!).length)throw Error('Invalid OHLC');
    b.slice(1,5).forEach(p=>tickPrice(p,tick));last=b[0]!;
  }
  const ids=new Set<string>();
  last=first;
  const all:Tape[]=input.trades.map(r=>{
    if(typeof r.id!=='string'||!r.id||ids.has(r.id)||!Number.isSafeInteger(r.received)||r.received<last||r.received>horizon||
      !Number.isSafeInteger(r.exchange)||r.exchange<0||r.exchange>r.received||!Number.isSafeInteger(r.quantity)||r.quantity<=0||
      typeof r.is_estimated!=='boolean'||!['buy','sell'].includes(r.side))throw Error('Invalid tape');
    const price=tickPrice(r.price,tick);
    ids.add(r.id);last=r.received;
    return {instrumentId:id,tradeId:r.id,amount:r.quantity,notionalUsd:r.quantity*price,sourceTimestamp:r.received,
      price,side:r.side,is_estimated:r.is_estimated};
  });
  const trades=all.filter(r=>r.is_estimated===estimated);
  // Receipt times lack a cross-channel ordinal. Only a later millisecond proves availability.
  const readyAt=(stamp:number,at:number)=>strict?stamp<Math.floor(at):stamp<=at;
  let {fp}=evidenceLane([],estimated,now);
  let flow=new FlowRecorder(null,now);
  let cursor=0;
  function advance(at:number){
    if(strict&&cursor&&!readyAt(trades[cursor-1]!.sourceTimestamp,at)){
      fp=evidenceLane([],estimated,now).fp;
      flow=new FlowRecorder(null,now);
      cursor=0;
    }
    const start=cursor;
    while(cursor<trades.length&&readyAt(trades[cursor]!.sourceTimestamp,at))cursor++;
    if(cursor===start)return;
    const ready=trades.slice(start,cursor);
    fp.ingest(ready);flow.ingest(ready);
  }
  advance(now());
  const prints:Print[]=trades.map(r=>({t:r.sourceTimestamp,id,price:r.price,side:r.side,usd:r.notionalUsd,is_estimated:estimated}));
  const label=(flag:boolean)=>flag?t('~ Estimated'):t('Observed');
  const select=document.createElement('select');
  select.id='raw-lane';select.ariaLabel=t('Footprint')+' / '+t('CVD');
  for(const flag of [false,true])select.add(new Option(t('Footprint')+' / '+t('CVD')+' · '+label(flag),flag?'estimated':'actual',false,flag===estimated));
  select.onchange=()=>{const query=new URLSearchParams(location.search);query.set('lane',select.value);location.search=query.toString();};
  const status=document.createElement('div');status.id='raw-evidence';
  anchor.before(select);
  anchor.parentElement!.append(status);
  anchor.parentElement!.style.height='110px';document.getElementById('app')!.style.height='calc(100dvh - 110px)';
  const minutes=(at:number)=>input.bars.filter(b=>readyAt(b[6]!,at));
  const candles=(tf:string,from:number,to:number,at:number)=>mergeHistory(minutes(at),[],tf,from,to,at);
  function display(at:number){
    const b=minutes(at).at(-1);
    const msg=b?new Date(b[0]!).toLocaleTimeString('en-GB',{timeZone:'+05:30'})+' IST '+b.slice(1,5).join(' / '):t('Unavailable');
    const title=document.createElement('span');title.textContent=t('OHLC')+' 1m · '+msg;
    if(strict&&all.some(r=>r.sourceTimestamp===Math.floor(at)))title.textContent+=' · '+t('Same-ms trades pending');
    status.replaceChildren(title);
    for(const flag of [false,true]){
      const lane=document.createElement('span');
      lane.style.color=flag?'#ffc685':'#72edcf';
      const rows=all.filter(r=>r.is_estimated===flag&&readyAt(r.sourceTimestamp,at));
      let buy=0,sell=0,delta=0;
      for(const r of rows){
        delta+=r.side==='buy'?r.amount:-r.amount;
        if(Math.floor(r.sourceTimestamp/60000)===Math.floor(at/60000)){
          if(r.side==='buy')buy+=r.amount;else sell+=r.amount;
        }
      }
      lane.textContent='   |   '+label(flag)+' · '+t('Footprint')+' 1m B/S '+(buy+sell?buy+'/'+sell:'—')+' · '+t('CVD')+' Δ '+(rows.length?delta:'—');
      status.append(lane);
    }
  }
  function align(){if(strict)advance(now());}
  return {candles,display,advance,
    recent(at:number,from?:number){
      let end=0,hi=trades.length;
      while(end<hi){const mid=(end+hi)>>>1;if(readyAt(trades[mid].sourceTimestamp,at))end=mid+1;else hi=mid;}
      let start=Math.max(0,end-8);
      if(from!==undefined){
        start=0;hi=end;
        while(start<hi){const mid=(start+hi)>>>1;if(trades[mid].sourceTimestamp<=from)start=mid+1;else hi=mid;}
      }
      return trades.slice(start,end).reverse().map(r=>({
        time:r.sourceTimestamp,price:r.price,qty:r.amount,side:r.side,estimated
      }));
    },get classified(){align();return strict?trades.slice(0,cursor):trades;},get fp(){align();return fp;},get flow(){align();return flow;},
    get prints(){align();return strict?prints.slice(0,cursor):prints;}};
}
