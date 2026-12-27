"""Isolated offline evaluation. Sealed raw input remains the source of truth."""
import hashlib,json,os,subprocess
from pathlib import Path
from contextlib import contextmanager,ExitStack
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4
from phase25_check import EXE
from phase25_ring import Ring,Client,Stream,Provenance
from phase25_order import ordered
from phase25_alerts import _policy,_command,_version,_pack,_decide,_WORKERS

def encode(value):
    return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode()+b'\n'

@contextmanager
def pipe(pool,command,timeout):
    with subprocess.Popen(**command,stdin=subprocess.PIPE) as proc:
        def exchange(data):
            proc.stdin.write(data)
            proc.stdin.flush()
            line=proc.stdout.readline(65537)
            if len(line)>65536 or not line.endswith(b'\n'):raise RuntimeError('sidecar framing')
            return json.loads(line)
        try:
            yield lambda data:pool.submit(exchange,data).result(timeout)
            proc.stdin.close()
            if proc.wait(timeout):raise RuntimeError('sidecar failed')
        finally:
            if proc.poll() is None:proc.kill()

@contextmanager
def sidecars(threshold,cooldown,depth,timeout):
    _policy(threshold,cooldown,timeout)
    if not _WORKERS.acquire(blocking=False):raise BufferError('collector capacity')
    try:
        with ExitStack() as stack:
            pool=stack.enter_context(ThreadPoolExecutor(1))
            rust=stack.enter_context(pipe(pool,dict(args=[str(EXE)]+(['--save-200'] if depth==200 else []),
                stdout=subprocess.PIPE),timeout))
            node=stack.enter_context(pipe(pool,_command(threshold),timeout))
            yield rust,node
    finally:_WORKERS.release()

def evaluate(events,meta,pin,path,*,depth=None,threshold='0.5',cooldown=10**9,
             timeout=10,policy=None,clock=None,on_book=None,checkpoint_ns=30*10**9,
             checkpoint_count=100000,synthetic=False,seek_index=1):
    """One actor per stream. Seek rebuilds from origin for exact VM/cooldown state.
    Only complete runs publish a ledger. The caller owns event/session validation.
    """
    if synthetic is not True or meta.get('sampled') is not False or meta['source']!='offline_binary':
        raise ValueError('requires declared synthetic unsampled input')
    if depth is None:depth=min(20,meta['level'])
    if depth not in (5,20,200) or any(type(k)!=int or k<1 for k in (checkpoint_ns,checkpoint_count,seek_index)):
        raise ValueError('limits')
    market=meta['segment']+':'+meta['sid']
    if depth>meta['level']:raise ValueError('depth unavailable')
    level=meta['level']
    if depth!=min(level,200 if depth==200 else 20):raise ValueError('retention mismatch')
    version=_version(threshold,cooldown)
    from phase25_order import __file__ as order_file
    code=[hashlib.sha256(Path(p).read_bytes()).hexdigest() for p in (__file__,order_file)]
    revision=hashlib.sha256(encode([code,pin,market,meta['tick'],depth,policy,version,hashlib.sha256(EXE.read_bytes()).hexdigest()])).hexdigest()
    path=Path(path)
    path.parent.mkdir(exist_ok=True,parents=True)
    tmp=path.with_name(path.name+'.'+uuid4().hex+'.part')
    timeline=hashlib.sha256()
    generation=clock.generation if clock else 0
    ring=client=prev=last_checkpoint=None
    last={}
    count=signals=checkpoints=since=bad=0
    last_hash=None
    try:
        with tmp.open('xb') as sink,sidecars(threshold,cooldown,depth,timeout) as (rust,node):
            for e,d in ordered(events,**(policy or {})):
                position=d['index']
                show=position>=seek_index
                active=d['status']=='book'
                stamp=d['receipt_ns']
                if clock and show and (active or d['reset']):
                    paced=dict(e,kind='book' if active else 'gap',ingest_ts_ns=d['available_ns'])
                    if clock.wait(paced,generation=generation) is None:raise InterruptedError('seek')
                if d['reset']:
                    if rust(b'null\n') is not None:raise RuntimeError('reset')
                    prev=ring=client=last_checkpoint=None
                    since=0
                feature=alert=None
                if d['status']=='quarantine':bad+=1
                if active:
                    if e['kind']!='book':raise ValueError('materialize deltas before evaluation')
                    book=e['book']
                    if book.get('market')!=market or book.get('observed_at')!=stamp:raise ValueError('book identity')
                    req=dict(version=2,book=book,tick=meta['tick'],level=level,ordinal=e['seq_no'],
                        epoch=e['epoch'],subindex=e.get('subindex',0),exchange_ns=e.get('exchange_ts_ns'),
                        master_revision=pin['master'],calendar_revision=pin['calendar'],adapter_revision=pin['adapter'])
                    feature=rust(encode(req))
                    if feature['market']!=market or feature['ordinal']!=e['seq_no']:raise ValueError('projection drift')
                    count+=1
                    since+=1
                    last_hash=feature['state']
                    if show:
                        if ring is None:
                            stream=Stream('offline',market,e['epoch'],revision,generation,meta['tick'])
                            ring,client=Ring(stream),Client(stream)
                        visible=dict(book,bids=book['bids'][:depth],asks=book['asks'][:depth])
                        # Reordered exchange books use the release clock for transport only.
                        visible['observed_at']=d['available_ns']
                        frame=ring.publish(visible,provenance=Provenance(
                            e['seq_no'],e.get('subindex',0),e.get('wire_subindex'),e.get('source_seq')))
                        if client.receive(frame)!=visible:raise RuntimeError('frame mismatch')
                        if on_book:on_book(ring,frame,feature)
                    if last_checkpoint is None:last_checkpoint=stamp
                if active or d['reset']:
                    # Decision clock is the earliest time the finalized event was available.
                    if d['available_ns'] is not None:
                        row=dict(synthetic=True,market=market,seq_no=position,ingest_ts_ns=str(d['available_ns']),
                            kind='book' if active else 'gap',sampled=False,auth=e.get('auth','VALID'),
                            session=e.get('session','CONTINUOUS'),
                            health='HEALTHY' if active and prev is not None and e.get('health','HEALTHY')=='HEALTHY' else 'RED',
                            metrics=feature['metrics'] if active else None)
                        data=_pack([row])
                        alert=node(data)
                        out=[]
                        _decide(row,alert,version,last,cooldown,out)
                        signals+=len(out)
                    prev=feature
                record=dict(decision=d,feature=feature,alert=alert,revision=revision)
                timeline.update(encode(record))
                if d['reset'] or (active and (since>=checkpoint_count or stamp-last_checkpoint>=checkpoint_ns)):
                    record['checkpoint']=timeline.hexdigest()
                    checkpoints+=1
                    since=0
                    last_checkpoint=stamp if active else None
                sink.write(encode(record))
            if not count or position<seek_index:raise ValueError('empty replay or seek beyond end')
            if _version(threshold,cooldown)!=version:raise RuntimeError('rule drift')
            result=dict(revision=revision,books=count,signals=signals,rejected=bad,checkpoints=checkpoints,
                        timeline=timeline.hexdigest(),last_book=last_hash)
            sink.write(encode(dict(final=result)))
            sink.flush()
            os.fsync(sink.fileno())
        os.replace(tmp,path)
        return result
    finally:
        if tmp.exists():tmp.unlink()

