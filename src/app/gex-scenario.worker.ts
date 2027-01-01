import {scenario} from './gex-one.ts';
self.onmessage=({data}:{data:{id:number;args:Parameters<typeof scenario>}})=>{
 const {id,args}=data;
 try{self.postMessage({id,result:scenario(...args)});}
 catch{self.postMessage({id,result:null});}
};
