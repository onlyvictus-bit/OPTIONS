"""Independent regression fixtures for retained projections and failure boundaries."""
import unittest,tempfile,json
from pathlib import Path
from phase25_order import ordered,asof
from phase25_engine import evaluate
from phase25_check import START
from phase25_clock import ReplayClock

META=dict(level=5,tick='0.05',segment='NSE_EQ',sid='900001',source='offline_binary',sampled=False)
PIN=dict(master='offline',calendar='session',adapter='fixture')
def event(i,**changes):
    ns=START+i*10_000_000
    book=dict(market='NSE_EQ:900001',observed_at=ns,
              bids=[dict(price='100.00',orders=1,size='90')],
              asks=[dict(price='100.05',orders=1,size='10')])
    return dict(dict(seq_no=i,ingest_ts_ns=ns,kind='book',epoch=1,book=book),**changes)

class Engine(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path=Path(tmp.name)/'ledger'
    def run_stream(self,events,**options):
        return evaluate(events,META,PIN,self.path,synthetic=True,**options)
    def test_regressions_and_barrier(self):
        a=event(1)
        self.assertEqual([d['status'] for _,d in ordered([a,a])],['book','quarantine'])
        data=[event(1,exchange_ts_ns=8,ingest_ts_ns=10),event(2,exchange_ts_ns=12,ingest_ts_ns=10)]
        rows=list(ordered(data,basis='exchange',grace_ns=10))
        self.assertEqual([d['reason'] for _,d in rows],['future','invalidated_by_reset'])
        self.assertIsNone(asof(rows,100,100))
    def test_over_batch_limit(self):
        # Every book is eligible except warmup. Only one cooldown period.
        r=self.run_stream((event(i) for i in range(1,4102)),cooldown=90_000_000_000)
        self.assertEqual((r['signals'],r['books'],r['checkpoints']),(1,4101,1))
        with self.path.open() as f:
            last=json.loads(next(x for i,x in enumerate(f) if i==4100))
        self.assertEqual(last['alert']['reason'],'COOLDOWN')
    def test_suppression_and_atomicity(self):
        rows=[event(1),event(2,health='RED'),event(3,session='PRE_OPEN'),event(4,auth='EXPIRED'),event(5)]
        self.assertEqual(self.run_stream(rows)['signals'],1)
        old=self.path.read_bytes()
        self.assertEqual([json.loads(l)['alert']['reason'] for l in old.splitlines()[:-1]],
            ['HEALTH','HEALTH','SESSION','AUTH','BID_IMBALANCE'])
        with self.assertRaises(ValueError):self.run_stream([event(1),event(2,book={})])
        self.assertEqual(old,self.path.read_bytes())
    def test_reset_and_seek(self):
        rows=[event(1),event(2),event(2),event(3),event(4)]
        result=self.run_stream(rows)
        self.assertEqual(result['rejected'],1)
        data=[json.loads(x) for x in self.path.read_bytes().splitlines()]
        self.assertIsNone(data[3]['feature']['ofi'])
        self.assertEqual(data[3]['alert']['reason'],'HEALTH')
        clock=ReplayClock(10)
        def interrupt(*_):clock.seek()
        with self.assertRaises(InterruptedError):self.run_stream(rows,clock=clock,on_book=interrupt)
        self.assertEqual(result,json.loads(self.path.read_bytes().splitlines()[-1])['final'])

