"""Faults only on synthetic temporary archives."""
import json,subprocess,sys,tempfile,time,unittest
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace
from threading import Event
from phase24_journal import Journal,_Store
from phase23_preview import fixture_master,fixture_slot,T
from phase1_raw import records,events
from phase1_index_instruments import CASES,packet
from phase23_wire import VenueAdapter

CASE=CASES['ce']
SPEC=CASE[:4]
N=T*10**6
KEY=':'.join(SPEC[:2])

def row():
    return VenueAdapter([SPEC]).feed(packet(CASE,0,N//10**9),N)[0]

class Pressure(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder=Path(tmp.name)/'raw'/'test'
        self.used=20
    def disk(self,_):
        return SimpleNamespace(total=100*10**9,free=(100-self.used)*10**9)
    def writer(self,**kw):
        return Journal(self.folder,SPEC,incremental=False,usage=self.disk,**kw)
    def wait(self,fn):
        for _ in range(500):
            if fn():return
            time.sleep(.01)
        self.fail('worker did not transition')

    def test_watermarks_and_reject(self):
        self.used=85
        with self.writer(max_bytes=1024) as w:
            self.assertEqual(w.health()['state'],'WARN')
            self.assertFalse(w.health()['optional_work'])
            self.assertIsNone(w.save(row()))
            self.wait(lambda:w.health()['loss'])
            self.assertIsNone(w.save(row()))
            self.assertFalse(w.health()['alert_ready'])
            self.assertEqual(w.health()['emergency_flushes'],1)
            with self.assertRaises(RuntimeError):w.flush()
        open_,close=[json.loads(r['payload']) for r in records(self.folder) if r['kind'].startswith('storage_gap')]
        self.assertIsNone(open_['last'])
        self.assertEqual((close['first'],close['last'],close['count']),(2,3,2))
        with self.writer() as w:
            self.assertEqual(w.flush() + 1,w.save(row()))
        self.assertEqual(len([e for e in events(self.folder) if e['kind']=='book']),1)

    def test_disk_stop(self):
        self.used=95
        with self.assertRaises(OSError):self.writer()
        self.used=25
        with self.assertRaises(OSError):self.writer(reserve=80*10**9)
        with self.writer() as w:
            w.save(row())
            w.flush()
            self.used=95
            w.save(row())
            self.wait(lambda:w.health()['loss'])
            self.assertEqual(w.health()['reason'],'disk_reserve')
            self.assertFalse(w.health()['recording'])
        self.assertEqual(sum(e['kind']=='book' for e in events(self.folder)),1)

    def test_queue_and_provisional(self):
        entered,release=Event(),Event()
        old=_Store.append_batch
        def block(store,rows):
            entered.set()
            if not release.wait(8):raise TimeoutError()
            return old(store,rows)
        master=fixture_master(self.folder.parent.parent/'master')
        with patch.object(_Store,'append_batch',block),self.writer(max_bytes=8000) as w:
            try:
                slot=fixture_slot(master,['ce'],archives={KEY:w},warmup=1)
                slot.connect(N,N+5000000000000)
                ev,=slot.feed(row()['packet'],N)
                self.assertTrue(entered.wait(2))
                self.assertFalse(ev['alert_ready'])
                self.assertEqual(ev['suppressed'],'not_durable')
                self.assertTrue(w.health()['provisional'])
                self.assertEqual(w.health()['state'],'ALARM')
                with self.assertRaises(TimeoutError):w.flush(.01)
            finally:release.set()
            self.assertEqual(w.flush(),ev['saved_ordinal'])
            self.assertTrue(slot.health(KEY,N)['alert_ready'])

    def test_failed_gap_is_not_clean(self):
        with patch.object(_Store,'boundary',side_effect=OSError('synthetic control failure')):
            w=self.writer(max_bytes=1024)
            self.assertIsNone(w.save(row()))
            with self.assertRaises(RuntimeError):w.close()
        with self.assertRaises(ValueError):list(records(self.folder))
        with self.writer() as w:
            self.assertTrue(w.recovery['unknown'])
        self.assertIn('unclean_restart',[r['kind'] for r in records(self.folder)])

    def test_write_error(self):
        with patch.object(_Store,'append_batch',side_effect=OSError('synthetic')):
            w=self.writer()
            try:
                w.save(row())
                self.wait(lambda:w.health()['loss'])
                self.assertEqual(w.health()['reason'],'write_error')
            finally:
                with self.assertRaises(RuntimeError):w.close()
        self.assertIn('storage_gap_open',[e.get('reason') for e in events(self.folder)])

    def test_abrupt_exit(self):
        code="""from test_phase24_journal import *
w=Journal(Path(sys.argv[1]),SPEC,incremental=False)
w.save(row())
print(w.flush(),flush=True)
time.sleep(60)"""
        with subprocess.Popen([sys.executable,'-B','-c',code,str(self.folder)],cwd=Path(__file__).parent,
                              stdout=subprocess.PIPE,text=True) as p:
            try:self.assertEqual(p.stdout.readline().strip(),'2')
            finally:
                p.terminate()
                p.wait(timeout=10)
        with self.assertRaises(ValueError):list(records(self.folder))
        with self.writer() as w:
            self.assertTrue(w.recovery['unknown'])
            self.assertEqual(w.recovery['last_durable'],2)
            w.save(row())
        all_rows=list(records(self.folder))
        self.assertEqual(sum(e['kind']=='packet' for e in all_rows),2)
        loss=next(r for r in all_rows if r['kind']=='unclean_restart')
        self.assertIsNone(json.loads(loss['payload'])['count'])

