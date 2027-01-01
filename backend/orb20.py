"""Local Mapper host. No credentials, broker client, vault, or recorder control calls."""
import asyncio,math,time,datetime as dt,re,threading
from collections import deque
from itertools import groupby
from pathlib import Path
from fastapi import FastAPI,WebSocket,Request,HTTPException
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
W=Path(__file__).resolve().parent
IST=dt.timezone(dt.timedelta(hours=5,minutes=30))
ORIGIN='http://127.0.0.1:18108'
class InvalidSnapshot(ValueError):pass
def require(condition,reason='Invalid market observation'):
 if not condition:raise InvalidSnapshot(reason)
MAX_HISTORY_KEYS=32
MAX_DEPTH_KEYS=3
SEGMENTS={'IDX_I':0,'NSE_EQ':1,'NSE_FNO':2,'MCX_COMM':5,'BSE_EQ':4,'BSE_FNO':8,'NSE_CURRENCY':3,'BSE_CURRENCY':7}
archive_errors=0
def positive(x):return type(x) in (int,float) and 0<x<2**53
def whole(x):return type(x)==int and 0<=x<2**53
def valid_instrument(i):
 if not isinstance(i,dict) or not all(isinstance(i.get(k),str) and 0<len(i[k])<=80 for k in ('exchange_segment','symbol','security_id')):return False
 if not (i['exchange_segment'] in SEGMENTS and i['security_id'].isascii() and i['security_id'].isdigit() and positive(i.get('tick_size'))):return False
 if i.get('expiry') is not None:
    try:dt.date.fromisoformat(i['expiry'])
    except (TypeError,ValueError):return False
 return i.get('side') in (None,'','CE','PE','CALL','PUT') and (bool(i.get('expiry')) and positive(i.get('strike')) if i.get('side') else i.get('strike') in (None,0))
FRESH_MS=15000
def current_stamp(stamp,now):
 return whole(stamp) and -2000<=now-stamp<=FRESH_MS

def normalize(payload,now):
 s=payload['status']; f=payload['feed']; inst=s['instrument']
 require(s['trading_enabled'] is False,'Read-only mode required')
 require(s['connected'] is True,'ORB disconnected')
 require(f['state'] in ('CONNECTED','STALE'),'Feed disconnected')
 receipt=f.get('last_received_at_ms')
 if receipt is not None:require(current_stamp(receipt,now),'Stale ORB receipt')
 seg=inst['exchange_segment'];sid=inst['security_id'];tick=inst['tick_size'];lot=inst.get('lot_size')
 require(valid_instrument(inst) and seg==f['exchange_segment'],'Instrument segment mismatch')
 require(isinstance(sid,str) and sid.isascii() and sid.isdigit() and sid==f['security_id'],'Security ID mismatch')
 require(positive(tick) and (lot is None or whole(lot) and lot>0),'Invalid tick or lot')
 symbol=inst['symbol'];require(isinstance(symbol,str) and 0<len(symbol)<=80 and symbol==f['symbol'],'Symbol mismatch')
 session=s.get('market_session') or {}
 require(session.get('known') is True and session.get('open') is True,'Session not open')
 require(f['depth_state']=='RECEIVED','Depth not received')
 b=f['book'];d=b['level']
 require(whole(d) and 1<=d<=4096 and whole(f['depth_level']) and d==f['depth_level'],'Depth width mismatch')
 require(b['security_id']==sid and (b['exchange_segment']==seg or whole(b['exchange_segment']) and b['exchange_segment']==SEGMENTS[seg]),'Book identity mismatch')
 stamp=b['received_at_ms'];require(current_stamp(stamp,now),'Stale book time')
 day=dt.datetime.fromtimestamp(stamp/1000,IST).date().isoformat()
 require(day==session['day'],'Session day mismatch')
 def clean(rows,sign):
    require(isinstance(rows,list) and 0<len(rows)<=d,'Invalid side length')
    out=[];pad=False
    for r in rows:
        p,q,n=r['price'],r['quantity'],r['orders']
        require(whole(q) and whole(n) and max(q,n)<=4294967295,'Invalid quantity or order count')
        if p==0 and q==n==0:pad=True;continue
        require(not pad and positive(p) and q>0 and abs(round(p/tick)*tick-p)<max(1e-6,tick*.001),'Invalid price grid or padding')
        p=round(round(p/tick)*tick,8)
        require(not out or sign*(p-out[-1]['price'])>0,'Unsorted or repeated price')
        out.append(dict(price=p,quantity=q,orders=n))
    require(out,'Empty side')
    return out
 bids,asks=clean(b['bids'],-1),clean(b['asks'],1)
 require(bids[0]['price']<asks[0]['price'],'Locked or crossed book')
 require(f.get('ticks'),'Waiting for trade observation')
 t=f['ticks'][-1]
 require(whole(t['volume']) and positive(t['price']) and whole(t['time']) and whole(t['received_at_ms']),'Invalid trade fields')
 # Last execution time can remain unchanged across many fresh quote packets.
 # A provider STALE flag alone is never sufficient evidence of a usable book.
 trade_age=now-t['time']*1000
 require(trade_age>=-2000,'Future last trade')
 limit=f.get('stale_after_seconds')
 if f['state']=='STALE':
    require(positive(limit) and trade_age>limit*1000,'Stale ORB trade')
 book_only=trade_age>FRESH_MS or f['state']=='STALE'
 if book_only:
    require(current_stamp(receipt,now) and receipt>=stamp and current_stamp(t['received_at_ms'],now)
            and not f.get('last_error') and not f.get('disconnect_code') and f.get('real_trading_enabled',False) is False
            and bool(f['stream_id']),'Stale ORB receipt')
 require(abs(stamp-t['received_at_ms'])<=3000,'Book and trade receipt times differ')
 require(whole(f['cursor']) and isinstance(f['stream_id'],str),'Invalid cursor or stream')
 require(dt.datetime.fromtimestamp(t['time'],IST).date().isoformat()==day,'Trade day mismatch')
 meta=dict(symbol=symbol,security_id=sid,exchange_segment=seg,tick_size=tick,lot_size=lot)
 if seg.endswith('_FNO') or inst.get('expiry') or inst.get('side'):
    require(lot is not None and dt.date.fromisoformat(inst['expiry']).isoformat()>=day,'Missing lot or expired contract')
    meta['expiry']=inst['expiry']
    if inst.get('side'):
        require(positive(inst['strike']),'Invalid strike')
        meta.update(side=inst['side'],strike=inst['strike'])
 data=dict(timestamp=stamp,last_trade_ms=t['time']*1000,source='orb',instrument=meta,depth=dict(buy=bids,sell=asks),ltp=t['price'],volume=t['volume'],level=d)
 if book_only:data['book_only']=True
 if whole(t.get('open_interest')) and not seg.endswith('_EQ'):data['oi']=t['open_interest']
 mapper=dict(symbol=symbol,time=stamp,bids=[[r['price'],r['quantity']] for r in bids],asks=[[r['price'],r['quantity']] for r in asks])
 return dict(mapper=mapper,map=dict(data=data))
def identity(i):
 return tuple(i.get(k) or '' for k in ('exchange_segment','security_id','symbol','expiry','side','strike','tick_size'))
def with_volume(values,bar):
 volume=bar.get('volume')
 return values+[volume] if type(volume) in (int,float) and 0<=volume<2**53 else values
def archives():
 global archive_errors
 import sys,json,sqlite3
 from contextlib import closing
 sys.path.insert(0,str(W/'recorder'))
 from app.dhan_daily import read_rows
 result={}
 for path in sorted(W.glob('*.sqlite3')):
    try:
        if path.is_symlink() or path.resolve().parent!=W:continue
        with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)) as db:
            records=db.execute('select metadata from instrument limit 2').fetchall()
        require(len(records)==1)
        i=json.loads(records[0][0])
        require(valid_instrument(i))
        bars={}
        for row in read_rows(path,'history',limit=750):
            for b in row['data']['bars']:
                t=b['time'];v=[b[k] for k in ('open','high','low','close')]
                if whole(t) and t%60==0 and all(map(positive,v)) and min(v)==v[2] and max(v)==v[1] and t+60<=row['received_at']:bars[t*1000]=with_volume(v,b)
        ticks=[]
        for row in read_rows(path,'ticks',limit=3000):
            r=row['data']
            if whole(r['time']) and positive(r['price']):ticks.append([r['time']*1000,r['price']])
        from recorded_depth import load_depth
        try:frames=load_depth(path)
        except Exception:
            archive_errors+=1
            frames=[]
        old=depth_cache.get(identity(i))
        if frames and (not old or frames[-1]['mapper']['time']>old[-1]['mapper']['time']):
            depth_cache[identity(i)]=frames
            if len(depth_cache)>MAX_DEPTH_KEYS:
                del depth_cache[min(depth_cache,key=lambda key:depth_cache[key][-1]['mapper']['time'])]
        entry=result.setdefault(identity(i),{'bars':{},'ticks':[]})
        entry['bars'].update(bars);entry['ticks'].extend(ticks)
        if len(entry['bars'])>750:entry['bars']=dict(sorted(entry['bars'].items())[-750:])
        if len(entry['ticks'])>3000:entry['ticks']=sorted(entry['ticks'],key=lambda a:a[0])[-3000:]
        if len(result)>MAX_HISTORY_KEYS:
            del result[next(k for k in result if k not in depth_cache)]
    except Exception:
        # A damaged or incompatible copy must never stop the passive reader.
        archive_errors+=1
        continue
 return {k:dict(bars=[[t,*v] for t,v in sorted(x['bars'].items())[-750:]],ticks=sorted(x['ticks'],key=lambda a:a[0])[-3000:]) for k,x in result.items()}
depth_cache={}
def archive_selection(i):
 # Older chart handovers omitted the cash lot. Recover only a unanimous,
 # exact archive identity for display. Never alter a live contract or infer a lot.
 if i.get('lot_size') is not None or i.get('exchange_segment') not in ('NSE_EQ','BSE_EQ') or i.get('expiry') or i.get('side'):return i
 key=identity(i);rows=depth_cache.get(key)
 if not rows:return i
 lot=rows[-1]['map']['data']['instrument'].get('lot_size')
 if not whole(lot) or lot<1:return i
 for row in rows:
    d=row['map']['data'];meta=d['instrument']
    if d['source']!='archive' or identity(meta)!=key or meta.get('lot_size')!=lot:return i
 return dict(i,lot_size=lot)

def recorded_depth():
 i=chosen()
 if not i:return []
 return depth_cache.get(identity(i),[])
catalog={}
revisions={}
history_dir=None
def history_path(i):
 import hashlib,json
 return history_dir/(hashlib.sha256(json.dumps(identity(i)).encode()).hexdigest()+'.json')

def store_history(i,entry):
 global archive_errors
 if history_dir is None:return
 import os,json,tempfile
 try:
    history_dir.mkdir(exist_ok=True)
    if history_dir.is_symlink():raise ValueError()
    path=history_path(i)
    with tempfile.NamedTemporaryFile('w',dir=history_dir,delete=False) as f:
        json.dump(dict(instrument=i,bars=entry['bars']),f,allow_nan=False,separators=(',',':'))
        f.flush();os.fsync(f.fileno())
    os.replace(f.name,path)
 except (OSError,ValueError,TypeError):archive_errors+=1

def restore_history(stamp):
 global archive_errors
 import json
 if history_dir is None or not history_dir.is_dir() or history_dir.is_symlink():return
 for path in sorted(history_dir.glob('*.json'),key=lambda p:p.stat().st_mtime)[-MAX_HISTORY_KEYS:]:
    try:
        require(not path.is_symlink() and path.stat().st_size<=1024*1024)
        data=json.loads(path.read_bytes());i=data['instrument']
        require(valid_instrument(i) and history_path(i)==path and isinstance(data['bars'],list))
        rows=[dict(time=t//1000,open=a,high=b,low=c,close=d,volume=v) for t,a,b,c,d,v in data['bars']
              if whole(t) and t%60000==0 and type(v) in (float,int) and 0<=v<2**53]
        require(rows and capture(i,rows,stamp,'Saved provider',persist=False))
    except (OSError,TypeError,ValueError,KeyError,OverflowError):archive_errors+=1

def capture(i,rows,stamp,source,*,persist=True):
 if not valid_instrument(i) or not isinstance(rows,list):return False
 key=identity(i)
 entry=catalog.get(key,{})
 bars={r[0]:r for r in entry.get('bars',[])}
 count=0
 for b in rows[-3000:]:
    if not isinstance(b,dict):continue
    t=b.get('time');v=[b.get(k) for k in ('open','high','low','close')]
    if whole(t) and t>0 and t%60==0 and (t+60)*1000<=stamp and all(map(positive,v)) and min(v)==v[2] and max(v)==v[1]:
        bars[t*1000]=with_volume([t*1000,*v],b);count+=1
 if not count:return False
 updated={**entry,'bars':[bars[t] for t in sorted(bars)[-1500:]],'origin':source}
 if updated!=entry:
    catalog.pop(key,None)
    catalog[key]=updated;revisions[key]=revisions.get(key,0)+1
    if persist and any(len(r)==6 for r in updated['bars']):
        store_history({k:i.get(k) for k in ('exchange_segment','security_id','symbol','expiry','side','strike','tick_size','lot_size')},
                      dict(bars=[r for r in updated['bars'] if len(r)==6]))
    if len(catalog)>MAX_HISTORY_KEYS:
        protected={key,identity(buf.selection or {}),*depth_cache}
        if preview:protected.add(identity(preview[0]))
        oldest=next(k for k in catalog if k not in protected)
        del catalog[oldest]
        revisions.pop(oldest,None)
 return True
preview=None
def orb_history(obj,stamp):
 global preview
 i=obj.get('instrument')
 if not isinstance(i,dict):return
 if not capture(i,obj.get('bars'),stamp,'ORB history'):return
 # A delayed history request cannot displace a selected live book.
 if buf.view(stamp).get('frame') or identity(i)==identity(buf.selection or {}):
    preview=None
    return
 preview=({k:i.get(k) for k in ('exchange_segment','security_id','symbol','expiry','strike','side','tick_size')},identity(buf.selection or {}),buf.seq)
def chosen():
 global preview
 if preview:
    if buf.seq==preview[2] and identity(buf.selection or {})==preview[1] and not buf.view(clock()).get('frame'):return preview[0]
    preview=None
 return buf.selection
def display():
 state=buf.view(clock());i=chosen()
 if i and identity(i)!=identity(buf.selection or {}):
    state=dict(status='History only / waiting for matching feed',seq=buf.seq)
 return state,i
# Bound both observation count and memory for wide books. Keep in sync with dhan-history.ts.
def depth_limit(width):
 return max(2,min(1200,120000//width))

class Buffer:
 def __init__(self):
    self.cash_warm=None;self.cash_version=None;self.cash_task=None;self.cash_key=None;self.chain_task=None;self.chain_key=None;self.session_end=None
    self.gap_reasons={};self.quarantined_receipts=0;self.frames=deque(maxlen=depth_limit(5));self.selection=None;self.epoch=0;self.key=None;self.seq=0;self.error='Waiting for ORB';self.cursor=-1;self.last_tick=None
    self.anchor=[];self.reconnects=0;self.recovered=0
    self.stale=0;self.duplicates=0;self.rejected=0;self.last_rejection=None;self.reasons={}
 def recover_window(self,payload,latest):
    # Cursor counts entries in ORB's rolling tick window, not chart publications.
    # Verify the entire retained anchor against the cursor shift, and require a
    # full matching book on each row. No interpolation or cross-session joins.
    f=payload['feed'];delta=f['cursor']-self.cursor
    if (not self.frames or self.error or not self.anchor or not 1<delta<=self.frames.maxlen or
        f.get('incremental') is not False or f.get('reconnects',0)!=self.reconnects or
        f.get('last_error') or f.get('disconnect_code') or f.get('real_trading_enabled',False) is not False):
        return None
    try:
        ticks=f['ticks'];book=f['book'];head=ticks[-1]
        if (ticks[-delta-len(self.anchor):-delta]!=self.anchor or
            head['received_at_ms']!=book['received_at_ms'] or
            any(head[k]!=book[k] for k in ('bids','asks'))):return None
        previous=self.frames[-1]['map']['data'];result=[];quarantined=0
        prior_stamp=previous['timestamp'];missing=False;holes=0;intervals=0
        # ORB may publish intermediate ladder edits under one receipt. Preserve
        # valid distinct events. A torn receipt may supply only its validated
        # terminal depth, never a trade estimate or a synthetic replacement.
        for stamp,group in groupby(ticks[-delta:],lambda t:t['received_at_ms']):
            if not whole(stamp) or not prior_stamp<=stamp<=book['received_at_ms']:return None
            prior_stamp=stamp
            if 'opening_ms' in latest and stamp<latest['opening_ms']:return None
            chunk=[];prior=previous;torn=False
            for t in group:
                if t.get('level',book['level'])!=book['level']:return None
                if t is head:
                    d=latest
                else:
                    hist=dict(f,ticks=[t],book=dict(book,bids=t['bids'],asks=t['asks'],received_at_ms=stamp),
                              last_received_at_ms=stamp,state='CONNECTED')
                    try:row=normalize(dict(payload,feed=hist),stamp)
                    except InvalidSnapshot as exc:
                        if str(exc)!='Unsorted or repeated price':raise
                        torn=True;d=None;continue
                    d=row['map']['data'];d['epoch']=self.epoch
                    if 'opening_ms' in latest:d['opening_ms']=latest['opening_ms']
                if d['last_trade_ms']<prior['last_trade_ms'] or d['volume']<prior['volume']:torn=True
                changed=any(d.get(k)!=prior.get(k) for k in d.keys()|prior.keys() if k not in ('gapBefore','book_only'))
                if t is not head and changed:chunk.append(row)
                # The validated head travels separately. Never emit it twice.
                if t is head and not changed and chunk:chunk.pop()
                prior=d
            if d is None:
                # No coherent end of receipt. Isolate this hole, retaining
                # valid neighbours on both sides of the exact boundary.
                missing=True;quarantined+=1;continue
            if d['volume']<previous['volume'] or d['last_trade_ms']<previous['last_trade_ms']:return None
            if torn:
                if stamp==previous['timestamp']:return None
                quarantined+=1
                d['book_only']=True
                chunk=[] if t is head else [row]
            if missing:
                edge=chunk[0]['map']['data'] if chunk else d
                edge.update(gapBefore=True,book_only=True)
                missing=False;holes+=1
            elif chunk and stamp-previous['timestamp']>5000:
                chunk[0]['map']['data']['gapBefore']=True;intervals+=1
            result.extend(chunk);previous=d
        if intervals:self.gap_reasons['receipt interval over 5s']=self.gap_reasons.get('receipt interval over 5s',0)+intervals
        if holes:self.gap_reasons['invalid terminal ladder']=self.gap_reasons.get('invalid terminal ladder',0)+holes
        self.quarantined_receipts+=quarantined
        return result
    except (TypeError,KeyError,IndexError,ValueError,OverflowError,AttributeError,OSError):
        return None
 def remember_window(self,f):
    self.reconnects=f.get('reconnects',0)
    self.anchor=f['ticks'][-16:] if f.get('incremental') is False else []
 def ingest(self,payload,now):
    try:
        f=payload['feed'];s=payload['status'];i=s['instrument']
        require(valid_instrument(i) and all(i[k]==f.get(k) for k in ('security_id','exchange_segment','symbol')),'Selection and feed differ')
        selection={k:i.get(k) for k in ('exchange_segment','security_id','symbol','expiry','strike','side','tick_size','lot_size')}
        if s['market_session'].get('known') is True and s['market_session'].get('open') is False:
            self.selection=selection
        k=(f['stream_id'],i['exchange_segment'],i['security_id'],f['depth_level'],s['market_session']['day'],s.get('generation'))
        k+=(i['symbol'],i['tick_size'],i.get('lot_size'),i.get('expiry'),i.get('side'),i.get('strike'))
        same=self.key==k
        require(whole(f['cursor']) and (not same or f['cursor']>=self.cursor),'Out of order cursor')
        if same and not f['ticks'] and f['incremental'] and self.last_tick and f['cursor']==self.cursor:
            payload={**payload,'feed':{**f,'ticks':[self.last_tick]}}
        row=normalize(payload,now)
        session=s['market_session']
        window=session.get('window')
        end=None
        if isinstance(window,list) and len(window)==2 and all(whole(n) for n in window) and 0<=window[0]<window[1]<=1440:
            midnight=dt.datetime.fromisoformat(session['day']).replace(tzinfo=IST)
            opening=int(midnight.timestamp())*1000+window[0]*60000
            require(opening<=row['mapper']['time']<opening+(window[1]-window[0])*60000,'Book outside session')
            row['map']['data']['opening_ms']=opening
            end=opening+(window[1]-window[0])*60000
        if not same:
            self.key=k;self.frames=deque(maxlen=depth_limit(f['depth_level']));self.epoch+=1
        row['map']['data']['epoch']=self.epoch
        recovered=self.recover_window(payload,row['map']['data']) if same else None
        if self.frames:
            prev=self.frames[-1]['map']['data'];new=row['map']['data']
            require(new['timestamp']>=prev['timestamp'] and new['volume']>=prev['volume'] and new['last_trade_ms']>=prev['last_trade_ms'],'Regressing timestamp or volume')
            # Aging across the threshold does not create a new quote or cursor conflict.
            duplicate=all(new.get(k)==prev.get(k) for k in new.keys()|prev.keys() if k not in ('gapBefore','book_only'))
            if f['cursor']==self.cursor and (not duplicate or self.error=='Conflicting cursor'):
                self.error='Conflicting cursor';self.rejected+=1;self.last_rejection=self.error
                self.reasons[self.error]=self.reasons.get(self.error,0)+1
                return False
            if duplicate and not recovered:
                self.session_end=end
                self.remember_window(payload['feed'])
                if f.get('provider_bars'):capture(i,f['provider_bars'],now,'ORB provider')
                self.duplicates+=1
                self.cursor=f['cursor']
                self.error='';return False
        if not same or self.error or f.get('reconnects',0)!=self.reconnects:self.cash_version=None
        self.selection=selection
        self.session_end=end
        if f.get('provider_bars'):capture(i,f['provider_bars'],now,'ORB provider')
        if recovered:
            self.frames.extend(recovered);self.seq+=len(recovered);self.recovered+=len(recovered)
        if same:
            if self.error:self.mark_gap(row,'interrupted feed')
            elif f.get('reconnects',0)!=self.reconnects:self.mark_gap(row,'reconnect')
            elif f['cursor']>self.cursor+1 and recovered is None:self.mark_gap(row,'unverified cursor window')
            elif self.frames and not row['map']['data'].get('gapBefore') and row['mapper']['time']-self.frames[-1]['mapper']['time']>5000:self.mark_gap(row,'receipt interval over 5s')
        self.remember_window(payload['feed'])
        self.cursor=f['cursor'];self.last_tick=payload['feed']['ticks'][-1]
        self.seq+=1;self.frames.append(row);self.error='';return True
    except (ValueError,KeyError,TypeError,IndexError,OverflowError,OSError,AttributeError) as exc:
        session=payload.get('status',{}).get('market_session') if isinstance(payload,dict) and isinstance(payload.get('status'),dict) else None
        self.error='Market closed' if isinstance(session,dict) and session.get('known') is True and session.get('open') is False else 'No valid current ORB book'
        if self.error!='Market closed':
            if isinstance(exc,InvalidSnapshot) and str(exc).startswith('Stale'):
                self.stale+=1;self.error=str(exc)
            else:self.rejected+=1
            self.last_rejection=str(exc) if isinstance(exc,InvalidSnapshot) else 'Missing or malformed snapshot fields'
            self.reasons[self.last_rejection]=self.reasons.get(self.last_rejection,0)+1
        return False
 def mark_gap(self,row,reason):
    row['map']['data']['gapBefore']=True
    self.gap_reasons[reason]=self.gap_reasons.get(reason,0)+1
 def backfill(self,seen):
    # Each accepted snapshot increments seq exactly once. This deque is cleared
    # on session, contract, generation, stream or depth change. The head travels separately.
    start=self.seq-len(self.frames)+1
    return [dict(seq=n,frame=row) for n,row in enumerate(self.frames,start)
            if seen<n<self.seq]
 def view(self,now):
    last=self.frames[-1] if self.frames else None
    if last and not self.error and self.session_end is not None and now>=self.session_end:
        return dict(status='Market closed',seq=self.seq)
    if self.error or not last or not current_stamp(last['mapper']['time'],now):
        return dict(status=self.error or 'Stale ORB snapshot',seq=self.seq)
    d=last['map']['data']
    if not d.get('book_only') and not current_stamp(d['last_trade_ms'],now):
        # Do not mutate an accepted frame retained for replay.
        last={**last,'map':{'data':dict(d,book_only=True)}}
    return dict(status='ORB',seq=self.seq,frame=last,trade_fresh=not last['map']['data'].get('book_only',False))
buf=Buffer()
app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
app.add_middleware(TrustedHostMiddleware,allowed_hosts=['127.0.0.1'])
@app.middleware('http')
async def local(request:Request,call_next):
 r=await call_next(request)
 r.headers['Cache-Control']='no-store'
 # Only the chart document may be embedded by the local replay workspace.
 # Keep every other response non-embeddable, including direct navigation.
 embedded=(request.method=='GET' and request.url.path=='/' and request.url.query=='feed=orb'
           and request.headers.get('sec-fetch-dest')=='iframe' and r.status_code==200)
 ancestor='http://127.0.0.1:63863' if embedded else "'none'"
 r.headers['Content-Security-Policy']="default-src 'self'; connect-src 'self' ws://127.0.0.1:18108 http://127.0.0.1:18100; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; frame-ancestors "+ancestor
 return r
def clock():return int(time.time()*1000)
@app.websocket('/stream')
async def stream(ws:WebSocket):
 if ws.headers.get('origin')!=ORIGIN:return await ws.close(code=1008)
 await ws.accept()
 seen=None;sent=0
 try:
    while True:
        state,i=display();key=(state['seq'],state['status'],identity(i or {}),revisions.get(identity(i or {}),0))
        if option_hub and i and i.get('exchange_segment')=='MCX_COMM':
            info=option_hub.notice()
            state['options']=info
            key+=((info['at'],info['error'],(info['batch'] or {}).get('received_at_ms')),)
        if cash_link and i and i.get('exchange_segment') in CASH_SEGMENTS:
            state['cashVersion']=buf.cash_version if 'frame' in state else None
            key+=(state['cashVersion'],)
        if i and (seen is None or seen[2:4]!=key[2:4]):
            state['selection']=i if 'frame' in state else archive_selection(i)
            state['archive']=catalog.get(key[2],{})
            state['hasDepth']=key[2] in depth_cache
        if seen!=key or time.monotonic()-sent>=8:
            if 'frame' in state and (seen is None or seen[1]!='ORB' or seen[0]+1<state['seq']):
                suffix=buf.backfill(seen[0] if seen and seen[1]=='ORB' else 0)
                if suffix:state['backfill']=suffix
                state['history']=[[r['map']['data']['last_trade_ms'],r['map']['data']['ltp']] for r in buf.frames if not r['map']['data'].get('book_only')]
            sent=time.monotonic()
            await asyncio.wait_for(ws.send_json(state),2);seen=key
        # Wake on close even when the displayed book has not changed.
        try:
            message=await asyncio.wait_for(ws.receive(),.2)
        except asyncio.TimeoutError:
            continue
        if message['type']=='websocket.disconnect':return
        await ws.close(code=1008)
        return
 except Exception:return
app.get('/recorded-depth')(recorded_depth)
def recording_id(rows):
 i=rows[-1]['map']['data']['instrument']
 return i['exchange_segment']+'-'+i['security_id']+'-'+str(rows[-1]['mapper']['time'])
@app.get('/recordings')
def recordings():
 return [dict(key=recording_id(rows),symbol=rows[-1]['mapper']['symbol'],segment=rows[-1]['map']['data']['instrument']['exchange_segment'],depth=rows[-1]['map']['data']['level'],end=rows[-1]['mapper']['time']) for rows in depth_cache.values() if rows]
@app.get('/archive.json')
def archive_read(key:str):
 for rows in depth_cache.values():
    if rows and recording_id(rows)==key:return rows
 raise HTTPException(404,'No such local recording')
@app.get('/source')
async def health():
 state,i=display()
 state['passive_map']=map_only
 state['cash_publisher']='unconfigured' if not cash_link else 'available' if buf.cash_version and 'frame' in state else 'waiting'
 state['options_mode']=('independent' if option_hub.file else 'shared') if option_hub else 'legacy'
 if _calendar_status:state['chart_calendar']=dict(_calendar_status)
 state.update(quarantined_receipts=buf.quarantined_receipts,depth_limit=buf.frames.maxlen,gap_reasons=buf.gap_reasons,classified_trades=False,forced_liquidations=False,
              recovered_books=buf.recovered,retained_books=len(buf.frames),stale_observations=buf.stale,reasons=buf.reasons,last_rejection=buf.last_rejection,epoch=buf.epoch,duplicates=buf.duplicates,rejected=buf.rejected,archive_errors=archive_errors,
              history_keys=len(catalog),depth_keys=len(depth_cache),reader_open=browser_lock.locked(),fresh='frame' in state)
 if i:
    entry=catalog.get(identity(i),{})
    state.update(origin=entry.get('origin','local' if entry else 'unavailable'),selected=i['symbol'],history=len(entry.get('bars',[])),
                 recorded_depth=identity(i) in depth_cache,segment=i['exchange_segment'])
 row=state.pop('frame',None)
 if row:
    d=row['map']['data']
    if buf.key and whole(buf.key[5]):state['generation']=buf.key[5]
    state.update(instrument=dict(d['instrument']),symbol=d['instrument']['symbol'],level=d['level'],bids=len(d['depth']['buy']),asks=len(d['depth']['sell']),received=d['timestamp'])
 return state
# One explicit, read-only pull from the existing ORB service. No start,
# subscription, history, order or credential route is exposed by this adapter.
def commodity_copy(read,expected):
 def context():
    snap=read('snapshot',{})
    # Recheck on BOTH sides of the chain pull. A chart fallback is never
    # permission to use a different instrument, a stale book or yesterday's hours.
    if map_only and snap['status']['market_session'].get('known') is False:
        stamp=clock()
        snap=resolve_calendar(snap,stamp)
        require(snap['status']['market_session'].get('open') is True,'Session unavailable')
        normalize(snap,stamp)
    status=snap['status'];i=status['instrument'];feed=snap['feed']
    require(status['connected'] is True and status['trading_enabled'] is False and
            status['market_session']['known'] is True and status['market_session']['open'] is True,'Session unavailable')
    require(valid_instrument(i) and i['exchange_segment']=='MCX_COMM' and i['instrument']=='FUTCOM' and
            not i.get('side') and identity(i)==identity(expected) and
            all(i[k]==feed[k] for k in ('symbol','security_id','exchange_segment')),'MCX selection changed')
    if feed['state']=='STALE':
        require(normalize(snap,clock())['map']['data'].get('book_only'),'No fresh commodity quote')
    else:require(feed['state']=='CONNECTED','Feed disconnected')
    require(feed['stream_id'] and whole(feed['cursor']) and
            whole(status['generation']),'Fresh connected future required')
    return status['generation'],feed['stream_id'],status['market_session'],i,feed['cursor']
 generation,stream,session,i,cursor=context()
 body=dict(symbol=i['symbol'],expected_id=i['security_id'])
 def bound(reply):
    require(reply['generation']==generation and identity(reply['instrument'])==identity(i),'Future or generation changed')
    return reply
 directory=bound(read('commodity-options',body))
 matched=directory['matched_expiries']
 require(matched and len(set(matched))==len(matched),'No verified future expiry link')
 rows=[]
 for expiry in sorted(matched):
    require(session['day']<=expiry<=i['expiry'],'Invalid option expiry')
    legs=[x for x in directory['contracts'] if x['expiry']==expiry]
    require(legs,'No listed contracts')
    r=bound(read('commodity-chain',dict(body,expiry=expiry)))
    c=r['options'];at=clock()
    require(c['basis']=='MCX_FUTURE' and c['expiry']==expiry and c['future_expiry']==i['expiry'] and
            c['reference_id']==i['security_id'] and c['symbol']==i['symbol'],'Unlinked commodity chain')
    rows.append(dict(received_at=r['received_at'],at=at,contracts=legs,options=c))
 after=context()
 require(after[:3]==(generation,stream,session) and after[4]>=cursor,'Stream reset during read')
 return dict(schema='orb-mcx-v1',generation=generation,symbol=i['symbol'],id=i['security_id'],future=i['expiry'],
             closeMinute=session['window'][1],at=clock(),matched=matched,series=rows)

def read_commodity(expected):
 return bridge_read(lambda read:commodity_copy(read,expected),('snapshot','commodity-options','commodity-chain'))

def depth_failure(status,envelope):
 # Only return fixed public categories, never upstream text or session details.
 raw=envelope if isinstance(envelope,dict) else {}
 message=raw.get('detail') or raw.get('error') or raw.get('message')
 if isinstance(message,dict):message=message.get('message')
 if status==429 or message=='Quote cooldown.':return HTTPException(429,'Quote cooldown')
 reasons={'Select one market check.':(501,'Relay lacks commodity depth'),
    'Commodity session changed.':(409,'Commodity session changed'),
    'Session changed.':(409,'Commodity session changed'),
    'Unlinked contract.':(409,'Contract mapping changed'),
    'Specify an exact option pair.':(409,'Invalid contract identity'),
    'Invalid contract identity.':(409,'Invalid contract identity'),
    'Invalid commodity quote batch.':(502,'Invalid quote batch')}
 return HTTPException(*reasons.get(message if isinstance(message,str) else '',(502,'Relay declined depth')))

def bridge_read(task,actions):
 # An isolated browser supplies only the local bridge origin. No ORB UI scripts,
 # account routes, subscriptions, or credentials run in this context.
 from playwright.sync_api import sync_playwright
 origin='http://127.0.0.1:5197'
 market='http://127.0.0.1:8771/market/'
 allowed={market+name for name in actions}
 with sync_playwright() as pw:
    browser=pw.chromium.launch()
    try:
        page=browser.new_page(service_workers='block')
        def route(r):
            req=r.request
            if req.url==origin+'/':return r.fulfill(status=200,content_type='text/html',body='<html></html>')
            if req.method in ('POST','OPTIONS') and req.url in allowed:return r.continue_()
            r.abort()
        page.route('**/*',route)
        page.route_web_socket('**/*',lambda ws:ws.close())
        page.context.grant_permissions(['local-network-access'],origin=origin)
        page.goto(origin+'/',timeout=8000)
        def read(action,body):
            require(market+action in allowed,'Disallowed market operation')
            value=page.evaluate('''async ([url,body])=>{
              const r=await fetch(url,{method:'POST',body:JSON.stringify(body),credentials:'omit',
                cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000),
                headers:{'Content-Type':'application/json','X-Trade-Vision':'market-data'}});
              if(!r.ok){
                if(body.kind!=='commodity-depth'||!url.endsWith('/context'))throw Error('Bridge refused read');
                const err=await r.json().catch(()=>null);
                return {failure:r.status,envelope:err};
              }
              const x=await r.json();return x.data??x;
            }''',[market+action,body])
            if action=='context' and isinstance(value,dict) and 'failure' in value:
                raise depth_failure(value['failure'],value.get('envelope'))
            return value
        return task(read)
    finally:browser.close()

@app.post('/orb-mcx')
async def commodity_snapshot(request:Request):
 if request.headers.get('origin')!=ORIGIN or request.headers.get('x-mapper')!='mcx-read':
    raise HTTPException(403)
 # All requests run on the host event loop. Share one read without
 # allowing a tab closing to cancel a read that other tabs are awaiting.
 if option_hub:
    if not option_hub.current():raise HTTPException(409,'No fresh shared chain')
    return option_hub.chain
 initial=buf.selection
 def key():
    return (buf.epoch,identity(buf.selection or {}))
 expected=key()
 def current():
    return key()==expected and 'frame' in buf.view(clock())
 if not initial or initial.get('exchange_segment')!='MCX_COMM' or initial.get('side') or not current():
    raise HTTPException(409,'Fresh matching MCX future required')
 async def fetch():
    try:return 200,await asyncio.to_thread(read_commodity,initial)
    except InvalidSnapshot:return 409,'MCX session or contract changed'
    except Exception:return 503,'Read-only MCX chain unavailable'
 task=buf.chain_task
 if task and not task.done() and buf.chain_key!=expected:
    raise HTTPException(409,'Waiting for previous contract read')
 if task and task.done():
    if buf.chain_key!=expected or task.cancelled():task=None
    else:
        code,value=task.result()
        # Coalesce closely spaced refreshes without changing any source timestamp.
        if code!=200 or not 0<=clock()-value['at']<10000:task=None
 if task is None:
    buf.chain_key=expected
    task=buf.chain_task=asyncio.create_task(fetch())
 code,value=await asyncio.shield(task)
 if not current() or code!=200:
    if buf.chain_task is task:buf.chain_task=None
    if code!=200:raise HTTPException(code,value)
    raise HTTPException(409,'Selection changed')
 return value

def matches_depth(chain,q):
 if not isinstance(q,dict) or set(q)!={'symbol','future','expiry','strike','ce','pe','chainAt'}:return False
 ids=[q[k] for k in ('future','ce','pe')]
 if not all(isinstance(x,str) and re.fullmatch('[1-9][0-9]{0,14}',x) for x in ids) or len(set(ids))!=3:return False
 if (chain['id']!=q['future'] or chain['at']!=q['chainAt'] or chain['symbol']!=q['symbol']
     or type(q['strike']) not in (int,float) or not 0<q['strike']<2**53 or not whole(q['chainAt'])):return False
 legs=[(x['side'],x['security_id']) for s in chain['series'] if s['options']['expiry']==q['expiry']
       for x in s['options']['contracts'] if x['strike']==q['strike'] and x['contract_verified'] is True]
 return len(legs)==2 and ('CALL',q['ce']) in legs and ('PUT',q['pe']) in legs and q['ce']!=q['pe']

def read_option_depth(q,generation):
 body={k:v for k,v in q.items() if k!='chainAt'}
 def pull(read):
    batch=read('context',dict(body,kind='commodity-depth',generation=generation))
    if 'refusal' in batch:
        code,reason={'unsupported':(501,'Relay lacks commodity depth'),
                     'expired':(409,'Contract mapping changed'),
                     'cooldown':(429,'Quote cooldown'),
                     'invalid':(502,'Invalid quote batch')}.get(batch['refusal'],(502,'Relay declined depth'))
        raise HTTPException(code,reason)
    if not whole(batch.get('generation')) or batch['generation']!=generation:
        raise HTTPException(409,'Commodity session changed')
    if (not isinstance(batch.get('books'),dict) or set(batch['books'])!={q['ce'],q['pe'],q['future']}
        or not whole(batch.get('received_at_ms'))):
        raise HTTPException(502,'Invalid quote batch')
    return dict(q,received_at_ms=batch['received_at_ms'],books=batch['books'])
 return bridge_read(pull,('context',))

# Exactly one owner per chart process. Default legacy behavior remains available.
# Independent mode ONLY reads a private, checksum-framed depth-batch handoff.
# No fallback to ORB requests if that handoff is absent or invalid.
option_hub=None
def right_of(i):
 return {'CALL':'CE','PUT':'PE','PE':'PE','CE':'CE'}.get(i.get('side'))

def exact_pair(rows,i,venue):
 # The selected contract must be in the verified list, with one opposite leg.
 side=right_of(i)
 if not side:return False
 target=[x for x in rows if x.get('strike')==i['strike'] and x.get('expiry')==i['expiry']]
 if len(target)!=2 or {x.get('right') for x in target}!={'CE','PE'}:return False
 ids=[x.get('key') for x in target]
 if ids[0]==ids[1] or not all(isinstance(k,str) and re.fullmatch(venue+r':[1-9]\d{0,14}',k) for k in ids):return False
 return all(sum(x.get('key')==k for x in rows)==1 for k in ids) and any(
    x['right']==side and x['key']==venue+':'+i['security_id'] and x.get('tick')==i['tick_size']
    and positive(x.get('lot')) and x['lot']==i.get('lot_size') for x in target)

def option_key():
 i=buf.selection or {}
 if (i.get('exchange_segment')!='MCX_COMM' or not i.get('expiry')
     or not buf.key or not whole(buf.key[5]) or 'frame' not in buf.view(clock())):return None
 return (buf.epoch,identity(i),buf.key[5],buf.reconnects)

def read_handoff(file,limit):
 import hashlib,json
 if file.is_symlink() or not file.is_file():raise ValueError()
 with file.open('rb') as src:
    header=src.read(65)
    if not re.fullmatch(b'[a-f0-9]{64}\n',header):raise ValueError()
    body=src.read(limit+1)
 pin=header[:64].decode()
 if len(body)>limit or hashlib.sha256(body).hexdigest()!=pin:raise ValueError()
 return pin,body,json.loads(body)

def option_packet(file,selection,now):
 _,_,doc=read_handoff(file,32*1024*1024)
 require(doc['kind']=='depth-batch' and isinstance(doc['source'],str) and doc['source'].strip()
         and not file.is_symlink() and positive(doc['futureTick']) and whole(doc['asOf']) and 0<=now-doc['asOf']<=FRESH_MS)
 c=doc['chain'];b=doc['batch']
 q={k:b[k] for k in ('symbol','future','expiry','strike','ce','pe','chainAt')}
 require(b['generation']==c['generation'] and matches_depth(c,q) and whole(b['received_at_ms'])
         and c['at']<=b['received_at_ms']<=doc['asOf'] and now-b['received_at_ms']<=FRESH_MS)
 require(set(b['books'])=={q['future'],q['ce'],q['pe']})
 require(selection['exchange_segment']=='MCX_COMM' and selection['symbol']==c['symbol'])
 if selection.get('side'):
    series=[s for s in c['series'] if s['options']['expiry']==selection['expiry']]
    require(len(series)==1 and q['expiry']==selection['expiry'] and q['strike']==selection['strike'])
    o=series[0]['options']
    require(o.get('basis')=='MCX_FUTURE' and o.get('reference_id')==c['id'] and
            o.get('future_expiry')==c['future'] and o.get('symbol')==c['symbol'] and c['future']>=selection['expiry'])
    listed=[dict(x,key='MCX_COMM:'+x['security_id'],right=right_of(x),tick=x['tick_size'],lot=x['lot_size'])
            for x in series[0]['contracts']]
    require(exact_pair(listed,selection,'MCX_COMM') and all(any(x['right']==side and
       x['strike']==q['strike'] and x['expiry']==q['expiry'] and x['security_id']==q[k] for x in listed)
       for side,k in [('CE','ce'),('PE','pe')]))
 else:require(doc['futureTick']==selection['tick_size'] and c['id']==selection['security_id'] and c['future']==selection['expiry'])

 # Per-print timestamps and tick alignment are additionally checked by the UI.
 for k,x in b['books'].items():
    receipt=x.get('received_at_ms',b['received_at_ms'])
    require(whole(receipt) and receipt<=b['received_at_ms'] and now-receipt<=FRESH_MS)
    if 'lastTrades' in x:
        require(k!=q['future'] and isinstance(x['lastTrades'],list) and len(x['lastTrades'])<=128)
        volume=0
        for t in x['lastTrades']:
            require(isinstance(t,dict) and set(t)=={'at','received','price','quantity','volume'}
                    and all(whole(t[v]) for v in ('at','received','quantity','volume')) and positive(t['price'])
                    and 0<t['at']<=t['received']<=receipt and t['received']-t['at']<=FRESH_MS
                    and t['volume']>volume and 0<t['quantity']<=t['volume'])
            volume=t['volume']
    require(set(x)<= {'bids','asks','last_trade_time','trades','received_at_ms','lastTrades'} and
            all(isinstance(x[side],list) and len(x[side])<=5 for side in ('bids','asks')))
    if 'trades' in x:
        require(k!=q['future'] and isinstance(x['trades'],list) and len(x['trades'])<=128 and
                all(isinstance(t,dict) and set(t)=={'key','id','at','price','qty'} for t in x['trades']))
 require(set(b)==set(q)|{'generation','received_at_ms','books'})
 return c,b,q,doc['futureTick']

class OptionHub:
 def __init__(self,file=None):
    self.file=file
    self.lock=asyncio.Lock()
    self.task=None
    self.clear(None)
 def clear(self,key):
    self.key=key
    self.chain=self.batch=self.pair=None
    self.next_chain=self.next_depth=0
    self.error=0
    self.high=(0,0)
    self.file_state=None
    self.future_tick=None
 def current(self):
    if not self.key or self.key!=option_key() or not self.chain:return False
    return 0<=clock()-self.chain['at']<60000 and all(clock()-s['received_at']*1000<60000 for s in self.chain['series'])
 def notice(self):
    active=self.current()
    b=self.batch if active and self.batch and 0<=clock()-self.batch['received_at_ms']<=FRESH_MS else None
    return dict(epoch=buf.epoch,mode='independent' if self.file else 'shared',
        reference=dict(id=self.chain['id'],expiry=self.chain['future'],tick=self.future_tick) if active and self.future_tick else None,
        at=self.chain['at'] if active else 0,pair=self.pair if active else None,batch=b,error=self.error)
 def schedule(self):
    # Triggered by the passive host reader, even when no browser tab is visible.
    if self.task is None or self.task.done():
        self.task=asyncio.create_task(self.refresh())
 def linked(self,c,key,now):
    i=buf.selection or {}
    return (key==option_key() and c['schema']=='orb-mcx-v1' and c['symbol']==i['symbol']
        and (self.file and right_of(i) or c['id']==i['security_id'] and c['future']==i['expiry'] and not i.get('side')) and whole(c['generation'])
        and c.get('providerEpoch',key[0])==key[0] and c['generation']==key[2] and whole(c['at']) and 0<=now-c['at']<60000
        and c['series'] and all(whole(s['received_at']) and 0<=now-s['received_at']*1000<60000 for s in c['series']))
 async def refresh(self):
    async with self.lock:
        key=option_key()
        if key!=self.key:self.clear(key)
        if not key or (not self.file and (buf.selection or {}).get('side')):return
        try:
            if self.file:
                require(not self.file.is_symlink())
                stat=self.file.stat()
                revision=(stat.st_mtime_ns,stat.st_ctime_ns,stat.st_size,stat.st_ino)
                if self.file_state==revision and self.current() and self.notice()['batch']:return
                c,b,q,tick=await asyncio.to_thread(option_packet,self.file,dict(buf.selection),clock())
                latest=self.file.stat()
                require(revision==(latest.st_mtime_ns,latest.st_ctime_ns,latest.st_size,latest.st_ino))
                require(self.linked(c,key,clock()) and c['at']>=self.high[0] and b['received_at_ms']>=self.high[1])
                if self.chain and c['at']==self.chain['at']:require(c==self.chain)
                if self.batch and b['received_at_ms']==self.batch['received_at_ms']:require(self.batch==b)
                self.chain,self.batch,self.pair=c,b,q
                self.future_tick=tick
                self.file_state=revision
                self.high=(c['at'],b['received_at_ms'])
                self.error=0
                return
            if clock()>=self.next_chain:
                self.next_chain=clock()+5000
                c=await asyncio.to_thread(read_commodity,dict(buf.selection))
                require(self.linked(c,key,clock()) and c['at']>self.high[0])
                self.chain=c
                self.next_chain=clock()+30000
                self.high=(c['at'],self.high[1])
                self.error=0;self.batch=None
                # Preserve a selected contract only across a fresh, identical
                # mapping. Never turn an expired option into another expiry.
                bound=dict(self.pair,chainAt=c['at']) if self.pair else None
                self.pair=bound if bound and matches_depth(c,bound) else None
                if not self.pair:self.next_depth=0
            if self.pair and clock()>=self.next_depth:await self.books(self.pair)
        except HTTPException as e:self.error=e.status_code
        except Exception:
            self.chain=self.pair=self.batch=None
            self.error=503
        finally:
            if option_key()!=key:self.clear(None)
 async def books(self,q):
    if not self.current() or not matches_depth(self.chain,q):raise HTTPException(409,'Invalid or expired pair')
    if self.file:
        if self.pair!=q or not self.notice()['batch']:raise HTTPException(409,'No matching independent books')
        return self.batch
    if clock()<self.next_depth:
        if self.pair==q and self.notice()['batch']:return self.batch
        raise HTTPException(self.error or 429,'Quote cooldown')
    self.next_depth=clock()+5000
    self.pair=dict(q);self.batch=None
    try:
        b=await asyncio.to_thread(read_option_depth,q,self.key[2])
        if (not self.current() or not whole(b.get('received_at_ms')) or
            not max(self.high[1],q['chainAt'])<=b['received_at_ms']<=clock()
            or not current_stamp(b['received_at_ms'],clock())):raise HTTPException(409,'Option quotes changed or stale')
        self.high=(q['chainAt'],b['received_at_ms'])
        self.error=0;self.batch=b
        return b
    except HTTPException as e:
        self.error=e.status_code
        if self.error in (501,403):self.next_depth=clock()+60000
        raise
    except Exception:
        self.error=503
        raise HTTPException(503,'Option depth unavailable')
 async def select(self,q):
    # A tab closing cannot release the owner lock while its thread still reads.
    async def one():
        async with self.lock:return await self.books(q)
    return await asyncio.shield(one())

depth_read_lock=threading.Lock()
@app.post('/orb-option-depth')
async def option_depth(request:Request):
 if request.headers.get('origin')!=ORIGIN or request.headers.get('x-mapper')!='depth-read':
    raise HTTPException(403)
 try:
    if not 0<int(request.headers.get('content-length',0))<=1024:raise ValueError
    q=await request.json()
 except (ValueError,TypeError):raise HTTPException(400,'Invalid depth selection')
 if option_hub:return await option_hub.select(q)
 task=buf.chain_task
 def ready():
    return (task is not None and task is buf.chain_task and task.done() and not task.cancelled()
            and buf.chain_key==(buf.epoch,identity(buf.selection or {})) and 'frame' in buf.view(clock()))
 if not ready():raise HTTPException(409,'No fresh linked chain')
 code,chain=task.result()
 if code!=200 or not matches_depth(chain,q) or not 0<=clock()-chain['at']<=60000:
    raise HTTPException(409,'Invalid or expired pair')
 # A chain pulled for another login generation must never reach the quote relay.
 if not buf.key or not whole(buf.key[5]) or buf.key[5]!=chain['generation']:
    raise HTTPException(409,'Commodity session changed')
 if not depth_read_lock.acquire(False):raise HTTPException(429)
 def run():
    try:return read_option_depth(q,chain['generation'])
    finally:depth_read_lock.release()
 try:result=await asyncio.to_thread(run)
 except HTTPException:raise
 except Exception:raise HTTPException(503,'Option depth unavailable')
 if not ready() or not chain['at']<=result['received_at_ms']<=clock() or clock()-chain['at']>60000 or not current_stamp(result['received_at_ms'],clock()):
    raise HTTPException(409,'Option quotes changed or stale')
 return result

browser_lock=threading.Lock()
retry_at=0
delay=3
def reader_closed():
 global retry_at,delay
 buf.error='ORB window closed'
 retry_at=time.monotonic()+delay
 delay=min(90,delay*2)
 browser_lock.release()
# Public daily market hours are a chart-only fallback for an explicitly
# unknown upstream calendar. No instrument, account or feed data leaves here.
EXCHANGE={'NSE_EQ':'NSE','NSE_FNO':'NFO','BSE_EQ':'BSE','BSE_FNO':'BFO','MCX_COMM':'MCX'}
def day_windows(day,rows,holidays):
 midnight=int(dt.datetime.combine(day,dt.time(),IST).timestamp()*1000)
 def parse(items):
    require(isinstance(items,list),'Malformed market timings')
    result={}
    for item in items:
        code=item['exchange']
        if code not in EXCHANGE.values():continue
        start,end=item['start_time'],item['end_time']
        require(code not in result and whole(start) and whole(end) and
                midnight<=start<end<=midnight+86400000 and start%60000==end%60000==0,'Invalid daily session')
        result[code]=[(start-midnight)//60000,(end-midnight)//60000]
    return result
 windows=parse(rows)
 require(isinstance(holidays,list),'Missing holiday data')
 for holiday in holidays:
    require(holiday['date']==day.isoformat() and isinstance(holiday['closed_exchanges'],list),'Holiday date mismatch')
    opened=parse(holiday['open_exchanges'])
    require(not set(holiday['closed_exchanges']).intersection(windows),'Exchange closure conflict')
    if holiday['holiday_type']=='SPECIAL_TIMING':
        require(all(opened.get(k)==v for k,v in windows.items()),'Special session conflict')
    else:
        require(holiday['holiday_type'] in ('TRADING_HOLIDAY','SETTLEMENT_HOLIDAY') and
                all(windows.get(k)==v for k,v in opened.items()),'Unverified holiday')
 return windows

def public_text(url):
 import urllib.request
 req=urllib.request.Request(url,headers={'User-Agent':'LiquidityMapperFast/1.0 (public market calendar)','Accept':'*/*'})
 with urllib.request.urlopen(req,timeout=8) as response:
    require(response.geturl()==url and response.status==200,'Calendar response')
    raw=response.read(3000001)
 require(len(raw)<=3000000,'Calendar size')
 return raw.decode('utf-8-sig')

def official_hours(day,code,window,read=public_text):
 # Exchange annual holiday lists veto conflicting daily times. Never execute
 # downloaded JS. BSE publishes the table as data in its public page bundle.
 import json
 if code=='MCX':
    page=read('https://www.mcxindia.com/market-operations/trading-surveillance/trading-holidays')
    table=page.split('id="tradingholidayReported"',1)[1].split('</tbody>',1)[0]
    require('Morning Session' in table and 'Evening Session' in table,'MCX layout')
    rows={}
    for tr in table.split('</tr>'):
        if 'holiday-date' not in tr:continue
        date=dt.date.fromisoformat(re.search(r'data-date="([\d-]+)"',tr)[1])
        flags=re.findall(r'>(Open|Closed)</p>',tr)
        require(len(flags)==2 and date not in rows,'MCX holiday row')
        rows[date]=flags
    require(any(d.year==day.year for d in rows),'MCX year unavailable')
    if day in rows:
        morning,evening=rows[day]
        require((morning=='Open' or window[0]>=17*60) and
                (evening=='Open' or window[1]<=17*60),'MCX holiday conflict')
    return
 if code in ('NSE','NFO'):
    page=read('https://www.nseindia.in/api/holiday-master?type=trading')
    records=json.loads(page)['CM' if code=='NSE' else 'FO']
    dates={dt.datetime.strptime(r['tradingDate'],'%d-%b-%Y').date() for r in records}
 else:
    require(code in ('BSE','BFO'),'Unknown venue')
    base='https://www.bseindia.com/assets/includenew/js/'
    page=read('https://www.bseindia.com/static/markets/marketinfo/listholi')
    name=re.search(r'src="/assets/includenew/js/(main-[A-Za-z0-9_-]+\.js)"',page)[1]
    for route in ('static','markets'):
        page=read(base+name)
        name=re.search(r'path:"'+route+r'",loadChildren:\(\)=>import\("\./(chunk-[A-Za-z0-9_-]+\.js)"\)',page)[1]
    page=read(base+name)
    table=page.split('title:"Trading Holidays for '+str(day.year)+' - Equity Segment, Equity Derivative Segment"',1)[1]
    data=table.split('rows:[',1)[1].split(']',1)[0]
    values=re.findall(r'date:"(\d\d?-[A-Za-z]{3}-\d\d)"',data)
    require(len(values)==data.count('holiday:'),'BSE holiday rows')
    dates={dt.datetime.strptime(s[:-2]+str(day.year)[:2]+s[-2:],'%d-%b-%Y').date() for s in values}
 require(any(d.year==day.year for d in dates) and day not in dates,'Equity calendar unavailable or closed')

def fetch_calendar(day,code):
 import json
 def read(kind):
    body=json.loads(public_text('https://api.upstox.com/v2/market/'+kind+'/'+day.isoformat()))
    require(body['status']=='success','Calendar unavailable')
    return body['data']
 holidays=read('holidays')
 windows=day_windows(day,read('timings'),holidays)
 if code not in windows:return {}
 if day.weekday()>=5:
    require(any(h['holiday_type']=='SPECIAL_TIMING' for h in holidays),'Unconfirmed weekend')
 official_hours(day,code,windows[code])
 return {code:windows[code]}

# A single background refresh keeps network work off the chart event loop.
# Never carry yesterday's hours into a new IST date.
_calendars={}
_calendar_retry={}
_calendar_status={}
_refreshing=threading.Lock()
def refresh_calendar(day,code):
 try:
    result=fetch_calendar(day,code)
    _calendars[code]=(day,result,time.monotonic()+900)
    _calendar_retry[code]=(day,time.monotonic()+600)
 except Exception:
    _calendar_retry[code]=(day,time.monotonic()+45)
 finally:_refreshing.release()

def applicable_window(i,day,windows):
 seg=i['exchange_segment']
 if seg not in EXCHANGE or not valid_instrument(i):return None
 if i.get('expiry') and dt.date.fromisoformat(i['expiry'])<day:return None
 if seg=='MCX_COMM' and (i.get('symbol') not in ('GOLD','GOLDM','SILVER','SILVERM','CRUDEOIL','CRUDEOILM','NATURALGAS','NATGASMINI')
                          or not i.get('expiry') or i.get('side')):return None
 window=windows.get(EXCHANGE[seg])
 if not (isinstance(window,list) and len(window)==2 and all(whole(x) for x in window) and 0<=window[0]<window[1]<=1440):return None
 return window

def chart_session(obj,stamp,day,windows):
 s=obj['status'];session=s.get('market_session')
 if (not isinstance(session,dict) or session.get('known') is not False or session.get('open') is not False
     or session.get('window') is not None or session.get('day')!=day.isoformat()
     or dt.datetime.fromtimestamp(stamp/1000,IST).date()!=day):return obj
 window=applicable_window(s['instrument'],day,windows)
 if not window:return obj
 midnight=int(dt.datetime.combine(day,dt.time(),IST).timestamp()*1000)
 start,end=[midnight+m*60000 for m in window]
 if not start<=stamp<end:return obj
 f=obj['feed']
 if not f.get('ticks') or f.get('state')!='CONNECTED':return obj
 book=f.get('book')
 receipt=book.get('received_at_ms') if isinstance(book,dict) else None
 if not current_stamp(receipt,stamp) or not start<=receipt<end:return obj
 trade=f['ticks'][-1].get('time')
 if not whole(trade) or not current_stamp(trade*1000,stamp) or not start<=trade*1000<end:return obj
 if f.get('real_trading_enabled',False) is not False or not current_stamp(f.get('last_received_at_ms'),stamp) or f.get('last_error') or f.get('disconnect_code'):return obj
 return {**obj,'status':{**s,'market_session':dict(session,known=True,open=True,window=window,source='public-hours')}}

def completed_minutes(i,rows,day,window,stamp):
 # Bound the input exactly like capture(). A partial page must never erase
 # prior minutes, and a bad or absent volume must never turn into zero.
 if not isinstance(rows,list):return []
 midnight=int(dt.datetime.combine(day,dt.time(),IST).timestamp())
 start,end=[midnight+60*m for m in window]
 cutoff=min(end,stamp//1000)
 return [b for b in rows[-3000:] if isinstance(b,dict) and whole(b.get('time'))
         and start<=b['time'] and b['time']+60<=cutoff
         and type(b.get('volume')) in (int,float) and 0<=b['volume']<2**53
         and all(k not in b or b[k]==i.get(k) for k in ('symbol','exchange_segment','security_id','expiry','strike','side'))]

def recover_closed(obj,day,window,stamp):
 # A dated provider history revision may arrive with an expired quote.
 # Never promote that quote or change the stream cursor, selection or freshness.
 s=obj['status'];i=s['instrument'];f=obj['feed']
 if (buf.key or not buf.selection or not valid_instrument(i) or identity(i)!=identity(buf.selection)
     or buf.selection.get('lot_size') not in (None,i.get('lot_size'))
     or not whole(f.get('history_revision')) or not f['history_revision']
     or s.get('trading_enabled') is not False or f.get('real_trading_enabled',False) is not False
     or s['market_session'].get('open') is not False or s.get('connected') is not True
     or f.get('state') not in ('CONNECTED','STALE') or f.get('last_error') or f.get('disconnect_code')
     or not all(i[k]==f.get(k) for k in ('security_id','exchange_segment','symbol'))
     or stamp<int(dt.datetime.combine(day,dt.time(),IST).timestamp()*1000)+window[1]*60000):return
 bars=completed_minutes(i,f.get('provider_bars'),day,window,stamp)
 if bars:capture(i,bars,stamp,'ORB provider')

def resolve_calendar(obj,stamp,*,observe=False):
 # The passive reader owns refresh and status. Chain workers only consume
 # immutable cache entries, without a network request or status mutation.
 s=obj['status'];session=s['market_session']
 if not map_only or session.get('known') is not False:
    if observe:_calendar_status.clear()
    if map_only and observe and session.get('known') is True and obj['feed'].get('provider_bars'):
        i=s['instrument'];day=dt.datetime.fromtimestamp(stamp/1000,IST).date()
        window=session.get('window')
        if (session.get('day')==day.isoformat() and isinstance(window,list) and len(window)==2
            and all(whole(x) for x in window) and 0<=window[0]<window[1]<=1440):
            recover_closed(obj,day,window,stamp)
            bars=completed_minutes(i,obj['feed']['provider_bars'],day,window,stamp)
            return {**obj,'feed':{**obj['feed'],'provider_bars':bars}}
    return obj
 day=dt.datetime.fromtimestamp(stamp/1000,IST).date()
 now=time.monotonic()
 i=s['instrument'];code=EXCHANGE.get(i['exchange_segment'])
 cached,windows,until=_calendars.get(code,(None,{},0.))
 if observe:
    attempt,retry=_calendar_retry.get(code,(None,0.))
    if code and (attempt!=day or now>=retry) and _refreshing.acquire(False):
        try:threading.Thread(target=refresh_calendar,args=(day,code),daemon=True).start()
        except RuntimeError:_refreshing.release()
 valid=(cached==day and now<until and session.get('day')==day.isoformat()
        and session.get('open') is False and session.get('window') is None)
 window=applicable_window(i,day,windows) if valid else None
 resolved=chart_session(obj,stamp,day,windows) if window else obj
 if observe:
    _calendar_status.update(day=day.isoformat(),exchange=code,window=window,
                            verified=bool(window),used=resolved is not obj)
    if window and obj['feed'].get('provider_bars'):
        f=obj['feed']
        recover_closed(obj,day,window,stamp)
        bars=completed_minutes(i,f['provider_bars'],day,window,stamp)
        if resolved is not obj:
            # Buffer.ingest commits these only after the matching book passes.
            resolved={**resolved,'feed':{**f,'provider_bars':bars}}
        elif ((stamp//60000+330)%1440>=window[1]
              and s.get('connected') is True and s.get('trading_enabled') is False
              and f.get('state')=='CONNECTED' and f.get('real_trading_enabled',False) is False
              and not f.get('last_error') and not f.get('disconnect_code')
              and current_stamp(f.get('last_received_at_ms'),stamp)
              and all(i[k]==f.get(k) for k in ('security_id','exchange_segment','symbol'))
              and buf.key and buf.key[0]==f.get('stream_id') and buf.key[4]==day.isoformat()
              and buf.key[5]==s.get('generation') and identity(i)==identity(buf.selection or {})):
            # A late provider revision may complete the final candle. It is
            # history only and must never revive a closed book or change selection.
            capture(i,bars,stamp,'ORB provider')
 return resolved

_history_request=None
def independent_history(root,i,stamp):
 global _history_request,archive_errors
 import json,tempfile,os,secrets
 try:
    if not valid_instrument(i):
        _history_request=None
        return
    i=archive_selection(i)
    target=root/'chart-request.json'
    if not _history_request or _history_request['instrument']!=i or _history_request['epoch']!=buf.epoch:
        _history_request=dict(id=secrets.token_hex(16),instrument=i,epoch=buf.epoch,at=0)
    q=_history_request
    if stamp/1000-q['at']>=30:
        with tempfile.NamedTemporaryFile('w',dir=root,delete=False) as f:
            json.dump(dict(q,at=stamp/1000),f,allow_nan=False)
        os.replace(f.name,target)
        q['at']=stamp/1000
    path=root/'current.bars'
    if not path.is_file() or path.is_symlink():return
    stat=path.stat()
    if stat.st_mtime_ns==q.get('read') or stat.st_size>1024*1024:return
    data=json.loads(path.read_bytes())
    q['read']=stat.st_mtime_ns
    if data['id']!=q['id'] or data['instrument']!=i:return
    bars=data['bars']
    require(isinstance(bars,list) and 0<len(bars)<=1500 and all(
        b.get('symbol')==i['symbol'] and whole(b.get('time')) and (b['time']+60)*1000<=stamp
        and type(b.get('volume')) in (int,float) and 0<=b['volume']<2**53 for b in bars))
    capture(i,bars,stamp,'Dhan history')
 except (OSError,KeyError,ValueError,AttributeError,TypeError,OverflowError):archive_errors+=1

def observed(obj,stamp):
 global delay
 delay=3
 try:obj=resolve_calendar(obj,stamp,observe=True)
 except (KeyError,TypeError,AttributeError,IndexError,ValueError,OverflowError,OSError):_calendar_status.clear()
 buf.ingest(obj,stamp)
 if option_hub:option_hub.schedule()
 if cash_link:
    independent_history(cash_link[0].parent,buf.selection,stamp)
    schedule_cash()
def passive_reader(loop):
 def poll(read):
    while not loop.is_closed():
        obj=read('snapshot',{})
        require(isinstance(obj,dict),'Missing market snapshot')
        loop.call_soon_threadsafe(observed,obj,clock())
        time.sleep(1)
 try:bridge_read(poll,('snapshot',))
 except Exception:pass
 finally:
    if not loop.is_closed():loop.call_soon_threadsafe(reader_closed)

def companion(loop):
 if map_only:return passive_reader(loop)
 from playwright.sync_api import sync_playwright
 try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=False)
        page=browser.new_page(no_viewport=True)
        last=time.monotonic()
        def observe(response):
            nonlocal last
            if response.url not in ('http://127.0.0.1:8771/market/snapshot','http://127.0.0.1:8771/market/history') or response.status!=200:return
            try:
                obj=response.json()
                if response.url.endswith('/history') and isinstance(obj,dict):
                    loop.call_soon_threadsafe(orb_history,obj,clock());return
                if isinstance(obj,dict) and isinstance(obj.get('feed'),dict):
                    last=time.monotonic();loop.call_soon_threadsafe(observed,obj,clock())
            except Exception:pass
        page.on('response',observe)
        page.goto('http://127.0.0.1:5197/#orb',wait_until='domcontentloaded')
        while not page.is_closed() and browser.is_connected():
            page.wait_for_timeout(1000)
            if time.monotonic()-last>90:
                browser.close()
                break
 except Exception:pass
 finally:
    loop.call_soon_threadsafe(reader_closed)
@app.post('/open-orb')
async def open_orb(req:Request):
 if req.headers.get('origin')!=ORIGIN or req.headers.get('x-mapper')!='open':raise HTTPException(403)
 if time.monotonic()<retry_at:return {'open':'retry pending'}
 if browser_lock.acquire(False):
    try:threading.Thread(target=companion,args=(asyncio.get_running_loop(),),daemon=True).start()
    except RuntimeError:
        reader_closed()
        raise HTTPException(503)
 return {'open':'requested'}
# Optional trusted local handoff. The chart never selects a file or a broker.
# The launch-time policy pin is independent of the changing body checksum.
cash_link=None
CASH_SEGMENTS=('NSE_EQ','BSE_EQ','IDX_I','NSE_FNO','BSE_FNO')
def schedule_cash():
 # A single producer warms the same task used by the HTTP route. No broker I/O.
 owner=buf
 if not owner.selection or owner.selection.get('exchange_segment') not in CASH_SEGMENTS or 'frame' not in owner.view(clock()):
    owner.cash_version=None
    return
 if owner.cash_warm and not owner.cash_warm.done():return
 async def warm():
    try:
        pin,_,_=await read_cash()
        if owner is buf:owner.cash_version=pin
    except HTTPException:owner.cash_version=None
 owner.cash_warm=asyncio.create_task(warm())

def linked_cash(i,m,at):
 seg=i['exchange_segment'];venue=m['segment']
 if venue not in ('NSE_FNO','BSE_FNO'):return False
 spot=m['spotKey']
 if not isinstance(spot,str) or not re.fullmatch('(?:'+venue[:3]+r'_EQ|IDX_I):[1-9]\d{0,14}',spot):return False
 if not re.fullmatch(venue+r':[1-9]\d{0,14}',m['futureKey']):return False
 key=seg+':'+i['security_id']
 if seg in ('NSE_EQ','BSE_EQ','IDX_I'):
    return spot==key and not i.get('side') and not i.get('expiry')
 if seg!=venue or not i.get('expiry'):return False
 if i.get('side'):
    return exact_pair(m['options'],i,venue) and all(int(x['settlement'])>at for x in m['options']
       if x['expiry']==i['expiry'] and x['strike']==i['strike'])
 end=int(m['futureEnd'])
 return (key==m['futureKey'] and end>at and dt.datetime.fromtimestamp(end//1000000000,IST).date().isoformat()==i['expiry']
         and m.get('futureTick')==i['tick_size'] and positive(i.get('lot_size')) and m.get('futureLot')==i['lot_size'])

def cash_policies(root,pin):
 import hashlib,json
 if re.fullmatch('[0-9a-f]{64}',pin):return pin
 path=root/'policies.json'
 if (not re.fullmatch('catalog:[0-9a-f]{64}',pin) or path.is_symlink() or not path.is_file()
     or path.stat().st_size>4194304):raise ValueError('Invalid policy catalog')
 data=path.read_bytes()
 if pin!='catalog:'+hashlib.sha256(data).hexdigest():raise ValueError('Policy catalog changed')
 rows=json.loads(data.decode('utf8'))
 if (not isinstance(rows,list) or not rows or not all(isinstance(p,str) and re.fullmatch('[0-9a-f]{64}',p) for p in rows)
     or len(set(rows))!=len(rows)):raise ValueError('Invalid policy list')
 return frozenset(rows)

def cash_packet(link,selection,now,binding=None):
 import json
 file,policy=link
 try:
    pin,body,doc=read_handoff(file,134217728)
    if set(doc)!={'schema','kind','report'} or doc['schema']!='gex-publication-v1' or doc['kind']!='session':raise ValueError()
    r=json.loads(doc['report'])
    m=r['metrics'];l=r['levels']
    def ns(s):
        if not isinstance(s,str) or not re.fullmatch('[1-9][0-9]{0,18}',s):raise ValueError()
        return int(s)
    at=ns(r['asOf']);deadline=ns(m['validUntil']);seg=m['segment']
    if 'providerSelection' in m:
        if binding is None or m['providerSelection']!=binding:raise HTTPException(409,'Provider selection changed')
    if not (r['schema']=='india-session-v1' and (r['policyHash'] in policy if isinstance(policy,frozenset) else r['policyHash']==policy) and r['status']=='RESEARCH'
            and whole(r['ordinal']) and r['ordinal']>0 and re.fullmatch('[0-9a-f]{64}',r['inputHash'])
            and linked_cash(selection,m,now*1000000)
            and r['underlying']==l['underlying']==selection['symbol'] and l['guidance'] is False
            and m['segment']==l['segment']==seg and m['futureKey'].startswith(seg+':')
            and l['calendar'] and l['master'] and r['asOf']==l['asOf']
            and m['missingLegs']==0 and m['expectedLegs']==len(m['options'])>0
            and ns(m['sessionOpen'])<=at<=now*1000000<=deadline<ns(m['sessionClose'])):
        raise HTTPException(409,'Stale or unlinked cash session')
    return pin,body,deadline
 except (OSError,KeyError,TypeError,ValueError,AttributeError,RecursionError,OverflowError):
    raise HTTPException(503,'Waiting for a valid cash publication') from None

@app.get('/api/v3/gex/publication')
async def cash_publication(request:Request):
 from fastapi.responses import Response
 if (request.headers.get('sec-fetch-site','same-origin')!='same-origin'
     or request.headers.get('origin',ORIGIN)!=ORIGIN or request.url.query):
    raise HTTPException(403)
 pin,body,_=await read_cash()
 return Response(body,media_type='application/json',headers={'x-gex-sha256':pin,'Cache-Control':'no-store'})

async def read_cash():
 link=cash_link
 if not link:raise HTTPException(503,'Cash publisher not configured')
 def current():
    return (buf.epoch,identity(buf.selection or {}),'frame' in buf.view(clock()),buf.reconnects,(buf.selection or {}).get('lot_size'))
 selection=dict(buf.selection or {})
 before=current()
 if not before[2] or selection.get('exchange_segment') not in CASH_SEGMENTS:
    raise HTTPException(409,'Fresh cash selection required')
 # Share only this exact atomic publication. Time, selection, epoch, policy
 # and file revision are checked on every response, including cached reads.
 def revision():
    file=link[0]
    try:
        if file.is_symlink() or not file.is_file():raise ValueError
        st=file.stat()
        return (st.st_dev,st.st_ino,st.st_mtime_ns,st.st_ctime_ns,st.st_size)
    except (ValueError,OSError):raise HTTPException(503,'Waiting for a valid cash publication') from None
 owner=buf
 key=(before,link,revision())
 if owner.cash_task is None or owner.cash_key!=key:
    owner.cash_key=key
    binding=dict(epoch=owner.epoch,generation=owner.key[5] if owner.key else None,
                 key=selection['exchange_segment']+':'+selection['security_id'])
    owner.cash_task=asyncio.create_task(asyncio.to_thread(cash_packet,link,selection,clock(),binding))
 task=owner.cash_task
 try:pin,body,deadline=await asyncio.shield(task)
 except Exception:
    if owner.cash_task is task:owner.cash_task=None
    raise
 if buf is not owner or owner.cash_task is not task or revision()!=key[2]:
    raise HTTPException(409,'Publication changed')
 if current()!=before or clock()*1000000>deadline or link!=cash_link:
    raise HTTPException(409,'Selection or session changed')
 return pin,body,deadline

@app.get('/api/health')
def mapper_health():return {'service':'mapper-india','ok':True,'reader':health_label()}
def health_label():return buf.view(clock())['status']
import sys
map_only=__name__=='__main__' and '--map-only' in sys.argv
ui=W.parent.parent/'LiquidityMapperFast'/'dist-book' if map_only else W.parent/'dist-phase26'
app.mount('/',StaticFiles(directory=ui,html=True,check_dir=False))
if __name__=='__main__':
 import uvicorn
 if '--option-link' in sys.argv or '--shared-options' in sys.argv:
    if not map_only or ('--option-link' in sys.argv and '--shared-options' in sys.argv):
        raise ValueError('Choose one passive chart option mode')
    handoff=None
    if '--option-link' in sys.argv:
        base=Path(sys.argv[sys.argv.index('--option-link')+1])
        if not base.is_absolute() or not base.is_dir() or base.resolve().is_relative_to(ui.resolve()):
            raise ValueError('Expected private option directory')
        handoff=base.resolve()/'current.mcx'
    option_hub=OptionHub(handoff)
 if '--cash-link' in sys.argv:
    at=sys.argv.index('--cash-link')
    directory,policy=sys.argv[at+1:at+3]
    root=Path(directory)
    if not root.is_absolute() or not root.is_dir() or root.resolve().is_relative_to(ui.resolve()):
        raise ValueError('Expected private handoff directory')
    cash_link=(root.resolve()/'current.gex',cash_policies(root,policy))
 if not map_only:catalog=archives()
 else:
    history_dir=W/'chart-history'
    restore_history(clock())
 uvicorn.run(app,host='127.0.0.1',port=18108,access_log=False)

