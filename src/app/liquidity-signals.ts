import { t } from './i18n.ts';
import type {MarketFeature,MarketSample} from './market-features.ts';

export class LiquidityTracker {
 private previous?:MarketSample;
 private hits=0;
 private level=0;
 private direction='';
 reset(){this.previous=undefined;this.hits=0;this.level=0;this.direction='';}
 observe(s:MarketSample,halfLife=10){
   const prev=this.previous;
   this.previous=s;
   const b=s.book;
   const weight=(rows:[number,number][])=>rows.reduce((sum,[p,q])=>sum+q*2**(-Math.abs(p-rows[0]![0])/(s.tick*halfLife)),0);
   const bid=weight(b.bids),ask=weight(b.asks);
   const imbalance=(bid-ask)/(bid+ask);
   const reset=()=>{this.hits=0;this.level=0;this.direction='';};
   let evidence=false;
   if(!prev||prev.instrument!==s.instrument||prev.epoch!==s.epoch||prev.source!==s.source||
       b.time<=prev.book.time||b.time-prev.book.time>5000||s.volume===undefined||prev.volume===undefined||
       s.volume<prev.volume||!s.lastTradeMs||Math.abs(b.time-s.lastTradeMs)>3000){
     reset();
   }else{
     const qty=s.volume-prev.volume;
     const which=s.ltp===prev.book.asks[0]![0]?'asks':s.ltp===prev.book.bids[0]![0]?'bids':null;
     if(!which||b[which][0]![0]!==s.ltp||s.ltp!==this.level||which!==this.direction)reset();
     if(which&&qty>0&&b[which][0]![0]===s.ltp){
       const before=prev.book[which][0]![1],after=b[which][0]![1];
       if(qty>=before*.25&&after>=before*.8){
         this.level=s.ltp;this.direction=which;this.hits++;evidence=true;
       }else reset();
     }
   }
   return {imbalance,bid,ask,estimated:evidence&&this.hits>=3,level:this.level,hits:this.hits,direction:this.direction};
 }
}

export function createLiquidityFeature(nav:HTMLElement):MarketFeature{
 const tracker=new LiquidityTracker();
 const button=document.createElement('button'),dialog=document.createElement('dialog');
 const status=document.createElement('p'),alerts=document.createElement('input'),close=document.createElement('button');
 const distance=document.createElement('select');
 for(const n of [5,10,20,50])distance.add(new Option(n+' ticks',String(n),false,n===10));
 alerts.type='checkbox';alerts.id='lmf-visual-alerts';
 const label=document.createElement('label');label.htmlFor=alerts.id;label.textContent=t(' Visual alerts on fresh ORB observations');
 dialog.style.cssText='background:#102535;color:white;border:1px solid teal;max-width:440px;padding:20px;border-radius:10px;font:14px/1.5 system-ui';
 dialog.append('Liquidity tracker / half weight at ',distance,status,alerts,label,document.createElement('hr'),
 'Displayed quantity is weighted from each best quote. Estimated absorption requires three successive sizeable volume increases near a held quote. Snapshots cannot confirm executions or hidden orders.',document.createElement('br'),close);
 button.textContent=t('Liquidity');button.onclick=()=>dialog.showModal();close.textContent=t('Close');close.onclick=()=>dialog.close();
 nav.insertBefore(button,nav.children[1]??null);document.body.append(dialog);
 let lastAlert=0;
 function reset(){tracker.reset();button.textContent=t('Liquidity');status.textContent=t('Waiting for valid depth');button.style.background='';lastAlert=0;}
 distance.onchange=reset;alerts.onchange=reset;reset();
 return {id:'liquidity',reset,observe(s){
   const r=tracker.observe(s,Number(distance.value));
   const alert=alerts.checked&&s.source==='orb'&&Date.now()>=s.book.time&&Date.now()-s.book.time<3000&&r.estimated;
   if(alert&&s.book.time-lastAlert>=30000)lastAlert=s.book.time;
   const visible=alert&&s.book.time-lastAlert<3000;
   button.style.background=visible?'#ffd06e':'';
   button.textContent=visible?t('Est. absorption ')+r.level:t('Liquidity ')+(100*r.imbalance).toFixed(1)+'%';
   status.textContent=s.source+t(' / weighted bid ')+r.bid.toFixed(1)+t(' / ask ')+r.ask.toFixed(1)+' / '+(r.estimated?t('Possible absorption at ')+r.level+' ('+r.direction+')':t('No qualifying absorption'));
 }};
}
