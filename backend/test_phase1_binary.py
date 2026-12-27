"""CHECK: python -m unittest discover -s work -p test_phase1_binary.py -v
EXPECT: OK, including an actual native DepthLens CLI round trip.
"""
import json
import subprocess
import unittest
from pathlib import Path

from recorder.app.dhan_feed import FULL_PACKET, DEPTH_PACKET
from phase1_packets import HEADER, ROW
from phase1_binary import Decoder


def side(code, depth=20, *, count=None, price=None, tail=None):
    n = count if count is not None else depth
    start = 2000 if code == 41 else 2001
    sign = -1 if code == 41 else 1
    rows = b''.join(ROW.pack((start + sign*i)/20 if price is None else price, 30+i, 3)
                    for i in range(n))
    field = (n if depth == 200 else 9999) if tail is None else tail
    return HEADER.pack(HEADER.size+len(rows), code, 1, 2885, field) + rows


def full(ask=100.05, segment=1, sid=2885):
    rows = b''.join(DEPTH_PACKET.pack(30+i, 50+i, 3, 4, 100-i/20, ask+i/20) for i in range(5))
    return FULL_PACKET.pack(8, FULL_PACKET.size, segment, sid, 100, 1, 1, 100,
                            123, 4, 5, 6, 7, 8, 101, 102, 99, 100, rows)


class BinaryTests(unittest.TestCase):
    def decoder(self, depth=20):
        return Decoder('NSE_EQ','2885',depth,'0.05')

    def test_depthlens(self):
        seen = 1798267597270305500
        data = []
        for width in (5,20,200):
            dec = self.decoder(width)
            packet = full() if width == 5 else side(51,width) + side(41,width)
            books = dec.feed(packet+packet, seen)
            self.assertEqual(len(books), 2)
            self.assertFalse(dec.pending)
            self.assertEqual(books[0], books[1])
            self.assertEqual(books[0]['asks'][0]['price'], '100.05')
            self.assertEqual(books[0]['bids'][-1]['size'], str(29+width))
            data.append(books[0])
        exe = Path(__file__).parent/'hyperliquid-market-depth-analyzer/target/dhan/debug/dhan.exe'
        output = subprocess.run([str(exe)], text=True, input=''.join(json.dumps(b)+'\n' for b in data),
                                capture_output=True, timeout=15, check=True)
        for width,line in zip((5,20,200),output.stdout.splitlines(),strict=True):
            result = json.loads(line)
            self.assertEqual(result['market'],'NSE_EQ:2885')
            self.assertEqual(result['observed_at'],seen)
            self.assertEqual(result['metrics']['bid_levels_observed'],width)
            self.assertEqual(result['metrics']['ask_levels_observed'],width)
            self.assertEqual(result['asks'][0]['orders'],4 if width == 5 else 3)

    def test_separate_sides(self):
        d = self.decoder()
        self.assertEqual(d.feed(side(41),1),[])
        self.assertTrue(d.pending)
        self.assertEqual(d.feed(side(51),2)[0]['observed_at'],2)
        self.assertEqual(d.feed(side(51),3),[])
        d.reset()
        self.assertEqual(d.feed(side(41),4),[])
        with self.assertRaises(ValueError):
            d.feed(side(51),6_000_000_004)
        self.assertFalse(d.pending)
        for packet,ts in [(side(41),5),(side(51),3),(b'?',5)]:
            d.feed(side(41),4)
            with self.assertRaises(ValueError):
                d.feed(packet,ts)
            self.assertFalse(d.pending)

    def test_invalid(self):
        for packet in (full(99.95),full(100),full(100.06),full(segment=2),full(sid=100),full()[:-1],
                       full()+full()[:-1],full()[:1]+b'\0\0'+full()[3:]):
            with self.assertRaises(ValueError):
                self.decoder(5).feed(packet,1)
        for packet in (side(41,200,tail=1),side(41,200,count=1,price=100.000001),
                       side(41,200,count=1,price=100.05)+side(51,200),side(41,200)+b'x'):
            with self.assertRaises(ValueError):
                self.decoder(200).feed(packet,1)
        for tick in ('0','Infinity','NaN','1e100','-1'):
            with self.assertRaises(ValueError):
                Decoder('NSE_EQ','2885',200,tick)

    def test_padding(self):
        a = side(41,200,count=1)
        b = HEADER.pack(len(a)+ROW.size,41,1,2885,2)+a[HEADER.size:]+ROW.pack(0,0,0)
        book = self.decoder(200).feed(b+side(51,200,count=3),10)[0]
        self.assertEqual((len(book['bids']),len(book['asks'])),(1,3))
