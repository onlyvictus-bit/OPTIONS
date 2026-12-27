"""Offline original LMF chart. Full display is ephemeral. Disk replay comes from DuckDB."""
import json,tempfile,subprocess
from pathlib import Path
from collections import deque
from fastapi import HTTPException
import uvicorn
from phase1_chart_server import create_app
from phase1_binary import Decoder
from phase1_depth_index import frame,encode
from phase1_sync import attach
from phase1_sync_check import generate,KEY
from phase1_index_instruments import CASES
from phase2_depth import limit

BASE=Path(__file__).resolve().parent
CORE=BASE/'phase2/target/debug/of-core.exe'

class Preview:
    key='synthetic-memory'
    def __init__(self,spec,save_depth=20):
        self.decoder=Decoder(*spec)
        self.saved=min(limit(save_depth),self.decoder.level)
        self.frames=deque(maxlen=300)
        self.projections=deque(maxlen=300)
        self.instrument=None
        self.folder=None
        self.previous=None
        self.engine=subprocess.Popen([str(CORE)]+(['--save-200'] if save_depth==200 else []),
                                     stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf-8')
    def close(self):
        self.engine.stdin.close()
        try:
            if self.engine.wait(timeout=10):raise ValueError('projection rejected')
        finally:self.engine.stdout.close()
    def accept(self,raw,stamp,ordinal,seq,instrument,*,validated=None):
        if self.previous is not None and (seq!=self.previous+1 or stamp<self.last):
            self.decoder.reset()
            self.frames.clear()
            self.projections.clear()
        self.previous,self.last=seq,stamp
        self.instrument=instrument
        if validated is not None:
            if (validated['packet']!=raw or validated['saved_ordinal']!=ordinal or
                    validated['book']['observed_at']!=stamp or validated['source_seq']!=seq):
                raise ValueError('adapter identity')
            books=[(validated['subindex'],validated['book'])]
            revision=dict(adapter_revision='phase23-v1',master_revision=validated['master_revision'],
                          calendar_revision=validated['calendar_revision'],epoch=validated['epoch'])
        else:
            books=enumerate(self.decoder.feed(raw,stamp))
            revision=dict(adapter_revision='offline-v2',epoch=1)
        for i,book in books:
            req=dict(version=2,book=book,tick=str(self.decoder.step),level=self.decoder.level,
                     ordinal=ordinal,subindex=i,**revision)
            self.engine.stdin.write(json.dumps(req,allow_nan=False)+'\n')
            self.engine.stdin.flush()
            projected=json.loads(self.engine.stdout.readline())
            if (projected['recorded_depth']!=self.saved or projected['market']!=self.decoder.market or
                projected['ordinal']!=ordinal or projected['subindex']!=i or
                projected['display_bids']!=len(book['bids']) or projected['display_asks']!=len(book['asks'])):
                raise ValueError('projection mismatch')
            self.projections.append(projected)
            event=dict(book=book,ingest_ts_ns=stamp,epoch=revision["epoch"],seq_no=ordinal,source_seq=seq,subindex=i)
            self.frames.append(frame(event,instrument,self.decoder.level))
    def catalog(self):
        d=self.decoder
        return dict(key=self.key,symbol=f"{self.instrument['symbol']} · RAM {d.level} / saved {self.saved}",
                    segment=d.segment,sid=d.sid,level=d.level)
    def read(self,start,limit,lo,hi):
        rows=[r for r in self.frames if (lo or 0)<=int(r['map']['data']['ingest_ts_ns'])<(hi if hi is not None else 2**63)]
        chosen=rows[start:start+limit]
        if not chosen:raise HTTPException(416,'No complete book in this range')
        body=encode(dict(key=self.key,start=start,more=start+limit<len(rows),frames=chosen,
                         gapBefore=None,gapAfter=None,volatile=True,recorded_depth=self.saved))
        return json.loads(attach(self.folder,self.instrument,body,'memory')[0])

def build(root):
    root.mkdir(parents=True,exist_ok=True)
    preview=Preview(CASES['ce'][:4])
    try:preview.folder=generate(root,preview=preview)
    finally:preview.close()
    return create_app(root,preview=preview),preview

if __name__=='__main__':
    with tempfile.TemporaryDirectory(dir=BASE/'phase2') as tmp:
        app,preview=build(Path(tmp)/'raw')
        print('OFFLINE_READY',preview.catalog(),flush=True)
        uvicorn.run(app,host='127.0.0.1',port=18144,access_log=False)
