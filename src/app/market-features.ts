/** Only trusted, compiled modules. Features never own the feed or mutate the book. */
export type MarketSample = {
  readonly version:1; readonly instrument:string; readonly epoch:number;
  readonly source:'archive'|'orb'|'synthetic'; readonly depth:number;
  readonly book:{time:number;bids:[number,number][];asks:[number,number][]};
  readonly volume?:number;readonly lastTradeMs?:number;readonly ltp:number; readonly tick:number;
};
export interface MarketFeature {
  id:string;
  reset():void;
  observe(frame:MarketSample):void;
}
export class MarketFeatures {
  private features=new Map<string,MarketFeature>();
  private disabled=new Set<string>();
  private session='';
  private time=-1;
  constructor(private report:(id:string)=>void){}
  register(feature:MarketFeature){
    if(!feature.id||this.features.has(feature.id))throw Error('Duplicate or empty market feature ID');
    this.features.set(feature.id,feature);
    return ()=>{this.features.delete(feature.id);this.disabled.delete(feature.id);feature.reset();};
  }
  reset(){
    this.session='';this.time=-1;this.disabled.clear();
    for(const feature of this.features.values()){
      try{feature.reset();}catch{this.disabled.add(feature.id);this.report(feature.id);}
    }
  }
  publish(frame:MarketSample){
    const session=JSON.stringify([frame.instrument,frame.epoch,frame.source,frame.depth,frame.tick]);
    if(this.session!==session)this.reset();
    if(frame.book.time<this.time)return false;
    this.session=session;this.time=frame.book.time;
    for(const f of this.features.values()){
      if(this.disabled.has(f.id))continue;
      try{f.observe(frame);}catch{
        this.disabled.add(f.id);
        try{f.reset();}catch{/* one broken indicator cannot stop the chart */}
        this.report(f.id);
      }
    }
    return true;
  }
}
