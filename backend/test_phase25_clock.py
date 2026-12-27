import time
import unittest
from threading import Event, Thread
from phase25_clock import ReplayClock


def book(ns, epoch=1):
    return dict(kind='book', ingest_ts_ns=ns, epoch=epoch)


class ClockTest(unittest.TestCase):
    def setUp(self):
        self.ns = 0
        self.c = ReplayClock(now=lambda:self.ns, wait_for=self.advance)

    def advance(self, delay):
        self.ns += max(1,round(delay*1e9))

    def test_fake_pause_and_speed(self):
        c = self.c
        self.assertEqual(c.wait(book(100)),0)
        self.ns += 20
        c.pause()
        self.ns += 3000
        c.set_speed(2)
        c.resume()
        c.wait(book(200))
        self.assertEqual(self.ns,3060)
        c.wait(book(200))
        self.assertEqual(self.ns,3060)
        self.ns += 5
        c.set_speed(10)
        c.wait(book(310))
        self.assertEqual(self.ns,3075)

    def test_gap_and_epoch(self):
        c = self.c
        c.wait(book(100))
        for bad in (book(99), book(100,2), book(None), book(True)):
            with self.assertRaises(ValueError):
                c.wait(bad)
        c.wait(dict(kind='gap',ingest_ts_ns=105))
        c.wait(book(80,2))
        self.assertEqual(self.ns,5)
        c.wait(dict(kind='gap'))
        c.wait(book(2000,3))
        self.assertEqual(self.ns,5)
        self.ns = 1
        with self.assertRaises(RuntimeError):
            c.wait(book(3000,3))

    def test_interrupt_pending(self):
        entered = Event()
        def wait(delay):
            entered.set()
            c._cv.wait(delay)
        c = ReplayClock(wait_for=wait)
        c.wait(book(1))
        result = []
        t = Thread(target=lambda:result.append(c.wait(book(60*10**9))),daemon=True)
        t.start()
        self.assertTrue(entered.wait(1))
        c.pause()
        self.assertEqual(c.seek(),1)
        t.join(1)
        self.assertEqual(result,[None])
        c.resume()
        self.assertIsNone(c.wait(book(1),generation=0))
        self.assertEqual(c.wait(book(1)),1)

    def test_real(self):
        for speed in (1,10):
            c = ReplayClock(speed)
            start = time.monotonic_ns()
            c.wait(book(1))
            c.wait(book(50_000_001))
            elapsed = time.monotonic_ns()-start
            self.assertGreaterEqual(elapsed,50_000_000//speed)
            self.assertLess(elapsed,1_000_000_000)
        for invalid in (True,0,11,float('nan'),float('inf')):
            with self.assertRaises(ValueError):
                c.set_speed(invalid)
