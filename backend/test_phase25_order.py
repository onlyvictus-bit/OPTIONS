"""Clock invariants on fully synthetic streams."""
import json,unittest
from phase25_order import Order,ordered,asof,grace_sweep

def item(i,t=None,**kw):
    return dict(dict(seq_no=i,epoch=1,ingest_ts_ns=100+i,kind='book',exchange_ts_ns=t),**kw)

class Clock(unittest.TestCase):
    def test_receipt_and_restart(self):
        data=[item(1,ingest_ts_ns=100),item(2,ingest_ts_ns=100),item(3,ingest_ts_ns=99),
              item(4,elapsed_ns=10),item(5,elapsed_ns=8),item(6,kind='gap',epoch=2),
              item(7,epoch=2,elapsed_ns=1)]
        rows=list(ordered(data))
        self.assertEqual([d['status'] for _,d in rows],['book','book','quarantine','book','quarantine','gap','book'])
        self.assertEqual(json.dumps(rows),json.dumps(list(ordered(data))))
        self.assertEqual(asof(rows,100,100),None)
        self.assertEqual(asof(rows[:2],100,100),data[1])
        self.assertIsNone(asof(rows,106,106))

    def test_reorder_asof(self):
        data=[item(1,90),item(2,85),item(3,100),item(4,70)]
        rows=list(ordered(data,basis='exchange',grace_ns=10))
        self.assertEqual([e['seq_no'] for e,d in rows],[2,1,4,3])
        self.assertEqual(rows[2][1]['reason'],'late')
        self.assertIsNone(asof(rows,90,102))
        self.assertEqual(asof(rows,85,103),data[1])
        self.assertEqual(asof(rows,91,103),data[0])
        self.assertEqual(asof(rows,100,104),data[2])

    def test_idle_and_bad_time(self):
        w=Order(basis='exchange',grace_ns=10,idle_ns=5)
        self.assertFalse(w.push(item(1,80)))
        self.assertEqual(w.push(item(2,200))[0][1]['reason'],'future')
        self.assertEqual(w.high,80)
        self.assertFalse(w.idle(106))
        self.assertEqual(w.idle(107)[0][1]['available_ns'],107)
        self.assertFalse(w.close())
        with self.assertRaises(ValueError):w.push(item(3))

    def test_sequence(self):
        data=[item(1,92,source_seq=1),item(2,85,kind='delta',source_seq=2),
              item(3,90,kind='delta',source_seq=4),item(4,kind='delta',source_seq=5),
              item(5,source_seq=6)]
        d=[d for _,d in ordered(data,basis='sequence')]
        self.assertEqual([x['reason'] for x in d],[None,None,'sequence_gap','snapshot_required',None])
        with self.assertRaises(ValueError):list(ordered(data,basis='exchange',grace_ns=3))
        self.assertEqual(list(ordered([item(1)],basis='sequence'))[0][1]['reason'],'unverified_sequence')

    def test_limits_and_calibration(self):
        data=[item(1,90),item(2,85),item(3,100)]
        self.assertEqual(grace_sweep(data)['p999_ns'],5)
        self.assertEqual([x['late'] for x in grace_sweep(data)['sweep']],[1,0,0])
        self.assertIsNone(grace_sweep([item(1)])['p999_ns'])
        result=list(ordered(data,basis='exchange',grace_ns=20,capacity=1))
        self.assertEqual(result[0][1]['reason'],'reorder_overflow')
        with self.assertRaises(ValueError):Order(basis='exchange')
        with self.assertRaises(ValueError):list(ordered([item(1),item(2,epoch=2)]))
        self.assertEqual(list(ordered([item(1)],basis='exchange',grace_ns=5))[0][1]['reason'],'missing_exchange_time')
