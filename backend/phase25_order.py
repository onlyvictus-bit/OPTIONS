"""Single-subscription deterministic replay. Never consult the replay machine clock.

The caller archives the original rows and serializes each decision with its
source position. Only 'book' decisions advance the feature engine. A reset
invalidates dependent deltas until a new complete snapshot. Archive EOF is a
sealed-stream boundary; an open reader should use Order.push and Order.idle.
"""
from heapq import heappush, heappop


def integer(x, low=0):
    return type(x) is int and low <= x < 2**63


class Order:
    def __init__(self, *, basis='receipt', grace_ns=None, capacity=256,
                 max_future_ns=0, idle_ns=None):
        if basis not in ('receipt','sequence','exchange'):
            raise ValueError('unknown basis')
        if basis=='exchange' and grace_ns is None:
            raise ValueError('configure exchange grace from measured lateness')
        if not integer(capacity,1) or capacity>8192:
            raise ValueError('capacity')
        if not integer(max_future_ns) or (idle_ns is not None and not integer(idle_ns,1)):
            raise ValueError('clock limits')
        if grace_ns is not None and (not integer(grace_ns) or basis!='exchange'):
            raise ValueError('invalid grace')
        self.capacity,self.idle_ns,self.max_future_ns=capacity,idle_ns,max_future_ns
        self.basis,self.grace=basis,grace_ns or 0
        self.pending=[]
        self.high=self.watermark=self.available=self.last=self.cursor=None
        self.epoch=self.elapsed=self.market=None
        self.index=0
        self.closed=False
        self.need_key=True
        self.invalid_through=None

    def _emit(self,event,t,status,reason=None,reset=False):
        self.index+=1
        if reset:self.need_key=True
        if status=='book':
            if event['kind']=='delta' and self.need_key:
                status,reason='quarantine','snapshot_required'
            else:self.need_key=False
        return event,dict(index=self.index,basis=self.basis,watermark_ns=self.watermark,
            available_ns=self.available,event_ns=t,status=status,reason=reason,
            seq_no=event['seq_no'],subindex=event.get('subindex'),epoch=event.get('epoch'),
            receipt_ns=event.get('ingest_ts_ns'),reset=reset)

    def _release(self,watermark):
        if watermark is None:return []
        self.watermark=watermark if self.watermark is None else max(watermark,self.watermark)
        result=[]
        while self.pending and self.pending[0][0]<=self.watermark:
            t,pos,e=heappop(self.pending)
            if self.invalid_through is not None and pos<=self.invalid_through:
                result.append(self._emit(e,t,'quarantine','invalidated_by_reset'))
            else:
                result.append(self._emit(e,t,'book'))
        return result

    def idle(self,now):
        """Advance with a recorded clock tick, never a wall-time timer."""
        if self.closed or not integer(now,1) or self.available is not None and now<self.available:
            raise ValueError('idle clock')
        if self.idle_ns and self.last is not None and now-self.last>=self.idle_ns and self.pending:
            self.available=now
            return self._release(self.high)
        return []

    def close(self):
        self.closed=True
        return self._release(self.high)

    def push(self,e):
        if self.closed:raise ValueError('closed')
        kind=e['kind']
        if kind not in ('book','delta','gap','duplicate','partial','quarantine'):
            raise ValueError('event kind')
        if kind=='delta' and self.basis!='sequence':
            raise ValueError('deltas require verified sequence')
        if not integer(e['seq_no']) or not integer(e.get('subindex',0)):
            raise ValueError('ordinal')
        epoch=e.get('epoch')
        if epoch is not None and not integer(epoch):raise ValueError('epoch')
        if self.epoch is not None and epoch!=self.epoch and kind!='gap':
            raise ValueError('epoch change needs gap')
        market=e.get('book',{}).get('market')
        if market is not None and self.market is not None and market!=self.market:
            raise ValueError('one stream per market')
        if market is not None:self.market=market
        self.epoch=epoch
        ns=e.get('ingest_ts_ns')
        if ns is not None and not integer(ns,1):raise ValueError('receipt')
        if kind in ('book','delta') and ns is None:raise ValueError('missing receipt')
        out=[]
        if ns is not None:
            if self.available is None or ns>=self.available:
                out=self.idle(ns)
                self.available=ns
        if kind=='gap':
            out.extend(self._release(self.high))
            out.append(self._emit(e,None,'gap',e.get('reason'),True))
            self.invalid_through=self.high=self.watermark=self.cursor=self.last=self.elapsed=None
            return out
        if kind not in ('book','delta'):
            if kind=='quarantine':out.extend(self._release(self.high))
            out.append(self._emit(e,None,kind,e.get('reason'),kind=='quarantine'))
            return out
        t=e.get('exchange_ts_ns') if self.basis=='exchange' else ns
        def reject(reason):
            # No invalid event advances event time. A late snapshot is
            # excluded from finalized state. Never bridge a broken chain.
            # A late observation is behind the finalized horizon. More recent
            # full snapshots remain valid. Untrusted clocks invalidate the
            # entire pending prefix, including on idle and EOF release.
            if self.basis=='exchange' and reason!='late':
                self.invalid_through=self.cursor
            out.append(self._emit(e,t,'quarantine',reason,True))
            return out
        if self.basis=='receipt':
            pos=(e['seq_no'],e.get('subindex',0))
            if self.cursor is not None and pos<=self.cursor:return reject('ordinal_regression')
            self.cursor=pos
        elapsed=e.get('elapsed_ns')
        if elapsed is not None:
            if not integer(elapsed) or self.elapsed is not None and elapsed<self.elapsed:
                return reject('elapsed_regression')
            self.elapsed=elapsed
        if self.last is not None and ns<self.last:return reject('receipt_regression')
        self.last=ns
        if not integer(t,1):return reject('missing_exchange_time')
        if t>ns+self.max_future_ns:return reject('future')
        if self.basis=='sequence':
            seq=e.get('source_seq')
            if not integer(seq):return reject('unverified_sequence')
            sub=e.get('subindex',0)
            if self.cursor is not None:
                prev,part=self.cursor
                if (seq,sub) <= self.cursor:return reject('sequence_regression')
                if (seq,sub) not in ((prev+1,0),(prev,part+1)):
                    self.cursor=None
                    return reject('sequence_gap')
            self.cursor=(seq,sub)
        if self.basis!='exchange':
            self.high=self.watermark=t
            out.append(self._emit(e,t,'book'))
            return out
        pos=(e['seq_no'],e.get('subindex',0))
        if self.cursor is not None and pos<=self.cursor:return reject('ordinal_regression')
        self.cursor=pos
        if self.watermark is not None and t<=self.watermark:return reject('late')
        high=max(t,self.high or t)
        mark=max(0,high-self.grace)
        if len(self.pending)>=self.capacity and min(t,self.pending[0][0])>mark:
            return reject('reorder_overflow')
        self.high=high
        # Release eligible earlier observations before pushing, never
        # exceeding capacity even when the incoming event advances the clock.
        out.extend(self._release(mark))
        if t<=mark:out.append(self._emit(e,t,'book'))
        else:heappush(self.pending,(t,pos,e))
        return out


def ordered(events, **policy):
    clock=Order(**policy)
    for event in events:yield from clock.push(event)
    yield from clock.close()


def asof(decisions, event_ns, receipt_ns):
    """Last available snapshot within both cutoffs. Never bridge a reset."""
    if not integer(event_ns) or not integer(receipt_ns):raise ValueError('as-of cutoff')
    answer=None
    for event,d in decisions:
        if d['available_ns'] is not None and d['available_ns']>receipt_ns:break
        if d['reset'] and (d['status']=='quarantine' or (d['event_ns'] or d['available_ns'] or 0)<=event_ns):answer=None
        if d['status']=='book' and d['event_ns']<=min(event_ns,d['watermark_ns']):
            if event['kind']=='delta':raise ValueError('as-of needs materialized books')
            if d['receipt_ns']<=receipt_ns:answer=event
    return answer


def grace_sweep(events, candidates=(), max_samples=100000):
    """Observed nearest-rank p99.9, with alternative delays in nanoseconds."""
    if not integer(max_samples,1):raise ValueError('sample budget')
    peak=None
    values=[]
    for e in events:
        if e['kind']=='gap':
            peak=None
            continue
        t=e.get('exchange_ts_ns')
        if e['kind']!='book' or not integer(t,1) or not integer(e.get('ingest_ts_ns'),1) or t>e['ingest_ts_ns']:
            continue
        if len(values)>=max_samples:raise BufferError('measurement budget')
        values.append(None if peak is None else peak-t)
        peak=max(peak or t,t)
    samples=sorted(max(v,0) for v in values if v is not None)
    if not samples:return dict(samples=0,p999_ns=None,sweep=[])
    p=samples[(999*len(samples)-1)//1000]
    options=set(candidates)|{p,2*p,3*p}
    if any(not integer(v) for v in options):raise ValueError('candidate')
    return dict(samples=len(samples),p999_ns=p,sweep=[
        dict(grace_ns=g,late=sum(v is not None and v>=g for v in values))
        for g in sorted(options)])

