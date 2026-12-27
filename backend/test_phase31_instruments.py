"""Phase 3.2 dynamic Indian-contract conformance. Synthetic data only."""
from copy import deepcopy
from unittest.mock import patch
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from phase1_index_instruments import packet
from phase1_master import archive_csv,load_master
from phase3_contract import binding
from phase23_preview import CASES, NS, T, fixture_master, fixture_slot
from phase3_contract import snapshot
from phase2_preview import Preview
from phase3_store import instrument, validate


class DynamicIndianContracts(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.master = fixture_master(self.root / "master")

    def row(self, name):
        """Produce one admitted fixture before changing only dated metadata."""
        slot = fixture_slot(self.master, [name])
        now = T * 10**6
        slot.connect(now, now + 3600 * NS, domain="phase31")
        return slot.feed(packet(CASES[name], 0, T // 1000), now, seq=1)[0]

    @staticmethod
    def revise(row, *, ordinal, sequence, elapsed, revision=1, depth=None, **contract):
        row = deepcopy(row)
        row["contract"].update(contract)
        market = row["contract"]["segment"] + ":" + row["contract"]["native_id"]
        row["book"]["market"] = market
        row["master_revision"] = row["contract"]["master"]
        row["calendar_revision"] = row["contract"]["calendar"]
        row["ordinal"] = ordinal
        row["source_seq"] = sequence
        event = snapshot(row, run="phase31", revision=revision, elapsed_ns=elapsed,
                         precision_ns=1_000_000, source="synthetic",
                         depth=min(20, row["level"]) if depth is None else depth)
        return event, instrument(row["contract"], revision)

    def test_one_real_slot_with_interleaved_options_and_future(self):
        # One generated 20-level subscription across two option rights and one future.
        call=CASES['ce']
        with patch.dict(CASES,ce=(*call[:2],20,call[3],20,*call[5:])):
            slot=fixture_slot(self.master,['ce','pe','future'])
            now=T*10**6
            slot.connect(now,now+3600*NS,domain='one-counter')
            events=[]
            items={}
            preview=Preview(CASES['ce'][:4])
            self.addCleanup(preview.close)
            item=dict(exchange_segment='NSE_FNO',security_id='900003',symbol='SYNTH-SYNC',instrument_type='option',
                      tick_size=.05,lot_size=50,expiry='2026-01-27',side='CE',strike=25000)
            for i,name in enumerate(['ce','pe','ce','future','pe','future'],1):
                row,=slot.feed(packet(CASES[name],i,T//1000),now+i*10**6,seq=i)
                event=snapshot(row,run='mixed',elapsed_ns=i*10**6,precision_ns=10**6,revision=1,source='synthetic')
                events.append(event)
                if name=='ce':
                    row.update(saved_ordinal=i,run='mixed',elapsed_ns=i*10**6,precision_ns=10**6,revision=1,source='synthetic')
                    preview.accept(row['packet'],now+i*10**6,i,i,item,validated=row)
                items[name]=instrument(row['contract'],1)
            self.assertEqual([e['header']['first_seq'] for e in preview.canonical],[1,3])
            late,=slot.feed(packet(CASES['ce'],8,T//1000),now+8*10**6,seq=8)
            late.update(saved_ordinal=8,run='mixed',elapsed_ns=8*10**6,precision_ns=10**6,revision=1,source='synthetic')
            preview.accept(late['packet'],now+8*10**6,8,8,item,validated=late)
            self.assertEqual([e['header']['first_seq'] for e in preview.canonical],[8])
            self.assertEqual([e['header']['first_seq'] for e in events],list(range(1,7)))
            validate(list(items.values()),events,conformance=True)
            with self.assertRaisesRegex(ValueError,'connection range 2-2'):
                validate(list(items.values()),events[:1]+events[2:])

    def test_shared_connection_interleaves_call_put_future(self):
        # Native connection counters advance over all instruments, rather than
        # being copied as independent per-security counters.
        ce, ce_i = self.revise(self.row("ce"), ordinal=1, sequence=1, elapsed=0)
        pe, pe_i = self.revise(self.row("pe"), ordinal=2, sequence=2, elapsed=1)
        future, future_i = self.revise(self.row("future"), ordinal=3, sequence=3, elapsed=2)
        validate([ce_i, pe_i, future_i], [ce, pe, future])

    def test_strike_expiry_lot_tick_and_historical_revision_are_pinned(self):
        # Two revisions of one security deliberately use a new strike, expiry,
        # lot and tick.  The source price remains divisible by 0.025.
        first, first_i = self.revise(self.row("ce"), ordinal=1, sequence=1, elapsed=0)
        changed, changed_i = self.revise(
            self.row("ce"), ordinal=2, sequence=2, elapsed=1, revision=2,
            symbol="SYNTH-NIFTY-25100-PE", right="PE", strike="25100",
            expiry="2026-01-28", lot=25, tick_num=1, tick_den=40,
            master="historical-master-r2", native_id="900003",
        )
        validate([first_i, changed_i], [first, changed])
        self.assertNotEqual(first["header"]["dataset_revision"], changed["header"]["dataset_revision"])
        self.assertEqual(changed["body"]["book"]["rows"][0]["px_ticks"] % 2, 0)

    def test_sparse_5_20_200_books_keep_actual_population(self):
        for name, expected in [("stock", 5), ("pe", 13), ("mcx", 117)]:
            with self.subTest(name=name):
                if name=='stock':
                    partial=self.row(name)
                    for side in ('asks','bids'):partial['book'][side]=partial['book'][side][:3]
                    short,binding=self.revise(partial,ordinal=1,sequence=1,elapsed=0)
                    self.assertEqual(len(short['body']['book']['rows']),6)
                    validate([binding],[short])
                event, pair = self.revise(self.row(name), ordinal=1, sequence=1, elapsed=0,
                                           depth=CASES[name][2])
                rows = event["body"]["book"]["rows"]
                self.assertEqual(len(rows), expected * 2)
                self.assertEqual(event["body"]["depth_per_side"], CASES[name][2])
                validate([pair], [event])
                saved, _ = self.revise(self.row(name), ordinal=1, sequence=1, elapsed=0)
                self.assertEqual(len(saved["body"]["book"]["rows"]), 2 * min(20, expected))

    def test_two_master_dates_weekly_monthly_and_changed_tick(self):
        folder=self.root/'dated'
        folder.mkdir()
        history=[]
        for day,tick,lot,expiry in [('2025-12-24','0.05',50,'2025-12-26'),
                                                ('2025-12-29','0.10',25,'2026-01-27')]:
            source=folder/(day+'.csv')
            lines=['EXCH_ID,SEGMENT,SECURITY_ID,INSTRUMENT,SYMBOL_NAME,LOT_SIZE,TICK_SIZE,SM_EXPIRY_DATE,OPTION_TYPE,STRIKE_PRICE']
            for offset,(right,strike) in enumerate([('CE',25000),('PE',25000),('CE',25100),('PE',25100)]):
                lines.append(f'NSE,D,{901000+offset},OPTIDX,SYNTH{offset},{lot},{tick},{expiry},{right},{strike}')
            source.write_text(chr(10).join(lines),encoding='ascii')
            revision=archive_csv(folder,day,source,tick_unit='INR')
            master=load_master(folder,day,revision)
            for offset in range(4):
                c=binding(master.lookup('NSE_FNO',str(901000+offset)),20,'fixture')
                self.assertEqual(c['right'],('CE','PE')[offset%2])
                self.assertEqual(float(c['strike']),25000+offset//2*100)
                self.assertEqual(c['tick_num']/c['tick_den'],float(tick))
                self.assertEqual(c['lot'],lot)
            history.append((day,revision))
        old=load_master(folder,*history[0]).lookup('NSE_FNO','901000')
        self.assertEqual(old['lot_size'],50)
        self.assertEqual(old['expiry'],'2025-12-26')
        self.assertNotEqual(history[0][1],history[1][1])

    def test_invalid_dated_revision_cannot_be_matched_to_old_event(self):
        event, pair = self.revise(self.row("ce"), ordinal=1, sequence=1, elapsed=0)
        wrong = deepcopy(pair)
        wrong[0]["lot_quanta"] = 25
        with self.assertRaises(ValueError):
            validate([wrong], [event])
