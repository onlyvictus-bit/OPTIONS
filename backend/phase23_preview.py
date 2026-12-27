"""Isolated, credential-free Lane for the original chart. Uses synthetic data only."""
from contextlib import contextmanager
from pathlib import Path
import tempfile,json
import uvicorn
from phase1_master import archive_csv,load_master
from phase23_slots import Request,plan,NS
from phase23_adapter import Archive,Slot
from phase2_preview import BASE,Preview,CASES,generate,create_app
from phase1_sync_check import T

DAY='2025-12-24'
def fixture_master(folder):
    folder.mkdir(parents=True,exist_ok=True)
    source=folder/'fixture.csv'
    with source.open('x',encoding='ascii') as f:
        f.write('EXCH_ID,SEGMENT,SECURITY_ID,INSTRUMENT,SYMBOL_NAME,LOT_SIZE,TICK_SIZE,SM_EXPIRY_DATE,OPTION_TYPE,STRIKE_PRICE\n')
        for name,(seg,sid,_,tick,_,_,lot,kind,side) in CASES.items():
            exchange,section={'NSE_EQ':('NSE','E'),'NSE_FNO':('NSE','D'),'MCX_COMM':('MCX','M')}[seg]
            symbol='SYNTH-SYNC' if name=='ce' else 'SYNTH-'+name.upper()
            code={'equity':'EQUITY','future':'FUTIDX','option':'OPTIDX'}[kind]
            exp='' if kind=='equity' else '2026-01-27'
            f.write(f"{exchange},{section},{sid},{code},{symbol},{lot},{tick},{exp},{side or ''},{25000 if side else ''}\n")
    rev=archive_csv(folder,DAY,source,tick_unit='INR')
    return load_master(folder,DAY,rev)

def fixture_slot(master,names,**settings):
    requests=[Request(*CASES[name][:3],pinned=True) for name in names]
    allocation=plan(requests,capacity=1,external=0,eligible={r.key for r in requests})
    if allocation.blocked:raise ValueError('fixture needs another slot')
    calendar={DAY:{r.segment:[['PRE_OPEN','09:00','09:15'],['CONTINUOUS','09:15','15:30'],
                              ['CLOSING_AUCTION','15:30','15:40']] for r in requests}}
    return Slot(allocation,0,master,calendar,**settings)

def build(root,*,archive_type=Archive,replay_factory=None):
    root.mkdir(parents=True,exist_ok=True)
    master=fixture_master(root.parent/'master')
    preview=Preview(CASES['ce'][:4])
    status=dict(synthetic=True,books=0,warmed=0,master=master.revision)
    @contextmanager
    def writer(folder,identity,*,save_depth):
        with archive_type(folder,identity,save_depth=save_depth) as archive:
            key=':'.join(identity[:2])
            slot=fixture_slot(master,['ce'],archives={key:archive})
            preview.domain_policy={'domain':'synthetic-sequence','coverage':'complete',
                                     'calendars':{slot.revision:slot.calendar}}
            slot.connect(T*10**6,T*10**6+3600*NS,domain='synthetic-sequence')
            instrument=json.loads((folder/'instrument.json').read_text())
            class Input:
                last=T*10**6
                @property
                def index_failure(self):return archive.index_failure
                def append(self,raw,stamp,seq):
                    self.last=stamp
                    if 'pong' not in slot.tick(stamp,ping=True):raise RuntimeError('heartbeat')
                    row,=slot.feed(raw,stamp,seq=seq)
                    # Synthetic source clock, one millisecond receipt resolution.
                    row.update(run='fixture-'+master.revision,elapsed_ns=stamp-T*10**6,precision_ns=10**6,
                               source='synthetic',revision=1)
                    status['books']+=1
                    status['warmed']+=int(slot.link.ready(key))
                    status.update(epoch=row['epoch'],calendar=row['calendar_revision'],phase=row['session']['phase'],
                                  level=row['level'],saved=archive.retention.depth,market=row['book']['market'])
                    preview.accept(raw,stamp,row['saved_ordinal'],seq,instrument,validated=row)
                    status.update(contract_version=2,qty_unit=row['contract']['qty_unit'],
                                  source_scope=row['sequence_scope'],microprice_verified=len(preview.canonical))
                    return row['saved_ordinal']
            source=Input()
            try:yield source
            finally:slot.stop(source.last)
    try:preview.folder=generate(root,writer=writer)
    finally:preview.close()
    options={}
    if replay_factory is not None:
        options['replay_page']=replay_factory(preview.folder,status)
    app=create_app(root,preview=preview,adapter_status=status,**options)
    return app,preview

if __name__=='__main__':
    with tempfile.TemporaryDirectory(dir=BASE/'phase2') as tmp:
        app,_=build(Path(tmp)/'raw')
        uvicorn.run(app,host='127.0.0.1',port=18145,access_log=False)
