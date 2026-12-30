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
SEGMENTS={'NSE_EQ':1,'NSE_FNO':2,'MCX_COMM':5,'BSE_EQ':4,'BSE_FNO':8,'NSE_CURRENCY':3,'BSE_CURRENCY':7}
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
def recorded_depth():
 i=chosen()
 if not i:return []
 return depth_cache.get(identity(i),[])
catalog={}
revisions={}
def capture(i,rows,stamp,source):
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
    self.chain_task=None;self.chain_key=None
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
        selection={k:i.get(k) for k in ('exchange_segment','security_id','symbol','expiry','strike','side','tick_size')}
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
        if isinstance(window,list) and len(window)==2 and all(whole(n) for n in window) and 0<=window[0]<window[1]<=1440:
            midnight=dt.datetime.fromisoformat(session['day']).replace(tzinfo=IST)
            opening=int(midnight.timestamp())*1000+window[0]*60000
            require(opening<=row['mapper']['time']<opening+(window[1]-window[0])*60000,'Book outside session')
            row['map']['data']['opening_ms']=opening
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
                self.remember_window(payload['feed'])
                if f.get('provider_bars'):capture(i,f['provider_bars'],now,'ORB provider')
                self.duplicates+=1
                self.cursor=f['cursor']
                self.error='';return False
        self.selection=selection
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
        if i and (seen is None or seen[2:]!=key[2:]):
            state['selection']=i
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
    state.update(symbol=d['instrument']['symbol'],level=d['level'],bids=len(d['depth']['buy']),asks=len(d['depth']['sell']),received=d['timestamp'])
 return state
# One explicit, read-only pull from the existing ORB service. No start,
# subscription, history, order or credential route is exposed by this adapter.
def commodity_copy(read,expected):
 def context():
    snap=read('snapshot',{})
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
            return page.evaluate('''async ([url,body])=>{
              const r=await fetch(url,{method:'POST',body:JSON.stringify(body),credentials:'omit',
                cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000),
                headers:{'Content-Type':'application/json','X-Trade-Vision':'market-data'}});
              if(!r.ok){
                if(body.kind!=='commodity-depth'||!url.endsWith('/context'))throw Error('Bridge refused read');
                const err=await r.json().catch(()=>null);
                const message=err?.detail??err?.error?.message??err?.message??err?.error;
                const reasons=new Map([['Select one market check.','unsupported'],
                  ['Commodity session changed.','expired'],['Unlinked contract.','expired'],
                  ['Quote cooldown.','cooldown'],['Invalid commodity quote batch.','invalid']]);
                return {refusal:r.status===429?'cooldown':reasons.get(message)??'refused'};
              }
              const x=await r.json();return x.data??x;
            }''',[market+action,body])
        return task(read)
    finally:browser.close()

@app.post('/orb-mcx')
async def commodity_snapshot(request:Request):
 if request.headers.get('origin')!=ORIGIN or request.headers.get('x-mapper')!='mcx-read':
    raise HTTPException(403)
 # All requests run on the host event loop. Share one read without
 # allowing a tab closing to cancel a read that other tabs are awaiting.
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
    require(batch['generation']==generation and set(batch['books'])=={q['ce'],q['pe'],q['future']})
    require(whole(batch['received_at_ms']))
    return dict(q,received_at_ms=batch['received_at_ms'],books=batch['books'])
 return bridge_read(pull,('context',))

depth_read_lock=threading.Lock()
@app.post('/orb-option-depth')
async def option_depth(request:Request):
 if request.headers.get('origin')!=ORIGIN or request.headers.get('x-mapper')!='depth-read':
    raise HTTPException(403)
 try:
    if not 0<int(request.headers.get('content-length',0))<=1024:raise ValueError
    q=await request.json()
 except (ValueError,TypeError):raise HTTPException(400,'Invalid depth selection')
 task=buf.chain_task
 def ready():
    return (task is not None and task is buf.chain_task and task.done() and not task.cancelled()
            and buf.chain_key==(buf.epoch,identity(buf.selection or {})) and 'frame' in buf.view(clock()))
 if not ready():raise HTTPException(409,'No fresh linked chain')
 code,chain=task.result()
 if code!=200 or not matches_depth(chain,q) or not 0<=clock()-chain['at']<=60000:
    raise HTTPException(409,'Invalid or expired pair')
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
def observed(obj,stamp):
 global delay
 delay=3
 buf.ingest(obj,stamp)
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
@app.get('/api/health')
def mapper_health():return {'service':'mapper-india','ok':True,'reader':health_label()}
def health_label():return buf.view(clock())['status']
import sys
map_only=__name__=='__main__' and '--map-only' in sys.argv
ui=W.parent.parent/'LiquidityMapperFast'/'dist-book' if map_only else W.parent/'dist-phase26'
app.mount('/',StaticFiles(directory=ui,html=True,check_dir=False))
if __name__=='__main__':
 import uvicorn
 if not map_only:catalog=archives()
 uvicorn.run(app,host='127.0.0.1',port=18108,access_log=False)

