"""Offline Dhan VenueAdapter. One instance per endpoint and subscription epoch.

The caller owns admission, gap journaling and persistence. A bad stack is atomic:
no partial output, and no side can survive its rejection. This adapter emits
snapshots only. The tail of a short side cannot establish any level deletions.
"""
from struct import Struct

from phase1_binary import Decoder, FULL_PACKET, decode_full_packet, SEGMENTS
from phase1_packets import HEADER, SIDE_CODES

_FULL_HEADER = Struct("<BHBI")
_CLOSE = Struct("<BHBIH")


class Disconnect(ValueError):
    def __init__(self, code=None):
        self.code = code
        super().__init__("provider disconnect")


class VenueAdapter:
    def __init__(self, subscriptions, *, pair_ns=5_000_000_000):
        self._decoders = {}
        self._pending = {}
        self._last = None
        self.level = None
        self.pair_ns = pair_ns
        for segment, sid, level, tick in subscriptions:
            decoder = Decoder(segment, sid, level, tick, pair_ns=pair_ns)
            key = (SEGMENTS[segment], int(sid))
            if key in self._decoders or self.level not in (None, level):
                raise ValueError("duplicate subscription or mixed endpoints")
            self._decoders[key] = decoder
            self.level = level
        if not self._decoders:
            raise ValueError("empty subscription")

    @property
    def pending(self):
        return tuple(self._decoders[key].market for key in self._pending)

    def reset(self):
        for decoder in self._decoders.values():
            decoder.reset()
        self._pending.clear()
        self._last = None

    def expire(self, receipt_ns):
        """Optional idle tick. A gap owner can use the same clock as feed()."""
        if (type(receipt_ns) is not int or not 0 < receipt_ns < 2**63 or
                (self._last is not None and receipt_ns < self._last)):
            self.reset()
            raise ValueError("invalid or regressing receipt")
        self._last = receipt_ns
        # Entries are inserted in receipt order and never updated in place.
        if self._pending and receipt_ns - next(iter(self._pending.values()))[0] > self.pair_ns:
            self.reset()
            raise ValueError("stale unmatched side")

    def _split(self, data):
        offset = 0
        while offset < len(data):
            remaining = len(data) - offset
            # A valid FullDepth length is 12 + 16n and never starts with 50.
            if data[offset] == 50:
                if remaining < _CLOSE.size:
                    raise Disconnect()
                _, size, _, _, code = _CLOSE.unpack_from(data, offset)
                raise Disconnect(code if size == _CLOSE.size else None)
            if self.level == 5:
                if remaining < _FULL_HEADER.size:
                    raise ValueError("partial full header")
                kind, size, seg, sid = _FULL_HEADER.unpack_from(data, offset)
                if kind != 8 or size != FULL_PACKET.size or size > remaining:
                    raise ValueError("invalid full frame")
            else:
                if remaining < HEADER.size:
                    raise ValueError("partial depth header")
                size, kind, seg, sid, tail = HEADER.unpack_from(data, offset)
                if kind == 50:
                    # The normal depth tail is not a proven provider sequence.
                    # Support synthetic close reasons, otherwise keep it unknown.
                    raise Disconnect(tail if size == HEADER.size and 805 <= tail <= 809 else None)
                if kind not in SIDE_CODES or not HEADER.size < size <= remaining:
                    raise ValueError("invalid depth frame")
            key = (seg, sid)
            yield key, kind, data[offset:offset + size]
            offset += size

    def check_control(self,data):
        # Inspect framed headers before sequence deduplication. Control packets
        # need not carry the sequence of a data envelope.
        for _ in self._split(data):
            pass

    def feed(self, data, receipt_ns):
        frames = iter(())
        try:
            if type(data) is not bytes or not 0 < len(data) <= 1_048_576:
                raise ValueError("invalid envelope")
            frames = self._split(data)
            self.expire(receipt_ns)
            complete = []
            for index, (key, kind, packet) in enumerate(frames):
                if key not in self._decoders:raise ValueError("unrequested frame")
                decoder = self._decoders[key]
                books = decoder.feed(packet, receipt_ns)
                if not books:
                    self._pending[key] = (receipt_ns, packet)
                    continue
                bid_ns = ask_ns = receipt_ns
                full = None
                if self.level == 5:
                    full = decode_full_packet(packet)
                    # A zero LTP means no usable print. Never fabricate a trade.
                    if full["price"] != 0:
                        decoder._price(full["price"])
                else:
                    previous_ns, first = self._pending.pop(key)
                    if kind == 41:
                        ask_ns = previous_ns
                    else:
                        bid_ns = previous_ns
                    packet = first + packet
                complete.append(dict(book=books[0], packet=packet, bid_ns=bid_ns,
                                     ask_ns=ask_ns, subindex=index, level=self.level, full=full))
            return complete
        except ValueError:
            self.reset()
            # A late pair or rejected book must not mask a server close (e.g.
            # 805). Inspect only remaining declared boundaries, never scan raw
            # payloads for magic bytes. A broken header ends the iterator.
            for _ in frames:
                pass
            raise
