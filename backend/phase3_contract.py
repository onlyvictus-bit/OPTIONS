"""Offline v2 bridge. Native depth sizes are never implicitly shares or lots."""
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from fractions import Fraction
from hashlib import sha256
import json
import struct
import zlib
from phase1_master import IST
from phase25_ring import number

def positive(value):
    if isinstance(value,bool) or not isinstance(value,(int,float,str,Decimal)) or len(str(value))>64:
        raise ValueError('invalid decimal')
    try:
        d=Decimal(str(value))
    except InvalidOperation as exc:
        raise ValueError('invalid decimal') from exc
    if not d.is_finite() or not Decimal('1e-12')<=d<=Decimal('1e18') or d.as_tuple().exponent < -12:
        raise ValueError('unsupported precision')
    return Fraction(d)


def binding(meta,level,calendar_revision):
    """Bind the historical contract, never a symbol search or a current master."""
    code=meta['instrument']
    kind='equity' if code=='EQUITY' else 'future' if code.startswith('FUT') else 'option' if code.startswith('OPT') else None
    if not kind or type(level)!=int or level not in (5,20,200):
        raise ValueError('unsupported book')
    tick=positive(meta['tick_size'])
    return dict(segment=meta['exchange_segment'],native_id=meta['security_id'],symbol=meta['symbol'],
                kind=kind,code=code,expiry=meta['expiry'],right=meta.get('side'),
                strike=str(meta['strike']) if 'strike' in meta else None,
                underlying=meta.get('underlying'),lot=number(meta['lot_size'],1),
                tick_num=number(tick.numerator,1),tick_den=number(tick.denominator,1),
                trading_date=meta['trading_date'],master=meta['revision'],calendar=calendar_revision,
                qty_unit='unknown',source_depth=level,price_encoding='float32' if level==5 else 'float64')


def match(c,item):
    if (type(item.get('lot_size'))!=int or item['lot_size']!=c['lot'] or
        item.get('instrument_type')!=c['kind'] or item.get('security_id')!=c['native_id'] or
        item.get('exchange_segment')!=c['segment'] or item.get('symbol')!=c['symbol'] or
        item.get('side')!=c['right'] or item.get('expiry')!=c['expiry'] or
        positive(item.get('tick_size'))!=Fraction(c['tick_num'],c['tick_den']) or
        (item.get('strike') is None)!=(c['strike'] is None) or
        (c['strike'] is not None and positive(item['strike'])!=positive(c['strike']))):
        raise ValueError('dated master mismatch')


def level_rows(book,c,depth):
    tick=Fraction(c['tick_num'],c['tick_den'])
    best=[]
    rows=[]
    for side in ('bid','ask'):
        levels=book[side+'s']
        if not 0<len(levels)<=c['source_depth']:raise ValueError('width')
        prior=None
        for i,row in enumerate(levels):
            ticks=positive(row['price'])/tick
            if ticks.denominator!=1 or ticks>=2**63:raise ValueError('off-grid price')
            px=ticks.numerator
            if prior is not None and (px>=prior if side=='bid' else px<=prior):raise ValueError('order')
            if not i:best.append(px)
            prior=px
            qty=row['size']
            if type(qty)!=str or not qty.isascii() or not qty.isdigit() or len(qty)>10 or qty.startswith('0'):
                raise ValueError('quantity')
            size=int(qty)
            if size>=2**32 or number(row['orders'])>=2**32:raise ValueError('wire width')
            if i<depth:rows.append(dict(side=side,px_ticks=px,qty=size,orders=row['orders']))
    if best[0]>=best[1]:raise ValueError('locked or crossed')
    return rows


def contract_revision(c):
    return sha256(json.dumps(c,sort_keys=True,ensure_ascii=True).encode()).hexdigest()


def snapshot(row,*,run,elapsed_ns,precision_ns,revision,source,depth=None):
    """Collector supplies the commit clock and run. No inference from wall-clock time."""
    c=row['contract']
    book=row['book']
    market=c['segment']+':'+c['native_id']
    stamp=number(book['observed_at'],1)
    if stamp>=2**63 or stamp!=max(row['bid_ns'],row['ask_ns']):raise ValueError('receipt')
    dt=datetime.fromtimestamp(stamp//10**9,timezone.utc)
    s=row['session']
    if (source not in ('synthetic','relay','import') or not isinstance(run,str) or not run.strip() or
        number(revision,1)>=2**32 or row['level']!=c['source_depth'] or book['market']!=market or
        row['master_revision']!=c['master'] or row['calendar_revision']!=c['calendar'] or
        not s['continuous'] or s['phase']!='CONTINUOUS' or s['trading_date']!=c['trading_date'] or
        dt.astimezone(IST).date().isoformat()!=c['trading_date'] or dt.date().isoformat()!=s['utc_date'] or
        (c['expiry'] and c['expiry']<c['trading_date'])):raise ValueError('binding or session')
    seq=row['source_seq']
    if seq is not None:number(seq)
    if row['sequence_scope']!=('connection' if seq is not None else 'unknown'):raise ValueError('sequence evidence')
    width=c['source_depth'] if depth is None else depth
    if type(width)!=int or width not in (c['source_depth'],min(20,c['source_depth'])):raise ValueError('retention')
    session=dict(trading_date=s['trading_date'],utc_date=s['utc_date'],phase='continuous',
                 initial_balance=s['initial_balance'],calendar_revision=c['calendar'],master_revision=c['master'])
    dataset=contract_revision(c)
    header=dict(version=2,run=run,instrument=market,revision=revision,channel='book',
                epoch=number(row['epoch'],1),ordinal=number(row['ordinal'],1),subindex=number(row['subindex']),
                exchange_ns=None,received_ns=stamp,elapsed_ns=number(elapsed_ns),receipt_precision_ns=number(precision_ns,1),
                first_seq=seq,last_seq=seq,sequence_scope=row['sequence_scope'],source=source,
                adapter_revision='phase23-v1',dataset_revision=dataset,feature_revision='of-core-v2',
                session=session,time_basis='receipt',watermark_ns=None)
    if header['subindex']>=2**32:raise ValueError('subindex')
    body=dict(kind='snapshot',source_depth=c['source_depth'],depth_per_side=width,
              truncated=max(len(book['bids']),len(book['asks']))>width,
              book=dict(model='MBP',rows=level_rows(book,c,width)))
    return dict(header=header,body=body)


def verify_projection(event,projection):
    h=event['header']
    body=event['body']
    rows=body['book']['rows']
    if (projection['schema_version']!=2 or projection['source_version']!=2 or
        projection['market']!=h['instrument'] or projection['source_depth']!=body['source_depth'] or
        projection['master_revision']!=h['session']['master_revision'] or
        projection['calendar_revision']!=h['session']['calendar_revision'] or
        any(projection[k]!=h[k] for k in ('received_ns','exchange_ns','subindex','epoch','elapsed_ns','adapter_revision','dataset_revision'))):
        raise ValueError('Rust projection identity')
    keep=projection['recorded_depth']
    if projection['rows']!=[r for side in ('bid','ask') for r in [v for v in rows if v['side']==side][:keep]]:
        raise ValueError('Rust projection depth')
    bid=rows[0]
    ask=next(r for r in rows if r['side']=='ask')
    expected=positive(projection['tick'])*Fraction(bid['px_ticks']*ask['qty']+ask['px_ticks']*bid['qty'],bid['qty']+ask['qty'])
    if abs(positive_micro(projection['microprice'])-expected)>Fraction(1,10**15):
        raise ValueError('DepthLens microprice')


def positive_micro(value):
    d=Decimal(value)
    if not d.is_finite() or d<=0 or d.as_tuple().exponent < -28:raise ValueError('microprice')
    return Fraction(d)


def columns(event,contract,frame,*,size_only=False):
    """One bounded, atomic MBP snapshot. V1 column transport with v2 logical metadata."""
    h=event['header']
    body=event['body']
    rows=body['book']['rows']
    p=frame.provenance
    if (frame.stamp!=h['received_ns'] or frame.stream.epoch!=h['epoch'] or
        frame.stream.market!=h['instrument'] or not p or p.source_seq!=h['last_seq'] or
        p.wire_subindex!=h['subindex'] or body['source_depth']!=contract['source_depth']):
        raise ValueError('transport binding')
    payload=bytearray()
    length=0
    spans=[]
    for name,fmt in [('px_ticks','q'),('qty','Q'),('orders','I')]:
        width=struct.calcsize('<'+fmt)*len(rows)
        spans.append([name,length,width])
        length+=width
        if size_only:continue
        payload.extend(struct.pack('<'+str(len(rows))+fmt,*(r[name] for r in rows)))
    wide={'received_ns','elapsed_ns','receipt_precision_ns','ordinal','epoch','first_seq','last_seq','exchange_ns','watermark_ns'}
    hdr={k:str(v) if k in wide and v is not None else v for k,v in h.items()}
    instrument={k:str(v) if k in ('tick_num','tick_den','lot') else v for k,v in contract.items()}
    identity=[frame.stream.stream,frame.stream.market,str(frame.stream.epoch),frame.stream.revision,
              str(frame.stream.generation),frame.stream.tick]
    meta=[1,hdr,instrument,identity,str(frame.seq),str(p.archive_ordinal),str(p.book_subindex),
          len(rows),sum(r['side']=='bid' for r in rows),length,spans]
    raw=json.dumps(meta,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()
    if size_only:return 4+len(raw)+(-4-len(raw))%8+length+4
    # The checksum covers both the metadata and the typed payload.
    crc=zlib.crc32(payload,zlib.crc32(raw))
    return struct.pack('<I',len(raw))+raw+bytes((-4-len(raw))%8)+payload+struct.pack('<I',crc)
