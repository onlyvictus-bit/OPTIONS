import unittest
from fastapi import FastAPI,WebSocketDisconnect
from fastapi.testclient import TestClient
from phase25_ring import Ring,Client,Provenance
from phase25_transport import mount,pack,unpack
from test_phase25_ring import book,S
URL='ws://127.0.0.1/phase25/ws'
H={'origin':'http://127.0.0.1'}
def service(r,host='127.0.0.1',**kw):
    return TestClient(mount(FastAPI(),r,**kw),base_url=H['origin'],client=(host,5050))
class Transport(unittest.TestCase):
    def test_provenance_roundtrip_and_crc(self):
        r=Ring(S)
        f=r.publish(book(0),provenance=Provenance(101,0,1,0))
        raw=pack(f)
        self.assertEqual(unpack(raw),f)
        self.assertEqual(len(__import__('json').loads(raw[4:4+int.from_bytes(raw[:4],'little')])),12)
        corrupt=raw.replace(b'"101"',b'"102"',1)
        with self.assertRaises(ValueError):unpack(corrupt)
    def test_origin_and_headers(self):
        r=Ring(S)
        r.publish(book(0))
        for host,h in [('127.0.0.1',{}),('127.0.0.1',{'origin':'http://127.0.0.1:999'}),
                       ('192.0.2.1',H),('127.0.0.1',dict(H,forwarded='host=x'))]:
            with service(r,host) as c,self.assertRaises(WebSocketDisconnect) as err:
                with c.websocket_connect(URL,headers=h.copy()):self.fail('accepted')
            self.assertEqual(err.exception.code,1008)
        for mode in (False,True):
            with service(r,sab=mode) as c:
                headers=c.get('/openapi.json').headers
                self.assertEqual(headers.get('cross-origin-opener-policy'),'same-origin' if mode else None)
                self.assertEqual(headers.get('cross-origin-embedder-policy'),'require-corp' if mode else None)
    def test_slow_reader_cannot_stall_other(self):
        r=Ring(S,capacity=2)
        r.publish(book(0))
        client=Client(S)
        with service(r) as c:
            with c.websocket_connect(URL,headers=H.copy()) as slow,c.websocket_connect(URL,headers=H.copy()) as fast:
                self.assertEqual(unpack(slow.receive_bytes()),r.snapshot())
                self.assertEqual(client.join(unpack(fast.receive_bytes())),book(0))
                for n in range(1,6):
                    r.publish(book(n))
                    fast.send_text(str(client.cursor))
                    self.assertEqual(client.receive(unpack(fast.receive_bytes())),book(n))
                slow.send_text('1')
                msg=slow.receive_json()
                self.assertEqual(msg['kind'],'ResyncRequired')
                self.assertEqual(msg['ranges'],[['2','4']])
                self.assertEqual(slow.receive()['code'],4009)
            with c.websocket_connect(URL,headers=H.copy()) as fresh:
                self.assertEqual(Client(S).join(unpack(fresh.receive_bytes())),book(5))
    def test_budget_and_timeout(self):
        r=Ring(S)
        r.publish(book(0))
        with service(r,max_bytes=450) as c,c.websocket_connect(URL,headers=H.copy()) as ws:
            ws.receive_bytes()
            for i in range(1,11):r.publish(book(i))
            ws.send_text('1')
            self.assertEqual(ws.receive_json()['ranges'],[['2','11']])
        with service(r,timeout=.1) as c,c.websocket_connect(URL,headers=H.copy()) as ws:
            ws.receive_bytes()
            self.assertEqual(ws.receive()['code'],4009)
        with self.assertRaises(ValueError):service(r,max_bytes=(4<<20)+1)
    def test_empty(self):
        with service(Ring(S)) as c,c.websocket_connect(URL,headers=H.copy()) as ws:
            self.assertEqual(ws.receive()['code'],1013)
