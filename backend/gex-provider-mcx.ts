// Independent MCX handoff. The master binds identities only. Preserve the
// provider's reported OI, volume and depth without assuming a conversion.
import {listedSeries,selectedSeries,type Commodity,type NativeSelection} from './gex-dhan.ts';
import {checkLocalRecords,depthLifetime} from './gex-mcx.ts';

function check(value:unknown,reason:string):asserts value {if(!value)throw Error('MCX provider · '+reason);}
const ms=(t:bigint)=>Number(t/1000000n);
const ist=(t:bigint)=>new Date(ms(t)+19800000).toISOString();
const native=(key:string)=>{
 check(/^MCX_COMM:[1-9]\d{0,14}$/.test(key),'invalid security');
 return key.slice('MCX_COMM:'.length);
};
type Packet=NonNullable<Commodity['futureBook']>;

function fullBook(packet:Packet|undefined,key:string,tick:number,slice:Commodity){
 const {u,at}=slice;
 check(packet&&packet.key===key&&packet.tick===tick&&!packet.side&&packet.previousCloseTicks===undefined&&
   typeof packet.received==='bigint'&&packet.firstReceipt===packet.received&&packet.received>=BigInt(u.open)&&
   packet.received<=at&&at-packet.received<=BigInt(u.maxQuoteAge)&&ms(at)-ms(packet.received)<=depthLifetime,
   'missing, stale or mismatched full packet');
 const side=(rows:Packet['bids'])=>{
   check(rows.length>0&&rows.length<=5,'missing or oversized depth');
   return rows.map(([px,size,orders]):[number,number]=>{
     check(Number.isSafeInteger(px)&&px>0&&Number.isSafeInteger(orders)&&orders>=0&&orders<=65535,'invalid packet level');
     return [px*tick,size];
   });
 };
 const seconds=packet.lastTradeSeconds,received_at_ms=ms(packet.received);
 let last_trade_time;
 if(seconds!==undefined){
   check(Number.isSafeInteger(seconds)&&seconds>0&&BigInt(seconds)*1000000000n<=packet.received,'invalid last trade clock');
   const time=ist(BigInt(seconds)*1000000000n);
   last_trade_time=time.slice(8,10)+'/'+time.slice(5,7)+'/'+time.slice(0,4)+' '+time.slice(11,19);
 }
 const lastTrades=key===u.futureKey?undefined:slice.lastTrades?.[key];
 return {bids:side(packet.bids),asks:side(packet.asks),received_at_ms,
   ...(last_trade_time?{last_trade_time}:{}),...(lastTrades?.length?{lastTrades}:{})};
}

export function linkedCommodity(data:Commodity[],source:NativeSelection&{generation:number}){
 const i=source.instrument,{generation}=source;
 check(source.fresh===true&&i?.exchange_segment==='MCX_COMM'&&i.expiry&&i.lot_size&&
   Number.isSafeInteger(generation)&&generation>0&&data.length,'missing fresh selection or generation');
 const {u,at,future:f,futureBook}=data[0],asOf=ms(at),symbol=u.underlying,id=native(u.futureKey);
 const future=ist(BigInt(u.futureEnd)).slice(0,10);
 const side=i.side==='CALL'||i.side==='CE'?'CE':i.side==='PUT'||i.side==='PE'?'PE':undefined;
 check(u.segment==='MCX_COMM'&&i.symbol===symbol&&(!i.side||side)&&at<BigInt(u.futureEnd)&&
   selectedSeries(u,{key:'MCX_COMM:'+i.security_id,expiry:i.expiry,tick:i.tick_size,lot:i.lot_size,side,strike:i.strike},at),
   'unlinked chart selection');
 check(futureBook&&f.key===u.futureKey&&futureBook.lastTicks&&futureBook.lastTradeSeconds&&
   futureBook.lastTicks*u.futureTick===f.price&&futureBook.received===BigInt(f.available)&&
   BigInt(futureBook.lastTradeSeconds)*1000000000n===BigInt(f.observed),'unlinked futures packet');
 const matched=Object.keys(u.settlement).filter(d=>BigInt(u.settlement[d])>at).sort();
 const byDate=new Map(data.map(d=>[d.expiry,d]));
 check(matched.length===data.length&&byDate.size===data.length&&matched.every(d=>byDate.has(d)),'incomplete expiry set');
 const expiry=side?i.expiry:matched[0],slice=byDate.get(expiry)!;
 const listed=listedSeries(u,expiry,f.price,at);
 const strike=side?i.strike!:listed.find(r=>r.offset===0)!.strike;
 const call=listed.find(r=>r.strike===strike&&r.right==='CE'),put=listed.find(r=>r.strike===strike&&r.right==='PE');
 check(call&&put,'unpaired strike');
 const ce=native(call.key),pe=native(put.key);
 const settlement=ist(BigInt(u.settlement[expiry]));
 const closeMinute=Number(settlement.slice(11,13))*60+Number(settlement.slice(14,16));
 const series=data.map(d=>{
   const {reply,stamp,expiry}=d,end=BigInt(u.settlement[expiry]);
   // DatedRelay binds every slice to a single live catalog revision.
   check(d.u===u&&d.at===at&&d.future.key===f.key&&d.future.price===f.price&&
     end<=BigInt(u.futureEnd)&&ist(end)===expiry+settlement.slice(10,16)+':00.000Z','mixed catalog or settlement');
   const received=BigInt(stamp.available),time=ms(received);
   const fresh=(t:string,max:string)=>BigInt(t)>=BigInt(u.open)&&BigInt(t)<=received&&at-BigInt(t)<=BigInt(max);
   check(received<=at&&asOf-Math.floor(time/1000)*1000<60000&&fresh(stamp.observed,u.maxQuoteAge)&&
     fresh(stamp.oiObserved,u.maxOiAge)&&(!stamp.volumeObserved||fresh(stamp.volumeObserved,u.maxQuoteAge)),'stale chain');
   const spot=reply.data.last_price;
   check(reply.status==='success'&&spot&&Number.isFinite(spot)&&spot>0&&['percent','decimal'].includes(d.ivUnit),'invalid chain');
   // chainQuotes requires positive IV on every row. The paired MCX fitter
   // can work with sparse spreads and missing IV, but still needs every OI.
   const rows=new Map<number,typeof reply.data.oc[string]>();
   for(const [name,pair] of Object.entries(reply.data.oc)){
     const k=Number(name);
     check(/^\d+(\.\d+)?$/.test(name)&&k>0&&Number.isFinite(k)&&!rows.has(k),'ambiguous strike');
     rows.set(k,pair);
   }
   const legs=d===slice?listed:listedSeries(u,expiry,f.price,at);
   const contracts=legs.map(l=>({side:l.right==='CE'?'CALL':'PUT',strike:l.strike,expiry,security_id:native(l.key),
     tick_size:l.tick,lot_size:Number(l.lot)}));
   const quotes=contracts.map(c=>{
     const leg=rows.get(c.strike)?.[c.side==='CALL'?'ce':'pe'];
     check(leg&&String(leg.security_id)===c.security_id,'missing or inconsistent chain leg');
     const {oi,volume,last_price,top_bid_price,top_ask_price,top_bid_quantity,top_ask_quantity,implied_volatility:iv}=leg;
     return {...c,contract_verified:true,open_interest:oi,volume,last_price,top_bid_price,top_ask_price,top_bid_quantity,top_ask_quantity,
       implied_volatility:iv==null?undefined:iv*(d.ivUnit==='decimal'?100:1)};
   });
   return {at:time,received_at:Math.floor(time/1000),contracts,
     options:{symbol,expiry,spot,basis:'MCX_FUTURE',reference_id:id,future_expiry:future,contracts:quotes}};
 }).sort((a,b)=>a.at-b.at);
 const chainAt=series.at(-1)!.at;
 const chain={schema:'orb-mcx-v1',generation,...(source.epoch===undefined?{}:{providerEpoch:source.epoch}),symbol,id,future,closeMinute,at:chainAt,matched,series};
 const depth=new Map(slice.books?.map(b=>[b.key,b]));
 check(depth.size===slice.books?.length,'missing or duplicate depth');
 const books={
   [id]:fullBook(futureBook,u.futureKey,u.futureTick,slice),
   [ce]:fullBook(depth.get(call.key),call.key,call.tick,slice),
   [pe]:fullBook(depth.get(put.key),put.key,put.tick,slice)
 };
 const receipts=Object.values(books).map(b=>b.received_at_ms);
 if(u.maxBookSkewNs!==undefined){
   const times=[futureBook.received,depth.get(call.key)!.received,depth.get(put.key)!.received].sort((a,b)=>a<b?-1:a>b?1:0);
   check(times[2]-times[0]<=BigInt(u.maxBookSkewNs),'depth skew');
 }
 const batch={generation,symbol,future:id,expiry,strike,ce,pe,chainAt,received_at_ms:Math.max(chainAt,...receipts),books};
 const doc={kind:'depth-batch' as const,source:'Dhan MCX · '+u.master,asOf,futureTick:u.futureTick,chain,batch};
 checkLocalRecords(doc);
 return doc;
}
