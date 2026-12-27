"""Offline v2 exchange bundles. No migration or writes to a capture.
Manifest is returned to the caller for independent pinning. No float columns.
"""
from pathlib import Path
from datetime import date,datetime,timezone
from phase1_master import session_at
from phase3_contract import positive,contract_revision
import hashlib
import sqlite3
from contextlib import closing
import json
import subprocess
from tempfile import TemporaryDirectory, SpooledTemporaryFile
from functools import lru_cache
from itertools import zip_longest
from contextlib import ExitStack
import pyarrow as pa
import pyarrow.parquet as pq

CHECK=Path(__file__).parent/'phase2/target/debug/examples/phase3.exe'
S,U,I,N,B=pa.string(),pa.uint64(),pa.int64(),pa.uint32(),pa.bool_()

def fields(**types):
    return [pa.field(k.rstrip('_'),v,nullable=k.endswith('_')) for k,v in types.items()]

session=pa.struct(fields(trading_date=S,utc_date=S,phase=S,calendar_revision_=S,master_revision_=S,initial_balance=B))
payloads={
 'snapshot':pa.struct(fields(source_depth=N,depth_per_side=N,truncated=B,model=S,row_count=N)),
 'delta':pa.struct(fields(base_seq=U,model=S,row_count=N)),
 'trade':pa.struct(fields(px_ticks=I,qty=U,aggressor=S,is_estimated=B,trade_id_=S,from_ordinal_=U,to_ordinal_=U)),
 'gap':pa.struct(fields(id=S,reason=S,phase=S,last_good_=U,next_good_=U,first_missing_=U,last_missing_=U,missing_count_=U))}
tables={
 'instruments':pa.schema(fields(key=S,venue=S,segment=S,native_id=S,revision=N,currency=S,tick_num=U,tick_den=U,
    qty_num=U,qty_den=U,qty_unit=S,unit_source_=S,lot_quanta=U,multiplier_num=U,multiplier_den=U,
    valuation=S,session_calendar=S,expiry_ns_=I)),
 'extensions':pa.schema(fields(key=S,revision=N,symbol=S,kind=S,code=S,expiry_=S,right_=S,strike_=S,
    underlying_=S,master=S,calendar=S,trading_date=S,price_encoding=S,source_depth=N)),
 'events':pa.schema(fields(version=N,run=S,instrument=S,revision=N,channel=S,epoch=U,ordinal=U,subindex=N,
    exchange_ns_=I,received_ns=I,elapsed_ns=U,receipt_precision_ns=U,first_seq_=U,last_seq_=U,
    sequence_scope=S,source=S,adapter_revision=S,dataset_revision=S,feature_revision=S,session=session,
    time_basis=S,watermark_ns_=I,kind=S,**{k+'_':v for k,v in payloads.items()})),
 'levels':pa.schema(fields(run=S,ordinal=U,row_index=N,side=S,px_ticks=I,qty=U,orders_=N,order_id_=S,priority_=U,op_=S))}
def instrument(c,revision):
    # Unknown raw quantities use neutral scale placeholders. Conversion stays disabled.
    key=c['segment']+':'+c['native_id']
    row=dict(key=key,revision=revision,venue='Dhan',segment=c['segment'],native_id=c['native_id'],
             currency='INR',tick_num=c['tick_num'],tick_den=c['tick_den'],qty_num=1,qty_den=1,
             qty_unit='unknown',unit_source=None,lot_quanta=c['lot'],multiplier_num=1,multiplier_den=1,
             valuation='linear',session_calendar=c['calendar'],expiry_ns=None)
    ext=dict(key=key,revision=revision,**{k:c[k] for k in tables['extensions'].names[2:]})
    return row,ext

class TradeConflict(ValueError):
    """Reject the entire unpublished bundle. Preserve both conflicting records for review."""
    def __init__(self,previous,current):
        self.quarantine=(previous,current)
        super().__init__('conflicting confirmed trade')


class Ledger:
    """Temporary disk-backed exact keys. A fixed SQLite page cache bounds index RAM."""
    def __init__(self,connection):
        self.db=connection
        self.db.execute('PRAGMA cache_size=-2048')
        self.db.execute('CREATE TABLE evidence(k BLOB PRIMARY KEY,v BLOB) WITHOUT ROWID')
    def get(self,key):
        row=self.db.execute('SELECT v FROM evidence WHERE k=?',(json.dumps(key),)).fetchone()
        return json.loads(row[0]) if row else None
    def __setitem__(self,key,value):
        self.db.execute('INSERT INTO evidence VALUES (?,?)',(json.dumps(key),json.dumps(value)))


def unique_events(events):
    with closing(sqlite3.connect('')) as db:
        yield from admitted(events,Ledger(db))


def admitted(events,confirmed):
    """Admission removes proven retransmissions only. An archive itself must be canonical."""
    for event in events:
        h,b=event['header'],event['body']
        if b['kind']=='trade' and not b['is_estimated'] and b['trade_id'] is not None:
            check_clock(h)
            if not isinstance(b['trade_id'],str) or not b['trade_id'].strip():raise ValueError('blank trade ID')
            key=(h['run'],h['instrument'],h['revision'],h['session']['trading_date'],b['trade_id'])
            prev=confirmed.get(key)
            if prev is not None:
                if (prev['body']!=b or prev['header']['exchange_ns']!=h['exchange_ns']):
                    raise TradeConflict(prev,event)
                if any(prev['header'][f]!=h[f] for f in h if f not in ('ordinal','received_ns','elapsed_ns')):
                    raise ValueError('duplicate trade changed envelope')
                continue
            confirmed[key]=event
        yield event


def check_clock(h,calendars=None):
    s=h['session']
    stamp=h['received_ns']
    precision=h['receipt_precision_ns']
    if type(stamp)!=int or type(precision)!=int or not 0<stamp<2**63 or not 0<precision<=10**9 or stamp%precision:
        raise ValueError('receipt precision')
    day=86400*10**9
    if (stamp//day!=day_number(s['utc_date']) or (stamp+IST_NS)//day!=day_number(s['trading_date'])):
        raise ValueError('receipt session')
    exchange=h['exchange_ns']
    if exchange is not None and (not 0<exchange<2**63 or (exchange+IST_NS)//day!=day_number(s['trading_date'])):
        raise ValueError('exchange session')
    if calendars is not None:
        calendar=calendars.get(s['calendar_revision'])
        if calendar is None:raise ValueError('calendar missing')
        for when in (stamp,exchange):
            if when is None:continue
            actual=session_at(datetime.fromtimestamp(when//10**9,timezone.utc),h['instrument'].split(':',1)[0],calendar)
            if actual['phase'].lower()!=s['phase'] or (when==stamp and actual['initial_balance']!=s['initial_balance']):
                raise ValueError('calendar window')


IST_NS=19800*10**9

@lru_cache(maxsize=512)
def day_number(day):
    value=date.fromisoformat(day)
    if value.isoformat()!=day:raise ValueError('date format')
    return (value-date(1970,1,1)).days


class Domains:
    """The descriptor is persisted in the caller-pinned manifest, outside the v2 event."""
    def __init__(self,policy):
        if not isinstance(policy,dict) or policy.keys()-{'coverage','domain','resets','connections','calendars'}:
            raise ValueError('domain policy')
        self.calendars=policy.get('calendars')
        if 'calendars' in policy and (not isinstance(self.calendars,dict) or
            any(hashlib.sha256(json.dumps(v,sort_keys=True,allow_nan=False).encode()).hexdigest()!=k
                for k,v in self.calendars.items())):raise ValueError('calendar hash')
        self.coverage=policy.get('coverage','complete')
        self.default=policy.get('domain','default')
        self.connections=policy.get('connections',{})
        if not isinstance(policy.get('resets',{}),dict):raise ValueError('reset evidence')
        self.resets=policy.get('resets',{}).copy()
        if (self.coverage not in ('complete','filtered') or not isinstance(self.connections,dict)
            or not isinstance(self.resets,dict) or any(not isinstance(s,str) or not s.strip()
              for s in [self.default,*self.connections.values(),*self.resets.values()])):
            raise ValueError('domain evidence')
        self.active={}
        self.used={self.default,*self.connections.values()}
        self.last={}
        self.keys={}
        self.scopes={}
        self.pending={}

    def observe(self,h,b,stream,baseline):
        connection=self.connections.get(h['instrument'],self.default)
        domain=self.active.get(connection,connection)
        if b['kind']=='gap':
            if h['first_seq'] is not None or h['last_seq'] is not None:raise ValueError('gap is not a source event')
            if b['phase']=='open' and b['first_missing'] is not None:
                key=self.keys.get(stream)
                if key is None or key[0]!=domain or self.last.get(key,-2)+1!=b['first_missing'] or key in self.pending:
                    raise ValueError('unbound missing range')
                self.pending[key]=(stream,b['last_missing'])
            return
        scope=h['sequence_scope']
        if self.scopes.setdefault(stream,scope)!=scope:
            raise ValueError('changed sequence scope')
        suffix={'connection':(), 'instrument':stream[:2], 'channel':(h['channel'],),
                'unknown':None,'none':None}.get(scope)
        old=self.keys.get(stream)
        reset=self.resets.pop(str(h['ordinal']),None)
        if reset is not None:
            if (not baseline or old is None or reset in self.used or suffix is None
                or old[0]!=domain or (old in self.pending and self.pending[old][0]!=stream)):
                raise ValueError('unverified domain reset')
            self.pending.pop(old,None)
            self.used.add(reset)
            self.active[connection]=domain=reset
        if suffix is None:
            if old is not None or h['first_seq'] is not None or h['last_seq'] is not None:
                raise ValueError('lost sequence scope')
            return
        key=(domain,scope,*suffix)
        if old is not None and old!=key and not baseline:raise ValueError('domain changed without baseline')
        first,last=h['first_seq'],h['last_seq']
        if type(first)!=int or type(last)!=int or not 0<=first<=last<2**64:
            raise ValueError('sequence bounds')
        prev=self.last.get(key)
        pending=self.pending.pop(key,None)
        if pending:
            if not baseline or pending[0]!=stream or first!=pending[1]+1:raise ValueError('recovery sequence')
        elif prev is not None:
            if first<=prev:raise ValueError('late or duplicate sequence')
            if first!=prev+1 and self.coverage=='complete':
                raise ValueError(f'missing {scope} range {prev+1}-{first-1}')
        self.keys[stream]=key
        self.last[key]=last


def native_sizes(b):
    if b['kind']=='trade':return (b['qty'],)
    if b['kind']=='snapshot':return (r['qty'] for r in b['book']['rows'])
    if b['kind']=='delta':return (r['row']['qty'] for r in b['edits']['rows'])
    return ()


def validate(instruments,events,*,policy=None,conformance=False):
    """A single Rust invocation for all instruments. Bound serialized input in memory."""
    with SpooledTemporaryFile(max_size=2**20) as spool, closing(sqlite3.connect('')) as db:
        count=0
        for event in checked(instruments,events,{} if policy is None else policy,Ledger(db)):
            spool.write(json.dumps(event,separators=(',',':'),allow_nan=False).encode()+b'\n')
            count+=1
        spool.seek(0)
        mode='--conformance' if conformance else '--projected'
        result=subprocess.run([str(CHECK),mode],stdin=spool,capture_output=True,timeout=300)
        if result.returncode:raise ValueError('Rust validation: '+result.stderr.decode(errors='replace')[:180])
        if conformance:
            spool.seek(0)
            if any(json.loads(a)!=json.loads(b) for a,b in zip(spool,result.stdout.splitlines(),strict=True)):
                raise ValueError('Rust roundtrip')
        elif result.stdout.strip()!=str(count).encode():raise ValueError('Rust event count')


def checked(instruments,events,policy,ledger):
    domains=Domains(policy)
    index={}
    pins={}
    for item,ext in instruments:
        key=item['key'],item['revision']
        if (key in index or key!=(ext['key'],ext['revision']) or not key[1] or
            key[0]!=item['segment']+':'+item['native_id'] or item['valuation']!='linear' or
            item['session_calendar']!=ext['calendar'] or item['qty_unit'] not in ('unknown','lots','contracts','shares','units') or
            (item['qty_unit']=='unknown')!=(item['unit_source'] is None) or
            min(item[k] for k in ('qty_num','qty_den','multiplier_num','multiplier_den','tick_num','tick_den','lot_quanta'))<=0):
            raise ValueError('instrument binding')
        kind=ext['kind']
        if (kind not in ('equity','future','option') or (kind=='equity')!=(ext['expiry'] is None) or
            (kind=='option' and (ext['right'] not in ('CE','PE') or not ext['strike'])) or
            (kind!='option' and (ext['right'] is not None or ext['strike'] is not None))):
            raise ValueError('contract extension')
        trading=date.fromisoformat(ext['trading_date'])
        if (not all(isinstance(ext[f],str) and ext[f].strip() for f in ('symbol','code','master','calendar'))
            or (ext['expiry'] is not None and date.fromisoformat(ext['expiry'])<trading)
            or (kind=='option' and not positive(ext['strike']))
            or (kind=='equity' and ext['code']!='EQUITY')
            or (kind=='future' and not ext['code'].startswith('FUT'))
            or (kind=='option' and not ext['code'].startswith('OPT'))):
            raise ValueError('invalid dated contract')
        depth=ext['source_depth']
        if (depth not in (5,20,200) or ext['price_encoding']!=('float32' if depth==5 else 'float64')
            or item['venue']!='Dhan' or item['currency']!='INR' or item['qty_unit']!='unknown'
            or any(item[f]!=1 for f in ('qty_num','qty_den','multiplier_num','multiplier_den'))):
            raise ValueError('unsupported Dhan encoding')
        contract={f:ext[f] for f in tables['extensions'].names[2:]}
        contract.update({f:item[f] for f in ('segment','native_id','tick_num','tick_den','qty_unit')})
        pins[key]=contract_revision(dict(contract,lot=item['lot_quanta']))
        index[key]=ext
    run=None
    receipts={}
    last=clock=0
    gaps={}
    streams={}
    epochs={}
    barriers={}
    provenance={}
    ids=set()
    for event in events:
        h,b=event['header'],event['body']
        k=h['instrument'],h['revision']
        if run is None:run=h['run']
        check_clock(h,domains.calendars)
        if any(type(q)!=int or not 0<=q<2**32 for q in native_sizes(b)):raise ValueError('Dhan native quantity')
        if b['kind']=='trade' and b['trade_id'] is not None:
            identity=(k,b['trade_id'])
            if not isinstance(b['trade_id'],str) or not b['trade_id'].strip():raise ValueError('blank trade ID')
            prev=ledger.get(identity)
            if prev is not None:
                if b!=prev['body'] or h['exchange_ns']!=prev['header']['exchange_ns']:raise TradeConflict(prev,event)
                raise ValueError('duplicate confirmed trade')
            ledger[identity]=event
        ext=index.get(k)
        if (not ext or h['dataset_revision']!=pins[k] or
            (b['kind']=='snapshot' and b['source_depth']!=ext['source_depth']) or run!=h['run'] or h['ordinal']<=last or h['elapsed_ns']<clock or
            h['session']['master_revision']!=ext['master'] or h['session']['calendar_revision']!=ext['calendar'] or
            h['session']['trading_date']!=ext['trading_date']):raise ValueError('unbound event')
        if h['session']['phase']!='continuous' and b['kind']!='gap':
            raise ValueError('non-continuous Dhan event')
        last,clock=h['ordinal'],h['elapsed_ns']
        stream=(*k,h['channel'])
        if h['received_ns']<receipts.get(stream,0) and not (stream in gaps and h['epoch']>gaps[stream][1]):
            raise ValueError('receipt regression')
        receipts[stream]=h['received_ns']
        domains.observe(h,b,stream,stream in gaps and b['kind']=='snapshot' and h['epoch']>gaps[stream][1])
        prior=epochs.get(stream,h['epoch'])
        if h['epoch']<prior or (h['epoch']>prior and stream not in gaps):
            raise ValueError('epoch discontinuity')
        epochs[stream]=h['epoch']
        pin=tuple(h[f] for f in ('source','dataset_revision','adapter_revision','time_basis'))
        if provenance.setdefault(stream,pin)!=pin:raise ValueError('changed stream provenance')
        if b['kind']=='gap':
            if b['phase']=='open':
                if h['epoch']!=prior or stream in gaps or b['next_good'] is not None:raise ValueError('gap open')
                if (stream,b['id']) in ids or b['last_good']!=(streams[stream]['header']['ordinal'] if streams.get(stream) else None):
                    raise ValueError('gap identity')
                ids.add((stream,b['id']))
                barriers[k]=last
                gaps[stream]=(b,h['epoch'])
            else:
                old,epoch=gaps.pop(stream,(None,None))
                if (not old or any(b[f]!=old[f] for f in ('id','reason','first_missing','last_missing','missing_count','last_good'))
                    or stream[2]!='book' or not streams.get(stream) or streams[stream]['body']['kind']!='snapshot'
                    or streams[stream]['header']['epoch']!=h['epoch'] or h['epoch']<=epoch or b['next_good']!=streams[stream]['header']['ordinal']):
                    raise ValueError('gap closure needs verified baseline')
        else:
            if stream in gaps and (b['kind']!='snapshot' or h['epoch']<=gaps[stream][1]):
                raise ValueError('event inside unresolved gap')
            if stream in gaps and streams.get(stream) and streams[stream]['header']['epoch']>gaps[stream][1]:
                raise ValueError('baseline awaiting gap closure')
            if b['kind']=='trade' and b['is_estimated']:
                if (any(ledger.get(b[f])!=[list(k),h['epoch']] for f in ('from_ordinal','to_ordinal'))
                    or b['from_ordinal']<=barriers.get(k,0) or any(s[:2]==k for s in gaps)):
                    raise ValueError('untrusted estimate interval')
            ledger[last]=(k,h['epoch'])
            streams[stream]=event
        yield event
    if any(stream in streams and streams[stream]['header']['epoch']>epoch for stream,(_,epoch) in gaps.items()):
        raise ValueError('unclosed recovery baseline')
    if run is None or domains.resets:raise ValueError('empty bundle or unused resets')

def flatten(instruments,events):
    data={k:[] for k in tables}
    for item,ext in instruments:
        data['instruments'].append(item)
        data['extensions'].append(ext)
    for e in events:
        h=e['header']
        b=e['body'].copy()
        kind=b.pop('kind')
        if kind in ('snapshot','delta'):
            book=b.pop('book' if kind=='snapshot' else 'edits')
            b.update(model=book['model'],row_count=len(book['rows']))
            for i,edit in enumerate(book['rows']):
                row=edit if kind=='snapshot' else edit['row']
                data['levels'].append(dict(run=h['run'],ordinal=h['ordinal'],row_index=i,
                    orders=None,order_id=None,priority=None,op=edit.get('op'))|row)
        data['events'].append(dict.fromkeys(payloads)|h|dict(kind=kind)|{kind:b})
    return data

def digest(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

def chunks(rows,size):
    batch=[]
    levels=0
    for event in rows:
        body=event['body']
        batch.append(event)
        levels+=len((body.get('book') or body.get('edits') or {}).get('rows',()))
        if len(batch)>=size or levels>=16384:
            yield batch
            batch=[]
            levels=0
    if batch:yield batch


def write_bundle(root,instruments,events,*,save_depth=20,policy=None,verify=True):
    root=Path(root)
    if root.exists():raise FileExistsError(root)
    if save_depth not in (20,200):raise ValueError('retention')
    policy={} if policy is None else json.loads(json.dumps(policy))
    with TemporaryDirectory(dir=root.parent) as tmp:
        folder=Path(tmp)/'v2'
        folder.mkdir()
        manifest={'version':2,'files':{},'policy':policy}
        with ExitStack() as stack:
            writers={k:stack.enter_context(pq.ParquetWriter(folder/(k+'.parquet'),schema,
                    version='2.6',compression='zstd')) for k,schema in tables.items()}
            def publish(data):
                for k,rows in data.items():
                    if rows:writers[k].write_table(pa.Table.from_pylist(rows,schema=tables[k]))
            publish(flatten(instruments,[]))
            def batches():
                for batch in chunks(unique_events(events),4096):
                    if any(e['body']['kind']=='snapshot' and e['body']['depth_per_side']>save_depth for e in batch):
                        raise ValueError('explicit retention required')
                    yield from batch
                    publish(flatten([],batch))
            validate(instruments,batches(),policy=policy)
        for k in tables:manifest['files'][k]=digest(folder/(k+'.parquet'))
        if verify:
            restored,iterator=open_bundle(folder,manifest)
            if restored!=instruments:raise ValueError('instrument mismatch')
            # Check exact reconstruction without a second Rust process. No partial publication.
            if isinstance(events,(list,tuple)):
                if any(a!=b for a,b in zip_longest(iterator,unique_events(events))):raise ValueError('bundle mismatch')
            else:validate(restored,iterator,policy=policy)
        folder.rename(root)
    return manifest


def open_bundle(root,manifest):
    """Internal rows are untrusted until the complete validation pass succeeds."""
    data={}
    if manifest.get('version')!=2 or set(manifest['files'])!=set(tables):raise ValueError('version')
    def rows(p,schema,size):
        with pq.ParquetFile(p) as reader:
            if not reader.schema_arrow.equals(schema):raise ValueError('column types')
            for batch in reader.iter_batches(batch_size=size,use_threads=False):
                yield from batch.to_pylist()
    for k,schema in tables.items():
        p=Path(root)/(k+'.parquet')
        if p.is_symlink() or digest(p)!=manifest['files'][k]:raise ValueError('changed table')
        data[k]=rows(p,schema,8192 if k=='levels' else 256)
    instruments=list(zip(data['instruments'],data['extensions'],strict=True))
    return instruments,reconstruct(data)


def reconstruct(data):
    levels=iter(data['levels'])
    for row in data['events']:
        h=row.copy()
        kind=h.pop('kind')
        parts={k:h.pop(k) for k in payloads}
        if [k for k,v in parts.items() if v is not None]!=[kind]:raise ValueError('payload')
        b=dict(parts[kind],kind=kind)
        if kind in ('snapshot','delta'):
            model=b.pop('model')
            rows=[]
            for i in range(b.pop('row_count')):
                r=next(levels,None)
                if r is None or (r['run'],r['ordinal'],r['row_index'])!=(h['run'],h['ordinal'],i):
                    raise ValueError('missing or reordered row')
                keys=['side','px_ticks','qty']+(['orders'] if model=='MBP' else ['order_id','priority'])
                if ((kind=='snapshot' and r['op'] is not None) or
                    any(r[f] is not None for f in ('orders','order_id','priority') if f not in keys)):
                    raise ValueError('unexpected row fields')
                entry={k:r[k] for k in keys}
                rows.append(entry if kind=='snapshot' else dict(row=entry,op=r['op']))
            b['book' if kind=='snapshot' else 'edits']=dict(model=model,rows=rows)
        yield dict(header=h,body=b)
    if next(levels,None) is not None:raise ValueError('orphan row')


def read_bundle(root,manifest,*,verify_only=False):
    instruments,rows=open_bundle(root,manifest)
    events=rows if verify_only else list(rows)
    validate(instruments,events,policy=manifest.get('policy',{}))
    if not verify_only:return instruments,events
