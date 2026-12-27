"""Full-width seek gate in memory only, without writing a 200-level archive."""
from phase24_store import pa,pq,SCHEMA,Encoder,Decoder,NS
from phase1_index_instruments import CASES,packet
from phase1_binary import Decoder as Feed
from phase24_load import START
from time import perf_counter
from pathlib import Path
from statistics import fmean
import struct,json

def measure():
    case=CASES['ce']
    feed=Feed(*case[:4])
    enc=Encoder(case[3])
    rows=[]
    observations=[]
    data=bytearray(packet(case,0,START//NS))
    for i in range(512):
        stamp=START+i*10_000_000
        struct.pack_into('<I',data,20+(i%200)*16,1+i)
        book,=feed.feed(bytes(data),stamp)
        kind,payload=enc.encode(book)
        rows.append(dict(kind=kind,payload=payload,seq_no=i+1,ingest_ts_ns=stamp))
        b,a=(int(book[s][0]['size']) for s in ('bids','asks'))
        observations.append((b-a)/(b+a))
    assert sum(r['kind']=='key' for r in rows)==1
    sink=pa.BufferOutputStream()
    pq.write_table(pa.Table.from_pylist(rows,schema=SCHEMA),sink,compression='zstd')
    batch=sink.getvalue()
    samples=[]
    for _ in range(10):
        start=perf_counter()
        decoder=Decoder(case[3])
        warmed=[]
        for r in pq.ParquetFile(pa.BufferReader(batch)).read(use_threads=False).to_pylist():
            result=decoder.apply(r['kind'],r['payload'],feed.market,r['ingest_ts_ns'])
            b,a=(int(result[s][0]['size']) for s in ('bids','asks'))
            warmed.append((b-a)/(b+a))
        imbalance=fmean(warmed[-32:])
        samples.append(1000*(perf_counter()-start))
        assert result==book and imbalance==fmean(observations[-32:]) and len(result['asks'])==len(result['bids'])==200
    stats=dict(width=200,storage='RAM',deltas=511,warmup=32,samples_ms=samples,worst_ms=max(samples))
    Path('outputs/phase24/seek200.json').write_text(json.dumps(stats,indent=2))
    print(stats)
    assert max(samples)<1000
    print('FULL_WIDTH_OK')
if __name__=='__main__':measure()
