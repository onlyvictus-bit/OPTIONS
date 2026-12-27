import unittest
from dataclasses import replace
from phase25_ring import Stream, Ring, Client, ResyncRequired


S=Stream('source','NSE_EQ:2885',1,'rev',1,'0.05')
def book(i):
    def level(p,q):
        return dict(price=str(p),size=str(q),orders=1)
    return dict(market=S.market,observed_at=100+i//2,bids=[level(100,i+1)],asks=[level(101,2)])


class Join(unittest.TestCase):
    def test_snapshot_then_buffer_and_repeated_join(self):
        r=Ring(S)
        c=Client(S)
        frames=[]
        for i in range(12):
            frames.append(r.publish(book(i)))
            if i==4:snapshot=r.snapshot()
        c.resync()
        for i in (0,4,6,5,5,7,8):
            self.assertIsNone(c.receive(frames[i]))
        self.assertEqual(c.join(snapshot),book(8))
        self.assertEqual(c.queued_bytes,0)
        for i in range(9,12):
            self.assertEqual(c.receive(frames[i]),book(i))
        self.assertIsNone(c.receive(frames[2]))
        with self.assertRaises(ResyncRequired):c.join(snapshot)
        self.assertIsNone(c.book)

    def test_missing_first(self):
        r=Ring(S)
        c=Client(S)
        c.receive(r.publish(book(0)))
        snapshot=r.snapshot()
        r.publish(book(1))
        with self.assertRaises(ResyncRequired):c.receive(r.publish(book(2)))
        with self.assertRaises(ResyncRequired):c.join(snapshot)
        self.assertIsNone(c.book)
        self.assertEqual(c.join(r.snapshot()),book(2))

    def test_bad_chain(self):
        r=Ring(S)
        f=r.publish(book(0))
        d=r.publish(book(1))
        for bad in [replace(d,payload=d.payload[:-1]+bytes([d.payload[-1]^1])),replace(d,base=0)]:
            c=Client(S)
            c.receive(f)
            with self.assertRaises(ResyncRequired):c.receive(bad)
            self.assertIsNone(c.book)

    def test_epoch_and_seek(self):
        r=Ring(S)
        f=r.publish(book(0))
        for field,v in [('stream','other'),('epoch',2),('market','another'),('tick','1'),
                        ('generation',2),('revision','changed')]:
            c=Client(replace(S,**{field:v}))
            with self.assertRaises(ResyncRequired):c.receive(f)
            with self.assertRaises(ResyncRequired):c.join(r.snapshot())

    def test_client_loss_not_global(self):
        r=Ring(S,capacity=2)
        fast=Client(S)
        for i in range(6):self.assertEqual(fast.receive(r.publish(book(i))),book(i))
        with self.assertRaises(ResyncRequired) as caught:r.after(1)
        self.assertEqual(caught.exception.ranges,((2,4),))
        self.assertEqual(len(r.after(4)),2)
        self.assertEqual(fast.book,book(5))

    def test_byte_budget_and_disjoint_drop(self):
        with self.assertRaises(ValueError):Client(S,max_bytes=(4<<20)+1)
        c=Client(S,max_bytes=1200)
        self.assertEqual(Client(S).max_bytes,4<<20)
        c.resync()
        r=Ring(S)
        frames=[r.publish(book(i)) for i in range(8)]
        c.receive(frames[2])
        c.receive(frames[5])
        self.assertLessEqual(c.queued_bytes,1200)
        with self.assertRaises(ResyncRequired) as caught:c.receive(frames[6])
        self.assertEqual(caught.exception.ranges,((3,3),(6,7)))
        self.assertEqual(c.queued_bytes,0)
        self.assertEqual(c.join(r.snapshot()),book(7))
    def test_real_four_mib_limit(self):
        c=Client(S,capacity=8192)
        c.resync()
        r=Ring(S,capacity=2)
        b=book(0)
        b['bids']=[dict(price=str(400-i),size='1',orders=1) for i in range(200)]
        b['asks']=[dict(price=str(401+i),size='1',orders=1) for i in range(200)]
        r.publish(b)
        first=r.snapshot()
        charge=len(first.payload)+512
        n=(4<<20)//charge
        for i in range(1,n+1):
            c.receive(replace(first,seq=i,base=i-1))
        self.assertEqual(c.queued_bytes,charge*n)
        with self.assertRaises(ResyncRequired) as caught:
            c.receive(replace(first,seq=n+1,base=n))
        self.assertEqual(caught.exception.ranges,((1,n+1),))
        self.assertEqual(c.queued_bytes,0)
        self.assertTrue(c.syncing)
