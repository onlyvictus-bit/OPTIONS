"""Offline parity gate for full input and retained replay. No broker endpoints."""
import hashlib,json,subprocess,tempfile,copy,struct
from pathlib import Path
from decimal import Decimal
from phase24_load import START,STEP,generate,CASES
from phase23_preview import fixture_master,fixture_slot
from phase24_journal import Journal
from phase24_store import project,Reader,NS

EXE=Path(__file__).parent/'phase2/target/debug/examples/phase25.exe'

def features(requests):
    data=''.join(json.dumps(r,separators=(',',':'))+'\n' for r in requests)
    result=subprocess.run([str(EXE)],input=data.encode(),capture_output=True,timeout=120)
    if result.returncode:raise RuntimeError(result.stderr)
    return [json.loads(x) for x in result.stdout.splitlines()]

def verify(root,name='ce',count=1200):
    spec=CASES[name]
    key=':'.join(spec[:2])
    master=fixture_master(root/'master')
    def request(book,ordinal,epoch,level):
        # One complete book per submitted envelope. The wire ask index is
        # not the book subindex within that envelope.
        return dict(version=2,book=book,tick=spec[3],level=level,ordinal=ordinal,
            epoch=epoch,subindex=0,master_revision=master.revision,
            calendar_revision=slot.revision,adapter_revision='phase23-v1')
    raw=root/'source'
    before=[]
    digest=hashlib.sha256()
    with Journal(raw,spec[:4],incremental=False) as j:
        slot=fixture_slot(master,[name],archives={key:j})
        slot.connect(START,START+3600*NS)
        source=generate(spec,False)
        for i in range(count):
            stamp=START+i*STEP+(NS if i>=count//2 else 0)
            if i==count//2:
                slot.disconnect(stamp-NS)
                slot.connect(stamp,START+3600*NS)
                before.append(None)
            payload=next(source)
            row,=slot.feed(payload,stamp)
            book=row['book']
            assert len(book['bids'])==len(book['asks'])==200
            assert row['saved_ordinal'] is not None
            # Directly compare the retained region against the binary packet.
            for side,offset in [('bids',12),('asks',3224)]:
                for n,x in enumerate(book[side][:20]):
                    assert struct.unpack_from('<dII',payload,offset+16*n)==(float(x['price']),int(x['size']),x['orders'])
            before.append(request(book,row['saved_ordinal'],row['epoch'],200))
        slot.stop(stamp)
        j.flush()
        assert j.health()['loss'] is None
    left=features(before)
    project(raw,root/'hot',slot.calendar)
    r=Reader(root/'hot')
    assert r.m['rejected_rows_count']==0 and r.m['meta']['level']==20
    assert [g['reason'] for g in r.m['gaps']]==['history_begins_here','disconnect','stopped']
    after=[]
    for event in r.events():
        if event['kind']=='gap':
            if event['reason']=='disconnect':after.append(None)
            continue
        assert event['kind']=='book' and event['subindex']==0
        b=event['book']
        a=before[len(after)]
        assert a['book']['observed_at']==event['ingest_ts_ns']==b['observed_at']
        assert a['ordinal']==event['seq_no'] and a['epoch']==event['epoch'],(a['epoch'],event['epoch'])
        for side in ('bids','asks'):assert b[side]==a['book'][side][:20]
        after.append(request(b,event['seq_no'],event['epoch'],20))
    right=features(after)
    assert len(left)==len(right)==len(after)==count+1
    prior=None
    nonzero=0
    for req,x,y in zip(after,left,right,strict=True):
        assert x==y,(x,y)
        if req is None:
            assert x is None
            digest.update(b'gap')
            prior=None
            continue
        b,a=[req['book'][side][0] for side in ('bids','asks')]
        bp,ap=Decimal(b['price']),Decimal(a['price'])
        bq,aq=int(b['size']),int(a['size'])
        assert abs(Decimal(y['microprice'])-(bp*aq+ap*bq)/(bq+aq))<Decimal('1e-20')
        if prior is None:assert y['ofi'] is None
        else:
            ob,oa,u,v=prior
            expected=(bq-u if bp==ob else bq if bp>ob else -u)-(aq-v if ap==oa else aq if ap<oa else -v)
            assert y['ofi']==expected
            nonzero+=int(expected!=0)
        prior=bp,ap,bq,aq
        digest.update(bytes.fromhex(y['state']))
    assert nonzero>0
    for idx,match in [(19,False),(20,True),(199,True)]:
        changed=copy.deepcopy(before[0])
        changed['book']['asks'][idx]['orders']+=1
        assert (features([changed])[0]==left[0])==match
    return dict(instrument=key,books=count,levels=count*40,nonzero_ofi=nonzero,
        final_input=left[-1]['state'],final_replay=right[-1]['state'],timeline=digest.hexdigest(),
        disconnects=1,retained_per_side=20,input_per_side=200)

if __name__=='__main__':
    if not __debug__:raise RuntimeError('assertions required')
    with tempfile.TemporaryDirectory() as tmp:
        report=verify(Path(tmp))
        print(json.dumps(report,indent=2))
        print('PHASE25_PARITY_OK')


