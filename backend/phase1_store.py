"""Sealed sampled journal segments. All event payloads retain their evidence class."""
import json,os,uuid,hashlib,subprocess
from decimal import Decimal
from pathlib import Path
from itertools import islice
import duckdb
import pyarrow as pa
import pyarrow.parquet as pq

BASE=Path(__file__).resolve().parent
ENGINE=BASE/'hyperliquid-market-depth-analyzer'/'target'/'dhan'/'debug'/'dhan.exe'
SCHEMA=pa.schema([('seq_no',pa.int64()),('generation',pa.int64()),('kind',pa.string()),
                  ('ingest_ts_ns',pa.int64()),('trading_date',pa.string()),('payload',pa.string())],
                 metadata={b'phase1':b'1',b'coverage':b'sampled'})
def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

def chunks(rows,n=64):
    it=iter(rows)
    while batch:=list(islice(it,n)):yield batch

def journal_events(folder,run):
    # Per-day files can interleave with a gap logged on the local receipt day.
    import heapq
    if len(run)!=32 or any(c not in '0123456789abcdef' for c in run):raise ValueError('run id')
    def lines(f):
        with f.open('rb') as stream:
            size=os.fstat(stream.fileno()).st_size
            while stream.tell()<size:
                line=stream.readline(2**21)
                if not line.endswith(b'\n'):raise ValueError('unsealed record')
                row=json.loads(line)
                if row['run']!=run or row['schema_revision']!=1:raise ValueError('run or version')
                yield row
    files=sorted(folder.glob('*-'+run+'.jsonl'))
    if not 0<len(files)<=128:raise ValueError('missing or oversized run')
    return heapq.merge(*(lines(p) for p in files),key=lambda row:row['seq_no'])

def seal(folder,run):
    # Publish a consistent prefix only after verifying all ordinals.
    out=folder/'segments'
    out.mkdir(exist_ok=True)
    part=out/(uuid.uuid4().hex+'.tmp')
    prior=0
    last={}
    kinds={'snapshot':0,'gap':0,'quarantine':0}
    try:
        with pq.ParquetWriter(part,SCHEMA,compression='zstd') as writer:
            for batch in chunks(journal_events(folder,run)):
                payloads=[]
                for event in batch:
                    if event['seq_no']!=prior+1:raise ValueError('ordinal gap')
                    prior+=1
                    kind=event['kind']
                    kinds[kind]+=1
                    generation=event.get('generation',0)
                    if kind=='snapshot':
                        stamp=event['ingest_ts_ns']
                        if stamp<last.get(generation,-1):raise ValueError('time regression')
                        if event.get('sampled') is not True or event.get('replay_eligible') is not False:
                            raise ValueError('unexpected evidence classification')
                        last[generation]=stamp
                    payloads.append(dict(seq_no=prior,kind=kind,generation=generation,
                        ingest_ts_ns=event.get('ingest_ts_ns'),trading_date=event.get('trading_date'),
                        payload=json.dumps(event,allow_nan=False,sort_keys=True,separators=(',',':'))))
                writer.write_table(pa.Table.from_pylist(payloads,schema=SCHEMA))
        if prior==0 or pq.ParquetFile(part).metadata.num_rows!=prior:raise ValueError('segment count')
        with part.open('rb+') as f:os.fsync(f.fileno())
        rev=digest(part)
        final=out/(rev+'.parquet')
        if final.exists():
            if digest(final)!=rev:raise ValueError('revision conflict')
        else:part.rename(final)
        return dict(source_revision=rev,run=run,rows=prior,counts=kinds,watermarks=last,
                    bytes=final.stat().st_size,sampled=True,replay_eligible=False)
    finally:
        part.unlink(missing_ok=True)

def query(folder,rev,through,limit=64,after=0,*,generation=None,asof_ns=None):
    if len(rev)!=64 or any(c not in '0123456789abcdef' for c in rev):raise ValueError('revision')
    def valid(n):return type(n) is int and 0<=n<2**63
    if not all(map(valid,(through,limit,after))) or not 0<limit<=256:raise ValueError('range')
    timed=generation is not None or asof_ns is not None
    if timed and not (valid(generation) and valid(asof_ns)):raise ValueError('time and generation required')
    p=folder/'segments'/(rev+'.parquet')
    if digest(p)!=rev:raise ValueError('segment corrupt')
    schema=pq.read_schema(p)
    if (schema.metadata or {}).get(b'phase1')!=b'1' or any(schema.field(f.name).type!=f.type for f in SCHEMA):
        raise ValueError('incompatible segment')
    # Never filter out intervening markers or leak a future event from a different epoch.
    with duckdb.connect(':memory:',config={'threads':1,'memory_limit':'128MB'}) as c:
        hi=c.execute('select max(seq_no) from read_parquet(?)',[str(p)]).fetchone()[0] or 0
        end=min(hi,through)
        watermark=None
        if timed:
            # Return the journal prefix, including earlier boundaries. Stop at the last
            # known snapshot, never a later quarantine, gap or subsequent generation.
            end,watermark=c.execute("""select coalesce(max(seq_no),0),max(ingest_ts_ns)
                from read_parquet(?) where kind='snapshot' and generation=?
                and seq_no<=? and ingest_ts_ns<=?""",[str(p),generation,end,asof_ns]).fetchone()
        rows=c.execute('select payload from read_parquet(?) where seq_no>? and seq_no<=? order by seq_no limit ?',
                       [str(p),after,end,limit]).fetchall()
    return dict(source_revision=rev,through=end,watermark_ns=watermark,events=[json.loads(r[0]) for r in rows],
                is_downsampled=False,sampled=True,resolution_ms=None,replay_eligible=False)

def depthlens(events):
    """Use B's actual Book validation, metrics and concentration. Never pad missing counts."""
    for batch in chunks(events,32):
        wire=[]
        for r in batch:
            if r['kind']!='snapshot' or not r['order_counts'] or r['depth']>200:
                raise ValueError('unsupported book for native adapter')
            i=r['instrument']
            row=dict(market=i['exchange_segment']+':'+i['security_id'],observed_at=r['ingest_ts_ns'])
            for side in ('bids','asks'):
                row[side]=[dict(price=str(Decimal(str(i['tick_size']))*p),size=str(q),orders=n) for p,q,n in r[side]]
            wire.append(json.dumps(row))
        proc=subprocess.run([str(ENGINE)],input='\n'.join(wire)+'\n',capture_output=True,
                            text=True,timeout=15,check=True)
        for r,line in zip(batch,proc.stdout.splitlines(),strict=True):
            a=json.loads(line)
            if a['observed_at']!=r['ingest_ts_ns']:raise ValueError('wrong book')
            yield dict(seq_no=r['seq_no'],metrics=a['metrics'],bid_hhi=a['bid_hhi'],sampled=True)

def publish(folder,run):
    """Seal a closed run and publish its manifest last. Retain the original journal."""
    manifest=seal(folder,run)
    dest=folder/'segments'/(run+'.json')
    if dest.exists():
        if json.loads(dest.read_text())!=json.loads(json.dumps(manifest)):
            raise ValueError('closed run changed')
    else:
        part=dest.with_suffix('.'+uuid.uuid4().hex+'.tmp')
        try:
            with part.open('x') as f:
                json.dump(manifest,f,sort_keys=True)
                f.flush()
                os.fsync(f.fileno())
            part.rename(dest)
        finally:
            part.unlink(missing_ok=True)
    return manifest

if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    sub=parser.add_subparsers(dest='action',required=True)
    sub.add_parser('seal').add_argument('run')
    read=sub.add_parser('query')
    read.add_argument('revision')
    read.add_argument('through',type=int)
    read.add_argument('--after',type=int,default=0)
    read.add_argument('--limit',type=int,default=64)
    read.add_argument('--analytics',action='store_true')
    read.add_argument('--generation',type=int)
    read.add_argument('--asof-ns',type=int)
    args=parser.parse_args()
    root=BASE/'phase1-capture'
    if args.action=='seal':
        import msvcrt
        with (root/'observer.lock').open('a+b') as lock:
            msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
            result=publish(root,args.run)
    else:
        result=query(root,args.revision,args.through,args.limit,args.after,
                     generation=args.generation,asof_ns=args.asof_ns)
        if args.analytics:
            result['analytics']=list(depthlens(e for e in result['events'] if e['kind']=='snapshot'))
    print(json.dumps(result,allow_nan=False))


