"""Phase 1 passive ORB sampler. No provider socket, credentials, selection or control calls."""
import hashlib,math,json, time, heapq, os, shutil, uuid, datetime as dt
from pathlib import Path
from decimal import Decimal
from orb20 import IST, ORIGIN, valid_instrument, whole
from websockets.sync.client import connect

ROOT=Path(__file__).resolve().parent/'phase1-capture'
def istday(ms):
    return dt.datetime.fromtimestamp(ms/1000,IST).date().isoformat()

def health(session,heartbeat_ok,age_ms,periodic=False,limit=5000,auth_seconds=None):
    if heartbeat_ok is not True:return 'DISCONNECTED'
    if type(limit) is not int or not 2000<=limit<=5000:return 'UNKNOWN'
    if auth_seconds is not None and (type(auth_seconds) not in (float,int) or not math.isfinite(auth_seconds)):return 'AUTH_UNKNOWN'
    if auth_seconds is not None and auth_seconds<=0:return 'AUTH_LOST'
    if session!='CONTINUOUS':return session if session in ('CLOSED','PRE_OPEN','CLOSING_AUCTION','POST_CLOSE','HOLIDAY','EXPIRED','BREAK') else 'UNKNOWN'
    if type(age_ms) not in (int,float) or not math.isfinite(age_ms) or age_ms<0:return 'UNKNOWN'
    if age_ms>limit:return 'STALE' if periodic else 'NO_CHANGE_OBSERVED'
    if auth_seconds is None:return 'AUTH_UNKNOWN'
    return 'HEALTHY'

class Watermark:
    """One stream and epoch. Compare receipt time when exchange book time is absent."""
    def __init__(self,grace_ms=250,capacity=512):
        self.grace=grace_ms
        self.capacity=capacity
        self.cut=-1
        self.pending=[]
        self.n=0
    def add(self,ms,item):
        if ms<=self.cut:raise ValueError('late')
        if len(self.pending)>=self.capacity:raise ValueError('overflow')
        self.n+=1
        heapq.heappush(self.pending,(ms,self.n,item))
        return self.advance(ms-self.grace)
    def advance(self,limit):
        self.cut=max(self.cut,limit)
        ready=[]
        while self.pending and self.pending[0][0]<=self.cut:
            ready.append(heapq.heappop(self.pending)[2])
        return ready
    def asof(self,requested):
        return min(self.cut,requested)

def ticks(p,step):
    if type(p) not in (int,float) or not 0<p<2**53:raise ValueError('price')
    x=Decimal(str(p))/Decimal(str(step))
    q=round(x)
    if not 0<q<2**63 or abs(x-q)>Decimal('.001'):raise ValueError('off_grid')
    return q

def canonical(msg,now_ms,*,check_age=True):
    d=msg['frame']['map']['data']
    i=d['instrument']
    if not valid_instrument(i) or d['source']!='orb' or not whole(msg['seq']):raise ValueError('identity')
    step=i['tick_size']
    ms=d['timestamp']
    if not whole(ms) or ms>9223372036854 or ms>now_ms or (check_age and now_ms-ms>15000):raise ValueError('time')
    depth=d['level']
    if not whole(depth) or not 1<=depth<=4096:raise ValueError('depth')
    def levels(name,sign):
        rows=d['depth'][name]
        if not isinstance(rows,list) or not 0<len(rows)<=depth:raise ValueError('length')
        out=[]
        for r in rows:
            px=ticks(r['price'],step)
            qty=r['quantity']
            count=r.get('orders')
            if not whole(qty) or qty==0 or (count is not None and (not whole(count) or count>=2**32)):raise ValueError('quantity')
            if out and (px-out[-1][0])*sign<=0:raise ValueError('sort')
            out.append((px,qty,count))
        return out
    bids,asks=levels('buy',-1),levels('sell',1)
    if bids[0][0]>=asks[0][0]:raise ValueError('crossed')
    meta={k:i.get(k) for k in ('exchange_segment','security_id','symbol','tick_size','lot_size','expiry','strike','side')}
    if meta['expiry'] and meta['expiry']<istday(ms):raise ValueError('expired')
    if not whole(d.get('epoch',0)) or not whole(d['last_trade_ms']) or not whole(d['volume']):raise ValueError('metadata')
    if d['last_trade_ms']>9223372036854:raise ValueError('trade_time')
    return dict(kind='snapshot',source='relay',model='MBP',instrument=meta,depth=depth,
        relay_seq=msg['seq'],epoch=d.get('epoch',0),exchange_ts_ns=None,ingest_ts_ns=ms*1000000,
        trade_ts_ns=d['last_trade_ms']*1000000,volume=d['volume'],trading_date=istday(ms),
        bids=bids,asks=asks,order_counts=all(r[2] is not None for r in bids+asks),
        sampled=True,replay_eligible=False,gap_before=bool(d.get('gapBefore')))

class Sampler:
    def __init__(self,emit):
        self.emit=emit
        self.seq=0
        self.duplicates=0
        self.generation=0
        self.auth='UNKNOWN'
        self.auth_lost=False
        self.health_state='UNKNOWN'
        self.ttl=None
        self.rejected=0
        self.key=None
        self.last=None
        self.committed=-1
        self.issue=None
        self.w=Watermark()
        self.gap('history_begins_here')
    def write(self,row):
        if row['kind']=='snapshot':
            ms=row['ingest_ts_ns']//1000000
            if ms<self.committed:raise RuntimeError('non-monotone journal write')
            self.committed=ms
            row=dict(row,watermark_ns=row['ingest_ts_ns'],generation=self.generation)
        self.seq+=1
        self.emit(dict(row,seq_no=self.seq,schema_revision=1,rejected_rows_count=self.rejected))
    def flush(self):
        for row in self.w.advance(2**63-1):self.write(row)
        self.w=Watermark()
    def gap(self,reason):
        if self.issue==reason:return
        self.flush()
        self.issue=reason
        self.write(dict(kind='gap',reason=reason,last_stream=self.key,generation=self.generation))
        if reason=='disconnected':
            self.last=self.key=None
            if self.auth in ('VALID','RENEW_DUE'):self.auth_lost=True
            self.health_state='DISCONNECTED'
            self.ttl=None
            self.auth='UNKNOWN'
    def receive(self,msg,now):
        # Optional, nonsecret telemetry from the owner. No access token is read here.
        if isinstance(msg,dict):
            expiry=msg.get('auth_expires_ms')
            self.ttl=(expiry-now)/1000 if whole(expiry) else None
            auth=('UNKNOWN' if self.ttl is None else 'EXPIRED' if self.ttl<=0
                  else 'RENEW_DUE' if self.ttl<=300 else 'VALID')
            trusted=auth in ('VALID','RENEW_DUE')
            if auth=='EXPIRED' or (auth=='UNKNOWN' and self.auth in ('VALID','RENEW_DUE')):
                if not self.auth_lost:self.gap('auth_lost')
                self.auth_lost=True
            self.auth=auth
            if self.auth_lost:
                if not trusted:
                    self.health_state='AUTH_LOST'
                    return
                self.gap('reauthenticated')
                self.auth_lost=False
            if msg.get('heartbeat_ok') is False:
                self.gap('disconnected')
                return
        if isinstance(msg,dict) and 'frame' not in msg:
            self.health_state='UNAVAILABLE'
            self.gap('relay_unavailable')
            return
        try:
            if msg['status']!='ORB':raise ValueError('source')
            row=canonical(msg,now,check_age=False)
            age=now-row['ingest_ts_ns']//1000000
            # Never include receipt-age health or reference annotations in replay identity.
            source=dict(row)
            source['ltp']=msg['frame']['map']['data'].get('ltp')
            source['oi']=msg['frame']['map']['data'].get('oi')
            same=self.key==(row['instrument'],row['trading_date'],row['depth'],row['epoch'])
            if same and self.last and row['relay_seq']==self.last[0]:
                if self.prior_row!=source:raise ValueError('conflicting_duplicate')
                self.duplicates+=1
                if age>15000:
                    self.health_state='STALE'
                    self.gap('stale_receipt')
                elif not self.issue:
                    self.health_state=health(self.phase,True,age,auth_seconds=self.ttl)
                return
            if age>15000:raise ValueError('stale_receipt')
            if hasattr(self.emit,'annotate'):self.emit.annotate(row,now)
            revision=(row.get('master_revision'),row.get('calendar_revision'))
            phase=row.get('session','UNKNOWN')
            self.health_state=health(phase,True,now-row['ingest_ts_ns']//1000000,auth_seconds=self.ttl)
            row.update(health=self.health_state,auth=self.auth,alerts_enabled=False,
                suppression_reason=self.health_state if self.health_state!='HEALTHY' else 'SAMPLED_ONLY')
            key=(row['instrument'],row['trading_date'],row['depth'],row['epoch'])
            ms=row['ingest_ts_ns']//1000000
            if key!=self.key:
                if self.key is not None:self.gap('stream_change')
                self.committed=-1
                self.generation+=1
                self.key=key
                self.last=None
            if self.last:
                seq,prior=self.last
                if row['relay_seq']<seq:raise ValueError('relay_regression')
                if ms//60000<prior//60000:raise ValueError('clock_step')
                if ms<self.committed or ms<=self.w.cut:raise ValueError('late')
                if row['relay_seq']>seq+1 or row['gap_before']:self.gap('relay_gap')
                elif self.revision!=revision:self.gap('reference_change')
                elif phase!=self.phase:self.gap('session_change')
            # A gap flush can advance committed beyond the incoming observation.
            if ms<self.committed:raise ValueError('late')
            ready=self.w.add(ms,row)
            self.revision=revision
            self.phase=phase
            self.last=(row['relay_seq'],ms)
            self.prior_row=source
            self.issue=None
            for item in ready:self.write(item)
        except (ValueError,KeyError,TypeError,IndexError,OverflowError,AttributeError,ArithmeticError) as exc:
            self.health_state="STALE" if str(exc)=="stale_receipt" else "INVALID"
            self.rejected+=1
            self.gap('rejected')
            self.write(dict(kind='quarantine',reason=str(exc) if type(exc) is ValueError and str(exc) in
                {'late','stale_receipt','master conflict','clock_step','relay_regression','conflicting_duplicate','overflow','crossed','off_grid'} else 'invalid'))

class Journal:
    def __init__(self,folder,*,save_depth=20):
        from phase2_depth import limit
        self.save_depth=limit(save_depth)
        from phase1_provision import Provisioner
        self.provider=Provisioner(folder)
        self.folder=folder
        folder.mkdir(exist_ok=True,parents=True)
        self.run=uuid.uuid4().hex
        self.bytes=sum(f.stat().st_size for f in folder.glob('*.jsonl'))
    def annotate(self,row,now):
        from phase1_master import load_master,session_at
        i=row['instrument']
        day=row['trading_date']
        if any((self.folder/base/day).exists() for base in ('inbox','reference')):
            state=self.provider.resolve(row['ingest_ts_ns']//1000000,i)
            if state['metadata_status'] in ('INVALID','MISMATCH'):raise ValueError('master conflict')
            row.update(state,session=state['phase'],continuous_eligible=state['continuous'] and
                       state['metadata_status']=='MATCHED',alerts_enabled=False)
            return
        cal=self.folder/'calendar.json'
        cfg=json.loads(cal.read_text(encoding='utf-8-sig')) if cal.exists() else {}
        phase=session_at(dt.datetime.fromtimestamp(row['ingest_ts_ns']/1e9,IST),i['exchange_segment'],cfg,i.get('expiry'))
        row.update(utc_date=phase['utc_date'],calendar_revision=hashlib.sha256(json.dumps(cfg,sort_keys=True).encode()).hexdigest() if cfg else None,session=phase['phase'],initial_balance=phase['initial_balance'],master_revision=None,
                   alerts_enabled=False,auth='unknown',continuous_eligible=False)
        path=self.folder/'masters'
        if (path/day/'manifest.json').exists():
            if getattr(self,'day',None)!=day:
                self.master=load_master(path,day)
                self.day=day
            rec=self.master.lookup(i['exchange_segment'],i['security_id'])
            if rec['tick_size']!=Decimal(str(i['tick_size'])) or rec['lot_size']!=i['lot_size'] or rec['expiry']!=i['expiry']:
                raise ValueError('master conflict')
            if 'side' in rec and (i['side']!=rec['side'] or Decimal(str(i['strike']))!=rec['strike']):
                raise ValueError('option conflict')
            row.update(master_revision=self.master.revision,continuous_eligible=phase['continuous'])
        row['health']=health(phase['phase'],True,now-row['ingest_ts_ns']//1000000)
    def __call__(self,row):
        from phase2_depth import sample
        row=sample(row,self.save_depth)
        day=row.get('trading_date',istday(time.time_ns()//1000000))
        data=(json.dumps(dict(row,run=self.run,recorded_ns=time.time_ns()),allow_nan=False,separators=(',',':'))+'\n').encode()
        if self.bytes+len(data)>512*1024**2 or shutil.disk_usage(self.folder).free<2*1024**3:
            raise RuntimeError('capture budget exhausted')
        with (self.folder/(day+'-'+self.run+'.jsonl')).open('ab') as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        self.bytes+=len(data)

def main():
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('--save-depth',type=int,choices=(20,200),default=20)
    args=parser.parse_args()
    ROOT.mkdir(exist_ok=True,parents=True)
    import msvcrt
    with (ROOT/'observer.lock').open('a+b') as lock:
        msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        journal=Journal(ROOT,save_depth=args.save_depth)
        obs=Sampler(journal)
        delay=1
        while not (ROOT/'stop').exists():
            try:
                with connect('ws://127.0.0.1:18108/stream',origin=ORIGIN,proxy=None,open_timeout=4,
                             max_size=2**20,close_timeout=2) as ws:
                    while not (ROOT/'stop').exists():
                        try:
                            raw=ws.recv(timeout=0.4 if obs.w.pending else 15)
                        except TimeoutError:
                            if not obs.w.pending:raise
                            obs.flush()
                            continue
                        obs.receive(json.loads(raw),time.time_ns()//1000000)
                        delay=1
                        tmp=ROOT/'status.tmp'
                        tmp.write_text(json.dumps(dict(pid=os.getpid(),run=journal.run,seen_ns=time.time_ns(),
                            state=obs.issue or 'relay_sampled',seq=obs.seq,rejected=obs.rejected,bytes=journal.bytes,
                            duplicates=obs.duplicates,auth=obs.auth,auth_seconds=obs.ttl,health=obs.health_state,
                            renewal_requested=obs.auth=="RENEW_DUE",alerts_enabled=False)))
                        tmp.replace(ROOT/'status.json')
            except (TimeoutError,ConnectionError,ValueError,WebSocketException):
                obs.gap('disconnected')
                (ROOT/'status.json').write_text(json.dumps(dict(pid=os.getpid(),state='disconnected',alerts_enabled=False)))
                time.sleep(delay)
                delay=min(30,delay*2)
        obs.gap('stopped')
        if obs.last is not None or obs.generation:
            from phase1_store import publish
            publish(ROOT,journal.run)

if __name__=='__main__':
    from websockets.exceptions import WebSocketException
    main()

