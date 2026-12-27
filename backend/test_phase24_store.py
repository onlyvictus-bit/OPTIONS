"""Cold-store parity and failure gates. All inputs are disposable fixtures."""
import tempfile,json,unittest,threading
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from unittest.mock import patch
from types import SimpleNamespace
from phase23_preview import fixture_master,fixture_slot,DAY,T,generate
from phase1_master import IST
from phase1_raw import events,identity
from phase1_depth_index import frame
from phase24_store import project,Reader,normalized,NS,digest
from phase24_tiers import compact,query
from phase24_journal import Journal
from phase1_index_instruments import CASES,packet
from phase23_adapter import Archive

N=T*10**6
POST=int(datetime.fromisoformat(DAY+'T15:55:00').replace(tzinfo=IST).timestamp())*NS

class Cold(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.master=fixture_master(self.root/'master')
        self.raw=self.root/'raw'/'trial'
        self.hot=self.root/'hot'
        self.cal=fixture_slot(self.master,['ce']).calendar
        self.cal[DAY]['NSE_FNO'].append(['POST_CLOSE','15:40','16:00'])
        self.spec=CASES['ce'][:4]
        self.key=':'.join(self.spec[:2])
    def pin(self,folder):
        from phase24_store import sha
        (folder/'adapter.json').write_text(json.dumps(dict(day=DAY,master=self.master.revision,
            calendar=sha(json.dumps(self.cal,sort_keys=True).encode()),adapter='phase23-v1',basis='receipt',qty_unit='unknown')))
    def build(self):
        with Archive(self.raw,self.spec,incremental=False) as w:
            self.pin(self.raw)
            a=packet(CASES['ce'],0,N//NS)
            w.append(a+a,N)
            w.append(a,N+NS)
            w.boundary('disconnect',N+NS,dict(first=4,last=8,count=5))
            w.append(a,N+2*NS)
            w.append(b'bad',N+3*NS)
            w.append(a,N+4*NS)
        return project(self.raw,self.hot,self.cal)
    def compact(self,seconds,**kwargs):
        return compact(self.raw,self.hot,self.root/str(seconds),self.cal,self.root/'master',POST,seconds,**kwargs)

    def test_gap_and_parity(self):
        r=self.build()
        self.assertEqual(r.m['books'],5)
        self.assertEqual(r.m['rejected_rows_count'],1)
        self.assertGreater(r.m['counts']['delta'],0)
        self.assertEqual(r.m['counts']['key'],3)
        original=list(events(self.raw))
        rebuilt=list(r.events())
        self.assertEqual([(e['kind'],e.get('reason'),e.get('book'),e['seq_no']) for e in rebuilt],
                         [(e['kind'],e.get('reason'),e.get('book'),e['seq_no']) for e in original])
        self.assertEqual(len(list(r.books(0,20,N,N+1))),2)
        self.assertEqual(next(r.books(1,1))[1]['subindex'],1)
        inst=dict(exchange_segment='NSE_FNO',security_id='900003',symbol='demo')
        page=json.loads(r.page(self.raw,inst,20,frame,0,20)[0])
        self.assertEqual((len(page['frames']),page['gapAfter'],page['more']),(3,'disconnect',True))
        self.assertEqual(json.loads(next(e for e in rebuilt if e.get('reason')=='disconnect')['detail'])['count'],5)

    def test_publish_recovery_and_pins(self):
        old=self.build()
        def fail(stage):raise OSError('power interruption before pointer replace')
        with self.assertRaises(OSError):project(self.raw,self.hot,self.cal,block=3,prepublish=fail)
        self.assertEqual(Reader(self.hot).root,old.root)
        with ThreadPoolExecutor(2) as pool:
            past=pool.submit(lambda:list(old.events()))
            new=project(self.raw,self.hot,self.cal,block=3)
            self.assertNotEqual(new.root,old.root)
            self.assertEqual(past.result(),list(new.events()))
        self.assertEqual(project(self.raw,self.hot,self.cal,block=3).root,new.root)
        self.assertEqual(list(old.events()),list(new.events()))
        with self.assertRaises(ValueError):project(self.raw,self.hot,{})
        with patch('phase24_store.shutil.disk_usage',return_value=SimpleNamespace(used=86,total=100,free=14)):
            with self.assertRaises(OSError):project(self.raw,self.hot,self.cal,block=7)
        self.assertEqual(Reader(self.hot).root,new.root)

    def test_source_drift(self):
        self.build()
        path=next(self.raw.rglob('*.parquet'))
        path.write_bytes(b'invalid test fixture')
        with self.assertRaises(ValueError):project(self.raw,self.hot,self.cal)

    def test_corrupt_segment(self):
        r=self.build()
        path=r.root/next(p['name'] for p in r.m['parts'] if p['count'])
        path.write_bytes(path.read_bytes()[:-1])
        with self.assertRaises(ValueError):list(r.books(0,1))
        with self.assertRaises(ValueError):project(self.raw,self.hot,self.cal)
        self.assertEqual(sum(e['kind']=='book' for e in events(self.raw)),5)

    def test_tiers_and_duckdb(self):
        r=self.build()
        for step in (1,5,60):
            warm=self.compact(step)
            self.assertLess(warm.m['books'],5)
            self.assertEqual(warm.m['resolution_ms'],step*1000)
            self.assertEqual(warm.m['gaps'][1]['reason'],'disconnect')
            self.assertEqual(self.compact(step).root,warm.root)
            with self.assertRaises(ValueError):Reader(self.root/str(step))
            with self.assertRaises(ValueError):warm.page(self.raw,{},20,frame,0,1)
        result=query(self.root/'5',N,N+10*NS)
        self.assertTrue(result['is_downsampled'])
        self.assertEqual(len(result['frames']),3)
        self.assertEqual(result['resolution_ms'],5000)
        with self.assertRaises(ValueError):compact(self.raw,self.hot,self.root/'other',self.cal,self.root/'master',N)
        self.assertEqual(Reader(self.hot).root,r.root)

    def test_tape_and_candles(self):
        self.raw.parent.mkdir()
        self.raw=generate(self.raw.parent)
        self.pin(self.raw)
        project(self.raw,self.hot,self.cal)
        cold=self.compact(60)
        data=json.loads((cold.root/'market.json').read_bytes())
        self.assertEqual((len(data['trades']),len(data['bars'])),(60,15))
        self.assertEqual(digest(cold.root/'market.json'),digest(self.raw/'market.json'))
        self.assertEqual(cold.m['books'],16)
        self.assertEqual((cold.root/'scrip-detailed.csv').read_bytes(),(self.root/'master'/DAY/'detailed.csv').read_bytes())
        delta=json.loads((cold.root/'minute-delta.json').read_bytes())['delta']
        self.assertEqual(delta[str(T)],{'observed':150,'estimated':-100})

    def test_partial_and_reopen(self):
        a=packet(CASES['ce'],0,N//NS)
        for epoch in (1,2):
            with Journal(self.raw,self.spec,incremental=False) as w:
                slot=fixture_slot(self.master,['ce'],archives={self.key:w})
                self.cal=slot.calendar
                slot.connect(N,N+3600*NS)
                self.assertFalse(slot.feed(a[:3212],N))
                slot.feed(a[3212:],N+100)
                slot.stop(N+101)
        r=project(self.raw,self.hot,self.cal)
        self.assertEqual(r.m['counts']['partial'],2)
        self.assertEqual(r.m['counts']['key'],2)
        self.assertEqual([e['epoch'] for _,e in r.books(0,10)],[1,2])
        self.assertIn('restart',[g['reason'] for g in r.m['gaps']])

