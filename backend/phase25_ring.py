"""Bounded per-projection distribution. Cursors refer to published books only.
Client objects have one event-loop owner. Ring publication and reads are thread-safe.
"""
from collections import deque
from dataclasses import dataclass
from threading import Lock
from phase24_codec import Decoder, Encoder


def number(n, minimum=0):
    if type(n) is not int or not minimum <= n < 2**64:
        raise ValueError('unsigned stream ordinal')
    return n


@dataclass(frozen=True, slots=True)
class Stream:
    stream: str
    market: str
    epoch: int
    revision: str
    generation: int
    tick: str

    def __post_init__(self):
        for field in (self.stream,self.market,self.revision,self.tick):
            if type(field) is not str or not field.isascii() or not 0<len(field)<=128:
                raise ValueError('invalid identity')
        number(self.epoch)
        number(self.generation)
        Decoder(self.tick)


@dataclass(frozen=True, slots=True)
class Frame:
    stream: Stream
    seq: int
    base: int
    stamp: int
    kind: str
    payload: bytes
    provenance: 'Provenance | None' = None


@dataclass(frozen=True, slots=True)
class Provenance:
    """Exact source positions when this projection has them.

    ``source_seq`` is intentionally nullable. A null source sequence means the
    source did not establish one. It never means zero.
    """
    archive_ordinal: int
    book_subindex: int
    wire_subindex: int | None
    source_seq: int | None

    def __post_init__(self):
        number(self.archive_ordinal, 1)
        number(self.book_subindex)
        for value in (self.wire_subindex, self.source_seq):
            if value is not None:
                number(value)


class ResyncRequired(Exception):
    """Client-only loss. Ranges are inclusive and belong to this stream only."""
    def __init__(self, reason, ranges=()):
        super().__init__(reason)
        self.ranges=tuple(ranges)


def capacity_limit(n):
    if number(n,1)>8192:raise ValueError('ring capacity')
    return n


class Ring:
    def __init__(self, stream,capacity=256):
        if type(stream) is not Stream:raise ValueError('identity')
        self.stream=stream
        self._frames=deque(maxlen=capacity_limit(capacity))
        self._lock=Lock()
        self._seed=Encoder(stream.tick)
        self._latest=None

    def publish(self,book,*,provenance=None):
        if type(book) is not dict or book.get('market')!=self.stream.market:
            raise ValueError('cross-stream publication')
        if provenance is not None and type(provenance) is not Provenance:
            raise ValueError('invalid provenance')
        with self._lock:
            seq=number(self._latest.seq+1 if self._latest else 1)
            # Each delta references the canonical key of its predecessor.
            # Snapshot readers can join mid-chain without copying codec internals.
            next_seed=Encoder(self.stream.tick)
            _,key=next_seed.encode(book)
            stamp=book['observed_at']
            if self._latest and stamp<self._latest.stamp:raise ValueError('clock regression')
            kind,data=self._seed.encode(book)
            frame=Frame(self.stream,seq,seq-1,stamp,kind,data,provenance)
            self._latest=Frame(self.stream,seq,0,stamp,'key',key,provenance)
            self._seed=next_seed
            self._frames.append(frame)
            return frame

    def snapshot(self):
        with self._lock:
            if not self._latest:raise ResyncRequired('no snapshot')
            return self._latest

    def after(self,cursor):
        number(cursor)
        with self._lock:
            if cursor>(self._latest.seq if self._latest else 0):raise ValueError('future cursor')
            if self._frames and cursor+1<self._frames[0].seq:
                raise ResyncRequired('BackpressureDrop',[(cursor+1,self._frames[0].seq-1)])
            return tuple(f for f in self._frames if f.seq>cursor)


class Client:
    def __init__(self,stream,capacity=256,max_bytes=4<<20):
        if number(max_bytes,1)>4<<20:raise ValueError('client budget')
        self.max_bytes=max_bytes
        self.queued_bytes=0
        if type(stream) is not Stream:raise ValueError('identity')
        self.stream=stream
        self.capacity=capacity_limit(capacity)
        self.cursor=self.floor=0
        self._pending={}
        self._decoder=Decoder(stream.tick)
        self.syncing=False
        self.book=None
        self._stamp=None

    def resync(self):
        self.syncing=True
        self.book=None
        self._decoder.reset()

    def _fail(self,reason,floor=0,ranges=()):
        self.resync()
        self.floor=max(self.floor,floor,max(self._pending,default=0))
        self._pending.clear()
        self.queued_bytes=0
        raise ResyncRequired(reason,ranges)

    def _validate(self,f):
        if type(f) is not Frame or f.stream!=self.stream:
            self._fail('wrong stream')
        try:
            number(f.seq,1)
            number(f.base)
            number(f.stamp)
            if (type(f.payload) is not bytes or not 12<=len(f.payload)<=6812
                    or f.kind not in ('key','delta')):raise ValueError()
        except ValueError:self._fail('invalid frame')

    def _apply(self,f):
        if self._stamp is not None and f.stamp<self._stamp:self._fail('clock regression',f.seq)
        try:
            book=self._decoder.apply(f.kind,f.payload,self.stream.market,f.stamp)
            if f.kind=='delta':
                _,key=Encoder(self.stream.tick).encode(book)
                self._decoder.apply('key',key,self.stream.market,f.stamp)
        except ValueError:self._fail('invalid codec chain',f.seq)
        self.cursor=f.seq
        self._stamp=f.stamp
        self.book=book
        return book

    def receive(self,f):
        self._validate(f)
        if f.seq<=max(self.cursor,self.floor):return None
        if f.base!=f.seq-1:self._fail('bad base',f.seq)
        if f.seq in self._pending:
            if self._pending[f.seq]!=f:self._fail('conflicting duplicate',f.seq)
            return None
        if self.syncing or f.base!=self.cursor:
            missed=not self.syncing
            self.resync()
            # Charge the payload plus a conservative fixed allowance for
            # framing, references and the pending dictionary entry.
            charge=len(f.payload)+512
            if len(self._pending)>=self.capacity or self.queued_bytes+charge>self.max_bytes:
                ranges=[]
                for seq in sorted([*self._pending,f.seq]):
                    if ranges and ranges[-1][1]+1==seq:ranges[-1]=(ranges[-1][0],seq)
                    else:ranges.append((seq,seq))
                self._fail('BackpressureDrop',f.seq,ranges)
            self.queued_bytes+=charge
            self._pending[f.seq]=f
            if missed:raise ResyncRequired('missing predecessor')
            return None
        return self._apply(f)

    def join(self,snapshot):
        self._validate(snapshot)
        if (snapshot.kind!='key' or snapshot.base!=0
                or snapshot.seq<max(self.cursor,self.floor)):
            self._fail('invalid or stale snapshot')
        self.resync()
        self._apply(snapshot)
        for seq in sorted(self._pending):
            if seq<=self.cursor:continue
            f=self._pending[seq]
            if f.base!=self.cursor:self._fail('missing first or intermediate delta',seq)
            self._apply(f)
        self._pending.clear()
        self.queued_bytes=0
        self.syncing=False
        return self.book
