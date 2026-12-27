"""Synthetic fixtures, independent OHLC and trade inputs. Offline only."""
import json,tempfile,sys
from pathlib import Path
from phase1_raw import ROOT,Recorder
from phase1_index_instruments import CASES,packet
from phase1_sync import source_id
from phase1_chart_server import create_app
from fastapi.testclient import TestClient
from playwright.sync_api import sync_playwright

T=1766547900000+58*60000
KEY='synthetic-sync'
out=Path('outputs/phase1/close')

def generate(root, *, preview=None, save_depth=20, writer=Recorder):
    case=CASES['ce']
    dest=root/KEY
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        stage=Path(tmp)  # keep the prebuilt index beside the final archive root
        instrument=dict(exchange_segment=case[0],security_id=case[1],tick_size=float(case[3]),
                        symbol='SYNTH-SYNC',instrument_type='option',lot_size=case[6],expiry='2026-01-27',side=case[-1],strike=25000)
        (stage/'instrument.json').write_text(json.dumps(instrument))
        with writer(stage,case[:4],save_depth=save_depth) as w:
            for j in range(181):
                raw=packet(case,j,T//1000+j*5)
                stamp=(T+j*5000)*10**6
                seq=w.append(raw,stamp,j+1)
                if preview is not None:preview.accept(raw,stamp,seq,j+1,instrument)
        if w.index_failure:raise w.index_failure
        bars=[]
        trades=[]
        for i in range(15):
            start=T+i*60000
            o,c=(135.1,135.4) if i%2==0 else (135.4,135.1)
            bars.append([start,o,135.5,135.0,c,10000+i,start+60000+(5000 if i==2 else 0)])
            for k,(side,amount,est) in enumerate([('buy',200,False),('sell',150,True),('sell',50,False),('buy',50,True)]):
                ms=start+10000*(k+1)
                trades.append(dict(id=str(len(trades)),price=c,quantity=amount,side=side,exchange=ms-10,received=ms,is_estimated=est))
        (stage/'market.json').write_text(json.dumps(dict(instrument=instrument,schema=1,source_id=source_id(stage),bars=bars,trades=trades)))
        stage.rename(dest)
    return dest

def checks(root):
    archive=generate(root)
    client=TestClient(create_app(root),base_url='http://127.0.0.1')
    url='/raw.json?key='+KEY
    page=client.get(url+'&limit=25').json()
    assert len(page['evidence']['bars'])==2 and len(page['evidence']['trades'])==8
    assert len(client.get(url+'&limit=37').json()['evidence']['bars'])==2
    assert len(client.get(url+'&limit=38').json()['evidence']['bars'])==3
    p=archive/'market.json'
    saved=p.read_bytes()
    for field,value in [('source_id','incompatible'),('instrument',{}),('bars',[[T,1,1,1,1,0,T]])]:
        m=json.loads(saved)
        m[field]=value
        p.write_text(json.dumps(m))
        assert client.get(url).status_code==409
    m=json.loads(saved)
    del m['trades'][0]['is_estimated']
    p.write_text(json.dumps(m))
    assert client.get(url).status_code==409
    p.write_bytes(saved)
    print('SYNC_API_OK',flush=True)

def browser_check():
    origin='http://127.0.0.1:18143/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        page=browser.new_page(viewport={'width':1550,'height':950},service_workers='block')
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_default_timeout(25000)
        try:
            page.goto(origin+'?feed=raw&key='+KEY)
            panel=page.locator('#raw-evidence')
            panel.filter(has_text='CVD Δ 2250').wait_for()
            assert 'CVD Δ -1500' in panel.inner_text()
            page.locator('#app canvas:visible').first.wait_for()
            page.wait_for_timeout(1800)
            print('Archive',panel.inner_text(),page.locator('#app').inner_text()[:440],flush=True)
            page.screenshot(path=out/'sync.png')
            slider=page.get_by_role('slider',name='Depth replay seek')
            for pos,stamp in [(23,'10:13:00'),(24,'10:14:00'),(36,'10:14:00'),(37,'10:15:00'),(29,'10:14:00')]:
                slider.fill(str(pos))
                panel.filter(has_text=stamp).wait_for()
                page.wait_for_timeout(250)
                assert stamp in panel.inner_text()
                print(pos,panel.inner_text(),flush=True)
            assert '200/0' in panel.inner_text() and '0/150' in panel.inner_text()
            assert 'CVD Δ 500' in panel.inner_text() and 'CVD Δ -350' in panel.inner_text()
            page.screenshot(path=out/'sync-mixed.png')
            with page.expect_navigation():
                page.locator('#raw-lane').select_option('estimated')
            panel.filter(has_text='CVD Δ 2250').wait_for()
            assert page.locator('#raw-lane').input_value()=='estimated'
            page.locator('#app canvas:visible').first.wait_for()
            assert not errors,errors
            print('SYNC_BROWSER_OK')
        finally:
            print('Errors',errors, page.locator('#india-nav').inner_text()[-520:])
            page.screenshot(path=out/'sync-last.png')
            browser.close()

if __name__=='__main__':
    if '--fixture' in sys.argv:print(generate(ROOT))
    else:
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'raw'
            root.mkdir()
            checks(root)
        browser_check()

