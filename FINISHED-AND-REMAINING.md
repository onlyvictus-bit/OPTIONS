# OPTIONS — finished work and remaining tasks

**Offline Windows replay passed. Live operation and production performance remain unverified.** The next engineering priority is to prevent replay stalls when multiple observations arrive in the same millisecond, then measure rendering on a physical GPU.

[File index](FILEINDEX.md) · [Six-part integration plan](docs/fable/PLAN.md) · [Install instructions](INDIA.md) · [Verified GitHub release](https://github.com/onlyvictus-bit/OPTIONS/tree/e7c975105e2a2cdd42289428c22dc8eca6866da1) · [Download this revision](https://github.com/onlyvictus-bit/OPTIONS/archive/e7c975105e2a2cdd42289428c22dc8eca6866da1.zip)

## Where to resume

- **Source** — [Windows launcher](India.ps1) and [setup instructions](INDIA.md) are in the repository root. Version e7c9751 is the tested application snapshot. Subsequent documentation is indexed separately from that ZIP.
- **Test environment** — Windows x64 with a fresh extraction and separate Python, Node and Rust build folders. Existing toolchains and package caches were available. A second physical machine remains unverified.
- **Run** — follow [Windows setup](INDIA.md). Run setup once, then verify and test before starting replay. The local URLs in the setup guide require a running loopback server.
- **Safety** — the archive contains offline parser code and a generated synthetic Parquet fixture. It excludes the personal recorder, credentials, private history and external ORB app. Keep live tests, account access, trading, original recorder changes and deployments outside this offline workflow. Keep GEX deferred.
- **Evidence scope** — this journal reconciles existing logs and source with the plan. The tests below are retained results. The links below lead to reproducible checks and source. Local logs, screenshots and private machine paths stay outside this repository.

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

| Priority and roadmap stage | Status | Next action and measurable acceptance |
|---|---|---|
| P0 · 1 and 4 · time and identity | PARTIAL | [Chart source](src/app/dhan-source.ts) currently holds when another book maps to the same millisecond. Use the original timestamp plus ordinal for book identity. Replay tied timestamps, reconnects, dropped ranges and mismatched epochs. Require zero double applications, no look-ahead, explicit gaps and recovery from a fresh keyframe. |
| P0 · 0 and 3 · rendering | FAILED | Repeat the [benchmark](backend/phase26_bench.py) on a physical GPU without competing builds. Record 1, 4 and 8 panels, actual presentation timing, CPU, RSS, GPU usage, warm heap, queue depth and coalescing. Recheck the 2.6 target of 60 FPS, p99 below 16 ms and heap growth below 5%. Track the design’s separate frame and end-to-end latency budgets independently. |
| P0 · 2 · durability | PARTIAL | Use [journal tests](backend/test_phase24_hardening.py) as a starting point. Kill at append, sync, rename and manifest publication. Exercise full disk and slow queries. Close the UI for 30 minutes. Require no lost acknowledged ordinal, no duplicate durable row and explicit ranges for uncertainty. |
| P1 · 1 · contract hardening | UNVERIFIED | Run at least 100,000 malformed inputs per decoder. Cover sparse books over 200, unknown units, auctions, rollover, snapshot resets and future order-by-order events. Do not assume every Dhan instrument supports 200 levels. |
| P1 · 4 · research and replay | UNVERIFIED | Replay one million events at 1×, 2×, 5× and 10×. Compare state and features at every ordinal and gap plus 1,000 random seeks. Reject incompatible checkpoints. Prove later mutations cannot change earlier decisions. Test [DepthLens API](backend/hyperliquid-market-depth-analyzer/crates/api/src/main.rs) independently from the local Dhan file viewer. |
| P1 · 5 · full workload | UNVERIFIED | Run four 200-level instruments at 25 snapshots/s each plus 1,000 trades/s, 10× bursts, a slow client and two queries. Repeat the 30-minute comparisons and full 6.25-hour workload twice. Require zero silent loss and recovery under two seconds after bursts. Track p99 receive-to-reducer ≤5 ms, p95 receive-to-visible ≤100 ms and memory under the declared hardware profile. |
| P1 · 5 · operations | UNVERIFIED | Test supervised collector restart, heartbeat versus freshness, authentication loss, reserve space, suppression and alert retries using isolated test destinations. Verify distinct replay, closed, stale, gap and recovery states. Confirm the ZIP on a second physical laptop. |
| Live ORB and broker validation | BLOCKED | The [optional bridge](backend/orb20.py) expects a separate ORB service. Require an isolated authorized feed and verified connection budget before live testing. No live test was part of the ZIP run. |
| External context and GEX | NOT APPLICABLE | Deferred by scope. Preserve published, received, effective and expiry times, model revision and underlying mapping when future integration is approved. |

## Maintenance

Use the [index generator](work/options_fileindex.py) from a Git checkout with Python 3.12 or later. Stage the intended changes first, run **python work/options_fileindex.py**, then stage the [updated index](FILEINDEX.md). Run **python work/options_fileindex.py --check** before committing. Update this status page only when evidence changes. Keep private logs and data out of Git.
