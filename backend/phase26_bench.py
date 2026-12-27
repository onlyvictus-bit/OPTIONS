"""Original browser, synthetic depth. One 09:15-15:30 IST session [open, close).
--hz controls test pacing only. No transport/market timestamps are rewritten.
"""
import argparse,asyncio,hashlib,json,math,platform,socket,tempfile,threading,time
from pathlib import Path
from fastapi import WebSocket
from playwright.sync_api import sync_playwright
import uvicorn
from phase1_binary import Decoder
from phase1_depth_index import frame
from phase1_chart_server import create_app
from phase24_load import CASES,START,generate
from phase25_ring import Ring,Stream
from phase25_transport import local,pack

ROOT=Path(__file__).resolve().parent
OUT=ROOT.parent/'outputs'/'phase26'
STEP=5_000_000_000
TOTAL=22500*10**9//STEP
CASE=CASES['ce']
MARKET=':'.join(CASE[:2])
INSTRUMENT=dict(exchange_segment=CASE[0],security_id=CASE[1],symbol='SYNTH-SYNC',tick_size=float(CASE[3]),
                instrument_type='option',lot_size=CASE[6],expiry='2026-01-27',side='CE',strike=25000)

def stream(n):
    decoder=Decoder(*CASE[:4])
    packets=generate(CASE,False)
    for i in range(n):
        stamp=START+i*STEP
        book,=decoder.feed(next(packets),stamp)
        assert len(book['bids'])==len(book['asks'])==200
        yield book

class Preview:
    key='synthetic-memory'
    def catalog(self):
        return dict(key=self.key,level=200,sid=CASE[1],symbol='SYNTH-SYNC',segment=CASE[0])
    def read(self,start,limit,lo,hi):
        assert start==0
        first=next(stream(1))
        e=dict(book=first,ingest_ts_ns=START,epoch=1,seq_no=1,source_seq=None,subindex=0)
        return dict(key=self.key,start=0,more=False,frames=[frame(e,INSTRUMENT,200)],
                    gapBefore=None,gapAfter=None,volatile=True,recorded_depth=20)

def service(base,args,stats):
    app=create_app(base,ROOT.parent/'dist-phase26',preview=Preview())
    static=app.router.routes.pop()
    @app.websocket('/api/v3/ws')
    async def feed(ws:WebSocket):
        if not local(ws) or stats['connections'] or ws.query_params.get('speed')!='10':
            await ws.close(1008)
            return
        stats['connections']+=1
        await ws.accept()
        ring=Ring(Stream('offline',MARKET,1,'a'*64,0,CASE[3]))
        check=hashlib.sha256()
        try:
            # Wait for full layout before timing. ACK serializes with browser consumption.
            await asyncio.sleep(1)
            begin=time.monotonic()
            ack_ms=[]
            for i,b in enumerate(stream(args.books)):
                f=ring.publish(b)
                msg=pack(f)
                await asyncio.sleep(max(0,begin+i/args.hz-time.monotonic()))
                sent=time.monotonic()
                await ws.send_bytes(msg)
                check.update(msg)
                stats[f.kind]+=1
                reply=await asyncio.wait_for(ws.receive_text(),12)
                if reply!=str(f.seq):raise ValueError('unexpected ACK')
                ack_ms.append((time.monotonic()-sent)*1000)
                stats['acked']=f.seq
                stats['last_ns']=f.stamp
            ack_ms.sort()
            pick=lambda q:ack_ms[math.ceil(q*len(ack_ms))-1]
            stats.update(elapsed_s=time.monotonic()-begin,wire_sha256=check.hexdigest(),
                         browser_ack_ms=dict(p50=pick(.50),p95=pick(.95),p99=pick(.99),
                                             definition='loopback send through acknowledged browser event handling; not display presentation'))
            await ws.close(1000,'Replay complete')
        except Exception as exc:
            stats['failure']=repr(exc)
    app.router.routes.append(static)
    return app

def measure(url,args,stats):
    with sync_playwright() as pw:
        flags=['--enable-precise-memory-info']
        if args.canvas:flags.append('--disable-webgl')
        if args.d3d11:flags+=['--use-angle=d3d11','--disable-software-rasterizer']
        b=pw.chromium.launch(args=flags)
        p=b.new_page(viewport=dict(width=1550,height=920),service_workers='block')
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        session=b.new_browser_cdp_session()
        def cpu():
            return {x['id']:x['cpuTime'] for x in session.send('SystemInfo.getProcessInfo')['processInfo']}
        p.add_init_script("""
        window.m={t:[],heap:[],draw:0,renderer:null,vendor:null,webgl:null,
          uploads:{full:0,sub:0,fullBytes:0,subBytes:0,subCells:0,maxSubCells:0,uploadTextures:new Set(),textureBinds:0,
            fullShapes:{},subShapes:{}},measurementLimits:{cpu:'CDP Chromium process CPU seconds, surviving processes only',
            processRss:'unavailable: Playwright page API has no process working-set sample',
            worker:'raster busyMs and roundtrip only',
            queue:'outstanding raster requests only',
            presentation:'unavailable: requestAnimationFrame is not a physical presentation timestamp'}};
        const m=window.m, component=(format)=>format===0x1908?4:format===0x8227?2:1;
        const shape=(dst,key,w,h)=>{const text=w+'x'+h;dst[key][text]=(dst[key][text]||0)+1;};
        m.raster={columns:0,tails:0,columnBytes:0,live:0,sent:0,returned:0,peak:0,busyMs:0,roundtripMs:0,scored:0,shapes:{},transferredBytes:0};
        m.dpr=devicePixelRatio;m.lost=0;m.nonempty=0;
        document.addEventListener('webglcontextlost',()=>m.lost++,true);m.slotsChanged=0;m.reallocations=0;m.allocated=0;m.coalesced=0;
        const r=m.raster,shapes=new WeakMap();let prev,seen=0;
        window.Worker=class extends Worker{
          constructor(url,opt){super(url,opt);if(!String(url).includes('raster.worker-'))return;
            const pending=new Map(),post=this.postMessage.bind(this);
            this.postMessage=(v,...rest)=>{
              if(v?.type==='live')r.live++;
              if(v?.type==='columns'||v?.type==='columnsTail'){
                if(v.type==='columns')r.columns++;else r.tails++;
                for(const set of v.instruments)for(const arr of [set.bins,set.bid,set.ask,set.lt])r.columnBytes+=arr?.byteLength||0;
              }
              if(v?.type==='raster'){pending.set(v.id,performance.now());r.sent++;r.peak=Math.max(r.peak,pending.size)}
              return post(v,...rest)
            };
            this.addEventListener('message',({data:d})=>{
              if(d?.type!=='raster'||!pending.has(d.id))return;
              if(d.stats.max>0)m.nonempty++;r.returned++;r.busyMs+=d.busyMs;r.roundtripMs+=performance.now()-pending.get(d.id);pending.delete(d.id);
              shape(r,'shapes',d.w,d.h);if(d.score)r.scored++;r.transferredBytes+=d.data.byteLength+(d.score?.byteLength||0);
            });
          }
        };
        if(window.WebGL2RenderingContext){
          const proto=WebGL2RenderingContext.prototype,bind=proto.bindTexture,image=proto.texImage2D,sub=proto.texSubImage2D,draw=proto.drawArrays;
          const make=proto.createTexture;
          proto.createTexture=function(){m.allocated++;return make.call(this)};
          proto.bindTexture=function(target,texture){if(target===this.TEXTURE_2D&&texture){m.uploads.textureBinds++;m.boundTexture=texture;}return bind.apply(this,arguments);};
          proto.texImage2D=function(...a){
            const width=Number(a[3]),height=Number(a[4]),format=Number(a[6]),type=Number(a[7]);
            if(format===this.RG&&m.boundTexture){
              if(prev&&prev!==m.boundTexture)m.slotsChanged++;prev=m.boundTexture;
              const size=width+'x'+height;if(shapes.has(prev)&&shapes.get(prev)!==size)m.reallocations++;shapes.set(prev,size)
            }
            m.uploads.full++;const bytes=width*height*component(format)*(type===this.FLOAT?4:1);m.uploads.fullBytes+=bytes;
            shape(m.uploads,'fullShapes',width,height);if(m.boundTexture)m.uploads.uploadTextures.add(m.boundTexture);
            if(!m.renderer){const e=this.getExtension('WEBGL_debug_renderer_info');m.renderer=this.getParameter(e?e.UNMASKED_RENDERER_WEBGL:this.RENDERER);m.vendor=this.getParameter(e?e.UNMASKED_VENDOR_WEBGL:this.VENDOR);m.webgl=this.getParameter(this.VERSION);}
            return image.apply(this,a);
          };
          proto.texSubImage2D=function(...a){
            const width=Number(a[4]),height=Number(a[5]),format=Number(a[6]),type=Number(a[7]),cells=width*height;
            m.uploads.sub++;m.uploads.subCells+=cells;m.uploads.maxSubCells=Math.max(m.uploads.maxSubCells,cells);m.uploads.subBytes+=cells*component(format)*(type===this.FLOAT?4:1);
            shape(m.uploads,'subShapes',width,height);if(m.boundTexture)m.uploads.uploadTextures.add(m.boundTexture);
            return sub.apply(this,a);
          };
          proto.drawArrays=function(...a){m.draw++;return draw.apply(this,a);};
        }
        function tick(t){
          const seq=Number(document.querySelector('#phase26-feed')?.dataset.seq||0);
          if(seq>seen){m.coalesced+=seq-seen-1;seen=seq}
          if(seq>=1){m.t.push(t);if(m.t.length%30===1&&performance.memory)m.heap.push([seq,performance.memory.usedJSHeapSize]);}
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick);
        """)
        t=time.monotonic()
        p.goto(url+'?feed=raw&key=synthetic-memory&binary=1&speed=10'+('&gpu=dirty' if args.dirty else '')+('&render=batched' if args.batched else ''))
        p.locator('#app canvas:visible').first.wait_for()
        load=time.monotonic()-t
        before=cpu()
        deadline=t+60+args.books*max(0.15,2/args.hz)
        mark=0
        while 'elapsed_s' not in stats:
            if 'failure' in stats or time.monotonic()>deadline or errors:break
            if stats['acked']>=mark:
                print('accepted',stats['acked'],flush=True)
                mark+=500
            p.wait_for_timeout(250)
        p.wait_for_timeout(200)
        stats["browser_cpu_s"]=sum(v-before[k] for k,v in cpu().items() if k in before)
        metrics=p.evaluate("""()=>{const {uploads:u,boundTexture,...m}=window.m;return({...m,uploads:{...u,uploadTextures:u.uploadTextures.size,
            partialUploadPct:u.fullBytes+u.subBytes?100*u.subBytes/(u.fullBytes+u.subBytes):0},seq:Number(document.querySelector('#phase26-feed')?.dataset.seq||0),
            status:document.querySelector('#phase26-feed')?.textContent,depth:document.querySelector('#dhan-frame')?.textContent,
            isolated:crossOriginIsolated,finalHeap:performance.memory?.usedJSHeapSize??null})}""")
        p.screenshot(path=str(OUT/(args.name+'.png')))
        stats.update(browser=b.version,platform=platform.platform(),viewport=[1550,920],load_s=load,errors=errors)
        b.close()
    ts=metrics.pop('t')
    heap=metrics.pop('heap')
    stats.update(metrics)
    if len(ts)<3:raise RuntimeError('missing animation measurements')
    times=sorted(b-a for a,b in zip(ts,ts[1:]))
    pctl=lambda x:times[math.ceil(x*len(times))-1]
    heap_stats=dict(status='UNAVAILABLE',reason='performance.memory is unavailable in this browser')
    if heap and metrics['finalHeap'] is not None:
        warm=[v for seq,v in heap if seq>=300]
        baseline=(warm or [v for _,v in heap])[0]
        heap_stats=dict(status='MEASURED',bytes=[heap[0][1],metrics['finalHeap']],warm_bytes=baseline,
                        growth_pct=100*(metrics['finalHeap']/baseline-1),peak_sampled_bytes=max(v for _,v in heap))
    stats.update(samples=len(times),raf_hz=1000*len(times)/(ts[-1]-ts[0]),frame_p95_ms=pctl(.95),
                 frame_p99_ms=pctl(.99),js_heap=heap_stats)
    assert not errors and 'failure' not in stats and stats['acked']==metrics['seq']==args.books
    assert metrics['raster']['returned'] and metrics['nonempty'] and '0x0' not in metrics['raster']['shapes'], 'empty heatmap'
    assert args.canvas or (metrics['renderer'] and not metrics['lost'] and metrics['draw']), 'WebGL unavailable or lost'
    if args.d3d11:
        adapter=metrics['renderer'].lower()
        assert 'd3d11' in adapter and not any(s in adapter for s in ('swiftshader','warp','basic render','llvmpipe','software')),adapter
    assert stats['last_ns']==START+(args.books-1)*STEP and stats['key']+stats['delta']==args.books
    stats.update(actual_hz=args.books/stats['elapsed_s'],simulated_seconds=args.books*5)
    stats['raf_target_met']=bool(args.books==TOTAL and stats['raf_hz']>=60 and stats['frame_p99_ms']<16
        and heap_stats.get('growth_pct',float('inf'))<5)
    # rAF frequency is not a GPU presentation timestamp or proof of drawing each book.

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--books',type=int,default=TOTAL)
    ap.add_argument('--hz',type=float,default=25)
    ap.add_argument('--batched',action='store_true')
    ap.add_argument('--dirty',action='store_true')
    renderer=ap.add_mutually_exclusive_group()
    renderer.add_argument('--canvas',action='store_true')
    renderer.add_argument('--d3d11',action='store_true',help='Windows ANGLE with software fallback disabled')
    args=ap.parse_args()
    if not __debug__ or not 10<=args.books<=TOTAL or not 1<=args.hz<=100:raise ValueError('arguments')
    args.name='perf-'+('d3d11-' if args.d3d11 else '')+('canvas' if args.canvas else 'dirty' if args.dirty else 'default')+('-batched' if args.batched else '')+'-'+str(args.books)
    stats=dict(synthetic=True,config=vars(args),key=0,delta=0,connections=0,acked=0,first_ns=START)
    OUT.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory() as tmp,socket.socket() as sock:
        app=service(Path(tmp),args,stats)
        sock.bind(('127.0.0.1',0))
        url=f'http://127.0.0.1:{sock.getsockname()[1]}/'
        server=uvicorn.Server(uvicorn.Config(app,log_level='error',access_log=False,timeout_graceful_shutdown=3))
        def run():
            with asyncio.Runner(loop_factory=asyncio.SelectorEventLoop) as runner:runner.run(server.serve(sockets=[sock]))
        th=threading.Thread(target=run,daemon=True)
        th.start()
        try:
            for _ in range(150):
                if server.started:break
                time.sleep(.05)
            assert server.started
            measure(url,args,stats)
        finally:
            server.should_exit=True
            th.join(10)
            (OUT/(args.name+'.json')).write_text(json.dumps(stats,indent=2),encoding='utf8')
        print('PHASE26_MEASURED',stats,flush=True)

if __name__=='__main__':main()

