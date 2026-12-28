import {repriceSelection} from '../../backend/gex.ts';
import type {Snapshot} from './gex-edge.ts';

type Job={token:number;dates:string[];plus:boolean;source:{key:string;levels:Snapshot['levels'];options:Snapshot['metrics']['options'];volume:Record<string,string>|null}[]};
self.onmessage=({data}:MessageEvent<Job>)=>{
 try{
   const results=data.source.map(({key,levels,options,volume})=>{
     const projected=repriceSelection(levels,options,data.dates,volume);
     // The settlement reference remains an OI payout even in exploratory volume mode.
     if(data.plus)for(const e of projected.expiries)e.maxPain=levels.expiries.find(x=>x.expiry===e.expiry)!.maxPain;
     return {key,levels:projected};
   });
   self.postMessage({token:data.token,results});
 }catch(e){self.postMessage({token:data.token,error:e instanceof Error?e.message:'Exposure calculation failed'});}
};
