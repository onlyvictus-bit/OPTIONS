"""CHECK: python -B -m unittest discover -s work -p test_phase24_codec.py -v
EXPECT: OK. No socket, persistent archive or system clock is used.
"""
from copy import deepcopy
from random import Random
from struct import pack
import unittest
from zlib import crc32

from phase24_codec import Encoder, Decoder


def sample():
    def level(p):
        return dict(price=str(p), size='34', orders=0)
    return dict(market='NSE_EQ:1', observed_at=1,
                bids=[level(p) for p in (100, 99, 98)],
                asks=[level(p) for p in (101, 102, 103)])


def apply(d, encoded, book):
    return d.apply(*encoded, book['market'], book['observed_at'])


class Codec(unittest.TestCase):
    def test_copied_decoder_roundtrip(self):
        from phase1_binary import Decoder as Wire
        from phase1_index_instruments import CASES, packet
        for name, c in CASES.items():
            with self.subTest(name=name):
                e, d, wire = Encoder(c[3]), Decoder(c[3]), Wire(*c[:4])
                for j in range(4):
                    book, = wire.feed(packet(c, j, 1766547900), 1766547900000000001 + j)
                    self.assertEqual(apply(d, e.encode(book), book), book)

    def test_price_clock_order_and_side(self):
        b, e, d = sample(), Encoder('0.05'), Decoder('0.05')
        b['bids'][0].update(price='100.000', size='4294967295', orders=4294967295)
        first = e.encode(b)
        self.assertEqual(Encoder('0.05').encode(b), first)
        restored = apply(d, first, b)
        self.assertEqual(restored, b)
        restored['asks'][0]['orders'] = 100
        nop = e.encode(b)
        self.assertEqual(nop[0], 'delta')
        self.assertEqual(len(nop[1]), 12)
        self.assertEqual(apply(d, nop, b), b)
        b['observed_at'] += 1
        b['asks'][0]['orders'] += 1
        b['bids'].pop()
        second = e.encode(b)
        self.assertEqual(second[0], 'delta')
        self.assertEqual(apply(d, second, b), b)
        b['bids'].insert(0, b['asks'].pop(0))
        third = e.encode(b)
        self.assertEqual(third[0], 'delta')
        self.assertEqual(apply(d, third, b), b)

    def test_fallback_threshold_time_and_chain(self):
        for changes, limit, expected in [(3, .5, 'delta'), (4, .5, 'key'),
                                           (4, .8, 'delta'), (6, 1, 'key')]:
            b, e = sample(), Encoder('1', churn=limit)
            e.encode(b)
            for level in (b['bids'] + b['asks'])[:changes]:
                level['size'] = '35'
            self.assertEqual(e.encode(b)[0], expected)
        b, e = sample(), Encoder('1', max_chain=2, interval_ns=20)
        kinds = [e.encode(dict(b, observed_at=t))[0] for t in (1, 1, 2, 2, 21, 22)]
        self.assertEqual(kinds, ['key', 'delta', 'delta', 'key', 'delta', 'key'])
        e.reset()
        self.assertEqual(e.encode(b)[0], 'key')

    def test_rewind_gap_and_missing_delta(self):
        b, e, d = sample(), Encoder('1'), Decoder('1')
        key, one, two = [e.encode(b) for _ in range(3)]
        self.assertRaises(ValueError, apply, d, one, b)
        apply(d, key, b)
        self.assertRaises(ValueError, apply, d, two, b)
        self.assertRaises(ValueError, apply, d, one, b)
        apply(d, key, b)
        apply(d, one, b)
        self.assertRaises(ValueError, apply, d, one, b)
        apply(d, key, b)
        d.reset()
        self.assertRaises(ValueError, apply, d, one, b)
        self.assertRaises(ValueError, e.encode, dict(b, observed_at=0))
        self.assertEqual(e.encode(b)[0], 'key')

    def test_mutations(self):
        b = sample()
        kind, data = Encoder('1').encode(b)
        for i in range(len(data)):
            corrupt = data[:i] + bytes([data[i] ^ 1]) + data[i+1:]
            self.assertRaises(ValueError, apply, Decoder('1'), (kind, corrupt), b)
        for payload in (data + bytes(17), data[:-1], b'', data * 80):
            self.assertRaises(ValueError, apply, Decoder('1'), (kind, payload), b)
        self.assertRaises(ValueError, apply, Decoder('1'), ('delta', data), b)
        self.assertRaises(ValueError, apply, Decoder('.5'), (kind, data), b)
        for change in [dict(observed_at=2), dict(market='MCX_COMM:1')]:
            self.assertRaises(ValueError, apply, Decoder('1'), (kind, data), dict(b, **change))

    def test_invalid_rows_with_valid_checksum(self):
        def key(rows):
            raw = b''.join(pack('<qIIB', *row) for row in rows)
            checksum = crc32(raw, crc32(pack('<Q', 1), crc32(
                b'BK1K', crc32(b'1000000000000:NSE_EQ:1'))))
            return 'key', pack('<4sII', b'BK1K', 0, checksum) + raw
        bid, ask = (-100, 2, 0, 0), (101, 1, 0, 0)
        for rows in [[], [bid], [ask], [ask, bid], [bid, bid, ask],
                     [bid, (100, 2, 0, 0)], [bid, (101, 1, 0, 13)],
                     [bid, (101, 0, 0, 0)], [bid, (0, 1, 1, 0), ask]]:
            self.assertRaises(ValueError, apply, Decoder('1'), key(rows), sample())

    def test_invalid_input(self):
        for tick in ('NaN', 'inf', 0, -1, 1e-13, 1e13, None):
            self.assertRaises(ValueError, Encoder, tick)
        for opts in [dict(interval_ns=0), dict(max_chain=True),
                     dict(churn=float('nan')), dict(churn=1.01)]:
            self.assertRaises(ValueError, Encoder, 1, **opts)
        for field, values in [('price', ['100.051', '1.', '0', '0100', 'NaN', '2e2', 100]),
                              ('size', ['1.2', '-1', '0001', '0', '4294967296', 1]),
                              ('orders', [-1, 2**32, True, 3.2, None])]:
            for value in values:
                b = sample()
                b['bids'][0][field] = value
                self.assertRaises(ValueError, Encoder('0.05').encode, b)
        b = sample()
        for invalid in [dict(b, bids=[]), dict(b, asks=b['bids']),
                        dict(b, bids=b['bids'] * 100), dict(b, observed_at=True),
                        dict(b, asks=b['asks'][::-1]), dict(b, market='')]:
            self.assertRaises(ValueError, Encoder('1').encode, invalid)

    def test_deterministic_random_seek(self):
        rng = Random(1234)
        b, e = sample(), Encoder('1', max_chain=32)
        stored, originals = [], []
        for i in range(350):
            if i % 67 == 0:
                e.reset()
            b['observed_at'] += rng.randrange(0, 10)
            level = rng.choice(b['bids'] + b['asks'])
            level['size'] = str(rng.randrange(1, 2**32))
            level['orders'] = rng.randrange(0, 2**32)
            originals.append(deepcopy(b))
            stored.append(e.encode(b))
        for i in rng.sample(range(len(stored)), 45):
            start = i
            while stored[start][0] != 'key':
                start -= 1
            self.assertLessEqual(i - start, 32)
            d = Decoder('1')
            for j in range(start, i+1):
                self.assertEqual(apply(d, stored[j], originals[j]), originals[j])
