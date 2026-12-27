"""Derived DepthLens-style DuckDB time/ordinal lookup over sealed raw Parquet.

No row_number downsampling. Each row is one complete decoded MBP book, including
stacked books with the same receipt time. Raw archives remain authoritative.
"""
from contextlib import closing
import hashlib,json,os,re,sqlite3,time,uuid,zlib
from pathlib import Path
import duckdb,pyarrow as pa
from phase1_raw import events,digest

VERSION=1
CONFIG={'threads':1,'memory_limit':'192MB','enable_external_access':False}
MAX_NS=2**63-1

def _add(h,row):
    h.update(json.dumps(row,sort_keys=True,allow_nan=False,separators=(',',':')).encode()+b'\n')

def _projection_hash(instrument,level):
    h=hashlib.sha256()
    _add(h,[VERSION,instrument,level])
    for name in ('phase1_raw.py','phase1_binary.py','phase1_packets.py','phase1_depth_index.py',
                 'recorder/app/dhan_depth.py','recorder/app/dhan_feed.py'):
        _add(h,digest(Path(__file__).resolve().parent/name))
    return h

def signature(folder,instrument,level,*,closing_writer=None):
    h=_projection_hash(instrument,level)
    with closing(sqlite3.connect((folder/'capture.sqlite').as_uri()+'?mode=ro',uri=True)) as db:
        db.execute('begin')
        meta,epoch,tail,active=db.execute('select identity,epoch,tail,active from state').fetchone()
        info=json.loads(meta)
        closing_here=(closing_writer is not None and closing_writer.index_done.is_set()
                      and not closing_writer.failure and closing_writer.epoch==epoch)
        if (active and not closing_here) or (info['segment'],info['sid'],info['level'],float(info['tick']))!=(
                instrument['exchange_segment'],instrument['security_id'],level,instrument['tick_size']):
            raise ValueError('open or mismatched capture')
        last=0
        for start,end,day,revision in db.execute('select first,last,day,revision from segments order by first'):
            if not re.fullmatch(r'(?:boundaries|\d{4}-\d{2}-\d{2})',day) or not re.fullmatch('[a-f0-9]{64}',revision):
                raise ValueError('invalid segment name')
            p=folder/day/(revision+'.parquet')
            if start!=last+1 or end<start or p.resolve()!=p or digest(p)!=revision:
                raise ValueError('segment integrity')
            _add(h,[start,end,day,revision])
            last=end
        if last!=tail or not tail:raise ValueError('unsealed capture')
        _add(h,[meta,epoch,tail])
    return h.hexdigest()

def directory(folder):
    # Sibling of raw root. Never add anything to the sealed recorder folders.
    root=folder.parent.parent/(folder.parent.name+'-index')
    if root.resolve()!=root:raise ValueError('index path')
    root.mkdir(exist_ok=True)
    return root

def encode(obj):
    return json.dumps(obj,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()

def frame(event, instrument, level):
    book = event["book"]
    if book["market"] != instrument["exchange_segment"] + ":" + instrument["security_id"] or book["observed_at"] != event["ingest_ts_ns"]:
        raise ValueError("Mismatched book")
    stamp = event["ingest_ts_ns"] // 1_000_000
    depth = {}
    mapper = {"symbol": instrument["symbol"], "time": stamp}
    for side, label in (("bids", "buy"), ("asks", "sell")):
        rows = [dict(price=float(r["price"]), quantity=int(r["size"]), orders=r["orders"])
                for r in book[side]]
        depth[label] = rows
        mapper[side] = [[r["price"], r["quantity"]] for r in rows]
    source = event["source_seq"]
    data = dict(instrument=instrument, level=level, depth=depth, timestamp=stamp, source="raw",
                epoch=event["epoch"], ingest_ts_ns=str(event["ingest_ts_ns"]),
                seq_no=event["seq_no"], subindex=event["subindex"],
                source_seq=None if source is None else str(source))
    if event.get("projection"):
        data.update(input_level=200,projection=event["projection"],source_fidelity="projected")
    return {"mapper": mapper, "map": {"data": data}}


def follow(writer):
    """Index verified segments outside the seal thread. Never publish an open run.

    The segment catalog is the durable queue. After an interruption, rebuild from
    that catalog instead of trusting an incomplete derived database.
    """
    from phase1_raw import decode_records,segment_rows
    from phase1_binary import Decoder
    from phase1_index_instruments import metadata
    import shutil
    folder=writer.folder
    meta=json.loads(writer.meta)
    dec=Decoder(*(meta[k] for k in ('segment','sid','level','tick')))
    instrument=dict(exchange_segment=dec.segment,security_id=dec.sid,symbol=dec.market,tick_size=float(dec.step))
    instrument.update(metadata(folder,dec))
    h=_projection_hash(instrument,dec.level)
    def stream():
        with closing(sqlite3.connect((folder/'capture.sqlite').as_uri()+'?mode=ro',uri=True)) as db, \
                duckdb.connect(':memory:',config={'threads':1,'memory_limit':'128MB'}) as reader:
            last=0
            while True:
                done=writer.index_done.is_set()
                row=db.execute('select first,last,day,revision from segments where first>? order by first limit 1',
                               (last,)).fetchone()
                if row is None:
                    if done:
                        if writer.failure or last!=db.execute('select tail from state').fetchone()[0]:
                            raise ValueError('unsealed input')
                        _add(h,[writer.meta,writer.epoch,last])
                        return
                    writer.index_wake.wait(1)
                    writer.index_wake.clear()
                    continue
                if row[0]!=last+1:raise ValueError('non-contiguous seal')
                if shutil.disk_usage(folder).free<writer.reserve:raise OSError('index disk reserve')
                yield from segment_rows(reader,folder,writer.meta,*row)
                _add(h,row)
                last=row[1]
                writer.indexed_through=last
    build(directory(folder),folder,instrument,dec.level,frame,None,
          incremental=(writer,h,decode_records(meta,stream())))

def build(root,folder,instrument,level,frame,rev,*,incremental=None):
    temp=root/(uuid.uuid4().hex+'.tmp')
    try:
        with duckdb.connect(str(temp),config={'threads':1,'memory_limit':'192MB'}) as db:
            db.execute('create table books(idx BIGINT, stamp BIGINT, preceding VARCHAR, following VARCHAR, gap_ns BIGINT, body BLOB)')
            db.execute('create table manifest(revision VARCHAR, n BIGINT)')
            batch=[]
            def flush():
                if not batch:return
                data=pa.table({name:pa.array(values,type=tp) for name,values,tp in zip(
                    ['idx','stamp','preceding','following','gap_ns','body'],zip(*batch),
                    [pa.int64(),pa.int64(),pa.string(),pa.string(),pa.int64(),pa.binary()])})
                db.register('stage',data)
                db.execute('insert into books select * from stage')
                db.unregister('stage')
                batch.clear()
            count=0
            previous=None
            preceding=None
            for event in (events(folder) if incremental is None else incremental[2]):
                if event['kind']=='gap' and event['reason'] not in ('history_begins_here','stopped'):
                    preceding=event['reason']
                    if previous is not None and previous[3] is None:previous[3:5]=[preceding,event["ingest_ts_ns"]]
                if event['kind']!='book':continue
                if previous is not None:batch.append(previous)
                if len(batch)>=128:flush()
                body=encode(frame(event,instrument,level))
                previous=[count,event['ingest_ts_ns'],preceding,None,None,zlib.compress(body,1)]
                preceding=None
                count+=1
            if previous is not None:batch.append(previous)
            flush()
            db.execute('create unique index by_book on books(idx)')
            db.execute('create index by_receipt on books(stamp)')
            if incremental is not None:rev=incremental[1].hexdigest()
            db.execute('insert into manifest values (?,?)',[rev,count])
        writer=incremental[0] if incremental is not None else None
        if signature(folder,instrument,level,closing_writer=writer)!=rev:raise ValueError('archive changed while indexing')
        path=root/(rev+'.sha256')
        checksum=digest(temp)
        final=path.parent/(rev+'-'+checksum+'.duckdb')
        if final.exists() and digest(final)==checksum:temp.unlink()
        else:os.replace(temp,final)
        temp.write_text(checksum,encoding='ascii')
        os.replace(temp,path)
    finally:
        temp.unlink(missing_ok=True)

def prepare(folder,instrument,level,frame):
    rev=signature(folder,instrument,level)
    root=directory(folder)
    pointer=root/(rev+'.sha256')
    fresh=not pointer.exists()
    if fresh:build(root,folder,instrument,level,frame,rev)
    if pointer.is_symlink() or pointer.stat().st_size!=64:raise ValueError('bad pointer')
    checksum=pointer.read_text(encoding='ascii')
    if not re.fullmatch('[a-f0-9]{64}',checksum):raise ValueError('bad checksum')
    path=root/(rev+'-'+checksum+'.duckdb')
    if path.resolve()!=path or digest(path)!=checksum:raise ValueError('bad projection')
    return path,rev,fresh

def page(folder,instrument,level,frame,start,limit,from_ns=None,to_ns=None):
    path,rev,fresh=prepare(folder,instrument,level,frame)
    with duckdb.connect(str(path),read_only=True,config=CONFIG) as db:
        stored,total=db.execute('select * from manifest').fetchone()
        if stored!=rev:raise ValueError('bad revision')
        if from_ns is None and to_ns is None:
            rows=db.execute('select idx,preceding,following,gap_ns from books where idx>=? and idx<? order by idx',
                            [start,start+limit+1]).fetchall()
        else:
            # Rank the narrow metadata only. Never decode preceding packets or bodies.
            rows=db.execute("""select idx,preceding,following,gap_ns from books
                where stamp>=? and stamp<=? order by idx limit ? offset ?""",
                [0 if from_ns is None else from_ns,MAX_NS if to_ns is None else to_ns-1,limit+1,start]).fetchall()
        if not rows:return None
        chosen=[]
        for row in rows[:limit]:
            if chosen and (row[1] or chosen[-1][2] or row[0]!=chosen[-1][0]+1):break
            chosen.append(row)
        first,last=chosen[0][0],chosen[-1][0]
        frames=[zlib.decompress(b) for b, in db.execute(
            'select body from books where idx between ? and ? order by idx',[first,last]).fetchall()]
        if len(frames)!=len(chosen) or last>=total:raise ValueError('incomplete projection')
    # Recheck the catalog after reading so a concurrent writer cannot publish a stale page.
    if signature(folder,instrument,level)!=rev:raise ValueError('archive changed')
    info=dict(key=folder.name,start=start,more=len(rows)>len(chosen),gapBefore=chosen[0][1],gapAfter=chosen[-1][2] if to_ns is None or (chosen[-1][3] is not None and chosen[-1][3]<to_ns) else None)
    return encode(info)[:-1]+b',"frames":['+b','.join(frames)+b']}',rev,fresh

if __name__=='__main__':
    from phase1_raw import ROOT
    from phase1_chart_server import sealed
    for folder in sorted(ROOT.iterdir()):
        if not folder.is_dir() or not (folder/'capture.sqlite').is_file():continue
        started=time.perf_counter()
        _,dec=sealed(ROOT,folder.name)
        extras={}
        if (folder/'instrument.json').exists():
            from phase1_index_instruments import metadata
            extras=metadata(folder,dec)
        instrument=dict(exchange_segment=dec.segment,security_id=dec.sid,symbol=dec.market,tick_size=float(dec.step))
        instrument.update(extras)
        path,rev,built=prepare(folder,instrument,dec.level,frame)
        print(folder.name,built,path.stat().st_size,round(time.perf_counter()-started,3),flush=True)
    print('INDEX_READY')
