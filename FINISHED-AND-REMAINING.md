# OPTIONS — finished work and remaining tasks

## 2027-01-02 | Documentation checkpoint

[Start](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/START-HERE.md) · [Architecture](docs/fable/PLAN.md) · [Files](FILEINDEX.md) · [Recovery](GEX-OFFLINE.md) · [ORB](../../../../2026-12-13/continue-my-existing-trade-vision-project/work/trade-vision-integration/docs/fable/CONTEXT.md) · [Trace](../../../../2026-12-27/re/outputs/GEX-Requirement-Trace.csv) · [Receipts](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Project-audit.zip)

**Decision** Live paper guidance remains blocked. No current market claim. Historical status columns retain their original scope.

| ID | Evidence | Verified limit | Next proof |
|---|---|---|---|
| B1 | Cash-publisher-checks.zip, status.log | 12:58 IST Jan 2. NSE SBIN 134659 stale. Publisher unconfigured. | New session catalog, approved hours, unit evidence, independent capacity and fresh book. |
| B2 | India-live-verification.md | GOLD 123500, FUT 559933, CE 579122, PE 579194. Historical 501. Earlier 502 cause unknown. | Match all three books, source times, ages, prices, quantities and real rows. |
| B3 | TV dhan_data.py 103–130 vs O phase1_master.py 328 | TV lists 2026 only. BSE unsupported in that gate. Dynamic chart windows do not repair TV. | Approved calendar coverage in both layers. Test unknown dates closed. |
| B4 | gex-mcx.ts 266–313, 376–412 | Depth comparison returns verified=false. OI counts need two paired days. | Independent same-event depth plus final OI and official lots across dates. No double multiplier. |
| B5 | gex-dhan.ts 559–605 | Last updates may omit trades. Contract prints require execution IDs. | Authorized sequence, direction, gap and duplicate checks. Calibrate Flow Burst separately. |
| B6 | gex-native.ts 1794–1815 | Flow, contract, risk, history are false in quote-only path. | Classified flow, sufficient timed depth, actual costs and held-out history. No setup override. |
| B7 | Live-GOLD-calculations.csv | 14 rows. Max screen vs independent net error 0.005582. Fitted future and wall distances agree. | Multi-session checks. No fresh execution proof. |
| B8 | Expiry-board-checks.zip vs Cash-publisher-checks.zip | Served DzCgArvM vs isolated i9ExErSN. | Verify release bytes and both browsers after separate approval. |
| B9 | TV frozen ORB index | 97 original blobs intact. Nine current files differ. 36 of 72 handler locations moved. | Follow current symbols and review changes before relying on old pointers. |

Numeric rules. CE positive, PE negative is a research convention. Net = sum of signed gamma × units × price² × 0.01. Gross = sum of absolute legs. Exact opposite terms cancel only in net sweeps. Report per disclosed unit. Spot uses rate and dividend. Black-76 holds forward fixed. Charm per calendar day. Momentum uses 30/25/20/15/10 percent for GEX, delta flow, squeeze, Vanna/Charm proxy and skew. Keep midpoint research separate.

Do not confuse a high exposure strike with a wall or guaranteed reversal. Negative time counts valid negative intervals only. The separate ≤ −2% balance bucket is a model rule. A failed range break does not prove intent.

---

Earlier entries below retain their original dates and evidence limits. Use the checkpoint above for current status.


## P0 offline recheck · 30 December 2026 IST · partial

Base d8ee6e9 matched public main. Both static entries remained index-FNDTHvqo.js. Fresh index-CAzQ1His.js matched all 78 files of the isolated candidate. No runtime change. See the local P0-offline-evidence.zip in the 2026-12-30 continuation outputs.

Verified in isolation are CRUDEOIL 7200 versus old 3250, separate strict and experimental GOLD Momentum, 95 focused tests, mock depth and 13 replay frames. Open items include static publication, exact historical relay error, genuine CE/PE depth, dated provider units, contract notes and fills, native evidence gates and replay launcher activation. No recorder or live market tests. The GOLD screenshot comparison is a design study.

## Read-only GOLD study update · 30 December 2026 IST

Both local hosts served index-Co5o5iTY.js. Verified GOLD on all three One Chart tabs at three chain updates. The final experimental score was 43.04. The prior interval was blocked by incompatible quotes at 125,000. Validated interval differences, futures depth, option prices and 72 completed ORB rows. Still open are CE/PE book sizes, source clocks, independent confirmation of counter semantics and monetary conversion, non-unit lot support and sustained operation. See the plan for evidence.

## One Chart studies · local update

The shared build index-CO5aTb2u.js connects Momentum, Depth sync and ORB study to the chart source when One Chart is active. Replay chart retains the offline report. Multi-expiry replay reports show nearest-expiry detail and individual scores. Partial depth is labeled. All 79 GEX tests passed. Isolated browser tests passed on both local hosts. Live synchronized books, verified MCX volume units and complete continuous feeds remain unverified.

## Full ORB page in 63863 · 30 December 2026 IST

**VERIFIED locally**. Raw One chart embeds the actual 18108 ORB page in place of both plots. Replay controls and research tabs remain above the desk. Close restores the original raw application. The outer tape, ladder and paper checks still use the synthetic replay. They cannot establish a trade setup for the embedded GOLD chart.

- Build and typechecks passed. 266 focused tests passed. The host suite reproduced the framing refusal and passed after restricting the exception to the ORB iframe. The two served indexes and 98 assets matched the tested builds.
- Browser fixtures exercised the actual chart controls, GEX modes, levels, theme, collapse, full size, restore, tab changes and seeks. One simulated ORB socket remained across tab changes. The eight CE gates passed at synthetic book 12 and the paper setup cleared at book 11.
- The restart retained 894 completed GOLD minutes and one unrelated RELIANCE depth archive. The old chart's 620 in-memory GOLD snapshots were unavailable from the held stream at handover and were not restored. A read-only browser on the actual closed session verified the full workspace, held bars, blocked GEX and unavailable depth. Live flow, recovery at market open and exhaustive indicator parity remain unverified.
- Local evidence under 2026-12-27/re/work/p0f8 includes centre-before.zip, orbdesk-recovery.patch, orbdesk-verified.json, centre-orbfinal.log, centre-servedclosed.log and actual-orb-desk.png / actual-orb-full.png. The replay host uses orbfinal-ui and 18108 uses held2-ui. The hot asset updates did not restart the replay service.

## GOLD continuity checks - 29 December 2026 IST

**PARTIAL**. Only the passive chart on port 18108 was updated. HTML and 49 assets matched the tested build. The handover retained 888 completed bars and one cached archive. A fresh browser tab replayed depth, resumed, then showed 522 retained GOLD observations after reload. Depth observations 10 to 12 shared a millisecond. The initial exact-index assertion failed. Timestamp replay correctly showed the last book at that time, with no separate intra-millisecond seek. At the close the host held 620 observations, including 462 recovered books. Six receipts were quarantined and two gaps remained, one unverified cursor window and one invalid terminal ladder. The host reported Market closed and fresh=false at 23:55:07 IST. Retention is bounded in memory, not durable session storage.

Four TypeScript projects, 266 focused tests and host fixtures passed. A synthetic browser run delivered 3,604 observations in 95 seconds. The chart rolled at 1,200 five-level books with expected volume, seek and resume. Sampled post-GC heap increased from 14.86 to 18.13 MB. Full-session stability remains unverified. One initial unsynchronized comparison differed. A separate timestamp-matched run passed 42 of 42 top-of-book checks.

Twelve distinct captured GOLD chains across two expiries produced 24 expiry cases. Coverage passed for 20 before and 24 after on identical inputs. Independent Python checks repriced fitted legs using the fitted IV and checked signed totals, gross, walls, reported root sign changes and pain. This does not prove quote simultaneity, dealer positions or every possible root. The front expiry ATM spreads did not always fit, so EM was unavailable on the captured screen. No verified aggressor identity or liquidation flags. Footprint, bubbles and absorption remain estimated, OI stress is a proxy. No trade or readiness claim.

## White chart 18108 · 29 December 2026 · PARTIAL

The Indian build uses the existing LiquidityMapperFast chart. Snapshot overlap and chart reconnect recovery passed isolated EQ and derivatives tests. A live read-only GOLD check after the chart-only restart showed 81 retained observations and two gap flags. Ten display comparisons matched top prices, spread, imbalance and microprice. The 49 assets and HTML matched the tested build. Four TypeScript projects and 265 focused tests passed. The host retained 847 candle bars and one cached chart archive.

Volume profile uses native quantities when available. A synthetic 60-unit run displayed delta +48 and estimated absorption marks. The OI stress overlay shows price direction during observed net OI drops. Confirmed forced exits, liquidation prices, aggressor identity and hidden refill remain unavailable. Live GOLD did not establish absorption or forced liquidation. The ring retains 300 observations. Longer history, continuous capture, other live markets and production readiness remain unverified. At 23:26:26 IST the chart had 246 GOLD books and three gaps. Two MCX reads returned 200 but the paired-quote and OI coverage gate withheld GEX.

## ORB feed continuity · 29 December 2026 · PARTIAL

- LIVE VERIFIED on localhost 18108. The earlier trade deadline rejected a GOLD book only 1.78 seconds old because the last trade was 16.02 seconds old. The chart now accepts independently validated current depth in book-only mode, displays the midpoint as a reference, and blocks stale trade inference and guidance. No quote-only candle, trade or volume carry across recovery. The book freshness deadline remains 15 seconds.
- GOLD sequences 14–18 continued in book-only mode during an idle trade. Sequence 19 recovered. December and January levels in the subsequent two-update browser test matched the paired engine, with 225 strikes per expiry. The first capture had no usable January parity fit. Missing fits still suppress levels.
- OFFLINE VERIFIED only. Overlapping option reads could produce local HTTP 429. The pending backend shares one in-flight result by instrument and epoch with up to 10 seconds of reuse. A three-reader regression and cancellation, rotation, deadline, failure and disconnect checks passed. Activation requires another approved chart-only restart and a concurrent read check on 18108.
- Real upstream downtime, unsampled intervening events and sustained production stability remain unqualified. No broker subscription change or order.

## White chart continuity · 29 December 2026 · 21:21 IST · PARTIAL

- VERIFIED on 18108. GEX starts expanded unless collapsed in the same browser tab. During a real stale interval the selected date and 225 strikes remained available. The amber HELD marker identifies a historical picture. Fresh matched data restored the chart automatically. Initial loading needs the first matching pair. The picture clears after five minutes from the last matched chain or on a disconnect or identity failure.
- Two sampled GOLD updates covered 31 December and 29 January with 450 legs each per expiry. December net GEX changed from -6,355,549.00 to -6,251,552.54 and Zero Gamma from 123,996.13 to 123,998.66. CE and PE walls stayed at 125,000 and 124,000. January net GEX displayed 585,197.77 after the expiry switch. Units are normalized per reported OI per 1% move under the assumed signs.
- PENDING uninterrupted source delivery, contract-level quote and OI times, execution evidence, and sustained production qualification. Stale snapshots never authorize guidance.

## White chart live check · 29 December 2026 IST · PARTIAL

- VERIFIED at http://127.0.0.1:18108/?feed=orb around 20:54 IST. Two read-only GOLD chain updates, two expiries, 225 strikes each. The 31 December net GEX moved from -13,652,979.61 to -13,667,250.96. Switching to 29 January displayed 826,432.33. Three displayed snapshots matched the calculation output. Independent Python checks using the same fitted IVs confirmed net, gross, walls, reported zero crossings and Max Pain for both chains in both updates.
- GEX opens the white chart controls. Trading view focuses on candles. Fit GEX shows the level range. Chart views opens the existing research panels. The separate GEX Offline button still opens the offline workspace.
- PENDING continuous data quality, individual OI and quote times, verified units, classified trades, execution liquidity, costs and historical validation. Decision guide correctly showed BLOCKED. Reported OI and assumed CE positive / PE negative signs apply. The feed showed gaps. Full hour markers, non-MCX live coverage, premium replay parity and full paper functionality remain unverified.


## P0F · MCX paired quote verification · 29 December 2026 IST · PARTIAL

The read-only ORB chain returned GOLD future 559933 and two matched expiries with 225 CE/PE pairs each. A stale attempt returned HTTP 409. The successful sample was read at 17:55:49 and 17:55:55 IST. These are separate receipts. The preceding futures book showed 124827 / 124846. Both chain headers showed 124408, outside both parity intervals. Individual leg and OI timestamps are unavailable.

| Expiry | Implied F | Fitted pairs | OI covered | Zero gamma | CE / PE walls |
|---|---:|---:|---:|---:|---|
| 2026-12-31 | 124832.50 | 60 | 98.96% | 124814.50 | 125000 / 125000 |
| 2027-01-29 | 124864.25 | 118 | 100% | 121453.95 | 130000 / 125000 |

Both all-OI max pain levels were 125000. An independent Python numerical check reproduced both crossings within 0.001 and checked price, delta, gamma, daily theta, vega, net, gross and walls. The raw IV model was inside 14 and 43 quoted spreads respectively. The paired model uses those same quotes to fit prices. Its fit count is not independent predictive evidence. One observed disagreement was a last trade well outside the contemporary spread. The upstream reason for the different reference prices is unknown.

The isolated One chart browser checked the live read, model switch, expiries, saved copy and replay. Final file replay also checked same-file reload, resize, clearing an incorrect ID and isolation of simulated supporting records. Typecheck, Vite build, 87 GEX tests and the ORB test script passed. No installed page was replaced. Actual fee reconciliation, OI and fill units, classified executions, absorption, exact exchange-time joins and actionable paper setups remain unverified. No real orders or broker session changes.

## P0F · MCX matched chains · 29 December 2026 IST · PARTIAL

The isolated India build read the existing ORB bridge for GOLD future 559933. In One chart choose Read MCX chain on the existing loopback ORB host. The action takes an independent research snapshot. It does not change subscriptions. The generic equity endpoints reject commodities. The corrected read matches commodity-options to the selected future and calls commodity-chain only for matched expiries. No automatic renewal or deployment is implied.

At 17:35:20 and 17:35:23 IST the two responses supplied 225 CE/PE pairs each. The future reference in both responses was 124725. The actual exchange times are unavailable. Black-76 uses reported IV divided by 100, ACT/365, zero rate and the session close as an expiry proxy. Signed CE positive and PE negative exposure is normalized per reported OI. Contract-to-currency scaling remains unverified.

| Option expiry | IV-covered OI | Net normalized | CE / PE wall | Zero within ±10% | All-OI max pain |
|---|---:|---:|---|---:|---:|
| 2026-12-31 | 15189 / 16298 | −6683585.61 | 125000 / 125000 | 124906.32 | 125000 |
| 2027-01-29 | 802 / 803 | 1160487.38 | 130000 / 125000 | 121350.63 | 125000 |

An independent Python calculation checked prices, delta, gamma, daily theta and vega on 326 positive-IV rows, net, gross, walls, all-OI pain and sign changes on a 2000-interval grid with bisection. Agreement verifies implementation under the stated assumptions only. Just 13 and 46 rows respectively had a model price inside a valid spread. Stress values are withheld elsewhere. Paper guidance remains BLOCKED without per-leg timestamps, verified quantities, charges, executable depth and classified trades. Absorption, continuous synchronization, forward performance and production readiness remain unverified.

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

## Controlled ORB market-data check · 29 December 2026 IST · PARTIAL

Read-only snapshots from the user's existing ORB market bridge reached the original India chart in isolated Chromium. Only the sampled MCX GOLD future 559933, expiry 2027-02-05, five levels, was verified. This supersedes the offline-only status for that path alone. No new broker session, subscription changes, recorder operations, orders, installs or deployment.

- VERIFIED — Four accepted live snapshots in the final run. Independent bid/ask math agreed on spread, imbalance and microprice. The first 15 completed provider minutes gave 125022 to 125449. Three cursor jumps were marked as gaps. No continuous tape claim. Simulated disconnect in the isolated buffer held the guide. It recovered on the first accepted book. Five saved windows from an earlier sample matched in historical ONE-CHART.
- FAILED — The local expiries action returned HTTP 400 (Select an available MCX future) even though directory search matched the current ID. The bridge report does not establish an exchange or broker rejection. No substitution of another expiry or security.
- PENDING — Matching chain, CE/PE, basis, live GEX and Greeks, classified trades, absorption, fees, slippage, live premium risk, entitlement, rollover and provider reconnect. Decisions remained BLOCKED. Long-run memory, event completeness and physical GPU qualification remain open.
- Build and typecheck passed. 84 GEX tests passed in the full local rerun. Python ORB tests passed at 5/20/200 levels with invalid inputs, duplicate handling, clock and reset checks. No production readiness claim.

## One Chart • 31 December 2026 • isolated India build index-Zj_7j5PH.js

Local source only on d8ee6e9. 10 bounded offline checks verified, 7 partial, 2 blocked. Direct and embedded historical GOLD replay used 74 frames and 3 chain updates. 174 regression tests plus 44 separate core and news tests passed. Four strict TypeScript projects and isolated build passed. Live data, deployment, execution and production readiness remain unverified.
Evidence in 2026-12-30/approved-continue-the-existing-options-gex/outputs/One-Chart-verification.html and One-Chart-offline-evidence.zip. The companion trace retains all 2,886 original IDs.
Remaining work includes full-session replay alignment, complex crossing histories, executable depth and dated provider units, validated classifications, burst thresholds, calendar and independent cost evidence. Native flow, contract, risk and history gates stay closed. No classified CE/PE tape or qualified India burst. Observation review does not rewind the entire original application. The earlier served frontend is unchanged by this work.

## One Chart local publication • 31 December 2026 at 17:22 IST

The approved frontend index-Zj_7j5PH.js was published on 18108 and 63863. Each served 79/79 tested files byte-for-byte. The 63863 HTML wrapper was preserved. Prior entry index-FNDTHvqo.js remains available. Rollback on isolated copies restored all 315 and 222 original file hashes, retaining inert additional bundles. No live switchback or service restart. This supersedes the earlier publication status only.

Chromium loaded both pages with market traffic intercepted. Historical GOLD replay delivered 74 frames and three chain updates. Captured SILVER matched. CRUDEOIL correctly withheld exposure and selected the 7,200 quote pair. Tests covered seven main chart and ten analytics selections, four synthetic cash/index cases and mismatched exchange rejection. 218 focused and 224 original chart tests passed. Live stock GEX is blocked here. The expected pinned cash publication route is absent in backend/orb20.py and a HEAD probe returned 404. No live broker verification, real order flow, monetary GEX, full-session proof or production certification. Existing evidence gates remain closed.
Evidence in 2026-12-30/approved-continue-the-existing-options-gex/outputs/One-Chart-publication.md and One-Chart-publication-evidence.zip. Full pre-publication backup in One-Chart-before-publication.zip.

## 31 December 2026 • India source candidate index-BAKUDx9R.js

Verified offline — 445 Node tests, four TypeScript configurations, Python host checks, 48 stock publication reads, 375 synthetic minutes per stock venue and 1,790 GOLD scenario evaluations. The isolated relay handler processed a mock five-level batch and preserved a two-level side. The browser blocked stale stock data. Accelerated clock tests exercised 54 gaps and 29 duplicate rejections. Two-day sample ratios and signed flow checks demonstrate validation behavior only.

Remaining — real publisher configuration, authorized chart-host activation, genuine matched futures and option depth, exact prior refusal, matched provider and exchange quantity records, complete trade-side data, calibrated bursts, live switching and sustained telemetry. No new deployment or approval for live access. Keep trading and unsupported paper gates closed.

Evidence and SHA-256 recovery files in 2026-12-30/approved-continue-the-existing-options-gex/outputs/India-data-evidence.zip. See India-data-verification.md beside the ZIP. These are local source changes only. The previous localhost publication is unchanged.

## India activation • 31 December 2026 IST

The user approved the 18108-only restart, publication to both charts and read-only verification. Both hosts served 79/79 files of index-BmlbMBOM.js. The original 63863 process and wrapper were retained. The new 18108 chart launcher preserves passive snapshot worker rotation. Both source versions restored the selected 1,500 bars and one chart depth archive in rehearsal. The current handover also saved 1,200 prior books as history, with a new epoch for live observations. One inactive candle cache was not exportable. The host now reports one history key instead of two. No original recorder operations, relay changes, subscription changes, broker account access, installation, orders, commit or push.

806 tests passed plus four TypeScript configurations, the Python host checks and isolated browser checks. Live GOLD front expiry showed 14 distinct observations compared with independent Black-76 pricing within 0.011 in displayed units. All seven main intervals retained matching data. Later-expiry ambiguity blocked the scenario until expiry selection returned to a fitted chain. Two 503 chain failures and an actual feed interruption were observed. The chart blocked stale values and later recovered. Browser socket reconnection was exercised separately. Full-session reliability and a leak-free verdict remain unverified.

The 18108 stock route is active but returns 503 without a configured genuine publisher. The MCX GOLD 123500 pair returned 501 because the active relay declined the commodity-depth request schema. Its older generic quote path cannot supply option ladders. Do not infer the original 502 cause. OI remains in reported units and 11 eligible volume changes do not prove trade initiation. Estimated flow is a local record audit only. No guidance gate was relaxed.

See 2026-12-30/approved-continue-the-existing-options-gex/outputs/India-live-verification.md, India-live-evidence.zip and India-activation-backup.zip.

## P0.1–P0.13 • candidate Dd1As7qG, local only

811 affected tests, four TypeScript configurations and Python host checks passed. Replayed direct and embedded GOLD, SILVER and CRUDEOIL, simulated stocks and indices. Session archive, range markers, pressure trail, alert suppression and quantity/exit guards are in the candidate. The independent depth-batch audit is file only. Previous served entry remains BmlbMBOM on both hosts. No host replacement or Git updates.

Open items include the genuine stock publisher and independent policy pin, matched option ladders and clocks, final OI and depth evidence, classified executions, Indian burst calibration, dated costs and observed fills. Four native decision gates remain closed. Verify real session coverage, pixels, uptime, heap growth and reconnect before operational acceptance. Full results and isolated rollback proof are in the P0 evidence package.


### One Chart session and flow review · 31 December 2026 IST · index-mgDgV0M0.js

Offline only. Restored retrospective heat and regimes, gated crossing chime, historical flow markers, strict slowdown handling, completed-minute range and classified futures record audit. 813 tests passed. 18108 and 63863 still serve index-BmlbMBOM.js. Cash status 503 and no authenticated independent option books or matched unit records. No live deployment, true aggressor claim or sustained stability claim. Keep flow, contract, risk and history gates shut. See One-Chart-session-report.md.


### One Chart publication · 31 December 2026 IST · mgDgV0M0

Published index-mgDgV0M0.js to both charts. Retained all previous non-HTML assets. Backup and isolated reversal verified for both. 79 HTTP files per host matched the approved build. Native direct and embedded Chromium, 14 tabs, 17 control round trips, drawing toolbar, history, scenarios and market fixtures passed. Data and sockets intercepted. Genuine publisher, depth, units, live flow, paper gates and full-session behavior remain outside this publication proof. See One-Chart-mgDgV0M0-report.md and One-Chart-mgDgV0M0-evidence.zip.


### One Chart More menu and hints (CZRh2eON, isolated)

The 63863 raw dashboard in src/app/gex-cockpit.ts uses the existing menu and tooltip system for import, reload, research mode and close. The original launcher can still find Relay copy. src/app/tip.ts preserves the next menu hint when pointer movement transfers focus. tests/app-tip.test.mts covers delayed and immediate hints and dismissal. The previous build lacked More. The first candidate lost the second hint. The fixed candidate passed 8 tooltip tests, 813 regression tests, TypeScript and Vite (large chunk warning). Intercepted Chromium verified all six hint texts, the four actions, one automatic research load, keyboard controls, 14 tabs and menu bounds at 1536, 1024 and 390 pixels wide. The browser test targets the dashboard navigation to distinguish it from the launcher. Saved GOLD and synthetic replay stayed separate. No deployment or live verification. Evidence and rollback copies in One-Chart-header-evidence.zip.

### 63863 header published on 2026-12-31

Activated index-CZRh2eON.js only on 63863. Verified backup of 260 files, rollback rehearsal, 79 served files and Chromium menu actions with intercepted market data. Native iframe navigation verified with 18108 unchanged. See work/header-published.log, work/header-rollout/served.json and outputs/One-Chart-header-63863-backup.zip in the 2026-12-30 project.


### 63863 compact chart header CeWoUdWw

Published on 63863 only. src/app/gex-cockpit.ts and src/app/gex-edge.css move full chart and restore into the header and Open 18108 into More. Browser check with intercepted market data verified hints, new tab URL, Escape, restore, single chart connection and 34 extra pixels at 807 by 686. All 14 tabs passed in isolation, 813 tests passed and TypeScript passed. Rollback restored all 272 prior files in rehearsal. Verified 79 served assets. See work/row-published.log, work/row-publish.log and outputs/One-Chart-row-63863-backup.zip in the 2026-12-30 workspace.


### One Chart calendar verification | 2027-01-01 IST

Offline chart session, MCX snapshot validation, history acceptance and rollover passed. SBIN advanced from sequence 131826 to 131837 on the existing chart host with zero history rows. Only a staged upstream patch addresses its separate fixed-year limit. Real provider history, MCX response and future exchange schedules remain unverified. No deployment or restart.


### Chart-only activation results | 1 January 2027 IST

Only 18108 restarted (39596 to 9572). The 63863 listener stayed on 17004. Both browser views showed live SBIN, and four sampled archive intervals matched saved prices. The provider returned no historical candles to the chart. MCX rejected a mismatched SBIN selection (409). Cash publisher 503 and dashboard health 404 remain open.


### Premium and decision panels | candidate CYBcU9uz

Premium and eight-check guide integrated offline. Matched synthetic microprice 135.4267 and spread 0.05. No continuous live option tape. No frontend publication or upstream changes. Staged history patch still passes 25 offline segment/year cases. Provider recovery remains unverified.

### Panels published 2027-01-01 IST - One-Chart-panels-published.zip

Published Premium tape and depth and Decision guide to 18108 and 63863 at 15:38 IST, 1 January 2027. Both served index-CYBcU9uz.js with 79/79 resources verified. Isolated rollback restored 79/79 on each copy. Chromium verified both panels and Replay return. SBIN was stale. Populated GOLD depth and estimated tape used isolated test inputs. No live execution or full-session claim. Genuine synchronized option depth and continuous classified tape remain unverified.

### GOLD live check 2027-01-01 IST - GOLD-panel-check.zip

Live GOLD depth and premium tape blocked on both hosts. The passive chart reported stale NSE SBIN in four checks, sequence 134659, during the MCX window. No GOLD request was sent through the shared relay. Unpublished candidate index-ZsmRAFxt.js identifies the missing tape source and displays validated per-leg quote trade times. Typecheck, 164 tests and two isolated browser paths passed.

### Shared option delivery 2027-01-01 IST - One-Chart-shared-options.zip

Unpublished India build index-Bys7eiA7.js. 165 focused tests, typecheck and isolated host checks passed. Direct and embedded GOLD fixture tests passed, including 12 live views and Replay isolation. Actual chart source at 16:39 IST remained stale SBIN sequence 134659. No live GOLD books or execution proof, deployment or service changes.


### Local chart publication and isolated switching | 1 January 2027

Published index-Bys7eiA7.js to 18108 and 63863. HTTP verification 79/79 per site, including the dashboard shell transform. Rollback rehearsed on isolated copies. Only 18108 restarted (9572 to 32784), 63863 stayed on 17004. Historical SBIN last sampled candle OHLC matched at four intervals. Both chart UIs handled six isolated selections. Live SBIN remained stale at sequence 134659 at 17:04:50 IST. No cash publisher, independent MCX handoff or genuine trade feed. No live switch. See One-Chart-sync-published.md and One-Chart-sync-evidence.zip.


### CE and PE visibility verification | 1 January 2027

Published India entry index-CY-MUcQx.js to 18108 and 63863 without restarting either host. Both sites matched all 79 HTTP assets. Rehearsed rollback on isolated copies, 79/79 per site. Premium opens by default at 1300px or wider, including when quotes are unavailable. The CE and PE shortcuts expose reported bid × ask depth counts and recent print counts or unavailable states. The chart selection identifies the instrument separately from the option contract. Verified both localhost UIs at 510, 830 and 1600px with stale SBIN and no live market requests. Tested 12 linked views and Replay separation. Captured GOLD and simulated books/prints passed isolated switching and withdrawal. TypeScript and 114 regression tests passed. Stale SBIN, missing publishers and live trade availability remain unresolved. See One-Chart-visible-evidence.zip.


### Linked chart selection | 1 January 2027 | offline candidate
Reused DatedRelay, ChartPublisher, OptionHub and native chart analytics. Explicit derivatives require matching contracts and paired options. The independent writer supports catalog pins and validated MCX batches. The selected premium or future stays on its own axis. No signal or paper gate was enabled by this link.
Evidence in One-Chart-linked.zip. Build index-DoQBjPLI.js, typecheck, Python host suite and 117/117 focused Node tests passed. Eight synthetic NSE/BSE cases on each browser path, plus a captured GOLD chain with simulated depth and prints on both paths. Twelve linked tabs checked for the embedded GOLD case. The live host returned stale SBIN and cash HTTP 503 at 18:55 IST. This candidate was not deployed. Independent provider, valid contract policies, actual trade source and market-hours checks remain open.


### One Chart after-hours publication 2027-01-01 · index-CAfhnxTG.js
Published both local sites with verified backups and rollback rehearsals. The 18108 chart host alone changed from PID 32784 to 28900. The dashboard stayed on PID 17004. The connected selection remained SBIN. The chart reader was open but stale, sequence 134659. Real ORB selection, recorder, shared relay and subscriptions were unchanged.
The Premium and Guide panels had no main chart container before a fresh book arrived. Their fallback position covered controls and was clipped by the toolbar. The revised CSS anchors them below it and permits overflow only in that case. Linked studies use a fallback panel if the heat pane is absent.
79/79 HTTP files verified per site. Three widths, pointer targets, both premium buttons, eight blocked checks, all 12 linked views and replay separation verified with the deployed pages. TypeScript and 117 focused Node checks passed before the last CSS-only adjustment. Final build and browser checks passed. A large bundle warning remains.
Offline review at http://127.0.0.1:18296/ uses captured and synthetic fixtures, test depth and prints, and fixed clocks. Its adapter replaces the two localhost origins only in its own responses. It is temporary and does not update the normal sites. Independent market-data inputs and full-session live acceptance remain open.


### Independent Dhan handoff · 2027-01-01 offline integration
The adapter reuses ORB transport, NSE options, MCX commodity_chain, linked_expiries, option rows, candle parser and Full decoder. BSE and IDX_I use the original transport with the pinned venue and security ID. scripts/gex-follow.mts drives DatedRelay from the passive chart identity. scripts/gex-session.mts now supports --prepare-linked and --publish-linked with --follow. ChartPublisher supplies current.gex and the MCX adapter supplies current.mcx to OptionHub. Stale selections revoke both.

Offline verification covered 127 focused Node checks, eight provider tests, the Python host suite, typecheck, the India build and eight fixture selections. Both CE and PE controls worked. Exact execution coverage, live inputs and deployment remain open. See Independent-provider-verification.md and Independent-provider-evidence.zip.


### Published India frontend · 2027-01-01 21:04 IST · index-B82z5I-a.js
Both localhost charts now serve index-B82z5I-a.js. All 80 HTTP files matched per site, including the established 63863 HTML wrapper. Both 79-file backups passed isolated upgrade and rollback rehearsal. Older static assets remain available. Only 18108 restarted, from PID 28900 to 39428. The 63863 dashboard stayed on PID 17004. Both recovery launchers restored the saved state offline. After restart, the chart caches retained 300 RELIANCE and 1,200 SBIN frames.

Chromium verified the direct and embedded chart, CE and PE controls, Premium and Guide, eight checks and three viewport widths. All twelve linked panels opened with stale data blocked. The replay view stayed separate. No JavaScript errors were observed. These checks do not verify market calculations during trading hours.

The last check showed stale SBIN at sequence 134659, the passive reader open, independent options mode and the cash publisher unconfigured. No live Dhan connection was attempted. The five-socket limit is per user. Free capacity, a separate authorized session, a verified current policy catalog and MCX contract links remain prerequisites. The test catalog was excluded. No recorder, relay or subscription changes were made.

## SBIN after-hours verification 2027-01-01

backend/orb20.py and backend/test_orb20.py cover archive identity, closed minutes and chart-only persistence. backend/gex_provider.py and backend/test_gex_provider.py reuse the ORB history downloader. See SBIN-candle-check.md and SBIN-candle-check.zip. Both localhost charts restored 19 sampled minutes after 18108 restart and refresh. Full provider history, independent activation and live recovery remain pending.

## White One Chart publication 2027-01-01 | index-D9cxIdi0.js

Both localhost sites served 80/80 files and passed playback and row checks on recorded SBIN. The bookmark jump regression was corrected. Synthetic volume equal to OI produced net -40.39 and gross 105475.65. Research summary only. Genuine chain, tape, live reconnect, monthly and multi-expiry acceptance remain open. See White-One-Chart-checks.zip.

## One Chart toolbar | 2027-01-02 IST | index-fI7uPKME.js

The published One Chart and offline replay switched both ways. Both servers matched 80/80 assets. Study rendering verified with isolated inputs. The actual after-hours book was inactive. Market-hours validation remains open.


## Expiry board | 2027-01-02 IST | index-DzCgArvM.js

Both sites served 80/80 matching files. Check source, Minimize and replay return worked in browser checks. Recorded GOLD replay covered 74 frames and 3 responses with keyboard and mouse switching at 123000. Withheld quotes blocked only the affected expiry. SBIN remained stale with an unconfigured cash publisher. The board cannot confirm manipulation, fills or live setups. Real market-hours evidence, provider units, classified flow, executable depth, costed risk and historical validation remain open.

## Cash catalog and publisher | 2027-01-02

453 catalog bindings, 21 withheld. Isolated current.gex handoff passed NSE/BSE SBIN, NIFTY and SENSEX. Live cash publisher remains unconfigured. No authorized isolated provider, verified OI policy or fresh market-hours selection was available. The shared calculation update is staged only. See Cash-publisher-checks.zip.


## Source audit · pass 2

[Current checkpoint](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/START-HERE.md). 32 unresolved caller records. Review dynamic consumers before deletion. 49–100 official_master selects NSE EQ equities and OPTSTK plus MCX FUTCOM/OPTFUT. No BSE, NSE futures or index catalog in this loader. 159–439 daily refresh clears history. Equity resolve does not enforce expected_id internally. MCX options require exact ID and remain listed only. 440–524 history filters completed minutes, refresh bypasses cache. Max 24 entries and 90000 minutes. 618–762 lot cast via int can truncate. Raw quantities separate from OI. 789–900 generic transport wrapper retains cause. 1–5 weights 30/25/20/15/10. 32–89 requires whole lot multiples including volume. Nearest call needs same strike put for skew. Signed contracts × gamma × 100 × spot, cumulative strike crossing with spot fallback. This score proxy must stay distinct from full-chain zero gamma. Absolute delta times volume gives activity, no confirmed trade side. 161–176 OI wall ties prefer nearer then lower strike. Static evidence only.


## Main file index

[Review evidence](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Main-source-index.zip). Pass 3. Main queue 2,473 paths, 2,468 distinct input hashes. 39 files completed by source review. 2,434 still need semantic review. Next O/src/app/gex-markers.ts 1-164. Static evidence only. Cash display can omit missing Full books. MCX combined publication requires all three. Check dated evidence before attributing a rejection. See gex-provider-books.ts and gex-provider-mcx.ts.


## Source review 4

[File index](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Source-review-4.zip). Pass 4. Verified 26,887 input paths and 10,125 distinct SHA-256 values. 27 additional main files reviewed. 2,407 main files remain. Resume O/src/app/gex-heat.ts 1–284. Static evidence only. gex-markers.ts loadMarkers limits ascending history to 740 rows. Check dense restore before relying on newest markers. gex-panel.ts:120,126–127 loads openCockpit dynamically.

## Main source review 5

[Main review 5](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Main-review-5.zip). Static index for 2,407 pending paths, 2,402 distinct SHA-256 values. 25 full reads added. 118/2,500 main files complete. 2,382 remain. Resume O/src/app/gex-desk.css 1-224 via queue.csv Remaining. See audit.md for limits and test gaps. No runtime or removal clearance.
