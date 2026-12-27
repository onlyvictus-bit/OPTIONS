"""Offline retention regression. No broker or original recorder. All opt-in examples are disposable."""
import tempfile,json,struct,subprocess,sys,hashlib,sqlite3,zlib
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch
from phase1_raw import Recorder,records,events,identity,HEADER,ROOT
from phase1_batch import BurstRecorder
from phase1_capture import Journal,Sampler
from test_phase1_capture import fixture
from phase1_index_instruments import CASES,packet
from phase1_depth_index import page,frame
from phase2_preview import build,CORE
from test_phase1_binary import side
from fastapi.testclient import TestClient
from playwright.sync_api import sync_playwright
from urllib.request import urlopen
T=1766547900000000123
spec=('NSE_EQ','2885',200,'0.05')
out=Path('outputs/phase2')
def refuse(fn):
    try:fn()
    except (ValueError,TypeError):return
    raise AssertionError('accepted invalid input')

def policy(root):
    sentinel=0xFACEB00C
    book=bytearray(side(41,200)+side(51,200))
    for idx in (0,3212):
        for n in (20,199):struct.pack_into('<I',book,idx+20+n*16,sentinel)
    book=bytes(book)
    bad=bytearray(book)
    struct.pack_into('<d',bad,12+16*20,99.001)
    other=bytearray(book)
    struct.pack_into('<I',other,20+16*20,1)
    from phase2_depth import Retention
    from phase1_binary import Decoder
    for width in (5,20):
        assert Retention(Decoder(*spec[:2],width,spec[3]),20).packet(book)==(b'!',None)
    marker=struct.pack('<I',sentinel)
    for mode in (0,True,21,201,'200',None):refuse(lambda:Recorder(root/'bad',spec,save_depth=mode))
    for group in (False,True):
        d=root/('group' if group else 'single')
        # Hold the seal worker only while inspecting the actual pending bytes.
        import threading
        ready=threading.Event()
        seal=Recorder._seal
        with patch.object(Recorder,'_seal',lambda self:(ready.wait(20),seal(self))):
            with BurstRecorder(d,spec) as w:
                try:
                    batch=[(book,T,1),(book,T,1),(bytes(other),T,1),(bytes(bad),T+1,2),
                           (book[:3212],T+2,3),(book[3212:],T+3,4),(book+book,T+4,5)]
                    if group:w.append_batch(batch)
                    else:
                        for row in batch:w.append(*row)
                    pending=w.db.execute("select payload,wire_sha256 from pending where kind='packet' order by seq_no").fetchall()
                    assert [len(x) for x,h in pending]==[664,664,664,1,332,332,1328]
                    assert all(marker not in x and h==hashlib.sha256(row[0]).digest() for (x,h),row in zip(pending,batch))
                finally:ready.set()
        if w.index_failure:raise w.index_failure
        rows=list(records(d))
        assert [r['payload'] for r in rows if r['kind']=='packet']==[x for x,h in pending]
        assert identity(d)['level']==20 and identity(d)['input_level']==200
        results=list(events(d))
        assert sum(r['kind']=='duplicate' for r in results)==1
        assert {'sequence_regression','invalid_packet'}<={r.get('reason') for r in results}
        books=[r['book'] for r in results if r['kind']=='book']
        assert len(books)==4 and all(len(b['bids'])==len(b['asks'])==20 for b in books)
        assert all(marker not in p.read_bytes() for p in d.rglob('*') if p.is_file())
        refuse(lambda:Recorder(d,spec,save_depth=200))
        with Recorder(d,spec) as w:w.append(book,T+100,1)
        assert len([r for r in events(d) if r['kind']=='book'])==5
    with Recorder(root/'explicit',spec,save_depth=200) as w:w.append(book,T,1)
    assert list(records(root/'explicit'))[1]['payload']==book
    refuse(lambda:Recorder(root/'explicit',spec))
    for name,c in CASES.items():
        b=packet(c,0,T//10**9)
        with Recorder(root/name,c[:4]) as w:w.append(b,T,1)
        book0=next(e['book'] for e in events(root/name) if e['kind']=='book')
        assert len(book0['bids'])==len(book0['asks'])==min(c[4],20)
    for n in (5,20,200):
        d=root/('orb'+str(n))
        sampler=Sampler(Journal(d))
        sampler.receive(*fixture('FNO',n))
        sampler.flush()
        snap=next(r for f in d.glob('*.jsonl') for r in map(json.loads,f.read_text().splitlines()) if r['kind']=='snapshot')
        assert len(snap['bids'])==len(snap['asks'])==snap['depth']==min(n,20)
    print('RETENTION_OK pending Parquet grouped duplicate off-tick opt-in restart ORB widths',flush=True)

def parity(root,build=build):
    app,p=build(root)
    c=TestClient(app,base_url='http://127.0.0.1')
    resp=c.get('/raw.json?key=synthetic-sync')
    assert resp.headers.get('X-Depth-Index')=='hit',resp.text[:80]
    saved=resp.json()
    live=c.get('/raw.json?key=synthetic-memory').json()
    assert saved['evidence']==live['evidence']
    assert len(p.projections)==len(live['frames'])==len(saved['frames'])==181
    for a,b,proj in zip(live['frames'],saved['frames'],p.projections):
        x,y=a['map']['data'],b['map']['data']
        assert x['ingest_ts_ns']==y['ingest_ts_ns']==str(proj['received_ns'])
        assert (x['seq_no'],x['epoch'],x['subindex'])==(y['seq_no'],y['epoch'],y['subindex'])
        assert x['seq_no']==proj['ordinal']
        assert x.get('wire_subindex',x['subindex'])==proj['subindex']
        assert y['source_seq'] is None or y['source_seq']==x['source_seq']
        assert y['projection']=='top_n_v1' and y['input_level']==200 and y['level']==20
        assert proj['qty_unit']=='unknown' and proj['sequence_scope']=='unknown'
        for label,side_name in [('buy','bid'),('sell','ask')]:
            before=x['depth'][label]
            after=y['depth'][label]
            assert len(before)==200 and len(after)==20 and before[:20]==after
            canonical=[(r['px_ticks'],r['qty'],r['orders']) for r in proj['rows'] if r['side']==side_name]
            assert canonical==[(int(Decimal(str(r['price']))*20),r['quantity'],r['orders']) for r in after]
    assert c.get('/raw.json?key=synthetic-sync&start=180').json()['frames']==saved['frames'][-1:]
    assert c.get('/raw.json?key=synthetic-memory&start=181').status_code==416
    assert c.get('/raw.json?key=synthetic-memory').headers['cache-control']=='no-store'
    print('RUST_INDEX_PARITY_OK 181 full books 7240 saved rows',flush=True)

def browser(url='http://127.0.0.1:18144/',out=out):
    with sync_playwright() as pw:
        b=pw.chromium.launch()
        p=b.new_page(viewport={'width':1550,'height':920},service_workers='block')
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(url+'?feed=raw&key=synthetic-memory')
        for key,n in [('synthetic-memory',200),('synthetic-sync',20)]:
            if n==20:
                with p.expect_navigation():p.get_by_label('Recorded depth',exact=True).select_option(key)
            p.locator('#dhan-frame').filter(has_text=f'{n}×{n}').wait_for()
            p.locator('#app canvas:visible').first.wait_for()
            p.locator('#raw-evidence').filter(has_text='CVD Δ 2250').wait_for()
            p.wait_for_timeout(3000)
            print(key,p.locator('#dhan-frame').inner_text(),flush=True)
            p.screenshot(path=out/f'book-{n}.png')
            p.get_by_role('slider',name='Depth replay seek').fill('29')
            p.locator('#raw-evidence').filter(has_text='CVD Δ -350').wait_for()
        assert not errors,errors
        p.context.close()
        b.close()
    print('CHART_POLICY_OK')
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        policy(Path(tmp)/'policy')
        parity(Path(tmp)/'view')
    browser()
    print('PHASE2_OK')
