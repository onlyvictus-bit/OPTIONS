"""Offline binary depth journal. No broker, HTTP or credential paths."""
import argparse, json, os, shutil, sqlite3, struct, sys, threading, time, uuid
from pathlib import Path
from contextlib import closing
from phase1_store import digest, pa, pq, duckdb, ENGINE
from phase1_capture import istday

# Transport sequence is assigned BEFORE delivery by the input adapter, not inferred
# from the FullDepth 200 row count. Zero denotes an explicitly unavailable sequence.
HEADER = struct.Struct('<QQI')
MAX_BYTES = 1048576
ROOT = Path(__file__).resolve().parent/'phase1-raw'
SCHEMA = pa.schema([
    ('seq_no',pa.int64()),('epoch',pa.int64()),('kind',pa.string()),
    ('ingest_ts_ns',pa.int64()),('source_seq',pa.int64()),('payload',pa.binary()),
    ('trading_date',pa.string()),('exchange_ts_ns',pa.int64())
])
COLS = ','.join(SCHEMA.names)

def connect(folder):
    db=sqlite3.connect(folder/'capture.sqlite',timeout=10)
    db.execute('pragma synchronous=FULL')
    return db

def valid(value):
    return type(value) is int and 0<value<2**63

def take(stream,n):
    buf=bytearray()
    while len(buf)<n:
        piece=stream.read(n-len(buf))
        if not piece:break
        buf.extend(piece)
    return bytes(buf)

class Recorder:
    """One writer per immutable stream. An acknowledged input survives process exit."""
    def __init__(self,folder,identity,*,batch=128,reserve=2*1024**3,incremental=True,save_depth=20):
        from phase1_binary import Decoder
        from phase2_depth import Retention
        self.retention=Retention(Decoder(*identity),save_depth)
        self.schema=SCHEMA.append(pa.field('wire_sha256',pa.binary(32))) if self.retention.reduced else SCHEMA
        self.insert='insert into pending values('+','.join('?' for _ in self.schema)+')' 
        if not 1<=batch<=1024 or reserve<0:raise ValueError('limits')
        self.folder=Path(folder).absolute()
        self.folder.mkdir(parents=True,exist_ok=True)
        self.batch=batch
        self.reserve=reserve
        self.failure=None
        self.wake=threading.Event()
        self.stop=threading.Event()
        self.index_wake=threading.Event()
        self.index_done=threading.Event()
        self.index_failure=None
        self.index_thread=None
        self.indexed_through=0
        self.lock=(self.folder/'writer.lock').open('a+b')
        try:
            if os.name=='nt':
                import msvcrt
                msvcrt.locking(self.lock.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl
                fcntl.flock(self.lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            self.db=connect(self.folder)
            self.db.execute('pragma journal_mode=WAL')
            extra=',wire_sha256 BLOB' if self.retention.reduced else ''
            self.db.executescript(f"""
                CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY, identity TEXT, epoch INTEGER, tail INTEGER, active INTEGER);
                CREATE TABLE IF NOT EXISTS pending(seq_no INTEGER PRIMARY KEY, epoch INTEGER, kind TEXT,
                    ingest_ts_ns INTEGER, source_seq INTEGER, payload BLOB, trading_date TEXT, exchange_ts_ns INTEGER{extra});
                CREATE TABLE IF NOT EXISTS segments(first INTEGER PRIMARY KEY,last INTEGER,day TEXT,revision TEXT);
            """)
            self.meta=json.dumps(dict(schema=1,segment=identity[0],sid=identity[1],level=self.retention.depth,
                tick=identity[3],source='offline_binary',sampled=False,
                **(dict(input_level=identity[2],projection='top_n_v1') if self.retention.reduced else {})),sort_keys=True)
            with self.db:
                self.db.execute('insert or ignore into state values(1,?,0,0,0)',(self.meta,))
                meta,epoch,tail,dirty=self.db.execute('select identity,epoch,tail,active from state').fetchone()
                if meta!=self.meta:raise ValueError('stream identity changed')
                self.epoch=epoch+1
                self.db.execute('update state set epoch=?,active=1',(self.epoch,))
                self._put('unclean_restart' if dirty else 'restart' if tail else 'history_begins_here',0,None,b'')
            self.thread=threading.Thread(target=self._seal,daemon=True)
            self.thread.start()
            self.wake.set()
            if incremental:
                try:
                    worker=threading.Thread(target=self._index,daemon=True)
                    worker.start()
                    self.index_thread=worker
                except Exception as exc:
                    # Capture takes priority. A closed journal can always be reindexed.
                    self.index_failure=exc
        except BaseException:
            if hasattr(self,'db'):self.db.close()
            self.lock.close()
            raise

    def _put(self,kind,ns,seq,data):
        if shutil.disk_usage(self.folder).free<self.reserve:raise OSError('disk reserve')
        tail=self.db.execute('select tail from state').fetchone()[0]+1
        day=istday(ns//1000000) if ns else 'boundaries'
        payload,digest=self.retention.packet(data) if kind=='packet' else (data,None)
        self.db.execute(self.insert,(tail,self.epoch,kind,ns or None,seq,payload,day,None)+
                        ((digest,) if self.retention.reduced else ()))
        self.db.execute('update state set tail=?',(tail,))
        return tail

    def append(self,data,ns,seq=None):
        if not isinstance(data,bytes) or len(data)>MAX_BYTES or not valid(ns) or (seq is not None and not valid(seq)):
            raise ValueError('invalid envelope')
        if self.stop.is_set():raise RuntimeError('closed')
        if self.failure:raise RuntimeError('seal failure') from self.failure
        with self.db:
            # Backpressure before acknowledgement. Never silently evict accepted frames.
            if self.db.execute('select 1 from pending limit 1 offset 4095').fetchone():
                raise BufferError('staging backlog')
            n=self._put('packet',ns,seq,data)
        if n%self.batch==0:self.wake.set()
        return n

    def _seal(self):
        try:
            with closing(connect(self.folder)) as db:
                while True:
                    self.wake.wait(1)
                    self.wake.clear()
                    while True:
                        rows=[]
                        size=0
                        for row in db.execute('select * from pending order by seq_no limit ?',(self.batch,)):
                            if rows and (rows[0][6]!=row[6] or size+len(row[5])>8388608):break
                            rows.append(row)
                            size+=len(row[5])
                        if not rows:
                            if self.stop.is_set() and not db.execute('select 1 from pending limit 1').fetchone():return
                            break
                        day=rows[0][6]
                        folder=self.folder/day
                        folder.mkdir(exist_ok=True)
                        tmp=folder/(uuid.uuid4().hex+'.part')
                        schema=self.schema.with_metadata({b'identity':self.meta.encode()})
                        table=pa.Table.from_pylist([dict(zip(self.schema.names,r)) for r in rows],schema=schema)
                        pq.write_table(table,tmp,compression='zstd',row_group_size=64)
                        with tmp.open('rb+') as f:os.fsync(f.fileno())
                        rev=digest(tmp)
                        final=folder/(rev+'.parquet')
                        if final.exists():
                            if digest(final)!=rev:raise ValueError('corrupt prior segment')
                            tmp.unlink()
                        else:tmp.rename(final)
                        first,last=rows[0][0],rows[-1][0]
                        with db:
                            db.execute('insert into segments values(?,?,?,?)',(first,last,day,rev))
                            db.execute('delete from pending where seq_no between ? and ?',(first,last))
                        self.index_wake.set()
        except BaseException as exc:self.failure=exc

    def _index(self):
        try:
            from phase1_depth_index import follow
            follow(self)
        except Exception as exc:
            self.index_failure=exc

    def close(self,reason='stopped'):
        if self.lock.closed:return
        committed=False
        try:
            with self.db:self._put(reason,0,None,b'')
            committed=True
        finally:
            self.stop.set()
            self.wake.set()
            self.thread.join()
            self.index_done.set()
            self.index_wake.set()
            if self.index_thread:self.index_thread.join()
            try:
                if self.failure:raise RuntimeError('seal failure') from self.failure
                if committed:
                    with self.db:self.db.execute('update state set active=0')
            finally:
                self.db.close()
                self.lock.close()

    def __enter__(self):return self
    def __exit__(self,typ,*_):self.close('input_error' if typ else 'stopped')

def capture(stream,writer):
    while True:
        header=take(stream,HEADER.size)
        if not header:return
        if len(header)!=HEADER.size:raise ValueError('partial transport header')
        ns,seq,n=HEADER.unpack(header)
        if n>MAX_BYTES:raise ValueError('transport length')
        data=take(stream,n)
        if len(data)!=n:raise ValueError('partial transport body')
        writer.append(data,ns,seq or None)

def records(folder,through=2**63-1,*,single_epoch=False):
    """Pinned prefix of published segments. Reject a missing/corrupted file before using it."""
    folder=Path(folder)
    with closing(sqlite3.connect((folder/'capture.sqlite').resolve().as_uri()+'?mode=ro',uri=True)) as db, duckdb.connect(':memory:',config={'threads':1,'memory_limit':'128MB'}) as reader:
        db.execute('begin')
        meta,tail,active,epoch=db.execute('select identity,tail,active,epoch from state').fetchone()
        if single_epoch and epoch!=1:raise ValueError('multi-epoch archive requires boundary-preserving replay')
        if active:raise ValueError('open or interrupted run, close or recover before replay')
        if type(through) is not int or through<0:raise ValueError('invalid cutoff')
        last=0
        for start,end,day,rev in db.execute('select * from segments order by first'):
            if last>=through:return
            if start!=last+1:raise ValueError('segment integrity')
            yield from segment_rows(reader,folder,meta,start,end,day,rev,through)
            if through<=end and through<tail:return
            last=end
        if min(tail,through)!=last:raise ValueError('missing sealed tail')

def segment_rows(reader,folder,meta,start,end,day,rev,through=2**63-1):
    import re
    if not re.fullmatch(r'(?:boundaries|\d{4}-\d{2}-\d{2})',day) or not re.fullmatch('[a-f0-9]{64}',rev):
        raise ValueError('invalid segment name')
    path=folder/day/(rev+'.parquet')
    if end<start or path.resolve()!=folder.resolve()/day/path.name or digest(path)!=rev:
        raise ValueError('segment integrity')
    schema=pq.read_schema(path)
    if (schema.metadata or {}).get(b'identity')!=meta.encode() or any(schema.field(f.name).type!=f.type for f in SCHEMA):
        raise ValueError('segment schema')
    info=json.loads(meta)
    if info.get('projection') is not None:
        if (info['projection']!='top_n_v1' or info.get('input_level')!=200 or info['level']!=20 or
                'wire_sha256' not in schema.names or schema.field('wire_sha256').type!=pa.binary(32)):
            raise ValueError('invalid projection')
        names=SCHEMA.names+['wire_sha256']
    else:names=SCHEMA.names
    result=reader.execute('select '+','.join(names)+' from read_parquet(?) order by seq_no',[str(path)])
    last=start-1
    while batch:=result.fetchmany(16):
        for r in batch:
            if last>=through and through<end:return
            if r[0]!=last+1 or r[6]!=day:raise ValueError('sequence integrity')
            last=r[0]
            row=dict(zip(names,r))
            if 'wire_sha256' in row and row['kind']=='packet' and row['wire_sha256'] is None:
                raise ValueError('missing source digest')
            yield row
    if last!=end:raise ValueError('segment extent')


def identity(folder):
    with closing(sqlite3.connect((Path(folder)/'capture.sqlite').resolve().as_uri()+'?mode=ro',uri=True)) as db:
        return json.loads(db.execute('select identity from state').fetchone()[0])

def events(folder,through=2**63-1):
    """Project by receive order. Quarantine instead of rewriting the immutable input."""
    yield from decode_records(identity(folder),records(folder,through))

def decode_records(meta,rows):
    """Both incremental and sealed reads use the same state machine across chunks."""
    from phase1_binary import Decoder
    from hashlib import sha256
    from functools import lru_cache
    # One bounded cache per stream. A float-to-tick conversion depends only on
    # the immutable subscription and wire value. Exceptions are never cached.
    class StreamDecoder(Decoder):
        _price=lru_cache(maxsize=2048,typed=True)(Decoder._price)
    decoder=StreamDecoder(*(meta[k] for k in ('segment','sid','level','tick')))
    prior=stamp=signature=day=None
    for r in rows:
        data=r.pop('payload')
        seq=r['source_seq']
        ns=r['ingest_ts_ns']
        def gap(reason):
            decoder.reset()
            return dict(r,kind='gap',reason=reason)
        original=r.pop('wire_sha256',None)
        if r['kind']!='packet':
            if decoder.pending:yield gap('incomplete_pair')
            yield gap(r['kind'])
            prior=stamp=signature=day=None
            continue
        fingerprint=original.hex() if original else sha256(data).hexdigest()
        if original:r['projection']='top_n_v1'
        r['packet_sha256']=fingerprint
        if prior is not None and seq is not None:
            if seq<=prior:
                if seq==prior and fingerprint==signature:
                    yield dict(r,kind='duplicate')
                else:
                    yield gap('sequence_regression')
                    yield dict(r,kind='quarantine',reason='sequence_regression')
                continue
            if seq>prior+1:yield gap('source_sequence_gap')
        elif stamp is not None and (seq is None)!=(prior is None):
            yield gap('sequence_availability_changed')
        prior,signature=seq,fingerprint
        if stamp is not None and ns<stamp:
            yield gap('clock_step')
            yield dict(r,kind='quarantine',reason='late_receipt')
            continue
        if day is not None and day!=r['trading_date']:yield gap('day_change')
        stamp,day=ns,r['trading_date']
        try:books=decoder.feed(data,ns)
        except (ValueError,OverflowError,struct.error):
            yield gap('invalid_packet')
            yield dict(r,kind='quarantine',reason='invalid_packet')
            continue
        if not books:yield dict(r,kind='partial')
        for i,book in enumerate(books):
            yield dict(r,kind='book',subindex=i,book=book)

def analyse(folder,through=2**63-1):
    """Bound Rust subprocess lifetime and output size. Validate every returned identity."""
    import subprocess
    from phase1_store import chunks
    for page in chunks(events(folder,through),16):
        books=[r['book'] for r in page if r['kind']=='book']
        if books:
            text=''.join(json.dumps(b,allow_nan=False)+'\n' for b in books)
            result=subprocess.run([str(ENGINE)],input=text,text=True,capture_output=True,check=True,timeout=30)
            if len(result.stdout.splitlines())!=len(books):raise ValueError('analytics count')
            outputs=iter(result.stdout.splitlines())
        for row in page:
            if row['kind']=='book':
                stats=json.loads(next(outputs))
                book=row.pop('book')
                if stats['observed_at']!=book['observed_at'] or stats['market']!=book['market']:
                    raise ValueError('analytics identity')
                row.update(market=stats['market'],metrics=stats['metrics'],bid_hhi=stats['bid_hhi'],
                           sampled=False,source='offline_binary')
            yield row

def paced(rows,speed):
    if not 1<=speed<=10:raise ValueError('speed')
    start=None
    for row in rows:
        if row['kind']=='gap':start=None
        elif row['ingest_ts_ns'] is not None:
            if start is None:
                start=time.monotonic()
                base=row['ingest_ts_ns']
            delay=start+(row['ingest_ts_ns']-base)/1e9/speed-time.monotonic()
            if delay>0:time.sleep(delay)
        yield row

def audit(folder,through=2**63-1):
    """Publish revision-pinned anomaly evidence only after checking the complete requested range."""
    from collections import Counter
    from hashlib import sha256
    counts=Counter()
    revision=sha256()
    part=folder/(uuid.uuid4().hex+'.tmp')
    try:
        with part.open('xb') as log:
            for event in analyse(folder,through):
                kind=event['kind']
                counts[kind]+=1
                line=(json.dumps(event,sort_keys=True,allow_nan=False)+'\n').encode()
                revision.update(line)
                if kind in ('quarantine','gap','duplicate'):log.write(line)
            log.flush()
            os.fsync(log.fileno())
        key=revision.hexdigest()
        target=folder/('audit-'+key+'.jsonl')
        if target.exists():
            if digest(part)!=digest(target):raise ValueError('anomaly report conflict')
        else:part.rename(target)
        return dict(identity=identity(folder),counts=counts,revision=key,through=through,
                    rejected_rows_count=counts['quarantine'],anomalies=target.name)
    finally:part.unlink(missing_ok=True)

def main():
    import re
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('action',choices=['record','replay','export','audit'])
    p.add_argument('name')
    p.add_argument('--instrument',nargs=4,metavar=('SEGMENT','ID','LEVEL','TICK'))
    p.add_argument('--through',type=int,default=2**63-1)
    p.add_argument('--speed',type=float)
    p.add_argument('--save-depth',type=int,choices=(20,200),default=20,help='per side, explicit 200 opt-in for this recording')
    a=p.parse_args()
    if not re.fullmatch('[a-zA-Z0-9_-]{1,64}',a.name):p.error('invalid archive name')
    folder=ROOT/a.name
    if folder.resolve().parent!=ROOT.resolve() or folder.is_symlink():p.error('archive path')
    if a.action=='record':
        if not a.instrument:p.error('instrument required')
        seg,sid,level,tick=a.instrument
        with Recorder(folder,(seg,sid,int(level),tick),save_depth=a.save_depth) as w:capture(sys.stdin.buffer,w)
        if w.index_failure:
            print('Index unavailable. Rebuild from closed archive:',type(w.index_failure).__name__,file=sys.stderr)
    elif a.action=='export':
        if identity(folder).get('projection'):p.error('Projected 20-level recording is not original wire data. Use replay.')
        for row in records(folder,single_epoch=True):
            if row['kind']=='packet':
                data=row['payload']
                sys.stdout.buffer.write(HEADER.pack(row['ingest_ts_ns'],row['source_seq'] or 0,len(data))+data)
    elif a.action=='audit':
        print(json.dumps(audit(folder,a.through)))
    else:
        rows=analyse(folder,a.through)
        if a.speed is not None:rows=paced(rows,a.speed)
        for row in rows:
            for k in ('ingest_ts_ns','source_seq'):
                if row[k] is not None:row[k]=str(row[k])
            print(json.dumps(row,allow_nan=False),flush=True)

if __name__=='__main__':main()
