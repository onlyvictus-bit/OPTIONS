"""Independent byte layouts and expected values, all synthetic, no sockets."""
import struct
import unittest

from phase23_wire import Disconnect, VenueAdapter


def side(kind, sid=7, seg=1, n=1, tail=777, price=None):
    start, step = (2000, -1) if kind == 41 else (2001, 1)
    header = struct.pack('<HBBiI', 12 + 16*n, kind, seg, sid, tail)
    return header + b''.join(struct.pack('<dII', (start + step*i)/20 if price is None else price,
                                        23+i, 3+i) for i in range(n))


def full(sid=7, price=100.05):
    packet = bytearray(162)
    struct.pack_into('<BHBIfHIfI', packet, 0, 8, 162, 1, sid, price, 50, 1766547900, 100, 11200)
    struct.pack_into('<I', packet, 34, 915)
    for i in range(5):
        struct.pack_into('<IIHHff', packet, 62+20*i, 5+i, 9+i, 1, 2, 100-i/20, 100.05+i/20)
    return bytes(packet)


EQ = ('NSE_EQ', '7', 20, '0.05')
FO = ('NSE_FNO', '7', 20, '0.05')


class WireTests(unittest.TestCase):
    def test_config(self):
        for choices in ([], [EQ, EQ], [EQ, ('NSE_EQ', '8', 5, '0.05')]):
            with self.assertRaises(ValueError):
                VenueAdapter(choices)

    def test_dispatch_skew_and_identity(self):
        wire = VenueAdapter([EQ, FO], pair_ns=50)
        ask, bid = side(51), side(41, seg=2)
        self.assertEqual(wire.feed(ask+bid, 100), [])
        self.assertEqual(wire.pending, ('NSE_EQ:7', 'NSE_FNO:7'))
        r, s = wire.feed(side(51, seg=2)+side(41), 150)
        self.assertEqual([x['book']['market'] for x in (r,s)], ['NSE_FNO:7','NSE_EQ:7'])
        self.assertEqual([x['packet'] for x in (r,s)], [bid+side(51,seg=2),ask+side(41)])
        self.assertEqual([(x['bid_ns'],x['ask_ns'],x['subindex']) for x in (r,s)],
                         [(100,150,0),(150,100,1)])
        self.assertEqual(r['book']['asks'], [dict(price='100.05',size='23',orders=3)])
        self.assertEqual(r['book']['observed_at'], 150)
        self.assertFalse(wire.pending)

    def test_full_standard_multiple_instruments(self):
        wire = VenueAdapter([('NSE_EQ', str(i), 5, '0.05') for i in (7, 8)])
        first, second = wire.feed(full()+full(8), 555)
        self.assertEqual(first['book']['bids'][-1], dict(price='99.80',size='9',orders=1))
        self.assertEqual(first['book']['asks'][-1], dict(price='100.25',size='13',orders=2))
        self.assertEqual([first['full'][k] for k in ('volume','open_interest','quantity','time')],
                         [11200,915,50,1766547900])
        self.assertEqual(second['packet'],full(8))
        self.assertEqual(second['book']['market'],'NSE_EQ:8')
        self.assertEqual(second['bid_ns'],second['ask_ns'])
        for packet in (full(99), full()[:-1], b'\x03'+full()[1:],
                       b'\x08\x00\x00'+full()[3:], full(price=float('nan')), full(price=100.001)):
            with self.assertRaises(ValueError):
                wire.feed(packet, 556)

    def test_variable_200_and_incomplete(self):
        wire = VenueAdapter([('NSE_EQ', '7', 200, '0.05')])
        for n in (200,23,1):
            data = side(41,n=n,tail=n)+side(51,n=n,tail=n)
            event, = wire.feed(data, 10)
            self.assertEqual(len(event['book']['bids']), n)
            self.assertEqual(event['book']['bids'][-1]['size'], str(n+22))
            self.assertNotIn('edits',event)
            self.assertEqual(event['packet'],data)
        for packet in (side(41,n=20,tail=21),side(41,n=201,tail=201)):
            with self.assertRaises(ValueError):
                wire.feed(packet, 11)

    def test_rejection_is_atomic(self):
        wire = VenueAdapter([EQ,FO])
        for bad in (side(41,seg=4),side(41,sid=8),side(42),side(41,n=21),
                    side(41,n=0),side(41,price=100.001),side(41)[:-1],
                    b'\x00\x00'+side(41)[2:],side(41)+side(41),side(41)+side(51,price=100)):
            wire.feed(side(51,seg=2), 1)
            with self.assertRaises(ValueError):
                wire.feed(side(41)+side(51)+bad,2)
            self.assertFalse(wire.pending)
            self.assertEqual(wire.feed(side(41,seg=2), 3),[])
            wire.reset()

    def test_skew_expiration_and_clock(self):
        wire = VenueAdapter([EQ],pair_ns=10)
        for ts in (False,0,2**63,99,111):
            wire.feed(side(41),100)
            with self.assertRaises(ValueError):
                wire.feed(side(51),ts)
            self.assertFalse(wire.pending)
        wire.feed(side(41),200)
        with self.assertRaises(ValueError):
            wire.expire(211)
        self.assertFalse(wire.pending)

    def test_close_cuts_epoch(self):
        wire = VenueAdapter([EQ])
        control = struct.pack('<BHBIH', 50, 10, 0, 0, 805)
        for message, expected in ((control,805),(struct.pack('<HBBiI',12,50,0,0,806),806),
                                  (struct.pack('<HBBiI',12,50,0,0,0),None),(control[:5],None)):
            wire.feed(side(41),1)
            with self.assertRaises(Disconnect) as raised:
                wire.feed(message,2)
            self.assertEqual(raised.exception.code,expected)
            self.assertEqual(wire.feed(side(51),3),[])
            wire.reset()
        with self.assertRaises(Disconnect):
            VenueAdapter([('NSE_EQ','7',5,'0.05')]).feed(full()+control,1)
        wire.feed(side(41),1)
        with self.assertRaises(Disconnect) as stale:
            wire.feed(side(51)+control,6_000_000_000)
        self.assertEqual(stale.exception.code,805)
        self.assertFalse(wire.pending)
