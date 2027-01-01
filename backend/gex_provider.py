"""Opt-in, single-consumer Dhan market-data process for gex-dhan.loopbackPort.

No startup on import. No shared desk, selection, archive, vault or recording.
Only run after independent provider authorization, using a trusted local ORB
source directory. Receipt clocks describe local observation, never exchange time.
"""
from __future__ import annotations

import argparse
import hashlib
import asyncio
from datetime import date, datetime, timedelta, timezone
from importlib import import_module
import json
import math
import os
from pathlib import Path
import re
import struct
import sys
import time
from types import ModuleType, SimpleNamespace
from urllib.parse import urlencode

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from websockets.asyncio.client import connect as ws_connect
from websockets.exceptions import InvalidStatus


SEGMENTS = {"IDX_I": 0, "NSE_EQ": 1, "NSE_FNO": 2, "BSE_EQ": 4, "MCX_COMM": 5, "BSE_FNO": 8}
SPOT = {"NSE_EQ", "BSE_EQ", "IDX_I"}
IST = timezone(timedelta(hours=5, minutes=30))
NS = 1_000_000_000


def load_orb(directory):
    """Import the pure functions under a private package, bypassing app startup."""
    path = Path(directory).resolve(strict=True)
    name = "_gex_orb"
    if name not in sys.modules:
        package = ModuleType(name)
        package.__path__ = [str(path)]
        sys.modules[name] = package
    if sys.modules[name].__path__ != [str(path)]:
        raise ValueError("ORB source changed")
    data = import_module(name + ".dhan_data")
    feed = import_module(name + ".dhan_feed")
    service = import_module(name + ".dhan_service")
    if data.OPTION_CHAIN_PATH != "/optionchain" or data.INTRADAY_PATH != "/charts/intraday":
        raise ValueError("Unsupported ORB API")
    return SimpleNamespace(market=data.MarketData, canonical=service._canonical_bars, strike=data._strike_key, rows=data._option_rows,
                           links=import_module(name + ".mcx_links"), transport=service.transport, problem=service.Problem, candles=data._candles,
                           decode_full_packet=feed.decode_full_packet)


def require(ok):
    if not ok:
        raise ValueError("Invalid market data")


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs))
    return obj


def read_json(raw, limit):
    require(type(raw) in (str, bytes) and 0 < len(raw) <= limit)
    result = json.loads(raw, object_pairs_hook=unique)
    require(type(result) is dict)
    return result


def subscribe(raw, active):
    batch = read_json(raw, 16384)
    require(set(batch) == {"depth", "request"})
    depth, req = batch["depth"], batch["request"]
    require(type(depth) is int and depth in (0, 5) and type(req) is dict)
    require(set(req) == {"RequestCode", "InstrumentCount", "InstrumentList"})
    rows = req["InstrumentList"]
    require(type(req["RequestCode"]) is int and req["RequestCode"] == (15 if depth == 0 else 21))
    require(type(rows) is list and type(req["InstrumentCount"]) is int
            and 1 <= len(rows) == req["InstrumentCount"] <= 100 and len(active) + len(rows) <= 5000)
    additions = {}
    for row in rows:
        require(type(row) is dict and set(row) == {"ExchangeSegment", "SecurityId"})
        name, sid = row["ExchangeSegment"], row["SecurityId"]
        require(isinstance(name, str) and name in SEGMENTS and (name != "IDX_I" or depth == 0))
        require(isinstance(sid, str) and re.fullmatch("[1-9][0-9]{0,9}", sid) and int(sid) <= 0xffffffff)
        key = SEGMENTS[name], int(sid)
        require(key not in active and key not in additions)
        additions[key] = depth
    active.update(additions)
    return json.dumps(req)


def validate_frame(frame, active, decode, sparse=False):
    """Leave provider last-trade timestamps intact for the dated session's age gate."""
    require(type(frame) is bytes and 0 < len(frame) <= 1_048_576)
    offset = 0
    while offset < len(frame):
        require(offset + 8 <= len(frame))
        kind, length, code, sid = struct.unpack_from("<BHBI", frame, offset)
        if kind == 50:
            raise PermissionError
        require((code, sid) in active and offset + length <= len(frame))
        expected = (2, 16) if active[code, sid] == 0 else (8, 162)
        require((kind, length) in ((6, 16), expected))
        if kind == 8:
            book = decode(frame[offset:offset + length])
            require(book["segment_code"] == code and book["security_id"] == str(sid))
            bid, ask = book["bids"][0], book["asks"][0]
            for level in (bid, ask):
                require((level["quantity"] > 0 and 0 < level["price"] < math.inf)
                        or (sparse and level["quantity"] == level["price"] == 0))
            if bid["quantity"] and ask["quantity"]:
                require(bid["price"] < ask["price"])
        offset += length


def chain_body(raw):
    """Forward market fields only. Contract coverage and units belong to the dated catalog."""
    require(raw.get("status") == "success")
    data = raw["data"]
    require(isinstance(data["oc"], dict) and 0 < len(data["oc"]) <= 5000)
    oc = {}
    for strike, pair in data["oc"].items():
        require(re.fullmatch(r"[0-9]{1,12}(?:\.[0-9]{1,12})?", strike) and type(pair) is dict)
        oc[strike] = {}
        for side in ("ce", "pe"):
            leg = pair.get(side)
            if leg is None:
                continue
            require(type(leg) is dict)
            out = {}
            for key in ("security_id", "oi", "volume", "implied_volatility", "last_price", "top_bid_price", "top_ask_price", "top_bid_quantity", "top_ask_quantity"):
                value = leg.get(key)
                if value is None:
                    continue
                if key == "security_id":
                    require(re.fullmatch("[1-9][0-9]{0,14}", str(value)))
                else:
                    require(type(value) in (float, int) and math.isfinite(value) and value >= 0)
                out[key] = value
            oc[strike][side] = out
    result = {"oc": oc}
    if "last_price" in data:
        price = data["last_price"]
        require(type(price) in (int, float) and 0 < price < math.inf)
        result["last_price"] = price
    return {"status": "success", "data": result}


def opening_rows(raw, start, received, candles):
    wanted = [start + i * 300 for i in range(3)]
    require(received >= (start + 900) * NS)
    rows = {}
    for row in candles(raw, "OPENING"):
        at = row["time"]
        if at in wanted:
            require(at not in rows)
            rows[at] = {k: row[k] for k in ("high", "low", "close")}
    require(len(rows) == 3)
    return [dict(rows[t], start=str(t * NS), available=str(received)) for t in wanted]


def pinned_transport(orb, plan, transport, mcx=None):
    """Delegate only an exact, active, locally pinned universe to ORB's read-only methods."""
    revisions = plan["revisions"]
    require(plan["schema"] == "dhan-independent-v1" and revisions)
    def current():
        now = time.time_ns()
        groups = {}
        for rev in revisions:
            stamp = int(rev["validFrom"]), int(rev["available"])
            if max(stamp) > now:
                continue
            for u in rev["series"]:
                key = u["segment"], u["underlying"]
                if key not in groups or stamp > groups[key][0]:
                    groups[key] = stamp, rev
        for _, rev in groups.values():
            if now < int(rev["validUntil"]):
                for u in rev["series"]:
                    if int(u["open"]) <= now < min(int(u["close"]), int(u["futureEnd"])):
                        yield u

    def allow(keys):
        wanted = set(keys)
        for u in current():
            for key in [u.get("spotKey"), u["futureKey"], *(x["instrument"]["key"] for x in u["contracts"])]:
                if key:
                    market, sid = key.split(":")
                    wanted.discard((SEGMENTS[market], int(sid)))
        require(not wanted)

    def download(method, path, body):
        key = body["UnderlyingSeg"] + ":" + str(body["UnderlyingScrip"]) if path == "/optionchain" else body["exchangeSegment"] + ":" + body["securityId"]
        matches = [u for u in current() if u.get("spotKey", u["futureKey"]) == key]
        if path == "/charts/intraday":
            require(matches and all(u["day"] == body["fromDate"][:10] and
                    datetime.fromtimestamp(int(u["open"])//NS,IST).isoformat(" ")[:19] == body["fromDate"] for u in matches))
            return transport(method,path,body)
        require(method == "POST" and path == "/optionchain")
        expiry = body["Expiry"]
        matches = [u for u in matches if int(u["settlement"].get(expiry,0)) > time.time_ns()]
        require(matches)
        u = matches[0]
        symbol, sid = u["underlying"], str(body["UnderlyingScrip"])
        def listed(v):
            return [dict(side="CALL" if x["extension"]["right"]=="CE" else "PUT", strike=float(x["extension"]["strike"]),
                         symbol=v["underlying"], security_id=x["instrument"]["native_id"], expiry=expiry,
                         lot_size=int(x["instrument"]["lot_quanta"])) for x in v["contracts"] if x["extension"]["expiry"]==expiry]
        legs = listed(u)
        require(legs and all(listed(other)==legs for other in matches))
        lot = legs[0]["lot_size"]
        require(all(l["lot_size"]==lot for l in legs))
        result = None
        def read(verb, route, payload):
            nonlocal result
            # The original equity helper is NSE-specific. The approved master
            # controls the actual segment supplied to the common transport.
            require(result is None and (verb,route)==(method,path) and payload==body)
            result=transport(verb,route,payload)
            return result
        underlying = dict(symbol=symbol,security_id=sid)
        try:
            if body["UnderlyingSeg"]=="MCX_COMM":
                future=dict(underlying,exchange_segment="MCX_COMM",instrument="FUTCOM",
                            expiry=datetime.fromtimestamp(int(u["futureEnd"])//NS,IST).date().isoformat())
                require(mcx and expiry in orb.links.linked_expiries(future,legs,mcx))
                view=SimpleNamespace(commodity_options=lambda name,date: legs if (name,date)==(symbol,expiry) else [])
                orb.market.commodity_chain(view,read,future,expiry)
            elif body["UnderlyingSeg"]=="NSE_EQ":
                view=SimpleNamespace(resolve=lambda name:underlying, _option_lots={(symbol,sid,expiry):lot},
                    _option_contracts={(symbol,expiry,orb.strike(l["strike"]),l["side"]):SimpleNamespace(security_id=l["security_id"]) for l in legs})
                orb.market.options(view,read,symbol,expiry)
            else:
                require(body["UnderlyingSeg"] in ("BSE_EQ","IDX_I"))
                require(orb.rows(read(method,path,body),lot))
        except Exception as exc:
            if isinstance(exc.__cause__,PermissionError):
                raise PermissionError from None
            raise
        # Never expose ORB's unit-dependent GEX estimate. The chart calculates once.
        expected={(l["strike"],l["side"]):l["security_id"] for l in legs}
        seen=set()
        for strike,pair in result["data"]["oc"].items():
            for side,label in (("ce","CALL"),("pe","PUT")):
                if pair.get(side) is None:
                    continue
                identity=float(strike),label
                require(identity in expected and identity not in seen and
                        str(pair[side].get("security_id",expected[identity]))==expected[identity])
                seen.add(identity)
        require(seen==set(expected))
        return result
    return allow,download


def download_history(orb, plan, item, send, now):
    """Use the dated series to select a single contract and completed session."""
    require(plan["schema"]=="dhan-independent-v1")
    key=item["exchange_segment"]+":"+item["security_id"]
    matches={}
    for rev in plan["revisions"]:
        stamp=int(rev["validFrom"]),int(rev["available"])
        if not max(stamp)<=now<int(rev["validUntil"]):continue
        for u in rev["series"]:
            if u["underlying"]!=item["symbol"] or int(u["open"])+60*NS>now:continue
            spot=u.get("spotKey","")
            family="IDX" if spot.startswith("IDX_I:") else "STK" if spot else "COM"
            expiry=side=strike=lot=None
            if key==spot:
                kind="INDEX" if family=="IDX" else "EQUITY"
                tick=u["spotTick"]
            elif key==u["futureKey"]:
                kind="FUT"+family
                expiry=datetime.fromtimestamp(int(u["futureEnd"])//NS,IST).date().isoformat()
                tick,lot=u["futureTick"],int(u["futureLot"])
            else:
                legs=[x for x in u["contracts"] if x["instrument"]["key"]==key]
                if not legs:continue
                require(len(legs)==1)
                meta,e=legs[0]["instrument"],legs[0]["extension"]
                kind="OPTFUT" if family=="COM" else "OPT"+family
                expiry,side,strike=e["expiry"],e["right"],float(e["strike"])
                tick,lot=int(meta["tick_num"])/int(meta["tick_den"]),int(meta["lot_quanta"])
            rank=u["day"],stamp
            match=(kind,tick,lot,expiry,side,strike,int(u["open"])//NS,int(u["close"])//NS)
            require(matches.setdefault(rank,match)==match)
    require(matches)
    day,stamp=max(matches)
    kind,tick,lot,expiry,side,strike,start,end=matches[day,stamp]
    require(item["tick_size"]==tick and item.get("expiry")==expiry and (item.get("strike") or None)==strike
            and (lot is None or item.get("lot_size")==lot)
            and {"CALL":"CE","PUT":"PE"}.get(item.get("side"),item.get("side") or None)==side)
    require(datetime.fromtimestamp(start,IST).date().isoformat()==day and start%60==end%60==0
            and 0<end-start<=86400 and 0<=now//NS-start<8*86400)
    def read(verb,path,body):
        require((verb,path)==("POST","/charts/intraday") and body["interval"]=="1"
                and body["exchangeSegment"]+":"+body["securityId"]==key)
        return send(verb,path,dict(body,fromDate=datetime.fromtimestamp(start-60,IST).isoformat(" ")[:19],
                                    toDate=datetime.fromtimestamp(min(end,now//NS//60*60),IST).isoformat(" ")[:19]))
    rows=orb.market().history_instrument(read,dict(item,instrument=kind),day,day,refresh=True)
    return [r for r in orb.canonical(rows,item) if start<=r["time"] and r["time"]+60<=min(end,now//NS)]

def create_app(port, download, connect, decode_full_packet, *, candles=None, allow=None, history=None):
    """The two transports are injectable so offline tests cannot reach the broker."""
    app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None, redirect_slashes=False)
    owner = None
    due, busy = {}, set()

    if history:
        directory,fetch=history
        request=directory/"chart-request.json"
        async def refresh():
            route="/charts/intraday"
            last=None
            while True:
                await asyncio.sleep(2)
                try:
                    if not request.is_file() or request.is_symlink() or request.stat().st_size>4096:continue
                    raw=request.read_bytes()
                    data=read_json(raw,4096)
                    if not 0<=time.time()-data["at"]<=90:continue
                    mark=(data["id"],int(time.time()//60))
                    if last==mark or route in busy or time.monotonic()<due.get(route,0):continue
                    last=mark
                    busy.add(route)
                    try:
                        rows=await asyncio.to_thread(fetch,data["instrument"])
                    finally:
                        busy.discard(route)
                        due[route]=time.monotonic()+1
                    if not rows or read_json(request.read_bytes(),4096)["id"]!=data["id"]:continue
                    import tempfile
                    with tempfile.NamedTemporaryFile("w",dir=directory,delete=False) as f:
                        json.dump(dict(id=data["id"],instrument=data["instrument"],bars=rows),f,allow_nan=False)
                    os.replace(f.name,directory/"current.bars")
                    app.state.history_status="received"
                except Exception:
                    app.state.history_status="unavailable"
        @app.on_event("startup")
        async def start_history():
            app.state.history_task=asyncio.create_task(refresh())
        @app.on_event("shutdown")
        async def stop_history():
            app.state.history_task.cancel()

    def local(peer):
        return (peer.client and peer.client.host == "127.0.0.1"
                and peer.headers.getlist("host") == [f"127.0.0.1:{port}"]
                and "origin" not in peer.headers and not peer.url.query)

    @app.websocket("/p0f/market")
    async def market(ws: WebSocket):
        nonlocal owner
        if not local(ws) or owner is not None:
            await ws.close(code=1008)
            return
        active = {}
        owner = active
        code = 1011
        try:
            await ws.accept()
            first = subscribe(await asyncio.wait_for(ws.receive_text(), 8), active)
            if allow:
                allow(active)
            async with connect() as upstream:
                await upstream.send(first)

                async def requests():
                    while True:
                        request = subscribe(await ws.receive_text(), active)
                        if allow:
                            allow(active)
                        await upstream.send(request)

                async def packets():
                    while True:
                        frame = await asyncio.wait_for(upstream.recv(), 45)
                        validate_frame(frame, active, decode_full_packet, sparse=allow is not None)
                        await ws.send_bytes(frame)

                tasks = [asyncio.create_task(fn()) for fn in (requests, packets)]
                try:
                    done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
                    for task in done:
                        task.result()
                finally:
                    for task in tasks:
                        task.cancel()
                    await asyncio.gather(*tasks, return_exceptions=True)
        except (WebSocketDisconnect, asyncio.CancelledError):
            return
        except PermissionError:
            code = 4403
        except InvalidStatus as exc:
            if exc.response.status_code in (401, 403):
                code = 4403
        except Exception:
            # WebSocket failures can include a URL with provider credentials.
            pass
        finally:
            if owner is active:
                owner = None
        try:
            await ws.close(code=code)
        except (RuntimeError, WebSocketDisconnect):
            pass

    @app.post("/p0f/optionchain")
    @app.post("/p0f/opening")
    async def read(req: Request):
        def reply(status, value=None):
            return JSONResponse(value or {"status": "unavailable"}, status_code=status,
                                headers={"Cache-Control": "no-store"})

        if not local(req):
            return reply(403)
        opening = req.url.path == "/p0f/opening"
        try:
            require(req.headers.getlist("content-type") == ["application/json"]
                    and 0 < int(req.headers.get("content-length", 0)) <= 512
                    and "transfer-encoding" not in req.headers)
            body = read_json(await req.body(), 512)
            field = "day" if opening else "Expiry"
            require(set(body) == ({"UnderlyingScrip", "UnderlyingSeg", field} | ({"open"} if opening else set())))
            day = date.fromisoformat(body[field])
            name, sid = body["UnderlyingSeg"], body["UnderlyingScrip"]
            require(day.isoformat() == body[field] and type(sid) is int and 0 < sid <= 0xffffffff)
            require(name in (SPOT if opening else SPOT | {"MCX_COMM"}))
            if opening:
                require(isinstance(body["open"],str) and re.fullmatch("[1-9][0-9]{0,18}",body["open"]))
                start, remainder = divmod(int(body["open"]), NS)
                first = datetime.fromtimestamp(start, IST)
                require(not remainder and not first.second and first.date() == day and time.time_ns() >= (start+900)*NS)
        except (ValueError, TypeError, RecursionError, OverflowError, OSError):
            return reply(400)
        session = owner
        if session is None or (SEGMENTS[name], sid) not in session:
            return reply(409)
        path, payload = "/optionchain", body
        if opening:
            if not candles:
                return reply(503)
            path = "/charts/intraday"
            payload = dict(securityId=str(sid), exchangeSegment=name, interval="5", oi=False,
                           instrument="INDEX" if name == "IDX_I" else "EQUITY",
                           fromDate=first.isoformat(" ")[:19], toDate=(first+timedelta(minutes=15)).isoformat(" ")[:19])
        now = time.monotonic()
        if path in busy or now < due.get(path, 0):
            return reply(429)
        busy.add(path)
        due[path] = now + (1 if opening else 3)
        try:
            raw = await asyncio.to_thread(download, "POST", path, payload)
            received = time.time_ns()
            if session is not owner:
                return reply(409)
            if opening:
                return reply(200, dict(request=body, bars=opening_rows(raw, start, received, candles)))
            result = chain_body(raw)
            stamp = str(received)
            clock = dict(basis="local-receipt", exchangeObserved=None, observed=stamp, available=stamp,
                         oiObserved=stamp, volumeObserved=stamp)
            return reply(200, dict(request=body, body=result, clock=clock))
        except PermissionError:
            return reply(403)
        except Exception:
            return reply(502)
        finally:
            busy.discard(path)

    return app


class DirectSocket(ws_connect):
    def process_redirect(self, exc):
        return exc  # No redirect of the credential-bearing WebSocket handshake.


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--enable-market", action="store_true")
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--orb-app", type=Path, required=True)
    parser.add_argument("--plan", type=Path, required=True)
    parser.add_argument("--sha256", required=True)
    parser.add_argument("--mcx-links", type=Path)
    parser.add_argument("--mcx-sha256")
    args = parser.parse_args(argv)
    if not args.enable_market or args.port in (18108, 63863, 8771, 5197) or not 1024 <= args.port <= 65535:
        parser.error("Explicit --enable-market and dedicated unprivileged port required")
    sys.dont_write_bytecode = True
    orb = load_orb(args.orb_app)
    def pinned(path, digest):
        require(path.is_file() and not path.is_symlink() and path.stat().st_size <= 256*1024*1024)
        raw=path.read_bytes()
        require(hashlib.sha256(raw).hexdigest()==digest)
        return json.loads(raw,object_pairs_hook=unique)
    plan=pinned(args.plan,args.sha256)
    require(plan["port"]==args.port)
    mcx=None
    if any(u["segment"]=="MCX_COMM" for r in plan["revisions"] for u in r["series"]):
        require(args.mcx_links and args.mcx_sha256)
        mcx=orb.links.index_master(pinned(args.mcx_links,args.mcx_sha256))
        require(mcx)
    client, token = os.environ.get("GEX_DHAN_CLIENT_ID", ""), os.environ.get("GEX_DHAN_ACCESS_TOKEN", "")
    if not re.fullmatch("[0-9]{4,20}", client) or not re.fullmatch(r"[!-~]{10,2048}", token):
        parser.error("Dedicated market credentials unavailable")

    def download(method, path, body):
        require(method == "POST" and path in ("/optionchain", "/charts/intraday"))
        try:
            return orb.transport(client, token, method, path, body)
        except orb.problem as exc:
            if str(exc).startswith("Access denied."):
                raise PermissionError from None
            raise

    def connect():
        query = urlencode(dict(version=2, token=token, clientId=client, authType=2))
        return DirectSocket("wss://api-feed.dhan.co?" + query, proxy=None, compression=None,
                            open_timeout=8, close_timeout=2, max_size=1_048_576)

    import uvicorn
    allow, guarded = pinned_transport(orb, plan, download, mcx)
    history=None
    if "GEX_PRIVATE_HANDOFF" in os.environ:
        root=Path(os.environ["GEX_PRIVATE_HANDOFF"])
        require(root.is_absolute() and root.is_dir() and not root.is_symlink() and root.resolve()==args.plan.resolve().parent)
        history=(root,lambda i:download_history(orb,plan,i,download,time.time_ns()))
    app = create_app(args.port, guarded, connect, orb.decode_full_packet, candles=orb.candles, allow=allow, history=history)
    uvicorn.run(app, host="127.0.0.1", port=args.port, proxy_headers=False, access_log=False,
                ws_max_size=16384, ws_per_message_deflate=False, log_level="warning")


if __name__ == "__main__":
    main()
