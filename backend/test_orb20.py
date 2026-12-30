from orb20 import normalize,Buffer,W,app,ORIGIN
from copy import deepcopy
import json,datetime as dt
from fastapi.testclient import TestClient
import orb20
def sample(inst,d,n):
 # Generate the book from ticks, without any external recording or sample folder.
 eq=inst=='EQ'
 i=dict(symbol='SYNTHETIC',security_id='999999' if eq else '900002',
        exchange_segment='NSE_EQ' if eq else 'NSE_FNO',tick_size=.05,lot_size=1 if eq else 50,
        instrument_type='equity' if eq else 'future',expiry=None if eq else '2026-01-27')
 now=1766547900000+n*1000
 def levels(ask):
    return [dict(price=(10010+((j+1) if ask else -j)*5)/100,quantity=(150+n+j)*(1 if eq else 50),orders=3) for j in range(d)]
 a=dict(depth=dict(buy=levels(False),sell=levels(True)),volume=100+n,ltp=100.1)
 b=dict(security_id=i['security_id'],exchange_segment=1 if inst=='EQ' else 2,received_at_ms=now,level=d,bids=a['depth']['buy'],asks=a['depth']['sell'])
 t=dict(volume=a['volume'],price=a['ltp'],time=now//1000,received_at_ms=now)
 return {'status':dict(instrument=i,connected=True,trading_enabled=False,market_session=dict(known=True,open=True,day='2025-12-24'),masked_id='SENSITIVE_TEST_ONLY'),'feed':dict(state='CONNECTED',security_id=i['security_id'],exchange_segment=i['exchange_segment'],symbol=i['symbol'],ticks=[t],depth_level=d,depth_state='RECEIVED',stream_id='example',cursor=n,book=b)}
def commodity_checks():
 a=sample('FNO',5,1)
 i=a['status']['instrument']
 i.update(instrument='FUTCOM',exchange_segment='MCX_COMM',expiry='2026-02-05')
 a['status'].update(generation=1)
 a['status']['market_session'].update(window=[540,1435])
 a['feed'].update(exchange_segment='MCX_COMM')
 date='2025-12-31'
 bound=dict(instrument=i,generation=1)
 directory=dict(**bound,matched_expiries=[date],contracts=[dict(expiry=date)])
 chain=dict(**bound,received_at=orb20.clock()//1000,options=dict(basis='MCX_FUTURE',expiry=date,
            future_expiry=i['expiry'],reference_id=i['security_id'],symbol=i['symbol']))
 for failure in ('none','generation','reference','cursor','reset','disconnect','no match','switch'):
    calls=[]
    def read(name,body):
        calls.append(name)
        if name=='snapshot':
            assert body=={}
            snap=deepcopy(a)
            if len(calls)>1:
                if failure=='cursor':snap['feed']['cursor']=0
                if failure=='reset':snap['feed']['stream_id']='reset'
                if failure=='disconnect':snap['feed']['state']='DISCONNECTED'
                if failure=='switch':snap['status']['instrument']['expiry']='2026-03-05'
            return snap
        assert body['symbol']==i['symbol'] and body['expected_id']==i['security_id']
        if name=='commodity-options':return directory if failure!='no match' else dict(directory,matched_expiries=[])
        assert name=='commodity-chain' and body['expiry']==date
        r=deepcopy(chain)
        if failure=='reference':r['options']['reference_id']='other'
        if failure=='generation':r['generation']=2
        return r
    try:result=orb20.commodity_copy(read,i)
    except orb20.InvalidSnapshot:
        assert failure!='none'
    else:
        assert failure=='none',failure
        assert result['matched']==[date] and calls==['snapshot','commodity-options','commodity-chain','snapshot']
 with TestClient(app,base_url=ORIGIN) as c:
    assert c.post('/orb-mcx').status_code==403
 print('MCX_READ_GUARDS_OK')

def commodity_width():
 for width,used in [(5,5),(20,20),(20,7),(200,200),(200,23)]:
    x=sample('FNO',width,1)
    f=x['feed'];i=x['status']['instrument'];book=f['book']
    i.update(exchange_segment='MCX_COMM',instrument='FUTCOM',expiry='2026-02-05')
    f['exchange_segment']=book['exchange_segment']='MCX_COMM'
    book['bids']=book['bids'][:used]
    clean=normalize(x,book['received_at_ms'])['map']['data']
    assert clean['level']==width and len(clean['depth']['buy'])==used and len(clean['depth']['sell'])==width
    assert clean['depth']['buy'][-1]['quantity']==book['bids'][-1]['quantity']
 print('SIMULATED_MCX_5_20_200_AND_PARTIAL_OK')

def depth_request_checks():
 q=dict(symbol='GOLD',future='3',expiry='2026-12-31',strike=100,ce='1',pe='2',chainAt=123)
 series=dict(options=dict(expiry=q['expiry'],contracts=[dict(side=side,security_id=k,strike=100,contract_verified=True)
                 for side,k in [('CALL','1'),('PUT','2')]]))
 chain=dict(symbol='GOLD',id='3',series=[series],at=123)
 assert orb20.matches_depth(chain,q)
 from unittest.mock import patch
 for refusal,status in [('unsupported',501),('expired',409),('cooldown',429),('private detail',502)]:
    with patch.object(orb20,'bridge_read',lambda pull,_:pull(lambda action,body:{'refusal':refusal})):
       try:orb20.read_option_depth(q,7)
       except orb20.HTTPException as e:
          assert e.status_code==status and 'private detail' not in e.detail
       else:raise AssertionError('unverified batch accepted')
 for bad in [dict(ce='2'),dict(pe='3'),dict(chainAt=124),dict(symbol='OTHER'),dict(strike=101),dict(extra=True)]:
    assert not orb20.matches_depth(chain,{**q,**bad})
 with TestClient(app,base_url=ORIGIN) as c:
    assert c.post('/orb-option-depth').status_code==403
 print('MCX_DEPTH_BINDING_OK')

def independent_clocks():
 x=sample('FNO',5,30);f=x['feed'];stamp=f['book']['received_at_ms']
 f.update(last_received_at_ms=stamp,stale_after_seconds=15)
 f['ticks'][0]['time']-=20
 for state in ('CONNECTED','STALE'):
    f['state']=state
    stream=Buffer()
    assert stream.ingest(x,stamp),stream.error
    data=stream.view(stamp)['frame']['map']['data']
    assert data['book_only'] and data['last_trade_ms']==stamp-20000
    assert 'frame' not in stream.view(stamp+15001)
    y=sample('FNO',5,31)
    assert stream.ingest(y,stamp+1000)
    assert not stream.view(stamp+1000)['frame']['map']['data'].get('book_only')
 for change in [dict(state='DISCONNECTED'),dict(last_received_at_ms=stamp-16000),
                dict(last_error='lost'),dict(disconnect_code=123),dict(depth_state='INVALID'),
                dict(book=dict(f['book'],received_at_ms=stamp-16000)),
                dict(ticks=[dict(f['ticks'][0],time=stamp//1000+4)]),
                dict(ticks=[dict(f['ticks'][0],time=stamp//1000-1)])]:
    assert not Buffer().ingest(dict(x,feed=dict(f,**change)),stamp),change
 print('INDEPENDENT_RECEIPT_CLOCKS_OK')

def shared_reads():
 import asyncio,threading
 from types import SimpleNamespace
 a=sample('FNO',5,1)
 i=a['status']['instrument'];i.update(instrument='FUTCOM',exchange_segment='MCX_COMM',expiry='2026-02-05')
 a['feed'].update(exchange_segment='MCX_COMM');a['feed']['book']['exchange_segment']=5
 stamp=a['feed']['book']['received_at_ms']
 old=orb20.buf,orb20.clock,orb20.read_commodity
 orb20.buf=Buffer();orb20.clock=lambda:stamp
 assert orb20.buf.ingest(a,stamp)
 req=SimpleNamespace(headers={'origin':ORIGIN,'x-mapper':'mcx-read'})
 entered=threading.Event();release=threading.Event();reads=[]
 def simulated(selected):
    reads.append(selected);entered.set()
    assert release.wait(4)
    return dict(at=stamp,series=[dict(received_at=stamp//1000)])
 async def check():
    async def status():
        try:return await orb20.commodity_snapshot(req)
        except orb20.HTTPException as e:return e.status_code
    def start():return asyncio.create_task(status())
    first=start()
    assert await asyncio.to_thread(entered.wait,2)
    others=[start(),start()]
    await asyncio.sleep(0)
    release.set()
    result=await asyncio.gather(first,*others)
    assert result[0]==result[1]==result[2] and len(reads)==1,result
    assert await status()==result[0] and len(reads)==1
    orb20.buf.epoch+=1;entered.clear();release.clear()
    one=start();assert await asyncio.to_thread(entered.wait,2)
    other=start();await asyncio.sleep(0);one.cancel()
    await asyncio.gather(one,return_exceptions=True)
    orb20.buf.epoch+=1;release.set()
    assert await other==409
    def fail(selected):raise ValueError('test failure')
    orb20.read_commodity=fail
    assert await status()==503
    orb20.read_commodity=simulated
    assert await status()==result[0] and len(reads)==3
    orb20.clock=lambda:stamp+9999
    assert await status()==result[0] and len(reads)==3
    orb20.clock=lambda:stamp+10000
    assert await status()==result[0] and len(reads)==4
    orb20.buf.error='Feed disconnected'
    assert await status()==409
 try:
    orb20.read_commodity=simulated
    asyncio.run(check())
 finally:
    release.set();orb20.buf,orb20.clock,orb20.read_commodity=old
 print('SHARED_READS_OK')

def tick_window_checks():
 for kind,width in [('EQ',5),('FNO',20),('FNO',200)]:
    def window(n):
        x=sample(kind,width,n)
        f=x['feed'];f['incremental']=False;f['last_received_at_ms']=f['book']['received_at_ms']
        f['ticks']=[]
        for j in range(1,n+1):
            a=sample(kind,width,j)['feed'];b=a['book']
            f['ticks'].append(dict(a['ticks'][0],bids=b['bids'],asks=b['asks']))
        return x
    a,b=window(2),window(6)
    for case in ['valid','sparse','tamper','malformed','regression','different book','disconnect','truncated','reconnect']:
        s=Buffer()
        assert s.ingest(a,a['feed']['last_received_at_ms'])
        y=deepcopy(b);t=y['feed']['ticks']
        if case=='sparse':t[2]['bids'].pop()
        if case=='tamper':t[0]['price']+=1
        if case=='malformed':t[2]['bids'][0]['quantity']=-1
        if case=='regression':t[3]['volume']-=10
        if case=='different book':t[-1]['asks'][0]['orders']+=1
        if case=='truncated':del t[:2]
        if case=='disconnect':s.error='Disconnected'
        if case=='reconnect':y['feed']['reconnects']=1
        assert s.ingest(y,y['feed']['last_received_at_ms'])
        if case in ('valid','sparse'):
            assert len(s.frames[1]['mapper']['bids'])==width-(case=='sparse')
            assert [r['map']['data']['volume'] for r in s.frames]==[102,103,104,105,106]
            assert not any(r['map']['data'].get('gapBefore') for r in s.frames)
            assert not s.ingest(y,y['feed']['last_received_at_ms']) and s.seq==5
        else:
            assert len(s.frames)==2 and s.frames[-1]['map']['data']['gapBefore'],case
    s=Buffer()
    assert s.ingest(a,a['feed']['last_received_at_ms'])
    y=deepcopy(b);f=y['feed'];f['ticks'].append(deepcopy(f['ticks'][-1]));f['cursor']+=1
    assert s.ingest(y,f['last_received_at_ms'])
    assert [r['map']['data']['volume'] for r in s.frames]==[102,103,104,105,106]
    # Same-receipt torn ladder and transient quantity regression observed on ORB.
    for field in ('price','volume','terminal'):
        s=Buffer()
        assert s.ingest(a,a['feed']['last_received_at_ms'])
        y=deepcopy(b);ticks=y['feed']['ticks'];f=y['feed']
        mid=deepcopy(ticks[3])
        if field=='price':mid['asks'][1]['price']=mid['asks'][0]['price']
        if field=='volume':mid['volume']+=4
        if field=='terminal':ticks[3]['asks'][1]['price']=ticks[3]['asks'][0]['price']
        ticks.insert(3,mid);f['cursor']+=1
        assert s.ingest(y,f['last_received_at_ms'])
        if field=='terminal':
            # Keep both valid neighbours. The exact missing receipt remains a gap.
            assert [r['map']['data']['volume'] for r in s.frames]==[102,103,105,106]
            assert s.frames[2]['map']['data']['gapBefore'] and s.frames[2]['map']['data']['book_only']
            assert s.gap_reasons=={'invalid terminal ladder':1}
        else:
            assert [r['map']['data']['volume'] for r in s.frames]==[102,103,104,105,106]
            assert s.frames[2]['map']['data']['book_only']
            assert not any(r['map']['data'].get('gapBefore') for r in s.frames)
 print('OVERLAP_AND_BOUNDARIES_OK')

def recovery_checks():
 tick_window_checks()
 stream=Buffer()
 for n in range(303):
    x=sample('EQ',5,n)
    assert stream.ingest(x,x['feed']['book']['received_at_ms'])
 tail=stream.backfill(0)
 assert len(tail)==302 and tail[0]['seq']==1 and tail[-1]['seq']==302
 assert [x['seq'] for x in stream.backfill(300)]==[301,302]
 assert stream.backfill(302)==[] and stream.backfill(303)==[]
 assert tail[0]['frame']['map']['data']['volume']==100
 for d,limit in [(5,1200),(20,1200),(200,600)]:
    bounded=Buffer()
    for n in range(limit+3):
        x=sample('FNO',d,n)
        assert bounded.ingest(x,x['feed']['book']['received_at_ms'])
    assert [r['seq'] for r in bounded.backfill(0)]==list(range(4,limit+3))
 y=sample('EQ',5,305)
 assert stream.ingest(y,y['feed']['book']['received_at_ms'])
 assert stream.frames[-1]['map']['data']['gapBefore']
 z=sample('EQ',5,306)
 z['feed']['stream_id']='reset'
 assert stream.ingest(z,z['feed']['book']['received_at_ms'])
 assert not stream.backfill(0)
 print('RECOVERY_SUFFIX_RESET_OK')

def frame_checks():
 with TestClient(app,base_url=ORIGIN) as client:
    for path in ('/?feed=orb','/?feed=raw','/api/health','/api/health?feed=orb','/?feed=orb&extra=1','/'):
        policy=client.get(path,headers={'sec-fetch-dest':'iframe'}).headers['content-security-policy']
        ancestors=policy.split('frame-ancestors ')[1]
        assert ancestors==('http://127.0.0.1:63863' if path=='/?feed=orb' else "'none'"),(path,ancestors)
        assert "connect-src 'self' ws://127.0.0.1:18108" in policy
    assert "frame-ancestors 'none'" in client.get('/?feed=orb').headers['content-security-policy']
 print('ORB_FRAME_POLICY_OK')

def run():
 frame_checks()
 recovery_checks()
 shared_reads()
 independent_clocks()
 commodity_checks()
 for inst in ['EQ','FNO']:
    for d in [5,20,200]:
        buf=Buffer()
        for n in [0,1,30,59]:
            x=sample(inst,d,n);now=x['feed']['book']['received_at_ms']
            assert buf.ingest(x,now) and not buf.ingest(x,now)
            val=buf.view(now)
            assert 'SENSITIVE' not in json.dumps(val)
            assert len(val['frame']['mapper']['bids'])==len(val['frame']['mapper']['asks'])==d
            assert 'frame' not in buf.view(now+15001)
        assert not buf.ingest(sample(inst,d,0),now-59000)
        print(inst,d,'identity dedup stale cursor OK')
 x=sample('EQ',200,59);now=x['feed']['book']['received_at_ms']
 for path,value in [('status.market_session.open',False),('feed.book.security_id','1'),('feed.book.exchange_segment',2),('feed.book.bids',[]),('feed.book.bids.0.price',100.15),('feed.book.bids.0.price',100.2),('feed.book.bids.0.price',100.123),('feed.book.asks.0.quantity',-1),('feed.book.bids.0.orders',-2),('feed.book.bids.0.price',float('nan')),('feed.book.bids.1.price',100.1),('feed.ticks.0.time',0),('feed.depth_state','INVALID'),('feed.state','DISCONNECTED')]:
    y=deepcopy(x);a=y;keys=path.split('.')
    for k in keys[:-1]:a=a[int(k) if k.isnumeric() else k]
    a[keys[-1]]=value
    assert not Buffer().ingest(y,now),path
 stream=Buffer()
 for epoch,width in enumerate((1,10,257,5),1):
    y=sample('EQ',5,0)
    f=y['feed'];b=f['book'];i=y['status']['instrument']
    i['symbol']=f['symbol']='OTHER'
    i['tick_size']=.025
    b['level']=f['depth_level']=width
    for side,sign in [('bids',-1),('asks',1)]:
        b[side]=[dict(price=100+sign*.025*j,quantity=j,orders=1) for j in range(1,width+1)]
    assert stream.ingest(y,b['received_at_ms'])
    assert len(stream.frames)==1 and stream.epoch==epoch
    bad=deepcopy(y);bad['feed']['stream_id']='bad';bad['feed']['book']['asks']=[]
    assert not stream.ingest(bad,b['received_at_ms']) and stream.epoch==epoch
    assert not stream.ingest(y,b['received_at_ms'])
 print('VARIABLE_WIDTH_RESET_OK')
 orb20.clock=lambda:now
 assert orb20.buf.ingest(x,now)
 c=TestClient(app,base_url=ORIGIN)
 with c.websocket_connect('ws://127.0.0.1:18108/stream',headers={'Origin':ORIGIN}) as ws:
    msg=ws.receive_json()
    assert msg['frame']['mapper']['asks'][199]==[110.1,408]
 assert c.post('/open-orb').status_code==403
 # Delayed history cannot replace a live instrument. Invalid pages cannot reuse old cache entries.
 item=x['status']['instrument']
 other=dict(item,symbol='OTHER',security_id='123456')
 bars=[dict(time=now//60000*60-60,open=10,high=11,low=9,close=10)]
 orb20.orb_history(dict(instrument=other,bars=bars),now)
 assert orb20.chosen()['symbol']==item['symbol']
 bad=deepcopy(x);bad['status']['instrument']=other
 assert not orb20.buf.ingest(bad,now)
 assert orb20.buf.selection['symbol']==item['symbol']
 orb20.orb_history(dict(instrument=other,bars=[]),now)
 assert orb20.chosen()['symbol']==item['symbol']
 orb20.orb_history(dict(instrument=other,bars=bars),now)
 assert orb20.chosen()['symbol']=='OTHER' and 'frame' not in orb20.display()[0]
 assert not orb20.buf.ingest(x,now)
 assert orb20.chosen()['symbol']==item['symbol']
 for n in range(orb20.MAX_HISTORY_KEYS+10):
    assert orb20.capture(dict(other,security_id=str(1000+n)),bars,now,'test')
 assert len(orb20.catalog)<=orb20.MAX_HISTORY_KEYS and len(orb20.revisions)<=orb20.MAX_HISTORY_KEYS
 for side in ['CALL','PUT','CE','PE']:
    opt=sample('FNO',5,0)
    opt['status']['instrument'].update(side=side,strike=100)
    assert normalize(opt,opt['feed']['book']['received_at_ms'])['map']['data']['instrument']['side']==side
 status=c.get('/source').json()
 assert status['fresh'] and status['rejected']==1 and status['duplicates']==1
 assert not orb20.buf.view(now+15001).get('frame')
 assert 'SENSITIVE' not in json.dumps(status)
 print('CACHE_IDENTITY_OPTIONS_HEALTH_OK')
 probe=Buffer()
 point=sample('EQ',5,1)
 stamp=point['feed']['book']['received_at_ms']
 assert probe.ingest(point,stamp)
 point['feed']['state']='STALE'
 assert not probe.ingest(point,stamp) and probe.stale==1 and probe.rejected==0
 assert 'frame' not in probe.view(stamp)
 p3=sample('EQ',5,3)
 assert probe.ingest(p3,p3['feed']['book']['received_at_ms'])
 assert probe.frames[-1]['map']['data']['gapBefore']
 assert not probe.ingest(p3,p3['feed']['book']['received_at_ms'])
 assert probe.duplicates==1
 print('STALE_AND_CURSOR_GAP_OK')
 # Rejected packets must not publish history or rewrite a cursor.
 clean=sample('EQ',5,2);stamp=clean['feed']['book']['received_at_ms']
 for field,value in [('quantity',2**32),('orders',2**32)]:
    bad=deepcopy(clean);bad['feed']['book']['bids'][0][field]=value
    assert not Buffer().ingest(bad,stamp),field
 stream=Buffer()
 assert stream.ingest(clean,stamp)
 bad=deepcopy(clean);bad['feed']['book']['bids'][0]['quantity']+=1
 assert not stream.ingest(bad,stamp) and 'frame' not in stream.view(stamp)
 assert not stream.ingest(clean,stamp) and 'frame' not in stream.view(stamp)
 nxt=sample('EQ',5,3)
 assert stream.ingest(nxt,stamp+1000) and stream.frames[-1]['map']['data']['gapBefore']
 bad=deepcopy(nxt);bad['status']['connected']=False
 bad['feed']['provider_bars']=[dict(time=stamp//60000*60-60,open=99,high=102,low=98,close=100)]
 before=deepcopy(orb20.catalog)
 assert not stream.ingest(bad,stamp+1000) and before==orb20.catalog
 print('ORB_NORMALIZATION_OK')
if __name__=='__main__':commodity_width();depth_request_checks();run()
