// Independent arithmetic for comparing pinned GammaGEX factor inputs. No provider imports.
export type ReferenceInputs={gex:number;distance:number|null;buy:number;sell:number;trend:number|null;
 squeeze:number;prediction:'building'|'neutral'|'fading';vanna:number;charm:number;skewChange:number};
const weights=[.3,.25,.2,.15,.1];
const clamp=(x:number)=>Math.max(0,Math.min(100,x));
export function referenceScore(x:ReferenceInputs){
 if(![x.gex,x.buy,x.sell,x.squeeze,x.vanna,x.charm,x.skewChange,x.distance??0,x.trend??0].every(Number.isFinite)||
   x.buy<0||x.sell<0||x.squeeze<0||x.squeeze>100||!['building','neutral','fading'].includes(x.prediction))return null;
 const net=x.buy-x.sell,gross=x.buy+x.sell;
 const values=[
   clamp(clamp(50-x.gex/2e7)-100*Math.min(0,x.distance??0)),
   gross?clamp((50+50*net/gross)*(net*(x.trend??0)>0?1.1:1)):50,
   x.squeeze,
   clamp(({building:75,neutral:50,fading:25})[x.prediction]+15*Math.tanh(x.vanna/1000)+10*Math.tanh(x.charm/10)),
   clamp(50-500*x.skewChange)];
 const contributions=values.map((v,i)=>v*weights[i]),total=contributions.reduce((a,b)=>a+b);
 const mean=values.reduce((a,b)=>a+b)/values.length,variance=values.reduce((s,v)=>s+(v-mean)**2,0)/values.length;
 const strength=Math.abs(total-50)/50;
 return {model:'GammaGEX 35c7ec9 · normalized input comparison',values,contributions,total,strength,
   direction:total>55?'bullish':total<45?'bearish':'neutral',confidence:.6*Math.max(0,1-variance/500)+.4*strength};
}

// Behavioural reconstruction of the public GammaGEX score from its documented
// inputs.  It is written from the formulae rather than importing that project.
// `units` must be a whole number of underlying units so the source project's
// contract-count convention can be recovered as units / lot.
export type GammaGexOption={skewIV?:number;key:string;strike:number;right:'CE'|'PE';iv:number;delta:number;gamma:number;theta:number;vega:number;units:number;lot:number};
export type GammaGexFrame={spot:number;options:readonly GammaGexOption[];volume:Readonly<Record<string,string>>|null};
export type GammaGexScore={model:'GammaGEX-compatible v1'; values:readonly number[]; contributions:readonly number[];total:number;strength:number;confidence:number;direction:'bullish'|'neutral'|'bearish';components:{gex:number;deltaFlow:number;squeeze:number;vannaCharm:number;ivSkew:number};diagnostics:{zeroGamma:number;distanceFromZero:number;netGamma:number;callFlow:number;putFlow:number;squeeze:string;prediction:'building'|'neutral'|'fading';skewChange:number}};
type Prepared={o:GammaGexOption;contracts:number;volume:number};
const sourceWeights=[.30,.25,.20,.15,.10] as const;
const finite=(n:number)=>Number.isFinite(n);
function sourceScoreGex(net:number,distance:number){
 let score=net<=-1e9?100:net>=1e9?0:50-net/1e9*50;
 if(distance<0)score=Math.min(100,score+Math.abs(distance)*100);
 return clamp(score);
}
function prepare(frame:GammaGexFrame):Prepared[]|null{
 if(!finite(frame.spot)||frame.spot<=0||!frame.volume||!Array.isArray(frame.options)||!frame.options.length)return null;
 const keys=new Set<string>(),out:Prepared[]=[];
 for(const o of frame.options){
  if(!o.key||keys.has(o.key)||!['CE','PE'].includes(o.right)||![o.strike,o.iv,o.delta,o.gamma,o.theta,o.vega,o.units,o.lot].every(finite)||
    o.strike<=0||o.iv<=0||o.units<0||o.lot<=0||!Number.isSafeInteger(o.units)||!Number.isSafeInteger(o.lot)||o.units%o.lot!==0)return null;
  const text=frame.volume[o.key];if(typeof text!=='string'||!/^(0|[1-9]\d{0,14})$/.test(text))return null;
  const raw=Number(text);if(!Number.isSafeInteger(raw)||raw%o.lot!==0)return null;
  keys.add(o.key);out.push({o,contracts:o.units/o.lot,volume:raw/o.lot});
 }
 return out;
}
function normalizedSkew(items:Prepared[],spot:number){
 const calls=items.filter(x=>x.o.right==='CE');
 if(!calls.length)return null;
 const strike=calls.reduce((best,x)=>Math.abs(x.o.strike-spot)<Math.abs(best-spot)?x.o.strike:best,calls[0].o.strike);
 const ce=items.find(x=>x.o.right==='CE'&&x.o.strike===strike),pe=items.find(x=>x.o.right==='PE'&&x.o.strike===strike);
 if(!ce||!pe)return null;
 const call=ce.o.skewIV??ce.o.iv,put=pe.o.skewIV??pe.o.iv;
 if(![call,put].every(v=>Number.isFinite(v)&&v>0))return null;
 const average=(call+put)/2;return (put-call)/average;
}
function gammaMetrics(items:Prepared[],spot:number,previous:Prepared[]|null){
 const strike=new Map<number,number>();let net=0,callFlow=0,putFlow=0,callOi=0,callOiAbove=0,putOi=0,callGamma=0,previousCallGamma=0;
 let maxCall:{strike:number;contracts:number}|undefined;
 for(const x of items){
  const sign=x.o.right==='CE'?1:-1,g=x.contracts*x.o.gamma*100*spot;
  net+=sign*g;strike.set(x.o.strike,(strike.get(x.o.strike)??0)+sign*g);
  if(x.o.right==='CE'){
   callFlow+=Math.abs(x.o.delta)*x.volume;callOi+=x.contracts;if(x.o.strike>spot)callOiAbove+=x.contracts;callGamma+=x.o.gamma*x.contracts;
   if(!maxCall||x.contracts>maxCall.contracts)maxCall={strike:x.o.strike,contracts:x.contracts};
  }else {putFlow+=Math.abs(x.o.delta)*x.volume;putOi+=x.contracts;}
 }
 if(previous)for(const x of previous)if(x.o.right==='CE')previousCallGamma+=x.o.gamma*x.contracts;
 const ranked=[...strike.entries()].sort((a,b)=>a[0]-b[0]);let total=0,hasPlus=false,hasMinus=false,root=spot,best:{strike:number;value:number}|undefined;
 for(const [k,g] of ranked){total+=g;if(total>0)hasPlus=true;if(total<0)hasMinus=true;if(!best||Math.abs(total)<Math.abs(best.value))best={strike:k,value:total};}
 if(hasPlus&&hasMinus){
  total=0;for(let i=0;i<ranked.length-1;i++){const [a,g]=ranked[i],[b,next]=ranked[i+1];total+=g;const after=total+next;
   if((total<=0&&after>=0)||(total>=0&&after<=0)){root=after===total?a:a+(b-a)*Math.abs(total)/Math.abs(after-total);break;}
  }
 }else root=spot;
 const distance=(spot-root)/spot,flowGross=callFlow+putFlow,deltaFlow=flowGross?clamp(50+50*(callFlow-putFlow)/flowGross):50;
 const trend=previousCallGamma>0?(callGamma-previousCallGamma)/previousCallGamma*100:0;
 let pcr=0;const callDelta=items.filter(x=>x.o.right==='CE').reduce((n,x)=>n+Math.abs(x.o.delta)*x.contracts,0),putDelta=items.filter(x=>x.o.right==='PE').reduce((n,x)=>n+Math.abs(x.o.delta)*x.contracts,0);
 if(callDelta>0)pcr=putDelta/callDelta;
 const oiScore=(callOi+putOi)>0?callOiAbove/(callOi+putOi)*100:0;
 const gammaScore=trend>10?100:trend< -10?0:50+trend/10*50;
 const pcrScore=pcr>1.5?0:pcr>0.5?100-(pcr-.5)*100:100;
 const distanceToMax=maxCall?(maxCall.strike-spot)/spot:0,abs=Math.abs(distanceToMax),distanceScore=abs<.02?100:abs<.05?70:abs<.10?40:0;
 const squeeze=clamp(.3*oiScore+.3*gammaScore+.2*pcrScore+.2*distanceScore);
 return {net,root,distance,callFlow,putFlow,deltaFlow,squeeze,callGamma,trend};
}
export function gammaGexScore(frames:readonly GammaGexFrame[]):GammaGexScore|null{
 const current=frames.at(-1);if(!current)return null;const items=prepare(current);if(!items)return null;
 const prior=frames.length>1?prepare(frames.at(-2)!):null;if(frames.length>1&&!prior)return null;
 const metric=gammaMetrics(items,current.spot,prior),currentSkew=normalizedSkew(items,current.spot),priorSkew=prior?normalizedSkew(prior,frames.at(-2)!.spot):currentSkew;
 if(currentSkew===null||priorSkew===null)return null;
 let vanna=0,charm=0;
 for(const x of items){vanna+=x.o.vega*x.o.gamma/x.o.iv*x.contracts;charm+=x.o.theta*x.o.gamma*.01*x.contracts;}
 const ivChange=currentSkew-priorSkew;
 // The pinned implementation invokes its Vanna/Charm calculator without the
 // optional IV-change argument.  Its directional label therefore follows the
 // Charm signal alone, while Vanna still adjusts the numeric factor below.
 const charmSignal=charm>.1?'building':charm<-.1?'fading':'neutral';
 const combined:GammaGexScore['diagnostics']['prediction']=charmSignal;
 const vannaCharm=clamp((combined==='building'?75:combined==='fading'?25:50)+15*Math.tanh(vanna/1000)+10*Math.tanh(charm/10));
 const ivSkew=clamp(50-ivChange/.1*50);
 const values=[sourceScoreGex(metric.net,metric.distance),metric.deltaFlow,metric.squeeze,vannaCharm,ivSkew];
 const contributions=values.map((n,i)=>n*sourceWeights[i]),total=contributions.reduce((a,b)=>a+b,0),mean=values.reduce((a,b)=>a+b,0)/values.length,
   variance=values.reduce((a,b)=>a+(b-mean)**2,0)/values.length,strength=Math.abs(total-50)/50;
 return {model:'GammaGEX-compatible v1',values,contributions,total,strength,confidence:clamp(.6*Math.max(0,1-variance/500)+.4*strength),
  direction:total>55?'bullish':total<45?'bearish':'neutral',components:{gex:values[0],deltaFlow:values[1],squeeze:values[2],vannaCharm:values[3],ivSkew:values[4]},
  diagnostics:{zeroGamma:metric.root,distanceFromZero:metric.distance,netGamma:metric.net,callFlow:metric.callFlow,putFlow:metric.putFlow,squeeze:metric.squeeze>=70?'high':metric.squeeze>=50?'medium':'low',prediction:combined,skewChange:ivChange}};
}
type Quote={key:string;observed:string;available:string;bid:number;ask:number;units:number};
export function replayFill(key:string,at:string,latency:bigint,window:bigint,units:number,quotes:Quote[],side:'buy'|'sell'='buy'){
 if(!key||latency<0n||window<latency||!Number.isSafeInteger(units)||units<=0)throw Error('invalid fill policy');
 const start=BigInt(at);
 let prev=0n;
 for(const q of quotes){
   const time=BigInt(q.available),observed=BigInt(q.observed);
   if(time<prev||observed>time)throw Error('invalid quote clock');prev=time;
   if(time>start+window)break;
   if(q.key!==key||time<start+latency||observed<start||!Number.isSafeInteger(q.units)||q.units<=0||
     !Number.isFinite(q.ask+q.bid)||q.bid<=0||q.ask<=q.bid)continue;
   const filled=Math.min(units,q.units);
   return {at:q.available,price:side==='buy'?q.ask:q.bid,filled,missed:units-filled};
 }
 return null;
}
export type Opportunity={id:string;close:number;high:number;low:number;move:number|null;call:number|null;put:number|null;
 flip:number|null;net:number;flow:number|null;oiRoom?:number;momentum?:number;execution?:boolean;volumeNet?:number};
export function study(o:Opportunity){
 if(!o.id||!(o.high>=o.low&&o.low>0&&o.close>0)||!Number.isFinite(o.net+o.close+o.high+o.low))throw Error('invalid opening range');
 const sign=o.close>o.high?1:o.close<o.low?-1:0,wall=sign>0?o.call:o.put;
 const room=!sign||wall==null?null:sign*(wall-o.close);
 const stop={midpoint:(o.high+o.low)/2,opposite:sign>0?o.low:o.high};
 const used=o.move&&o.move>0?100*(o.high-o.low)/o.move:null;
 const flow=o.flow==null?null:o.flow*sign>0,flip=o.flip==null?null:(o.close-o.flip)*sign>0;
 const both=(...a:(boolean|null)[])=>a.includes(false)?false:a.includes(null)?null:true;
 const trend=o.net<0;
 const tests=[true,flow,o.oiRoom==null?null:o.oiRoom>0,trend,flip,both(trend,flow),
  both(trend,flow,o.momentum==null?null:sign>0?o.momentum>60:o.momentum<40),both(trend,flow,o.execution??null),
  o.volumeNet==null?null:o.volumeNet<0,o.net>0,room===null?null:room>0,
  both(used===null?null:used<60,room===null?null:room>=2*Math.abs(o.close-stop.midpoint))];
 return {id:o.id,side:sign>0?'CE':sign<0?'PE':null,room,used,stop,wall,
  fixed:[80,100].map(n=>({distance:n,pass:both(flip,room==null?null:room>=n)})),
  target2R:o.close+sign*2*Math.abs(o.close-stop.midpoint),
  variants:tests.map((pass,i)=>({id:o.id,name:'ABCDEFGHIJKL'[i],pass:sign?pass:false}))};
}
export function performanceReport(pnl:number[]){
 let value=0,peak=0,drawdown=0;
 const equity=pnl.map(n=>{if(!Number.isFinite(n))throw Error('non-finite P&L');value+=n;peak=Math.max(value,peak);drawdown=Math.max(drawdown,peak-value);return value;});
 return {equity,drawdown,net:value,count:pnl.length,expectancy:pnl.length?value/pnl.length:null};
}

type ParticipationLeg={key:string;strike:number;right:'CE'|'PE';units:number};
export function participation(legs:ParticipationLeg[],spot:number,volume:Record<string,string>|null){
 const by=new Map<number,{CE:number;PE:number}>();
 let CE=0,PE=0,traded=0;
 for(const o of legs){
   const row=by.get(o.strike)??{CE:0,PE:0};
   row[o.right]+=o.units;by.set(o.strike,row);
   if(o.right==='CE')CE+=o.units;else PE+=o.units;
   if(volume){
     const v=volume[o.key];
     if(!/^(0|[1-9]\d*)$/.test(v))throw Error('Missing or invalid volume');
     traded+=Number(v);
   }
 }
 if(![CE,PE,CE+PE,traded].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Participation overflow');
 const ordered=[...by].sort(([a],[b])=>Math.abs(a-spot)-Math.abs(b-spot)||a-b);
 function wall(side:'CE'|'PE'){
   let peak=0,k:number|null=null;
   for(const [strike,row] of ordered)if(row[side]>peak){peak=row[side];k=strike;}
   return k;
 }
 return {CE,PE,pcr:CE?PE/CE:null,call:wall('CE'),put:wall('PE'),traded:volume?traded:null,by};
}
