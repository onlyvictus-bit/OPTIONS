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

if __name__=='__main__':
    if not __debug__:raise RuntimeError('assertions required')
    with patch.object(phase23_check,'browser',exercise):phase23_check.check(build,OUT)
    print('PHASE26_CHART_OK')
