"""Offline regression cases. Only synthetic temporary folders are writable."""
import json,time,unittest,tempfile
from pathlib import Path
from threading import Event
from types import SimpleNamespace
from unittest.mock import patch
from test_phase24_journal import CASE,KEY,SPEC,N,row
import test_phase24_store as cold
from phase24_journal import Journal,_Store
from phase23_preview import fixture_master,fixture_slot
from phase1_index_instruments import CASES,packet
from phase23_wire import VenueAdapter
from phase1_raw import records
from phase24_store import project,Reader,NS
from phase24_tiers import samples,query

def fresh(i):
    return VenueAdapter([SPEC]).feed(packet(CASE,i,N//NS),N+i*1000000)[0]

class Safety(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.folder=self.root/'source'
        self.used=10
    def writer(self,**kw):
        return Journal(self.folder,SPEC,incremental=False,emergency_timeout=2,
            usage=lambda _:SimpleNamespace(total=100*10**9,free=(100-self.used)*10**9),**kw)
    def wait(self,fn):
        until=time.monotonic()+6
        while not fn():
            if time.monotonic()>until:self.fail('transition timeout')
            time.sleep(.005)
    def test_waiting_ram_is_committed_before_loss(self):
        r=row()
        with self.writer(max_bytes=8100) as j:
            with j._cv:
                self.assertEqual(j.save(r),2)
                self.assertIsNone(j.save(r))
            self.wait(lambda:j.health()['loss'])
            h=j.health()
            self.assertEqual((h['drain_attempts'],h['emergency_flushes'],h['durable']),(1,1,2))
            self.assertEqual([h['loss'][k] for k in ('first','last','count')],[3,3,1])
        self.assertEqual(sum(x['kind']=='packet' for x in records(self.folder)),1)
    def test_age_can_drain_without_loss(self):
        r=row()
        with self.writer(max_age=.05) as j:
            with j._cv:
                j.save(r)
                time.sleep(.07)
            j.flush()
            self.wait(lambda:j.health()['recording'])
            self.assertEqual(j.health()['drain_attempts'],1)
            self.assertIsNone(j.health()['loss'])
        self.assertFalse(any('storage_gap' in x['kind'] for x in records(self.folder)))
    def test_recover_twice_and_replay(self):
        master=fixture_master(self.root/'master')
        with self.writer() as j:
            slot=fixture_slot(master,['ce'],archives={KEY:j})
            slot.connect(N,N+3600*NS)
            def feed(i,recover=False):
                return slot.feed(packet(CASE,i,N//NS),N+i*1000000,recover=recover)[0]
            feed(0)
            j.flush()
            for start in [1,11]:
                self.used=96
                feed(start)
                self.wait(lambda:j.health()['loss'])
                for i in range(start+1,start+4):self.assertIsNone(feed(i)['saved_ordinal'])
                with self.assertRaises(ValueError):j.recover(fresh(start+3))
                with self.assertRaises(OSError):feed(start+4,True)
                self.used=86
                with self.assertRaises(OSError):feed(start+5,True)
                self.used=20
                old=_Store._put
                def failure(s,kind,*args):
                    if kind=='packet':raise OSError('simulated failure after gap closure')
                    return old(s,kind,*args)
                with patch.object(_Store,'_put',failure),self.assertRaises(OSError):
                    feed(start+6,True)
                self.assertFalse(j.health()['recording'])
                first=feed(start+7,True)
                self.assertFalse(first['alert_ready'])
                self.assertEqual(j.health()['last_loss']['count'],4)
                self.assertEqual(feed(start+8)['saved_ordinal'],j.flush())
            self.assertEqual(j.health()['recoveries'],2)
            slot.stop(N+NS)
        kinds=[x['kind'] for x in records(self.folder)]
        self.assertEqual(kinds.count('storage_gap_close'),2)
        self.assertEqual(kinds.count('storage_gap_open'),2)
        r=project(self.folder,self.root/'hot',slot.calendar)
        self.assertGreaterEqual(r.m['counts']['key'],3)
        self.assertEqual([x['ingest_ts_ns'] for x in r.events() if x['kind']=='book'],
                         [N+i*1000000 for i in (0,8,9,18,19)])
    def test_transient_write_error(self):
        with self.writer() as j:
            with patch.object(_Store,'append_batch',side_effect=OSError('write error')):
                j.save(row())
                self.wait(lambda:j.health()['loss'])
            self.assertEqual(j.health()['reason'],'write_error')
            self.assertEqual(j.recover(fresh(1)),j.flush())
            self.assertTrue(j.health()['recording'])
    def test_parquet_io_failure_and_retry(self):
        import phase1_raw
        with self.writer() as j:
            with patch.object(phase1_raw.pq,'write_table',side_effect=OSError('temporary I/O')):
                j.save(row())
                self.wait(lambda:j.health()['loss'] is not None)
            self.assertFalse(j.health()['recording'])
            self.assertEqual(j.recover(fresh(2)),j.flush())
            self.assertTrue(j.health()['recording'])
            self.assertEqual(j.save(fresh(3)),j.flush())
        kinds=[x['kind'] for x in records(self.folder)]
        self.assertEqual(kinds.count('storage_gap_open'),1)
        self.assertEqual(kinds.count('storage_gap_close'),1)
        self.assertEqual(kinds.count('packet'),3)

    def test_gap_open_disk_failure(self):
        entered=Event()
        def fail(*args):
            entered.set()
            raise OSError('cannot even write marker')
        with self.writer() as j:
            self.used=96
            with patch.object(_Store,'boundary',fail):
                j.save(row())
                self.assertTrue(entered.wait(4))
            self.used=20
            self.assertEqual(j.recover(fresh(1)),j.flush())
        kinds=[x['kind'] for x in records(self.folder)]
        self.assertEqual(kinds[1:4],['storage_gap_open','storage_gap_close','packet'])

    def test_published_order_all_resolutions(self):
        c=cold.Cold()
        c.setUp()
        self.addCleanup(c.doCleanups)
        r=c.build()
        for step in (1,5,60):
            warm=c.compact(step)
            expected=[(x['seq_no'],x['kind']) for x in samples(r,step)]
            actual=[(x['seq_no'],x['kind']) for x in warm.events()]
            self.assertEqual(actual,expected)
            self.assertEqual([i for i,k in actual],sorted(i for i,k in actual))
            self.assertEqual(sum(k=='quarantine' for i,k in actual),1)

    def test_barriers_at_identical_time(self):
        data=[dict(kind=k,epoch=1,seq_no=i,ingest_ts_ns=N) for i,k in enumerate(
            ['book','book','quarantine','quarantine','book','gap','book','book','quarantine'])]
        for step in [1,5,60]:
            self.assertEqual([x['seq_no'] for x in samples(SimpleNamespace(events=lambda:iter(data)),step)],
                [1,2,3,4,5,7,8])
    def test_independent_writer_and_duckdb_during_slow_commit(self):
        c=cold.Cold()
        c.setUp()
        self.addCleanup(c.doCleanups)
        c.build()
        c.compact(5)
        entered=Event()
        release=Event()
        orig=_Store.append_batch
        def slow(store,rows):
            if store.folder==self.folder:
                entered.set()
                if not release.wait(20):raise TimeoutError('slow disk')
            return orig(store,rows)
        f=CASES['future']
        with patch.object(_Store,'append_batch',slow),self.writer(max_age=30) as a, Journal(
                self.root/'other',f[:4],incremental=False) as b:
            try:
                a.save(row())
                self.assertTrue(entered.wait(4))
                s=fixture_slot(c.master,['future'],archives={':'.join(f[:2]):b})
                s.connect(N,N+3600*NS)
                for i in range(24):
                    if i==12:
                        s.disconnect(N+NS)
                        s.connect(N+2*NS,N+3600*NS)
                    res,=s.feed(packet(f,i,N//NS),N+i*1000000+(2*NS if i>=12 else 0))
                self.assertEqual(b.flush(),res['saved_ordinal'])
                self.assertEqual(len(query(c.root/'5',N,N+10*NS)['frames']),3)
                self.assertTrue(a.health()['provisional'])
            finally:release.set()
            self.assertEqual(a.flush(),2)
        self.assertEqual(sum(x['kind']=='packet' for x in records(b.folder)),24)
        self.assertEqual(sum(x['kind']=='disconnect' for x in records(b.folder)),1)

