"""Conformance using generated packets, never live data. Requires the offline phase3 example."""
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import pyarrow as pa
import pyarrow.parquet as pq
from phase23_preview import fixture_master,fixture_slot,CASES,T,NS
from phase1_index_instruments import packet
from phase3_contract import match,snapshot
from phase3_store import TradeConflict,unique_events,instrument,write_bundle,read_bundle,validate,digest

class Contract(unittest.TestCase):
    def setUp(self):
        temp=TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root=Path(temp.name)
        self.master=fixture_master(self.root/'master')

    def fixture(self,name='ce'):
        case=CASES[name]
        slot=fixture_slot(self.master,[name])
        now=T*10**6
        slot.connect(now,now+3600*NS,domain='test')
        row,=slot.feed(packet(case,0,T//1000),now,seq=1)
        return row

    def event(self,row,**kwargs):
        return snapshot(row,run='test',revision=1,elapsed_ns=0,precision_ns=1000000,source='synthetic',**kwargs)

    def test_domains_and_exports(self):
        a,b=self.fixture(),self.fixture('pe')
        items=[instrument(i['contract'],1) for i in (a,b)]
        first=self.event(a,depth=20)
        def seq(e,i,j):
            return dict(e,header=dict(e['header'],ordinal=i,first_seq=j,last_seq=j))
        second=seq(self.event(b),2,2)
        third=seq(first,3,3)
        validate(items,[first,second,third],conformance=True)
        with self.assertRaisesRegex(ValueError,'connection range 2-2'):
            validate(items,[first,seq(second,2,3)])
        with self.assertRaisesRegex(ValueError,'connection range 2-2'):
            validate(items,[first,third])
        filtered={'domain':'one','coverage':'filtered'}
        path=self.root/'subset'
        pin=write_bundle(path,items,[first,third],policy=filtered)
        self.assertEqual(read_bundle(path,pin)[1],[first,third])
        with self.assertRaises(ValueError):read_bundle(path,dict(pin,policy={}))
        validate(items,[first,seq(second,2,1)],policy={'connections':{second['header']['instrument']:'second'}})
        for event in (first,second,third):event['header']['sequence_scope']='instrument'
        validate(items,[first,seq(second,2,1),seq(third,3,2)])
        with self.assertRaises(ValueError):validate(items,[first,second,third])

    def test_confirmed_and_anonymous_trades(self):
        row=self.fixture()
        items=[instrument(row['contract'],1)]
        def trade(i,s,trade_id='T1',qty=10):
            h=dict(self.event(row)['header'],ordinal=i,first_seq=s,last_seq=s,channel='trades',
                   sequence_scope='channel' if s is not None else 'unknown')
            return dict(header=h,body=dict(kind='trade',px_ticks=100,qty=qty,trade_id=trade_id,
                     aggressor='unknown',is_estimated=False,from_ordinal=None,to_ordinal=None))
        first=trade(1,1)
        dup=trade(2,1)
        with self.assertRaisesRegex(ValueError,'duplicate'):validate(items,[first,dup])
        with self.assertRaisesRegex(ValueError,'channel range 2-2'):validate(items,[first,trade(2,3,'T2')])
        invalid=self.root/'invalid'
        with self.assertRaises(TradeConflict) as conflict:
            write_bundle(invalid,items,[first,trade(2,1,qty=999)])
        self.assertFalse(invalid.exists())
        self.assertEqual([r['body']['qty'] for r in conflict.exception.quarantine],[10,999])
        path=self.root/'tape'
        pin=write_bundle(path,items,[first,dup,trade(3,2,'T2')])
        self.assertEqual([e['header']['ordinal'] for e in read_bundle(path,pin)[1]],[1,3])
        twins=[trade(1,None,None),trade(2,None,None)]
        self.assertEqual(list(unique_events(twins)),twins)
        validate(items,twins)
        with self.assertRaises(ValueError):validate(items,[trade(1,2),trade(2,1,'T2')])

    def test_native_bounds_and_dates(self):
        a=self.fixture()
        items=[instrument(a['contract'],1)]
        event=self.event(a,depth=20)
        h=event['header']
        for patch in [dict(received_ns=1,receipt_precision_ns=1),dict(exchange_ns=1),
                      dict(session=dict(h['session'],utc_date='2025-12-25')),
                      dict(received_ns=h['received_ns']+1),dict(receipt_precision_ns=0)]:
            with self.assertRaises(ValueError):validate(items,[dict(event,header=dict(h,**patch))])
        slot=fixture_slot(self.master,['ce'])
        policy={'calendars':{slot.revision:slot.calendar}}
        validate(items,[event],policy=policy)
        with self.assertRaisesRegex(ValueError,'calendar window'):
            validate(items,[dict(event,header=dict(h,received_ns=h['received_ns']+7*3600*NS))],policy=policy)
        with self.assertRaisesRegex(ValueError,'calendar hash'):
            validate(items,[event],policy={'calendars':{slot.revision:{}}})
        row=event['body']['book']['rows'][0]
        row['qty']=2**32-1
        validate(items,[event],conformance=True)
        row['qty']+=1
        with self.assertRaises(ValueError):validate(items,[event])

    def test_dated_identity(self):
        row=self.fixture()
        item=dict(exchange_segment='NSE_FNO',security_id='900003',symbol='SYNTH-SYNC',instrument_type='option',
                  tick_size=.05,lot_size=50,expiry='2026-01-27',side='CE',strike=25000)
        match(row['contract'],item)
        for key,value in dict(side='PE',strike=25050,expiry='2026-02-01',lot_size=25,tick_size=.1,
                              symbol='OTHER',security_id='900004',exchange_segment='BSE_FNO',instrument_type='future').items():
            with self.subTest(key=key),self.assertRaises(ValueError):
                match(row['contract'],dict(item,**{key:value}))
        for key,value in [('master_revision','other'),('calendar_revision','changed'),('sequence_scope','instrument')]:
            with self.assertRaises(ValueError):self.event(dict(row,**{key:value}))

    def test_dynamic_depth_and_exact_roundtrip(self):
        for name,case in CASES.items():
            with self.subTest(name=name):
                row=self.fixture(name)
                c=row['contract']
                self.assertEqual(c['right'],case[-1])
                self.assertEqual(c['qty_unit'],'unknown')
                full=self.event(row)
                self.assertEqual(len(full['body']['book']['rows']),2*case[4])
                if case[2]>20:
                    binding=[instrument(c,1)]
                    with self.assertRaises(ValueError):write_bundle(self.root/name,binding,[full])
                    full_root=self.root/(name+'-full')
                    pin=write_bundle(full_root,binding,[full],save_depth=200)
                    self.assertEqual(read_bundle(full_root,pin)[1],[full])
                saved=self.event(row,depth=min(20,case[2]))
                self.assertEqual(len(saved['body']['book']['rows']),2*min(20,case[4]))
                self.assertEqual(saved['body']['truncated'],case[4]>20)
                saved['header']['ordinal']=2**63+13
                target=self.root/name
                instruments=[instrument(c,1)]
                manifest=write_bundle(target,instruments,[saved])
                self.assertEqual(read_bundle(target,manifest),(instruments,[saved]))
                self.assertTrue(pa.types.is_uint64(pq.read_schema(target/'events.parquet').field('ordinal').type))
                with self.assertRaises(FileExistsError):write_bundle(target,instruments,[saved])
                with self.assertRaises(ValueError):self.event(row,depth=201)

    def test_relabelled_storage(self):
        row=self.fixture()
        event=self.event(row,depth=20)
        for i,key,bad in [(1,'right','PE'),(0,'lot_quanta',25),(1,'strike','25001'),(1,'source_depth',20)]:
            pair=instrument(row['contract'],1)
            pair[i][key]=bad
            with self.assertRaises(ValueError):validate([pair],[event])

    def test_corruption_and_missing_rows(self):
        row=self.fixture('pe')
        root=self.root/'bundle'
        pin=write_bundle(root,[instrument(row['contract'],1)],[self.event(row)])
        p=root/'levels.parquet'
        t=pq.read_table(p)
        for changed in [t.slice(1),pa.concat_tables([t,t.slice(0,1)]),t.take([0,0]+list(range(2,t.num_rows)))]:
            pq.write_table(changed,p)
            with self.assertRaises(ValueError):read_bundle(root,pin)
            pin['files']['levels']=digest(p)
            with self.assertRaises(ValueError):read_bundle(root,pin)

    def test_malformed_book(self):
        for field,value in [('price','135.001'),('size','0'),('size','-3'),('size','1.5'),
                            ('orders',True),('orders',2**32),('price','135.05')]:
            row=self.fixture()
            row['book']['bids'][0][field]=value
            with self.assertRaises(ValueError):self.event(row)

    def test_models_and_atomic_edits(self):
        row=self.fixture('future')
        instruments=[instrument(row['contract'],1)]
        for model in ['MBP','MBO']:
            e=self.event(row)
            book=e['body']['book']
            book['model']=model
            if model=='MBO':
                for i,v in enumerate(book['rows']):
                    del v['orders']
                    v.update(order_id=str(i),priority=None)
            level=book['rows'][0]
            delta=dict(header=dict(e['header'],ordinal=2,first_seq=2,last_seq=2),
                       body=dict(kind='delta',base_seq=1,edits=dict(model=model,rows=[
                        dict(op='replace' if model=='MBO' else 'set',row=dict(level,qty=11))])))
            root=self.root/model
            pin=write_bundle(root,instruments,[e,delta])
            self.assertEqual(read_bundle(root,pin)[1],[e,delta])
            wrong=deepcopy(delta)
            wrong['body']['edits']['rows'].append(dict(op='delete',row=dict(level,px_ticks=1,qty=0)))
            with self.assertRaises(ValueError):validate(instruments,[e,wrong])
            with self.assertRaises(ValueError):validate(instruments,[e,dict(delta,header=dict(delta['header'],last_seq=7,first_seq=7))])
            if model=='MBP':
                bad=deepcopy(e)
                bad['body']['book']['rows'][0]['px_ticks']=book['rows'][20]['px_ticks']
                with self.assertRaises(ValueError):validate(instruments,[bad])

    def test_gap_and_trade_lanes(self):
        row=self.fixture()
        e=self.event(row,depth=20)
        instruments=[instrument(row['contract'],1)]
        h=e['header']
        gap=dict(kind='gap',id='gap-1',phase='open',reason='sequence',first_missing=2,last_missing=4,missing_count=3,
                 last_good=1,next_good=None)
        opened=dict(header=dict(h,ordinal=2,first_seq=None,last_seq=None,sequence_scope='unknown'),body=gap)
        recovered=dict(header=dict(h,ordinal=3,epoch=2,first_seq=5,last_seq=5),body=e['body'])
        close=dict(header=dict(opened['header'],ordinal=4,epoch=2),body=dict(gap,phase='close',next_good=3))
        direct=dict(header=dict(h,channel='trades',ordinal=5,epoch=2,first_seq=6,last_seq=6),body=dict(kind='trade',px_ticks=123,qty=100,
                    aggressor='unknown',trade_id=None,is_estimated=False,from_ordinal=None,to_ordinal=None))
        inferred=dict(header=dict(h,channel='inferred',ordinal=6,epoch=2,first_seq=None,last_seq=None,sequence_scope='unknown'),body=dict(direct['body'],is_estimated=True,from_ordinal=3,to_ordinal=5))
        events=[e,opened,recovered,close,direct,inferred]
        root=self.root/'gaps'
        pin=write_bundle(root,instruments,events)
        self.assertEqual(read_bundle(root,pin)[1],events)
        with self.assertRaises(ValueError):validate(instruments,events[:3])
        shifted=deepcopy(events[:4])
        shifted[2]['header'].update(sequence_scope='instrument',first_seq=3,last_seq=3)
        with self.assertRaises(ValueError):validate(instruments,shifted)
        reset=deepcopy(events[:4])
        reset[2]['header'].update(first_seq=3,last_seq=3)
        with self.assertRaisesRegex(ValueError,'recovery sequence'):validate(instruments,reset)
        with self.assertRaises(ValueError):validate(instruments,reset,policy={'resets':{'3':'default'}})
        root=self.root/'reset'
        pin=write_bundle(root,instruments,reset,policy={'domain':'old','resets':{'3':'new'}})
        self.assertEqual(read_bundle(root,pin)[1],reset)
        with self.assertRaises(ValueError):validate(instruments,[e,opened,close])
        with self.assertRaises(ValueError):validate(instruments,[dict(inferred,header=dict(inferred['header'],channel='trades'))])
        with self.assertRaises(ValueError):validate(instruments,[e,e])
        for i,k,v in [(5,'from_ordinal',1),(3,'id','other'),(1,'last_good',0),(3,'next_good',1)]:
            changed=deepcopy(events)
            changed[i]['body'][k]=v
            with self.assertRaises(ValueError):validate(instruments,changed)
        with self.assertRaises(ValueError):validate(instruments,[e,recovered])
