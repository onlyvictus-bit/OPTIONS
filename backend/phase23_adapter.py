"""Single-owner offline Dhan slot. No network, secrets or wall-clock reads.

Inputs are an admitted Plan, a revision-checked Master, a dated calendar and
caller-owned output sinks. Replay transport events in original receipt order.
"""
from collections import OrderedDict, deque
from datetime import datetime, timezone
from decimal import Decimal
import hashlib
import json
from phase1_batch import BurstRecorder
from phase1_master import session_at, IST
from phase1_packets import HEADER
from phase23_slots import Link, batches, NS
from phase3_contract import binding as contract_binding
from phase23_wire import VenueAdapter, Disconnect

def instant(ns):
    return datetime.fromtimestamp(ns//NS,timezone.utc)

class Archive(BurstRecorder):
    """Commit a validated pair atomically, retaining separate receipt clocks."""
    def boundary(self,reason,now,fields):
        if self.failure or self.stop.is_set():
            raise RuntimeError('unavailable archive')
        with self.db:
            if self.db.execute('select count(*) from pending').fetchone()[0]>=4096:
                raise BufferError('boundary backlog')
            self.epoch+=1
            self.db.execute('update state set epoch=?',(self.epoch,))
            self._put(reason,now,None,json.dumps(fields,sort_keys=True).encode('ascii'))
        self.wake.set()

    def save(self,row):
        data=row['packet']
        # A connection sequence is not an instrument sequence.
        if row['level']==5 or row['bid_ns']==row['ask_ns']:
            return self.append(data,row['book']['observed_at'])
        n,kind,*_=HEADER.unpack_from(data)
        a,b=row['bid_ns'],row['ask_ns']
        if kind==51:a,b=b,a
        return self.append_batch([(data[:n],a,None),(data[n:],b,None)])

class Slot:
    """One adapter per planned socket. Optional verified contiguous envelope IDs.

    A sequence domain must identify one unbroken counter across both connections
    to deduplicate overlap. A new domain starts a new baseline. Never pass the
    depth header tail as an envelope ID.
    """
    def __init__(self,allocation,index,master,calendar,*,archives=None,pair_ns=250_000_000,
                 warmup=2,heartbeat_ns=40*NS,warn_ns=1800*NS):
        if type(index)!=int or not 0<=index<len(allocation.slots):raise ValueError('unallocated slot')
        self.requests=allocation.slots[index]
        self.subscriptions=batches(self.requests)
        self.master=master
        packed=json.dumps(calendar,sort_keys=True,allow_nan=False).encode()
        self.calendar=json.loads(packed)
        self.revision=hashlib.sha256(packed).hexdigest()
        self.rows={r.segment+':'+r.sid: master.lookup(r.segment,r.sid) for r in self.requests}
        self.contracts={k:contract_binding(v,self.requests[0].level,self.revision) for k,v in self.rows.items()}
        self.link=Link(self.requests[0].level,warmup=warmup,heartbeat_ns=heartbeat_ns,warn_ns=warn_ns)
        self.wire=VenueAdapter([(r.segment,r.sid,r.level,str(self.rows[r.segment+':'+r.sid]['tick_size']))
                                for r in self.requests],pair_ns=pair_ns)
        self.archives=dict(archives or {})
        for k,w in self.archives.items():
            d=w.retention.decoder
            if k not in self.rows or (d.market,d.level,d.step)!=(k,self.link.level,self.rows[k]['tick_size']):
                raise ValueError('wrong archive binding')
            pin=w.folder/'adapter.json'
            binding=dict(master=master.revision,calendar=self.revision,day=master.trading_date,
                         basis='receipt',qty_unit='unknown',adapter='phase23-v1')
            if pin.exists():
                if json.loads(pin.read_text())!=binding:raise ValueError('changed archive revisions')
            else:
                if w.epoch!=1:raise ValueError('unbound previous archive')
                with pin.open('x') as f:json.dump(binding,f,sort_keys=True)
        self.audit=deque(maxlen=512)
        for request,reason in allocation.blocked:
            self.audit.append(dict(kind='blocked',key=request.key,reason=reason,pinned=request.pinned))
        if index in allocation.rotated:self.audit.append(dict(kind='rotation',index=index))
        self.domain=self.last=None
        self.seen=OrderedDict()
        self.previous={}
        self.phases=None
        self.ordinal=0
        self.generation=0
        self._last_book={}
        self._minute=None
        self._windows={}
        if index in allocation.rotated:
            # Defer the durable change marker until a receipt clock exists.
            self._rotation=True
        else:self._rotation=False

    def _gap(self,reason,now,**fields):
        self.wire.reset()
        self.previous.clear()
        self._last_book.clear()
        self.generation+=1
        for k in self.rows:self.link.observe(k,False)
        self.audit.append(dict(kind='gap',reason=reason,received_ns=now,epoch=self.link.epoch,**fields))
        try:
            for archive in self.archives.values():archive.boundary(reason,now,fields)
        except Exception:
            self.link.stop()
            raise

    def connect(self,now,expiry,*,domain=None):
        if domain is not None and (type(domain)!=str or not 0<len(domain)<=100):
            raise ValueError('sequence domain')
        if self.link.active:raise ValueError('already active')
        actions=self.link.connect(now,expiry)
        if self.link.active:
            if self._rotation:
                self._gap('rotation',now)
                self._rotation=False
            if domain!=self.domain:
                self.last=None
                self.seen.clear()
            self.domain=domain
            self.phases=self._minute=None
            self.wire.reset()
            self.previous.clear()
        self.audit.append(dict(at=now,actions=actions,epoch=self.link.epoch))
        return actions

    def stop(self,now):
        try:
            self.tick(now)
            if self.wire.pending:self._gap('incomplete_pair',now)
        finally:
            self.link.stop()
            self.wire.reset()
            self.previous.clear()

    def disconnect(self,now,code=0):
        active=self.link.active
        actions=self.link.disconnect(now,code)
        if active:self._gap(self.link.state.lower() if self.link.state!='RETRY' else 'disconnect',now,code=code)
        return actions

    def tick(self,now,*,ping=False):
        active=self.link.active
        actions=self.link.ping(now) if ping else self.link.tick(now)
        if actions:self.audit.append(dict(at=now,actions=actions))
        if active and not self.link.active:
            self._gap(next((a for a in actions if a!='renew_required'),'disconnect'),now)
        if self.link.active:
            minute=now//(60*NS)
            if minute!=self._minute:
                try:
                    windows={k:session_at(instant(now),v['exchange_segment'],self.calendar,v['expiry'])
                             for k,v in self.rows.items()}
                except ValueError:
                    self._gap('invalid_calendar',now)
                    raise
                phases=tuple((w['trading_date'],w['phase']) for w in windows.values())
                if self.phases is not None and phases!=self.phases:self._gap('session_change',now)
                self.phases,self._minute,self._windows=phases,minute,windows
            try:self.wire.expire(now)
            except ValueError:self._gap('incomplete_pair',now)
        return actions

    def health(self,key,now,*,fresh_ns=None):
        """Caller supplies an observed cadence only if the endpoint guarantees it."""
        if key not in self.rows:raise KeyError(key)
        if fresh_ns is not None and (type(fresh_ns)!=int or fresh_ns<=0):raise ValueError('cadence')
        actions=self.tick(now)
        phase=self._windows.get(key,{})
        last=self._last_book.get(key)
        age=None if last is None else now-last
        if not self.link.active:reason=self.link.state
        elif phase.get('trading_date')!=self.master.trading_date:reason='master_date'
        elif not phase.get('continuous'):reason=phase.get('phase','unknown')
        elif last is None:reason='awaiting_book'
        elif fresh_ns is not None and age>fresh_ns:
            reason='stale'
            self._gap('stale',now)
        elif not self.link.ready(key):reason='warmup'
        else:reason=None
        writer=self.archives.get(key)
        storage=writer.health() if hasattr(writer,'health') else None
        if storage and not storage['alert_ready']:reason=reason or 'not_durable'
        return dict(state=self.link.state,epoch=self.link.epoch,phase=phase.get('phase'),storage=storage,
                    age_ns=age,observed_now=age==0,alert_ready=reason is None,reason=reason,actions=actions)

    def _sequence(self,data,seq,now):
        if self.domain is None:
            if seq is None:return True
            self._gap('unverified_sequence',now)
            raise ValueError('unknown sequence scope')
        if type(seq)!=int or not 0<=seq<2**64:
            self._gap('invalid_sequence',now)
            raise ValueError('missing sequence')
        fingerprint=hashlib.sha256(data).digest()
        if self.last is not None:
            if seq<=self.last:
                if self.seen.get(seq)==fingerprint:
                    self.audit.append(dict(kind='duplicate',seq=seq))
                    return False
                self._gap('sequence_conflict',now)
                raise ValueError('regression or conflicting overlap')
            if seq>self.last+1:self._gap('sequence_gap',now,first=self.last+1,last=seq-1,count=seq-self.last-1)
        self.last=seq
        self.seen[seq]=fingerprint
        if len(self.seen)>512:self.seen.popitem(last=False)
        return True

    def _trade(self,k,row,now):
        full=row['full']
        if not full:return None
        previous=self.previous.get(k)
        t=full['time']
        meta=self.rows[k]
        if (not t or not full['price'] or full['volume']<0 or t>now//NS or
            not session_at(instant(t*NS),meta['exchange_segment'],self.calendar,meta['expiry'])['continuous'] or
            instant(t*NS).astimezone(IST).date().isoformat()!=self.master.trading_date):
            self.previous.pop(k,None)
            return None
        if previous and (t<previous[0] or full['volume']<previous[1]):
            self.audit.append(dict(kind='suppressed',market=k,at=now,reason='trade_regression'))
            self.previous.pop(k,None)
            return None
        px=round(Decimal(str(full['price']))/meta['tick_size'])
        self.previous[k]=(t,full['volume'],px,self.ordinal)
        if not previous or full['volume']<=previous[1]:return None
        return dict(kind='trade',is_estimated=True,px_ticks=px,qty=full['volume']-previous[1],
                    aggressor='buy' if px>previous[2] else 'sell' if px<previous[2] else 'unknown',
                    from_ordinal=previous[3],to_ordinal=self.ordinal,ltp_time_s=t,qty_unit='unknown')

    def feed(self,data,now,*,seq=None,cas=False,recover=False):
        # Provider stop instructions take precedence over timeout, auction
        # isolation and replay overlap at the same instant.
        if type(data)==bytes and 0<len(data)<=1048576:
            try:self.wire.check_control(data)
            except Disconnect as e:
                self.disconnect(now,e.code or 0)
                raise
            except ValueError:
                # A separate auction feed can have a different binary layout.
                if cas is not True:
                    self.tick(now)
                    if self.link.active:self._gap('invalid_packet',now)
                    raise
        self.tick(now)
        if not self.link.active:raise ValueError('inactive feed')
        if cas is not False:
            self._gap('auction_isolated',now)
            if cas is not True:raise ValueError('invalid channel')
            return []
        if type(data)!=bytes or not 0<len(data)<=1048576:
            self._gap('invalid_packet',now)
            raise ValueError('invalid envelope')
        if not self._sequence(data,seq,now):return []
        if recover:
            if cas or self.wire.pending:raise ValueError('recovery needs a fresh envelope')
            self.wire.reset()
        try:rows=self.wire.feed(data,now)
        except Disconnect as e:
            self.disconnect(now,e.code or 0)
            raise
        except ValueError:
            self._gap('invalid_packet',now)
            raise
        if recover and (len(rows)!=1 or self.wire.pending):
            self.wire.reset()
            raise ValueError('one fresh book required')
        output=[]
        for row in rows:
            k=row['book']['market']
            w=self._windows[k]
            if not w['continuous'] or w['trading_date']!=self.master.trading_date:
                self.audit.append(dict(kind='suppressed',market=k,phase=w['phase'],at=now,
                                       reason='session' if w['trading_date']==self.master.trading_date else 'master_date'))
                continue
            self.ordinal+=1
            try:
                if recover:
                    saved=self.archives[k].recover(row)
                    self.link.observe(k,False)
                    self.previous.pop(k,None)
                    self.generation+=1
                    self.audit.append(dict(kind='recovered',market=k,at=now))
                else:
                    saved=self.archives[k].save(row) if k in self.archives else None
            except Exception:
                if not recover:self.link.stop()
                self.wire.reset()
                self.audit.append(dict(kind='gap',reason='storage_failure',received_ns=now))
                raise
            trade=self._trade(k,row,now)
            self._last_book[k]=now
            ready=self.link.observe(k)
            writer=self.archives.get(k)
            storage=writer.health() if hasattr(writer,'health') else None
            reason=None if ready else 'warmup'
            if storage and not storage['alert_ready']:
                ready=False
                reason='not_durable'
            output.append(dict(row,contract=dict(self.contracts[k]),session=dict(w),epoch=self.link.epoch,generation=self.generation,storage=storage,
                ordinal=self.ordinal,source_seq=seq,sequence_scope='connection' if self.domain else 'unknown',
                saved_ordinal=saved,master_revision=self.master.revision,calendar_revision=self.revision,
                alert_ready=ready,suppressed=reason,trade=trade))
        return output
