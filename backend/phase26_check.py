"""Runs only synthetic loopback data and the isolated Phase 2.6 bundle."""
import json
from pathlib import Path
from unittest.mock import patch
from playwright.sync_api import sync_playwright
import phase23_check
from phase2_verify import browser as archived
from phase26_server import build

OUT=Path(__file__).resolve().parents[1]/'outputs'/'phase26'
def exercise(url,out):
    from urllib.request import urlopen
    with urlopen(url.rstrip('/')+'/api/health',timeout=5) as response:
        health=json.load(response)
        assert health['mode']=='offline' and health['sequence']>0 and health['market']
    archived(url,out)
    report=[]
    common=None
    with sync_playwright() as pw:
        browser=pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
        for key,n in [('synthetic-memory',200),('synthetic-sync',20)]:
            page=browser.new_page(viewport={'width':1550,'height':920},service_workers='block')
            errors=[]
            workers=[]
            requests=[]
            page.on('worker',lambda w:workers.append(w.url.split('/')[-1]))
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('request',lambda r:requests.append(r.url) if r.method!='GET' or not r.url.startswith(url) else None)
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            # Observe actual worker transfers before the UI handles them. Never inject data.
            page.add_init_script("""window.received=[]; window.Worker=class extends Worker {
              constructor(url,opts){
                super(url,opts);
                if(String(url).includes('feeds.worker-')) this.addEventListener('message',({data:d})=>{
                  if(d?.bids instanceof Float64Array && received.length<8)
                    received.push([d.seq,d.stamp,d.market,Array.from(d.bids),Array.from(d.asks)]);
                });
              }
            }""")
            page.goto(url+'?feed=raw&key='+key+'&binary=1&speed=10&gpu=dirty')
            page.locator('#app canvas:visible').first.wait_for()
            page.wait_for_function("Number(document.querySelector('#phase26-feed')?.dataset.seq)>=8")
            page.locator('#dhan-frame').filter(has_text=f'{n}×{n}').wait_for()
            expected=page.request.get(url+'raw.json?key='+key).json()['frames']
            seq,shown=page.evaluate("()=>[Number(document.querySelector('#phase26-feed').dataset.seq),document.querySelector('#dhan-frame').textContent]")
            transferred=page.evaluate('window.received')
            assert len(transferred)==8
            projection=[]
            for pos,(cursor,stamp,market,bids,asks) in enumerate(transferred):
                raw=expected[pos]['mapper']
                assert int(cursor)==pos+1 and int(stamp)//1000000==raw['time']
                for side,rows in [('bids',bids),('asks',asks)]:
                    assert len(rows)==3*n
                    assert [rows[i:i+2] for i in range(0,len(rows),3)]==raw[side]
                projection.append([cursor,stamp,market,bids[:60],asks[:60]])
            if common is None:common=projection
            else:
                assert projection==common
                print('BROWSER_TOP20_PARITY_OK',len(projection),flush=True)
            book=expected[seq-1]['mapper']
            for label,side in [('Bid','bids'),('Ask','asks')]:
                assert label+' ₹'+format(book[side][0][0],'.2f') in shown,(seq,shown,book[side][0])
            def current_mark():
                page.wait_for_function("""mid=>{
                    const i=Number(document.querySelector('#phase26-feed').dataset.seq)-1;
                    return document.querySelector('#dhan-frame').dataset.mode!=='Replay' &&
                    document.querySelector('footer.statusbar .status-mark')?.textContent===mid[i];
                }""",arg=marks,timeout=6500)
            marks=["Midpoint ₹"+format((x["mapper"]["bids"][0][0]+x["mapper"]["asks"][0][0])/2,'.13g') for x in expected]
            current_mark()
            page.screenshot(path=out/f'binary-{n}.png')
            slider=page.get_by_role('slider',name='Depth replay seek')
            slider.fill('2')
            page.locator('#dhan-frame').filter(has_text='REPLAY').wait_for(timeout=6000)
            page.locator('footer.statusbar .status-mark').filter(has_text=marks[2]).wait_for(timeout=6000)
            page.get_by_role('button',name='Latest depth').click()
            page.wait_for_function("n=>Number(document.querySelector('#phase26-feed').dataset.seq)>n",arg=seq)
            current_mark()
            print('MIDPOINT_SEEK_OK',n,flush=True)
            if n==200:
                page.get_by_role('button',name='Screenshot',exact=True).first.click()
                page.locator('.shot-stage').wait_for()
                page.mouse.move(300,360)
                page.mouse.down()
                page.mouse.move(680,570,steps=6)
                page.mouse.up()
                page.keyboard.press('g')
                page.keyboard.press('Enter')
                page.wait_for_timeout(1800)
                page.keyboard.press('Enter')
                page.locator('.shot-preview:visible').wait_for(timeout=25000)
                with page.expect_download(timeout=10000) as download:page.keyboard.press('Control+s')
                path=out/'chart-export.gif'
                download.value.save_as(path)
                assert path.read_bytes()[:6] in (b'GIF87a',b'GIF89a')
                assert any('gif.worker-' in w for w in workers)
                print('GIF_EXPORT_OK',path.stat().st_size,flush=True)
            assert not errors and not requests,(errors,requests)
            assert any('feeds.worker-' in w for w in workers) and any('raster.worker-' in w for w in workers),workers
            assert not any('send.worker-' in w for w in workers)
            report.append(dict(key=key,seq=seq,shown=shown,workers=workers,external=requests,errors=errors))
            print('BINARY_CHART',report[-1],flush=True)
            page.context.close()
        browser.close()
    (out/'browser.json').write_text(json.dumps(report,indent=2))

def tied_replay(out):
    """Drive the real binary feed through a paused eviction, then seek within one millisecond."""
    import phase26_bench as bench
    import threading

    from phase25_ring import Provenance
    class PositionedRing(bench.Ring):
        ordinal=0
        def publish(self,book):
            self.ordinal+=1
            return super().publish(book,provenance=Provenance(
                1 if self.ordinal==1 else 2**53+self.ordinal,0,None,None))
    original=bench.stream
    release=threading.Event()
    def tied(count):
        for i,book in enumerate(original(count)):
            if i==12 and not release.wait(25):raise TimeoutError('paused selection')
            book['observed_at']=bench.START+(i+1)//2
            yield book
    def check(url,args,stats):
        with sync_playwright() as pw:
            browser=pw.chromium.launch()
            p=browser.new_page(viewport=dict(width=1750,height=920),service_workers='block')
            p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.add_init_script("""window.events=[];window.Worker=class extends Worker{
              constructor(url,opts){super(url,opts);if(String(url).includes('feeds.worker-'))
                this.addEventListener('message',({data:d})=>{if(d?.bids instanceof Float64Array)
                events.push([d.seq,d.stamp,d.identity,Array.from(d.bids),Array.from(d.asks)])})}}""")
            p.goto(url+'?feed=raw&key=synthetic-memory&binary=1&speed=10')
            slider=p.get_by_role('slider',name='Depth replay seek')
            bar=p.locator('#dhan-frame')
            def select(position,seq):
                slider.evaluate("(s,i)=>{s.value=i;s.dispatchEvent(new Event('input'))}",str(position))
                bar.filter(has_text=f'#{seq} ').wait_for(timeout=4000)
                return [bar.inner_text(),p.locator('#dhan-metrics').inner_text()]
            p.wait_for_function("document.querySelector('#phase26-feed')?.dataset.seq==='12'",timeout=15000)
            p.wait_for_function("document.querySelector('[aria-label=\"Depth replay seek\"]').max==='11'")
            early=select(1,2)
            assert '1766547900000000001 ns' in early[0]
            release.set()
            p.wait_for_function("document.querySelector('#phase26-feed')?.dataset.state==='complete'",timeout=40000)
            bar.filter(has_text='Outside retained depth #2').wait_for(timeout=4000)
            assert stats['acked']==306 and p.locator('#phase26-feed').get_attribute('data-first')=='7'
            assert slider.get_attribute('max')=='299'
            selected=select(1,8)
            p.screenshot(path=out/'tied.png')
            select(2,9)
            assert select(1,8)==selected
            late=select(299,306)
            assert f'Ordinal {2**53+306}.0' in late[0]
            stats['late']=late
            p.get_by_role('button',name='Latest depth').click()
            p.wait_for_function("document.querySelector('#dhan-frame').dataset.mode!=='Replay'")
            events=p.evaluate('window.events')
            assert len(events)==306 and not errors
            for i,(book,event) in enumerate(zip(tied(306),events,strict=True)):
                seq,stamp,identity,bids,asks=event
                assert seq==str(i+1) and stamp==str(book['observed_at']) and identity==events[0][2]
                for side,flat in [('bids',bids),('asks',asks)]:
                    assert flat==[v for row in book[side] for v in (float(row['price']),int(row['size']),row['orders'])]
            stats.update(selected=selected,early=early,retained=[7,306],checked_rows=len(events)*400,evicted=2)
            browser.close()
    with patch.object(bench,'Ring',PositionedRing),patch.object(bench,'stream',tied),patch.object(bench,'measure',check),patch.object(bench,'OUT',out),patch('sys.argv',['tied','--books','306','--hz','50']):
        bench.main()

if __name__=='__main__':
    if not __debug__:raise RuntimeError('assertions required')
    with patch.object(phase23_check,'browser',exercise):phase23_check.check(build,OUT)
    tied_replay(OUT/'ties')
    print('PHASE26_CHART_OK')
