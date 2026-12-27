"""Explicit post-close task. Derived views never overwrite or retire the hot stream."""
import json,subprocess,sys,os,tempfile,time
from pathlib import Path
from phase24_store import (Reader,verify_files,snapshot,publish,NS,sha,encode,digest,
                           check_disk,checked,pa,pq,sync_write)
from phase1_master import load_master,session_at,IST
from datetime import datetime
from phase1_sync import attach
from phase1_binary import Decoder
from phase1_index_instruments import metadata

def samples(hot,seconds):
    pending=bucket=None
    for event in hot.events():
        if event['kind']=='book':
            key=(event['epoch'],event['ingest_ts_ns']//(NS*seconds))
            if pending is not None and key!=bucket:yield pending
            bucket,pending=key,event
        elif event['kind'] in ('gap','quarantine'):
            if pending is not None:yield pending
            pending=bucket=None
            yield event
    if pending is not None:yield pending

def compact(folder,hot,output,calendar,master_root,now_ns,seconds=5,*,prepublish=None):
    folder,hot,output=map(lambda x:Path(x).resolve(),(folder,hot,output))
    for p in (folder,hot,Path(master_root).resolve()):
        if output.is_relative_to(p) or p.is_relative_to(output):raise ValueError('separate generation required')
    if type(seconds)!=int or seconds not in (1,5,60):raise ValueError('resolution')
    if type(now_ns)!=int or not 0<now_ns<2**63:raise ValueError('clock')
    reader=Reader(hot)
    source=snapshot(folder,calendar)
    if any(source[k]!=reader.m[k] for k in source):raise ValueError('source revision')
    pin=source['pin']
    meta=source['meta']
    session=session_at(datetime.fromtimestamp(now_ns//NS,IST),meta['segment'],calendar)
    if session['trading_date']!=pin['day'] or session['phase']!='POST_CLOSE':
        raise ValueError('requires the dated post-close window')
    daily=load_master(master_root,pin['day'],pin['master'])
    contract=daily.lookup(meta['segment'],meta['sid'])
    d=Decoder(meta['segment'],meta['sid'],meta['level'],meta['tick'])
    if contract['tick_size']!=d.step:raise ValueError('master tick drift')
    verify_files(reader.root,reader.m)
    if 'market.json' in source['extras']:
        inst=dict(exchange_segment=d.segment,security_id=d.sid,symbol=d.market,tick_size=float(d.step))
        inst.update(metadata(folder,d))
        attach(folder,inst,encode(dict(frames=[{'mapper':{'time':0}},{'mapper':{'time':2**53-1}}])),reader.m['revision'])
    extra={}
    if seconds==60:
        master_dir=Path(master_root)/pin['day']
        for name in ('detailed.csv','manifest.json'):
            extra['scrip-'+name]=checked(master_dir.resolve(),name).read_bytes()
        if sha(extra['scrip-detailed.csv'])!=json.loads(extra['scrip-manifest.json'])['sha256']:
            raise ValueError('master changed')
        if 'market.json' in source['extras']:
            tape=json.loads((folder/'market.json').read_bytes())
            # Keep opposite evidence classes separate and use receipt minutes.
            deltas={}
            for trade in tape['trades']:
                minute=trade['received']//60000*60000
                key='estimated' if trade['is_estimated'] else 'observed'
                row=deltas.setdefault(minute,{})
                row[key]=row.get(key,0)+(1 if trade['side']=='buy' else -1)*trade['quantity']
            extra['minute-delta.json']=encode(dict(time_basis='receipt_ms',delta=deltas))
    policy=dict(source,tier='cold' if seconds==60 else 'warm',is_downsampled=True,resolution_ms=seconds*1000,
                parent=reader.m['revision'],block=512,interval_ns=1,churn=0,method='last_observed_in_bucket',
                trades='preserved' if 'market.json' in source['extras'] else 'unavailable',
                writer_revision=4,codec=reader.m['codec'])
    def verify(final):
        m=json.loads((final/'manifest.json').read_bytes())
        strip=lambda gaps:[{k:v for k,v in g.items() if k!='before'} for g in gaps]
        if strip(m['gaps'])!=strip(reader.m['gaps']):raise ValueError('gap loss')
        if m['counts'].get('quarantine',0)!=reader.m['counts'].get('quarantine',0):
            raise ValueError('rejection loss')
        if prepublish:prepublish(final)
    return publish(output,policy,samples(reader,seconds),folder,calendar,verify,extra)

def viewport(dest,lo,hi,limit=300):
    """Read only self-contained sampled keyframes in an isolated DuckDB process."""
    if any(type(v)!=int for v in (lo,hi,limit)) or not (0<=lo<hi<2**63 and 1<=limit<=300):
        raise ValueError('window')
    r=Reader(dest,exact=False)
    m=r.m
    if not m['is_downsampled']:raise ValueError('viewport expects sampled input')
    paths=[]
    for part in m['parts']:
        if part['count'] and part['hi']>=lo and part['lo']<hi:
            path=checked(r.root,part['name'])
            if digest(path)!=part['sha']:raise ValueError('checksum')
            paths.append(str(path))
    import duckdb
    from phase24_codec import Decoder as BookDecoder
    result=[]
    meta=m['meta']
    if paths:
        with duckdb.connect(':memory:',config={'threads':2,'memory_limit':'512MB','max_temp_directory_size':'0B',
                                               'autoinstall_known_extensions':False}) as db:
            rows=db.execute("""select kind,ingest_ts_ns,seq_no,subindex,payload from read_parquet(?,hive_partitioning=false)
                where kind in ('key','delta') and ingest_ts_ns>=? and ingest_ts_ns<?
                order by seq_no,subindex limit ?""",[paths,lo,hi,limit+1]).fetchall()
            for kind,t,seq,sub,data in rows[:limit]:
                if kind!='key':raise ValueError('non-independent sample')
                book=BookDecoder(meta['tick']).apply(kind,data,meta['segment']+':'+meta['sid'],t)
                book['observed_at']=str(t)
                result.append(dict(seq=seq,subindex=sub,book=book))
    return dict(revision=m['revision'],tier=m['tier'],is_downsampled=True,resolution_ms=m['resolution_ms'],
                more=bool(paths and len(rows)>limit),frames=result,
                gaps=[dict(g,ns=str(g['ns']) if g['ns'] is not None else None) for g in m['gaps']
                      if g['ns'] is None or lo<=g['ns']<hi])

def query(dest,lo,hi,limit=300):
    with tempfile.TemporaryDirectory() as tmp:
        p=subprocess.run([sys.executable,'-B',str(Path(__file__).resolve()),'viewport',str(Path(dest).resolve()),
                          str(lo),str(hi),str(limit)],cwd=tmp,stdout=subprocess.PIPE,check=True,timeout=30)
        return json.loads(p.stdout)

if __name__=='__main__':
    if len(sys.argv)==6 and sys.argv[1]=='viewport':
        sys.stdout.buffer.write(encode(viewport(sys.argv[2],*map(int,sys.argv[3:]))))
    elif len(sys.argv)==8 and sys.argv[1]=='post-close':
        _,_,folder,hot,output,calendar,masters,seconds=sys.argv
        c=json.loads(Path(calendar).read_bytes())
        r=compact(folder,hot,output,c,masters,time.time_ns(),int(seconds))
        print(r.m['revision'],r.m['books'])
    else:raise SystemExit('post-close SOURCE HOT OUTPUT CALENDAR_JSON DAILY_MASTERS 1|5|60')
