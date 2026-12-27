"""Synthetic policy tests. No external connection is made."""
import unittest

from phase23_slots import Link, Request, plan, batches


def requests(n, level):
    return [Request('NSE_EQ', str(i+1), level) for i in range(n)]


def allocate(rows, **changes):
    opts = dict(capacity=5, external=0, eligible={r.key for r in rows})
    return plan(rows, **(opts | changes))


class Slots(unittest.TestCase):
    def test_unknown_and_exhausted(self):
        r = requests(1, 200)
        for opts in [dict(capacity=None), dict(external=None), dict(external=5),
                     dict(external=8), dict(eligible=None), dict(eligible=set())]:
            p = allocate(r, **opts)
            self.assertFalse(p.slots)
            self.assertEqual(p.blocked[0][0], r[0])
        for opts in [dict(capacity=True), dict(external=-1), dict(capacity=6)]:
            with self.assertRaises(ValueError):
                allocate(r, **opts)

    def test_pin_dedupe_no_downgrade(self):
        rows = requests(3, 200)
        alert = Request('NSE_EQ', '3', 200, True)
        p = allocate(rows+[alert], external=4)
        self.assertEqual(p.slots, ((alert,),))
        self.assertEqual(set(p.blocked), {(r, 'capacity') for r in rows[:2]})
        self.assertEqual(p, allocate([alert]+rows[::-1], external=4))
        self.assertEqual(allocate([alert], eligible={('NSE_EQ', '3', 20)}).blocked,
                         ((alert, 'ineligible'),))

    def test_tiers_and_batches(self):
        p = allocate(requests(5001,5)+requests(51,20)+requests(1,200))
        self.assertFalse(p.blocked)
        self.assertEqual(sorted(map(len, p.slots)), [1,1,1,50,5000])
        for slot in p.slots:
            parts = batches(slot)
            self.assertEqual(tuple(r for part in parts for r in part), slot)
            self.assertTrue(all(len(part)<=100 for part in parts))
            self.assertEqual(len({r.level for r in slot}),1)

    def test_explicit_rotation(self):
        a,b = requests(2,200)
        before = allocate([a], capacity=1)
        with self.assertRaises(ValueError):
            allocate([b], capacity=1, previous=before)
        after = allocate([b], capacity=1, previous=before, allow_change=True)
        self.assertEqual(after.slots, ((b,),))
        self.assertEqual(after.rotated, (0,))
        self.assertFalse(allocate([b], capacity=1, previous=after).rotated)

    def test_invalid_identity(self):
        for invalid in [('NSE_EQ','01',20), ('NSE_EQ','1',20.0), ('','2',5),
                        ('NSE_EQ','2',10), ('NSE_EQ',2,20), ('NSE_EQ','0',20)]:
            with self.assertRaises(ValueError):
                Request(*invalid)


NS = 10**9
T = 1766547900*NS
E = T+7200*NS


class Lifecycle(unittest.TestCase):
    def test_heartbeat_and_warmup(self):
        link = Link(20)
        self.assertIn('keyframe_required',link.connect(T,E))
        self.assertFalse(link.observe('a'))
        self.assertTrue(link.observe('a'))
        self.assertFalse(link.ready('b'))
        self.assertFalse(link.observe('a',continuous=False))
        self.assertEqual(link.ping(T+30*NS), ('pong',))
        self.assertTrue(link.active)
        self.assertFalse(link.tick(T+69*NS))
        self.assertIn('heartbeat_timeout',link.tick(T+70*NS))
        self.assertFalse(link.ready('a'))
        self.assertFalse(link.active)
        self.assertIn('retry_due',link.tick(T+71*NS))
        link.connect(T+71*NS,E)
        self.assertEqual(link.epoch,2)
        self.assertFalse(link.observe('a'))

    def test_805_blocks_retries(self):
        link = Link(200)
        link.connect(T,E)
        link.disconnect(T,805)
        self.assertEqual(link.state, 'CAPACITY_BLOCKED')
        self.assertFalse(link.tick(T+50*NS))
        with self.assertRaises(ValueError):
            link.connect(T+50*NS,E)

    def test_entitlement_and_identity_errors(self):
        for code in (806,807,808,809):
            link = Link(5)
            link.connect(T,E)
            link.disconnect(T,code)
            self.assertEqual(link.state, 'ENTITLEMENT_BLOCKED' if code==806 else 'AUTH_LOST')
            self.assertFalse(link.tick(T+50*NS))
            self.assertFalse(link.active)
            if code==806:
                with self.assertRaises(ValueError):
                    link.connect(T+50*NS,E)

    def test_renewal_no_credentials(self):
        link = Link(5)
        self.assertIn('auth_lost',link.connect(T,None))
        self.assertFalse(link.active)
        self.assertIn('renew_required',link.connect(T,T+30*NS))
        self.assertFalse(link.tick(T+NS))
        self.assertIn('auth_lost',link.tick(T+30*NS))
        self.assertFalse(link.active)
        self.assertIn('resubscribe',link.connect(T+31*NS,E))
        self.assertIn('auth_lost',link.disconnect(T+32*NS,403))
        self.assertFalse(link.tick(T+33*NS))
        self.assertFalse(link.active)

    def test_exponential_backoff_retry_stop(self):
        link = Link(20)
        now = T
        for delay in (1,2,4,8,16,32,60,60):
            link.connect(now,E)
            link.disconnect(now)
            now += delay*NS
            with self.assertRaises(ValueError):
                link.connect(now-1,E)
            self.assertIn('retry_due',link.tick(now))
        link.stop()
        self.assertFalse(link.tick(E))
        with self.assertRaises(ValueError):
            link.connect(E,E+NS)

    def test_clock_and_expiry_during_retry(self):
        link = Link(20)
        link.connect(T,T+NS)
        link.disconnect(T)
        self.assertIn('auth_lost',link.tick(T+NS))
        link.connect(T+NS,E)
        self.assertIn('clock_regression',link.tick(T))
        self.assertFalse(link.active)

    def test_clock_step_does_not_unlock_retry(self):
        link = Link(20)
        link.connect(T,E)
        link.disconnect(T)
        self.assertIn('clock_regression',link.tick(T-1))
        with self.assertRaises(ValueError):
            link.connect(T,E)


if __name__=='__main__':
    unittest.main()
