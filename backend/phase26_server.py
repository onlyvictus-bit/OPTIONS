"""Isolated browser entry. Builds a temporary synthetic fixture for every invocation."""
from pathlib import Path
from tempfile import TemporaryDirectory
import uvicorn
from fastapi import FastAPI
from starlette.staticfiles import StaticFiles
from phase25_run import build as previous
from phase25_ring import Ring,Stream
from phase25_transport import mount
from phase24_store import Reader

DIST=Path(__file__).resolve().parents[1]/'dist-phase26'

def frontend(app):
    if not (DIST/'index.html').is_file():raise RuntimeError('missing isolated VITE_DHAN build')
    if app.router.routes[-1].path!='':raise RuntimeError('static mount order')
    app.router.routes.pop()
    app.mount('/',StaticFiles(directory=DIST,html=True))

def build(root):
    app,p=previous(root)
    m=Reader(root.parent/'hot').m
    projection=p.projections[0]
    stream=Stream('offline',projection['market'],projection['epoch'],m['revision'],0,projection['tick'])
    ring=Ring(stream,capacity=len(p.frames))
    for f,r in zip(p.frames,p.projections,strict=True):
        data=f['map']['data']
        if r['market']!=stream.market or r['epoch']!=stream.epoch or r['tick']!=stream.tick:
            raise ValueError('mixed stream')
        stamp=int(data['ingest_ts_ns'])
        if stamp!=r['received_ns']:raise ValueError('receipt mismatch')
        def levels(side):
            return [dict(price=str(row['price']),size=str(row['quantity']),orders=row['orders'])
                    for row in data['depth'][side]]
        ring.publish(dict(market=stream.market,observed_at=stamp,bids=levels('buy'),asks=levels('sell')))
    # Reuse Phase 2.5's bounded transport, origin checks, pacing and resync protocol.
    transport=FastAPI()
    mount(transport,ring)
    saved=next(route.endpoint for route in app.router.routes if route.path=='/phase25/ws')
    app.add_api_websocket_route('/api/v3/ws/saved',saved)
    app.router.routes.insert(-1,app.router.routes.pop())
    app.add_api_websocket_route('/api/v3/ws',transport.router.routes[-1].endpoint)
    app.router.routes.insert(-1,app.router.routes.pop())
    frontend(app)
    return app,p

if __name__=='__main__':
    with TemporaryDirectory() as tmp:
        app,_=build(Path(tmp)/'raw')
        print("Synthetic replay only. Open http://127.0.0.1:18148/?feed=raw&key=synthetic-memory&binary=1&speed=10",flush=True)
        uvicorn.run(app,host='127.0.0.1',port=18148,access_log=False)

