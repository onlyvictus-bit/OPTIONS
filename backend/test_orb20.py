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
def run():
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
 print('ORB_NORMALIZATION_OK')
if __name__=='__main__':run()
