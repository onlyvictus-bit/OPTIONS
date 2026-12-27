"""Read-only historical order books from isolated, single-instrument recorder copies."""
import json
import math
import sqlite3
import sys
from collections import deque
from contextlib import closing
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

W = Path(__file__).resolve().parent
sys.path.insert(0, str(W / 'recorder'))
from app.dhan_daily import read_rows

IST = timezone(timedelta(hours=5, minutes=30))
SEGMENTS = {'NSE_EQ': 1, 'NSE_FNO': 2, 'NSE_CURRENCY': 3, 'BSE_EQ': 4,
            'MCX_COMM': 5, 'BSE_CURRENCY': 7, 'BSE_FNO': 8}
FIELDS = ('exchange_segment', 'security_id', 'symbol', 'tick_size', 'lot_size',
          'expiry', 'side', 'strike', 'instrument')


def whole(n):
    return type(n) is int and 0 <= n < 2**53


def positive(n):
    return type(n) in (float, int) and 0 < n < 2**53 and math.isfinite(n)


def metadata(raw):
    if not isinstance(raw, dict):
        raise ValueError('Missing archive metadata')
    meta = {k: raw[k] for k in FIELDS if k in raw}
    seg, sid, name = (meta.get(k) for k in FIELDS[:3])
    if not (isinstance(seg, str) and seg in SEGMENTS and isinstance(sid, str)
            and sid.isascii() and sid.isdigit() and sid.strip('0')
            and isinstance(name, str) and 0 < len(name.strip()) <= 80
            and positive(meta.get('tick_size')) and meta['tick_size'] >= 1e-8):
        raise ValueError('Invalid archive instrument')
    lot = meta.get('lot_size')
    if lot is not None and not (whole(lot) and lot):
        raise ValueError('Invalid lot size')
    if seg.endswith('_FNO') and (not lot or not meta.get('expiry')):
        raise ValueError('Incomplete derivative')
    if meta.get('expiry'):
        meta['expiry'] = date.fromisoformat(meta['expiry']).isoformat()
    if meta.get('side') or meta.get('strike'):
        if meta.get('side') not in ('CE', 'PE') or not positive(meta.get('strike')):
            raise ValueError('Invalid option')
    return meta


def envelope(row, meta):
    data = row['data']
    inst = row['instrument']
    if any(inst.get(k) != meta.get(k) for k in FIELDS):
        raise ValueError('Instrument mismatch')
    seg = meta['exchange_segment']
    code = data.get('exchange_segment', seg)
    if code != seg and not (whole(code) and code == SEGMENTS[seg]):
        raise ValueError('Segment mismatch')
    for k in FIELDS[1:]:
        if k in data and data[k] != meta.get(k):
            raise ValueError('Payload instrument mismatch')
    stamp = data['received_at_ms']
    stream = inst.get('stream_id')
    if not whole(stamp) or not stamp or stream is not None and not isinstance(stream, str):
        raise ValueError('Invalid observation')
    day = datetime.fromtimestamp(stamp / 1000, IST).date().isoformat()
    if meta.get('expiry') and meta['expiry'] < day:
        raise ValueError('Expired instrument')
    return data, stamp, (day, stream)


def clean_side(rows, direction, limit, tick):
    if not isinstance(rows, list) or not 0 < len(rows) <= limit:
        raise ValueError('Invalid depth')
    out = []
    padded = False
    for r in rows:
        p, q, n = r['price'], r['quantity'], r['orders']
        if not whole(q) or not whole(n):
            raise ValueError('Invalid size or order count')
        if type(p) in (int, float) and p == q == n == 0:
            padded = True
            continue
        if padded or not positive(p) or not q:
            raise ValueError('Invalid level')
        canonical = round(round(p / tick) * tick, 8)
        if canonical <= 0 or abs(canonical - p) > tick * .001:
            raise ValueError('Off tick')
        if out and direction * (canonical - out[-1]['price']) <= 0:
            raise ValueError('Duplicate or unsorted')
        out.append(dict(price=canonical, quantity=q, orders=n))
    if not out:
        raise ValueError('Empty side')
    return out


BAD_ROW = (KeyError, IndexError, TypeError, ValueError, OverflowError, OSError, AttributeError)


def assemble(meta, ticks, books):
    # read_rows is ordered by receipt time and insertion id. A queued tick with the
    # same receipt millisecond may still postdate the book, so check queue order too.
    pending = deque()
    for row in ticks:
        try:
            t, ms, key = envelope(row, meta)
            if whole(t['time']) and whole(t['volume']) and positive(t['price']):
                pending.append((ms, key, row.get('queued_at_ns'), t))
        except BAD_ROW:
            continue
    recent = deque()
    sampled = {}
    epoch = previous = None
    for row in books:
        try:
            book, ms, key = envelope(row, meta)
            width = book['level']
            if not whole(width) or not 1 <= width <= 4096:
                continue
            while pending and pending[0][0] <= ms:
                recent.append(pending.popleft())
            while recent and recent[0][0] < ms - 3000:
                recent.popleft()
            queued = row.get('queued_at_ns')
            t = next((tick for receipt, stream, order, tick in reversed(recent)
                      if stream == key and receipt <= ms and 0 <= ms - tick['time'] * 1000 <= 15000
                      and (not order or not queued or order <= queued)), None)
            if not t or datetime.fromtimestamp(t['time'], IST).date().isoformat() != key[0]:
                continue
            if epoch == (key, width) and (ms < previous[0] or t['time'] < previous[1]
                                          or t['volume'] < previous[2]):
                continue
            bids = clean_side(book['bids'], -1, width, meta['tick_size'])
            asks = clean_side(book['asks'], 1, width, meta['tick_size'])
            if bids[0]['price'] >= asks[0]['price']:
                continue
            data = dict(timestamp=ms, last_trade_ms=t['time'] * 1000, volume=t['volume'],
                        ltp=t['price'], source='archive', level=width, instrument=meta,
                        depth=dict(buy=bids, sell=asks))
            if not meta['exchange_segment'].endswith('_EQ') and whole(t.get('open_interest')):
                data['oi'] = t['open_interest']
            mapper = dict(time=ms, symbol=meta['symbol'],
                          bids=[[r['price'], r['quantity']] for r in bids],
                          asks=[[r['price'], r['quantity']] for r in asks])
            if epoch != (key, width):
                sampled.clear()
                epoch = key, width
            previous = ms, t['time'], t['volume']
            sampled[ms // 1000] = dict(mapper=mapper, map=dict(data=data))
        except BAD_ROW:
            continue
    return list(sampled.values())[-300:]


def load_depth(p):
    path = Path(p).resolve(strict=True)
    if not path.is_relative_to(W) or path.suffix != '.sqlite3':
        raise ValueError('Use an isolated recorder copy')
    with closing(sqlite3.connect(path.as_uri() + '?mode=ro', uri=True)) as db:
        records = db.execute('select metadata from instrument limit 2').fetchall()
    if len(records) != 1:
        raise ValueError('Single instrument archive required')
    meta = metadata(json.loads(records[0][0]))
    return assemble(meta, read_rows(path, 'ticks', limit=900), read_rows(path, 'books', limit=1600))

