# OPTIONS integration plan

## P0F relay and paper evidence

Maintain one dated Session for each selected underlying, futures contract and calendar. Use separate packet and report counters. Validate projections against the received book before joining them. A recovery must clear all partial sides and stale prices. Use an independently dated capture for historical qualification. The offline linked-chart check uses the existing synthetic column transport and Dhan relay parser, with a separate local evidence input. Require an exact premium receipt, unique timestamp, matching epoch and matching displayed rows before admitting paper decisions. Check paired execution quotes against the modeled discounted spot and strike. The reference live host remains disabled. A real relay contract, authenticated provider capabilities, source attestations and a separate activation approval are open gates.

[File index](../../FILEINDEX.md) · [Progress and acceptance checks](../../FINISHED-AND-REMAINING.md) · [Windows setup](../../INDIA.md)

This is the repository edition of the local project plan. It carries forward the six design sections from the terminal merge specification. The initial five-project prototype covered one NSE cash instrument and five depth levels. For this release, use the [India launcher](../../India.ps1) and the retained-depth policy below.

## Campaign checkpoint

Phase 3 is paused. The [verified work](../../FINISHED-AND-REMAINING.md#current-build-and-decision) and [architecture](../architecture.md#india-offline-architecture) describe the local offline application at tree `278455b468ba56cde2aef29fb77df674bb18ae89`. Keep the [remaining gates](../../FINISHED-AND-REMAINING.md#deferred-phase-3-work) for a future build. Phase 4 has not started.

The shared connection test exercised several instruments. Browser replay checked one contract at a time. The 1/4/8-pane runs missed the rendering target on one chart. The million-event Parquet test used trades. These limits apply to the results below. Earlier measurements remain as historical evidence.

## Phase 3 decision and verification

The local candidate extends logical v2. A documentation change leaves the demonstrated CE/PE mismatch in place. A single Python check cannot detect a damaged worker payload. The selected approach checks dated metadata at admission, compares the Rust projection, and checks the worker message against the original chart seed. Keep the existing user interface, storage policy and default replay transport.

| Requirement | Implementation and evidence |
|---|---|
| Instrument identity | [Master](../../backend/phase1_master.py) and [binding](../../backend/phase3_contract.py) preserve segment, native ID, trading date, master, calendar, symbol, type, lot, tick and option terms. Underlying remains nullable when unavailable. |
| Quantity and price | Positive integer raw sizes and exact rational ticks. [Rust](../../backend/phase2/crates/of-core/src/contract.rs) refuses conversion without evidence. Lot size alone cannot establish the wire unit. |
| Clocks and order | [Slot](../../backend/phase23_adapter.py) checks connection envelopes before projection. The [bridge](../../backend/phase2_preview.py) separates receipt, synthetic elapsed time, epoch, ordinal and wire part. Exchange time can be absent. |
| Depth and recovery | [Fixtures](../../backend/test_phase3_contract.py) exercise 5, 20, 200 and partial populations, atomic edits, gap closure and isolated inferred trades. The [offline supervisor](../../backend/phase2/phase3-adapters.ts) models request counts, recovery and retry policy. |
| Shared representation | [Bundle](../../backend/phase3_store.py) verifies event and child row identity against independent file hashes and Rust. [Column decoder](../../src/shared/phase26.ts) checks bounded atomic messages. [Original chart check](../../backend/phase3_check.py) covers full CE and PE depth in separate runs and the corresponding top 20 through saved replay. |

The bundle API targets offline Dhan fixtures. Save at most 20 by default and require explicit 200 for full depth. Preserve the returned manifest independently. Existing recordings are untouched. Unsupported semantics fail closed. Keep production enablement open pending captured provider fixtures, generated schema parity, multi-instrument sequence qualification and wider recovery tests. Phase 4 analytics and dashboard work stay separate.

## Phase 3.1 through 3.4 · Offline hardening

The preserved build rejected CE1, PE2, CE3 and accepted CE1, PE3. Checking a connection inside each book loses context. Removing the check loses detection. The chosen approach validates each counter in event order, then checks atomic state per book in a single Rust child. The caller must independently pin the manifest, including its policy. A modified policy changes the completeness claim.

| Milestone | Decision and trace |
|---|---|
| 3.1 | [Domain validation](../../backend/phase3_store.py) uses complete coverage by default. A run defaults to one connection unless the caller declares separate connections per instrument. Counter keys add the instrument and revision for instrument scope or channel for channel scope. Unknown sequences stay unknown. The replay cursor is independent. [Negative tests](../../backend/test_phase3_contract.py) cover holes, retransmission, quarantine, dates, quantity, reset and scope changes. |
| 3.2 | [Generated Indian instruments](../../backend/test_phase31_instruments.py) exercise one shared 20-level slot, two dated masters, multiple strikes and option rights, futures, tick and lot revisions and sparse depth. The 200-level planner still restricts each slot to one instrument. |
| 3.3 | [Storage](../../backend/phase3_store.py) uses bounded batches, temporary disk-backed identity checks and a validation spool. Full read returns the requested list. Verification-only reads stream. The [server](../../backend/phase26_server.py) meters the backlog separately from encoding. The worker can decode directly into two transferable arrays. The chart still needs row objects. |
| 3.4 | The [worker](../../src/app/browser/phase26-feed.ts) runs the typed subscription supervisor. The [chart check](../../backend/phase3_check.py) compares memory, legacy saved and restored Parquet on both contracts. This is an opt-in synthetic replay workflow. |

### Contract assumptions and limitations

- Pass policy with coverage set to filtered only for a declared subset. The default complete mode checks interior holes. Without external start and end bounds it cannot detect omitted prefixes or suffixes. Connection names come from domain and optional connections. Resets map the string recovery ordinal to a fresh counter name and require an open gap plus a newer snapshot epoch. A continued domain needs the first sequence following the missing range. Keep the closing event and historical gap.
- The export admission step removes proven ID retransmissions. Strict validation rejects duplicates already in an archive. A conflicting ID raises TradeConflict retaining both records for caller review and blocks publication. Anonymous trades remain distinct. Late sequenced records are rejected. No automatic correction or broker retry occurs.
- Always validate UTC and Indian day, expiry, elapsed order and receipt granularity. Calendar hashes and exact windows are checked when the trusted calendar is supplied, including in the typed fixture. A bare historical calendar revision cannot establish session hours.
- Native Dhan size is a positive unsigned 32-bit integer, with zero reserved for deletes. Canonical storage remains unsigned 64-bit. The chart accepts the same native bound. Lot conversion requires confirmed units and checked multiplication. Do not use the native limit to cap aggregated volume. No new aggregation algorithm or physical unit claim was introduced.
- Trade IDs and inferred endpoints are indexed in temporary SQLite storage. Full historical validation needs scratch disk. Original files and databases are never migrated. One million anonymous trade rows and random row-group lookups do not measure full-depth book reconstruction. Sustained rendering targets and full production conformance remain open.

## 1. Audit and boundaries

Keep [LiquidityMapperFast](../../src/app/main.ts) as the main UI. Reuse the [DepthLens Rust analytics library](../../backend/hyperliquid-market-depth-analyzer/crates/analytics/src/lib.rs) and keep the [research page](../../backend/hyperliquid-market-depth-analyzer/apps/web/src/app/dhan/page.tsx) available separately. Preserve [frontend licensing](../../LICENSE) and [DepthLens licensing](../../backend/hyperliquid-market-depth-analyzer/LICENSE). Leave the independent recorder, account services and private recordings outside this repository.

## 2. Data flow

| Step | Implementation | Invariant |
|---|---|---|
| Decode | [Five levels](../../backend/recorder/app/dhan_feed.py) and [20 or 200 levels](../../backend/recorder/app/dhan_depth.py) | Reject malformed frames and wrong instrument identity. |
| Normalize | [Wire checks](../../backend/phase23_wire.py) and [adapter](../../backend/phase23_adapter.py) | Preserve native units, session metadata and receipt order. |
| Record | [Journal](../../backend/phase24_journal.py), [Parquet store](../../backend/phase24_store.py) and [retention](../../backend/phase2_depth.py) | Keep up to 200 levels in memory. Retain up to 20 per side by default. Full retention requires an explicit choice. |
| Replay | [Event ordering](../../backend/phase25_order.py), [engine](../../backend/phase25_engine.py) and [clock](../../backend/phase25_clock.py) | Keep gaps explicit. Never reconstruct missing deeper orders. |
| Deliver | [Loopback server](../../backend/phase26_server.py), [transport](../../backend/phase25_transport.py) and [browser worker](../../src/app/browser/phase26-feed.ts) | Acknowledge validated books and hold on a discontinuity. |
| Display | [Original adapter](../../src/app/dhan-source.ts) and [heatmap](../../src/app/heatmap/index.ts) | Keep the original controls and label synthetic and estimated data. |

## 3. Contract and adapters

Keep [TypeScript types](../../backend/phase2/contract-v2.ts) aligned with [Rust types](../../backend/phase2/crates/of-core/src/contract.rs). Pin [instrument metadata](../../backend/phase1_master.py) for historical replay. Reject unknown or incompatible revisions. Resolve segment-specific quantity and sequence rules before live qualification.

## 4. Features and safety

Keep [observed and estimated events](../../src/app/dhan-evidence.ts) separate. Use [liquidity signals](../../src/app/liquidity-signals.ts) as heuristics. [Rule simulation](../../backend/phase25_alerts.py) must never dispatch external alerts. External context and GEX stay deferred.

## 5. Migration and rollback

Follow the [ordered remaining tasks](../../FINISHED-AND-REMAINING.md#remaining-work-in-recommended-order). Keep new storage generations separate. If binary replay fails, use the paged archive without the binary query option. Keep full texture uploads as the default. Use the [original verified code snapshot](https://github.com/onlyvictus-bit/OPTIONS/tree/e7c975105e2a2cdd42289428c22dc8eca6866da1) for comparisons.

## 6. Release risks

Check clock drift and missing sequences, schema and unit changes, disk and memory pressure, GPU fallback and historical look-ahead. Block affected signals whenever freshness or coverage is unknown. Before a live release, require separate authorization, connection isolation, real hardware measurements and a successful recovery exercise.

## Phase 2.6 offline checkpoint

- Use [the original chart](../../src/app/dhan-source.ts) with an exact receipt string, validated stream and sequential socket cursor. Preserve archive ordinal and subindex when available. Chart milliseconds alone cannot identify a book. Bound retained history at 300 and label evicted selections.
- Run [the browser check](../../backend/phase26_check.py) after rebuilding the tool host and India bundle. Recheck storage parity, worker transfers, equal-time seek, eviction, latest and export. Held streams can restart from a fresh key. No synthetic time offsets.
- Run [the comparison](../../backend/phase26_bench.py) separately for default, --dirty and --canvas with matching hashes. Reject empty rasters. The 320-book software sample failed the timing target. Preserve full uploads and verify long runs, display latency and multiple panels separately.
- Keep the [remaining gates](../../FINISHED-AND-REMAINING.md#remaining-work-in-recommended-order) open. Stop before live work, deployment or GEX.

## Phase 2.6B and 2.6D follow-up

- 2.6B offline requirement. Preserve archive order past the browser window. The [wire](../../backend/phase25_transport.py) carries optional checksummed decimal positions and the [decoder](../../src/shared/phase26.ts) validates them. [Real chart regression](../../backend/phase26_check.py) compares 306 events and selects an ordinal above the JavaScript safe integer range. [Replay clock](../../src/app/replay/clock.ts) starts paused atomically. [Trade and bar evidence](../../src/app/dhan-evidence.ts) requires a strictly later millisecond on the binary path unless a future data contract establishes cross-channel ordering. Recovery restarts from a fresh key. Seamless repair and every indicator remain unqualified.
- 2.6D decision. Keep default rendering available. The [source](../../src/app/dhan-source.ts) can opt into render=batched for ordered depth without trade or bar evidence. The [hub](../../src/app/hub.ts) requests changes since settlement and falls back to full history for moving retention and discontinuities. Reuse the existing minute worker and texture code. An upstream sampled chart would lose the per-book selection requirement. Do not promote a CPU reduction to a frame-time claim.
- [Benchmark](../../backend/phase26_bench.py) with --books 320 --hz 25, then add --batched, --dirty or --canvas separately. On Windows, --d3d11 disables software fallback. Match input hashes and inspect renderer, column bytes, worker replies, nonempty rasters, acknowledgement rate and frame intervals. Keep physical presentation, memory stability and timing gates open.

The first comparison exposed a stale minute when the 120 ms timer skipped a boundary. Both schedules now refresh immediately on rollover. In the corrected 320-book hardware comparison the default schedule recorded 54.04 animation callbacks/s, 49.9 ms p99, 42.75 CPU seconds and 142 raster replies. The batched option recorded 54.78 animation callbacks/s, 33.5 ms p99, 35.67 CPU seconds and 95 raster replies. At books 60, 121, 240 and 320 the shared two-minute windows matched across all 3,456,000 rendered RGBA bytes at 600 × 360. Small floating-point differences remained in the input grids. Keep the option off by default pending repeatable frame-time gains and wider coverage.

Native panel checks at 1920 x 1080 verified the active toolbar selection before the first acknowledgement. One, four and eight enabled panels each processed 160 identical synthetic books. Each layout has one main heatmap and different raster dimensions. None met the timing gate. The longer batched hardware run accepted 4,500 books in 180 seconds with 54.49 callbacks/s and 50 ms p99. Long-term memory and physical presentation remain open.

## GEX offline foundation

G1 and G2 are partial. The [offline engine](../../backend/gex.ts) uses the existing instrument contract and MIT Edge calculation logic. The [snapshot CLI](../../scripts/gex.mts) preserves individual identities and aggregates across expiries. [Tests](../../tests/gex.test.mts) cover two hidden roots, units, BSE and NSE instrument variants, dated metadata and book projection checks. A shared timestamp alone cannot validate the previous comparison. Keep broker access, chart overlays and directional guidance disabled until the [remaining gates](../../GEX-OFFLINE.md) are addressed. Phase 3 remains paused.

## G1 and G2 session work

Keep the v1 snapshot API. Bind research sessions to a pinned instrument archive and calendar, reject incomplete chains and unavailable prices, then calculate exposure and history. Use a separate offline chart dialog because the old comparison joins unrelated markets. Verify synthetic fixtures and original replay before accepting. No execution or provider connections. [Session tests](../../tests/gex-session.test.mts) verify deterministic replay, anchor timing, Greek reference values and blocked-frame recovery. [Session documentation](../../GEX-OFFLINE.md) describes the remaining limits.

## GEX research continuation | approved offline scope

Intent is to extend the pinned India session, preserving v1 and independent chart import. Leaving the dialog unchanged misses expiry risk. A separate dashboard would duplicate market identity and clocks. Extend these modules and fail closed on mismatches. Required gates are G1 as-of isolation, G2 pricing and per-expiry root fixtures, G2.5 costed paper repricing, G3 visual inspection in fixture replay, G4 deterministic seeking, G5 explicit blocked states and G6 outcome evidence. Check surrounding system health against existing tests. No broker, recorder, execution or release actions. Restore only the scoped edits using the prior local file copies if regression occurs. Historical validation requires actual time-aligned data.


## GEX One Chart | offline verification

Campaign based on local OPTIONS 2641dea plus preserved pending work. Approved master sections 1–28 cover offline implementation. Retaining only the modal fails simultaneous use. A replacement chart risks drawing and axis regressions. Decision: keep the existing host and add a separate, synchronized workspace with lazily loaded Edge visualizations. Restrict paper decisions on invalid data.

Milestones: G1 dated chain and replay identity, G2 exposure and root resilience, G2.5 paper scenarios, G3–G6 visual study and qualification. Partial acceptance. Evidence package includes GEX-Requirement-Trace.csv, source registry, before and after archives, original host interaction results and the review checkpoint. Independent numerical checks do not establish UI completeness. Next exercise real synchronized historical fixtures when authorized, compare original momentum factors and qualify persistent replay, host controls and sustained workloads. No live or publication authority.


## MCX historical research and cursor verification

Approved offline continuation. A GOLD label on an equity spot chain would misstate both contract exposure and the underlying. A separate dashboard would duplicate the existing engine. Selected a dated archive adapter and shared pricing, profile and board with a strict futures boundary. Public bhavcopy fetch returned HTTP 403. Reused the existing dated market-watch cache. Evidence in MCX-GOLD-Review.md and MCX-GOLD-Evidence.zip covers P0 snapshot pricing, linked seek and score comparisons. Multi-feed MCX integration and sustained qualification remain open.

## P0 offline continuation · 28 December 2026

Linked replay now carries the premium book microprice, a bounded book trail and eight source-labelled tape rows into One chart. A 200-level synthetic stream matched 181 microprices and the browser matched the sampled historical and latest weighted depth, band quantities and tape. Board totals checked over three expiries. The paper horizon and expiry curves use the same costs as the scenario log. Headless AMD D3D11 acceleration observed. The separate archived GOLD snapshot has no usable depth. No MCX depth link, visual equivalence or long-session certification is implied. See GEX-P0-Checkpoint.md and GEX-P0-Evidence.zip in the delivery folder.
Decision for sections 7, 13–18, 21 and 23–26. Leaving the prior static depth summary would not verify historical cursor identity. Recomputing whole history would duplicate work. Use bounded reads from the native source and the existing Edge and GammaGEX adapters. Synthetic decoder qualification covers one million books and 1,000 exact seeks through a temporary index. A durable production archive and all-mode profiling remain open.
Approved P0 follow-up. Verify exposure, clocks, evidence-based liquidity measures, score and paper guidance before design acceptance. Preserve native UI and reuse the existing adapter instead of duplicating an independent terminal. Historical depth requires matching keys and timestamps. No recorder or live access.

## P0B offline acceptance · 28 December 2026

The India build passed 67 Node, 116 Python and seven Rust tests. Independent analysis of the stored synthetic reports checked 13,350 contract Greek sets, 356 aggregate and expiry exposure pairs, 712 wall selections, 267 expiry payout minima and 356 reported sign crossings. A separate Black-76 sweep matched the 14 July GOLD snapshot. No matched GOLD depth was available. The generic frontend omits One chart. Build with VITE_DHAN=1 for isolated offline testing. The correct India walkthrough restored the original controls. Confirmed absorption, real multi-instrument synchronization, exact HTML parity and full-day stability remain open. GEX-P0B-Checkpoint.md records the scope. No live or recorder changes.
P0C approved offline scope. Reuse readProjection, depthStats and touchFlow for optional multi-book as-of alignment. Report sampled flow separately from confirmed executions. Require a completed spot candle for ORB close studies. Test synthetic data and archived MCX separately. Live explicitly deferred.

## P0C · offline multi-book and ORB follow-up

A synthetic session exercised 31 matched futures, CE and PE observations, three different retained widths, seeks and rejection of an incomplete group. The ORB study now distinguishes completed five-minute candles from samples. Keep the prior order-flow interpretation. Visible queue refills and trades at unchanged touches are proxies. The archive search again found 300 GOLD records with zero buy and sell prices and quantities. Real GOLD depth, exchange event continuity, confirmed absorption, actual fills, full-day qualification and live testing remain open. See GEX-P0C-Checkpoint.md and the associated evidence package. Live explicitly deferred.
P0D approved offline. Inspect historical catalogs outside recorder. Extend the existing study with forward-only completed candle outcomes and add same-touch trade/depletion/refill evidence. Preserve proxy labels and censor missing data. Verify in the original India app.

## P0D · archived MCX option quotes and replay outcomes

Open One chart and choose MCX-GOLD-L1.json. The independent historical view reads the archived MCX response locally, checks its SHA-256, validates fields and exposes two-sided quotes, last-traded legs and all legs. The archived request supplies symbol and expiry. The hash protects the response against accidental changes but cannot authenticate the supplied URL. Confirmed 14 July 2026 15:54:59 IST, 29 July expiry, 166 strikes, 332 legs, 84 valid two-sided and 40 with volume and last price. This supersedes earlier statements about missing top-of-book quotes. The separate market watch has no usable queues. Do not join the two snapshots or treat cumulative volume as prints.

The offline synthetic replay checked 93 microprices in 31 three-instrument groups. On the last 64 books and eight observed prints, paired refill takes the minimum of depletion, eligible print volume inside the interval and next-book recovery at the same touch. Bid 200 and ask 800 in eight intervals are absorption proxies. ORB study accepts one active trial, re-arms inside the range and tests subsequent completed bars against midpoint and 2R. At 09:40 IST a downside close preceded a 09:55 stop touch. Rewind, missing bars, both touches and target-only were exercised in the browser. These are synthetic underlying observations. No fill, profit or real GOLD event sequence is established. Historical multilevel GOLD books, continuous trades, synchronized opening bars and full-day qualification remain open. See GEX-P0D-Checkpoint.md.

## P0E · read-only ORB verification and contract directory

One chart accepts dhan-contracts-v1 reference files and orb-window-v1 historical futures or underlying windows. The scoped master export passes explicitly selected, unexpired contracts through the existing strict Phase 1 parser. A mixed-date public CSV failed the strict import as expected. Raw ticks remain in source units. The directory exercises both 0 and -0.01 futures strike placeholders and rejects nonpositive option strikes. Checked 4,386 GOLD and 4,147 NIFTY contracts across 30 option expiries in Chromium.

Three read-only samples from the already running local ORB client were passed through the file input by an isolated test harness. All three displayed microprices matched the last retained book. Stale last trades continued to block the live trading view. No automatic permanent feed was enabled. No recorder controls or subscriptions changed. The host raw replay index was intentionally absent during file tests.

GOLD 559933, 5 February 2027 expiry. Two retained windows captured 28 December 2026 overlap by 126 exact records. The 2,274 observations include repeated trade fields. Seven invalid ladders excluded two receipt groups. The last valid state of each remaining millisecond produced 449 states and 445 eligible transitions after gap resets. Visible refill was 1 bid and 4 ask, touch OFI +21. Only one cumulative volume increase occurred. Absorption remains unconfirmed. The 818 minute bars start at the declared 09:00 IST open. The upside 09:55 close reached its 2R reference in the five-minute bar ending 10:10. This is a historical barrier check with no execution inference.

Real synchronized CE and PE depth, a complete trade tape, exchange continuity and live-fresh qualification remain open. Full-day and physical GPU tests were excluded. Evidence and scoped export scripts are in GEX-P0E-Evidence.zip. See GEX-P0E-Checkpoint.md.

## P0F · Offline synchronization and analytics · PARTIAL

Keep one existing One chart host. The old remount on every seek frequently left the exposure canvas absent after two frames. Reuse the mounted Edge chart within a view and update its model. A view or source change still owns a fresh chart. Keep premium and underlying scales separate. A separate chart implementation would add another renderer and calibration surface.

Require capture and sequence provenance before joining sampled books. A full reset must validate before the session releases prior depth state. Historical market-by-price changes describe visible liquidity only. Withhold aggressor metrics when the tape lacks side evidence. Headless Chromium tests cover paper observations and the WAIT state. A historical target touch establishes neither a fill nor a return.

Verification on synthetic SYNTHX covered 181 native books, 89 option reports, 150 legs, three expiries, 31 matched cuts and 93 independent microprices. A separate saved GOLD window yielded 445 valid transitions. Independent calculations covered 356 signed curves, 712 walls, 267 expiry payouts and 261 upstream momentum scores. The million-event replay test reconstructs cumulative touch OFI at 1,000 distinct seeks. It does not reconstruct the complete cockpit.

Remaining work includes real simultaneous depth and classified prints, rollover and session variants, complete feature-state replay, controlled sustained hardware runs, paper-risk validation and walk-forward outcomes. See GEX-P0F-Checkpoint.md and GEX-P0F-Evidence.zip in the local outputs.

## P0F continuation · 29 December 2026 IST · PARTIAL

Approved scope P0.1 through P0.7. Preserve native rendering and prior GEX math. Use the existing eight-print view for its original metrics, a separate bounded book interval for pressure and completed bars for range classifications. Reusing just the tape rows would truncate the analytical sample. Adding a new feed would violate the offline scope. Never treat unknown depth units as available contracts.

- P0.1 remains blocked on matched historical evidence. An earlier file named gold/linked.ndjson identifies SYNTHX. The actual 2,274 GOLD observations have two distinct last-trade tuples without sides.
- P0.2 and P0.3 add full-window premium pressure, visible depletion, same-touch observations, bar structure and retest or failure labels. These describe a bounded sample, with no hidden-order or fill inference.
- P0.4 adds an optional debit cap, explicit ask-depth requirement, all-candidate explanations and four-horizon IV stress. Unknown depth is never promoted to executable evidence.
- P0.5 exposes eight paper gates. Unlinked guidance is blocked. Confirmed futures flow, executable quantity, approved costs and historical validation are unavailable to the linked report path. Positive setup states are unit-tested only.
- P0.6 adds a fixed-policy walk-forward evaluator with matched opportunities, horizon purge and an explicit no-trade denominator. No real-data edge or calibrated probability has been established.
- P0.7 verifies cumulative all-level quantity imbalance and touch OFI at 1,000 independent random seeks over one million generated events. Extended browser runs are short software-rendered checks.

See GEX-P0F-Continuation.md and GEX-P0F-Continuation.zip for exact boundaries, before and after recovery copies and browser evidence.

## P0F final offline build — classifier and charge attribution

PASS in the original linked chart with synthetic data. PARTIAL for provider integration. The classifier name, source status, broker reference, contract, quantity, individual charge lines and total are visible under Eight paper checks when matched. Slippage is a separate estimate. No approved real classified tape or broker charge note was supplied. No live activation.

The offline India Vite build and typecheck passed. 82 GEX tests passed. Linked CE and PE simulations each exercised all eight checks, including rejection cases. Independent repricing and microprice checks passed. The synthetic MCX board used three expiries on one future, 25 strikes each. The relay host renewed the selected catalog revision and retired a stale socket in simulation. This does not verify provider entitlement, production renewal, fills or real results.
