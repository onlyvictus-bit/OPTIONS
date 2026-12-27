"""End-to-end synthetic collector and replay acceptance. No provider routes."""
import json,tempfile,sys,struct
from pathlib import Path
from phase25_engine import evaluate
from phase25_clock import ReplayClock
from phase25_transport import mount,unpack
from phase25_ring import Client
from phase23_preview import fixture_master,fixture_slot
from phase24_journal import Journal
from phase24_store import Reader,project,NS
from phase1_index_instruments import CASES,packet
from phase24_load import START
from phase24_check import build as preview
from phase23_check import check

OUT=Path(__file__).resolve().parents[1]/'outputs'/'phase25'

def archive(root,output,name,n=72,save=20):
    case=CASES[name]
    market=':'.join(case[:2])
    master=fixture_master(root/'master')
    folder=root/'source'
    with Journal(folder,case[:4],incremental=False,save_depth=save) as writer:
        slot=fixture_slot(master,[name],archives={market:writer})
        slot.connect(START,START+3600*NS)
        pin=json.loads((folder/'adapter.json').read_bytes())
        meta=dict(segment=case[0],sid=case[1],level=case[2],tick=case[3],source='offline_binary',sampled=False)
        def capture():
            yield dict(kind='gap',reason='history_begins_here',epoch=1,seq_no=1,ingest_ts_ns=None)
            for i in range(n):
                stamp=START+i*10000000+(NS if i>=n//2 else 0)
                if i==n//2:
                    slot.disconnect(stamp-NS)
                    boundary=writer.flush()
                    yield dict(kind='gap',reason='disconnect',epoch=writer.epoch,seq_no=boundary,ingest_ts_ns=stamp-NS)
                    slot.connect(stamp,START+3600*NS)
                if i%500==0:slot.tick(stamp,ping=True)
                raw=bytearray(packet(case,i,stamp//NS))
                # Start with the balanced reference, then change the displayed bid quantity.
                if case[2]>5 and i%4 in (1,2):
                    struct.pack_into('<I',raw,20,case[6]*(120 if i%4==1 else 5))
                row,=slot.feed(bytes(raw),stamp)
                # Synthetic parity requires a durable sample before signal evaluation.
                if writer.flush()!=row['saved_ordinal']:raise RuntimeError('not committed')
                yield dict(kind='book',seq_no=row['saved_ordinal'],subindex=0,epoch=row['epoch'],
                           book=row['book'],ingest_ts_ns=stamp)
            slot.stop(stamp)
            yield dict(kind='gap',reason='stopped',epoch=writer.epoch,seq_no=writer.flush()+1,ingest_ts_ns=None)
        opts=dict(synthetic=True,depth=min(case[2],save),threshold='0.01',checkpoint_count=20)
        original=evaluate(capture(),meta,pin,output/'capture.jsonl',**opts)
    r=project(folder,root/'hot',slot.calendar)
    clock=ReplayClock(speed=10)
    frames=[]
    def observe(ring,frame,feature):
        frames.append((frame.stream.generation,frame.seq,feature['state']))
    for mode in ('replay','restart'):
        if mode=='restart':clock.seek()
        frames.clear()
        reader=Reader(root/'hot')
        result=evaluate(reader.events(),reader.m['meta'],reader.m['pin'],output/(mode+'.jsonl'),
            clock=clock,on_book=observe,seek_index=1 if mode=='replay' else n//2+3,**opts)
        if result!=original:raise ValueError((original,result))
        assert len(frames)==(n if mode=='replay' else n-n//2)
        assert frames[0][:2]==(clock.generation,1)
        assert (output/'capture.jsonl').read_bytes()==(output/(mode+'.jsonl')).read_bytes()
    assert result['books']==n and result['signals'] and not result['rejected']
    return result

def build(root):
    app,p=preview(root)
    reader=Reader(root.parent/'hot')
    latest=[]
    def publish(ring,frame,feature):latest[:]=[ring,feature]
    status=evaluate(reader.events(),reader.m['meta'],reader.m['pin'],root.parent/'chart.jsonl',
                 synthetic=True,on_book=publish)
    ring,feature=latest
    # Register before the original catch-all static mount.
    fallback=app.router.routes[-1]
    if getattr(fallback,'path',None)!='':raise RuntimeError('unexpected chart routes')
    app.router.routes.pop()
    mount(app,ring)
    @app.get('/phase25/status')
    def summary():return dict(status,synthetic=True,feature=feature,market=ring.stream.market)
    app.router.routes.append(fallback)
    return app,p

def smoke(root):
    from fastapi.testclient import TestClient
    app,_=build(root)
    with TestClient(app,base_url='http://127.0.0.1',client=('127.0.0.1',50000)) as c:
        status=c.get('/phase25/status').json()
        assert status['books']==181 and status['last_book']==status['feature']['state']
        with c.websocket_connect('ws://127.0.0.1/phase25/ws',headers={'origin':'http://127.0.0.1'}) as ws:
            snapshot=unpack(ws.receive_bytes())
            book=Client(snapshot.stream).join(snapshot)
            last=list(Reader(root.parent/'hot').books(180,1))[0][1]['book']
            assert book==last and snapshot.seq==181
        import time
        with c.websocket_connect('ws://127.0.0.1/phase25/ws?speed=10',headers={'origin':'http://127.0.0.1'}) as ws:
            first=unpack(ws.receive_bytes())
            start=time.monotonic()
            client=Client(first.stream)
            assert first.seq==1
            expected=list(Reader(root.parent/'hot').books(0,2))
            assert client.join(first)==expected[0][1]['book']
            ws.send_text('1')
            second=unpack(ws.receive_bytes())
            elapsed=time.monotonic()-start
            assert second.seq==2 and client.receive(second)==expected[1][1]['book']
            assert .40<=elapsed<2,elapsed
            print('PACED_SOCKET_OK',elapsed,flush=True)
    print('CHART_SOCKET_OK',status['last_book'],flush=True)

if __name__=='__main__':
    if not __debug__:raise RuntimeError('assertions required')
    if sys.argv[1:]==['--serve']:
        import uvicorn
        with tempfile.TemporaryDirectory() as tmp:
            app,_=build(Path(tmp)/'raw')
            uvicorn.run(app,host='127.0.0.1',port=18147,access_log=False)
    else:
        if sys.argv[1:]:raise ValueError('unknown arguments')
        results={}
        for name,save in [('ce',20),('stock',20),('future',20),('pe',20),('mcx',20),('ce',200)]:
            with tempfile.TemporaryDirectory() as tmp:
                key=name+str(save)
                results[key]=archive(Path(tmp),OUT/key,name,save=save)
                print(key,results[key],flush=True)
        with tempfile.TemporaryDirectory() as tmp:smoke(Path(tmp)/'raw')
        check(build,OUT/'chart')
        (OUT/'acceptance.json').write_text(json.dumps(results,indent=2))
        print('PHASE25_OK')
