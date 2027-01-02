"""No external connections. Supply --orb-app to exercise the original ORB decoder."""
import argparse
import asyncio
from contextlib import asynccontextmanager
import json
import struct
import sys
import unittest
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

import gex_provider as p

MARKET = "ws://127.0.0.1:19192/p0f/market"
CHAIN = "/p0f/optionchain"
REQUEST = {"UnderlyingSeg": "IDX_I", "UnderlyingScrip": 12, "Expiry": "2030-01-10"}
RESULT = {"status": "success", "data": {"oc": {"100.0": {"ce": {
    "security_id": 32, "oi": 51, "implied_volatility": 18.4, "volume": 129,
    "top_bid_price": 1, "top_ask_price": 2}}}}}
ORB = None


def batch(segment="IDX_I", depth=0):
    instrument = {"ExchangeSegment": segment, "SecurityId": "12"}
    return {"depth": depth, "request": {"RequestCode": 15 if not depth else 21,
            "InstrumentCount": 1, "InstrumentList": [instrument]}}


def packet(segment=0, depth=0, bid=100, seconds=1700000000):
    if not depth:
        return struct.pack("<BHBIfI", 2, 16, segment, 12, 100, seconds)
    book = struct.pack("<IIHHff", 2 if bid else 0, 4, 1 if bid else 0, 1, bid, 101)
    return struct.pack("<BHBIfHI", 8, 162, segment, 12, 100, 1, seconds) + bytes(44) + book + bytes(80)


def decode(data):
    segment, sid = struct.unpack_from("<BI", data, 3)
    bid, ask, _, _, bp, ap = struct.unpack_from("<IIHHff", data, 62)
    return dict(segment_code=segment, security_id=str(sid), bids=[dict(price=bp, quantity=bid)],
                asks=[dict(price=ap, quantity=ask)])


class ProviderTest(unittest.TestCase):
    def test_cash_catalog_real_shape(self):
        import phase1_master as master
        from pathlib import Path
        from tempfile import TemporaryDirectory
        csv = """EXCH_ID,SEGMENT,SECURITY_ID,INSTRUMENT,UNDERLYING_SECURITY_ID,UNDERLYING_SYMBOL,SYMBOL_NAME,LOT_SIZE,TICK_SIZE,SM_EXPIRY_DATE,STRIKE_PRICE,OPTION_TYPE,EXPIRY_FLAG,
BSE,C,10,FUTCUR,2,OTHER,OTHER,1,1,2020-01-02,,,M,
NSE,E,9,EQUITY,,ABC,A BANK,1,10,,,,,
BSE,I,8,INDEX,8,ABC,ABC,1,0.01,0001-01-01,,,N,
NSE,D,11,FUTSTK,9,ABC,A,25,10,2030-01-28,,,M,
NSE,D,12,OPTSTK,9,ABC,AF,25,5,2030-01-28,100,CE,M,
NSE,D,13,OPTSTK,9,ABC,AG,25,5,2030-01-28,100,PE,M,
BSE,D,15,FUTIDX,55,ABC,B,20,5,2030-01-30,,,M,
BSE,D,16,OPTIDX,55,ABC,BF,20,5,2030-01-03,100,CE,W,
BSE,D,17,OPTIDX,55,ABC,BG,20,5,2030-01-03,100,PE,W,
"""
        with TemporaryDirectory() as folder:
            root=Path(folder)
            raw=root/'input.csv'
            raw.write_text(csv)
            day='2030-01-02'
            with self.assertRaisesRegex(ValueError,'Expired'):
                master.archive_csv(root,day,raw)
            data=master.archive_cash(root,day,raw,tick_unit='paise',index_tick_unit='INR')
            stock=data['markets']['NSE_FNO:ABC']
            index=data['markets']['BSE_FNO:ABC']
            self.assertEqual((stock['spotKey'],stock['spotTick']),('NSE_EQ:9',.1))
            self.assertEqual((index['spotKey'],index['spotTick']),('IDX_I:8',.01))
            self.assertEqual(index['expiries']['2030-01-03'],dict(legs=2,flags=['W']))
            self.assertEqual(index['futures'],{'2030-01-30':'15'})
            self.assertEqual(master.load_master(root,day,data['master']).lookup('BSE_FNO','17')['side'],'PE')
            pin=p.hashlib.sha256((root/day/'cash.json').read_bytes()).hexdigest()
            def end(date):
                return str(int(p.datetime.fromisoformat(date+'T15:30:00+05:30').timestamp())*p.NS)
            inputs=dict(day=day,segment='BSE_FNO',underlying='ABC',futureEnd=end('2030-01-30'),
                        settlement={'2030-01-03':end('2030-01-03')},oiUnit='units',unitSource='test')
            result=master.cash_binding(root,inputs,pin)
            self.assertEqual(result['expiryKinds'],{'2030-01-03':'weekly'})
            self.assertEqual((result['spotKey'],result['futureId']),('IDX_I:8','15'))
            for wrong in [dict(spotKey='IDX_I:55'),dict(futureId='11'),dict(spotTick=.1),
                          dict(unitSource=''),dict(oiUnit='unknown'),
                          dict(settlement={'2030-01-03':end('2030-01-04')})]:
                with self.assertRaises(ValueError):
                    master.cash_binding(root,dict(inputs,**wrong),pin)
            with self.assertRaises(ValueError):
                master.cash_binding(root,inputs,'0'*64)
            raw.write_text(csv.replace('OPTSTK,9','OPTSTK,8'))
            bad=master.archive_cash(root/'other',day,raw,tick_unit='paise',index_tick_unit='INR')
            self.assertNotIn('NSE_FNO:ABC',bad['markets'])
            self.assertIn('NSE_FNO:ABC',bad['excluded'])
            raw.write_text(csv.replace('100,PE,W','101,PE,W'))
            gap=master.archive_cash(root/'gap',day,raw,tick_unit='paise',index_tick_unit='INR')
            self.assertNotIn('BSE_FNO:ABC',gap['markets'])

    def test_history_uses_orb(self):
        if not ORB:self.skipTest("supply --orb-app")
        now=p.datetime.now(p.IST)
        start=int((now.replace(hour=9,minute=15,second=0,microsecond=0)-p.timedelta(days=1)).timestamp())
        now_ns=int(now.timestamp())*p.NS
        s=dict(underlying="EXAMPLE",day=p.datetime.fromtimestamp(start,p.IST).date().isoformat(),spotTick=.05,
               spotKey="NSE_EQ:12",futureKey="NSE_FNO:13",open=start*p.NS,close=(start+600)*p.NS,
               futureEnd=now_ns+86400*p.NS,contracts=[])
        plan=dict(schema="dhan-independent-v1",revisions=[dict(validFrom=0,available=0,validUntil=now_ns+3600*p.NS,series=[s])])
        i=dict(symbol="EXAMPLE",exchange_segment="NSE_EQ",security_id="12",tick_size=.05)
        def result():
            return dict(timestamp=[start-60,start,start+600],open=[10]*3,high=[12]*3,low=[8]*3,close=[11]*3,volume=[30]*3)
        send=Mock(return_value=result())
        bars=p.download_history(ORB,plan,i,send,now_ns)
        self.assertEqual([b["time"] for b in bars],[start])
        self.assertEqual(send.call_args.args[:2],("POST","/charts/intraday"))
        for prop in [dict(tick_size=1),dict(exchange_segment="BSE_EQ"),dict(symbol="OTHER"),dict(security_id="13")]:
            with self.assertRaises(ValueError):p.download_history(ORB,plan,dict(i,**prop),send,now_ns)
        self.assertEqual(send.call_count,1)

    def setUp(self):
        self.sent = []
        self.closed = 0
        self.download = Mock(return_value=RESULT)
        self.decoder = Mock(side_effect=ORB.decode_full_packet if ORB else decode)
        self.frame = packet()
        self.connects = 0

        @asynccontextmanager
        async def connect():
            self.connects += 1
            frames = asyncio.Queue()

            async def send(text):
                self.sent.append(json.loads(text))
                await frames.put(self.frame)

            async def recv():
                message = await frames.get()
                if isinstance(message, Exception):
                    raise message
                return message

            try:
                yield Mock(send=send, recv=recv)
            finally:
                self.closed += 1

        app = p.create_app(19192, self.download, connect, self.decoder)
        self.client = self.enterContext(TestClient(app, base_url="http://127.0.0.1:19192",
                                                  client=("127.0.0.1", 41234)))

    def test_wire_and_chain_receipt(self):
        with self.client.websocket_connect(MARKET) as ws:
            ws.send_json(batch())
            self.assertEqual(ws.receive_bytes(), self.frame)
            self.assertEqual(self.sent, [batch()["request"]])
            response = self.client.post(CHAIN, json=REQUEST)
            self.assertEqual(response.status_code, 200)
            data = response.json()
            self.assertEqual(data["request"], REQUEST)
            self.assertEqual(data["body"], RESULT)
            clock = data["clock"]
            self.assertEqual(clock["basis"], "local-receipt")
            self.assertIsNone(clock["exchangeObserved"])
            self.assertGreaterEqual(int(clock["available"]), int(clock["observed"]))
            self.assertEqual(clock["oiObserved"], clock["observed"])
            self.assertEqual(clock["volumeObserved"], clock["observed"])
            self.assertEqual(self.client.post(CHAIN, json=REQUEST).status_code, 429)
            self.download.assert_called_once_with("POST", "/optionchain", REQUEST)
        self.assertEqual(self.client.post(CHAIN, json=REQUEST).status_code, 409)
        self.assertEqual(self.closed, 1)

    def test_dated_trades_remain_dated_and_full_books_use_orb(self):
        for name, code in (("BSE_EQ", 4), ("NSE_EQ", 1), ("NSE_FNO", 2), ("BSE_FNO", 8), ("MCX_COMM", 5)):
            with self.subTest(name=name), self.client.websocket_connect(MARKET) as ws:
                self.frame = packet(code, 5, seconds=1700000000) * 2
                ws.send_json(batch(name, 5))
                self.assertEqual(ws.receive_bytes(), self.frame)
        self.assertEqual(self.decoder.call_count, 10)

    def test_reject_browser_unbound_and_malformed(self):
        for headers in ({"origin": "null"}, {"origin": "http://127.0.0.1:18108"}, {"host": "example.org"}):
            with self.assertRaises(WebSocketDisconnect), self.client.websocket_connect(MARKET, headers=headers):
                self.fail("browser reached provider")
            self.assertEqual(self.client.post(CHAIN, json=REQUEST, headers=headers).status_code, 403)
        self.assertEqual(self.connects, 0)
        with self.client.websocket_connect(MARKET) as ws:
            ws.send_json(batch())
            ws.receive_bytes()
            with self.assertRaises(WebSocketDisconnect), self.client.websocket_connect(MARKET):
                self.fail("parallel client admitted")
            for patch_ in ({"UnderlyingScrip": True}, {"UnderlyingScrip": 13}, {"Expiry": "2030-02-29"},
                           {"UnderlyingSeg": "NSE_FNO"}, {"path": "/orders"}):
                self.assertIn(self.client.post(CHAIN, json=REQUEST | patch_).status_code, (400, 409))
            self.assertEqual(self.client.post(CHAIN, content=b'{"a":1,"a":2}',
                             headers={"content-type": "application/json"}).status_code, 400)
            self.assertEqual(self.client.post("/orders", json={}).status_code, 404)
        self.download.assert_not_called()

    def test_reject_invalid_first_subscription_before_dial(self):
        bad = batch()
        bad["request"]["RequestCode"] = 23
        for body in (bad, batch("NSE_FNO", 20), batch("IDX_I", 5), batch("UNKNOWN"), batch() | {"depth": False}):
            with self.client.websocket_connect(MARKET) as ws:
                ws.send_json(body)
                with self.assertRaises(WebSocketDisconnect):
                    ws.receive_bytes()
        self.assertEqual(self.connects, 0)

    def test_duplicate_never_forwarded(self):
        with self.client.websocket_connect(MARKET) as ws:
            ws.send_json(batch())
            ws.receive_bytes()
            ws.send_json(batch())
            with self.assertRaises(WebSocketDisconnect):
                ws.receive_bytes()
        self.assertEqual(len(self.sent), 1)

    def test_disconnect_invalid_and_one_sided_book(self):
        for data in (packet(2, 5, bid=0), packet(2, 5)[:-1], packet(8, 5), b"",
                     ConnectionError("private"), struct.pack("<BHBIH", 50, 10, 2, 12, 805)):
            with self.client.websocket_connect(MARKET) as ws:
                self.frame = data
                ws.send_json(batch("NSE_FNO", 5))
                with self.assertRaises(WebSocketDisconnect) as result:
                    ws.receive_bytes()
                self.assertNotIn("private", result.exception.reason)
                if isinstance(data, bytes) and data[:1] == b"2":
                    self.assertEqual(result.exception.code, 4403)
        self.assertEqual(self.closed, 6)

    def test_sanitize_downloader_failure(self):
        self.download.side_effect = RuntimeError("private")
        with self.client.websocket_connect(MARKET) as ws:
            ws.send_json(batch())
            ws.receive_bytes()
            response = self.client.post(CHAIN, json=REQUEST)
            self.assertEqual(response.status_code, 502)
            self.assertNotIn("private", response.text)

    def test_disabled_cli(self):
        with patch.object(p, "load_orb") as load:
            with self.assertRaises(SystemExit):
                p.main([])
            load.assert_not_called()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--orb-app")
    args, remaining = parser.parse_known_args()
    if args.orb_app:
        ORB = p.load_orb(args.orb_app)
    unittest.main(argv=[sys.argv[0], *remaining])
