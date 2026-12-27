"""Offline frames to DepthLens Book input. One instance per subscription epoch.

Persist the original bytes before calling feed. Receipt time identifies the second
side of a pair. It is neither trade time nor an exchange timestamp. On a gap call
reset and account for any incomplete side in the journal.
"""
from decimal import Decimal, InvalidOperation
import math
import struct

from phase1_packets import SEGMENTS, strict_frames, DepthBookAssembler
from recorder.app.dhan_feed import FULL_PACKET, decode_full_packet

_FLOAT = struct.Struct('<f')


class Decoder:
    def __init__(self, segment: str, sid: str, level: int, tick: str, *,
                 pair_ns: int = 5_000_000_000):
        if (not isinstance(segment,str) or segment not in SEGMENTS or
                not isinstance(sid,str) or not sid.isascii() or not sid.isdigit() or
                len(sid)>10 or sid.startswith('0') or int(sid)>=2**31 or
                type(level) is not int or level not in (5,20,200) or
                type(pair_ns) is not int or not 0 <= pair_ns <= 5_000_000_000):
            raise ValueError('subscription')
        try:
            step = Decimal(str(tick))
        except InvalidOperation as exc:
            raise ValueError('tick') from exc
        if (not step.is_finite() or not 0 < step <= 10**12 or
                step.as_tuple().exponent < -12):
            raise ValueError('tick')
        self.segment, self.sid, self.level = segment, sid, level
        self.market = segment+':'+sid
        self.step = step
        self.pair_ns = pair_ns
        self.reset()

    @property
    def pending(self) -> bool:
        return self._side is not None

    def reset(self):
        self._side = None
        self._time = None
        self._assembler = DepthBookAssembler()

    def _price(self, p):
        if not math.isfinite(p) or not 0 < p <= 10**12:
            raise ValueError('invalid price')
        steps = round(Decimal(str(p))/self.step)
        if not 0 < steps < 2**63:
            raise ValueError('tick range')
        exact = steps*self.step
        # Recover the unique tick whose binary encoding is the observed wire price.
        # Full packets carry float32 and FullDepth carries float64.
        target = float(exact)
        if self.level == 5:
            if (_FLOAT.unpack(_FLOAT.pack(target))[0] != p or
                    any(_FLOAT.unpack(_FLOAT.pack(float(exact + delta)))[0] == p
                        for delta in (self.step,-self.step))):
                raise ValueError('off-grid or ambiguous float32')
        elif abs(target-p) > math.ulp(p) or float(self.step) <= 2*math.ulp(p):
            raise ValueError('off-grid or ambiguous float64')
        return exact

    def _levels(self, levels, side):
        result = []
        previous = None
        padded = False
        for row in levels:
            price, qty, orders = row['price'],row['quantity'],row['orders']
            if price == qty == orders == 0:
                padded = True
                continue
            if padded or qty <= 0:
                raise ValueError('invalid depth')
            px = self._price(price)
            if previous is not None and (px >= previous if side=='bids' else px <= previous):
                raise ValueError('unordered depth')
            previous = px
            result.append(dict(price=format(px,'f'),size=str(qty),orders=orders))
        if not result:
            raise ValueError('empty depth')
        return result

    def _book(self, book, receipt):
        bids = self._levels(book['bids'],'bids')
        asks = self._levels(book['asks'],'asks')
        if Decimal(bids[0]['price']) >= Decimal(asks[0]['price']):
            raise ValueError('locked or crossed')
        return dict(market=self.market,observed_at=receipt,bids=bids,asks=asks)

    def _full(self, data, receipt):
        size = FULL_PACKET.size
        if len(data) % size:
            raise ValueError('partial full packet')
        for pos in range(0,len(data),size):
            if int.from_bytes(data[pos+1:pos+3],'little') != size:
                raise ValueError('full packet length')
            frame = decode_full_packet(data[pos:pos+size])
            if frame['segment_code'] != SEGMENTS[self.segment] or frame['security_id'] != self.sid:
                raise ValueError('unrequested frame')
            yield self._book(frame,receipt)

    def feed(self, data: bytes, receipt_ns: int) -> list[dict]:
        try:
            if (type(data) is not bytes or not 0 < len(data) <= 1048576 or
                    type(receipt_ns) is not int or not 0 <= receipt_ns < 2**63):
                raise ValueError('envelope')
            if self.level == 5:
                return list(self._full(data,receipt_ns))
            result = []
            for frame in strict_frames(data,self.level,self.segment,self.sid):
                if self.pending:
                    if frame['side'] == self._side:
                        raise ValueError('repeated unmatched side')
                    if not 0 <= receipt_ns - self._time <= self.pair_ns:
                        raise ValueError('stale or regressing side')
                # Remove trailing padding before the copied assembler sorts asks.
                # Validate even a single side before retaining it.
                frame['depth'] = [r for r in frame['depth'] if r['quantity']]
                for row in frame['depth']:
                    self._price(row['price'])
                book = self._assembler.ingest(frame,observed_at=receipt_ns//1_000_000_000)
                if book is None:
                    self._time, self._side = receipt_ns, frame['side']
                else:
                    self._time = self._side = None
                    result.append(self._book(book,receipt_ns))
            return result
        except ValueError:
            self.reset()
            raise
