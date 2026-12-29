# OPTIONS — finished work and remaining tasks

## P0F offline relay checkpoint

PARTIAL overall. Linked offline decision verification passed in the original India application. Typed replay, 150 synthetic options across three expiries and separate CE and PE chart runs exercised all eight paper checks. 77 affected GEX tests passed. A newer premium book now blocks stale guidance. The execution check rejects inconsistent paired quotes under the declared European spot model. Data provenance, provider-side classification, real costs, MCX live valuation and historical performance remain unverified. See GEX-OFFLINE.md.

**Local offline checkpoint · Phase 3.1–3.4** · [Architecture](docs/architecture.md#india-offline-architecture) · [Remaining acceptance gates](#deferred-phase-3-work)

[File index](FILEINDEX.md) · [Six-part integration plan](docs/fable/PLAN.md) · [Install instructions](INDIA.md) · [Earlier published snapshot](https://github.com/onlyvictus-bit/OPTIONS/tree/e7c975105e2a2cdd42289428c22dc8eca6866da1) · [Earlier release ZIP](https://github.com/onlyvictus-bit/OPTIONS/archive/e7c975105e2a2cdd42289428c22dc8eca6866da1.zip)

## GEX offline session update

[Run G1 and G2](GEX-OFFLINE.md). Pinned master validation, a futures reference, historical chain metrics and a separate chart report viewer are implemented. The synthetic index and stock fixtures exercise 91 minutes each. The viewer does not establish alignment with the current depth chart. Automatic feed normalization, continuous rollover, calibrated scores, performance qualification and trading guidance remain open.

## Current build and decision

**Phase 3 is paused after offline hardening. Remaining Phase 3 work is deferred to a future build.** The original LiquidityMapperFast chart and DepthLens integration remain in place. The tested data paths passed. The rendering target failed. Phase 4 analytics have not started.

The latest tested local application corresponds to Git tree `278455b468ba56cde2aef29fb77df674bb18ae89` on base `1d7109ed69f774ed11bf76256bd6c9ef688a37cd`. This tree identifies the pre-documentation working snapshot. The published ZIP linked above predates these changes. The hardening pass changed 20 paths, with 44 total differences from the base at that checkpoint.

[Current architecture](docs/architecture.md#india-offline-architecture) · [Decision record](docs/fable/PLAN.md) · [Run the offline checks](INDIA.md) · [Deferred gates](#deferred-phase-3-work)

## Phase 3.1–3.4 offline hardening

| Area | Verified offline | Boundary |
|---|---|---|
| 3.1 · Correctness | All eight original failures reproduced before editing and corrected in [validation tests](backend/test_phase3_contract.py). A separate [Rust executable](backend/phase2/crates/of-core/examples/phase3.rs) checked the same cases. Six modified Parquet records were rejected even after recalculating file hashes. | The caller must pin the manifest and declare filtered exports and counter resets. |
| 3.2 · Indian contracts | [One 20-level slot](backend/test_phase31_instruments.py) processed CE, PE, CE, future, PE, future. Two dated masters covered 25,000 and 25,100 strikes, option rights, different expiries, lots 50 and 25 and ticks 0.05 and 0.10. Exact 0.025 conversion also passed. Sparse books kept 3/5, 13/20 and 117/200 populated levels per side. | Generated instruments. The 200-level planner permits one instrument per slot. |
| 3.3 · Efficiency | [Bundle processing](backend/phase3_store.py) checks ordered input across instruments with one Rust child per validation call. Batched reads and writes, temporary disk indexes, lazy serialization and direct worker array packing were exercised. | Returning a complete list still materializes it. Temporary files use disk. |
| 3.4 · Integration | [Original chart checks](backend/phase3_check.py) completed 181 observations per contract through full memory, original saved replay and typed Parquet readback. Both typed paths used the supervisor. Shared top-20 mismatches were zero. Each contract restored 7,240 level rows. | CE and PE ran sequentially in Chromium. The shared-slot test was separate. The optional bundle uses synthetic archive metadata. |

### Eight failures and their corrected outcomes

| Case | Accepted or rejected after repair |
|---|---|
| CE1, PE2, CE3 | Accepted on the shared connection. A filtered CE preview kept 1 and 3. |
| CE1, PE3 | Complete coverage reports missing sequence 2. A declared subset can omit other instruments. |
| Repeated confirmed trade | Admission drops proven retransmissions. Strict archive validation rejects duplicates. A conflict blocks publication and preserves both records in the exception. Anonymous twins survive. |
| Trade channel 1 then 3 | Missing sequence 2 detected. Late sequenced records rejected. |
| Receipt at 1 ns in a 2025 session | Rejected by clock and session checks. |
| Wrong UTC date | Rejected. Supplied calendars also enforce the session window. |
| Missing 2–4, recovery at 3 | Rejected in the original domain. Recovery at 5 passed. Restart at 3 required a fresh declared domain and a matching gap, epoch and snapshot. |
| Size 4,294,967,296 | Rejected for native Dhan data. The maximum accepted size was 4,294,967,295. |

### Regression and historical scale

**303 checks passed across four suites** — 116 Python, 167 selected Node, 7 Rust core and 13 DepthLens. Type checking, the India build, ORB fixture normalization, 60 DepthLens import comparisons, rejection of a locked book, midpoint seeks and GIF export passed separately. The [legacy replay](backend/phase26_check.py) acknowledged 306 tied books, checked 122,400 rows and retained positions 7–306. The build reported a large-chunk warning. No clean installation was run during hardening.

| Generated input | Result |
|---|---|
| 1,000,000 alternating CE/PE anonymous trades, twice | Both sequential hashes matched the independent source. All 1,000 seeded row-group seeks per run matched instrument, ordinal, receipt, sequence, price and quantity. Ordinals exceeded the JavaScript safe integer range. |
| Parquet runs 1 / 2 | 245 groups, 18,009,811 bytes each. Write 148.92 / 124.65 s, verification 149.40 / 134.43 s, 1,000 seeks 1.016 / 0.896 s. Peak Python process memory about 183.5 MiB. |
| 1,000,000 shallow books in the [replay ring](backend/phase25_ring.py) | 8,192 retained positions. All 1,000 seeks inside that window matched. This test covers only the retained window. |

### Performance measurements

| Isolated operation | Before | After |
|---|---:|---:|
| Validate 300 books | 215.01 ms | 131.96 ms |
| Write and check Parquet | 742.41 ms | 383.14 ms |
| Validated read | 374.76 ms | 295.02 ms |
| Prepare optional messages at startup | 181 messages, 1,727,316 bytes | 0 messages, 0 encoded bytes |
| Eager encoding versus lazy binding, 181 messages | 64.61 ms | 0.12 ms |
| Decode 200 full books in the worker microbenchmark | 246.88 ms | 238.43 ms |

Storage figures are three-sample medians on the same input. Lazy binding defers encoding until demand. All 181 serialized messages matched. The eight-entry caches held 76,384 bytes at full depth and 18,720 at saved depth. Sequential playback produced zero hits. Repeating the last eight requests produced eight hits. Direct packing avoids 400 temporary row tuples per full book. Chart row objects remain.

**Rendering gate failed on all layouts.** Six [batched binary runs](backend/phase26_bench.py) used the same input on Radeon 780M, D3D11 and WebGL 2 at 1920 × 1080. Each layout acknowledged 1,500 books at 25/s over about 60 seconds before and after the changes. All 9,000 messages were acknowledged. Each run used one chart with different enabled panes.

| Panes | CPU seconds before → after | Callback Hz before → after | After p99 interval | After p99 ACK | Mean GPU 3D | Peak JS heap |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 165.77 → 166.68 | 45.58 → 44.93 | 83.4 ms | 17.11 ms | 10.05% | 152.07 MiB |
| 4 | 160.13 → 163.22 | 56.74 → 57.03 | 50.0 ms | 14.46 ms | 12.07% | 123.16 MiB |
| 8 | 128.32 → 128.08 | 57.96 → 57.88 | 33.4 ms | 17.62 ms | 8.92% | 117.07 MiB |

CPU sums surviving Chromium processes. GPU samples cover the busiest browser 3D engine. The harness overrode a stale default viewport label. Callbacks and acknowledgements do not establish physical presentation. Concurrent work and additional sampling limit comparisons. No consistent frame-rate gain was established.

## Deferred Phase 3 work

These items remain parked. The later roadmap retains the original acceptance criteria and historical findings.

| Priority | Future acceptance gate |
|---|---|
| P0 · Rendering | Demonstrate sustained 60 FPS, p99 below 16 ms and warm heap growth below 5% under repeatable isolated workloads. Measure physical presentation and longer memory behavior. |
| P0 · Concurrent charts | Test independently subscribed instruments and full-depth chart instances under bursts, slow consumers, recovery and simultaneous queries. |
| P1 · History | Reconstruct one million full 200-level books and compare state at 1,000 random seeks. Verify gaps, checkpoints, speed changes and bounded resources. |
| P1 · Contracts | Generate aligned cross-language schemas, broaden malformed-input and auction tests, and qualify historical calendars, automatic master refresh and continuous rollover. |
| P1 · Efficiency and operations | Measure remaining JSON conversion, scratch disk, array reuse, durable quarantine, crash recovery and supervised restart. |
| Separately authorized only | Confirm real quantity units, exchange timestamps, provider semantics and live behavior in isolation. Keep the original recorder and accounts outside this workflow. |

## Phase 3 local update — earlier verification

The [offline implementation and checks](docs/fable/PLAN.md) bind the original chart to the dated instrument. A CE book previously accepted PE metadata and a different lot size. It now fails before the chart accepts it. Five generated fixture types cover equity, futures, CE, PE and commodity depth. The original chart comparison covers CE with lot 50 and a separate PE with lot 25. All 181 paired observations per contract matched on the shared 20 levels. The typed bundle restored 7,240 child rows per contract. These local changes are outside the linked published snapshot.

Physical unit provenance, missing exchange timestamps, live feeds, captured provider conformance and full performance qualification remain open. See [Windows instructions](INDIA.md) for the opt-in transport.

## Where to resume

- **Source** — [Windows launcher](India.ps1) and [setup instructions](INDIA.md) are in the repository root. Version e7c9751 describes the earlier release. The local hardening code is newer than that ZIP.
- **Test environment** — Windows x64 with a fresh extraction and separate Python, Node and Rust build folders. Existing toolchains and package caches were available. A second physical machine remains unverified.
- **Run** — follow [Windows setup](INDIA.md). Run setup once, then verify and test before starting replay. The local URLs in the setup guide require a running loopback server.
- **Safety** — the archive contains offline parser code and a generated synthetic Parquet fixture. It excludes the personal recorder, credentials, private history and external ORB app. Keep live tests, account access, trading, original recorder changes and deployments outside this offline workflow. Keep GEX deferred.
- **Evidence scope** — this journal reconciles existing logs and source with the plan. The tests below are retained results. The links below lead to reproducible checks and source. Local logs, screenshots and private machine paths stay outside this repository.

## Local Phase 2.6 candidate

The [original chart regression](backend/phase26_check.py) sends 306 books in one millisecond, including identical receipt times. Before the change the UI stopped after one acknowledgement. The revised adapter accepted 306 and compared 122,400 worker rows. The slider distinguished adjacent tied books, showed the eviction of selection 2 and retained 7–306. [Binary validation](src/shared/phase26.ts) still requires a valid chain. The chart shows the transport cursor and uses archive metadata where supplied. Never infer a journal ordinal from a transport counter. [Preview](backend/phase2_preview.py) preserves the completing wire part separately from the decoded book position. [Projection verification](backend/phase2_verify.py) checks that distinction across the saved and in-memory books. The saved journal has no source envelope sequence for this fixture.

The [renderer benchmark](backend/phase26_bench.py) now tracks nonempty rasters, upload sizes, worker replies, Chromium CPU and acknowledgement timing. The opt-in [dirty texture path](src/app/heatmap/dirty-textures.ts) has a 16 MiB comparison budget for one slot. The 1,446 × 813 chart exceeded the old cell cap. With identical 320-book inputs on SwiftShader the experimental path made 24 partial uploads and was slower than default. Keep full uploads as default. The [GPU check](backend/phase26_gpu.py) compared 983,364 RGBA bytes and exercised context recovery and 2D fallback.

## Finished and verified in the downloadable release

| Area | Status | Exact scope and evidence |
|---|---|---|
| ZIP integrity | PASS | All 1,735 files matched the published Git tree byte for byte. [Tested revision](https://github.com/onlyvictus-bit/OPTIONS/commit/e7c975105e2a2cdd42289428c22dc8eca6866da1) |
| Backend regression | PASS | 99 Python tests, 6 Rust core tests and 13 DepthLens analytics tests. Synthetic ORB checks covered EQ and FNO at 5, 20 and 200 levels, identity, duplicates, stale frames and cursor gaps. [Test commands](India.ps1) · [ORB fixtures](backend/test_orb20.py) |
| Depth and retention | PASS | 181 full books and 7,240 saved level rows compared. The browser separately matched bid and ask price, quantity and order count for the first eight paired transfers. Only the common top 20 can be reconstructed from default storage. [Projection checks](backend/phase2_verify.py) · [Browser checks](backend/phase26_check.py) |
| Original chart | PASS | The download displayed both depth modes. Midpoint, backward seek, return to latest and GIF export passed. [Replay and export checks](backend/phase26_check.py) |
| DepthLens Dhan page | PASS | The separate Next.js interface loaded 60 synthetic five-level books, exercised playback and cleared stale results on invalid input. The importer rejected a locked book. [Importer checks](backend/hyperliquid-market-depth-analyzer/verify_dhan.py) · [Browser test](backend/hyperliquid-market-depth-analyzer/verify_dhan_ui.py) |

## How the six design sections map to the implementation

The [integration plan](docs/fable/PLAN.md) groups the design into six sections. Migration stages 0–5 and implementation checkpoints 2.1–2.6 track different work.

| Design section | Status | Existing files and remaining work |
|---|---|---|
| 1. Audit and limits | PARTIAL | The [release guide](INDIA.md) identifies both source revisions. Refresh the baseline after upstream changes and qualify the actual deployment hardware. |
| 2. Unified architecture | PARTIAL | The [server](backend/phase26_server.py) combines [ordered replay](backend/phase25_engine.py), [Rust projections](backend/phase2/crates/of-core/src/lib.rs), [DepthLens analytics](backend/hyperliquid-market-depth-analyzer/crates/analytics/src/lib.rs) and the [original UI](src/app/dhan-source.ts). The fixture service is temporary. A supervised continuous collector and shared production query service remain open. |
| 3. Data contract and adapters | PARTIAL | Compare [TypeScript v2](backend/phase2/contract-v2.ts), [Rust contract](backend/phase2/crates/of-core/src/contract.rs), [master](backend/phase1_master.py) and [Dhan wire adapter](backend/phase23_wire.py). Confirm real quantity units, sequence domain and exchange-time guarantees per segment. Test MBO separately. |
| 4. Signals and operations | PARTIAL | [Market features](src/app/market-features.ts), [liquidity signals](src/app/liquidity-signals.ts), [strong S&R](src/app/strong-sr.ts), [evidence classes](src/app/dhan-evidence.ts) and [simulated alerts](backend/phase25_alerts.py). Validate feature parity, withdrawal behavior, stale suppression and restart safety. Order counts cannot prove intent, spoofing or iceberg orders. A depth midpoint cannot supply actual trades or OHLC. |
| 5. Migration and measurement | PARTIAL | The [storage journal](backend/phase24_journal.py), [Parquet store](backend/phase24_store.py), [tiering](backend/phase24_tiers.py) and [clock](backend/phase25_clock.py) support offline tests. The staged acceptance work below remains open. |
| 6. Risk register | PARTIAL | The [risk register](docs/fable/PLAN.md#6-release-risks) covers clock drift, units, resource contention, GPU variability and look-ahead. Keep each as an explicit release blocker until the relevant tests pass. |

## Earlier development checks

| Checkpoint | Reproduce or inspect |
|---|---|
| 2.1–2.3 | [Packet tests](backend/test_phase1_binary.py), [session and connection tests](backend/test_phase23_slots.py) and [adapter tests](backend/test_phase23_adapter.py). Live socket limits and token lifecycle still require verification. |
| 2.4 | [Storage load driver](backend/phase24_load.py), [recovery tests](backend/test_phase24_hardening.py) and [journal pressure tests](backend/test_phase24_journal.py). The earlier one-hour synthetic recording check used a separate projection step. |
| 2.5 | [Projection checks](backend/phase25_check.py), [replay scenarios](backend/phase25_run.py) and [clock tests](backend/test_phase25_clock.py). Compare only the retained levels of the same event. |
| 2.6 | [Browser decoder](src/shared/phase26.ts), [worker transfer](src/app/browser/phase26-feed.ts), [decoder tests](tests/phase26.test.mts) and [renderer comparison](backend/phase26_gpu.py). Software rendering failed the performance gate. Keep full uploads enabled by default. |

## Remaining work in recommended order

This longer roadmap preserves the earlier acceptance goals. Use the [deferred list](#deferred-phase-3-work) for the next Phase 3 build when authorized.

| Priority and roadmap stage | Status | Next action and measurable acceptance |
|---|---|---|
| P0 · 1 and 4 · time and identity | PARTIAL | [Chart source](src/app/dhan-source.ts) passed the bounded tied-time fixture. Extend stream metadata beyond the initial archive page, verify exact gap ranges through the UI and test all analytics across eviction and mixed evidence at equal time. |
| P0 · 0 and 3 · rendering | FAILED | Repeat the [benchmark](backend/phase26_bench.py) on a physical GPU without competing builds. Record 1, 4 and 8 panels, actual presentation timing, CPU, RSS, GPU usage, warm heap, queue depth and coalescing. Recheck the 2.6 target of 60 FPS, p99 below 16 ms and heap growth below 5%. Track the design’s separate frame and end-to-end latency budgets independently. |
| P0 · 2 · durability | PARTIAL | Use [journal tests](backend/test_phase24_hardening.py) as a starting point. Kill at append, sync, rename and manifest publication. Exercise full disk and slow queries. Close the UI for 30 minutes. Require no lost acknowledged ordinal, no duplicate durable row and explicit ranges for uncertainty. |
| P1 · 1 · contract hardening | PARTIAL | Run at least 100,000 malformed inputs per decoder. Extend sparse tests up to 200 levels, unknown units, auctions, rollover, snapshot resets and future order-by-order events. Do not assume every Dhan instrument supports 200 levels. |
| P1 · 4 · research and replay | PARTIAL | Replay one million events at 1×, 2×, 5× and 10×. Compare state and features at every ordinal and gap plus 1,000 random seeks. Reject incompatible checkpoints. Prove later mutations cannot change earlier decisions. Test [DepthLens API](backend/hyperliquid-market-depth-analyzer/crates/api/src/main.rs) independently from the local Dhan file viewer. |
| P1 · 5 · full workload | UNVERIFIED | Run four 200-level instruments at 25 snapshots/s each plus 1,000 trades/s, 10× bursts, a slow client and two queries. Repeat the 30-minute comparisons and full 6.25-hour workload twice. Require zero silent loss and recovery under two seconds after bursts. Track p99 receive-to-reducer ≤5 ms, p95 receive-to-visible ≤100 ms and memory under the declared hardware profile. |
| P1 · 5 · operations | UNVERIFIED | Test supervised collector restart, heartbeat versus freshness, authentication loss, reserve space, suppression and alert retries using isolated test destinations. Verify distinct replay, closed, stale, gap and recovery states. Confirm the ZIP on a second physical laptop. |
| Live ORB and broker validation | BLOCKED | The [optional bridge](backend/orb20.py) expects a separate ORB service. Require an isolated authorized feed and verified connection budget before live testing. No live test was part of the ZIP run. |
| External context and GEX | NOT APPLICABLE | Deferred by scope. Preserve published, received, effective and expiry times, model revision and underlying mapping when future integration is approved. |

## Maintenance

Use the [index generator](work/options_fileindex.py) from a Git checkout with Python 3.12 or later. Stage the intended changes first, run **python work/options_fileindex.py**, then stage the [updated index](FILEINDEX.md). Run **python work/options_fileindex.py --check** before committing. Update this status page only when evidence changes. Keep private logs and data out of Git.

## Follow-up on offline replay and rendering

**2.6B verified cases.** [The original chart](backend/phase26_check.py) accepted all 306 tied books, checked 122,400 rows and selected the exact archive ordinal 9007199254741298 at the last book. [Metadata validation](backend/test_phase25_transport.py) includes checksum corruption. The [paused clock regression](tests/replay.test.mts) covers fractional clock drift. Independent offline probes matched 181 pairs of books at the shared top 20, held malformed data before acknowledgement and showed reported transport gaps separately. [Earlier evidence](src/app/dhan-evidence.ts) excludes same-millisecond trades with uncertain order. Coverage remains bounded to 300 books. Restart requires a fresh stream.

**2.6D partial.** The [benchmark](backend/phase26_bench.py) ran on AMD Radeon 780M via Direct3D 11 with software fallback disabled. With 320 identical synthetic books, render=batched reduced whole column messages from 91 to 16 and raster replies from 141 to 93. Chromium process CPU fell from 42.91 to 36.56 seconds. Animation callbacks fell from 55.43 to 54.35 per second and p99 increased from 33.4 to 50.0 ms. Keep this mode opt-in. The speed target remains unmet. See the [decision record](docs/fable/PLAN.md#phase-26b-and-26d-follow-up). No live qualification.

The first comparison exposed a stale minute when the 120 ms timer skipped a boundary. Both schedules now refresh immediately on rollover. In the corrected 320-book hardware comparison the default schedule recorded 54.04 animation callbacks/s, 49.9 ms p99, 42.75 CPU seconds and 142 raster replies. The batched option recorded 54.78 animation callbacks/s, 33.5 ms p99, 35.67 CPU seconds and 95 raster replies. At books 60, 121, 240 and 320 the shared two-minute windows matched across all 3,456,000 rendered RGBA bytes at 600 × 360. Small floating-point differences remained in the input grids. Keep the option off by default pending repeatable frame-time gains and wider coverage.


## GEX One Chart | offline verification

Working on synthetic data at base 2641dea plus local edits: linked and independent views, separate premium chart, filtered expiry exposure, signed and unsigned profiles, OI versus volume sensitivity, paper scenarios, journal and stale lock. Three 375-frame reports passed. Independent checks bracketed all 6,504 reported crossings. See GEX-Implementation-Checkpoint.md in the evidence package for scope and reproduction.

Remaining: prove feed and calendar semantics, original momentum parity, native tool and cursor coverage, persistent history, strategy outcomes with costs, full event stress and sustained physical GPU qualification. No release approval. Prior evidence below or above relates to earlier revisions.


## MCX historical research and cursor verification

Original host verified on one archived 14 July 2026 GOLD watch snapshot. 21 priced July options representing 7,613 of 8,487 reported contracts. August and September withheld. Independent Python check confirmed the reported July sign change. 63 scoped tests passed. Separate synthetic equity tests verified 88 original and 88 changed-IV composite comparisons, an in-range linked seek, return to latest and rejection beyond retained depth. Pending real synchronized history, trustworthy OI units and full contract metadata, native tool matrix, persistent replay, hardware and longer studies. This supersedes the previous proxy-only score status for eligible single-expiry equity chains.

## P0 offline continuation · 28 December 2026

Linked replay now carries the premium book microprice, a bounded book trail and eight source-labelled tape rows into One chart. A 200-level synthetic stream matched 181 microprices and the browser matched the sampled historical and latest weighted depth, band quantities and tape. Board totals checked over three expiries. The paper horizon and expiry curves use the same costs as the scenario log. Headless AMD D3D11 acceleration observed. The separate archived GOLD snapshot has no usable depth. No MCX depth link, visual equivalence or long-session certification is implied. See GEX-P0-Checkpoint.md and GEX-P0-Evidence.zip in the delivery folder.

## P0B offline acceptance · 28 December 2026

The India build passed 67 Node, 116 Python and seven Rust tests. Independent analysis of the stored synthetic reports checked 13,350 contract Greek sets, 356 aggregate and expiry exposure pairs, 712 wall selections, 267 expiry payout minima and 356 reported sign crossings. A separate Black-76 sweep matched the 14 July GOLD snapshot. No matched GOLD depth was available. The generic frontend omits One chart. Build with VITE_DHAN=1 for isolated offline testing. The correct India walkthrough restored the original controls. Confirmed absorption, real multi-instrument synchronization, exact HTML parity and full-day stability remain open. GEX-P0B-Checkpoint.md records the scope. No live or recorder changes.

## P0C · offline multi-book and ORB follow-up

A synthetic session exercised 31 matched futures, CE and PE observations, three different retained widths, seeks and rejection of an incomplete group. The ORB study now distinguishes completed five-minute candles from samples. Keep the prior order-flow interpretation. Visible queue refills and trades at unchanged touches are proxies. The archive search again found 300 GOLD records with zero buy and sell prices and quantities. Real GOLD depth, exchange event continuity, confirmed absorption, actual fills, full-day qualification and live testing remain open. See GEX-P0C-Checkpoint.md and the associated evidence package. Live explicitly deferred.

## P0D · archived MCX option quotes and replay outcomes

Open One chart and choose MCX-GOLD-L1.json. The independent historical view reads the archived MCX response locally, checks its SHA-256, validates fields and exposes two-sided quotes, last-traded legs and all legs. The archived request supplies symbol and expiry. The hash protects the response against accidental changes but cannot authenticate the supplied URL. Confirmed 14 July 2026 15:54:59 IST, 29 July expiry, 166 strikes, 332 legs, 84 valid two-sided and 40 with volume and last price. This supersedes earlier statements about missing top-of-book quotes. The separate market watch has no usable queues. Do not join the two snapshots or treat cumulative volume as prints.

The offline synthetic replay checked 93 microprices in 31 three-instrument groups. On the last 64 books and eight observed prints, paired refill takes the minimum of depletion, eligible print volume inside the interval and next-book recovery at the same touch. Bid 200 and ask 800 in eight intervals are absorption proxies. ORB study accepts one active trial, re-arms inside the range and tests subsequent completed bars against midpoint and 2R. At 09:40 IST a downside close preceded a 09:55 stop touch. Rewind, missing bars, both touches and target-only were exercised in the browser. These are synthetic underlying observations. No fill, profit or real GOLD event sequence is established. Historical multilevel GOLD books, continuous trades, synchronized opening bars and full-day qualification remain open. See GEX-P0D-Checkpoint.md.

## P0E · read-only ORB verification and contract directory

One chart accepts dhan-contracts-v1 reference files and orb-window-v1 historical futures or underlying windows. The scoped master export passes explicitly selected, unexpired contracts through the existing strict Phase 1 parser. A mixed-date public CSV failed the strict import as expected. Raw ticks remain in source units. The directory exercises both 0 and -0.01 futures strike placeholders and rejects nonpositive option strikes. Checked 4,386 GOLD and 4,147 NIFTY contracts across 30 option expiries in Chromium.

Three read-only samples from the already running local ORB client were passed through the file input by an isolated test harness. All three displayed microprices matched the last retained book. Stale last trades continued to block the live trading view. No automatic permanent feed was enabled. No recorder controls or subscriptions changed. The host raw replay index was intentionally absent during file tests.

GOLD 559933, 5 February 2027 expiry. Two retained windows captured 28 December 2026 overlap by 126 exact records. The 2,274 observations include repeated trade fields. Seven invalid ladders excluded two receipt groups. The last valid state of each remaining millisecond produced 449 states and 445 eligible transitions after gap resets. Visible refill was 1 bid and 4 ask, touch OFI +21. Only one cumulative volume increase occurred. Absorption remains unconfirmed. The 818 minute bars start at the declared 09:00 IST open. The upside 09:55 close reached its 2R reference in the five-minute bar ending 10:10. This is a historical barrier check with no execution inference.

Real synchronized CE and PE depth, a complete trade tape, exchange continuity and live-fresh qualification remain open. Full-day and physical GPU tests were excluded. Evidence and scoped export scripts are in GEX-P0E-Evidence.zip. See GEX-P0E-Checkpoint.md.

## P0F · PARTIAL · Offline only

Verified capture and quote rejection tests, linked 5/200/20 futures/CE/PE depth, independent microprices and GEX sweeps, one-expiry GammaGEX score parity, selected chart continuity, sampled GOLD liquidity and ORB touch observations. The evidence package includes pre-edit and post-edit recovery snapshots.

Open gates include continuous matching GOLD derivative books and aggressor prints, multiple actual market sessions, calibrated trade and risk comparisons, complete replay state, full chart parity and sustained physical GPU performance. Do not use simulated scores, outcome touches or displayed replenishment as proof of a trading edge. See the local GEX-P0F-Checkpoint.md.

## P0F continuation · PARTIAL

Completed tested additions for premium pressure, retests, paper costs, IV horizons, eight visible checks, purged comparison mechanics and reconstructed book balances. Open gates include real GOLD futures plus options tape continuity, full ORB variant coverage, calibrated decision inputs, real quote-based walk-forward results and complete long-duration analytical replay. The offline evidence is separate from the original P0F checkpoint. See GEX-P0F-Continuation.md.

## P0F final offline build — classifier and charge attribution

PASS in the original linked chart with synthetic data. PARTIAL for provider integration. The classifier name, source status, broker reference, contract, quantity, individual charge lines and total are visible under Eight paper checks when matched. Slippage is a separate estimate. No approved real classified tape or broker charge note was supplied. No live activation.

The offline India Vite build and typecheck passed. 82 GEX tests passed. Linked CE and PE simulations each exercised all eight checks, including rejection cases. Independent repricing and microprice checks passed. The synthetic MCX board used three expiries on one future, 25 strikes each. The relay host renewed the selected catalog revision and retired a stale socket in simulation. This does not verify provider entitlement, production renewal, fills or real results.
