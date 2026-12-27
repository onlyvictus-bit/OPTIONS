"""Offline wall-clock adapter soak and separate accelerated archive benchmark."""
import ctypes, hashlib, json, os, sqlite3, struct, sys, time
from contextlib import closing
from pathlib import Path
from phase1_raw import records
from phase1_index_instruments import CASES, packet
from phase23_preview import fixture_slot, fixture_master, DAY
from phase23_adapter import Archive

START=1766547900000000000
STEP=10_000_000
N=360000
OUT=Path(__file__).resolve().parents[1]/'outputs'/'phase24'/'load'

def peak_rss():
    counters=(ctypes.c_size_t*12)()
    counters[0]=ctypes.sizeof(counters)
    if not ctypes.windll.psapi.GetProcessMemoryInfo(ctypes.c_void_p(-1),ctypes.byref(counters),counters[0]):
        raise OSError('working set measurement failed')
    return counters[1]

def generate(case,split):
    # Sparse edits, no-ops, moving touch and high-churn refreshes.
    half=12+16*case[2]
    for i in range(N//(2 if split else 1)):
        if i%500==0:
            book=bytearray(packet(case,i//500,START//10**9))
        elif i%29:
            side=(i%2)*half
            level=((7*i) % (case[2] if i%7==0 else 20))
            struct.pack_into('<II',book,side+20+16*level,case[6]*(1+(i*19)%199),1+i%11)
        if split:
            yield bytes(book[:half])
            yield bytes(book[half:])
        else:
            yield bytes(book)

def expected_digest(split):
    """Independent top-20 projection of deterministic inputs without archive code."""
    h=hashlib.sha256()
    for raw in generate(CASES['ce' if split else 'future'],split):
        if split:
            # 12-byte header with length and count changed; first 20 * 16 bytes retained.
            raw=struct.pack('<H',332)+raw[2:8]+struct.pack('<I',20)+raw[12:332]
        h.update(raw)
    return h.hexdigest()

def disk(folder):
    journal=tmp=pq=other=0
    for root,_,files in os.walk(folder):
        for f in files:
            try:n=os.stat(os.path.join(root,f)).st_size
            except FileNotFoundError:continue
            if f.startswith('capture.sqlite'):journal+=n
            elif f.endswith('.part'):tmp+=n
            elif f.endswith('.parquet'):pq+=n
            else:other+=n
    return journal,tmp,pq,journal+tmp+pq+other

def run(name,master):
    split=name=='packets'
    kind='ce' if split else 'future'
    case=CASES[kind]
    key=':'.join(case[:2])
    folder=OUT/'raw'/name
    folder.mkdir(parents=True,exist_ok=False)
    meta=master.lookup(*case[:2])
    inst=dict(exchange_segment=case[0],security_id=case[1],tick_size=float(case[3]),
              symbol=meta['symbol'],instrument_type=case[7],lot_size=case[6],expiry=meta['expiry'])
    if split:inst.update(side=case[8],strike=int(meta['strike']))
    (folder/'instrument.json').write_text(json.dumps(inst))
    gen=generate(case,split)
    peak=(0,0,0,0)
    retries=backlog=0
    started=time.perf_counter()
    cpu=time.process_time()
    with Archive(folder,case[:4],batch=1024,incremental=False) as writer:
        slot=fixture_slot(master,[kind],archives={key:writer})
        (OUT/(name+'-calendar.json')).write_text(json.dumps(slot.calendar,sort_keys=True))
        for first in range(0,N,128):
            batch=[(next(gen),START+i*STEP,i+1) for i in range(first,min(first+128,N))]
            while True:
                try:
                    tail=writer.append_batch(batch)
                    break
                except BufferError:
                    retries+=1
                    time.sleep(.01)
            assert tail==first+len(batch)+1
            if first%1024==0:
                peak=tuple(map(max,peak,disk(folder)))
                backlog=max(backlog,writer.db.execute('select count(*) from pending').fetchone()[0])
                if first%32768==0:
                    print(name,first,round(time.perf_counter()-started,2),flush=True)
    elapsed=time.perf_counter()-started
    cpu=time.process_time()-cpu
    sizes=disk(folder)
    peak=tuple(map(max,peak,sizes))
    with closing(sqlite3.connect((folder/'capture.sqlite').as_uri()+'?mode=ro',uri=True)) as db:
        assert db.execute('select active,tail from state').fetchone()==(0,N+2)
        assert db.execute('select count(*) from pending').fetchone()==(0,)
    h=hashlib.sha256()
    n=0
    for row in records(folder):
        if row['kind']!='packet':
            assert row['kind']==('history_begins_here' if n==0 else 'stopped') and n in (0,N)
            continue
        assert row['ingest_ts_ns']==START+n*STEP and row['source_seq']==n+1
        assert len(row['payload'])==(332 if split else 664)
        if split:assert row['payload'][2]==(41 if n%2==0 else 51)
        h.update(row['payload'])
        n+=1
    assert n==N and h.hexdigest()==expected_digest(split)
    data=dict(synthetic=True,simulated_seconds=3600,input_hz=100,master_revision=master.revision,
        calendar_revision=slot.revision,source_levels=case[2],saved_levels=20,paired_packets=not split,
        envelopes=n,complete_books=n//(2 if split else 1),dropped=N-n,
        elapsed_s=elapsed,cpu_s=cpu,write_envelopes_s=n/elapsed,peak_process_rss=peak_rss(),
        sample_every=1024,pending_sampled_max=backlog,retried_batches=retries,
        peak_staging_sqlite_bytes=peak[0],peak_temp_bytes=peak[1],peak_total_bytes=peak[3],
        sealed_parquet_bytes=sizes[2],final_disk_bytes=sizes[3],payload_sha256=h.hexdigest())
    (OUT/(name+'.json')).write_text(json.dumps(data,indent=2))
    print(name,'SEALED_OK',data,flush=True)

def wall(root,seconds=3600):
    '''Paced, synthetic live-like workload. No sleeps skipped in the hour gate.'''
    from contextlib import ExitStack
    from concurrent.futures import ThreadPoolExecutor
    from phase24_journal import Journal
    from phase24_store import project,Reader,NS
    from phase1_depth_index import encode
    from threading import Event
    from uuid import uuid4
    if seconds<10 or seconds>3600:raise ValueError('duration')
    root.mkdir(parents=True,exist_ok=False)
    master=fixture_master(root/'master')
    def persist(name,obj):
        tmp=root/(uuid4().hex+'.tmp')
        tmp.write_text(json.dumps(obj,indent=2))
        os.replace(tmp,root/name)
    # A sealed independent source for concurrent historical reads.
    future=CASES['future']
    def key(case):return ':'.join(case[:2])
    with Journal(root/'seed',future[:4],incremental=False) as seed:
        s=fixture_slot(master,['future'],archives={key(future):seed})
        s.connect(START,START+7200*NS)
        for i in range(100):
            s.feed(packet(future,i,START//NS),START+i*STEP)
        s.stop(START+NS)
    project(root/'seed',root/'history',s.calendar)
    done=Event()
    def historical():
        count=0
        while True:
            pos=count%80
            batch=list(Reader(root/'history').books(pos,20))
            assert len(batch)==20 and batch[-1][1]['ingest_ts_ns']==START+(pos+19)*STEP
            count+=1
            if done.wait(.5):return count
    streams={}
    with ExitStack() as stack:
        for name,stride in [('ce',1),('future',20)]:
            case=CASES[name]
            folder=root/'source'/name
            j=stack.enter_context(Journal(folder,case[:4],incremental=False,batch=256))
            slot=fixture_slot(master,[name],archives={key(case):j})
            slot.connect(START,START+7200*NS)
            streams[name]=dict(case=case,folder=folder,slot=slot,j=j,stride=stride,
                source=generate(case,False),hash=hashlib.sha256(),n=0,peak=0)
            persist(name+'-calendar.json',slot.calendar)
        pool=stack.enter_context(ThreadPoolExecutor(1))
        worker=pool.submit(historical)
        stack.callback(done.set)
        start=time.perf_counter()
        cpu=time.process_time()
        late=[]
        delays=[]
        started=time.time_ns()
        for i in range(seconds*100):
            target=start+i*.01
            time.sleep(max(0,target-time.perf_counter()))
            late.append((time.perf_counter()-target)*1000)
            now=START+i*STEP
            for name,v in streams.items():
                if i%v['stride']:continue
                slot,j=v['slot'],v['j']
                if i%1000==0:slot.tick(now,ping=True)
                # Switch epochs on the secondary subscription without pausing the primary.
                if name=='future' and i==(seconds//2)*100:
                    slot.disconnect(now)
                if name=='future' and (seconds//2)*100<=i<(seconds//2+1)*100:continue
                if name=='future' and i==(seconds//2+1)*100:slot.connect(now,START+7200*NS)
                raw=next(v['source'])
                before=time.perf_counter()
                e,=slot.feed(raw,now)
                delays.append((time.perf_counter()-before)*1000)
                if e['saved_ordinal'] is None:raise RuntimeError(j.health())
                v['peak']=max(v['peak'],e['storage']['queued_bytes'])
                v['n']+=1
                # Independent expected projection, never persist deeper levels.
                book=e['book']
                v['hash'].update(encode([now,book['market'],book['bids'][:20],book['asks'][:20]]))
            if i%3000==0:
                if worker.done():worker.result()
                persist('progress.json',dict(pid=os.getpid(),elapsed_s=time.perf_counter()-start,started=started,
                    primary=streams['ce']['n'],secondary=streams['future']['n'],lag_max_ms=max(late),
                    health={k:v['j'].health() for k,v in streams.items()}))
        time.sleep(max(0,start+seconds-time.perf_counter()))
        elapsed=time.perf_counter()-start
        done.set()
        queries=worker.result()
        assert elapsed>=seconds and streams['ce']['n']==100*seconds and streams['future']['n']==5*(seconds-1)
        report=dict(seconds=seconds,elapsed_s=elapsed,start_utc_ns=started,end_utc_ns=time.time_ns(),
                    cpu_s=time.process_time()-cpu,queries=queries,peak_rss=peak_rss(),
                    p95_lag_ms=sorted(late)[int(.95*len(late))],max_lag_ms=max(late),
                    p95_admission_ms=sorted(delays)[int(.95*len(delays))],streams={})
        for name,v in streams.items():
            v['slot'].stop(now)
            j=v['j']
            j.flush()
            assert not j.health()['loss'] and not j.health()['provisional']
            report['streams'][name]=dict(n=v['n'],expected=v['hash'].hexdigest(),peak_bytes=v['peak'])
        persist('paced.json',report)
    verify_wall(root)

def verify_wall(root):
    from phase24_store import project,Reader
    from phase1_depth_index import encode
    report=json.loads((root/'paced.json').read_text())
    if set(report['streams'])!={'ce','future'}:raise ValueError('unexpected stream set')
    for name,v in report['streams'].items():
        folder=root/'source'/name
        dest=root/'replay'/name
        reader=project(folder,dest,json.loads((root/(name+'-calendar.json')).read_text()))
        h=hashlib.sha256()
        count=0
        for e in Reader(dest).events():
            if e['kind']=='book':
                book=e['book']
                h.update(encode([e['ingest_ts_ns'],book['market'],book['bids'],book['asks']]))
                count+=1
        gaps=[g['reason'] for g in reader.m['gaps']]
        assert gaps==['history_begins_here']+(['disconnect'] if name=='future' else [])+['stopped'],gaps
        assert v['n']==count and v['expected']==h.hexdigest() and reader.m['rejected_rows_count']==0
        v.update(replayed=count,sha256=h.hexdigest(),gaps=gaps,source_bytes=disk(folder)[-1])
        print('REPLAY_MATCH',name,count,flush=True)
    assert report['elapsed_s']>=report['seconds'] and report['queries']>0
    check_projection(root,report)
    (root/'verified.json').write_text(json.dumps(report,indent=2))
    print('WALL_HOUR_OK' if report['seconds']==3600 else 'WALL_PILOT_OK',flush=True)

def check_projection(root,report):
    # Compare the final replay against the *input bytes*, independently of
    # VenueAdapter, the archive decoder and their shared JSON representation.
    from phase24_store import Reader
    duration=report['seconds']
    assert duration in (12,3600) and report['elapsed_s']>=duration
    assert report['end_utc_ns']-report['start_utc_ns']>=(duration-.1)*10**9
    assert report['queries']>0 and set(report['streams'])=={'ce','future'}
    row=struct.Struct('<dII')
    for name,stride in (('ce',1),('future',20)):
        case=CASES[name]
        expected=generate(case,False)
        half=12+case[2]*row.size
        archive=Reader(root/'replay'/name)
        ordinal=0
        expected_gaps=['history_begins_here']+(['disconnect'] if name=='future' else [])+['stopped']
        assert [g['reason'] for g in archive.m['gaps']]==expected_gaps
        assert archive.m['rejected_rows_count']==0
        for e in archive.events():
            if e['kind']=='gap':continue
            assert e['kind']=='book'
            raw=next(expected)
            i=ordinal*stride
            if name=='future' and i>=duration//2*100:i+=100
            b=e['book']
            assert e['ingest_ts_ns']==b['observed_at']==START+i*STEP
            assert b['market']==':'.join(case[:2])
            for offset,side in ((12,b['bids']),(half+12,b['asks'])):
                assert len(side)==20
                for j,level in enumerate(side):
                    assert row.unpack_from(raw,offset+j*row.size)==(
                        float(level['price']),int(level['size']),level['orders']), (name,i,j)
            ordinal+=1
        assert ordinal==report['streams'][name]['replayed']==(duration*100 if stride==1 else 5*(duration-1))
        print('WIRE_PARITY',name,ordinal,ordinal*40,flush=True)

if __name__=='__main__':
    if sys.argv[1:2]==['--check-wire']:
        if not __debug__:raise RuntimeError('assertions required')
        root=Path(sys.argv[2]).resolve()
        check_projection(root,json.loads((root/'verified.json').read_text()))
        sys.exit(0)
    if sys.argv[1:2] in (['--wall-hour'],['--pilot'],['--verify']):
        if not __debug__:raise RuntimeError('assertions required')
        if sys.argv[1]=='--verify':verify_wall(Path(sys.argv[2]).resolve())
        else:
            dest=OUT.parent/'hardening'/(sys.argv[2] if len(sys.argv)==3 and sys.argv[2].isalnum() else sys.argv[1][2:])
            wall(dest,3600 if sys.argv[1]=='--wall-hour' else 12)
        sys.exit(0)

    if not __debug__:raise RuntimeError('assertions required')
    if len(sys.argv)>1:
        suffix=sys.argv[1]
        if not suffix.isalnum():raise ValueError('suffix')
        OUT=OUT.with_name('load-'+suffix)
    OUT.mkdir(parents=True,exist_ok=False)
    master=fixture_master(OUT/'master')
    for name in ('books','packets'):run(name,master)
