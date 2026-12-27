"""Independent offline OHLC and classified tape. Plot at receipt, never before."""
from contextlib import closing
from decimal import Decimal
import hashlib,json,sqlite3

def source_id(folder):
    with closing(sqlite3.connect((folder/'capture.sqlite').as_uri()+'?mode=ro',uri=True)) as db:
        parts=[s for s, in db.execute('select revision from segments order by first')]
    return hashlib.sha256(''.join(parts).encode('ascii')).hexdigest()

def attach(folder,instrument,body,rev):
    p=folder/'market.json'
    if p.is_symlink():raise ValueError('linked evidence')
    try:
        with p.open('rb') as f:data=f.read(16*1024*1024+1)
    except FileNotFoundError:return body,rev
    if len(data)>16*1024*1024:raise ValueError('oversized evidence')
    src=json.loads(data)
    if (not isinstance(src,dict) or src.get('schema')!=1 or src.get('instrument')!=instrument
            or src.get('source_id')!=source_id(folder) or not isinstance(src.get('bars'),list)
            or not isinstance(src.get('trades'),list)):raise ValueError('mismatched evidence')
    tick=Decimal(str(instrument['tick_size']))
    def price(v):return type(v) in (int,float) and 0<v<1e12 and Decimal(str(v))%tick==0
    def integer(v):return type(v) is int and 0<=v<2**53
    frames=json.loads(body)['frames']
    first=frames[0]['mapper']['time']
    end=frames[-1]['mapper']['time']
    for a,b in zip(frames,frames[1:]):
        if a['mapper']['time']==b['mapper']['time']:
            end=a['mapper']['time']
            break
    bars=[]
    last=-1
    for row in src['bars']:
        if not isinstance(row,list) or len(row)!=7:raise ValueError('invalid bar')
        t,o,h,l,c,v,receipt=row
        if (not integer(t) or t<=last or t%60000 or not all(map(price,(o,h,l,c))) or
            h<max(o,c) or l>min(o,c) or not integer(v) or not integer(receipt) or receipt<t+60000):
            raise ValueError('invalid closed bar')
        last=t
        if first<=t and receipt<=end:bars.append(row)
    trades=[]
    ids=set()
    last=-1
    for r in src['trades']:
        if not isinstance(r,dict) or set(r)!={'id','exchange','received','side','price','quantity','is_estimated'}:
            raise ValueError('invalid trade')
        if (not isinstance(r['id'],str) or not 1<=len(r['id'])<=96 or r['id'] in ids
            or not integer(r['exchange']) or not integer(r['received']) or r['exchange']>r['received']
            or r['received']<last or r['side'] not in ('buy','sell') or not price(r['price'])
            or not integer(r['quantity']) or r['quantity']==0 or type(r['is_estimated']) is not bool):
            raise ValueError('invalid trade provenance')
        last=r['received']
        ids.add(r['id'])
        if first<=last<=end:trades.append(r)
    evidence=json.dumps(dict(bars=bars,trades=trades),allow_nan=False,separators=(',',':')).encode()
    return body[:-1]+b',"evidence":'+evidence+b'}',hashlib.sha256(rev.encode()+data).hexdigest()
