import unittest,struct,tempfile,json
from pathlib import Path
from phase23_preview import fixture_master,fixture_slot,NS,T,DAY
from phase23_adapter import Archive,Disconnect
from phase1_index_instruments import CASES,packet
from phase1_raw import records,events,identity
from phase1_master import load_master
from phase1_packets import HEADER

N=T*10**6
E=N+72000*NS
def wire(name='ce',i=0,t=N):
    return packet(CASES[name],i,t//NS)

class Integration(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.master=fixture_master(self.root/'master')
    def slot(self,*names,domain=None,start=N,**kw):
        s=fixture_slot(self.master,names or ['ce'],**kw)
        s.connect(start,E,domain=domain)
        return s

    def test_multiplex_overlapping_sequence(self):
        s=self.slot('future','pe',domain='recorded-1')
        a,b=wire('future'),wire('pe')
        rows=s.feed(a+b,N,seq=10)
        self.assertEqual([r['subindex'] for r in rows],[1,3])
        self.assertFalse(any(r['alert_ready'] for r in rows))
        self.assertTrue(s.feed(a,N,seq=11)[0]['alert_ready'])
        s.disconnect(N)
        s.connect(N+NS,E,domain='recorded-1')
        self.assertEqual(s.feed(a+b,N+NS,seq=10),[])
        self.assertEqual(s.feed(a,N+NS,seq=11),[])
        row,=s.feed(a,N+NS,seq=12)
        self.assertFalse(row['alert_ready'])
        self.assertEqual(row['epoch'],2)
        self.assertFalse(s.feed(a,N+NS,seq=15)[0]['alert_ready'])
        gap=s.audit[-1]
        self.assertEqual((gap['first'],gap['last'],gap['count']),(13,14,2))
        with self.assertRaises(ValueError):s.feed(b,N+NS,seq=15)
        self.assertFalse(s.link.ready(row['book']['market']))

    def test_unknown_sequence_identical_books(self):
        s=self.slot()
        with self.assertRaises(ValueError):s.feed(wire(),N,seq=200)
        for _ in range(2):
            row,=s.feed(wire(),N)
            self.assertIsNone(row['source_seq'])
            self.assertIsNone(row['trade'])
        self.assertEqual(s.ordinal,2)

    def test_stop_priority(self):
        close=struct.pack('<BHBIH',50,10,0,0,805)
        for prefix,dt,cas in [(b'',40*NS,False),(wire('future')[:332],1,False),(b'',0,True)]:
            s=self.slot('pe',domain='one')
            with self.assertRaises(Disconnect):s.feed(prefix+close,N+dt,cas=cas)
            self.assertEqual(s.link.state,'CAPACITY_BLOCKED')
            self.assertFalse(s.tick(N+60*NS))

    def test_sides_archive_and_disconnect(self):
        case=CASES['ce']
        key=':'.join(case[:2])
        folder=self.root/'raw'/'case'
        a=wire()
        n=HEADER.unpack_from(a)[0]
        with Archive(folder,case[:4]) as writer:
            s=self.slot(archives={key:writer})
            s.feed(a[n:],N)
            row,=s.feed(a[:n],N+4)
            self.assertEqual((row['ask_ns'],row['bid_ns']),(N,N+4))
            s.feed(a[:n],N+5)
            s.disconnect(N+6)
            s.connect(N+2*NS,E)
            self.assertFalse(s.feed(a[n:],N+2*NS))
            s.tick(N+3*NS)
            self.assertFalse(s.wire.pending)
            s.feed(a,N+3*NS)
            s.feed(a[:n],N+4*NS)
            s.stop(N+4*NS)
        self.assertIsNone(writer.index_failure)
        packets=[x for x in records(folder) if x['kind']=='packet']
        self.assertEqual([x['ingest_ts_ns'] for x in packets],[N,N+4,N+3*NS])
        self.assertTrue(all(x['source_seq'] is None for x in packets))
        self.assertEqual(identity(folder)['level'],20)
        replay=list(events(folder))
        self.assertEqual(sum(x['kind']=='book' for x in replay),2)
        self.assertEqual([x['reason'] for x in replay if x['kind']=='gap'],
                         ['history_begins_here','disconnect','incomplete_pair','incomplete_pair','stopped'])
        self.assertEqual(json.loads((folder/'adapter.json').read_text())['master'],self.master.revision)

    def test_only_estimated_trade(self):
        s=self.slot('stock')
        def sample(i,when=N):
            return s.feed(wire('stock',i,when),N)[0]['trade']
        self.assertIsNone(sample(999))
        self.assertIsNone(sample(899))
        self.assertIsNone(sample(1009))
        trade=sample(1012)
        self.assertTrue(trade['is_estimated'])
        self.assertEqual(trade['qty'],3)
        self.assertIsNone(sample(1013,N+NS))
        self.assertIsNone(sample(1014))
        self.assertEqual(s.feed(wire('stock'),N,cas=True),[])
        self.assertIsNone(sample(1015))

    def test_day_and_open_boundary(self):
        opening=N-58*60*NS
        s=self.slot(start=opening-1)
        a=wire()
        n=HEADER.unpack_from(a)[0]
        s.feed(a[:n],opening-1)
        self.assertEqual(s.feed(a[n:],opening),[])
        self.assertEqual(s.audit[-1]['reason'],'session_change')
        s=self.slot(start=N+6*3600*NS)
        self.assertEqual(s.feed(a,N+6*3600*NS),[])
        self.assertEqual(s.audit[-1]['phase'],'CLOSED')
        s=fixture_slot(self.master,['ce'])
        s.connect(N+86400*NS,E+86400*NS)
        self.assertEqual(s.feed(a,N+86400*NS),[])
        self.assertEqual(s.audit[-1]['reason'],'master_date')

    def test_auth_gap_and_disk_failure(self):
        s=fixture_slot(self.master,['ce'])
        s.connect(N,N+NS)
        s.feed(wire(),N)
        with self.assertRaises(ValueError):s.feed(wire(),N+NS)
        self.assertEqual(s.audit[-1]['reason'],'auth_lost')
        s.connect(N+NS,E)
        self.assertFalse(s.feed(wire(),N+NS)[0]['alert_ready'])
        from unittest.mock import Mock
        s.archives['NSE_FNO:900003']=Mock()
        s.archives['NSE_FNO:900003'].save.side_effect=OSError('fixture')
        with self.assertRaises(OSError):s.feed(wire(),N+NS)
        self.assertEqual(s.link.state,'STOPPED')

    def test_health_and_cas(self):
        key='NSE_FNO:900003'
        s=self.slot()
        self.assertEqual(s.health(key,N)['reason'],'awaiting_book')
        s.feed(wire(),N)
        self.assertFalse(s.health(key,N)['alert_ready'])
        s.feed(wire(),N+NS)
        self.assertTrue(s.health(key,N+10*NS)['alert_ready'])
        self.assertEqual(s.health(key,N+10*NS,fresh_ns=NS)['reason'],'stale')
        self.assertFalse(s.feed(wire(),N+10*NS)[0]['alert_ready'])
        self.assertEqual(s.feed(b'non-depth-auction',N+11*NS,cas=True),[])
        self.assertFalse(s.link.ready(key))
        self.assertEqual(s.audit[-1]['reason'],'auction_isolated')

    def test_saved_gap_scope(self):
        folder=self.root/'raw'/'mux'
        with Archive(folder,CASES['future'][:4]) as w:
            s=self.slot('future','pe',archives={'NSE_FNO:900002':w},domain='fixture')
            for seq,name in [(1,'future'),(2,'pe'),(3,'future'),(6,'future')]:
                s.feed(wire(name),N+seq,seq=seq)
        gaps=[r for r in records(folder) if r['kind']=='sequence_gap']
        self.assertEqual(len(gaps),1)
        self.assertEqual(json.loads(gaps[0]['payload']),dict(first=4,last=5,count=2))
        self.assertNotIn('source_sequence_gap',[e.get('reason') for e in events(folder)])

    def test_master_revision(self):
        p=self.root/'master'/DAY/'detailed.csv'
        p.write_bytes(p.read_bytes()+b' ')
        with self.assertRaises(ValueError):load_master(self.root/'master',DAY,self.master.revision)

