import { t } from './i18n.ts';
/** Per-instrument snapshot estimator. Call clearStrong on a source, session or contract change.
 * Quantities describe a price level, never the identity or intent of a resting order.
 * Ties at the rank cutoff favor the price nearest the spread. */
type Book = { time: number; bids: [number, number][]; asks: [number, number][] };
type Zone = { price: number; side: 'S' | 'R'; since: number; refills: number; quantity: number };
type Track = { peak: number; depleted: boolean; refills: number; since: number; count: number };
const MAX_GAP_MS = 5_000;
const HOLD_MS = 10_000;
const MIN_SAMPLES = 5;

function validSide(rows: Book['bids'], sign: number): boolean {
  if (!Array.isArray(rows) || !rows.length || rows.length > 4096) return false;
  let last = -Infinity;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 2) return false;
    const [price, size] = row;
    if (!Number.isFinite(price) || price <= 0 || sign * price <= last ||
        !Number.isSafeInteger(size) || size <= 0) return false;
    last = sign * price;
  }
  return true;
}

export class Detector {
  private tracks = new Map<string, Track>();
  private last = -1;

  update(book: Book, ltp: number, distinctEvent=false): Zone[] {
    if (!Number.isSafeInteger(book.time) || book.time < 0 || book.time < this.last ||
        !Number.isFinite(ltp) || ltp <= 0 ||
        !validSide(book.bids, -1) || !validSide(book.asks, 1) ||
        book.bids[0]![0] >= book.asks[0]![0]) {
      this.tracks.clear();
      return [];
    }
    if (book.time - this.last > MAX_GAP_MS) this.tracks.clear();
    const advances = distinctEvent || book.time > this.last;
    this.last = book.time;
    const next = new Map<string, Track>(), zones: Zone[] = [];
    for (const side of ['S', 'R'] as const) {
      const rows = side === 'S' ? book.bids : book.asks;
      if (rows.length < 3) continue;
      const sizes = rows.map(r => r[1]).sort((a, b) => b - a);
      const mid = Math.floor(rows.length / 2);
      const twiceMedian = sizes[mid]! + sizes[Math.floor((rows.length - 1) / 2)]!;
      const seats = Math.ceil(rows.length * .05);
      const cutoff = sizes[seats - 1]!;
      // Ordered rows make ties deterministic. Higher ranks always consume their own seats.
      let ties = seats;
      for (let i = 0; i < seats && sizes[i]! > cutoff; i++) ties--;
      for (const [price, q] of rows) {
        if (q < twiceMedian || q < cutoff || (q === cutoff && ties-- <= 0)) continue;
        if (side === 'S' ? price >= ltp : price <= ltp) continue;
        const key = side + price;
        const prior = this.tracks.get(key);
        // Losing rank, withdrawal or near-total depletion breaks continuity.
        const t = prior && q >= prior.peak * .25 ? prior :
          { peak: q, depleted: false, refills: 0, since: book.time, count: 0 };
        if (advances || !t.count) {
          if (q / t.peak <= .7) t.depleted = true;
          if (t.depleted && q / t.peak >= .9) {
            t.refills++;
            t.depleted = false;
            t.peak = q;
          }
          t.peak = Math.max(t.peak, q);
          t.count++;
        }
        next.set(key, t);
        if (t.count >= MIN_SAMPLES && book.time - t.since >= HOLD_MS) {
          zones.push({ price, side, since: t.since, refills: t.refills, quantity: q });
        }
      }
    }
    this.tracks = next;
    return zones;
  }
}
export const strong={on:false,zones:[] as Zone[],time:0};
let detector=new Detector();
let button:HTMLButtonElement|undefined;
let repaintPending=false;
function refresh(){
 if(!button||repaintPending)return;
 repaintPending=true;
 queueMicrotask(()=>{
 repaintPending=false;
 if(!button)return;
 button.textContent=strong.on?t('Strong S&R only (')+strong.zones.length+')':t('Original heatmap');
 button.setAttribute('aria-pressed',String(strong.on));
 button.style.background=strong.on?'#a20d28':'#203649';
 window.dispatchEvent(new Event('mapper-sr'));
 });
}
export function mountStrong(nav:HTMLElement){
 button=document.createElement('button');button.style.cssText='color:white;border:1px solid #65849b;border-radius:4px;margin-right:10px;cursor:pointer;height:23px';
 button.title=t('Switch Original / Strong S&R only. Per side: largest 5% by quantity (rounded up, nearest wins ties), at least 2x median, 10 seconds and 5 observations. S below LTP, R above. Bold red = 2+ estimated refills after a 30% dip and recovery to 90% of peak. No qualifying levels means no bands.');
 strong.on=new URLSearchParams(location.search).get('sr')==='strong';
 button.onclick=()=>{strong.on=!strong.on;refresh();};
 nav.prepend(button);refresh();
}
export function clearStrong(){
 detector=new Detector();strong.zones=[];strong.time=0;refresh();
}
export function observeStrong(book:Book,ltp:number){
  showStrong(book.time,detector.update(book,ltp));
}
export function showStrong(time:number,zones:Zone[]){
 strong.zones=zones;strong.time=time;
 if(strong.on)refresh();
}
export function drawStrong(ctx:CanvasRenderingContext2D,v:{xOf(t:number,w:number):number;yOf(p:number,h:number):number},pw:number,ph:number){
 ctx.save();ctx.beginPath();ctx.rect(0,0,pw,ph);ctx.clip();
 ctx.font='bold 11px system-ui';
 const right=Math.min(pw,v.xOf(strong.time,pw));
 const positions:number[]=[];
 for(const side of ['S','R']){
   const nearest=strong.zones.find(z=>z.side===side);
   if(!nearest||right<=0)continue;
   const y=v.yOf(nearest.price,ph);
   if(y<0||y>ph){
     ctx.fillStyle='#b50924';
     ctx.fillText(t('Nearest ')+side+' '+nearest.price+(y<0?t(' above view'):t(' below view')),12,y<0?44:ph-18);
   }
 }
 for(const z of strong.zones){
   const y=v.yOf(z.price,ph),x=Math.max(0,v.xOf(z.since,pw));
   if(y<0||y>ph||x>=right)continue;
   const bold=z.refills>=2;
   ctx.fillStyle=bold?'#ff001c':'rgba(224,15,40,.74)';
   ctx.fillRect(x,y-(bold?5:3),right-x,bold?10:6);
   if(positions.some(old=>Math.abs(old-y)<15))continue;
   positions.push(y);
   const label=z.side+' '+z.price+(bold?' ~'+z.refills+' refills':'');
   ctx.fillStyle='#b50924';ctx.fillText(label,Math.max(1,right-ctx.measureText(label).width-4),y-6);
 }
 ctx.restore();
}
