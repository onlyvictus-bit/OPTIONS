"""Phase 2.4 asynchronous offline source journal for validated Phase 2.3 rows.

save() returns a *provisional* local sequence, not a durable acknowledgement.
Only flush() or health()['durable'] establishes the committed SQLite prefix.
One thread owns SQLite. The original writer seals that prefix as Zstd Parquet.
CHECK: python -B -m unittest discover -s work -p test_phase24_journal.py -v
EXPECT: OK
"""
from collections import deque
from pathlib import Path
from threading import Condition, Event, Thread, get_ident
import json
import math
import shutil
import time

from phase23_adapter import Archive
from phase1_packets import HEADER
from phase1_raw import MAX_BYTES, valid

MiB = 1 << 20
CONTROL = 256 << 10    # admission reserve, not a guarantee against external ENOSPC
OVERHEAD = 512         # conservative per-input allowance beyond retained packet bytes


class _Store(Archive):
    """Retain the original WAL, lock, commit, seal and restart semantics."""

    def __init__(self, owner, *args, **kwargs):
        self.owner = owner
        self.index_ident = None
        self.recovery = None
        super().__init__(*args, **kwargs)

    def _index(self):
        self.index_ident = get_ident()
        try:
            super()._index()
        finally:
            self.index_ident = None

    @property
    def reserve(self):
        # The old indexer checks this before each segment. Stop optional work
        # without blocking the journal when the volume reaches the warning.
        if self.index_ident == get_ident() and self.owner._pressure()[0]:
            raise OSError('optional index suspended under disk pressure')
        return self._reserve

    @reserve.setter
    def reserve(self, value):
        self._reserve = value

    def _put(self, kind, ns, seq, data):
        if kind == 'unclean_restart':
            tail, = self.db.execute('select tail from state').fetchone()
            self.recovery = dict(last_durable=tail, first=tail+1, last=None,
                                 count=None, scope='connection_local', unknown=True)
            data = json.dumps(self.recovery, sort_keys=True).encode('ascii')
        # Keep a control reserve for gaps and the close marker. If even this
        # fails the existing active flag forces unknown-loss recovery.
        normal = self.reserve
        try:
            if kind != 'packet':
                self.reserve = self.owner.reserve
            return super()._put(kind, ns, seq, data)
        finally:
            self.reserve = normal


class Journal:
    """A single input stream. Recover explicitly with a fresh validated book.

    The byte budget counts outstanding wire payloads, in-flight groups and
    unsealed SQLite payloads including per-entry allowances. It is not RSS.
    The disk guard also considers volume-wide usage and an absolute reserve.
    """

    def __init__(self, folder, identity, *, save_depth=20, reserve=2*1024*MiB,
                 incremental=True, batch=128, max_bytes=64*MiB, max_age=10.,
                 emergency_timeout=.25, usage=shutil.disk_usage):
        if (type(max_bytes) is not int or max_bytes < 1024 or
                type(reserve) is not int or reserve < 0 or
                type(batch) is not int or not 1 <= batch <= 1024 or
                any(type(v) not in (int, float) or not math.isfinite(v) or v <= 0
                    for v in (max_age, emergency_timeout))):
            raise ValueError('journal budget')
        self.folder = Path(folder).absolute()
        self.reserve, self._usage = reserve, usage
        self.max_bytes, self.max_age = max_bytes, max_age
        self._timeout = emergency_timeout
        self._cv = Condition()
        self._ready = Event()
        self._closed = self._closing = False
        self._queue = deque()
        self._ram = self._pending = self._pending_count = 0
        self._staged = deque()
        self._oldest = None
        self._warning = False
        self._last_input_ns = 0
        self._trigger = self._loss = self._error = None
        self._emergency = self._episode_flush = 0
        self._offset = self._drain_attempts = 0
        self._request = self._last_loss = None
        self._recoveries = 0
        self._loss_sealed=False
        self._durable = self._submitted = self.epoch = 0
        self.index_failure = self.recovery = None
        self._worker = Thread(target=self._run, name='offline-depth-journal', daemon=True,
                              args=(identity, save_depth, incremental, batch))
        self._worker.start()
        self._ready.wait()
        if self._error:
            raise self._error

    def _pressure(self, extra=0):
        usage = self._usage(self.folder)
        if not 0 <= usage.free <= usage.total or usage.total <= 0:
            raise OSError('invalid disk capacity')
        free = usage.free - extra
        stop = free * 100 <= usage.total * 5 or free < self.reserve + CONTROL
        return stop or free * 100 <= usage.total * 15, stop

    def health(self):
        with self._cv:
            age = 0. if self._oldest is None else time.monotonic() - self._oldest
            used = self._ram + self._pending
            provisional = self._durable < self._submitted
            recording = not (self._closing or self._trigger or self._error or age > self.max_age)
            state = ('FAILED' if self._error else 'STOPPED' if self._trigger else
                     'CLOSED' if self._closed else 'DRAINING' if self._closing else
                     'ALARM' if age > self.max_age or used*100 >= self.max_bytes*85 else
                     'WARN' if self._warning or used*100 >= self.max_bytes*70 else 'OK')
            return dict(state=state, recording=recording, durable=self._durable,
                        submitted=self._submitted, provisional=provisional,
                        alert_ready=recording and not provisional,
                        queued_bytes=used, ram_bytes=self._ram, staging_bytes=self._pending,
                        max_bytes=self.max_bytes, age_seconds=age,
                        optional_work=not self._warning and recording,
                        emergency_flushes=self._emergency, reason=self._trigger,
                        drain_attempts=self._drain_attempts, recoveries=self._recoveries,
                        last_loss=dict(self._last_loss) if self._last_loss else None,
                        loss=dict(self._loss) if self._loss else None, recovery=self.recovery)

    def _stop(self, reason):
        if self._trigger is None:
            self._trigger = reason
        self._cv.notify_all()

    def _admit(self, item, size, count):
        with self._cv:
            if self._closing or self._closed:
                raise RuntimeError('journal closed')
            if self._request is not None:
                raise BufferError('serialize input while recovering')
            now = time.monotonic()
            self._last_input_ns=max(self._last_input_ns,item[1] if isinstance(item[0],str) else item[-1][1])
            self._submitted += count
            if not self._trigger:
                if self._ram + self._pending + size > self.max_bytes:
                    self._stop('journal_full')
                elif self._oldest is not None and now-self._oldest > self.max_age:
                    self._stop('journal_age')
            if self._trigger:
                if self._loss:
                    self._loss.update(first=self._durable+1,last=self._submitted, count=self._submitted-self._durable)
                return None
            self._ram += size
            self._queue.append((now, self._submitted, size, item))
            if self._oldest is None:
                self._oldest = now
            self._cv.notify()
            return self._submitted

    def _packets(self, row):
        # Copy only immutable packet references and scalar timestamps. Never
        # retain a decoded book or call a filesystem function in ingestion.
        data, a, b = row['packet'], row['bid_ns'], row['ask_ns']
        if (type(data) is not bytes or not 0 < len(data) <= MAX_BYTES or
                not valid(a) or not valid(b) or row['book']['observed_at'] != max(a,b) or
                row['level'] != self.retention.decoder.level):
            raise ValueError('invalid adapter submission')
        if a == b:
            packets = ((data, a, None),)
        else:
            if row['level'] == 5 or len(data) < HEADER.size:
                raise ValueError('invalid pair')
            n, kind, *_ = HEADER.unpack_from(data)
            if not HEADER.size < n < len(data) or kind not in (41,51):
                raise ValueError('invalid side')
            if kind == 51:
                a, b = b, a
            if a > b:
                raise ValueError('receipt order')
            packets = ((data[:n], a, None), (data[n:], b, None))
        return packets

    def save(self,row):
        packets=self._packets(row)
        return self._admit(packets, len(row['packet'])+OVERHEAD*len(packets), len(packets))

    def recover(self,row,timeout=10):
        """Control-plane call by the sole producer. No automatic restart.
        Timeout applies to admission. An active transaction has a definitive outcome.
        """
        packets=self._packets(row)
        if len(row['packet'])+OVERHEAD*len(packets)>self.max_bytes:
            raise ValueError('fresh book exceeds budget')
        from phase1_binary import Decoder
        d=self.retention.decoder
        books=Decoder(d.segment,d.sid,d.level,str(d.step)).feed(row['packet'],row['book']['observed_at'])
        if books!=[row['book']]:raise ValueError('fresh complete book required')
        req=dict(packets=packets,done=False,started=False)
        with self._cv:
            if self._closing or self._closed or not self._loss or self._request:
                raise RuntimeError('no recoverable gap')
            if packets[0][1]<=self._last_input_ns:raise ValueError("stale recovery book")
            self._last_input_ns=packets[-1][1]
            self._request=req
            self._cv.notify_all()
            if not self._cv.wait_for(lambda:req['started'] or req['done'] or self._closed,timeout):
                self._request=None
                raise TimeoutError('recovery not started')
            self._cv.wait_for(lambda:req['done'] or self._closed)
            if 'error' in req:raise req['error']
            if 'result' not in req:raise RuntimeError('recovery failed')
            return req['result']

    def boundary(self, reason, now, fields):
        if (not isinstance(reason,str) or not reason.isidentifier() or len(reason)>64 or
                reason=='packet' or not valid(now) or type(fields) is not dict):
            raise ValueError('invalid boundary')
        raw = json.dumps(fields, sort_keys=True, allow_nan=False)
        if len(raw)>16384:
            raise ValueError('boundary too large')
        return self._admit((reason, now, raw), len(raw)+OVERHEAD, 1)

    def flush(self, timeout=30):
        deadline = time.monotonic()+timeout
        with self._cv:
            generation=self._recoveries
            target = self._submitted
            self._cv.notify_all()
            while self._durable < target:
                if self._loss or self._error or self._closed:
                    raise RuntimeError('journal interrupted') from self._error
                left = deadline-time.monotonic()
                if left <= 0:
                    raise TimeoutError('journal flush')
                self._cv.wait(left)
            if generation!=self._recoveries:raise RuntimeError('flush crossed a gap')
            return self._durable

    def _refresh(self, db):
        count, size, first = db.execute(
            'select count(*),coalesce(sum(length(payload)),0),min(seq_no) from pending'
        ).fetchone()
        with self._cv:
            self._pending_count = count
            self._pending = size + OVERHEAD*count
            while self._staged and (first is None or self._staged[0][0] < first):
                self._staged.popleft()
            self._oldest = (self._staged[0][1] if self._staged else
                            self._queue[0][0] if self._queue else None)

    def _emergency_flush(self,store):
        # One deadline for both SQLite admission and sealing. Never start
        # another transaction past the deadline or retry a failed write.
        if self._episode_flush:return
        self._episode_flush=True
        self._emergency+=1
        until=time.monotonic()+self._timeout
        store.wake.set()
        while time.monotonic()<until and not store.failure:
            self._refresh(store.db)
            with self._cv:
                waiting=bool(self._queue)
            if waiting and self._trigger!='disk_reserve' and self._pending_count<4094:
                self._drain_attempts+=1
                if self._commit(store,emergency=True):
                    store.wake.set()
                    continue
            if not self._pending_count:break
            time.sleep(.002)

    def _commit(self, store, emergency=False):
        with self._cv:
            group = []
            packets = []
            charged = 0
            for queued in self._queue:
                item = queued[3]
                if isinstance(item[0], str):
                    if not group:
                        group.append(queued)
                    break
                if len(packets)+len(item)>min(128,4094-self._pending_count) or charged+queued[2]>8*MiB:
                    break
                group.append(queued)
                packets.extend(item)
                charged += queued[2]
        if not group:
            with self._cv:self._stop('journal_full')
            return False
        self._warning, stop = self._pressure(charged)
        if stop:
            with self._cv:self._stop('disk_reserve')
            return False
        if self._pending_count + max(1,len(packets)) > 4094:
            with self._cv:self._stop('journal_full')
            return False
        stamp, seq = group[0][0], group[-1][1]
        if packets:
            if store.append_batch(packets)+self._offset != seq:
                raise RuntimeError('journal ordinal mismatch')
        else:
            reason, now, raw = group[0][3]
            store.boundary(reason, now, json.loads(raw))
            self.epoch = store.epoch
        with self._cv:
            self._durable = seq
            self._staged.append((seq-self._offset,stamp))
            for _,_,size,_ in group:
                # Transfer the charge atomically. A later DB refresh accounts
                # for projection and any rows already sealed by the worker.
                self._pending += size
                self._ram -= size
                self._queue.popleft()
            self._cv.notify_all()
        return True

    def _drain(self, store):
        while True:
            if store.failure:
                raise RuntimeError('seal failure') from store.failure
            self._refresh(store.db)
            with self._cv:
                if self._oldest is not None and time.monotonic()-self._oldest>self.max_age:
                    self._stop('journal_age')
                if self._trigger in ('journal_full','journal_age'):
                    break
                if not self._queue:
                    if self._closing:return
                    self._cv.wait(min(.1,self.max_age/4))
                    continue
            if not self._commit(store):
                break
        self._emergency_flush(store)
        # Age pressure may clear without a single lost submission.
        with self._cv:
            if (self._trigger=='journal_age' and not self._queue and not self._pending_count
                    and self._submitted==self._durable):
                self._trigger=None
                self._episode_flush=False

    def _resume(self,store,packets,opening,stamp):
        if self._pressure(sum(len(x[0]) for x in packets))[0]:
            raise OSError('storage not healthy')
        if store.failure:
            # Only retry an I/O failure. An invariant or checksum failure needs repair.
            if not isinstance(store.failure,OSError):raise RuntimeError('unsafe seal restart') from store.failure
            store.thread.join(self._timeout)
            if store.thread.is_alive() or store.stop.is_set():raise OSError('sealer unavailable')
            prior=store.failure
            worker=Thread(target=store._seal,daemon=True)
            store.failure=None
            try:worker.start()
            except Exception:
                store.failure=prior
                raise
            store.thread=worker
        if not self._gap_written:
            self._open_gap(store,opening,stamp)
        store.wake.set()
        until=time.monotonic()+self._timeout
        while True:
            self._refresh(store.db)
            if not self._pending_count:break
            if store.failure or time.monotonic()>=until:raise OSError('seal backlog')
            time.sleep(.002)
        if store.db.execute('pragma quick_check').fetchone()!=('ok',):
            raise OSError('journal integrity')
        tail,active,end=store.db.execute('select tail,active,(select max(last) from segments) from state').fetchone()
        if active!=1 or tail!=end:raise OSError('unsealed gap')
        from phase1_raw import digest
        day,rev=store.db.execute('select day,revision from segments where last=?',(tail,)).fetchone()
        if digest(store.folder/day/(rev+'.parquet'))!=rev:raise OSError('gap checksum')
        # The first new book and loss closure must commit together.
        prior=store.epoch
        try:
            with store.db:
                store.db.execute('begin immediate')
                store.epoch+=1
                store.db.execute('update state set epoch=?',(store.epoch,))
                store._put('storage_gap_close',packets[0][1],None,json.dumps(self._loss,sort_keys=True).encode())
                for data,ns,seq in packets:
                    physical=store._put('packet',ns,seq,data)
        except Exception:
            store.epoch=prior
            raise
        store.wake.set()
        with self._cv:
            self.epoch=store.epoch
            self._last_loss=self._loss
            self._error=self._trigger=self._loss=None
            self._episode_flush=self._warning=self._loss_sealed=False
            self._recoveries+=1
            self._submitted=max(self._submitted+len(packets),physical)
            self._durable=self._submitted
            self._offset=self._durable-physical
            self._pending=sum(len(x[0])+OVERHEAD for x in packets)+OVERHEAD+len(json.dumps(self._last_loss))
            self._oldest=time.monotonic()
            self._staged.append((physical,self._oldest))
            return self._durable

    def _open_gap(self,store,opening,stamp):
        epoch=store.epoch
        try:store.boundary('storage_gap_open',stamp,opening)
        except Exception:
            store.epoch=epoch
            raise
        self._gap_written=True

    def _report(self, store):
        with self._cv:
            self._queue.clear()
            self._ram=0
            self._loss=dict(reason=self._trigger, scope='submission', last_durable=self._durable,
                            first=self._durable+1, last=self._submitted,
                            count=self._submitted-self._durable)
            if not self._loss['count']:self._loss.update(first=None,last=None)
            opening=dict(self._loss, last=None, count=None)
            stamp=self._last_input_ns or time.time_ns()
            self._gap_written=False
            self._cv.notify_all()
        try:self._open_gap(store,opening,stamp)
        except Exception as exc:
            # Keep the lock and active flag. Recovery must persist the opening
            # before it can commit a matching closure, even after ENOSPC.
            self._error=exc
        while True:
            with self._cv:
                self._cv.wait_for(lambda:self._closing or self._request is not None)
                req=self._request
                if req is None:
                    closing=dict(self._loss)
                    break
                req['started']=True
                self._cv.notify_all()
            try:
                req['result']=self._resume(store,req['packets'],opening,stamp)
            except Exception as exc:
                req['error']=exc
            finally:
                with self._cv:
                    req['done']=True
                    self._request=None
                    self._cv.notify_all()
            if 'result' in req:return
        if not self._gap_written:raise RuntimeError('open marker not durable') from self._error
        store.boundary('storage_gap_close', self._last_input_ns or stamp, closing)
        self._loss_sealed=True

    def _run(self, identity, depth, incremental, batch):
        store = None
        try:
            self.folder.mkdir(parents=True,exist_ok=True)
            self._warning, stop = self._pressure()
            if stop:raise OSError('disk reserve at startup')
            store = _Store(self, self.folder, identity, save_depth=depth,
                           reserve=self.reserve+CONTROL, batch=batch,
                           incremental=incremental and not self._warning)
            self.retention = store.retention
            self.epoch = store.epoch
            self.recovery = store.recovery
            self._durable = self._submitted = store.db.execute('select tail from state').fetchone()[0]
            self._refresh(store.db)
            self._ready.set()
            while True:
                try:
                    self._drain(store)
                except Exception as exc:
                    self._error=exc
                    with self._cv:self._stop('write_error')
                if self._trigger:self._report(store)
                if self._closing and (self._trigger or not self._queue):break
        except Exception as exc:
            self._error=exc
            with self._cv:self._stop('write_error')
        finally:
            if store is not None:
                try:
                    if self._error and not self._loss_sealed:
                        store.failure = self._error
                    store.close()
                except Exception as exc:
                    self._error=exc
                self.index_failure=store.index_failure
            with self._cv:
                self._pending=self._pending_count=0
                self._oldest=None
                self._closed=True
                self._cv.notify_all()
            self._ready.set()

    def close(self, timeout=60):
        with self._cv:
            self._closing=True
            self._cv.notify_all()
        self._worker.join(timeout)
        if self._worker.is_alive():
            raise TimeoutError('journal drain')
        if self._error:
            raise RuntimeError('journal failed') from self._error

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()
