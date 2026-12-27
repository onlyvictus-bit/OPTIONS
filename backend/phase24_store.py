"""Offline sealed-source projection. No writes to the original capture.
One generation per immutable source digest and policy. Never retire older pins.
"""
import hashlib,json,os,shutil,sqlite3,uuid,time
from pathlib import Path
from contextlib import closing
from collections import Counter
from datetime import datetime
from phase1_store import pa,pq,digest
from phase1_master import IST,session_at
from phase1_raw import records,decode_records,identity
from phase1_depth_index import encode,frame
from phase1_sync import source_id
from phase24_codec import Encoder,Decoder

NS=10**9
SCHEMA=pa.schema([('kind',pa.string()),('seq_no',pa.int64()),('subindex',pa.int32()),
 ('ingest_ts_ns',pa.int64()),('exchange_ts_ns',pa.int64()),('source_seq',pa.int64()),
 ('reason',pa.string()),('payload',pa.binary()),('detail',pa.binary())])
def sha(b):return hashlib.sha256(b).hexdigest()

def check_disk(path,reserve=2*1024**3):
    disk=shutil.disk_usage(path)
    if disk.used*100>=85*disk.total or disk.free<reserve:raise OSError('optional work paused for disk reserve')

def sync_write(p,data):
    with p.open('xb') as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())

def checked(root,name):
    if Path(name).is_absolute() or not name:raise ValueError('relative file required')
    p=root/name
    if not p.is_relative_to(root) or p.resolve()!=p or '..' in Path(name).parts:raise ValueError('unsafe path')
    return p

def verify_source(folder):
    with closing(sqlite3.connect((folder/'capture.sqlite').as_uri()+'?mode=ro',uri=True)) as db:
        db.execute('begin')
        active,tail=db.execute('select active,tail from state').fetchone()
        if active:raise ValueError('source reopened')
        last=0
        for start,end,day,rev in db.execute('select * from segments order by first'):
            if start!=last+1 or end<start or digest(checked(folder,day+'/'+rev+'.parquet'))!=rev:
                raise ValueError('source segment drift')
            last=end
        if last!=tail:raise ValueError('missing source tail')

def snapshot(folder,calendar):
    folder=Path(folder).resolve()
    for name in ('capture.sqlite','adapter.json','market.json','instrument.json'):
        checked(folder,name)
    with closing(sqlite3.connect((folder/'capture.sqlite').as_uri()+'?mode=ro',uri=True)) as db:
        active,tail,end=db.execute('select active,tail,(select max(last) from segments) from state').fetchone()
        if active or tail!=end:raise ValueError('unsealed source')
    meta=identity(folder)
    pin=json.loads((folder/'adapter.json').read_bytes())
    if (pin['calendar']!=sha(json.dumps(calendar,sort_keys=True,allow_nan=False).encode()) or
        pin['day'] not in calendar or meta['segment'] not in calendar[pin['day']] or not pin['master'] or
        meta['source']!='offline_binary' or meta['sampled'] is not False):
        raise ValueError('unverified source or calendar')
    from phase1_binary import Decoder as Validator
    Validator(*(meta[k] for k in ('segment','sid','level','tick')))
    extras={name:digest(folder/name) for name in ('market.json','instrument.json') if (folder/name).exists()}
    return dict(schema=1,meta=meta,pin=pin,source=source_id(folder),tail=tail,extras=extras)

def stream(folder,meta):
    # Carry the loss detail that the legacy book-only projection does not expose.
    detail=None
    def source():
        nonlocal detail
        for row in records(folder):
            detail=row['payload'] if row['kind']!='packet' else None
            yield row
    for e in decode_records(meta,source()):
        if detail and e['kind']=='gap':e['detail']=detail
        if e['kind']=='gap':e.pop('projection',None)
        yield e

def expand(path,part,manifest):
    raw=path.read_bytes()
    if sha(raw)!=part['sha']:raise ValueError('segment checksum')
    f=pq.ParquetFile(pa.BufferReader(raw))
    if (not f.schema_arrow.equals(SCHEMA) or f.metadata.num_rows!=part['rows'] or
        f.schema_arrow.metadata[b'revision'].decode()!=manifest['revision']):raise ValueError('segment schema')
    meta=manifest['meta']
    market=meta['segment']+':'+meta['sid']
    decoder=Decoder(meta['tick'])
    for row in f.read(use_threads=False).to_pylist():
        k=row.pop('kind')
        payload=row.pop('payload')
        e={name:v for name,v in row.items() if v is not None or name in ('ingest_ts_ns','source_seq','exchange_ts_ns')}
        e.update(epoch=part['epoch'],trading_date=part['day'],kind=k)
        if k in ('key','delta'):
            e.update(kind='book',book=decoder.apply(k,payload,market,e['ingest_ts_ns']))
            if meta.get('projection'):e['projection']=meta['projection']
        elif k=='gap':decoder.reset()
        elif meta.get('projection'):e['projection']=meta['projection']
        yield e

def normalized(event):
    return {k:v for k,v in event.items() if k!='packet_sha256' and (v is not None or k in ('source_seq','exchange_ts_ns','ingest_ts_ns'))}

class Builder:
    def __init__(self,stage,m):
        self.stage,self.m=stage,m
        self.enc=Encoder(m['meta']['tick'],interval_ns=m['interval_ns'],churn=m['churn'],max_chain=m['block'])
        self.part=None
        self.pending=[]
        self.bytes=0
        self.count=Counter()
        self.gaps=[]
        self.total=0
        self.last_position=None

    def flush(self):
        if not self.pending:return
        check_disk(self.stage)
        day,hour,epoch=self.part
        m=self.m
        meta=m['meta']
        directory=self.stage/'venue=dhan'/('trading_date='+day)/('segment='+meta['segment'])/('security_id='+meta['sid'])/('hour='+hour)/('epoch='+str(epoch))
        directory.mkdir(parents=True,exist_ok=True)
        path=directory/f"{len(m['parts']):08}.parquet"
        stamps=[e['ingest_ts_ns'] for e,_ in self.pending if e['kind']=='book']
        table=pa.Table.from_pylist([r for _,r in self.pending],schema=SCHEMA.with_metadata({
            b'revision':m['revision'].encode(),b'tier':m['tier'].encode(),b'resolution_ms':str(m['resolution_ms']).encode()}))
        if table.nbytes>64*1024**2:raise ValueError('batch budget')
        with path.open('xb') as f:
            pq.write_table(table,f,compression='zstd',write_statistics=True)
            f.flush()
            os.fsync(f.fileno())
        part=dict(name=path.relative_to(self.stage).as_posix(),sha=digest(path),rows=len(self.pending),
                  day=day,epoch=epoch,first=self.total,count=len(stamps),lo=min(stamps,default=None),hi=max(stamps,default=None))
        for (original,_),got in zip(self.pending,expand(path,part,m),strict=True):
            if normalized(original)!=got:raise ValueError(f"parity failure at {original['seq_no']}")
        m['parts'].append(part)
        self.total+=len(stamps)
        self.pending.clear()
        self.bytes=0
        self.enc.reset()

    def add(self,e):
        # Sequence is archive order. A source gap may precede a quarantine
        # or several decoded books at the same ordinal, even across blocks.
        position=(e['seq_no'],e.get('subindex',-1))
        if self.last_position is not None and position<self.last_position:
            raise ValueError('source order regression')
        self.last_position=position
        stamp=e['ingest_ts_ns']
        day=e['trading_date']
        if stamp:
            t=datetime.fromtimestamp(stamp//NS,IST)
            if day!=t.date().isoformat() or (e['kind']=='book' and day!=self.m['pin']['day']):
                raise ValueError('trading date drift')
            hour=f'{t.hour:02}'
        else:
            if day!='boundaries':raise ValueError('undated data')
            hour='control'
        part=day,hour,e['epoch']
        if self.part!=part or len(self.pending)>=self.m['block'] or self.bytes>=48*1024**2:
            self.flush()
            self.part=part
        kind=e['kind']
        payload=None
        if kind=='book':
            kind,payload=self.enc.encode(e['book'])
        elif kind=='gap':
            self.enc.reset()
            self.gaps.append(dict(before=self.total+sum(v['kind']=='book' for v,_ in self.pending),
                                  reason=e['reason'],ns=stamp,seq=e['seq_no'],epoch=e['epoch'],
                                  detail=e.get('detail',b'').hex()))
        row={k:e.get(k) for k in SCHEMA.names}
        row.update(kind=kind,payload=payload)
        self.count[kind]+=1
        self.bytes+=128+len(payload or b'')+len(e.get('detail') or b'')
        self.pending.append((e,row))

    def finish(self):
        self.flush()
        self.m.update(books=self.total,counts=dict(self.count),gaps=self.gaps,rejected_rows_count=self.count['quarantine'])

def verify_files(root,m):
    for item in m['parts']+m.get('aux',[]):
        if digest(checked(root,item['name']))!=item['sha']:raise ValueError('damaged generation')

class Reader:
    """Pin a generation. Each independent seek reconstructs bounded blocks."""
    def __init__(self,dest,*,exact=True):
        dest=Path(dest).resolve()
        pointer=json.loads(checked(dest,'CURRENT').read_bytes())
        self.root=checked(dest,pointer['generation'])
        raw=checked(self.root,'manifest.json').read_bytes()
        if sha(raw)!=pointer['sha']:raise ValueError('manifest checksum')
        self.m=m=json.loads(raw)
        if m['schema']!=1 or exact and (m['is_downsampled'] or m['tier']!='hot'):raise ValueError('unsuitable replay tier')
        self.by_gap={}
        for g in m['gaps']:
            if g['reason'] not in ('stopped','history_begins_here'):
                self.by_gap.setdefault(g['before'],[]).append(g)

    def events(self):
        for p in self.m['parts']:yield from expand(checked(self.root,p['name']),p,self.m)

    def books(self,start,limit,lo=None,hi=None):
        if type(start)!=int or start<0 or type(limit)!=int or limit<1:raise ValueError('range')
        for p in self.m['parts']:
            if not p['count'] or lo is not None and p['hi']<lo or hi is not None and p['lo']>=hi:continue
            full=(lo is None or p['lo']>=lo) and (hi is None or p['hi']<hi)
            if full and start>=p['count']:
                start-=p['count']
                continue
            i=p['first']
            for e in expand(checked(self.root,p['name']),p,self.m):
                if e['kind']!='book':continue
                ns=e['ingest_ts_ns']
                if (lo is None or ns>=lo) and (hi is None or ns<hi):
                    if start:start-=1
                    else:
                        yield i,e
                        limit-=1
                        if not limit:return
                i+=1

    def page(self,folder,instrument,level,render,start,limit,from_ns=None,to_ns=None):
        meta=self.m['meta']
        if self.m['is_downsampled']:raise ValueError('sampled tier cannot supply replay')
        if (identity(folder)!=meta or source_id(folder)!=self.m['source'] or level!=meta['level'] or
            json.loads((folder/'adapter.json').read_bytes())!=self.m['pin'] or
            any((folder/k).exists()!=(k in self.m['extras']) for k in ('instrument.json','market.json')) or
            any(digest(folder/k)!=v for k,v in self.m['extras'].items())):raise ValueError('source revision')
        rows=list(self.books(start,limit+1,from_ns,to_ns))
        if not rows:return None
        frames=[]
        first=rows[0][0]
        for idx,event in rows[:limit]:
            if frames and (idx in self.by_gap or idx!=first+len(frames)):break
            frames.append(render(event,instrument,level))
        following=self.by_gap.get(first+len(frames),[{}])[0]
        info=dict(key=folder.name,start=start,more=len(rows)>len(frames),
                  gapBefore=self.by_gap.get(first,[{}])[-1].get('reason'),
                  gapAfter=following.get('reason') if to_ns is None or following.get('ns') is not None and following['ns']<to_ns else None,
                  frames=frames)
        return encode(info),self.m['revision'],False

def project(folder,dest,calendar,*,block=512,interval_ns=60*NS,churn=.5,prepublish=None):
    folder=Path(folder).resolve()
    dest=Path(dest).resolve()
    if dest.is_relative_to(folder) or folder.is_relative_to(dest):raise ValueError('separate output required')
    if type(block)!=int or not 1<=block<=1024:raise ValueError('block size')
    snap=snapshot(folder,calendar)
    m=dict(snap,writer_revision=2,tier='hot',is_downsampled=False,resolution_ms=0,block=block,interval_ns=interval_ns,churn=churn,
           codec=digest(Path(__file__).with_name('phase24_codec.py')))
    return publish(dest,m,stream(folder,m['meta']),folder,calendar,prepublish)

def publish(dest,m,events,folder,calendar,prepublish,extras=None):
    dest.mkdir(parents=True,exist_ok=True)
    check_disk(dest)
    m['revision']=sha(encode(m))
    if (dest/'CURRENT').exists():
        old=Reader(dest,exact=False)
        if old.m['revision']==m['revision']:
            verify_source(folder)
            verify_files(old.root,old.m)
            return old
    stage=dest/('building-'+uuid.uuid4().hex)
    stage.mkdir()
    m['parts']=[]
    b=Builder(stage,m)
    prior_minute=None
    for event in events:
        if event['kind']=='book':
            minute=event['ingest_ts_ns']//(60*NS)
            if minute!=prior_minute:
                w=session_at(datetime.fromtimestamp(minute*60,IST),m['meta']['segment'],calendar)
                if not w['continuous'] or w['trading_date']!=m['pin']['day']:raise ValueError('calendar exclusion')
                prior_minute=minute
        b.add(event)
    b.finish()
    if snapshot(folder,calendar)!= {k:m[k] for k in ('schema','meta','pin','source','tail','extras')}:
        raise ValueError('source changed')
    m['aux']=[]
    for name,h in m['extras'].items():
        target=stage/name
        sync_write(target,(folder/name).read_bytes())
        if digest(target)!=h:raise ValueError('changed market data')
        m['aux'].append(dict(name=name,sha=h))
    if extras:
        for name,data in extras.items():
            target=checked(stage,name)
            sync_write(target,data)
            m['aux'].append(dict(name=name,sha=sha(data)))
    # A queryable loss table is separate from book sampling.
    schema=pa.schema([('before',pa.int64()),('seq',pa.int64()),('ns',pa.int64()),('epoch',pa.int64()),
                      ('reason',pa.string()),('detail',pa.string())])
    path=stage/'gaps.parquet'
    with path.open('xb') as f:
        pq.write_table(pa.Table.from_pylist(m['gaps'],schema=schema),f,compression='zstd')
        f.flush()
        os.fsync(f.fileno())
    if pq.ParquetFile(path).read().to_pylist()!=m['gaps']:raise ValueError('gap parity')
    m['aux'].append(dict(name=path.name,sha=digest(path)))
    manifest=encode(m)
    sync_write(stage/'manifest.json',manifest)
    final=dest/('generation-'+uuid.uuid4().hex)
    stage.rename(final)
    if prepublish:prepublish(final)
    if (final/'manifest.json').read_bytes()!=manifest:raise ValueError('manifest changed')
    verify_source(folder)
    verify_files(final,m)
    check_disk(dest)
    tmp=dest/(uuid.uuid4().hex+'.tmp')
    sync_write(tmp,encode(dict(generation=final.name,sha=sha(manifest))))
    os.replace(tmp,dest/'CURRENT')
    return Reader(dest,exact=False)

