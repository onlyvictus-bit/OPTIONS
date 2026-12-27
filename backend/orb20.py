"""Local Mapper host. No credentials, broker client, vault, or recorder control calls."""
import asyncio,math,time,datetime as dt,re,threading
from collections import deque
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
def normalize(payload,now):
 s=payload['status']; f=payload['feed']; inst=s['instrument']
 require(s['trading_enabled'] is False,'Read-only mode required')
 require(s['connected'] is True,'ORB disconnected')
 require(f['state']!='STALE','Stale ORB receipt' if whole(f.get('last_received_at_ms')) and now-f['last_received_at_ms']>15000 else 'Stale ORB trade')
 require(f['state']=='CONNECTED','Feed disconnected')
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
 stamp=b['received_at_ms'];require(whole(stamp) and -2000<=now-stamp<=15000,'Stale book time')
 day=dt.datetime.fromtimestamp(stamp/1000,IST).date().isoformat()
 require(day==session['day'],'Session day mismatch')
 def clean(rows,sign):
    require(isinstance(rows,list) and 0<len(rows)<=d,'Invalid side length')
    out=[];pad=False
    for r in rows:
        p,q,n=r['price'],r['quantity'],r['orders']
        require(whole(q) and whole(n),'Invalid quantity or order count')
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
 require(-2000<=now-t['time']*1000<=15000,'Stale last trade')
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
class Buffer:
 def __init__(self):
    self.frames=deque(maxlen=300);self.selection=None;self.epoch=0;self.key=None;self.seq=0;self.error='Waiting for ORB';self.cursor=-1;self.last_tick=None
    self.stale=0;self.duplicates=0;self.rejected=0;self.last_rejection=None;self.reasons={}
 def ingest(self,payload,now):
    try:
        f=payload['feed'];s=payload['status'];i=s['instrument']
        require(valid_instrument(i) and all(i[k]==f.get(k) for k in ('security_id','exchange_segment','symbol')),'Selection and feed differ')
        selection={k:i.get(k) for k in ('exchange_segment','security_id','symbol','expiry','strike','side','tick_size')}
        if s['market_session'].get('known') is True and s['market_session'].get('open') is False:
            self.selection=selection
        if f.get('provider_bars'):
            capture(i,f['provider_bars'],now,'ORB provider')
        k=(f['stream_id'],i['exchange_segment'],i['security_id'],f['depth_level'],s['market_session']['day'],s.get('generation'))
        k+=(i['symbol'],i['tick_size'],i.get('lot_size'),i.get('expiry'),i.get('side'),i.get('strike'))
        same=self.key==k
        require(whole(f['cursor']) and (not same or f['cursor']>=self.cursor),'Out of order cursor')
        if same and not f['ticks'] and f['incremental'] and self.last_tick and f['cursor']==self.cursor:
            payload={**payload,'feed':{**f,'ticks':[self.last_tick]}}
        row=normalize(payload,now)
        self.selection=selection
        if not same:
            self.key=k;self.frames.clear();self.epoch+=1
        row['map']['data']['epoch']=self.epoch
        if self.frames:
            prev=self.frames[-1]['map']['data'];new=row['map']['data']
            require(new['timestamp']>=prev['timestamp'] and new['volume']>=prev['volume'] and new['last_trade_ms']>=prev['last_trade_ms'],'Regressing timestamp or volume')
            if new=={k:v for k,v in prev.items() if k!='gapBefore'}:
                self.duplicates+=1
                self.cursor=f['cursor']
                self.error='';return False
        if same and (f['cursor']>self.cursor+1 or self.error or self.frames and row['mapper']['time']-self.frames[-1]['mapper']['time']>5000):
            row['map']['data']['gapBefore']=True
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
 def view(self,now):
    last=self.frames[-1] if self.frames else None
    if self.error or not last or not -2000<=now-last['mapper']['time']<=15000 or not -2000<=now-last['map']['data']['last_trade_ms']<=15000:return dict(status=self.error or 'Stale ORB snapshot',seq=self.seq)
    return dict(status='ORB',seq=self.seq,frame=last)
buf=Buffer()
app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
app.add_middleware(TrustedHostMiddleware,allowed_hosts=['127.0.0.1'])
@app.middleware('http')
async def local(request:Request,call_next):
 r=await call_next(request)
 r.headers['Cache-Control']='no-store'
 r.headers['Content-Security-Policy']="default-src 'self'; connect-src 'self' ws://127.0.0.1:18108 http://127.0.0.1:18100; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; frame-ancestors 'none'"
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
                state['history']=[[r['map']['data']['last_trade_ms'],r['map']['data']['ltp']] for r in buf.frames]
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
 state.update(stale_observations=buf.stale,reasons=buf.reasons,last_rejection=buf.last_rejection,epoch=buf.epoch,duplicates=buf.duplicates,rejected=buf.rejected,archive_errors=archive_errors,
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
def companion(loop):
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
app.mount('/',StaticFiles(directory=W.parent/'dist-phase26',html=True,check_dir=False))
if __name__=='__main__':
 import uvicorn
 catalog=archives()
 uvicorn.run(app,host='127.0.0.1',port=18108,access_log=False)

