"""Offline, single-ring binary WebSocket. One outstanding frame per client.
A decimal text acknowledgement advances a connection-local cursor. Reconnect
after ResyncRequired to acquire a fresh key. No arbitrary cursor jumps.
"""
import asyncio
import json
import math
import re
import struct
import zlib
from contextlib import suppress
from threading import BoundedSemaphore

from fastapi import WebSocket, WebSocketDisconnect
from phase25_clock import ReplayClock
from phase25_ring import Frame, Provenance, Ring, Stream, ResyncRequired, number

# Little-endian length, JSON metadata, zero fill to 8 bytes, BK1K/BK1D.
# 64-bit ordinals and timestamps are decimal strings for browser precision.
def _metadata(f):
    s=f.stream
    meta=[1,s.stream,s.market,str(s.epoch),s.revision,str(s.generation),s.tick,
          str(f.seq),str(f.base),str(f.stamp),f.kind]
    if f.provenance is not None:
        p=f.provenance
        fields=[str(p.archive_ordinal),str(p.book_subindex),
                None if p.wire_subindex is None else str(p.wire_subindex),
                None if p.source_seq is None else str(p.source_seq)]
        # This CRC covers every metadata field, including provenance. The
        # existing payload CRC continues to cover the canonical book chain.
        header=json.dumps([*meta[1:],*fields],separators=(',',':')).encode('ascii')
        fields.append(f'{zlib.crc32(header)&0xffffffff:08x}')
        meta.append(fields)
    return meta


def pack(f):
    meta=_metadata(f)
    h=json.dumps(meta,separators=(',',':')).encode()
    return struct.pack('<I',len(h))+h+bytes(-(4+len(h))%8)+f.payload


def unpack(raw):
    if type(raw)!=bytes or not 20<=len(raw)<=12288:raise ValueError('frame size')
    n=4+struct.unpack_from('<I',raw)[0]
    offset=n+(-n)%8
    if not 12<=len(raw)-offset<=6812 or any(raw[n:offset]):raise ValueError('frame length')
    meta=json.loads(raw[4:n])
    if type(meta) is not list or len(meta) not in (11,12):raise ValueError('schema')
    v,source,market,epoch,revision,generation,tick,seq,base,stamp,kind=meta[:11]
    if v!=1 or kind not in ('key','delta'):raise ValueError('schema')
    s=Stream(source,market,int(epoch),revision,int(generation),tick)
    provenance=None
    if len(meta)==12:
        fields=meta[11]
        if (type(fields) is not list or len(fields)!=5 or
                not all(type(v) is str for v in (fields[0],fields[1],fields[4])) or
                any(v is not None and type(v) is not str for v in fields[2:4]) or
                not re.fullmatch(r'[0-9a-f]{8}',fields[4])):raise ValueError('provenance')
        header=json.dumps([*meta[1:11],*fields[:4]],separators=(',',':')).encode('ascii')
        if f'{zlib.crc32(header)&0xffffffff:08x}'!=fields[4]:raise ValueError('provenance checksum')
        provenance=Provenance(number(int(fields[0]),1),number(int(fields[1])),
                              None if fields[2] is None else number(int(fields[2])),
                              None if fields[3] is None else number(int(fields[3])))
    f=Frame(s,number(int(seq),1),number(int(base)),number(int(stamp)),kind,raw[offset:],provenance)
    if pack(f)!=raw:raise ValueError('noncanonical metadata')
    return f


def local(ws):
    if not ws.client or ws.client.host!='127.0.0.1':return False
    hosts=ws.headers.getlist('host')
    if len(hosts)!=1 or not re.fullmatch(r'127\.0\.0\.1(:[1-9][0-9]{0,4})?',hosts[0]):return False
    if any(k in ws.headers for k in ('forwarded','x-forwarded-for','x-forwarded-host','x-forwarded-proto')):
        return False
    return (ws.scope['scheme']=='ws' and ws.headers.getlist('origin')==['http://'+hosts[0]]
            and int(hosts[0].partition(':')[2] or 80)<=65535)


def mount(app,ring,*,sab=False,max_bytes=4<<20,timeout=5,clients=16,serialize=pack,measure=None):
    if not isinstance(ring,Ring) or type(sab)!=bool:raise ValueError('ring or mode')
    if number(max_bytes,1)>4<<20 or number(clients,1)>256:raise ValueError('budget')
    if type(timeout) not in (int,float) or not math.isfinite(timeout) or not 0<timeout<=60:
        raise ValueError('timeout')
    slots=BoundedSemaphore(clients)
    if sab:
        @app.middleware('http')
        async def isolation(request,call_next):
            response=await call_next(request)
            response.headers['Cross-Origin-Opener-Policy']='same-origin'
            response.headers['Cross-Origin-Embedder-Policy']='require-corp'
            return response

    @app.websocket('/phase25/ws')
    async def distribute(ws: WebSocket):
        if not local(ws):
            await ws.close(1008)
            return
        if not slots.acquire(False):
            await ws.close(1013)
            return
        async def send(frame):
            await asyncio.wait_for(ws.send_bytes(frame),timeout)
        async def next_frame(cursor):
            while True:
                frames=ring.after(cursor)
                if frames:
                    # No per-client frame copy while waiting for an ACK. The
                    # shared ring owns the bytes. Charge the whole unsent lag.
                    charge=0
                    for f in frames:
                        charge+=len(serialize(f)) if measure is None else number(measure(f),1)
                        if charge>max_bytes:
                            raise ResyncRequired('BackpressureDrop',[(cursor+1,frames[-1].seq)])
                    return frames[0]
                await asyncio.sleep(.01)
        async def deliver():
            clock=None
            if ws.query_params:
                if list(ws.query_params.keys())!=['speed'] or len(ws.query_params.getlist('speed'))!=1:
                    raise ResyncRequired('invalid replay parameters')
                speed=ws.query_params['speed']
                if not re.fullmatch(r'[1-9]|10',speed):raise ResyncRequired('invalid speed')
                clock=ReplayClock(int(speed))
                ring.snapshot()
                f=await next_frame(0)
                if f.kind!='key':raise ResyncRequired('missing replay key')
            else:f=ring.snapshot()
            while True:
                if clock:
                    event=dict(kind='book',epoch=f.stream.epoch,ingest_ts_ns=f.stamp)
                    try:await asyncio.to_thread(clock.wait,event)
                    finally:
                        if asyncio.current_task().cancelling():clock.seek()
                raw=serialize(f)
                if len(raw)>max_bytes:
                    raise ResyncRequired('BackpressureDrop',[(f.seq,f.seq)])
                await send(raw)
                ack=await asyncio.wait_for(ws.receive(),timeout)
                if ack['type']=='websocket.disconnect':return
                if ack.get('text')!=str(f.seq):
                    raise ResyncRequired('invalid acknowledgement')
                if clock and f.seq==ring.snapshot().seq:
                    await ws.close(1000,'Replay complete')
                    return
                # Observe disconnect even on a quiet market. The client cannot
                # send another ACK before receiving another frame.
                wait=asyncio.create_task(next_frame(f.seq))
                close=asyncio.create_task(ws.receive())
                try:
                    done,_=await asyncio.wait((wait,close),return_when=asyncio.FIRST_COMPLETED)
                    if close in done:
                        if close.result()['type']=='websocket.disconnect':return
                        raise ResyncRequired('unsolicited input')
                    f=wait.result()
                finally:
                    wait.cancel()
                    close.cancel()
                    await asyncio.gather(wait,close,return_exceptions=True)
        try:
            await ws.accept()
            try:await deliver()
            except ResyncRequired as exc:
                if str(exc)=='no snapshot':
                    await ws.close(1013)
                    return
                await asyncio.wait_for(ws.send_json(dict(kind='ResyncRequired',reason=str(exc),
                    ranges=[[str(a),str(b)] for a,b in exc.ranges])),timeout)
                await ws.close(4009)
        except TimeoutError:
            with suppress(TimeoutError,WebSocketDisconnect,OSError):
                await asyncio.wait_for(ws.close(4009,'ResyncRequired'),timeout)
        except (WebSocketDisconnect,OSError):pass
        finally:slots.release()
    return app
