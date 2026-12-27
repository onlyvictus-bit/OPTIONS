import unittest
from subprocess import TimeoutExpired
from unittest.mock import patch
from types import SimpleNamespace
from phase25_alerts import simulate


def event(seq, ns, value='0.5', **overrides):
    fields = dict(synthetic=True,market='NSE_EQ:2885',seq_no=seq,ingest_ts_ns=str(ns),
                  session='CONTINUOUS',health='HEALTHY',auth='VALID',sampled=False,kind='book',
                  metrics=dict(imbalance=value,crossed=False,bid_levels_observed=20,ask_levels_observed=20))
    return dict(fields,**overrides)


class ReplayAlerts(unittest.TestCase):
    def test_replay_clock_and_vm(self):
        rows=[event(1,10),event(1,10),event(2,12),event(3,14,'-0.8'),event(4,15),
              event(5,16,'0.4999999999999999999999999999'),event(6,17,market='NSE_EQ:42')]
        r=simulate(rows,cooldown_ns=5)
        self.assertEqual(r,simulate(rows,cooldown_ns=5))
        self.assertEqual([x['seq_no'] for x in r['outbox']],[1,3,4,6])
        self.assertTrue(all(x['vm_steps']>0 and x['offline'] and not x['delivered'] for x in r['outbox']))
        self.assertEqual([x['reason'] for x in r['decisions'] if x['decision']!='MATCH'],
                         ['DUPLICATE_OR_REGRESSION','COOLDOWN','BELOW_THRESHOLD'])
        self.assertNotEqual(r['rule_version'],simulate(rows,threshold='0.51',cooldown_ns=5)['rule_version'])

    def test_health(self):
        rows=[event(1,50,kind='gap'),event(2,50,sampled=True),event(3,51,auth='EXPIRED'),
              event(4,53,health='RED'),event(5,51),event(7,54),event(8,55,session='PRE_OPEN')]
        result=simulate(rows)
        self.assertFalse(result['outbox'])
        self.assertEqual([x['reason'] for x in result['decisions']],
                         ['GAP','SAMPLED_OR_UNKNOWN','AUTH','HEALTH','CLOCK_STEP','GAP','SESSION'])

    def test_bounds(self):
        with self.assertRaises(ValueError):simulate([event(1,50,synthetic=False)])
        with self.assertRaises(ValueError):simulate([event(1,50,sampled=0)])
        with self.assertRaises(ValueError):simulate([],threshold='1.1')
        with self.assertRaises(BufferError):simulate([event(1,50,'1'*17000)])
        with self.assertRaises(BufferError):simulate([dict(synthetic=True)]*4097)
        with self.assertRaises(TimeoutExpired):simulate([event(1,50)],timeout=.00001)
        with patch('phase25_alerts.subprocess.run',return_value=SimpleNamespace(stdout=b'')):
            with self.assertRaises(RuntimeError):simulate([event(1,50)])
        self.assertFalse(simulate([])['outbox'])
