"""Synthetic-only original chart and temporary Parquet conformance."""
from pathlib import Path
import sys,json
from phase1_index_instruments import CASES
from phase26_server import temporary_bundle
import phase26_check as c
def check(url,out):
    with c.sync_playwright() as pw:
        b=pw.chromium.launch(args=['--disable-background-timer-throttling','--disable-renderer-backgrounding'])
        pages=[]
        errors=[]
        for key,transport in [('synthetic-memory','columns'),('synthetic-sync',''),('synthetic-sync','bundle')]:
            p=b.new_page(viewport={'width':1280,'height':800},service_workers='block')
            p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.add_init_script("""window.rows=[];window.Worker=class extends Worker{
              constructor(url,opts){super(url,opts);if(String(url).includes('feeds.worker-'))
                this.addEventListener('message',({data:d})=>{if(d?.bids instanceof Float64Array)
                rows.push([d.seq,d.stamp,d.identity,Array.from(d.bids.slice(0,60)),Array.from(d.asks.slice(0,60)),d.bids.length,d.asks.length,d.provenance,d.dataset,d.supervised])})}}""")
            p.on('websocket',lambda ws: print(ws.url,flush=True))
            p.goto(url+'?feed=raw&key='+key+'&binary=1&speed=10'+('&transport='+transport if transport else ''))
            pages.append((p,p.request.get(url+'raw.json?key='+key).json()))
        results=[]
        for idx,((p,raw),depth) in enumerate(zip(pages,[200,20,20])):
            p.wait_for_function("document.querySelector('#phase26-feed')?.dataset.state==='complete'||document.querySelector('#phase26-feed')?.dataset.state==='held'",timeout=145000)
            print(p.locator('#phase26-feed').inner_text(),p.locator('#dhan-metrics').inner_text(),errors,flush=True)
            p.screenshot(path=out/('bundle.png' if idx==2 else f'phase3-{depth}.png'))
            assert p.locator('#phase26-feed').get_attribute('data-state')=='complete'
            rows=p.evaluate('window.rows')
            assert len(rows)==len(raw['frames'])==181
            item=raw['frames'][0]['map']['data']['instrument']
            assert item['side']==CASES['ce'][-1] and item['lot_size']==CASES['ce'][6] and item['security_id']==CASES['ce'][1]
            print('OPTION',item['security_id'],item['side'],item['lot_size'],flush=True)
            for i,(row,f) in enumerate(zip(rows,raw['frames'])):
                d=f['map']['data']
                assert row[0]==str(i+1) and row[1]==d['ingest_ts_ns'] and row[5:7]==[depth*3]*2
                assert bool(row[9])==(idx!=1)
                if idx==2:d=pages[0][1]['frames'][i]['map']['data']
                assert row[8]==d.get('dataset_revision')
                assert row[7]==dict(archiveOrdinal=str(d['seq_no']),bookSubindex=str(d['subindex']),wireSubindex=None if d.get('wire_subindex') is None else str(d['wire_subindex']),sourceSeq=d['source_seq']),(i,row[7],d.get('wire_subindex'))
                assert json.loads(row[2])[2]==str(d['epoch'])
                for j,side in enumerate(('buy','sell')):
                    assert row[3+j]==[v for x in d['depth'][side][:20] for v in (x['price'],x['quantity'],x['orders'])]
            results.append([x[:2]+x[3:5] for x in rows])
            print(depth,len(rows),rows[-1][0:3],flush=True)
        assert not errors and results[0]==results[1]==results[2]
        for cache in caches:
            status=cache.status()
            print('SUPERVISED_CACHE',status,flush=True)
            assert status['misses']==181 and status['entries']<=8
        for x,y in zip(pages[0][1]['frames'],pages[1][1]['frames']):
            assert x['map']['data']['wire_subindex']==1 and x['map']['data']['subindex']==0
            assert x['map']['data']['source_seq'] is not None and y['map']['data']['source_seq'] is None
            for key in ['seq_no','subindex','epoch','ingest_ts_ns']:
                assert x['map']['data'][key]==y['map']['data'][key],key
        print('Wire part 1, completed book 0. Source sequence preserved in RAM and typed storage. BROWSER_181_PARITY_OK',flush=True)
        b.close()

def build_checked(root):
    app,preview=c.build(root)
    cache,events=temporary_bundle(app,preview,root.parent/'phase3-bundle')
    assert len(events)==181 and app.state.phase3_columns.status()['misses']==0
    global caches
    caches=[app.state.phase3_columns,cache]
    assert cache.status()==dict(entries=0,bytes=0,hits=0,misses=0,limit=8,max_bytes=1<<20)
    print('V2_BUNDLE_OK',len(events),sum(len(e['body']['book']['rows']) for e in events),flush=True)
    return app,preview

if __name__=='__main__':
    out=Path(sys.argv[1]) if len(sys.argv)>1 else c.OUT.parent/'phase3'
    # Exercise the same full-depth pipeline with a distinct synthetic put and lot.
    # The standard short PE fixture stays available for the sparse ladder checks.
    call=CASES['ce']
    put=(call[0],'900006',*call[2:6],25,'option','PE')
    with c.patch.object(c.phase23_check,'browser',check):
        for case in (call,put):
            with c.patch.dict(CASES,ce=case):
                c.phase23_check.check(build_checked,out/case[-1])
