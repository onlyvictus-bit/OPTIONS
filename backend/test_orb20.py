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
 for bad in ['3','0','01','1.0','',1,True]:
    forged=deepcopy(chain)
    forged['series'][0]['options']['contracts'][0]['security_id']=bad
    assert not orb20.matches_depth(forged,{**q,'ce':bad}),bad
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

def cash_checks():
 from tempfile import TemporaryDirectory
 from pathlib import Path
 from hashlib import sha256
 from unittest.mock import patch
 point=sample('EQ',5,1)
 now=point['feed']['book']['received_at_ms']
 clock=now*1000000
 assert any(getattr(r,'path',None)=='/api/v3/gex/publication' for r in app.routes),'No cash publication route'
 with TemporaryDirectory() as temp, patch.object(orb20,'buf',Buffer()), patch.object(orb20,'clock',lambda:now), TestClient(app,base_url=ORIGIN) as client:
    assert orb20.buf.ingest(point,now)
    endpoint='/api/v3/gex/publication'
    assert client.get(endpoint).status_code==503
    policy='a'*64
    current=Path(temp)/'current.gex'
    def packet(**extra):
        stamp=str(clock)
        metrics=dict(sessionOpen=str(clock-10**9),sessionClose=str(clock+10**10),validUntil=str(clock+10**9),
                     spotKey='NSE_EQ:999999',segment='NSE_FNO',futureKey='NSE_FNO:555',missingLegs=0,expectedLegs=2,options=[{},{}])
        metrics.update(extra)
        levels=dict(segment=metrics['segment'],guidance=False,underlying='SYNTHETIC',asOf=stamp,master='r1',calendar='c1')
        row=dict(schema='india-session-v1',ordinal=1,status='RESEARCH',inputHash='b'*64,policyHash=policy,asOf=stamp,
                 underlying='SYNTHETIC',metrics=metrics,levels=levels)
        body=json.dumps(dict(schema='gex-publication-v1',kind='session',report=json.dumps(row))).encode()
        pin=sha256(body).hexdigest()
        current.write_bytes(pin.encode()+b'\n'+body)
        return pin,body
    with patch.object(orb20,'cash_link',(current,policy)):
        assert client.get(endpoint).status_code==503
        pin,body=packet()
        with patch.object(orb20,'cash_packet',wraps=orb20.cash_packet) as reader:
            async def warm():
                orb20.schedule_cash()
                import asyncio
                await asyncio.gather(orb20.buf.cash_warm,*[orb20.read_cash() for _ in range(5)])
                assert orb20.buf.cash_version==pin
            client.portal.call(warm)
            r=client.get(endpoint)
            assert client.get(endpoint).content==body and reader.call_count==1,'cash packet loaded twice'
        assert r.status_code==200 and r.content==body and r.headers['x-gex-sha256']==pin and r.headers['cache-control']=='no-store'
        assert client.get(endpoint,headers={'sec-fetch-site':'cross-site'}).status_code==403
        current.write_bytes(b'0'*64+b'\n'+body)
        assert client.get(endpoint).status_code==503
        for extra in [dict(spotKey='NSE_EQ:8'),dict(segment='BSE_FNO'),dict(validUntil=str(clock-1)),dict(missingLegs=1)]:
            packet(**extra)
            assert client.get(endpoint).status_code==409
        packet()
        with patch.object(orb20,'clock',lambda:now+16000):assert client.get(endpoint).status_code==409
        policies=Path(temp)/'policies.json'
        policies.write_bytes(json.dumps([policy,'b'*64]).encode())
        digest='catalog:'+sha256(policies.read_bytes()).hexdigest()
        pins=orb20.cash_policies(Path(temp),digest)
        with patch.object(orb20,'cash_link',(current,pins)):assert client.get(endpoint).status_code==200
        policies.write_bytes(b'[]')
        try:orb20.cash_policies(Path(temp),digest)
        except ValueError:pass
        else:raise AssertionError('accepted changed policy list')
        with patch.object(orb20,'cash_link',(current,'f'*64)):assert client.get(endpoint).status_code==409
        with patch.object(orb20,'cash_packet',side_effect=lambda *_:setattr(orb20.buf,'epoch',orb20.buf.epoch+1) or (pin,body,clock)):
            assert client.get(endpoint).status_code==409
 print('CASH_PUBLICATION_PIN_FRESHNESS_RACE_OK')

def depth_rejections():
 for message,code in [('Select one market check.',501),('Commodity session changed.',409),('Unlinked contract.',409),
                      ('Quote cooldown.',429),('Invalid commodity quote batch.',502),('Invalid contract identity.',409)]:
    for envelope in [{'error':message},{'error':{'message':message}},{'detail':message},{'message':message}]:
        assert orb20.depth_failure(400,envelope).status_code==code
 assert orb20.depth_failure(429,{}).status_code==429
 assert 'private' not in orb20.depth_failure(500,{'error':'private'}).detail
 print('DEPTH_REFUSAL_ENVELOPES_OK')

def option_sync_checks():
 import asyncio,hashlib,tempfile
 from pathlib import Path
 from unittest.mock import patch
 a=sample('FNO',5,1)
 i=a['status']['instrument'];i.update(instrument='FUTCOM',exchange_segment='MCX_COMM',expiry='2026-02-05')
 a['status']['generation']=7
 a['feed'].update(exchange_segment='MCX_COMM');a['feed']['book']['exchange_segment']=5
 stamp=a['feed']['book']['received_at_ms']
 pair=dict(symbol=i['symbol'],future=i['security_id'],expiry='2025-12-31',strike=100,ce='11',pe='12',chainAt=stamp)
 legs=[dict(side=side,security_id=k,strike=100,contract_verified=True) for side,k in [('CALL','11'),('PUT','12')]]
 chain=dict(schema='orb-mcx-v1',generation=7,at=stamp,symbol=i['symbol'],id=i['security_id'],future=i['expiry'],
            series=[dict(received_at=stamp//1000,options=dict(expiry=pair['expiry'],contracts=legs))])
 batch=dict(pair,generation=7,received_at_ms=stamp,books={k:dict(bids=[[5,2]],asks=[[6,4]]) for k in ['11','12',pair['future']]})
 packet=dict(kind='depth-batch',source='test',asOf=stamp,futureTick=i['tick_size'],chain=chain,batch=batch)
 async def run_case(file):
    def put(doc):
        body=json.dumps(doc).encode()
        file.write_bytes(hashlib.sha256(body).hexdigest().encode()+b'\n'+body)
    put(packet)
    selected=dict(i,security_id='12',expiry=pair['expiry'],side='PE',strike=100)
    link=deepcopy(packet)
    series=link['chain']['series'][0]
    series['options'].update(reference_id=i['security_id'],future_expiry=i['expiry'],basis='MCX_FUTURE',symbol=i['symbol'])
    series['contracts']=[dict(x,tick_size=i['tick_size'],lot_size=i['lot_size'],expiry=pair['expiry']) for x in legs]
    put(link)
    assert orb20.option_packet(file,selected,stamp)[2]==pair
    for wrong in (dict(strike=101),dict(side='CE'),dict(expiry='2026-01-01'),dict(security_id='13'),dict(tick_size=1),dict(lot_size=2)):
        try:orb20.option_packet(file,dict(selected,**wrong),stamp)
        except orb20.InvalidSnapshot:pass
        else:raise AssertionError(wrong)
    put(packet)
    owner=orb20.OptionHub(file)
    assert orb20.buf.ingest(a,stamp)
    await owner.refresh()
    assert owner.chain==chain and owner.notice()['batch']==batch
    assert owner.notice()['epoch']==orb20.buf.epoch
    for bad in (dict(batch,pe='13'),dict(batch,generation=8),dict(batch,received_at_ms=stamp+1)):
        put(dict(packet,batch=bad))
        await owner.refresh()
        assert not owner.notice().get('batch')
    put(dict(packet,chain=dict(chain,future='2026-03-05')))
    await owner.refresh();assert owner.chain is None
    file.write_bytes(b'corrupt');await owner.refresh()
    assert owner.chain is None
    put(packet);await owner.refresh();assert owner.chain==chain
    orb20.buf.error='disconnected'
    assert owner.notice().get('batch') is None
    await owner.refresh();assert owner.chain is None
    orb20.buf.error=''
    with patch.object(orb20,'clock',lambda:stamp+16000):
        await owner.refresh();assert owner.chain is None
    await owner.refresh();assert owner.chain==chain
    with patch.object(orb20,'read_commodity',return_value=chain) as read,patch.object(orb20,'read_option_depth',return_value=batch) as depth:
        hub=orb20.OptionHub()
        await asyncio.gather(hub.refresh(),hub.refresh())
        assert read.call_count==1 and hub.chain==chain
        await asyncio.gather(hub.select(pair),hub.select(pair))
        assert depth.call_count==1 and hub.notice()['batch']==batch
        await hub.refresh();assert read.call_count==depth.call_count==1
        # Chain rollover must not depend on a foreground browser re-registering
        # the identical pair. A replacement ID must however discard the binding.
        later=stamp+1000
        renewed=dict(chain,at=later)
        renewed_batch=dict(batch,chainAt=later,received_at_ms=later)
        with patch.object(orb20,'clock',lambda:later):
            read.return_value=renewed;depth.return_value=renewed_batch
            hub.next_chain=hub.next_depth=0
            hub.schedule();hub.schedule();await hub.task
            assert hub.notice()['batch']==renewed_batch and depth.call_count==2,'background pair lost'
            revised=deepcopy(renewed);revised['at']=later+1
            revised['series'][0]['options']['contracts'][1]['security_id']='77'
            read.return_value=revised
            with patch.object(orb20,'clock',lambda:later+1):
                hub.next_chain=hub.next_depth=0;await hub.refresh()
                assert hub.pair is None and hub.batch is None and depth.call_count==2
            read.return_value=chain;depth.return_value=batch
        orb20.buf.epoch+=1
        assert hub.notice().get('batch') is None
        def change(_):
            orb20.buf.epoch+=1
            return chain
        read.side_effect=change
        await hub.refresh();assert hub.chain is None
        read.side_effect=None
        await hub.refresh();assert hub.chain==chain
        def late(*args):
            orb20.buf.epoch+=1
            return batch
        depth.side_effect=late
        try:await hub.select(pair)
        except orb20.HTTPException as e:assert e.status_code==409
        else:raise AssertionError('late option books delivered')
 with tempfile.TemporaryDirectory() as td,patch.object(orb20,'buf',Buffer()),patch.object(orb20,'clock',lambda:stamp),patch.object(orb20,'bridge_read',side_effect=AssertionError('network')):
    asyncio.run(run_case(Path(td)/'current.mcx'))
 print('OPTION_SYNC_OFFLINE_OK')

def run():
 option_sync_checks()
 cash_checks()
 depth_rejections()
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
def calendar_checks():
 from orb20 import day_windows,chart_session
 for year in (2027,2033):
    day=dt.date(year,1,1)
    ms=int(dt.datetime.combine(day,dt.time(),orb20.IST).timestamp()*1000)
    now=ms+600*60000
    rows=[dict(exchange=x,start_time=ms+540*60000,end_time=ms+1020*60000) for x in ('MCX','NSE','NFO','BSE','BFO')]
    holiday=[dict(date=day.isoformat(),holiday_type='SPECIAL_TIMING',closed_exchanges=[],open_exchanges=rows)]
    windows=day_windows(day,rows,holiday)
    assert day_windows(day,[],[])=={}
    assert day_windows(day,[],[dict(date=day.isoformat(),holiday_type='TRADING_HOLIDAY',closed_exchanges=['MCX'],open_exchanges=[])])=={}
    for bad,h in [(rows*2,holiday),([dict(rows[0],start_time=ms-1)],[]),(rows,[dict(holiday[0],date='wrong')]),(rows,[dict(holiday[0],closed_exchanges=['MCX'])]),(rows,[dict(holiday[0],open_exchanges=[])])]:
        try:day_windows(day,bad,h)
        except ValueError:pass
        else:raise AssertionError('Invalid schedule accepted')
    for seg in ('NSE_EQ','NSE_FNO','BSE_EQ','BSE_FNO','MCX_COMM'):
        p=sample('EQ',5,1);s=p['status'];f=p['feed']
        s['market_session']=dict(day=day.isoformat(),known=False,open=False,window=None)
        s['instrument'].update(exchange_segment=seg,symbol='GOLD',expiry=day.isoformat(),instrument='FUTCOM')
        f.update(exchange_segment=seg,symbol='GOLD',last_received_at_ms=now)
        f['book'].update(exchange_segment=seg,received_at_ms=now)
        f['ticks'][0].update(time=now//1000,received_at_ms=now)
        assert not Buffer().ingest(p,now)
        before=deepcopy(p)
        assert Buffer().ingest(chart_session(p,now,day,windows),now)
        assert before==p
        for key,val in [('known',True),('day','wrong'),('open',True),('window',[1,2])]:
            bad=deepcopy(p);bad['status']['market_session'][key]=val
            assert not Buffer().ingest(chart_session(bad,now,day,windows),now)
        for at,schedule in [(now,{}),(now,day_windows(day,rows[1:],[]) if seg=='MCX_COMM' else {}),(ms+1020*60000,windows),(ms+539*60000,windows)]:
            assert not chart_session(p,at,day,schedule)['status']['market_session']['open']
        assert chart_session(p,now,day+dt.timedelta(days=1),windows) is p
        for path in ['trade','book','side','contract']:
            bad=deepcopy(p)
            if path=='trade':bad['feed']['ticks'][0]['time']-=20
            if path=='book':bad['feed']['book']['received_at_ms']-=20000
            if path=='side':bad['feed']['book']['bids']=[]
            if path=='contract':bad['feed']['book']['security_id']='1'
            assert not Buffer().ingest(chart_session(bad,now,day,windows),now)
 from unittest.mock import patch
 from time import monotonic
 mcx='<section id="tradingholidayReported">Morning Session Evening Session<tr><td class="holiday-date" data-date="'+day.isoformat()+'"><p>Open</p><p>Closed</p></tr></tbody>'
 orb20.official_hours(day,'MCX',[540,1020],lambda url:mcx)
 for code,win,text in [('MCX',[540,1021],mcx),('MCX',[540,1020],mcx.replace('Open','Closed')),
                       ('MCX',[540,1020],mcx.replace(str(day.year),'1999')),('NSE',[555,930],json.dumps({'CM':[{'tradingDate':day.strftime('%d-%b-%Y')}]}))]:
    try:orb20.official_hours(day,code,win,lambda url:text)
    except ValueError:pass
    else:raise AssertionError('Exchange conflict')
 with patch.object(orb20,'buf',Buffer()),patch.object(orb20,'map_only',True),patch.object(orb20,'_calendar_status',{}),patch.object(orb20,'_calendar_retry',{'MCX':(day,monotonic()+60)}),patch.object(orb20,'_calendars',{'MCX':(day,windows,monotonic()+60)}):
    orb20.observed(p,now)
    assert orb20.buf.view(now)['status']=='ORB' and orb20._calendar_status['used']
    orb20._calendars['MCX']=(day,windows,monotonic()-1)
    orb20.observed(p,now)
    assert 'frame' not in orb20.buf.view(now) and not orb20._calendar_status['used']
 print('DATE_ROLLOVER_SPECIAL_HOURS_AND_FRESH_BOOK_OK')
def calendar_continuity():
 from unittest.mock import patch
 from time import monotonic
 for year in (2027,2028,2032,2040,2100):
    day=dt.date(year,1,1)
    midnight=int(dt.datetime.combine(day,dt.time(),orb20.IST).timestamp()*1000)
    now=midnight+600*60000
    close=midnight+1020*60000
    def snapshot(seg,at):
        snap=sample('EQ',5,1);s=snap['status'];f=snap['feed']
        s.update(generation=7,market_session=dict(known=False,open=False,window=None,day=day.isoformat()))
        name='GOLD' if seg=='MCX_COMM' else 'TEST'
        s['instrument'].update(symbol=name,exchange_segment=seg)
        if not seg.endswith('_EQ'):s['instrument'].update(expiry=(day+dt.timedelta(days=31)).isoformat(),instrument='FUTCOM' if seg=='MCX_COMM' else 'FUTSTK')
        f.update(symbol=name,exchange_segment=seg,last_received_at_ms=at)
        f['book'].update(exchange_segment=seg,received_at_ms=at)
        f['ticks'][0].update(time=at//1000,received_at_ms=at)
        return snap
    caches={code:(day,{code:[540,1020]},monotonic()+90) for code in orb20.EXCHANGE.values()}
    retries={code:(day,monotonic()+90) for code in caches}
    with patch.object(orb20,'clock',lambda:now),patch.object(orb20,'map_only',True),patch.object(orb20,'_calendar_retry',retries),patch.object(orb20,'_calendars',caches),patch.object(orb20,'_calendar_status',{}),patch.object(orb20,'catalog',{}),patch.object(orb20,'revisions',{}):
        snap=snapshot('MCX_COMM',now);i=snap['status']['instrument']
        expiry=day.isoformat()
        bound=dict(instrument=i,generation=7)
        calls=[]
        def read(action,body):
            calls.append(action)
            if action=='snapshot':return deepcopy(snap)
            if action=='commodity-options':return dict(**bound,matched_expiries=[expiry],contracts=[dict(expiry=expiry)])
            assert action=='commodity-chain'
            return dict(**bound,received_at=now//1000,options=dict(basis='MCX_FUTURE',expiry=expiry,future_expiry=i['expiry'],reference_id=i['security_id'],symbol=i['symbol']))
        answer=orb20.commodity_copy(read,i)
        assert answer['closeMinute']==1020 and calls==['snapshot','commodity-options','commodity-chain','snapshot']
        assert not snap['status']['market_session']['known']
        # A fresh receipt can still be a book from before today's opening.
        opening=midnight+540*60000
        early=snapshot('MCX_COMM',opening)
        early['feed']['book']['received_at_ms']-=1000
        def read_early(action,body):
            assert action=='snapshot',action
            return early
        with patch.object(orb20,'clock',lambda:opening):
            try:orb20.commodity_copy(read_early,i)
            except orb20.InvalidSnapshot:pass
            else:raise AssertionError('pre-open quote accepted')
        for fault in ('closed','mismatch','stale','book','crossed','other day','old cache','expired cache','not passive','switched','closing'):
            calls.clear()
            def broken(action,body):
                out=read(action,body)
                if action=='snapshot':
                    f=out['feed'];s=out['status']['market_session']
                    if fault=='closed':s['known']=True
                    if fault=='mismatch':f['security_id']='42'
                    if fault=='stale':f['ticks'][0]['time']-=16
                    if fault=='book':f['book']['received_at_ms']-=16000
                    if fault=='crossed':f['book']['asks'][0]['price']=f['book']['bids'][0]['price']
                    if fault=='other day':s['day']=(day-dt.timedelta(days=1)).isoformat()
                    if fault=='switched' and len(calls)>1:f['stream_id']='reset'
                return out
            test=dict(caches)
            if fault=='old cache':test['MCX']=(day-dt.timedelta(days=1),{'MCX':[540,1020]},monotonic()+90)
            if fault=='expired cache':test['MCX']=(day,{'MCX':[540,1020]},monotonic()-1)
            with patch.object(orb20,'map_only',fault!='not passive'),patch.object(orb20,'_calendars',test),patch.object(orb20,'clock',lambda:close if fault=='closing' and len(calls)>1 else now):
                try:orb20.commodity_copy(broken,i)
                except orb20.InvalidSnapshot:pass
                else:raise AssertionError(fault)
            if fault not in ('switched','closing'):assert calls==['snapshot'],fault
        for seg,code in orb20.EXCHANGE.items():
            def bar(m,v=4):return dict(time=midnight//1000+m*60,open=20,high=21,low=18,close=19,volume=v)
            live=snapshot(seg,now);key=orb20.identity(live['status']['instrument'])
            live['feed']['provider_bars']=[bar(539),bar(540,4.0),bar(598,-1),bar(599),bar(600),bar(-1),dict(bar(588),symbol='OTHER'),dict(bar(587),security_id='42')]
            with patch.object(orb20,'buf',Buffer()):
                orb20.observed(live,now)
                assert orb20.buf.view(now)['status']=='ORB'
                assert [x[0] for x in orb20.catalog[key]['bars']]==[midnight+540*60000,now-60000]
                after=snapshot(seg,close+1000)
                after['feed']['provider_bars']=[bar(1019),bar(1020),bar(599,7)]
                orb20.observed(after,close+1000)
                assert 'frame' not in orb20.buf.view(close+1000)
                bars=orb20.catalog[key]['bars']
                assert len(bars)==3 and bars[-1][0]==close-60000 and bars[1][-1]==7
                previous=deepcopy(bars)
                for field,value in [('security_id','42'),('state','DISCONNECTED'),('stream_id','other')]:
                    bad=deepcopy(after);bad['feed'][field]=value;bad['feed']['provider_bars']=[bar(870)]
                    orb20.observed(bad,close+1000)
                    assert orb20.catalog[key]['bars']==previous
                wrong=deepcopy(after);wrong['status']['generation']+=1
                wrong['feed']['provider_bars']=[bar(871)]
                orb20.observed(wrong,close+1000)
                assert orb20.catalog[key]['bars']==previous
            # Independent stream, with the final fresh book still inside its 15s lifetime.
            with patch.object(orb20,'buf',Buffer()):
                last=snapshot(seg,close-1000)
                orb20.observed(last,close-1000)
                assert 'frame' in orb20.buf.view(close-1) and 'frame' not in orb20.buf.view(close)
                assert 'frame' not in orb20.buf.view(midnight+86400000)
        # Same contract across the IST year boundary. No network or calendar carry-over.
        with patch.object(orb20,'buf',Buffer()),patch.object(orb20,'_refreshing') as gate:
            gate.acquire.return_value=False
            prior=day-dt.timedelta(days=1)
            previous=snapshot('NSE_EQ',now-86400000)
            previous['status']['market_session']['day']=prior.isoformat()
            current=snapshot('NSE_EQ',now)
            caches['NSE']=(prior,{'NSE':[540,1020]},monotonic()+90)
            orb20.observed(previous,now-86400000)
            old_epoch=orb20.buf.epoch
            assert 'frame' in orb20.buf.view(now-86400000)
            orb20.observed(current,now)
            assert 'frame' not in orb20.buf.view(now) and not orb20._calendar_status['verified']
            caches['NSE']=(day,{'NSE':[555,930]},monotonic()+90)
            orb20.observed(current,now)
            assert 'frame' in orb20.buf.view(now) and orb20.buf.epoch>old_epoch and len(orb20.buf.frames)==1
        print('SESSION_CHAIN_AND_BACKFILL_OK',year)
 print('CALENDAR_CONTINUITY_OK')

def calendar_refresh_checks():
 # Exercise the actual date URLs, exchange veto and refresh lifecycle. No
 # schedule or network service is installed in the application process.
 from unittest.mock import patch
 from time import monotonic
 original=orb20.official_hours
 for day in (dt.date(2027,1,1),dt.date(2032,2,29),dt.date(2100,1,1)):
    midnight=int(dt.datetime.combine(day,dt.time(),orb20.IST).timestamp()*1000)
    rows=[dict(exchange=code,start_time=midnight+555*60000,end_time=midnight+930*60000)
          for code in orb20.EXCHANGE.values()]
    holiday=dict(date=day.isoformat(),holiday_type='SPECIAL_TIMING',closed_exchanges=[],open_exchanges=rows)
    other=day+dt.timedelta(days=1)
    urls=[]
    def read(url):
        urls.append(url)
        if 'api.upstox.com' in url:
            assert url.endswith('/'+day.isoformat())
            return json.dumps(dict(status='success',data=[holiday] if '/holidays/' in url else rows))
        if 'www.mcxindia.com' in url:
            return '<section id="tradingholidayReported">Morning Session Evening Session<tr><td class="holiday-date" data-date="'+other.isoformat()+'"><p>Closed</p><p>Closed</p></tr></tbody>'
        if 'www.nseindia.in' in url:
            return json.dumps({k:[dict(tradingDate=other.strftime('%d-%b-%Y'))] for k in ('CM','FO')})
        assert 'www.bseindia.com' in url
        if url.endswith('listholi'):return '<script src="/assets/includenew/js/main-a.js">'
        if url.endswith('main-a.js'):return 'path:"static",loadChildren:()=>import("./chunk-b.js")'
        if url.endswith('chunk-b.js'):return 'path:"markets",loadChildren:()=>import("./chunk-c.js")'
        return 'title:"Trading Holidays for '+str(day.year)+' - Equity Segment, Equity Derivative Segment",rows:[{date:"'+other.strftime('%d-%b-%y')+'",holiday:"fixture"}]'
    with patch.object(orb20,'public_text',read),patch.object(orb20,'official_hours',lambda d,c,w:original(d,c,w,read)),patch.object(orb20,'_calendars',{}),patch.object(orb20,'_calendar_retry',{}),patch.object(orb20,'_refreshing',orb20.threading.Lock()):
        for code in orb20.EXCHANGE.values():
            assert orb20._refreshing.acquire(False)
            orb20.refresh_calendar(day,code)
            cached,windows,until=orb20._calendars[code]
            assert cached==day and windows=={code:[555,930]} and until>monotonic()
        assert len([u for u in urls if 'api.upstox.com' in u])==10
        with patch.object(orb20,'public_text',side_effect=OSError('offline')):
            assert orb20._refreshing.acquire(False)
            orb20.refresh_calendar(other,'NSE')
            assert orb20._calendars['NSE'][0]==day and orb20._calendar_retry['NSE'][0]==other
        print('DATE_URL_REFRESH_5_SEGMENTS_OK',day.isoformat())

def closed_history_checks():
 from unittest.mock import patch
 from tempfile import TemporaryDirectory
 from pathlib import Path
 import time
 o=orb20
 x=sample('EQ',5,1);i=x['status']['instrument']
 stub=dict(i);del stub['lot_size']
 r=normalize(x,x['feed']['book']['received_at_ms'])
 r['map']['data']['source']='archive'
 key=o.identity(i)
 with TemporaryDirectory() as root,patch.object(o,'depth_cache',{key:[r]}),patch.object(o,'catalog',{}),patch.object(o,'revisions',{}),patch.object(o,'buf',Buffer()):
    assert o.archive_selection(stub)['lot_size']==1 and 'lot_size' not in stub
    for bad in [dict(stub,lot_size=2),dict(stub,security_id='333'),dict(stub,exchange_segment='BSE_EQ')]:
        assert o.archive_selection(bad)==bad
    o.buf.selection=stub
    day=dt.date.fromisoformat(x['status']['market_session']['day'])
    midnight=int(dt.datetime.combine(day,dt.time(),o.IST).timestamp())
    now=(midnight+950*60)*1000
    bar=dict(time=midnight+600*60,open=100,high=104,low=99,close=102,volume=100)
    x['status']['market_session'].update(known=False,open=False,window=None)
    x['feed'].update(last_received_at_ms=now-10000000,provider_bars=[bar,dict(bar,time=bar['time']+60,symbol='OTHER')],history_revision=1)
    with patch.object(o,'map_only',True),patch.object(o,'_calendars',{'NSE':(day,{'NSE':[555,930]},time.monotonic()+200)}),patch.object(o,'_calendar_retry',{'NSE':(day,time.monotonic()+200)}),patch.object(o,'history_dir',Path(root)):
        bad=deepcopy(x);bad['feed']['security_id']='3';o.observed(bad,now)
        assert not o.catalog
        o.observed(x,now)
        assert len(o.catalog[key]['bars'])==1 and 'frame' not in o.buf.view(now)
        original=deepcopy(o.catalog[key]['bars'])
        o.catalog.clear();o.restore_history(now)
        assert o.catalog[key]['bars']==original and 'frame' not in o.buf.view(now)
        o.restore_history(now);assert len(o.catalog[key]['bars'])==1
        with patch.object(o,'_history_request',None):
            o.independent_history(Path(root),stub,now)
            req=json.loads((Path(root)/'chart-request.json').read_text())
            result=Path(root)/'current.bars'
            result.write_text(json.dumps(dict(req,bars=[dict(bar,symbol=i['symbol'],time=bar['time']+60)])))
            o.independent_history(Path(root),dict(stub,security_id='3'),now+10)
            assert len(o.catalog)==1
            o.independent_history(Path(root),stub,now+20)
            assert len(o.catalog[key]['bars'])==1
            req=json.loads((Path(root)/'chart-request.json').read_text())
            result.write_text(json.dumps(dict(req,bars=[dict(bar,symbol=i['symbol'],time=bar['time']+60)])))
            o.independent_history(Path(root),stub,now+30)
            assert len(o.catalog[key]['bars'])==2
        live=sample('EQ',5,3);stamp=live['feed']['book']['received_at_ms']
        assert o.buf.ingest(live,stamp) and o.buf.view(stamp)['status']=='ORB'
 print('CLOSED_HISTORY_MATCH_RESTORE_RESUME_OK')

if __name__=='__main__':closed_history_checks();calendar_refresh_checks();calendar_continuity();calendar_checks();commodity_width();depth_request_checks();run()
