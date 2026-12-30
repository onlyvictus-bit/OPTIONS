"""Isolated browser entry. Builds a temporary synthetic fixture for every invocation."""
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock
from collections import OrderedDict
import uvicorn
from fastapi import FastAPI, Response
from starlette.staticfiles import StaticFiles
from phase25_run import build as previous
from phase25_ring import Provenance,Ring,Stream,ResyncRequired
from phase25_transport import mount
from phase3_contract import columns
from phase24_store import Reader

DIST=Path(__file__).resolve().parents[1]/'dist-phase26'


class ColumnCache:
    """Bounded, lazy column serializer for one immutable replay ring.

    The normal binary replay never creates column messages.  The typed route
    creates a message only after a local client asks for it and retains a small
    LRU set because the transport may price outstanding frames before sending.
    """
    def __init__(self, bindings, *, limit=8, max_bytes=1<<20):
        if not bindings or not 1<=limit<=256 or not 4096<=max_bytes<=4<<20:
            raise ValueError('column cache budget')
        self._bindings=dict(bindings)
        self._limit=limit
        self._max_bytes=max_bytes
        self._items=OrderedDict()
        self._sizes={}
        self._bytes=0
        self._hits=self._misses=0
        self._lock=Lock()

    def size(self,frame):
        if frame.seq not in self._sizes:
            event,contract=self._bindings[frame.seq]
            self._sizes[frame.seq]=columns(event,contract,frame,size_only=True)
        return self._sizes[frame.seq]

    def __call__(self, frame):
        seq=frame.seq
        with self._lock:
            raw=self._items.pop(seq,None)
            if raw is not None:
                self._items[seq]=raw
                self._hits+=1
                return raw
        event,contract=self._bindings.get(seq,(None,None))
        if event is None:
            raise ValueError('unbound typed frame')
        raw=columns(event,contract,frame)
        if self.size(frame)!=len(raw):raise ValueError('column size mismatch')
        if len(raw)>self._max_bytes:
            raise ValueError('typed frame exceeds cache budget')
        with self._lock:
            old=self._items.pop(seq,None)
            if old is not None:
                self._items[seq]=old
                self._hits+=1
                return old
            self._misses+=1
            while self._items and (len(self._items)>=self._limit or self._bytes+len(raw)>self._max_bytes):
                _,evicted=self._items.popitem(last=False)
                self._bytes-=len(evicted)
            self._items[seq]=raw
            self._bytes+=len(raw)
            return raw

    def status(self):
        with self._lock:
            return dict(entries=len(self._items),bytes=self._bytes,hits=self._hits,
                        misses=self._misses,limit=self._limit,max_bytes=self._max_bytes)

def replay_health(app,ring):
    # Isolated replay readiness, independent of live market-data health.
    @app.get('/api/health')
    def health(response:Response):
        response.headers['Cache-Control']='no-store'
        try:
            frame=ring.snapshot()
        except ResyncRequired:
            response.status_code=503
            return dict(mode='offline',ready=False)
        return dict(mode='offline',ready=True,market=frame.stream.market,sequence=frame.seq)


def frontend(app):
    if not (DIST/'index.html').is_file():raise RuntimeError('missing isolated VITE_DHAN build')
    if app.router.routes[-1].path!='':raise RuntimeError('static mount order')
    app.router.routes.pop()
    app.mount('/',StaticFiles(directory=DIST,html=True))

def _book(frame, *, depth=None):
    data=frame['map']['data']
    def levels(side):
        rows=data['depth'][side]
        if depth is not None:rows=rows[:depth]
        return [dict(price=str(row['price']),size=str(row['quantity']),orders=row['orders']) for row in rows]
    return dict(market=data['instrument']['exchange_segment']+':'+data['instrument']['security_id'],
                observed_at=int(data['ingest_ts_ns']),bids=levels('buy'),asks=levels('sell'))


def _provenance(frame):
    data=frame['map']['data']
    source=data.get('source_seq')
    return Provenance(int(data['seq_no']),int(data['subindex']),
                      None if data.get('wire_subindex') is None else int(data['wire_subindex']),
                      None if source is None else int(source))


def _bind(ring, events, frames):
    if len(events)!=len(frames):raise ValueError('typed bundle length')
    bindings={}
    for event,frame,wire in zip(events,frames,ring.after(0),strict=True):
        h=event['header']
        data=frame['map']['data']
        if (h['instrument']!=ring.stream.market or h['received_ns']!=wire.stamp or
            wire.provenance.archive_ordinal!=int(data['seq_no']) or h['epoch']!=ring.stream.epoch or
            h['subindex']!=wire.provenance.wire_subindex or
            data.get('contract') is None):raise ValueError('typed bundle identity')
        bindings[wire.seq]=(event,data['contract'])
    return ColumnCache(bindings)


def install_bundle(app, preview, bundle_events):
    """Expose validated typed storage only on the explicit local bundle route."""
    if getattr(app.state,'phase3_bundle',None) is not None:
        raise ValueError('bundle route already installed')
    stream=getattr(app.state,'phase3_stream',None)
    if type(stream) is not Stream:raise ValueError('missing replay stream')
    bundle_ring=Ring(stream,capacity=len(preview.frames))
    for event,frame in zip(bundle_events,preview.frames,strict=True):
        depth=event['body'].get('depth_per_side') if event['body'].get('kind')=='snapshot' else None
        if type(depth) is not int or not 1<=depth<=200:raise ValueError('typed bundle depth')
        bundle_ring.publish(_book(frame,depth=depth),provenance=_provenance(frame))
    bundle_cache=_bind(bundle_ring,bundle_events,preview.frames)
    bundled=FastAPI()
    mount(bundled,bundle_ring,serialize=bundle_cache,measure=bundle_cache.size)
    app.add_api_websocket_route('/api/v3/ws/bundle',bundled.router.routes[-1].endpoint)
    app.router.routes.insert(-1,app.router.routes.pop())
    contract=preview.frames[0]['map']['data']['contract']
    for e,p in zip(bundle_events,preview.projections,strict=True):
        if e['header']['dataset_revision']!=p['dataset_revision'] or e['body']['book']['rows']!=p['rows']:
            raise ValueError('stored projection drift')
    @app.get('/api/v3/bundle-meta')
    def bundle_meta():
        return dict(contract=contract,dataset=bundle_events[0]['header']['dataset_revision'],
            positions=[dict(ordinal=str(f['map']['data']['seq_no']),stamp=str(h['received_ns']),
                      source=None if h['last_seq'] is None else str(h['last_seq']),part=h['subindex'])
                      for f,h in zip(preview.frames,(e['header'] for e in bundle_events),strict=True)])
    app.router.routes.insert(-1,app.router.routes.pop())
    app.state.phase3_bundle=bundle_cache
    return bundle_cache


def temporary_bundle(app,preview,folder):
    from phase3_store import instrument,write_bundle,read_bundle
    events=[]
    for event,projection in zip(preview.canonical,preview.projections,strict=True):
        body=event['body']
        saved=dict(body,book=dict(body['book'],rows=projection['rows']),
                   depth_per_side=projection['recorded_depth'],truncated=projection['truncated'])
        events.append(dict(event,body=saved))
    items=[instrument(preview.frames[0]['map']['data']['contract'],events[0]['header']['revision'])]
    pin=write_bundle(folder,items,events,policy=preview.domain_policy)
    loaded_items,loaded=read_bundle(folder,pin)
    if (loaded_items,loaded)!=(items,events):raise ValueError('bundle mismatch')
    return install_bundle(app,preview,loaded),loaded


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
        if int(data['ingest_ts_ns'])!=r['received_ns']:raise ValueError('receipt mismatch')
        ring.publish(_book(f),provenance=_provenance(f))
    # Reuse Phase 2.5's bounded transport, origin checks, pacing and resync protocol.
    transport=FastAPI()
    mount(transport,ring)
    # Column messages use the same local-only admission, budgets, pacing and ACK gate.
    cache=_bind(ring,p.canonical,p.frames)
    typed=FastAPI()
    mount(typed,ring,serialize=cache,measure=cache.size)
    app.add_api_websocket_route('/api/v3/ws/columns',typed.router.routes[-1].endpoint)
    app.router.routes.insert(-1,app.router.routes.pop())
    app.state.phase3_columns=cache
    app.state.phase3_stream=stream
    saved=next(route.endpoint for route in app.router.routes if route.path=='/phase25/ws')
    app.add_api_websocket_route('/api/v3/ws/saved',saved)
    app.router.routes.insert(-1,app.router.routes.pop())
    app.add_api_websocket_route('/api/v3/ws',transport.router.routes[-1].endpoint)
    app.router.routes.insert(-1,app.router.routes.pop())
    replay_health(app,ring)
    app.router.routes.insert(-1,app.router.routes.pop())
    frontend(app)
    return app,p

if __name__=='__main__':
    with TemporaryDirectory() as tmp:
        import argparse
        cli=argparse.ArgumentParser()
        cli.add_argument('--bundle',action='store_true')
        app,preview=build(Path(tmp)/'raw')
        if cli.parse_args().bundle:
            temporary_bundle(app,preview,Path(tmp)/'typed')
            print('http://127.0.0.1:18148/?feed=raw&key=synthetic-sync&binary=1&speed=10&transport=bundle')
        print("Synthetic replay only. Open http://127.0.0.1:18148/?feed=raw&key=synthetic-memory&binary=1&speed=10",flush=True)
        uvicorn.run(app,host='127.0.0.1',port=18148,access_log=False)

