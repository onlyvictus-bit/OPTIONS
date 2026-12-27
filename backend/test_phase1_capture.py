import unittest,tempfile,json,copy,hashlib
from pathlib import Path
from phase1_capture import Journal,Sampler,Watermark,health,canonical
from test_orb20 import sample
from orb20 import normalize

def fixture(name='EQ',width=200,n=0):
    raw=sample(name,width,n)
    ms=raw['feed']['book']['received_at_ms']
    return dict(status='ORB',seq=n+1,frame=normalize(raw,ms)),ms
class Tests(unittest.TestCase):
    def test_pipeline(self):
        for name in ('EQ','FNO'):
            for width in (5,20,200):
                with tempfile.TemporaryDirectory() as folder:
                    sink=Journal(Path(folder),save_depth=200)
                    s=Sampler(sink)
                    for n in range(5):
                        msg,now=fixture(name,width,n)
                        s.receive(msg,now)
                        s.receive(msg,now)
                    s.flush()
                    rows=[json.loads(l) for p in Path(folder).glob('2025-*.jsonl') for l in p.read_text().splitlines()]
                    self.assertEqual(len(rows),5)
                    self.assertEqual([r['seq_no'] for r in rows],[2,3,4,5,6])
                    self.assertEqual(len(rows[0]['bids']),width)
                    self.assertTrue(rows[0]['order_counts'])
                    self.assertFalse(rows[0]['replay_eligible'])
                    self.assertIsNone(rows[0]['exchange_ts_ns'])
                    self.assertNotIn('SENSITIVE',str(rows))
    def test_reorder(self):
        w=Watermark()
        self.assertEqual(w.add(500,'a'),[])
        w.add(400,'b')
        w.add(500,'c')
        self.assertEqual(w.add(750,'next'),['b','a','c'])
        self.assertEqual(w.asof(900),500)
        with self.assertRaises(ValueError):w.add(499,'late')
    def test_reset_bad(self):
        rows=[]
        s=Sampler(rows.append)
        a,t=fixture()
        s.receive(a,t)
        b=copy.deepcopy(a)
        b['frame']['map']['data']['depth']['buy'][0]['quantity']=-1
        s.receive(b,t)
        self.assertEqual(s.rejected,1)
        self.assertEqual(rows[-1]['kind'],'quarantine')
        s.receive(*fixture(n=4))
        s.receive(*fixture(n=3))
        self.assertEqual(rows[-1]['reason'],'relay_regression')
        s.gap('disconnected')
        s.receive(*fixture())
        s.flush()
        self.assertEqual(rows[-1]['kind'],'snapshot')
    def test_clock(self):
        rows=[]
        s=Sampler(rows.append)
        a,t=fixture()
        s.receive(a,t)
        b=copy.deepcopy(a)
        b['seq']=2
        b['frame']['map']['data']['timestamp']-=60000
        s.receive(b,t-60000)
        self.assertEqual(rows[-1]['reason'],'clock_step')
    def test_gates(self):
        self.assertEqual(health('CLOSED',False,0),'DISCONNECTED')
        self.assertEqual(health('HOLIDAY',True,8000),'HOLIDAY')
        self.assertEqual(health('CONTINUOUS',True,8000),'NO_CHANGE_OBSERVED')
        self.assertEqual(health('CONTINUOUS',True,8000,True),'STALE')
        self.assertEqual(health('CONTINUOUS',True,1,True,5000,0),'AUTH_LOST')
    def test_determinism(self):
        def digest():
            rows=[]
            s=Sampler(rows.append)
            for i in [0,1,2,4,5]:s.receive(*fixture(n=i))
            s.flush()
            self.assertIn('relay_gap',str(rows))
            return hashlib.sha256(json.dumps(rows,sort_keys=True).encode()).digest()
        self.assertEqual(digest(),digest())
    def test_no_second_late_row_after_rejection(self):
        rows=[]
        s=Sampler(rows.append)
        a,t=fixture()
        for j,offset in enumerate([0,400,50,60]):
            m=copy.deepcopy(a)
            m['seq']=j+1
            m['frame']['map']['data']['timestamp']=t+offset
            s.receive(m,t+offset)
        s.flush()
        self.assertEqual(s.rejected,2)
        self.assertEqual(sum(r['kind']=='snapshot' for r in rows),2)
        self.assertNotEqual(health('CONTINUOUS',True,float('nan'),auth_seconds=3),'HEALTHY')
    def test_master_and_calendar_in_sampler(self):
        from phase1_master import archive_csv
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            csv=root/'input.csv'
            csv.write_text("EXCH_ID,SEGMENT,SECURITY_ID,INSTRUMENT,SYMBOL_NAME,LOT_SIZE,TICK_SIZE,SM_EXPIRY_DATE\nNSE,E,999999,EQUITY,SYNTHETIC,1,5,\n")
            day='2025-12-24'
            revision=archive_csv(root/'masters',day,csv)
            path=root/'calendar.json'
            def check(phase):
                path.write_text(json.dumps({day:{'NSE_EQ':[[phase,'09:15','15:30']]}}))
                s=Sampler(Journal(root))
                s.receive(*fixture())
                s.flush()
                self.assertEqual(s.rejected,0)
                row=json.loads(next(root.glob(day+'-'+s.emit.run+'.jsonl')).read_text().splitlines()[-1])
                self.assertEqual(row['master_revision'],revision)
                self.assertEqual(row['session'],phase)
                self.assertFalse(row['alerts_enabled'])
                self.assertEqual(row['continuous_eligible'],phase=='CONTINUOUS')
            for phase in ['CONTINUOUS','CLOSING_AUCTION','POST_CLOSE']:check(phase)
            msg,t=fixture()
            msg['frame']['map']['data']['instrument']['lot_size']=2
            s=Sampler(Journal(root))
            s.receive(msg,t)
            self.assertEqual(s.rejected,1)
    def test_optional_counts_large_book(self):
        msg,t=fixture()
        d=msg['frame']['map']['data']
        d['level']=250
        for i in range(50):
            for name,sign in [('buy',-1),('sell',1)]:
                rows=d['depth'][name]
                rows.append(dict(price=round(rows[-1]['price']+0.05*sign,2),quantity=50))
        row=canonical(msg,t)
        self.assertEqual(len(row['asks']),250)
        self.assertFalse(row['order_counts'])
        self.assertIsNone(row['bids'][-1][-1])
