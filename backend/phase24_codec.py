"""Lossless derived book index, version 1. No broker access.

An envelope supplies market, observed_at and ordinal. The little-endian body
contains a CRC chain followed by sorted fixed-width edits. Negative ticks are
bids, positive ticks are asks. Quantity zero removes a *visible* price, never
proof of cancellation. Preserve the decimal width of phase1 price strings.
The archive must reset the codec on a gap, partition or subscription change.
"""
from decimal import Decimal, InvalidOperation
from functools import lru_cache
from struct import Struct
from zlib import crc32


_HEADER = Struct('<4sII')  # version/kind, previous CRC, current CRC
_TIME = Struct('<Q')
_ROW = Struct('<qIIB')  # signed price ticks, raw size, orders, decimal places
_MAGIC = {'key': b'BK1K', 'delta': b'BK1D'}
_LIMIT = 200
_U32 = 2**32
_SCALE = 10**12


def _grid(tick):
    try:
        step = Decimal(str(tick))
    except InvalidOperation as exc:
        raise ValueError('tick') from exc
    if (not step.is_finite() or not 0 < step <= _SCALE
            or step.as_tuple().exponent < -12):
        raise ValueError('tick')
    num, den = step.as_integer_ratio()
    return num * _SCALE // den


@lru_cache(maxsize=16384)
def _ticks(grid, text):
    whole, point, fraction = text.partition('.')
    digits = whole + fraction
    if (not whole or len(whole) > 13 or len(fraction) > 12
            or (point and not fraction) or not digits.isascii()
            or not digits.isdigit() or (len(whole) > 1 and whole.startswith('0'))):
        raise ValueError('price representation')
    units = int(digits) * 10**(12 - len(fraction))
    ticks, remainder = divmod(units, grid)
    if remainder or units > _SCALE**2 or not 0 < ticks < 2**63:
        raise ValueError('off-grid price')
    return ticks, len(fraction)


@lru_cache(maxsize=16384)
def _price(grid, ticks, digits):
    if digits > 12 or not 0 < ticks < 2**63:
        raise ValueError('invalid price encoding')
    units = ticks * grid
    n, rem = divmod(units, 10**(12 - digits))
    if rem or units > _SCALE**2:
        raise ValueError('unrepresentable price')
    if not digits:
        return str(n)
    whole, fraction = divmod(n, 10**digits)
    return f'{whole}.{fraction:0{digits}d}'


def _snapshot(grid, book):
    rows = {}
    for name, sign in (('bids', -1), ('asks', 1)):
        side = book.get(name)
        if not isinstance(side, list) or not 0 < len(side) <= _LIMIT:
            raise ValueError('book width')
        previous = None
        for row in side:
            if not isinstance(row, dict) or len(row) != 3:
                raise ValueError('level')
            price, size, orders = row.get('price'), row.get('size'), row.get('orders')
            if (type(price) is not str or len(price) > 26
                    or type(size) is not str or not 0 < len(size) <= 10
                    or not size.isascii() or not size.isdigit() or size.startswith('0')
                    or type(orders) is not int or not 0 <= orders < _U32):
                raise ValueError('invalid level')
            qty = int(size)
            ticks, digits = _ticks(grid, price)
            key = sign * ticks
            if qty >= _U32 or (previous is not None and key <= previous):
                raise ValueError('oversized or unordered level')
            if previous is None:
                if sign < 0:
                    best_bid = ticks
                elif ticks <= best_bid:
                    raise ValueError('locked or crossed')
            rows[key] = (qty, orders, digits)
            previous = key
    return rows


class _Base:
    def __init__(self, tick):
        self.grid = _grid(tick)
        self.reset()

    def reset(self):
        self._rows = None
        self._market = self._stamp = self._crc = None

    def _seed(self, market, stamp, kind, base):
        if (type(market) is not str or not 0 < len(market) <= 128 or not market.isascii()
                or type(stamp) is not int or not 0 <= stamp < 2**63):
            raise ValueError('book identity')
        if self._market != market:
            if self._market is not None:
                raise ValueError('reset before changing market')
            self._stream = crc32(f'{self.grid}:{market}'.encode('ascii'))
        if self._stamp is not None and stamp < self._stamp:
            raise ValueError('regressing receipt')
        return crc32(_TIME.pack(stamp), crc32(_MAGIC[kind], self._stream ^ base))


class Encoder(_Base):
    def __init__(self, tick, *, interval_ns=60_000_000_000, churn=0.5, max_chain=1000):
        super().__init__(tick)
        if (type(interval_ns) is not int or interval_ns <= 0
                or type(max_chain) is not int or max_chain <= 0
                or type(churn) not in (int, float) or not 0 <= churn <= 1):
            raise ValueError('codec policy')
        self.interval_ns, self.churn, self.max_chain = interval_ns, churn, max_chain

    def encode(self, book):
        """A no-op delta still has a clock-bound header. Do not skip it."""
        try:
            if not isinstance(book, dict) or len(book) != 4:
                raise ValueError('book')
            market, stamp = book.get('market'), book.get('observed_at')
            if type(stamp) is not int:
                raise ValueError('receipt')
            rows = _snapshot(self.grid, book)
            kind, base, changes = 'key', 0, rows
            old = self._rows
            if (old is not None and self._chain < self.max_chain
                    and stamp - self._key_time < self.interval_ns):
                removed = old.keys() - rows.keys()
                edits = {k: value for k, value in rows.items() if old.get(k) != value}
                count = len(edits) + len(removed)
                # Each edit costs one full row. On equal byte cost, choose a key.
                if count < len(rows) and count <= self.churn * (len(rows) + len(removed)):
                    edits.update(dict.fromkeys(removed, (0, 0, 0)))
                    kind, base, changes = 'delta', self._crc, edits
            seed = self._seed(market, stamp, kind, base)
            body = b''.join(_ROW.pack(k, *changes[k]) for k in sorted(changes))
            checksum = crc32(body, seed)
            if kind == 'key':
                self._chain, self._key_time = 0, stamp
            else:
                self._chain += 1
            self._rows, self._market, self._stamp, self._crc = rows, market, stamp, checksum
            return kind, _HEADER.pack(_MAGIC[kind], base, checksum) + body
        except ValueError:
            self.reset()
            raise


class Decoder(_Base):
    def apply(self, kind, payload, market, stamp):
        """Return a fresh phase1 book. Corruption requires a fresh keyframe."""
        try:
            if (type(kind) is not str or kind not in _MAGIC or type(payload) is not bytes
                    or not _HEADER.size <= len(payload) <= _HEADER.size + 2*_LIMIT*_ROW.size
                    or (len(payload) - _HEADER.size) % _ROW.size):
                raise ValueError('invalid frame')
            magic, base, checksum = _HEADER.unpack_from(payload)
            if magic != _MAGIC[kind] or base != (0 if kind == 'key' else self._crc):
                raise ValueError('missing or mismatched base')
            body = memoryview(payload)[_HEADER.size:]
            if crc32(body, self._seed(market, stamp, kind, base)) != checksum:
                raise ValueError('checksum')
            rows = {} if kind == 'key' else self._rows.copy()
            prior = -(2**63)
            for k, qty, orders, digits in _ROW.iter_unpack(body):
                if not k or k <= prior:
                    raise ValueError('invalid edit order')
                prior = k
                if qty:
                    rows[k] = (qty, orders, digits)
                elif orders or digits or k not in rows:
                    raise ValueError('invalid delete')
                else:
                    del rows[k]
            bids, asks = [], []
            for k in sorted(rows):
                qty, orders, digits = rows[k]
                side = bids if k < 0 else asks
                if k < 0 and not bids:
                    best_bid = -k
                if k > 0 and not asks and bids and k <= best_bid:
                    raise ValueError('locked or crossed')
                side.append(dict(price=_price(self.grid, abs(k), digits), size=str(qty), orders=orders))
            if not bids or not asks or max(len(bids), len(asks)) > _LIMIT:
                raise ValueError('book width')
            self._rows, self._market, self._stamp, self._crc = rows, market, stamp, checksum
            return dict(market=market, observed_at=stamp, bids=bids, asks=asks)
        except ValueError:
            self.reset()
            raise
