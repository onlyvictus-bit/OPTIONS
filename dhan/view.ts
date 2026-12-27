import { DhanReplayConnector } from '../src/shared/dhan-replay.ts';
import { buildLut } from '../src/app/heatmap/ramp.ts';
import { DhanReplayAdapter } from '../../order-flow-screener/lib/adapters/dhan';
const file = document.querySelector<HTMLInputElement>('#file')!;
const status = document.querySelector<HTMLElement>('#status')!;
const panel = document.querySelector<HTMLElement>('#panel')!;
const play = document.querySelector<HTMLButtonElement>('#play')!;
const cursor = document.querySelector<HTMLInputElement>('#cursor')!;
const canvas = document.querySelector('canvas')!;
const ctx = canvas.getContext('2d')!;
const lut = buildLut(true);
type Book = ReturnType<DhanReplayAdapter['ingest']>;
let books:Book[] = [], symbol = '', timer:number|undefined;
const clock = new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata', dateStyle:'medium', timeStyle:'medium',hour12:false});
function stop() { clearInterval(timer); timer = undefined; play.textContent='Play'; }
function show() {
  const n=cursor.valueAsNumber, book=books[n]!;
  const {bids,asks,bidVolume,askVolume}=book;
  status.textContent=symbol+'   ·   '+clock.format(book.timestamp)+' IST   ·   '+(n+1)+' / '+books.length;
  const imbalance=100*(bidVolume-askVolume)/(bidVolume+askVolume);
  document.querySelector('#metrics')!.textContent='Bid ₹'+bids[0]!.price.toFixed(2)+'   /   Ask ₹'+asks[0]!.price.toFixed(2)+'   ·   Spread ₹'+book.spread.toFixed(2)+'   ·   Depth '+bids.length+' × '+asks.length+'   ·   Imbalance '+imbalance.toFixed(2)+'%';
  const body=document.querySelector('tbody')!;
  body.replaceChildren();
  for(let i=0;i<Math.max(bids.length,asks.length);i++){
    const row=body.insertRow();
    for(const value of [bids[i]?.size,bids[i]?.price.toFixed(2),asks[i]?.price.toFixed(2),asks[i]?.size])row.insertCell().textContent=String(value??'—');
  }
  const windowBooks=books.slice(Math.max(0,n-179),n+1);
  const prices=new Set<number>();
  let max=0;
  for(const b of windowBooks) for(const level of [...b.bids,...b.asks]) { prices.add(level.price); max=Math.max(max,level.size); }
  const sorted=[...prices].sort((a,b)=>b-a);
  const rows=new Map(sorted.map((p,i)=>[p,i]));
  const dh=canvas.height/rows.size, dw=(canvas.width-116)/windowBooks.length;
  ctx.fillStyle='#050f1f'; ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.font='18px monospace';ctx.fillStyle='#cedcf2';
  sorted.forEach((p,i)=>{if(i%Math.ceil(28/dh)===0)ctx.fillText(p.toFixed(2),4,Math.min(615,Math.max(16,(i+.5)*dh+6)));});
  for(const [i,b] of windowBooks.entries()){
    for(const level of [...b.bids,...b.asks]) {
      const offset=4*Math.round(255*level.size/max);
      ctx.fillStyle='rgb('+lut[offset]+','+lut[offset+1]+','+lut[offset+2]+')';
      ctx.fillRect(116+i*dw,rows.get(level.price)!*dh,Math.ceil(dw),Math.max(1,dh-.5));
    }
    for(const level of [b.bids[0]!,b.asks[0]!]){
      ctx.fillStyle=level===b.bids[0]?'white':'#ff97ff';
      ctx.beginPath();ctx.arc(116+(i+.5)*dw,(rows.get(level.price)!+.5)*dh,3,0,Math.PI*2);ctx.fill();
    }
  }
}
file.onchange=async()=>{
  stop();panel.hidden=true;play.disabled=true;books=[];status.className='';
  const source=file.files?.[0];if(!source)return;
  file.disabled=true;
  try{
    if(source.size>32*1024*1024)throw Error('Select a file under 32 MiB');
    const lines=(await source.text()).trim().split(/\r?\n/);
    if(lines.length>25000)throw Error('Maximum 25,000 snapshots');
    const name:unknown=JSON.parse(lines[0]!).screener?.symbol;
    if(typeof name!=='string'||!name.trim()||name.length>100)throw Error('Missing symbol');
    symbol=name;
    const mapper=new DhanReplayConnector(symbol), screener=new DhanReplayAdapter(symbol);
    for(const line of lines){
      const row=JSON.parse(line);
      mapper.onMessage(JSON.stringify(row.mapper));
      const snap=mapper.snapshot(), screen=screener.ingest(row.screener);
      for(const side of ['bids','asks'] as const){
        if(snap.time!==screen.timestamp||snap[side].length!==screen[side].length||snap[side].some(([p,q],i)=>screen[side][i]?.price!==p||screen[side][i]?.size!==q))throw Error('Mapper and screener disagree');
      }
      books.push({...screen,bids:snap.bids.map(([price,size])=>({price,size})),asks:snap.asks.map(([price,size])=>({price,size}))});
    }
    cursor.max=String(books.length-1);cursor.value=cursor.max;
    show();panel.hidden=false;play.disabled=false;
  }catch(e){status.className='error';status.textContent='Rejected at snapshot '+(books.length+1)+'. '+(e instanceof Error?e.message:'Invalid data');books=[];}
  finally{file.disabled=false;file.value='';}
};
cursor.oninput=()=>{stop();show();};
play.onclick=()=>{
  if(timer!==undefined){stop();return;}
  if(cursor.value===cursor.max){cursor.value='0';show();}
  play.textContent='Pause';
  timer=window.setInterval(()=>{if(cursor.value===cursor.max){stop();return;}cursor.stepUp();show();},500);
};
