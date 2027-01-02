# OPTIONS file index

## 2027-01-02 | Documentation checkpoint

[Start](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/START-HERE.md) · [Architecture](docs/fable/PLAN.md) · [Gaps](FINISHED-AND-REMAINING.md) · [Recovery](GEX-OFFLINE.md) · [ORB](../../../../2026-12-13/continue-my-existing-trade-vision-project/work/trade-vision-integration/docs/fable/CONTEXT.md) · [Trace](../../../../2026-12-27/re/outputs/GEX-Requirement-Trace.csv) · [Receipts](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Project-audit.zip)

**Index key** O = this root. T = Trade Vision integration root. Paths in the audit files start at Documents/Codex. Join on path and digest. The older generated table below is a historical snapshot.

| Area | File and line | Input → output | Main constraint |
|---|---|---|---|
| Contract | O backend/phase1_master.py 183, 269, 328 | dated CSV → cash catalog → policy binding | No implied open session or OI scale. |
| Provider | O backend/gex_provider.py 168, 228–255, 357, 414 | approved transport → validated options and Full messages | MCX commodity_chain, NSE options, BSE/index common rows. |
| Selection | O backend/gex-dhan.ts 404, 437, 559, 582, 622 | catalog + selection → dated publisher | Unique match. LastTradeWindow holds updates only. |
| Handoff | O scripts/gex-follow.mts 21, 42 and gex-session.mts 20, 157 | binding + policy → atomic current.gex | Revoke on invalid selection. |
| Reader | O backend/orb20.py 652, 750, 777, 1241, 1290 | books + publication → chart | Identity, TTL, epoch, revision and policy. |
| Pricing | O backend/gex.ts 74, 93, 169, 177, 335, 441, 490 | inputs → Greeks, signed and gross curves | Match model to underlying. |
| Market evidence | O backend/gex-mcx.ts 181, 266, 348, 376, 419 | prints, ladders, final OI → checks | Independent sources. Estimates stay labelled. |
| Costs | O backend/gex-paper.ts 42, 104 | dated tariff + ladder → estimate or comparison | Contract notes pending. |
| Factors | O backend/gex-study.ts 31, 90 | matched frames → 5-factor score | Model score, no calibrated probability. |
| Chart | O src/app/gex-native.ts 27, 262, 308, 337, 1652, 1681, 1794, 1848 | book + chain → overlays, gates, expiry guide | Quote-only limits apply. |
| Desk | O src/app/gex-desk.ts 473 and gex-cockpit-model.ts 35, 432 | pressure, depth, gates → display | Replay evidence separate. |
| Research | O src/app/gex-one.ts 42–83, 129, 172 | samples → levels, clock and history | Restored rows cannot confirm live crossings. |
| ORB | T apps/api/app/dhan_data.py 120, 525, 563, 774 | calendar, option rows → research data | TV calendar and lot assumption differ. |
| Tape | T apps/api/app/dhan_feed.py 41 and apps/web/src/components/orb-integration/dhanFlowModel.ts 298, 323 | Full packet → estimated signed quantity | No venue aggressor field. |

See functions.csv for each definition, sources.csv for dependencies and reviewed ranges, orb-handlers.csv for current line numbers. Call-name matches are review leads. A missing static caller cannot exclude callbacks, dynamic registration, CLI use or external callers.

---

Earlier entries below retain their original dates and evidence limits. Use the checkpoint above for current status.


## P0 offline recheck · 30 December 2026 IST · partial

Base d8ee6e9 matched public main. Both static entries remained index-FNDTHvqo.js. Fresh index-CAzQ1His.js matched all 78 files of the isolated candidate. No runtime change. See the local P0-offline-evidence.zip in the 2026-12-30 continuation outputs.

The native chart uses src/app/dhan-source.ts and src/app/gex-native.ts for the ORB mount, strike controls, profile, historical layers and quote-only gate. backend/gex-mcx.ts owns paired fitting, interval checks and dated records. backend/orb20.py checks the selected pair. backend/phase26_server.py serves ring health only when mounted. The external study is independent of both static roots.

## GOLD study update · index-Co5o5iTY.js

`backend/gex-mcx.ts` validates same-contract interval counters, paired fits and optional quote sizes. `backend/gex-study.ts` accepts separately inverted ATM leg IVs for the existing five-factor score. `src/app/gex-native.ts` connects fresh receipts to chart studies. `src/app/dhan-source.ts` anchors the opening range to completed bars. See `tests/gex-mcx.test.mts` and `docs/fable/PLAN.md` for tests and limits.

## One Chart study tabs

`src/app/gex-cockpit.ts` routes chart study names and retains isolated offline views. `src/app/gex-native.ts` owns the active chart book, options, expiry and clock. `src/app/gex-cockpit-model.ts` validates study messages, computes visible depth and compares individual expiry scores. `src/app/dhan-source.ts` supplies dated session candles independently of last-trade freshness. See `docs/fable/PLAN.md` for verification limits and recovery evidence.

## ORB workspace in One chart · 30 December 2026 IST

- [Replay workspace](src/app/gex-cockpit.ts) and [layout](src/app/gex-edge.css) embed the full 18108 ORB page on 63863 raw replay. Full chart and Restore panels preserve the same chart document across replay seeks. The original premium renderer remains available outside the dock.
- [Chart host](backend/orb20.py) and [policy tests](backend/test_orb20.py) restrict embedding to the exact loopback parent. [Dhan source](src/app/dhan-source.ts) and [candle header](src/app/orb-candles.ts) start the native chart with closed OHLCV when matching depth is absent. [Verification and limits](FINISHED-AND-REMAINING.md) distinguish replay evidence from the chart feed.

## GOLD continuity checks - 29 December 2026 IST

- [Chart host](backend/orb20.py) and [recovery tests](backend/test_orb20.py) cover sparse depth, overlapping cursors, same-receipt ladder edits, ambiguous volume and retention limits. Local /source reports retained and recovered counts, quarantined receipts and reasons for gaps.
- [History](src/app/dhan-history.ts) and [chart source](src/app/dhan-source.ts) enforce the same window and present the final depth at each millisecond. [MCX fit](backend/gex-mcx.ts), [white chart](src/app/gex-native.ts) and [research explanation](src/app/gex-cockpit.ts) share the parity rule. [MCX tests](tests/gex-mcx.test.mts) and [recovery tests](tests/gex-dhan.test.mts) cover the browser side.
- Local evidence under 2026-12-27/re/work/p0f8 uses the continuity- prefix. See compare.log, monitor.log, fit.png, check.log, seek.log, soak.log, before.zip, assets.json, changes.patch and hashes.json with that prefix. The previous live browser window is preserved separately in continuity-prior-window.json.

## White chart · Indian market adaptation · 29 December 2026

- `backend/orb20.py` and `backend/test_orb20.py` validate the rolling depth window, recover skipped chart observations and expose bounded WebSocket backfill.
- `src/app/dhan-history.ts` and `src/app/dhan-source.ts` validate the recovery suffix and feed the original chart. `src/app/liquidity-signals.ts` computes observed OI contraction and the held-touch estimate.
- `src/app/dhan-analytics.ts`, `src/app/dhan-evidence.ts`, `src/shared/footprint.ts`, `src/app/traded.ts` and `src/app/hub.ts` carry reported quantities and profile updates. `src/app/absorption.ts`, `src/app/toolbar.ts`, `src/app/store.ts`, `src/app/source.ts` and `src/app/panes/heat-pane.ts` handle overlay controls and evidence labels.
- `src/app/gex-native.ts`, `tests/gex-mcx.test.mts` and `tests/gex-dhan.test.mts` include the missing-market guard and regression cases.

**1,781 indexed files** · [Progress and remaining work](FINISHED-AND-REMAINING.md) · [Integration plan](docs/fable/PLAN.md) · [Windows setup](INDIA.md)

Each file path opens its repository file. Use the contents below or search for a filename. Details identify the role, a sample test or selected symbols. The inventory includes local changes since the [earlier application snapshot](https://github.com/onlyvictus-bit/OPTIONS/tree/e7c975105e2a2cdd42289428c22dc8eca6866da1).

Sizes are Git blob bytes. IDs are the first 12 characters of the Git blob hash. The index omits its own size and hash to avoid a circular dependency. File presence alone does not prove runtime coverage.

**Phase 3 offline hardening is paused.** [Verified results](FINISHED-AND-REMAINING.md#current-build-and-decision) · [Current architecture](docs/architecture.md#india-offline-architecture) · [Deferred work](FINISHED-AND-REMAINING.md#deferred-phase-3-work)

The local checkpoint recorded 303 passing regression checks and two archive runs with one million trades each. The 1/4/8-pane tests on one chart missed the rendering target. Independent charts and full-depth reconstruction remain open.

## Start here

**[Offline GEX sessions](GEX-OFFLINE.md)** · [Build order and release tests](GEX-HYBRID-REVIEW.md#build-order-and-release-tests). First verify that spot, futures, CE/PE quotes and open interest belong to the same underlying and were available at the replay time.

| Task | File |
|---|---|
| Calculate an offline GEX session | [scripts/gex-session.mts](scripts/gex-session.mts) |
| Inspect the chart dialog | [src/app/gex-panel.ts](src/app/gex-panel.ts) |
| Review the GEX and ORB plan | [GEX-HYBRID-REVIEW.md](GEX-HYBRID-REVIEW.md) |
| Review the offline architecture | [docs/architecture.md](docs/architecture.md) |
| Verify three original chart routes | [backend/phase3_check.py](backend/phase3_check.py) |
| Check mixed CE, PE and futures | [backend/test_phase31_instruments.py](backend/test_phase31_instruments.py) |
| Trace sequence and Parquet validation | [backend/phase3_store.py](backend/phase3_store.py) |
| Reproduce boundary cases | [backend/test_phase3_contract.py](backend/test_phase3_contract.py) |
| Trace the typed worker | [src/app/browser/phase26-feed.ts](src/app/browser/phase26-feed.ts) |
| Inspect the subscription supervisor | [backend/phase2/phase3-adapters.ts](backend/phase2/phase3-adapters.ts) |
| Install and run | [INDIA.md](INDIA.md) |
| Windows commands | [India.ps1](India.ps1) |
| Start the synthetic server | [backend/phase26_server.py](backend/phase26_server.py) |
| Trace the browser adapter | [src/app/dhan-source.ts](src/app/dhan-source.ts) |
| Inspect storage | [backend/phase24_store.py](backend/phase24_store.py) |
| Inspect Rust book analytics | [backend/hyperliquid-market-depth-analyzer/crates/analytics/src/lib.rs](backend/hyperliquid-market-depth-analyzer/crates/analytics/src/lib.rs) |
| Check legacy replay | [backend/phase26_check.py](backend/phase26_check.py) |

## Contents

| Section | Files | Bytes |
|---|---:|---:|
| [.github](#github) | 1 | 4,354 |
| [DepthLens](#depthlens) | 68 | 1,547,782 |
| [Recorder copy](#recorder-copy) | 5 | 15,514 |
| [Root](#root) | 20 | 539,172 |
| [Rust core](#rust-core) | 13 | 80,215 |
| [backend](#backend) | 72 | 662,493 |
| [crates](#crates) | 5 | 33,079 |
| [dhan](#dhan) | 3 | 7,828 |
| [docs](#docs) | 46 | 12,966,318 |
| [examples](#examples) | 3 | 11,005 |
| [scripts](#scripts) | 33 | 237,661 |
| [src/adapters](#srcadapters) | 27 | 410,334 |
| [src/analytics](#srcanalytics) | 1 | 143 |
| [src/app](#srcapp) | 738 | 25,110,612 |
| [src/core](#srccore) | 29 | 217,490 |
| [src/domain](#srcdomain) | 3 | 34,272 |
| [src/server](#srcserver) | 67 | 1,382,417 |
| [src/shared](#srcshared) | 49 | 919,197 |
| [tests](#tests) | 597 | 9,706,887 |
| [work](#work) | 1 | 10,310 |

[Regenerate and verify this index](FINISHED-AND-REMAINING.md#maintenance)

## .github

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [.github/workflows/pages.yml.disabled](.github/workflows/pages.yml.disabled) | Inactive upstream Pages workflow | 4,354 | e1f950558b65 |

[Contents](#contents)

## DepthLens

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [backend/hyperliquid-market-depth-analyzer/.dockerignore](backend/hyperliquid-market-depth-analyzer/.dockerignore) | File · .dockerignore | 214 | ca3a918b2365 |
| [backend/hyperliquid-market-depth-analyzer/.gitignore](backend/hyperliquid-market-depth-analyzer/.gitignore) | Git exclusions | 827 | 262611f6b1d0 |
| [backend/hyperliquid-market-depth-analyzer/CHANGELOG.md](backend/hyperliquid-market-depth-analyzer/CHANGELOG.md) | Changelog | 269 | 1260f90f043e |
| [backend/hyperliquid-market-depth-analyzer/CODE_OF_CONDUCT.md](backend/hyperliquid-market-depth-analyzer/CODE_OF_CONDUCT.md) | Contributor Covenant Code of Conduct | 5,502 | 8db0e050c7f0 |
| [backend/hyperliquid-market-depth-analyzer/CONTRIBUTING.md](backend/hyperliquid-market-depth-analyzer/CONTRIBUTING.md) | Contributing | 1,078 | 4c2b15bfef52 |
| [backend/hyperliquid-market-depth-analyzer/Cargo.lock](backend/hyperliquid-market-depth-analyzer/Cargo.lock) | Pinned Rust dependency resolution | 79,239 | 8aa23e446f4f |
| [backend/hyperliquid-market-depth-analyzer/Cargo.toml](backend/hyperliquid-market-depth-analyzer/Cargo.toml) | TOML · Cargo | 164 | 7c3b639fb78f |
| [backend/hyperliquid-market-depth-analyzer/DHAN.md](backend/hyperliquid-market-depth-analyzer/DHAN.md) | DepthLens offline Dhan replay | 2,156 | 4dfd720ab0f5 |
| [backend/hyperliquid-market-depth-analyzer/LICENSE](backend/hyperliquid-market-depth-analyzer/LICENSE) | License terms and attribution | 1,066 | a98acdcd1879 |
| [backend/hyperliquid-market-depth-analyzer/README.md](backend/hyperliquid-market-depth-analyzer/README.md) | DepthLens | 10,027 | a9b3957f8896 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/.gitignore](backend/hyperliquid-market-depth-analyzer/apps/web/.gitignore) | Git exclusions | 480 | 5ef6a5207802 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/eslint.config.mjs](backend/hyperliquid-market-depth-analyzer/apps/web/eslint.config.mjs) | MJS · eslint.config | 675 | 8c2a63d91b3d |
| [backend/hyperliquid-market-depth-analyzer/apps/web/next.config.ts](backend/hyperliquid-market-depth-analyzer/apps/web/next.config.ts) | TS · next.config | 342 | 511a47061a94 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/package.json](backend/hyperliquid-market-depth-analyzer/apps/web/package.json) | JSON keys · name, version, private, scripts | 941 | 48cce773996e |
| [backend/hyperliquid-market-depth-analyzer/apps/web/playwright.config.ts](backend/hyperliquid-market-depth-analyzer/apps/web/playwright.config.ts) | TS · playwright.config | 419 | 6ed678b0a033 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/app/\[section\]/page.tsx](backend/hyperliquid-market-depth-analyzer/apps/web/src/app/%5Bsection%5D/page.tsx) | Symbols · SectionPage | 546 | 482d98ad3649 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/app/dhan/page.tsx](backend/hyperliquid-market-depth-analyzer/apps/web/src/app/dhan/page.tsx) | Symbols · DhanReplay | 4,356 | cae3540d526d |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/app/dhan/replay.module.css](backend/hyperliquid-market-depth-analyzer/apps/web/src/app/dhan/replay.module.css) | CSS · replay.module | 828 | dfbe540a3466 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/app/globals.css](backend/hyperliquid-market-depth-analyzer/apps/web/src/app/globals.css) | CSS · globals | 46,958 | 0e0a273f8c8a |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/app/icon.svg](backend/hyperliquid-market-depth-analyzer/apps/web/src/app/icon.svg) | Asset · icon | 287 | da577ba053c6 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/app/layout.tsx](backend/hyperliquid-market-depth-analyzer/apps/web/src/app/layout.tsx) | Symbols · metadata, RootLayout | 602 | c3f0a7c57d75 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/app/page.tsx](backend/hyperliquid-market-depth-analyzer/apps/web/src/app/page.tsx) | Symbols · Home | 306 | c94d4b9b0138 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/components/providers.tsx](backend/hyperliquid-market-depth-analyzer/apps/web/src/components/providers.tsx) | Symbols · Providers | 483 | d09a57793315 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/components/terminal.tsx](backend/hyperliquid-market-depth-analyzer/apps/web/src/components/terminal.tsx) | Symbols · Terminal | 110,804 | 1c018c527f16 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/lib/format.test.ts](backend/hyperliquid-market-depth-analyzer/apps/web/src/lib/format.test.ts) | TS · format.test | 686 | 159b3655cd1e |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/lib/format.ts](backend/hyperliquid-market-depth-analyzer/apps/web/src/lib/format.ts) | Symbols · fmt, money, stamp | 841 | 988adb50d125 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/lib/orderbook-utils.test.ts](backend/hyperliquid-market-depth-analyzer/apps/web/src/lib/orderbook-utils.test.ts) | TS · orderbook utils.test | 3,719 | 92742ac43bf6 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/lib/orderbook-utils.ts](backend/hyperliquid-market-depth-analyzer/apps/web/src/lib/orderbook-utils.ts) | Symbols · OrderBookLevel, OrderBookMetrics, OrderBookSnapshot, LadderMode | 9,132 | 7af728f2889c |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/lib/replay-utils.test.ts](backend/hyperliquid-market-depth-analyzer/apps/web/src/lib/replay-utils.test.ts) | TS · replay utils.test | 1,618 | 6ca5019b1b17 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/src/lib/replay-utils.ts](backend/hyperliquid-market-depth-analyzer/apps/web/src/lib/replay-utils.ts) | Symbols · ReplayPoint, ObservationGap, ReplayBookmark, ReplayStateExport | 2,633 | 94305fb177a5 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/tests/e2e/workspace.spec.ts](backend/hyperliquid-market-depth-analyzer/apps/web/tests/e2e/workspace.spec.ts) | TS · workspace.spec | 1,193 | 99123d20401a |
| [backend/hyperliquid-market-depth-analyzer/apps/web/tsconfig.json](backend/hyperliquid-market-depth-analyzer/apps/web/tsconfig.json) | JSON keys · compilerOptions, include, exclude | 670 | cf9c65d3e067 |
| [backend/hyperliquid-market-depth-analyzer/apps/web/vitest.config.mts](backend/hyperliquid-market-depth-analyzer/apps/web/vitest.config.mts) | MTS · vitest.config | 145 | ca9f31e45ab0 |
| [backend/hyperliquid-market-depth-analyzer/compose.yaml](backend/hyperliquid-market-depth-analyzer/compose.yaml) | YAML · compose | 689 | f013b7f066dd |
| [backend/hyperliquid-market-depth-analyzer/crates/analytics/Cargo.toml](backend/hyperliquid-market-depth-analyzer/crates/analytics/Cargo.toml) | TOML · Cargo | 264 | ea0faa6e2366 |
| [backend/hyperliquid-market-depth-analyzer/crates/analytics/src/bin/dhan.rs](backend/hyperliquid-market-depth-analyzer/crates/analytics/src/bin/dhan.rs) | RS · dhan | 1,157 | 389f26caddf5 |
| [backend/hyperliquid-market-depth-analyzer/crates/analytics/src/lib.rs](backend/hyperliquid-market-depth-analyzer/crates/analytics/src/lib.rs) | Symbols · Level, Book, Metrics, DepthBand | 18,383 | ff0dd29c3404 |
| [backend/hyperliquid-market-depth-analyzer/crates/api/Cargo.toml](backend/hyperliquid-market-depth-analyzer/crates/api/Cargo.toml) | TOML · Cargo | 640 | ad8cb05867b6 |
| [backend/hyperliquid-market-depth-analyzer/crates/api/src/costs.rs](backend/hyperliquid-market-depth-analyzer/crates/api/src/costs.rs) | Symbols · CostSchedule | 3,046 | 92f84701d1ee |
| [backend/hyperliquid-market-depth-analyzer/crates/api/src/main.rs](backend/hyperliquid-market-depth-analyzer/crates/api/src/main.rs) | RS · main | 46,027 | 933812573fa3 |
| [backend/hyperliquid-market-depth-analyzer/crates/fixtures/synthetic-eq-v1.parquet](backend/hyperliquid-market-depth-analyzer/crates/fixtures/synthetic-eq-v1.parquet) | Generated synthetic equity fixture, 60 observations | 4,525 | 78195beb6fd1 |
| [backend/hyperliquid-market-depth-analyzer/crates/ingestion/Cargo.toml](backend/hyperliquid-market-depth-analyzer/crates/ingestion/Cargo.toml) | TOML · Cargo | 457 | de21267762bf |
| [backend/hyperliquid-market-depth-analyzer/crates/ingestion/src/main.rs](backend/hyperliquid-market-depth-analyzer/crates/ingestion/src/main.rs) | RS · main | 13,863 | bc74883877aa |
| [backend/hyperliquid-market-depth-analyzer/crates/schema_gate.rs](backend/hyperliquid-market-depth-analyzer/crates/schema_gate.rs) | Symbols · validate | 2,169 | 092e339d3be7 |
| [backend/hyperliquid-market-depth-analyzer/dhan_import.py](backend/hyperliquid-market-depth-analyzer/dhan_import.py) | Convert one offline Dhan instrument to DepthLens research data. No network. | 2,416 | 044e39f405f8 |
| [backend/hyperliquid-market-depth-analyzer/docs/analytics.md](backend/hyperliquid-market-depth-analyzer/docs/analytics.md) | Analytics methodology | 2,289 | a255152ff7c9 |
| [backend/hyperliquid-market-depth-analyzer/docs/architecture.md](backend/hyperliquid-market-depth-analyzer/docs/architecture.md) | Architecture | 1,169 | dbc2c9bca0c3 |
| [backend/hyperliquid-market-depth-analyzer/docs/data-model.md](backend/hyperliquid-market-depth-analyzer/docs/data-model.md) | Data model | 1,868 | 1c378b5408f7 |
| [backend/hyperliquid-market-depth-analyzer/docs/dataset.md](backend/hyperliquid-market-depth-analyzer/docs/dataset.md) | Dataset acquisition | 2,598 | a5f3dce7b433 |
| [backend/hyperliquid-market-depth-analyzer/docs/deployment.md](backend/hyperliquid-market-depth-analyzer/docs/deployment.md) | Deployment | 927 | 55bef4d8c519 |
| [backend/hyperliquid-market-depth-analyzer/docs/implementation-status.md](backend/hyperliquid-market-depth-analyzer/docs/implementation-status.md) | Implementation status | 4,020 | 65c4c858e627 |
| [backend/hyperliquid-market-depth-analyzer/docs/performance.md](backend/hyperliquid-market-depth-analyzer/docs/performance.md) | Performance characteristics | 798 | 5deef3c8067a |
| [backend/hyperliquid-market-depth-analyzer/docs/screenshots/compare.png](backend/hyperliquid-market-depth-analyzer/docs/screenshots/compare.png) | Asset · compare | 144,322 | c67748e0a46c |
| [backend/hyperliquid-market-depth-analyzer/docs/screenshots/heatmap.png](backend/hyperliquid-market-depth-analyzer/docs/screenshots/heatmap.png) | Asset · heatmap | 139,491 | 865227ce2b67 |
| [backend/hyperliquid-market-depth-analyzer/docs/screenshots/intelligence.png](backend/hyperliquid-market-depth-analyzer/docs/screenshots/intelligence.png) | Asset · intelligence | 114,180 | 6c90c9e5a2e9 |
| [backend/hyperliquid-market-depth-analyzer/docs/screenshots/orderbook.png](backend/hyperliquid-market-depth-analyzer/docs/screenshots/orderbook.png) | Asset · orderbook | 159,271 | 2ffdc0f55be9 |
| [backend/hyperliquid-market-depth-analyzer/docs/screenshots/overview.png](backend/hyperliquid-market-depth-analyzer/docs/screenshots/overview.png) | Asset · overview | 151,042 | 5aed0ca5d0d8 |
| [backend/hyperliquid-market-depth-analyzer/docs/screenshots/replay.png](backend/hyperliquid-market-depth-analyzer/docs/screenshots/replay.png) | Asset · replay | 132,024 | 92a4a23c0ca7 |
| [backend/hyperliquid-market-depth-analyzer/docs/screenshots/simulator.png](backend/hyperliquid-market-depth-analyzer/docs/screenshots/simulator.png) | Asset · simulator | 123,693 | 26c20734870d |
| [backend/hyperliquid-market-depth-analyzer/docs/slippage-methodology.md](backend/hyperliquid-market-depth-analyzer/docs/slippage-methodology.md) | Slippage methodology | 1,628 | 4adbe90ee377 |
| [backend/hyperliquid-market-depth-analyzer/docs/visualization.md](backend/hyperliquid-market-depth-analyzer/docs/visualization.md) | Visualization | 719 | 76def4ab02c8 |
| [backend/hyperliquid-market-depth-analyzer/infra/Dockerfile.api](backend/hyperliquid-market-depth-analyzer/infra/Dockerfile.api) | API · Dockerfile | 444 | d4e8dedf954d |
| [backend/hyperliquid-market-depth-analyzer/infra/Dockerfile.web](backend/hyperliquid-market-depth-analyzer/infra/Dockerfile.web) | WEB · Dockerfile | 577 | af9f16138ccb |
| [backend/hyperliquid-market-depth-analyzer/package.json](backend/hyperliquid-market-depth-analyzer/package.json) | JSON keys · name, private, packageManager, scripts | 1,260 | 0784978ffee0 |
| [backend/hyperliquid-market-depth-analyzer/pnpm-lock.yaml](backend/hyperliquid-market-depth-analyzer/pnpm-lock.yaml) | Pinned DepthLens workspace dependencies | 177,334 | 04cc5302d6dd |
| [backend/hyperliquid-market-depth-analyzer/pnpm-workspace.yaml](backend/hyperliquid-market-depth-analyzer/pnpm-workspace.yaml) | YAML · pnpm workspace | 36 | 286cf7f5643d |
| [backend/hyperliquid-market-depth-analyzer/verify_dhan.py](backend/hyperliquid-market-depth-analyzer/verify_dhan.py) | Compare all levels in one or more synthetic Parquet exports to DepthLens output. | 1,671 | 9b18fbec5466 |
| [backend/hyperliquid-market-depth-analyzer/verify_dhan_ui.py](backend/hyperliquid-market-depth-analyzer/verify_dhan_ui.py) | Start the built Next app briefly and compare the rendered ladder with a synthetic Parquet file. | 3,579 | 85b33c120336 |

[Contents](#contents)

## Recorder copy

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [backend/recorder/__init__.py](backend/recorder/__init__.py) | PY · init | 0 | e69de29bb2d1 |
| [backend/recorder/app/__init__.py](backend/recorder/app/__init__.py) | PY · init | 0 | e69de29bb2d1 |
| [backend/recorder/app/dhan_daily.py](backend/recorder/app/dhan_daily.py) | Private one-instrument, one-IST-day source journal. One writer, indexed readers. | 8,319 | 4510f0d3938d |
| [backend/recorder/app/dhan_depth.py](backend/recorder/app/dhan_depth.py) | Dhan FullDepth binary decoder. | 5,729 | 6ce717a0740b |
| [backend/recorder/app/dhan_feed.py](backend/recorder/app/dhan_feed.py) | Offline 5-level Full packet decoder extracted from the isolated recorder | 1,466 | 19b16723019f |

[Contents](#contents)

## Root

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [.env.example](.env.example) | EXAMPLE · .env | 555 | 598a1d5bb6e5 |
| [.gitignore](.gitignore) | Git exclusions | 682 | 5c1f0281a7ad |
| [AGENTS.md](AGENTS.md) | LiquidityMapperFast agent instructions | 328,486 | 5aa98323b8bf |
| [FILEINDEX.md](FILEINDEX.md) | This generated inventory | — | — |
| [FINISHED-AND-REMAINING.md](FINISHED-AND-REMAINING.md) | OPTIONS — finished work and remaining tasks | 41,726 | 99a58c6f6e93 |
| [GEX-HYBRID-REVIEW.md](GEX-HYBRID-REVIEW.md) | GEX and ORB integration review, numerical failures, chart design and build acceptance tests | 28,579 | 7508515d74bf |
| [GEX-OFFLINE.md](GEX-OFFLINE.md) | Indian GEX &#124; Offline foundation | 36,075 | 55920299a7ec |
| [INDIA.md](INDIA.md) | Dependencies, install steps and offline replay URLs | 4,609 | d3fb8e15bf86 |
| [India.ps1](India.ps1) | Windows setup, verify, test, run, depthlens and research commands | 3,409 | 4e56ac135765 |
| [LICENSE](LICENSE) | License terms and attribution | 1,112 | f61160539c2a |
| [README.md](README.md) | OPTIONS - India quick start | 48,383 | 4a45a16f47d0 |
| [build-dhan.mts](build-dhan.mts) | MTS · build dhan | 416 | 0471eee1ceec |
| [package-lock.json](package-lock.json) | Pinned npm dependency resolution | 34,762 | 8cc39083a3be |
| [package.json](package.json) | JSON keys · name, version, private, license | 3,060 | bf185c9e5513 |
| [tsconfig.json](tsconfig.json) | JSON keys · compilerOptions, include, exclude | 338 | 11a2a6c7cb0c |
| [tsconfig.lib.json](tsconfig.lib.json) | JSON keys · compilerOptions, files | 558 | bc5ad5e45de0 |
| [tsconfig.node.json](tsconfig.node.json) | JSON keys · compilerOptions, include | 573 | 938a35bdf993 |
| [tsconfig.tools.json](tsconfig.tools.json) | JSON keys · compilerOptions, include, exclude | 660 | 4da14aa17a97 |
| [vite.config.mts](vite.config.mts) | MTS · vite.config | 3,981 | 168d29907225 |
| [vite.plus.config.mts](vite.plus.config.mts) | MTS · vite.plus.config | 1,208 | 93a4ceee3df0 |

[Contents](#contents)

## Rust core

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [backend/phase2/Cargo.lock](backend/phase2/Cargo.lock) | Pinned Rust dependency resolution | 13,986 | bb6e715fe90d |
| [backend/phase2/Cargo.toml](backend/phase2/Cargo.toml) | TOML · Cargo | 56 | 9a3bbfaf939f |
| [backend/phase2/contract-v2.ts](backend/phase2/contract-v2.ts) | Symbols · Unit, Scope, NullInt, Revision | 5,999 | 3f00a2eea140 |
| [backend/phase2/crates/of-core/Cargo.toml](backend/phase2/crates/of-core/Cargo.toml) | TOML · Cargo | 436 | e0e6acdae608 |
| [backend/phase2/crates/of-core/examples/parity.rs](backend/phase2/crates/of-core/examples/parity.rs) | RS · parity | 1,136 | 2505b911df43 |
| [backend/phase2/crates/of-core/examples/phase25.rs](backend/phase2/crates/of-core/examples/phase25.rs) | RS · phase25 | 2,784 | 8889350f3096 |
| [backend/phase2/crates/of-core/examples/phase3.rs](backend/phase2/crates/of-core/examples/phase3.rs) | RS · phase3 | 5,971 | d4efdead9685 |
| [backend/phase2/crates/of-core/src/contract.rs](backend/phase2/crates/of-core/src/contract.rs) | Symbols · Instrument, Level, Order, Session | 25,979 | cdd13cae316b |
| [backend/phase2/crates/of-core/src/lib.rs](backend/phase2/crates/of-core/src/lib.rs) | Symbols · Tick, WirePrice, Retention, DecodedLevel | 10,457 | 1d0d91042467 |
| [backend/phase2/crates/of-core/src/main.rs](backend/phase2/crates/of-core/src/main.rs) | RS · main | 1,112 | 87e203a45e85 |
| [backend/phase2/crates/of-core/tests/acceptance.rs](backend/phase2/crates/of-core/tests/acceptance.rs) | RS · acceptance | 5,227 | 8240bdef9603 |
| [backend/phase2/crates/of-core/tests/corpus/v1.json](backend/phase2/crates/of-core/tests/corpus/v1.json) | JSON keys · book, level, tick, ordinal | 218 | c740fa0a367e |
| [backend/phase2/phase3-adapters.ts](backend/phase2/phase3-adapters.ts) | Symbols · Recovery, Request, AdapterCapabilities, Sequenced | 6,854 | 081cb45f4e2a |

[Contents](#contents)

## backend

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [backend/gex-dhan.ts](backend/gex-dhan.ts) | Symbols · decodeMarket, subscriptions, RelayBooks, chainQuotes | 35,346 | 3d98e0184184 |
| [backend/gex-mcx.ts](backend/gex-mcx.ts) | Symbols · mcxArchive, mcxTopOfBook, contractDirectory, orbCommodity | 17,220 | 0b1f3d7d2733 |
| [backend/gex-paper.ts](backend/gex-paper.ts) | Symbols · PaperRight, PaperOption, PaperCosts, PaperInput | 28,182 | e1e1833fd324 |
| [backend/gex-research.ts](backend/gex-research.ts) | Symbols · ResearchOutcome, ResearchRecord, ResearchSummary, summarizeResearch | 6,767 | 8cc5fe0dba98 |
| [backend/gex-session.ts](backend/gex-session.ts) | Symbols · Frame, Universe, validOptionSpread, synchronizedDepth | 21,928 | b911e5d72aac |
| [backend/gex-study.ts](backend/gex-study.ts) | Symbols · ReferenceInputs, referenceScore, GammaGexOption, GammaGexFrame | 12,526 | b807a3d8cddf |
| [backend/gex.ts](backend/gex.ts) | Symbols · Contract, Chain, OptionGreeks, priceOption | 24,846 | 6e05170ebcba |
| [backend/orb20.py](backend/orb20.py) | Optional ORB snapshot and history bridge for an external local service | 28,141 | 7ea48ee22823 |
| [backend/phase1_batch.py](backend/phase1_batch.py) | Group commit for bursts already in memory. Acknowledge only after durable commit. | 1,628 | 2b1f69d94fc2 |
| [backend/phase1_binary.py](backend/phase1_binary.py) | Offline frames to DepthLens Book input. One instance per subscription epoch. | 5,894 | 02beffba6a4d |
| [backend/phase1_capture.py](backend/phase1_capture.py) | Phase 1 passive ORB sampler. No provider socket, credentials, selection or control calls. | 15,455 | 17a988a8dd27 |
| [backend/phase1_chart_server.py](backend/phase1_chart_server.py) | Read-only original LiquidityMapperFast host for sealed offline depth captures. | 5,422 | d081add0a106 |
| [backend/phase1_depth_index.py](backend/phase1_depth_index.py) | Derived DepthLens-style DuckDB time/ordinal lookup over sealed raw Parquet. | 12,130 | 1a2c70b3b6dc |
| [backend/phase1_index_instruments.py](backend/phase1_index_instruments.py) | Optional instrument.json for a sealed archive. CLI creates offline fixtures only. | 5,440 | f4905da92661 |
| [backend/phase1_master.py](backend/phase1_master.py) | Phase 1. Explicit offline Dhan detailed master import and dated IST sessions. | 11,230 | 7b8443a7fedb |
| [backend/phase1_packets.py](backend/phase1_packets.py) | Strict offline boundary for the copied Dhan FullDepth parser. No socket access. | 1,784 | a19f181cc010 |
| [backend/phase1_provision.py](backend/phase1_provision.py) | Publish local reference pairs once per IST day, with no network or credential access. | 9,521 | 6ddfd88d88f8 |
| [backend/phase1_raw.py](backend/phase1_raw.py) | Offline binary depth journal. No broker, HTTP or credential paths. | 19,894 | b632ae31f5d5 |
| [backend/phase1_rules.mjs](backend/phase1_rules.mjs) | Headless simulation host for the chart rule interpreter | 6,267 | a27a3dc5622e |
| [backend/phase1_store.py](backend/phase1_store.py) | Sealed sampled journal segments. All event payloads retain their evidence class. | 8,657 | 2ddecda37a8a |
| [backend/phase1_sync.py](backend/phase1_sync.py) | Independent offline OHLC and classified tape. Plot at receipt, never before. | 2,808 | 6646e1e0b347 |
| [backend/phase1_sync_check.py](backend/phase1_sync_check.py) | Synthetic fixtures, independent OHLC and trade inputs. Offline only. | 5,383 | d3902c1d6097 |
| [backend/phase23_adapter.py](backend/phase23_adapter.py) | Single-owner offline Dhan slot. No network, secrets or wall-clock reads. | 14,645 | 869ebaa326bf |
| [backend/phase23_check.py](backend/phase23_check.py) | Original application browser checks over an isolated local-only test service. | 2,344 | bef42c221d4e |
| [backend/phase23_preview.py](backend/phase23_preview.py) | Isolated, credential-free Lane for the original chart. Uses synthetic data only. | 4,566 | beeef06170ed |
| [backend/phase23_slots.py](backend/phase23_slots.py) | Pure offline Dhan subscription planner and lifecycle intents. No token or I/O. | 7,792 | 8a0a84d2e6c7 |
| [backend/phase23_wire.py](backend/phase23_wire.py) | Offline Dhan VenueAdapter. One instance per endpoint and subscription epoch. | 5,926 | 5b4afa4ad53e |
| [backend/phase24_check.py](backend/phase24_check.py) | Replay only on loopback, using the original compiled LiquidityMapperFast UI. | 1,391 | d78b16e6a45b |
| [backend/phase24_codec.py](backend/phase24_codec.py) | Lossless derived book index, version 1. No broker access. | 8,817 | 5166bc0268ce |
| [backend/phase24_journal.py](backend/phase24_journal.py) | Phase 2.4 asynchronous offline source journal for validated Phase 2.3 rows. | 23,132 | 57633fa0f3b8 |
| [backend/phase24_load.py](backend/phase24_load.py) | Offline wall-clock adapter soak and separate accelerated archive benchmark. | 14,741 | f79ff5db6879 |
| [backend/phase24_seek.py](backend/phase24_seek.py) | Full-width seek gate in memory only, without writing a 200-level archive. | 2,007 | bc4a06de48b3 |
| [backend/phase24_store.py](backend/phase24_store.py) | Offline sealed-source projection. No writes to the original capture. | 15,276 | a96b7edf21d2 |
| [backend/phase24_tiers.py](backend/phase24_tiers.py) | Explicit post-close task. Derived views never overwrite or retire the hot stream. | 7,160 | 438c157b8f80 |
| [backend/phase25_alerts.py](backend/phase25_alerts.py) | Bounded, isolated replay of synthetic decisions. Never dispatches alerts. | 5,139 | 0847e3197b60 |
| [backend/phase25_check.py](backend/phase25_check.py) | Offline parity gate for full input and retained replay. No broker endpoints. | 4,963 | b9793e0057c4 |
| [backend/phase25_clock.py](backend/phase25_clock.py) | Single-consumer replay pacing. Controls may run on other threads. | 4,018 | c886bafdd0be |
| [backend/phase25_engine.py](backend/phase25_engine.py) | Isolated offline evaluation. Sealed raw input remains the source of truth. | 8,092 | 3eaa76d21c56 |
| [backend/phase25_order.py](backend/phase25_order.py) | Single-subscription deterministic replay. Never consult the replay machine clock. | 9,848 | ba50c515dc3b |
| [backend/phase25_ring.py](backend/phase25_ring.py) | Bounded per-projection distribution. Cursors refer to published books only. | 7,578 | 3b58e75638bf |
| [backend/phase25_run.py](backend/phase25_run.py) | Build the replay fixture and run the projection and rule engine | 6,673 | 506daaf1c931 |
| [backend/phase25_transport.py](backend/phase25_transport.py) | Offline, single-ring binary WebSocket. One outstanding frame per client. | 8,448 | 2513bf1baa02 |
| [backend/phase26_bench.py](backend/phase26_bench.py) | Measure browser pacing and memory with deterministic depth input | 14,448 | 69771a17b8e8 |
| [backend/phase26_check.py](backend/phase26_check.py) | Browser checks for top-20 parity, seek, midpoint and GIF export | 10,162 | 8a8a67c65f50 |
| [backend/phase26_gpu.py](backend/phase26_gpu.py) | Browser renderer parity, context recovery and isolated sparse upload microbenchmark. | 5,802 | 59d34485af1b |
| [backend/phase26_server.py](backend/phase26_server.py) | Launch the original UI on loopback with synthetic RAM and retained WebSocket feeds | 9,613 | 5001850734ea |
| [backend/phase2_depth.py](backend/phase2_depth.py) | Offline retention policy. Validate the whole side before discarding deeper levels. | 2,432 | 6aa219e4e03f |
| [backend/phase2_preview.py](backend/phase2_preview.py) | Offline original LMF chart. Full display is ephemeral. Disk replay comes from DuckDB. | 6,807 | 24d066ca9861 |
| [backend/phase2_verify.py](backend/phase2_verify.py) | Offline retention regression. No broker or original recorder. All opt-in examples are disposable. | 7,747 | 54f86294bd0f |
| [backend/phase3_check.py](backend/phase3_check.py) | Synthetic-only original chart and temporary Parquet conformance. | 5,244 | 146c588941a1 |
| [backend/phase3_contract.py](backend/phase3_contract.py) | Offline v2 bridge. Native depth sizes are never implicitly shares or lots. | 9,487 | 20bc9e091e93 |
| [backend/phase3_store.py](backend/phase3_store.py) | Offline v2 exchange bundles. No migration or writes to a capture. | 23,815 | 193f55088fb7 |
| [backend/recorded_depth.py](backend/recorded_depth.py) | Read-only historical order books from isolated, single-instrument recorder copies. | 7,244 | f3f98e0971a7 |
| [backend/requirements.txt](backend/requirements.txt) | Pinned Windows Python environment | 425 | 7f8fc5f52910 |
| [backend/test_orb20.py](backend/test_orb20.py) | Symbols · sample, commodity_checks, independent_clocks, shared_reads | 12,203 | f6b1f18ab5e9 |
| [backend/test_phase1_binary.py](backend/test_phase1_binary.py) | CHECK: python -m unittest discover -s work -p test_phase1_binary.py -v | 4,245 | b9780bf46312 |
| [backend/test_phase1_capture.py](backend/test_phase1_capture.py) | Symbols · fixture, Tests | 5,859 | c6a8795439dc |
| [backend/test_phase23_adapter.py](backend/test_phase23_adapter.py) | Symbols · wire, Integration | 7,335 | 4f6766516119 |
| [backend/test_phase23_slots.py](backend/test_phase23_slots.py) | Synthetic policy tests. No external connection is made. | 5,983 | 5d56d3575c90 |
| [backend/test_phase23_wire.py](backend/test_phase23_wire.py) | Independent byte layouts and expected values, all synthetic, no sockets. | 5,500 | df2226498364 |
| [backend/test_phase24_codec.py](backend/test_phase24_codec.py) | CHECK: python -B -m unittest discover -s work -p test_phase24_codec.py -v | 6,960 | 3bbab8bceb18 |
| [backend/test_phase24_hardening.py](backend/test_phase24_hardening.py) | Offline regression cases. Only synthetic temporary folders are writable. | 8,701 | 247f2d7d0946 |
| [backend/test_phase24_journal.py](backend/test_phase24_journal.py) | Faults only on synthetic temporary archives. | 5,831 | 07ff2bf57ea9 |
| [backend/test_phase24_store.py](backend/test_phase24_store.py) | Cold-store parity and failure gates. All inputs are disposable fixtures. | 7,293 | e88f7a335d69 |
| [backend/test_phase25_alerts.py](backend/test_phase25_alerts.py) | Symbols · event, ReplayAlerts | 2,519 | bbc820e351a4 |
| [backend/test_phase25_clock.py](backend/test_phase25_clock.py) | Symbols · book, ClockTest | 2,506 | 21c42449b23e |
| [backend/test_phase25_engine.py](backend/test_phase25_engine.py) | Independent regression fixtures for retained projections and failure boundaries. | 3,136 | 91e54f0abc01 |
| [backend/test_phase25_order.py](backend/test_phase25_order.py) | Clock invariants on fully synthetic streams. | 3,130 | a2ea6298c4c6 |
| [backend/test_phase25_ring.py](backend/test_phase25_ring.py) | Symbols · book, Join | 4,065 | 5d6ed40cf0bb |
| [backend/test_phase25_transport.py](backend/test_phase25_transport.py) | Symbols · service, Transport | 3,549 | 9f56904c45d7 |
| [backend/test_phase31_instruments.py](backend/test_phase31_instruments.py) | Phase 3.2 dynamic Indian-contract conformance. Synthetic data only. | 8,374 | f67567e31b22 |
| [backend/test_phase3_contract.py](backend/test_phase3_contract.py) | Conformance using generated packets, never live data. Requires the offline phase3 example. | 13,053 | 6ffdeb50d0ce |

[Contents](#contents)

## crates

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [crates/hlm-kernels/.gitignore](crates/hlm-kernels/.gitignore) | Git exclusions | 8 | 2f7896d1d136 |
| [crates/hlm-kernels/Cargo.lock](crates/hlm-kernels/Cargo.lock) | Pinned Rust dependency resolution | 2,982 | 82a40ebae683 |
| [crates/hlm-kernels/Cargo.toml](crates/hlm-kernels/Cargo.toml) | TOML · Cargo | 358 | 79766f760660 |
| [crates/hlm-kernels/rust-toolchain.toml](crates/hlm-kernels/rust-toolchain.toml) | TOML · rust toolchain | 68 | e918eb3dbf9c |
| [crates/hlm-kernels/src/lib.rs](crates/hlm-kernels/src/lib.rs) | Symbols · spread_levels, raster_columns, blur_rows, merge_by_distance | 29,663 | 12bbc3678dd9 |

[Contents](#contents)

## dhan

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [dhan/tsconfig.json](dhan/tsconfig.json) | JSON keys · compilerOptions, include | 285 | f03d10b3e053 |
| [dhan/view.html](dhan/view.html) | HTML · view | 2,643 | ce6510d62bc2 |
| [dhan/view.ts](dhan/view.ts) | TS · view | 4,900 | deb85bb2930b |

[Contents](#contents)

## docs

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [docs/apparent-framerate.md](docs/apparent-framerate.md) | Smoother motion without inventing data | 2,628 | d5a7165594d2 |
| [docs/architecture.md](docs/architecture.md) | Architecture | 22,954 | a96561b6fe86 |
| [docs/coins.md](docs/coins.md) | Coins other than BTC | 7,030 | f809b376ff17 |
| [docs/deployment.md](docs/deployment.md) | Putting it on the web | 16,360 | 511754f1cd30 |
| [docs/fable/PLAN.md](docs/fable/PLAN.md) | OPTIONS integration plan | 41,070 | f061dd9bb330 |
| [docs/guides/img/d1-layouts.png](docs/guides/img/d1-layouts.png) | Asset · d1-layouts | 160,097 | 009f315f0655 |
| [docs/guides/img/d2-layouts-bottom.png](docs/guides/img/d2-layouts-bottom.png) | Asset · d2-layouts-bottom | 174,005 | bbd77665a7ec |
| [docs/guides/img/d3-backup.png](docs/guides/img/d3-backup.png) | Asset · d3-backup | 44,782 | f4719a034797 |
| [docs/guides/img/d4-restore-confirm.png](docs/guides/img/d4-restore-confirm.png) | Asset · d4-restore-confirm | 90,468 | 08a87d5f3769 |
| [docs/guides/img/d5-theme-menu.png](docs/guides/img/d5-theme-menu.png) | Asset · d5-theme-menu | 87,024 | 77e74de24016 |
| [docs/guides/img/d6-theme-start.png](docs/guides/img/d6-theme-start.png) | Asset · d6-theme-start | 43,232 | 22486acb1a5f |
| [docs/guides/img/d7-theme-editor.png](docs/guides/img/d7-theme-editor.png) | Asset · d7-theme-editor | 105,406 | 8eaaa4db5614 |
| [docs/guides/img/d8-theme-whole-page.png](docs/guides/img/d8-theme-whole-page.png) | Asset · d8-theme-whole-page | 1,067,866 | f00e5aea10b2 |
| [docs/guides/img/d9-theme-warning.png](docs/guides/img/d9-theme-warning.png) | Asset · d9-theme-warning | 87,655 | 39d65eed95e2 |
| [docs/guides/img/p1-settings-tools.png](docs/guides/img/p1-settings-tools.png) | Asset · p1-settings-tools | 117,228 | 7194eb493930 |
| [docs/guides/img/p4-theme-editor.png](docs/guides/img/p4-theme-editor.png) | Asset · p4-theme-editor | 184,128 | c986edeaf041 |
| [docs/guides/your-setup.md](docs/guides/your-setup.md) | Make LiquidityMapperFast yours: layouts, backups and your own theme | 9,238 | 96f93153f106 |
| [docs/images/hero.jpg](docs/images/hero.jpg) | Asset · hero | 244,564 | e74ad6d8465d |
| [docs/images/readme/analysis-replay.gif](docs/images/readme/analysis-replay.gif) | Asset · analysis-replay | 826,498 | baea9adcc224 |
| [docs/images/readme/architecture-modes.svg](docs/images/readme/architecture-modes.svg) | Asset · architecture-modes | 16,883 | ee76b8bdb527 |
| [docs/images/readme/base-layer-modules.svg](docs/images/readme/base-layer-modules.svg) | Asset · base-layer-modules | 13,210 | 6e7743b08bab |
| [docs/images/readme/controls-deck.svg](docs/images/readme/controls-deck.svg) | Asset · controls-deck | 28,911 | 8121bce74043 |
| [docs/images/readme/derivatives-levels.gif](docs/images/readme/derivatives-levels.gif) | Asset · derivatives-levels | 809,329 | 34483d285744 |
| [docs/images/readme/header-banner.svg](docs/images/readme/header-banner.svg) | Asset · header-banner | 30,008 | aa2c48d56961 |
| [docs/images/readme/heatmap-mirror.gif](docs/images/readme/heatmap-mirror.gif) | Asset · heatmap-mirror | 1,950,791 | c69fc3be7e41 |
| [docs/images/readme/hero-workbench.png](docs/images/readme/hero-workbench.png) | Asset · hero-workbench | 774,884 | 2eb34ec4e4e2 |
| [docs/images/readme/honest-recording.svg](docs/images/readme/honest-recording.svg) | Asset · honest-recording | 31,985 | 528be9ddbd58 |
| [docs/images/readme/liquidity-tracker.gif](docs/images/readme/liquidity-tracker.gif) | Asset · liquidity-tracker | 931,507 | af360ccc947b |
| [docs/images/readme/markets-coins.svg](docs/images/readme/markets-coins.svg) | Asset · markets-coins | 17,359 | 789a923e7c9f |
| [docs/images/readme/order-flow-execution.gif](docs/images/readme/order-flow-execution.gif) | Asset · order-flow-execution | 1,657,138 | 36c53fe33701 |
| [docs/images/readme/scripts-vm.svg](docs/images/readme/scripts-vm.svg) | Asset · scripts-vm | 21,233 | b672f7a46d01 |
| [docs/images/readme/security-cli-boundary.svg](docs/images/readme/security-cli-boundary.svg) | Asset · security-cli-boundary | 18,828 | a51cf15f1b92 |
| [docs/images/readme/themes-showcase.svg](docs/images/readme/themes-showcase.svg) | Asset · themes-showcase | 35,671 | 72bf62647d32 |
| [docs/languages.md](docs/languages.md) | Languages | 5,541 | 0806adda18c7 |
| [docs/plus.md](docs/plus.md) | Plus | 64,308 | e35e25d38a2b |
| [docs/proposals/design-overhaul/README.md](docs/proposals/design-overhaul/README.md) | LiquidityMapperFast — UI Design Overhaul & Classic '95 Dark Exploration | 6,807 | f97018441772 |
| [docs/proposals/design-overhaul/astra-6.3-review.md](docs/proposals/design-overhaul/astra-6.3-review.md) | Design review — LiquidityMapperFast | 10,607 | a0443206b341 |
| [docs/proposals/design-overhaul/concepts/01-retrofuturist-95-dark.jpg](docs/proposals/design-overhaul/concepts/01-retrofuturist-95-dark.jpg) | Asset · 01-retrofuturist-95-dark | 636,637 | a5c1bdbe9b87 |
| [docs/proposals/design-overhaul/concepts/02-machined-cockpit.jpg](docs/proposals/design-overhaul/concepts/02-machined-cockpit.jpg) | Asset · 02-machined-cockpit | 723,051 | 4fa94ed45808 |
| [docs/proposals/design-overhaul/concepts/03-neoworkstation-hybrid.jpg](docs/proposals/design-overhaul/concepts/03-neoworkstation-hybrid.jpg) | Asset · 03-neoworkstation-hybrid | 710,930 | 2c9035f7de14 |
| [docs/proposals/design-overhaul/concepts/04-component-anatomy.jpg](docs/proposals/design-overhaul/concepts/04-component-anatomy.jpg) | Asset · 04-component-anatomy | 630,186 | 0ab2003edbd7 |
| [docs/proposals/design-overhaul/studio.html](docs/proposals/design-overhaul/studio.html) | HTML · studio | 142,595 | 57d7e669ca85 |
| [docs/proposals/layouts-2026-10-31.md](docs/proposals/layouts-2026-10-31.md) | Layouts and the places of the panes (2026-10-31) | 13,366 | b0097c0b0093 |
| [docs/proposals/tour-2026-10-31.md](docs/proposals/tour-2026-10-31.md) | The tour (2026-10-31) | 11,839 | ff183014f282 |
| [docs/reference.md](docs/reference.md) | LiquidityMapperFast: reference | 330,492 | cab373f692a9 |
| [docs/run-locally.md](docs/run-locally.md) | Run LiquidityMapperFast on your computer | 9,989 | 1f7df46b82ed |

[Contents](#contents)

## examples

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [examples/headless-engine.mts](examples/headless-engine.mts) | Symbols · SyntheticBook | 4,723 | f2b8786cebc6 |
| [examples/script-eval.mts](examples/script-eval.mts) | MTS · script eval | 2,321 | 24291f15e925 |
| [examples/wire-roundtrip.mts](examples/wire-roundtrip.mts) | MTS · wire roundtrip | 3,961 | 4ff3acd18d4e |

[Contents](#contents)

## scripts

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [scripts/aster-public-manager-reconnect-smoke.mts](scripts/aster-public-manager-reconnect-smoke.mts) | Symbols · InertSocket | 16,433 | 13f40ff5ce95 |
| [scripts/binance-spot-live-gap-recovery-smoke.mts](scripts/binance-spot-live-gap-recovery-smoke.mts) | Symbols · BinanceWireFrame, SmokeSocketLifecycle, BINANCE_SPOT_GAP_SMOKE_SYMBOL, BINANCE_USDM_GAP_SMOKE_SYMBOL | 33,289 | 2e84bd43aa4a |
| [scripts/build-wasm.mts](scripts/build-wasm.mts) | MTS · build wasm | 1,504 | 73378ba999c1 |
| [scripts/bybit-live-manager-smoke.mts](scripts/bybit-live-manager-smoke.mts) | Symbols · BybitSmokeTransport, BybitSmokeManager, BybitConnection, BybitWaitOptions | 31,938 | 878037f8e150 |
| [scripts/coins.mts](scripts/coins.mts) | MTS · coins | 2,642 | 27693172bb69 |
| [scripts/diagnose-binance-live-latency.mts](scripts/diagnose-binance-live-latency.mts) | MTS · diagnose binance live latency | 5,083 | 0f17663ba35c |
| [scripts/diagnose-public-products.mts](scripts/diagnose-public-products.mts) | MTS · diagnose public products | 2,468 | 0ffa2d9a52b1 |
| [scripts/gex-edge.mts](scripts/gex-edge.mts) | Symbols · mountEdgeResearch, edgeCharts | 6,429 | 1246ffc62632 |
| [scripts/gex-mcx.mts](scripts/gex-mcx.mts) | MTS · gex mcx | 1,641 | 493391c53cab |
| [scripts/gex-replay-check.mts](scripts/gex-replay-check.mts) | MTS · gex replay check | 6,847 | 69f2d2d59331 |
| [scripts/gex-session.mts](scripts/gex-session.mts) | Symbols · instant, time | 4,546 | 18f76d354b92 |
| [scripts/gex.mts](scripts/gex.mts) | MTS · gex | 956 | b49bf3a6d40a |
| [scripts/hyperliquid-public-reconnect-smoke.mts](scripts/hyperliquid-public-reconnect-smoke.mts) | Symbols · InertSocket | 11,789 | 9c6ee6859019 |
| [scripts/i18n-guide.mts](scripts/i18n-guide.mts) | MTS · i18n guide | 1,052 | ac1a9994bed8 |
| [scripts/i18n-keys.mts](scripts/i18n-keys.mts) | Symbols · appRoot, Source, sources, keysInSource | 3,809 | f5d692214b56 |
| [scripts/live-stream-smoke.mts](scripts/live-stream-smoke.mts) | MTS · live stream smoke | 12,772 | 8bfe4ed8d6a0 |
| [scripts/news-check.mts](scripts/news-check.mts) | Symbols · Commit, readLog, answeredBy, unsaid | 6,079 | 4776cd8e99be |
| [scripts/news-files.mts](scripts/news-files.mts) | Symbols · entryProblems, newsFile, readEntries, newsFilesOf | 5,561 | bb33a108d5b7 |
| [scripts/parity.mts](scripts/parity.mts) | MTS · parity | 6,504 | 8cd1e6b1bd49 |
| [scripts/positions-fixture.mts](scripts/positions-fixture.mts) | Symbols · DAY_MS, BLOCK_MS, Candle, FixtureOptions | 10,857 | cef99623c152 |
| [scripts/positions-mock.mts](scripts/positions-mock.mts) | MTS · positions mock | 13,026 | 77c6ba71a17d |
| [scripts/provider-smoke.mts](scripts/provider-smoke.mts) | MTS · provider smoke | 3,626 | cb62b07644d8 |
| [scripts/public-depth-live-smoke.mts](scripts/public-depth-live-smoke.mts) | Symbols · PublicSmokeTransportOptions, PublicSmokeTransportFactory, PublicSmokeConnection, PublicSmokeProviderReport | 21,111 | ddddf283d643 |
| [scripts/script-reference.mts](scripts/script-reference.mts) | MTS · script reference | 861 | 72908045434c |
| [scripts/smoke-boundaries.mts](scripts/smoke-boundaries.mts) | Symbols · smokeRecord, smokeArray, smokeRequired, smokeFrameText | 778 | 8fb62dd8a761 |
| [scripts/start-fixture.mts](scripts/start-fixture.mts) | MTS · start fixture | 889 | ac5076a21cc7 |
| [scripts/start-live.mts](scripts/start-live.mts) | MTS · start live | 696 | fa5b12213da3 |
| [scripts/venue-report.mts](scripts/venue-report.mts) | MTS · venue report | 12,910 | 3d16060fdcd7 |
| [scripts/verify-bybit-live-manager-smoke.mts](scripts/verify-bybit-live-manager-smoke.mts) | MTS · verify bybit live manager smoke | 251 | 3ec396a18a57 |
| [scripts/verify-bybit-rest-smoke.mts](scripts/verify-bybit-rest-smoke.mts) | MTS · verify bybit rest smoke | 4,155 | e14a8c441768 |
| [scripts/verify-bybit-ws-smoke.mts](scripts/verify-bybit-ws-smoke.mts) | MTS · verify bybit ws smoke | 5,058 | 6e7068bf90b2 |
| [scripts/verify-deribit-live-smoke.mts](scripts/verify-deribit-live-smoke.mts) | MTS · verify deribit live smoke | 1,053 | 3b356b250c9f |
| [scripts/verify-gateio-live-smoke.mts](scripts/verify-gateio-live-smoke.mts) | MTS · verify gateio live smoke | 1,048 | dae2dfcd11d2 |

[Contents](#contents)

## src/adapters

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [src/adapters/aster.mts](src/adapters/aster.mts) | Symbols · ASTER_REST_URL, ASTER_PUBLIC_WS_URL, ASTER_DEFAULT_SYMBOL, ASTER_AGG_TRADE_STREAM | 15,692 | cfa4e4766c8c |
| [src/adapters/binance.mts](src/adapters/binance.mts) | Symbols · BINANCE_SPOT_REST_URL, BINANCE_FUTURES_REST_URL, BINANCE_SPOT_WS_URL, BINANCE_FUTURES_WS_URL | 28,057 | 102f2bfba9ec |
| [src/adapters/bitfinex.mts](src/adapters/bitfinex.mts) | Symbols · BitfinexRow, BitfinexDepthMessage, BitfinexDepthSession, BITFINEX_REST_URL | 19,975 | 1b06717a94b9 |
| [src/adapters/bitget.mts](src/adapters/bitget.mts) | Symbols · BITGET_REST_URL, BITGET_PUBLIC_WS_URL, bitgetInstrumentId, buildBitgetRequest | 16,252 | ed0215f0a529 |
| [src/adapters/bitmex.mts](src/adapters/bitmex.mts) | Symbols · BitmexChangeRow, BitmexDepthMessage, BitmexDepthSession, BITMEX_REST_URL | 19,764 | be4759aa30c0 |
| [src/adapters/bitstamp.mts](src/adapters/bitstamp.mts) | Symbols · BITSTAMP_REST_URL, BITSTAMP_PUBLIC_WS_URL, BITSTAMP_DEFAULT_SYMBOL, BITSTAMP_DEFAULT_DEPTH | 9,258 | fe07769e5a8e |
| [src/adapters/bybit-depth-session.mts](src/adapters/bybit-depth-session.mts) | Symbols · BybitDepthSession, createBybitDepthSession, applyBybitDepthSessionMessage, invalidateBybitDepthSession | 2,907 | 90198ffb5739 |
| [src/adapters/bybit.mts](src/adapters/bybit.mts) | Symbols · BybitCategory, BybitInstrumentMetadata, BybitDepthState, BybitDepthMessage | 32,797 | 3e955f31e8a6 |
| [src/adapters/coinbase.mts](src/adapters/coinbase.mts) | Symbols · COINBASE_REST_URL, COINBASE_PUBLIC_WS_URL, buildCoinbaseRequest, buildCoinbaseSubscription | 7,909 | 8e462d816e72 |
| [src/adapters/common.mts](src/adapters/common.mts) | Symbols · WireRecord, RequestDescriptor, SubscriptionDescriptor, AdapterTransport | 8,969 | 42f7de016a68 |
| [src/adapters/cryptocom.mts](src/adapters/cryptocom.mts) | Symbols · CryptocomDepthMessage, CryptocomBookRow, CryptocomDepthSession, CRYPTOCOM_REST_URL | 20,677 | edc686d7f551 |
| [src/adapters/deribit.mts](src/adapters/deribit.mts) | Symbols · DERIBIT_REST_URL, DERIBIT_PUBLIC_WS_URL, DERIBIT_DEFAULT_GROUP, DERIBIT_DEFAULT_DEPTH | 14,350 | d991e3d381c7 |
| [src/adapters/dydx.mts](src/adapters/dydx.mts) | Symbols · DYDX_REST_URL, DYDX_PUBLIC_WS_URL, DYDX_DEFAULT_SYMBOL, DYDX_TRADES_CHANNEL | 13,349 | 6ee9f30e5735 |
| [src/adapters/gateio.mts](src/adapters/gateio.mts) | Symbols · GATEIO_REST_URL, GATEIO_USDT_WS_URL, buildGateRequest, buildGateSubscription | 10,742 | bc836434b130 |
| [src/adapters/htx.mts](src/adapters/htx.mts) | Symbols · HTX_USDT_REST_URL, HTX_USDT_WS_URL, buildHtxRequest, buildHtxSubscription | 7,483 | c81a5093e886 |
| [src/adapters/hyperliquid.mts](src/adapters/hyperliquid.mts) | Symbols · HYPERLIQUID_INFO_URL, HYPERLIQUID_WS_URL, hyperliquidCoin, HyperliquidOptions | 22,227 | eaa006bbed14 |
| [src/adapters/hypertracker-mock.mts](src/adapters/hypertracker-mock.mts) | Symbols · MockScenario, HyperTrackerMode, hyperTrackerMode, MockSnapshot | 5,523 | feb9e77181d4 |
| [src/adapters/hypertracker.mts](src/adapters/hypertracker.mts) | Symbols · HYPERTRACKER_BASE_URL, MAX_HYPERTRACKER_RESPONSE_BYTES, MAX_HYPERTRACKER_RESPONSE_ROWS, MAX_HYPERTRACKER_ORDER_PAGES | 41,216 | 48b8c20e6ce0 |
| [src/adapters/index.mts](src/adapters/index.mts) | Symbols · AdapterDepthMessage, AdapterMetadataMessage, AdapterTradeMessage, AdapterOpenInterestMessage | 5,076 | 36fe160af6de |
| [src/adapters/kraken.mts](src/adapters/kraken.mts) | Symbols · KrakenRawLevel, KrakenDepthMessage, KrakenDepthSession, KRAKEN_REST_URL | 19,131 | 10e181a9a7e1 |
| [src/adapters/kucoin.mts](src/adapters/kucoin.mts) | Symbols · KUCOIN_REST_URL, KUCOIN_PUBLIC_WS_URL, buildKucoinRequest, normalizeKucoinPublicToken | 8,590 | 1628df4f98bb |
| [src/adapters/mexc.mts](src/adapters/mexc.mts) | Symbols · MEXC_CONTRACT_REST_URL, MEXC_CONTRACT_WS_URL, buildMexcRequest, buildMexcSubscription | 9,125 | ae780d85863a |
| [src/adapters/okx.mts](src/adapters/okx.mts) | Symbols · OKX_REST_URL, OKX_PUBLIC_WS_URL, okxInstrumentId, buildOkxRequest | 16,622 | cdbb0aa97414 |
| [src/adapters/phemex.mts](src/adapters/phemex.mts) | Symbols · PhemexDepthMessage, PhemexBookRow, PhemexDepthSession, PHEMEX_REST_URL | 17,639 | f695d6c3bf86 |
| [src/adapters/public-depth-session.mts](src/adapters/public-depth-session.mts) | Symbols · PublicDepthUpdate, PublicDepthSession, applyRows, createPublicDepthSession | 10,753 | afbd44af10b5 |
| [src/adapters/venue-transport.mts](src/adapters/venue-transport.mts) | Symbols · VenueTransportPolicy, VenuePolicyOverrides, VENUE_TRANSPORT_POLICIES, venueTransportPolicy | 14,746 | 536ef68bf364 |
| [src/adapters/whitebit.mts](src/adapters/whitebit.mts) | Symbols · WHITEBIT_REST_URL, WHITEBIT_PUBLIC_WS_URL, WHITEBIT_DEFAULT_SYMBOL, WHITEBIT_DEFAULT_DEPTH | 11,505 | 44c8d0e37b44 |

[Contents](#contents)

## src/analytics

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [src/analytics/hyperliquid-bounds.mts](src/analytics/hyperliquid-bounds.mts) | MTS · hyperliquid bounds | 143 | 98ed495b038d |

[Contents](#contents)

## src/app

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [src/app/absorption.ts](src/app/absorption.ts) | Symbols · AbsorptionSettings, ABSORPTION_DEFAULTS, ABSORPTION_LIMITS, readAbsorption | 33,048 | aa57f3505f81 |
| [src/app/agent/register.ts](src/app/agent/register.ts) | Symbols · agentPage, registerAgentTools | 2,825 | 4066c747c5dc |
| [src/app/agent/tools.ts](src/app/agent/tools.ts) | Symbols · AgentToolbar, AgentPage, AgentScript, AgentTool | 26,467 | 7b4416240a57 |
| [src/app/ai-connect/button.ts](src/app/ai-connect/button.ts) | Symbols · ConnectAiButton | 1,805 | 1bf28e00040c |
| [src/app/ai-connect/member.ts](src/app/ai-connect/member.ts) | Symbols · AI_MEMBER_KEY, AI_MEMBER_URL, AiMemberState, readMemberState | 6,676 | 5379dc39ee56 |
| [src/app/ai-connect/panel.ts](src/app/ai-connect/panel.ts) | Symbols · ConnectAiContext, recorderPort, buildConnectAi | 8,475 | 53b5d8fa20d2 |
| [src/app/ai-connect/prompt.ts](src/app/ai-connect/prompt.ts) | Symbols · MCP_NAME, mcpUrl, healthUrl, CONNECT_APPS | 5,841 | b8afec344d61 |
| [src/app/anchors/anchors.ts](src/app/anchors/anchors.ts) | Symbols · AnchorPeriod, AnchorPoint, AnchorRule, Anchor | 13,219 | ce6e1fd4b3d6 |
| [src/app/anchors/controls.ts](src/app/anchors/controls.ts) | Symbols · RuleGridOptions, ruleGrid, periodZoneName, forgetDraft | 12,315 | 64131434d2b0 |
| [src/app/anomaly.ts](src/app/anomaly.ts) | Symbols · HighlightOptions, DEFAULT_HIGHLIGHT, HIGHLIGHT_LIMITS, WARMUP | 2,956 | 78b20a4d5378 |
| [src/app/archive/archive-client.ts](src/app/archive/archive-client.ts) | Symbols · ArchiveWorker, ArchiveClient | 6,750 | 6dec5a6bad04 |
| [src/app/archive/archive-protocol.ts](src/app/archive/archive-protocol.ts) | Symbols · ArchiveIn, ArchiveOut, buffersOf | 1,290 | 0d3474c2c8ee |
| [src/app/archive/archive-source.ts](src/app/archive/archive-source.ts) | Symbols · HEAD_FRESH_MS, MISSING_FRESH_MS, RETRY_MS, FETCH_DEADLINE_MS | 33,216 | a05e6e1b4f0e |
| [src/app/archive/archive.worker.ts](src/app/archive/archive.worker.ts) | TS · archive.worker | 1,382 | b924899d01ac |
| [src/app/archive/chart-files.ts](src/app/archive/chart-files.ts) | Symbols · ChartBlock, readChartFile, NameOf, eachFlowMinute | 10,247 | 255d3343ab74 |
| [src/app/archive/chart-history.ts](src/app/archive/chart-history.ts) | Symbols · ChartHistoryOptions, ChartHistory | 49,904 | d9f7806615a3 |
| [src/app/archive/gap-plan.ts](src/app/archive/gap-plan.ts) | Symbols · ARCHIVED_MARKETS, ARCHIVED_SET, SPOT, LIQ_MARKETS | 32,172 | ad024d86a526 |
| [src/app/archive/heal-member.ts](src/app/archive/heal-member.ts) | Symbols · HEAL_KEY, HEAL_URL, isLoopbackOrigin, HealMemberStatus | 11,644 | 50eabeb29986 |
| [src/app/archive/tile-healer.ts](src/app/archive/tile-healer.ts) | Symbols · TileGapHealerOptions, findArchivedColumnGaps, updateGapSpans, TileGapHealer | 19,903 | 15ceb4ecfcf9 |
| [src/app/archive/tiles.ts](src/app/archive/tiles.ts) | Symbols · TILE_MAGIC, TILE_VERSION, TILE_HEADER_BYTES, TILE_LEVELS | 10,678 | 45c3d40b597e |
| [src/app/author.ts](src/app/author.ts) | Symbols · AUTHOR, toggleAuthor | 2,487 | 5b50d9c8ebaf |
| [src/app/backup-panel.ts](src/app/backup-panel.ts) | Symbols · BackupState, newBackupState, describeItems, saveBackup | 6,907 | 20fbee3dfaa2 |
| [src/app/backup.ts](src/app/backup.ts) | Symbols · plusKey, ownKey, BACKUP_FORMAT, PENDING_KEY | 9,973 | fd2bf91ff70d |
| [src/app/bar-fit.ts](src/app/bar-fit.ts) | Symbols · BAR_ZOOM_FLOOR, BarFit, rowsOf, fitBar | 9,279 | 879f6cdc3c9b |
| [src/app/bar-scale.ts](src/app/bar-scale.ts) | Symbols · BAR_SCALE_MIN, BAR_CUT_FEW, BAR_CUT_SHARE, BAR_CUT_RATIO | 3,149 | 16569f0ec5cd |
| [src/app/bar/catalog.ts](src/app/bar/catalog.ts) | Symbols · BUILTIN_DECK_IDS, BuiltinDeckId, CUSTOM_DECK_IDS, CustomDeckId | 10,433 | b65d33ce9b23 |
| [src/app/bar/editor.ts](src/app/bar/editor.ts) | Symbols · BarProposalBanner, BarEditorHost, deckTitleOf, markSegGrid | 48,041 | 45aea0254cc1 |
| [src/app/bar/prompt.ts](src/app/bar/prompt.ts) | Symbols · ENGLISH_LABELS, BarFitSnapshot, BarPromptInput, catalogSummary | 4,599 | 36c912a8ac65 |
| [src/app/bar/spec.ts](src/app/bar/spec.ts) | Symbols · BAR_SPEC_KEY, BAR_SPEC_VERSION, MAX_CUSTOM_DECKS, MAX_DECK_TITLE | 26,500 | c2c52277d439 |
| [src/app/bar/usage.ts](src/app/bar/usage.ts) | Symbols · BAR_USAGE_KEY, BAR_USAGE_VERSION, USAGE_WINDOW_DAYS, MIN_DAYS_FOR_HIDE | 24,314 | a7eaf51f5ecc |
| [src/app/book-markets.ts](src/app/book-markets.ts) | Symbols · BookMarkets, readBookMarkets, bookPickOf, bookIds | 9,175 | 9a7f531f97f4 |
| [src/app/boot.ts](src/app/boot.ts) | TS · boot | 1,094 | 1bfc1fe80e40 |
| [src/app/browser-source.ts](src/app/browser-source.ts) | Symbols · BLOCKED_TEXT, keptChoice, toEntry, BrowserSource | 37,613 | b555edf91c63 |
| [src/app/browser/feeds.worker.ts](src/app/browser/feeds.worker.ts) | Symbols · LateHours | 29,575 | 22372330073f |
| [src/app/browser/history-import.ts](src/app/browser/history-import.ts) | Symbols · flowRowsOnly, ImportOptions, LatestAnswer, readLatest | 19,898 | 04720c68e764 |
| [src/app/browser/idb.ts](src/app/browser/idb.ts) | Symbols · importedMark, staleMark, RecordingEvents, RecordingsHead | 56,481 | 17b2f62e4b53 |
| [src/app/browser/levels-frame.ts](src/app/browser/levels-frame.ts) | Symbols · frameOf | 1,437 | 24356d66d389 |
| [src/app/browser/ls-store.ts](src/app/browser/ls-store.ts) | Symbols · LS_IDB_NAME, LS_IDB_MAX_SERIES, LS_SHOWN_MAX_POINTS, StoredSeries | 9,719 | 7110330d1adb |
| [src/app/browser/phase26-feed.ts](src/app/browser/phase26-feed.ts) | Worker WebSocket reception, transferable buffers and acknowledgements | 5,970 | 1a2342193e16 |
| [src/app/browser/protocol.ts](src/app/browser/protocol.ts) | Symbols · RpcCall, RpcResult, FeedsIn, FeedsOut | 8,635 | cb3ac76ee8d1 |
| [src/app/browser/waits.ts](src/app/browser/waits.ts) | Symbols · HISTORY_WAITS, PREVIEW_MS, waitOf | 1,691 | 21a0508e7736 |
| [src/app/candle-colours-panel.ts](src/app/candle-colours-panel.ts) | Symbols · buildCandleColorsPanel | 8,224 | 5b69092e7b3b |
| [src/app/candle-colours.ts](src/app/candle-colours.ts) | Symbols · CandleDirection, CandlePart, CANDLE_PARTS, CANDLE_DIRECTIONS | 4,625 | 482d1e87cc9e |
| [src/app/candle-paint.ts](src/app/candle-paint.ts) | Symbols · CandleKind, BatchInk, CandleLook, CandleBatch | 8,533 | 794c3ded0796 |
| [src/app/candle-shape.ts](src/app/candle-shape.ts) | Symbols · CandleShape, candleBody, BAR_MOST_PX, CANDLE_SLOT_DEVICE | 6,064 | a5fb289e2edc |
| [src/app/candle-switch.ts](src/app/candle-switch.ts) | Symbols · Drawn, SwitchNote, STAND_MS, CandleSwitch | 3,808 | 39d436ee4dc2 |
| [src/app/candle/model.ts](src/app/candle/model.ts) | Symbols · TrailStyle, TRAIL_STYLES, TRAIL_WINDOWS, CANDLE_TIMEFRAMES | 33,648 | 6a05913973e8 |
| [src/app/candle/trail-gl.ts](src/app/candle/trail-gl.ts) | Symbols · FlashSprite, TrailFrame, GlassFrame, ROW_TEXELS | 46,775 | 9f48b959bc2d |
| [src/app/cell-sources.ts](src/app/cell-sources.ts) | Symbols · ColumnStore, CellShare, CellReach, CellAnswer | 8,132 | 7ed8c2593a3b |
| [src/app/chart-extremes.ts](src/app/chart-extremes.ts) | Symbols · Extreme, viewExtremes, EXTREME_TAG_H, extremeTagPlace | 3,085 | 35b44828ee0f |
| [src/app/chart-type.ts](src/app/chart-type.ts) | Symbols · ChartType, CHART_TYPES, chartTypeName, chartTypeTip | 4,364 | 54ac3894f98b |
| [src/app/chips.ts](src/app/chips.ts) | Symbols · INLINE_CHIPS, ChipPlan, chipPlan, exchangeGroups | 1,280 | a51a13a84e2e |
| [src/app/chrome-profile.ts](src/app/chrome-profile.ts) | Symbols · ChromeProfile, SurfaceMaterial, AdaptationTier, ResolvedChrome | 42,054 | 3fa7c0f53404 |
| [src/app/chrome.css](src/app/chrome.css) | CSS · chrome | 325,048 | b35fec424a81 |
| [src/app/chrome/analytics.css](src/app/chrome/analytics.css) | CSS · analytics | 160,533 | 63ba7ed6b172 |
| [src/app/chrome/dialogs.css](src/app/chrome/dialogs.css) | CSS · dialogs | 156,695 | d83155cc8972 |
| [src/app/chrome/overlays.css](src/app/chrome/overlays.css) | CSS · overlays | 91,862 | 3232d3f33e1c |
| [src/app/chrome/panels.css](src/app/chrome/panels.css) | CSS · panels | 181,072 | b7bd0c5c7cab |
| [src/app/chrome/panes.css](src/app/chrome/panes.css) | CSS · panes | 134,058 | 316ef777b99d |
| [src/app/chrome/studio-preview.css](src/app/chrome/studio-preview.css) | CSS · studio preview | 29,519 | 2599838e7a0a |
| [src/app/chrome/studio.css](src/app/chrome/studio.css) | CSS · studio | 48,254 | ee64f849879c |
| [src/app/clipboard.ts](src/app/clipboard.ts) | Symbols · copyText | 870 | 1dfbe43bd53d |
| [src/app/coin-dialog.ts](src/app/coin-dialog.ts) | Symbols · matchCoins, scaleText, openCoinDialog | 6,591 | 9bab32d9390b |
| [src/app/coin.ts](src/app/coin.ts) | Symbols · CoinChoice, currentCoin, coinChoice, sizeScale | 9,864 | 2bf9da089a64 |
| [src/app/colour.ts](src/app/colour.ts) | Symbols · rgb, toLinear, toGamma, lightness | 7,758 | b0a214977d93 |
| [src/app/column-holds.ts](src/app/column-holds.ts) | Symbols · COLUMNS_SETTLE_MS, settledBefore, COLUMNS_FULL_EVERY_MS, COLUMN_STEPS_HELD | 15,377 | 9888fb070260 |
| [src/app/custom-themes.ts](src/app/custom-themes.ts) | Symbols · CUSTOM_THEMES_KEY, MAX_FILE_CHARS, COLOR_KEYS, ColorKey | 16,874 | f6384e2b5e09 |
| [src/app/cvd/burst.ts](src/app/cvd/burst.ts) | Symbols · BurstOptions, Burst, BurstEvent, BURST_DEFAULTS | 2,577 | fc8b4134e0c4 |
| [src/app/cvd/colors.ts](src/app/cvd/colors.ts) | Symbols · LaneColors, nearDirection, LaneTheme, laneColorsFor | 3,325 | bffbbb6d3668 |
| [src/app/cvd/families.ts](src/app/cvd/families.ts) | TS · families | 245 | 6dc7f4b3af76 |
| [src/app/cvd/flash.ts](src/app/cvd/flash.ts) | Symbols · END_GAP_MS, FlowEnd, flowEndChange | 1,648 | fd9b17f7d087 |
| [src/app/cvd/hero.ts](src/app/cvd/hero.ts) | Symbols · Range, laneRange, sharedRange, priceRange | 8,101 | e76e2952d81f |
| [src/app/cvd/ids.ts](src/app/cvd/ids.ts) | Symbols · BOOK_HOLD_MS, nextBookGone, mapVenues, MapState | 9,913 | 1bb2766edb8d |
| [src/app/cvd/layout.ts](src/app/cvd/layout.ts) | Symbols · PHI, HeightMode, HEIGHT_MODES, RowLayout | 5,357 | 8e8d31b0814d |
| [src/app/cvd/missing.ts](src/app/cvd/missing.ts) | Symbols · MissingWhy, Missing, explainMissing, NoticeAction | 4,664 | 62bc32b3a163 |
| [src/app/cvd/model.ts](src/app/cvd/model.ts) | Symbols · LaneFigures, LaneLine, FamilyRow, laneFigures | 12,152 | 63e8a0141e2e |
| [src/app/cvd/price.ts](src/app/cvd/price.ts) | Symbols · PriceColumns, PriceTrack | 3,596 | 492d926d3aaa |
| [src/app/cvd/rank.ts](src/app/cvd/rank.ts) | Symbols · Ranked, RankInput, RankOptions, rankAll | 4,694 | a31592ed903c |
| [src/app/cvd/row-note.ts](src/app/cvd/row-note.ts) | Symbols · RowSaid, rowNote | 6,414 | 3db826aeaa78 |
| [src/app/cvd/row-pick.ts](src/app/cvd/row-pick.ts) | Symbols · ColumnWindow, RowStretch, stretchOf, RowSource | 3,164 | 52a890537588 |
| [src/app/cvd/row-reads.ts](src/app/cvd/row-reads.ts) | Symbols · RowAsk, RowOrders, ROW_MAX, PART_REACH | 17,502 | 77e305169fa5 |
| [src/app/cvd/row-slices.ts](src/app/cvd/row-slices.ts) | Symbols · SliceAsk, SlicePlot, Slice, SliceOrders | 10,108 | 72751fb88cd4 |
| [src/app/cvd/row-sums.ts](src/app/cvd/row-sums.ts) | Symbols · RowSums, Slots, DotMarket, grossOf | 7,168 | 20887fdbf37d |
| [src/app/cvd/settings.ts](src/app/cvd/settings.ts) | Symbols · CVD_SPANS, CvdSpan, CVD_SPAN_MS, RANK_WINDOWS | 6,544 | a550da389f0d |
| [src/app/cvd/sizes.ts](src/app/cvd/sizes.ts) | Symbols · SIZE_TFS, BARS_PER_COLUMN, sizeTf, SizeBars | 17,499 | d5d2cb071906 |
| [src/app/cvd/strip.ts](src/app/cvd/strip.ts) | Symbols · PULSE_MINUTES, askedWindows, rankMinutes, SizeBand | 19,228 | 0a12df6294cd |
| [src/app/cvd/text.ts](src/app/cvd/text.ts) | Symbols · signedUsd, plainUsd, plainAmount, LabelLine | 22,127 | 72bece85955f |
| [src/app/cvd/track.ts](src/app/cvd/track.ts) | Symbols · FlowTrack | 5,956 | 4c26ef0d6b38 |
| [src/app/cvd/traders.ts](src/app/cvd/traders.ts) | Symbols · TRADER_MINUTES_MS, traderStep, traderLanes, TraderRow | 11,669 | 3503440bbde3 |
| [src/app/cvd/window.ts](src/app/cvd/window.ts) | Symbols · MIN_WINDOW_MS, FlowWindow, flowWindow | 1,768 | 1c07e5571e0f |
| [src/app/data/access.ts](src/app/data/access.ts) | Symbols · DATA_ENT, mayDownload, coinHas, dataPass | 2,771 | 79f0b168097e |
| [src/app/data/csv.ts](src/app/data/csv.ts) | Symbols · SETS, SetId, isHourly, HEADERS | 11,806 | aa3cacb3154c |
| [src/app/data/data.css](src/app/data/data.css) | CSS · data | 4,798 | a6bd43823ed2 |
| [src/app/data/data.worker.ts](src/app/data/data.worker.ts) | Symbols · Refused, Unreachable, Blocks | 8,298 | 09bbab72f346 |
| [src/app/data/days.ts](src/app/data/days.ts) | Symbols · DAY_MS, dayOf, dayText, readDay | 2,123 | d101e2b30ac8 |
| [src/app/data/job.ts](src/app/data/job.ts) | Symbols · JobState, savesAsItGoes, saveFile, Downloads | 5,707 | 5c4c0890805e |
| [src/app/data/messages.ts](src/app/data/messages.ts) | Symbols · Job, SampleAsk, ToWorker, FailedWhy | 1,425 | 8b8060286d54 |
| [src/app/data/panel.ts](src/app/data/panel.ts) | Symbols · openData | 18,012 | ebf276372e84 |
| [src/app/data/zip.ts](src/app/data/zip.ts) | Symbols · ZipTooLarge, crc32, Sink, ZipWriter | 4,649 | dc9e5d866fb8 |
| [src/app/delta/candles.ts](src/app/delta/candles.ts) | Symbols · DeltaTrack, CandleFlow, DeltaCandle, SAMPLES | 12,965 | 627f092193ab |
| [src/app/delta/divergence.ts](src/app/delta/divergence.ts) | Symbols · PriceBar, Divergence, pivots, divergences | 3,975 | 6c5576aa9ae8 |
| [src/app/delta/flows.ts](src/app/delta/flows.ts) | Symbols · FlowLoader, HISTORY_CAP_MS, deltaIds, ensureDeltaFlow | 3,576 | 9448a4bb09e5 |
| [src/app/delta/nlns-source.ts](src/app/delta/nlns-source.ts) | Symbols · HourOpens, NlnsSource | 11,462 | c5a4df36e094 |
| [src/app/delta/nlns.ts](src/app/delta/nlns.ts) | Symbols · NlnsKind, NlnsCandle, NlnsFine, NlnsMarket | 24,593 | 2eb588cc2210 |
| [src/app/delta/settings.ts](src/app/delta/settings.ts) | Symbols · DeltaSettings, PIVOTS, DELTA_DEFAULTS, readDelta | 1,392 | 27836883cbf5 |
| [src/app/depth-bars.ts](src/app/depth-bars.ts) | Symbols · MAX_DEPTH_BARS, LIVE_BAR_MS, SETTLE_MS, KEEP_BARS | 11,459 | ad9162efabc8 |
| [src/app/depth-copies.ts](src/app/depth-copies.ts) | Symbols · DepthPaneId, DepthCopy, DEPTH_PANES_MAX, depthCopyId | 11,684 | bcfcde2af79e |
| [src/app/depth-history.ts](src/app/depth-history.ts) | Symbols · RANK_STEP_MS, RANK_SPAN_MS, RANK_MIN_COVER_MS, RANK_RECENT_MS | 23,278 | 89929b886c77 |
| [src/app/depth-series.ts](src/app/depth-series.ts) | Symbols · DepthStore, DepthSeries, DepthBands, touchOf | 12,666 | 294c8cec1af2 |
| [src/app/depth-settings.ts](src/app/depth-settings.ts) | Symbols · LENS_KINDS, LensKind, LENS_MAX, DEPTH_PRESETS | 11,020 | cf177c152266 |
| [src/app/depth-setup.ts](src/app/depth-setup.ts) | Symbols · resolveDepthSource, DepthSetup, firstDepthSetup, copyDepthSetup | 6,594 | b5b1054ea6af |
| [src/app/depth-start.ts](src/app/depth-start.ts) | Symbols · dayNumber, depthStartShown, depthStartLines | 3,355 | 475f4f3228c3 |
| [src/app/depth-zone.ts](src/app/depth-zone.ts) | Symbols · ZoneSide, DepthZone, LevelsSnapshot, stripeRing | 11,601 | f7762e4b4fe3 |
| [src/app/device.ts](src/app/device.ts) | Symbols · LayoutMode, PHONE_MAX_WIDTH, LANDSCAPE_MAX_HEIGHT, TABLET_MAX_WIDTH | 5,573 | fa4b07bbd611 |
| [src/app/dhan-analytics.ts](src/app/dhan-analytics.ts) | Symbols · Observation, period, tickPrice, ClassifiedTrade | 4,735 | 4be061716776 |
| [src/app/dhan-evidence.ts](src/app/dhan-evidence.ts) | Symbols · recordedEvidence | 5,750 | 4338398bb1cf |
| [src/app/dhan-history.ts](src/app/dhan-history.ts) | Symbols · mergeHistory | 2,813 | 42053e7a84a9 |
| [src/app/dhan-source.ts](src/app/dhan-source.ts) | Connect Dhan, ORB and archive sources to the original chart and controls | 55,124 | b4c86b01c828 |
| [src/app/dock.ts](src/app/dock.ts) | Symbols · DockTab, TabNeeds, DOCK_TABS, Axis | 17,399 | 706759cde9cd |
| [src/app/dom.ts](src/app/dom.ts) | Symbols · el, setHidden | 1,055 | 091c521029be |
| [src/app/drag.ts](src/app/drag.ts) | Symbols · DragOptions, Draggable, makeDraggable | 6,568 | 108410ea7b1a |
| [src/app/draw/alerts.ts](src/app/draw/alerts.ts) | Symbols · AlertDrawKind, canAlert, LiveCandle, PriceLook | 7,464 | 8bbdcedfb67d |
| [src/app/draw/bar.ts](src/app/draw/bar.ts) | Symbols · toolName, describe, readout, editorPlace | 35,085 | 015f622e51c6 |
| [src/app/draw/controller.ts](src/app/draw/controller.ts) | Symbols · DrawHost, Draft, Cursor, DrawController | 43,370 | b28e8de006f1 |
| [src/app/draw/geometry.ts](src/app/draw/geometry.ts) | Symbols · Projection, Pt, Segment, extendSegment | 16,194 | e42a0d7329d0 |
| [src/app/draw/history.ts](src/app/draw/history.ts) | Symbols · Step, History | 2,191 | db90eb8ef324 |
| [src/app/draw/magnet.ts](src/app/draw/magnet.ts) | Symbols · MagnetMode, MAGNET_MODES, MAGNET_PX, RELEASE | 5,538 | a7aa3f46d2b9 |
| [src/app/draw/model.ts](src/app/draw/model.ts) | Symbols · DrawKind, DRAW_KINDS, ANCHORS, Anchor | 19,351 | f4e5660ec631 |
| [src/app/draw/paint.ts](src/app/draw/paint.ts) | Symbols · colorOf, noteLines, noteSizeOf, paintDrawing | 19,672 | d8150bf4087d |
| [src/app/draw/settings.ts](src/app/draw/settings.ts) | Symbols · DrawSettings, DRAW_DEFAULTS, readDrawSettings | 1,375 | 760695d76e15 |
| [src/app/draw/storage.ts](src/app/draw/storage.ts) | Symbols · DRAW_KEY, DrawStore, browserStore | 1,633 | 20811d73d8ba |
| [src/app/env-url.ts](src/app/env-url.ts) | Symbols · isLoopbackHost, parseCleanUrl, isAllowedServiceUrl, resolveConfiguredUrl | 3,119 | 74aa1f49a5cc |
| [src/app/flow-book.ts](src/app/flow-book.ts) | Symbols · FlowBook | 8,464 | 3f4e559ca694 |
| [src/app/footprint/marks.ts](src/app/footprint/marks.ts) | Symbols · BarMarks, marksOf, FootprintMarks | 2,144 | 6f3c217495df |
| [src/app/footprint/panel.ts](src/app/footprint/panel.ts) | Symbols · buildFootprintPanel | 5,390 | 2b96f07537c4 |
| [src/app/footprint/runs.ts](src/app/footprint/runs.ts) | Symbols · FootprintRun, reachedAt, runsOf, FootprintRuns | 5,374 | 6e600ff58884 |
| [src/app/footprint/settings.ts](src/app/footprint/settings.ts) | Symbols · FootprintSettings, FOOTPRINT_DEFAULTS, readFootprint | 2,364 | faa16bf0593d |
| [src/app/footprint/types.ts](src/app/footprint/types.ts) | Symbols · Row, TradeStats, VenuePart, Bar | 1,760 | 80341ddcc85f |
| [src/app/format.ts](src/app/format.ts) | Symbols · compactUsd, usd, fixedFormat, stepDecimals | 12,863 | 865d5e14b7dd |
| [src/app/fps/led.ts](src/app/fps/led.ts) | Symbols · LED_W, LedTone, BAR_TONES, SEGMENTS | 8,723 | a49dd6db20f1 |
| [src/app/fps/meter.ts](src/app/fps/meter.ts) | Symbols · FpsMeter | 15,727 | 8d22debae944 |
| [src/app/fps/model.ts](src/app/fps/model.ts) | Symbols · REFRESH_RATES, RATE_BAND, RATE_SHARE, RATE_KEEP | 10,340 | 2035ca2a0f15 |
| [src/app/fps/report.ts](src/app/fps/report.ts) | Symbols · Graphics, SpeedInfo, PANEL_NAMES, openPanels | 8,260 | 10649598b090 |
| [src/app/fps/scope.ts](src/app/fps/scope.ts) | Symbols · drawScope | 7,087 | f4d4c353e20d |
| [src/app/fps/stream.ts](src/app/fps/stream.ts) | Symbols · STREAM_BARS, StreamRing, StreamFace, drawStream | 5,645 | 037ca3493ac6 |
| [src/app/funding.ts](src/app/funding.ts) | Symbols · FundingVenue, FUNDING_VENUES, isFundingVenue, FundingPick | 51,537 | 8e1035739cb2 |
| [src/app/gex-cockpit-model.ts](src/app/gex-cockpit-model.ts) | Symbols · DepthBook, depthStats, asOfIndex, edgeSessionStamp | 32,160 | 147da192bd2f |
| [src/app/gex-cockpit.ts](src/app/gex-cockpit.ts) | Symbols · openCockpit | 73,544 | fc904e1d7709 |
| [src/app/gex-edge.css](src/app/gex-edge.css) | CSS · gex edge | 5,805 | b2608310d3c5 |
| [src/app/gex-edge.ts](src/app/gex-edge.ts) | Symbols · Snapshot, Mode, View, EdgeMount | 6,223 | f3ad6f33fbd5 |
| [src/app/gex-heat.ts](src/app/gex-heat.ts) | Symbols · heatColor, bands, labelRows, boardStyle | 14,154 | a7d36ef15677 |
| [src/app/gex-native.ts](src/app/gex-native.ts) | Symbols · nativeSnapshot, stageExposure, strikeValues, liquidityOpacity | 42,264 | 9d9247d38f4b |
| [src/app/gex-panel.ts](src/app/gex-panel.ts) | Symbols · Report, GexCursor, atCursor, verifyExposure | 23,471 | 985d90d28e73 |
| [src/app/gex-paper-desk.ts](src/app/gex-paper-desk.ts) | Symbols · PaperDeskSnapshot, PaperDesk, mountPaperDesk | 18,952 | 84c6acda9b34 |
| [src/app/gex-selection.worker.ts](src/app/gex-selection.worker.ts) | TS · gex selection.worker | 879 | 71868bc38859 |
| [src/app/gl-build.ts](src/app/gl-build.ts) | TS · gl build | 86 | 9fb62b16fd39 |
| [src/app/glass/hand.ts](src/app/glass/hand.ts) | Symbols · HandStyle, HAND_STYLES, HandSettings, HAND_DEFAULTS | 6,890 | 3f61ae8307b3 |
| [src/app/glass/liq-rim.ts](src/app/glass/liq-rim.ts) | Symbols · RIM_MIN_USD, RIM_GAP_MS, RIM_LATE_MS, RIM_WAKE_MS | 7,915 | 7ab471f3631b |
| [src/app/glass/sheet-feed.ts](src/app/glass/sheet-feed.ts) | Symbols · OrderSink, setOrderSink, sheetTakes, feedOrder | 1,743 | f21de51553a8 |
| [src/app/glass/sheet-waves.ts](src/app/glass/sheet-waves.ts) | Symbols · MAX_RINGS, PACE, RIB, WaveLook | 14,695 | 0d1439fff4ec |
| [src/app/glass/slow-guard.ts](src/app/glass/slow-guard.ts) | Symbols · BURST_MS, SETTLE_MS, SLOW_FPS, slowBurst | 3,291 | 671b307dc294 |
| [src/app/glass/surface.ts](src/app/glass/surface.ts) | Symbols · SurfaceGlass, SURFACE_GLASSES, GlassSettings, GLASS_DEFAULTS | 15,560 | ba555435cedc |
| [src/app/glass/touch.ts](src/app/glass/touch.ts) | Symbols · WAKE_MIN_SPEED, WAKE_GAIN, WAKE_WIDTH, PRESS | 2,797 | 288cc78cf77e |
| [src/app/glass/ui-glass.ts](src/app/glass/ui-glass.ts) | Symbols · SpotOf, WAVE_FLASH_COOLDOWN_MS, waveFlashStrength, SurfaceRole | 102,495 | 2f62bbf3e9b6 |
| [src/app/glass/waves.ts](src/app/glass/waves.ts) | Symbols · CELL, WAVE_SPEED, GLASS_INDEX, WALL_SPEED | 42,841 | 48ee279a203d |
| [src/app/group-flows.ts](src/app/group-flows.ts) | Symbols · FlowCell, FlowSplit, FlowRow, FlowRollupRow | 30,378 | 46e18278a922 |
| [src/app/guide/content.ts](src/app/guide/content.ts) | Symbols · FigureId, Block, Section, SECTIONS | 158,663 | 68705196bbf3 |
| [src/app/guide/figures.ts](src/app/guide/figures.ts) | Symbols · Theme, readTheme, fitSize, phraseEdges | 119,387 | 4f07c1485a53 |
| [src/app/guide/guide.ts](src/app/guide/guide.ts) | Symbols · guideFigure, openGuide, openFromAddress | 17,214 | 06b3e3637ea4 |
| [src/app/guide/i18n/de.json](src/app/guide/i18n/de.json) | Translation catalog · de | 316,469 | 9deff1b9a627 |
| [src/app/guide/i18n/es.json](src/app/guide/i18n/es.json) | Translation catalog · es | 311,088 | 58511deb28d9 |
| [src/app/guide/i18n/fr.json](src/app/guide/i18n/fr.json) | Translation catalog · fr | 323,720 | 8a3f6e5a75b1 |
| [src/app/guide/i18n/it.json](src/app/guide/i18n/it.json) | Translation catalog · it | 311,709 | 2e4085bd83f8 |
| [src/app/guide/i18n/ja.json](src/app/guide/i18n/ja.json) | Translation catalog · ja | 346,583 | e7c508577f72 |
| [src/app/guide/i18n/ko.json](src/app/guide/i18n/ko.json) | Translation catalog · ko | 326,613 | 517ca7a8c502 |
| [src/app/guide/i18n/pt.json](src/app/guide/i18n/pt.json) | Translation catalog · pt | 306,728 | 39eb5439e274 |
| [src/app/guide/i18n/ru.json](src/app/guide/i18n/ru.json) | Translation catalog · ru | 415,876 | 675def1cabd5 |
| [src/app/guide/i18n/tr.json](src/app/guide/i18n/tr.json) | Translation catalog · tr | 312,671 | 3a2424fe2aab |
| [src/app/guide/i18n/uk.json](src/app/guide/i18n/uk.json) | Translation catalog · uk | 409,164 | e0e57512dec5 |
| [src/app/guide/i18n/zh.json](src/app/guide/i18n/zh.json) | Translation catalog · zh | 288,609 | b77e75f6da13 |
| [src/app/guide/markup.ts](src/app/guide/markup.ts) | Symbols · Inline, parseInline, plain | 1,173 | e425523358e2 |
| [src/app/guide/search.ts](src/app/guide/search.ts) | Symbols · Entry, Found, blockPath, entriesOf | 15,124 | 40fdd42a8590 |
| [src/app/guide/strings.ts](src/app/guide/strings.ts) | Symbols · guideStrings, figureStrings, markupOf | 2,069 | ecb219ff127e |
| [src/app/guide/words.ts](src/app/guide/words.ts) | Symbols · setGuideWords, tg | 1,143 | a8ab758f1d6e |
| [src/app/heatmap/canvas.ts](src/app/heatmap/canvas.ts) | Symbols · heatRenderer, HeatCanvas, heatPlacement, shade | 15,948 | b9e8ecd48b93 |
| [src/app/heatmap/cell-menu.ts](src/app/heatmap/cell-menu.ts) | Symbols · MenuPlace, cellMenuItems, menuFooter, menuTitle | 6,827 | d1bd68519125 |
| [src/app/heatmap/coins.ts](src/app/heatmap/coins.ts) | Symbols · gridRowPrice, gridInCoins, rasterFloor | 2,188 | b29e4058d043 |
| [src/app/heatmap/dirty-textures.ts](src/app/heatmap/dirty-textures.ts) | Symbols · DirtyTextures | 2,865 | be9272729922 |
| [src/app/heatmap/gl-build.ts](src/app/heatmap/gl-build.ts) | Symbols · Building, startProgram, built, uniforms | 3,581 | 650c951d4f2b |
| [src/app/heatmap/gl.ts](src/app/heatmap/gl.ts) | Symbols · Bounds, HeatStyle, BookGlow, BookLevels | 18,549 | 00adfaefef92 |
| [src/app/heatmap/index.ts](src/app/heatmap/index.ts) | TS · index | 784 | 2fb13cf8998e |
| [src/app/heatmap/lut.ts](src/app/heatmap/lut.ts) | Symbols · HEAT_STYLES, legendBackground | 988 | 979b3f3a1186 |
| [src/app/heatmap/ramp.ts](src/app/heatmap/ramp.ts) | Symbols · HeatStyleId, Stop, stopsFor, buildLut | 1,753 | 08522860f90a |
| [src/app/heatmap/rest-card.ts](src/app/heatmap/rest-card.ts) | Symbols · REST_MS, CARD_MIN_W, SHARE_FLOOR, RowHistory | 42,178 | 253a7e926274 |
| [src/app/heatmap/scale-preview.ts](src/app/heatmap/scale-preview.ts) | Symbols · PREVIEW_CACHE_IDLE_MS, RasterPurpose, ScaleViewInput, CachedScaleMeta | 8,289 | d0fc222be50b |
| [src/app/heatmap/scales.ts](src/app/heatmap/scales.ts) | Symbols · HeatScale, HEAT_SCALES, HEAT_LIT, SCORE_SENTINEL | 23,837 | 25b51bdda6d7 |
| [src/app/heatmap/window.ts](src/app/heatmap/window.ts) | Symbols · SizeWindow, CONTRAST, clampContrast, colourWindow | 7,052 | 666f1a011304 |
| [src/app/help.ts](src/app/help.ts) | Symbols · HelpId, HelpTopic, HelpSection, HELP | 101,130 | 1d953a16213c |
| [src/app/history-url.ts](src/app/history-url.ts) | Symbols · DEFAULT_HISTORY_BASE, HISTORY_BASE, OTHER_COINS_SERVED, historyUrl | 2,170 | 79d487d49fba |
| [src/app/history-window.ts](src/app/history-window.ts) | Symbols · PhoneHistory, PHONE_HISTORY, readPhoneHistory, PHONE_RECENT_HOURS | 6,141 | e73b02d5e32a |
| [src/app/hl-net.ts](src/app/hl-net.ts) | Symbols · NET_BAR_MS, netBarMs, NetSide, NetReading | 10,616 | 6951a3960d26 |
| [src/app/hl-sides.ts](src/app/hl-sides.ts) | Symbols · HlCell, HlRow, HL_PERIOD_MS, HL_ROLLUP_MS | 29,219 | 5c5bfc7c6ebb |
| [src/app/hl-split.ts](src/app/hl-split.ts) | Symbols · HlSplit, HlUnit, HL_SPLITS, HL_UNITS | 1,637 | ee6a1c5ac65b |
| [src/app/hover-rows.ts](src/app/hover-rows.ts) | Symbols · ROW_HOLD_MS, Held, wholeShares, DepthRow | 23,044 | c51c8ba0eddd |
| [src/app/hovercard.ts](src/app/hovercard.ts) | Symbols · CARD_GAP, placeCard, HoverCard | 3,780 | ca24e1a9ce10 |
| [src/app/hub.ts](src/app/hub.ts) | Symbols · TIMEFRAMES, askedSpan, RasterScale, RasterResult | 181,858 | 1a502899ade4 |
| [src/app/i18n-load.ts](src/app/i18n-load.ts) | Symbols · loadLanguage | 1,416 | 360115d224f3 |
| [src/app/i18n.ts](src/app/i18n.ts) | Symbols · Entry, Pack, Params, Language | 6,054 | 3d3ff4d760a2 |
| [src/app/i18n/de.json](src/app/i18n/de.json) | Translation catalog · de | 724,273 | 5587e19587ba |
| [src/app/i18n/es.json](src/app/i18n/es.json) | Translation catalog · es | 723,141 | fbc77e761e0f |
| [src/app/i18n/fr.json](src/app/i18n/fr.json) | Translation catalog · fr | 746,277 | 045bcbedb068 |
| [src/app/i18n/it.json](src/app/i18n/it.json) | Translation catalog · it | 721,818 | a6bc8396bbcf |
| [src/app/i18n/ja.json](src/app/i18n/ja.json) | Translation catalog · ja | 783,368 | b3c26aeaf45d |
| [src/app/i18n/ko.json](src/app/i18n/ko.json) | Translation catalog · ko | 736,752 | 05ca9abbfbc6 |
| [src/app/i18n/pt.json](src/app/i18n/pt.json) | Translation catalog · pt | 713,320 | d39c9eee3e9b |
| [src/app/i18n/ru.json](src/app/i18n/ru.json) | Translation catalog · ru | 955,793 | 5de282b51908 |
| [src/app/i18n/tr.json](src/app/i18n/tr.json) | Translation catalog · tr | 715,894 | 4f756a87cbc4 |
| [src/app/i18n/uk.json](src/app/i18n/uk.json) | Translation catalog · uk | 945,727 | 5179972d4987 |
| [src/app/i18n/zh.json](src/app/i18n/zh.json) | Translation catalog · zh | 658,083 | 3fa792f93ae7 |
| [src/app/index.html](src/app/index.html) | HTML · index | 3,278 | 95f6c8e77146 |
| [src/app/infobox.ts](src/app/infobox.ts) | Symbols · InfoColor, InfoLine, InfoRun, InfoRow | 39,237 | 383a26700ef1 |
| [src/app/install.ts](src/app/install.ts) | Symbols · InstallButton | 7,187 | e069da030e30 |
| [src/app/kernels.ts](src/app/kernels.ts) | Symbols · Kernels, RasterArgs, loadKernels | 1,809 | 0ff8d93a4fe5 |
| [src/app/keylevels/history.ts](src/app/keylevels/history.ts) | Symbols · HistoryTarget, historyTarget, profileTarget, profileCompanion | 14,056 | f6e71e56f607 |
| [src/app/keylevels/levels.ts](src/app/keylevels/levels.ts) | Symbols · PeriodKind, PERIOD_KINDS, PeriodLines, LevelWhat | 9,936 | 2f753131f209 |
| [src/app/keylevels/paint.ts](src/app/keylevels/paint.ts) | Symbols · codeOf, rankOf, KeyTag, TAG_H | 8,305 | 3250ca37a48f |
| [src/app/keylevels/panel.ts](src/app/keylevels/panel.ts) | Symbols · buildKeyLevelPanel | 5,511 | e8584c84738d |
| [src/app/keylevels/settings.ts](src/app/keylevels/settings.ts) | Symbols · KeyLevelSettings, KEY_LEVEL_DEFAULTS, readKeyLevels, anyLine | 2,130 | aa9b23591a06 |
| [src/app/keylevels/tags.ts](src/app/keylevels/tags.ts) | Symbols · TagWish, Band, placeTags | 1,041 | 9fbe46b58902 |
| [src/app/keys-panel.ts](src/app/keys-panel.ts) | Symbols · changeText, buildKeysPanel | 10,035 | 1017f73c93cd |
| [src/app/keys.ts](src/app/keys.ts) | Symbols · KEYS_KEY, shortcuts, chosenKeys, keyCaps | 1,835 | f28f1297af0d |
| [src/app/labels.ts](src/app/labels.ts) | Symbols · LabelBox, LabelBoard | 1,124 | 5d8c324d142a |
| [src/app/layout.ts](src/app/layout.ts) | Symbols · LayoutPane, SidePane, Layout | 54,967 | 853ac94acb13 |
| [src/app/layouts/actions.ts](src/app/layouts/actions.ts) | Symbols · PaneHost, ACTIVE_KEY, LayoutActions | 12,904 | 0ee317998edb |
| [src/app/layouts/active.ts](src/app/layouts/active.ts) | Symbols · Shot, Active, shotOf, sameShot | 4,592 | 142865c0637c |
| [src/app/layouts/dock-drop.ts](src/app/layouts/dock-drop.ts) | Symbols · Box, SceneColumn, DropScene, Dragged | 3,693 | a499d2a7c84e |
| [src/app/layouts/dock-model.ts](src/app/layouts/dock-model.ts) | Symbols · Side, SIDES, SIDE_PANES, SidePaneId | 17,021 | 9bbf180364ad |
| [src/app/layouts/gallery.ts](src/app/layouts/gallery.ts) | Symbols · GalleryState, newGalleryState, thumbSvg, buildGallery | 13,843 | 5e19b80848ed |
| [src/app/layouts/layouts.ts](src/app/layouts/layouts.ts) | Symbols · LAYOUTS_KEY, PaneArrangement, SavedLayout, COLUMN_SHARE | 22,354 | 629280acd9ad |
| [src/app/layouts/maximize.ts](src/app/layouts/maximize.ts) | Symbols · ColumnPane, canMaximize, columnKey, staysMaximized | 2,237 | 2eb05091782b |
| [src/app/layouts/presets.ts](src/app/layouts/presets.ts) | Symbols · PresetId, PresetDef, PRESETS, PresetEnv | 7,218 | 848ca8e4e3f8 |
| [src/app/layouts/thumb.ts](src/app/layouts/thumb.ts) | Symbols · ThumbBox, GAP, thumbBoxes | 3,506 | 67349d8bf685 |
| [src/app/lazy.ts](src/app/lazy.ts) | Symbols · STALE_EVENT, mayReload, onStale, lazy | 2,917 | 09c66505486d |
| [src/app/levels-control.css](src/app/levels-control.css) | CSS · levels control | 16,923 | fa00c4eba437 |
| [src/app/levels-control.ts](src/app/levels-control.ts) | Symbols · LevelsAction, levelsOffers, SHEET_BELOW, losingDefinition | 57,906 | 119a66b017dd |
| [src/app/levels-look.ts](src/app/levels-look.ts) | Symbols · LookChoice, LookValue, lookValues, lookValue | 16,128 | 78ff5129def6 |
| [src/app/liq-band/liq-band.css](src/app/liq-band/liq-band.css) | CSS · liq band | 5,769 | b5ae676405ed |
| [src/app/liq-band/model.ts](src/app/liq-band/model.ts) | Symbols · BandKind, BandColumn, BandRead, Way | 21,364 | ce91dd1b66e7 |
| [src/app/liq-band/select.ts](src/app/liq-band/select.ts) | Symbols · BandRegion, BandHost, LevelSelect | 53,327 | a659dddfb9be |
| [src/app/liq-box.ts](src/app/liq-box.ts) | Symbols · dollars, liqWalletLines, stripeBoxLines, setBoxLines | 18,887 | 1bec4de279b5 |
| [src/app/liq-chips.ts](src/app/liq-chips.ts) | Symbols · WhoCell, WHO_CELLS, isGroupCell, WhatChip | 8,442 | dd56941eb8ba |
| [src/app/liq-days.ts](src/app/liq-days.ts) | Symbols · liquidationCover, WARM_MS, LiquidationDays | 9,154 | a2da373cb239 |
| [src/app/liq-heat.ts](src/app/liq-heat.ts) | Symbols · REF_PCT, HOLD_CADENCES, LOCAL_WIDEN, TOP_SHARE | 45,496 | 183b50cd0eaa |
| [src/app/liq-history-shared.ts](src/app/liq-history-shared.ts) | Symbols · sharedPriceDays, sharedLiqHistory, liqHistoryChanged, onLiqHistory | 1,620 | 418aade1a55a |
| [src/app/liq-history.ts](src/app/liq-history.ts) | Symbols · LiqAccess, LIQ_REFUSED, LiqAnswer, LiqFetch | 53,144 | 735334828d72 |
| [src/app/liq-levels.ts](src/app/liq-levels.ts) | Symbols · OLD_MS, STALE_MS, LevelsKind, LiqLevels | 109,860 | 492e18306183 |
| [src/app/liq-look-pic.ts](src/app/liq-look-pic.ts) | Symbols · STYLE_CUT, PicInk, drawLookPicture | 3,424 | 55ccb72dc6fc |
| [src/app/liq-map.ts](src/app/liq-map.ts) | Symbols · LiqSides, LIQ_SIDES, MAP_KINDS, LiqMapSettings | 26,528 | 0e5a4866ee98 |
| [src/app/liq-math.ts](src/app/liq-math.ts) | Symbols · RULER_SHARE, RULER_ROWS, rulerSpan, steadyScale | 11,267 | f73a48dc01a0 |
| [src/app/liq-paint.ts](src/app/liq-paint.ts) | Symbols · SOLID_ALPHA, CURVE_FILL, paintKindBar, paintCurveFills | 4,115 | e4ad068b2e13 |
| [src/app/liq-panel.ts](src/app/liq-panel.ts) | Symbols · holdPanelControl, releaseLiqLevelPanel, buildLiqLevelPanel | 2,864 | 1c648840f582 |
| [src/app/liq-rows.ts](src/app/liq-rows.ts) | Symbols · PriceCells, CellPair, LiqIndex, LiqRow | 13,365 | 88797252d5f4 |
| [src/app/liq-sample.ts](src/app/liq-sample.ts) | Symbols · SAMPLE, sampleMark, SAMPLE_PLACES, SampleCut | 7,045 | cd5b5bdce0db |
| [src/app/liq-schedule.ts](src/app/liq-schedule.ts) | Symbols · SNAPSHOT_DUE_MS, SNAPSHOT_LATE_MS, DUE_EVERY_MS, LATE_EVERY_MS | 8,212 | 66fab0b8a6e9 |
| [src/app/liq-split.ts](src/app/liq-split.ts) | Symbols · SPLIT_SUB_W, SPLIT_COLUMN_W, splitWidth, splitFits | 50,227 | 3fc2bac966cc |
| [src/app/liq-stripe.ts](src/app/liq-stripe.ts) | Symbols · StripeHeld, noStripeHeld, StripeColors, LaneCaption | 12,882 | 318999bf8330 |
| [src/app/liq-url.ts](src/app/liq-url.ts) | Symbols · LiqPart, LIVE_ATTRIBUTION, LIVE_ASK_MS, isLive | 14,992 | 2f010764444d |
| [src/app/liq-view.ts](src/app/liq-view.ts) | Symbols · LiqView, LiqChoice, FREE_VIEW, effectiveSplit | 24,618 | e19701777f2b |
| [src/app/liq-words.ts](src/app/liq-words.ts) | Symbols · liqRatioWords, takesRatioWords, tpRatioWords, sideTitle | 37,224 | d63fa9fab337 |
| [src/app/liquidations.ts](src/app/liquidations.ts) | Symbols · liquidationKey, LiquidationBook, LiquidationSettings, LIQUIDATION_MINIMUMS | 7,930 | 74742e46899c |
| [src/app/liquidity-signals.ts](src/app/liquidity-signals.ts) | Symbols · LiquidityTracker, createLiquidityFeature | 3,938 | 6e81fd788311 |
| [src/app/live-canvas.ts](src/app/live-canvas.ts) | Symbols · liveCanvas, isLiveCanvas, drawLiveCanvases | 1,206 | 601a876110f1 |
| [src/app/live-flows.ts](src/app/live-flows.ts) | Symbols · LiveCell, ZERO_CELL, LiveFlowRow, LiveFlowTail | 36,310 | be0e55b02634 |
| [src/app/live-lanes-words.ts](src/app/live-lanes-words.ts) | Symbols · netColor, slotSpan, LANE_TABLE_ROWS, laneTableRowCap | 19,818 | de0322510d33 |
| [src/app/live-lanes.ts](src/app/live-lanes.ts) | Symbols · FLOW_STEPS, FLOW_BAR_MIN_PX, FLOW_STEP_SLACK, FLOW_DAY_SLACK | 26,756 | 89c65a918570 |
| [src/app/look-live.ts](src/app/look-live.ts) | Symbols · LookLiveDeps, createLookLive | 7,633 | 2746bf4b8a1c |
| [src/app/look-preview-map.ts](src/app/look-preview-map.ts) | Symbols · PreviewCandle, PreviewWall, PreviewBubble, PREVIEW_MARK_PRICE | 20,753 | 81591a001082 |
| [src/app/look-preview-waves.ts](src/app/look-preview-waves.ts) | Symbols · PreviewGlassRect, PreviewWaveSource, PreviewWavesFrameInput, PreviewWavesController | 35,221 | 429e2b0faa14 |
| [src/app/look-preview.ts](src/app/look-preview.ts) | Symbols · PreviewMode, LookPreviewOptions, LookPreviewController, createLookPreview | 45,174 | 8b8ce95b0318 |
| [src/app/look-scene.ts](src/app/look-scene.ts) | Symbols · MiniCandle, MiniHeat, MiniBar, MiniScene | 12,418 | c30c8873c775 |
| [src/app/look-studio.ts](src/app/look-studio.ts) | Symbols · LookStudioCallbacks, rewritePreviewSelector, isLookStudioOpen, closeLookStudio | 75,312 | 539158db4e52 |
| [src/app/look.ts](src/app/look.ts) | Symbols · DesignPhilosophy, DesignId, LedStyle, LedGlowStyle | 18,219 | 456f3978de38 |
| [src/app/lt-lane.ts](src/app/lt-lane.ts) | Symbols · LT_REFRESH_MS, LT_RETRY_MS, LT_BUSY_MS, LT_FORGET_MS | 12,390 | b956ebba85e6 |
| [src/app/lt.ts](src/app/lt.ts) | Symbols · LtParams, LT_DEFAULTS, LT_REV4_HALF_LIFE_BP, LtStore | 13,861 | 07d0f29fded2 |
| [src/app/main.ts](src/app/main.ts) | TS · main | 119,232 | 40a3630f0c26 |
| [src/app/map-top.ts](src/app/map-top.ts) | Symbols · TOOLS_TOP, toolsH, TOOLS_SHADOW, HEAD_INSET | 7,621 | 8489ebfa57f6 |
| [src/app/market-choice.ts](src/app/market-choice.ts) | Symbols · MarketKind, CustomMarkets, NO_CUSTOM, MAX_PICKS | 6,669 | 4419fcbc989d |
| [src/app/market-features.ts](src/app/market-features.ts) | Symbols · MarketSample, MarketFeature, MarketFeatures | 1,824 | 6f2626fcaa6d |
| [src/app/market-picker.ts](src/app/market-picker.ts) | Symbols · marketPicker, bookPicker, buildOiMarketsPanel, buildBookMarketsPanel | 5,648 | 53128ab801bf |
| [src/app/measures/defs/absorption.ts](src/app/measures/defs/absorption.ts) | Symbols · ABSORPTION, absorptionAnswer | 6,361 | f1422c4c17d0 |
| [src/app/measures/defs/liquidations.ts](src/app/measures/defs/liquidations.ts) | Symbols · LIQUIDATIONS, liquidationAnswer | 5,456 | 1d400629efc4 |
| [src/app/measures/defs/oi.ts](src/app/measures/defs/oi.ts) | Symbols · OI | 6,662 | 17a61b678460 |
| [src/app/measures/defs/volume.ts](src/app/measures/defs/volume.ts) | Symbols · VOLUME | 2,608 | 12c038e294ae |
| [src/app/measures/measure.ts](src/app/measures/measure.ts) | Symbols · MetricFlags, NO_FLAGS, Completeness, Thresholds | 11,061 | dac970950fd3 |
| [src/app/measures/model.ts](src/app/measures/model.ts) | Symbols · BUCKETS_MS, BUCKET_PX, BucketLimit, bucketFor | 26,269 | 61cc7ef9d07c |
| [src/app/measures/paint.ts](src/app/measures/paint.ts) | Symbols · BandFrame, BandDraw, paintBand | 9,467 | afe28d52e170 |
| [src/app/measures/registry.ts](src/app/measures/registry.ts) | Symbols · MEASURES, ProfileMetric, PROFILE_METRICS, measureDef | 2,129 | 08da3312a36e |
| [src/app/measures/strip-orders.ts](src/app/measures/strip-orders.ts) | Symbols · StripOrders, stripOrdersOf, orderLines, WHOLE_RANGE_STEP | 10,239 | 1429f19b05b6 |
| [src/app/measures/strip.ts](src/app/measures/strip.ts) | Symbols · TopPlace, topShown, topMarks, TopProfile | 11,560 | cb67c5168ab8 |
| [src/app/measures/taker-rows.ts](src/app/measures/taker-rows.ts) | Symbols · TakerRows | 3,321 | 9595f34611cb |
| [src/app/measures/volume-strip.ts](src/app/measures/volume-strip.ts) | Symbols · StripBar, candleUsd, candleSides, candleCoins | 30,064 | 3b586a3c8504 |
| [src/app/menu.ts](src/app/menu.ts) | Symbols · MenuItem, MenuOptions, MenuHandlers, menuBoxWidth | 15,838 | 15e4398769a1 |
| [src/app/mirror.ts](src/app/mirror.ts) | Symbols · MirrorStats, BALANCED_RATIO, mirrorStats, ratioText | 10,266 | d8f3c63c6247 |
| [src/app/mobile.css](src/app/mobile.css) | CSS · mobile | 126,120 | c3f5d90f9716 |
| [src/app/net.ts](src/app/net.ts) | Symbols · getFootprint, getBootstrap, getCandles, getPriceHistory | 31,606 | 1bea2d882f80 |
| [src/app/news/entries/2026-12-07-liquidation-levels-wider.json](src/app/news/entries/2026-12-07-liquidation-levels-wider.json) | Release note · 2026-12-07-liquidation-levels-wider | 1,729 | cb6d37f62a0b |
| [src/app/news/entries/2026-12-07-pick-out-a-line.json](src/app/news/entries/2026-12-07-pick-out-a-line.json) | Release note · 2026-12-07-pick-out-a-line | 2,783 | 568f1cc0d748 |
| [src/app/news/entries/2026-12-07-pnl-positions.json](src/app/news/entries/2026-12-07-pnl-positions.json) | Release note · 2026-12-07-pnl-positions | 2,676 | 0c067d4e2528 |
| [src/app/news/entries/2026-12-08-market-orders-by-group.json](src/app/news/entries/2026-12-08-market-orders-by-group.json) | Release note · 2026-12-08-market-orders-by-group | 2,397 | 03554277f7c4 |
| [src/app/news/entries/2026-12-08-zoom-out-other-coins.json](src/app/news/entries/2026-12-08-zoom-out-other-coins.json) | Release note · 2026-12-08-zoom-out-other-coins | 1,695 | 554075b7814c |
| [src/app/news/entries/2026-12-09-selected-levels-steps.json](src/app/news/entries/2026-12-09-selected-levels-steps.json) | Release note · 2026-12-09-selected-levels-steps | 2,684 | faebfa228049 |
| [src/app/news/entries/2026-12-10-heatmap-colour-scales.json](src/app/news/entries/2026-12-10-heatmap-colour-scales.json) | Release note · 2026-12-10-heatmap-colour-scales | 3,201 | 91a10b366306 |
| [src/app/news/entries/2026-12-10-lane-shading.json](src/app/news/entries/2026-12-10-lane-shading.json) | Release note · 2026-12-10-lane-shading | 3,419 | 0a49a63481e9 |
| [src/app/news/entries/2026-12-11-cell-details.json](src/app/news/entries/2026-12-11-cell-details.json) | Release note · 2026-12-11-cell-details | 2,748 | 93515223cb0f |
| [src/app/news/entries/2026-12-13-flow-history-lights-orders.json](src/app/news/entries/2026-12-13-flow-history-lights-orders.json) | Release note · 2026-12-13-flow-history-lights-orders | 2,536 | b37d1a691a17 |
| [src/app/news/entries/2026-12-13-net-exposure.json](src/app/news/entries/2026-12-13-net-exposure.json) | Release note · 2026-12-13-net-exposure | 2,536 | 194e10fc6f1c |
| [src/app/news/entries/2026-12-13-tape-spot-perp.json](src/app/news/entries/2026-12-13-tape-spot-perp.json) | Release note · 2026-12-13-tape-spot-perp | 2,018 | 1b40d3aa28b7 |
| [src/app/news/entries/2026-12-15-positions-followed.json](src/app/news/entries/2026-12-15-positions-followed.json) | Release note · 2026-12-15-positions-followed | 3,066 | 79b769ee7426 |
| [src/app/news/entries/2026-12-16-area-position-lines.json](src/app/news/entries/2026-12-16-area-position-lines.json) | Release note · 2026-12-16-area-position-lines | 2,410 | de86cb0ab6d2 |
| [src/app/news/entries/2026-12-16-change-shortcuts.json](src/app/news/entries/2026-12-16-change-shortcuts.json) | Release note · 2026-12-16-change-shortcuts | 2,588 | df349df2f100 |
| [src/app/news/entries/2026-12-16-flow-rows-light-orders.json](src/app/news/entries/2026-12-16-flow-rows-light-orders.json) | Release note · 2026-12-16-flow-rows-light-orders | 2,465 | 1569fd0b1e70 |
| [src/app/news/entries/2026-12-16-hours-count-as-recorded.json](src/app/news/entries/2026-12-16-hours-count-as-recorded.json) | Release note · 2026-12-16-hours-count-as-recorded | 3,225 | 2bc87931fec4 |
| [src/app/news/entries/2026-12-16-last-checked.json](src/app/news/entries/2026-12-16-last-checked.json) | Release note · 2026-12-16-last-checked | 3,062 | 763bc7bf84f1 |
| [src/app/news/entries/2026-12-16-net-exposure-november.json](src/app/news/entries/2026-12-16-net-exposure-november.json) | Release note · 2026-12-16-net-exposure-november | 1,780 | 27abfe594597 |
| [src/app/news/entries/2026-12-16-no-missing-hours.json](src/app/news/entries/2026-12-16-no-missing-hours.json) | Release note · 2026-12-16-no-missing-hours | 2,829 | 55334841daa5 |
| [src/app/news/entries/2026-12-16-phone-liquidations-light.json](src/app/news/entries/2026-12-16-phone-liquidations-light.json) | Release note · 2026-12-16-phone-liquidations-light | 2,559 | b7e4e1089d28 |
| [src/app/news/entries/2026-12-16-phone-text-and-full-screen.json](src/app/news/entries/2026-12-16-phone-text-and-full-screen.json) | Release note · 2026-12-16-phone-text-and-full-screen | 2,573 | 9010e058bde4 |
| [src/app/news/entries/2026-12-16-pnl-positions-name.json](src/app/news/entries/2026-12-16-pnl-positions-name.json) | Release note · 2026-12-16-pnl-positions-name | 2,261 | 816791972363 |
| [src/app/news/entries/2026-12-16-position-lines-older-days.json](src/app/news/entries/2026-12-16-position-lines-older-days.json) | Release note · 2026-12-16-position-lines-older-days | 2,252 | 6fc12e1920c1 |
| [src/app/news/entries/2026-12-16-positions-pane-closes.json](src/app/news/entries/2026-12-16-positions-pane-closes.json) | Release note · 2026-12-16-positions-pane-closes | 2,138 | 750e1fcd714b |
| [src/app/news/entries/2026-12-16-sharp-candles.json](src/app/news/entries/2026-12-16-sharp-candles.json) | Release note · 2026-12-16-sharp-candles | 2,089 | 1127dc29e855 |
| [src/app/news/entries/2026-12-16-stock-indexes.json](src/app/news/entries/2026-12-16-stock-indexes.json) | Release note · 2026-12-16-stock-indexes | 2,344 | fef22a95dc4c |
| [src/app/news/entries/2026-12-16-whats-new.json](src/app/news/entries/2026-12-16-whats-new.json) | Release note · 2026-12-16-whats-new | 2,170 | 2c47fe5f0a05 |
| [src/app/news/entries/2026-12-17-account-size-circles.json](src/app/news/entries/2026-12-17-account-size-circles.json) | Release note · 2026-12-17-account-size-circles | 2,567 | 554c5bb13e73 |
| [src/app/news/entries/2026-12-17-by-size-rows-light.json](src/app/news/entries/2026-12-17-by-size-rows-light.json) | Release note · 2026-12-17-by-size-rows-light | 3,549 | ae5b23844139 |
| [src/app/news/entries/2026-12-17-candle-switch-note.json](src/app/news/entries/2026-12-17-candle-switch-note.json) | Release note · 2026-12-17-candle-switch-note | 3,047 | 010af28aaa08 |
| [src/app/news/entries/2026-12-17-korean-tape.json](src/app/news/entries/2026-12-17-korean-tape.json) | Release note · 2026-12-17-korean-tape | 1,725 | 48f594b9253d |
| [src/app/news/entries/2026-12-17-profit-groups-older-days.json](src/app/news/entries/2026-12-17-profit-groups-older-days.json) | Release note · 2026-12-17-profit-groups-older-days | 2,150 | 6d68aa846d14 |
| [src/app/news/entries/2026-12-17-script-tables.json](src/app/news/entries/2026-12-17-script-tables.json) | Release note · 2026-12-17-script-tables | 3,272 | 911f12acc9b6 |
| [src/app/news/entries/2026-12-17-tips-let-go.json](src/app/news/entries/2026-12-17-tips-let-go.json) | Release note · 2026-12-17-tips-let-go | 3,159 | 814da40138a9 |
| [src/app/news/entries/2026-12-17-vertical-text.json](src/app/news/entries/2026-12-17-vertical-text.json) | Release note · 2026-12-17-vertical-text | 4,261 | c5ad89d0d2f7 |
| [src/app/news/entries/2026-12-18-by-size-rows-dots.json](src/app/news/entries/2026-12-18-by-size-rows-dots.json) | Release note · 2026-12-18-by-size-rows-dots | 2,934 | 83edded48e60 |
| [src/app/news/entries/2026-12-18-combine-groups.json](src/app/news/entries/2026-12-18-combine-groups.json) | Release note · 2026-12-18-combine-groups | 2,637 | 30dd91a58586 |
| [src/app/news/entries/2026-12-18-fold-script-lines.json](src/app/news/entries/2026-12-18-fold-script-lines.json) | Release note · 2026-12-18-fold-script-lines | 3,203 | df0e4059821f |
| [src/app/news/entries/2026-12-18-fold-script-tables.json](src/app/news/entries/2026-12-18-fold-script-tables.json) | Release note · 2026-12-18-fold-script-tables | 3,115 | 95362aa9aad8 |
| [src/app/news/entries/2026-12-18-liquidation-heat-map.json](src/app/news/entries/2026-12-18-liquidation-heat-map.json) | Release note · 2026-12-18-liquidation-heat-map | 4,616 | 9b6ca8bc06d8 |
| [src/app/news/entries/2026-12-18-trader-card.json](src/app/news/entries/2026-12-18-trader-card.json) | Release note · 2026-12-18-trader-card | 3,277 | c92e0fadad93 |
| [src/app/news/entries/2026-12-19-favourite-traders.json](src/app/news/entries/2026-12-19-favourite-traders.json) | Release note · 2026-12-19-favourite-traders | 3,497 | efa751a78f5f |
| [src/app/news/entries/2026-12-19-phone-flow-day.json](src/app/news/entries/2026-12-19-phone-flow-day.json) | Release note · 2026-12-19-phone-flow-day | 2,808 | 9ff7d3773b6b |
| [src/app/news/entries/2026-12-19-who-closed-box.json](src/app/news/entries/2026-12-19-who-closed-box.json) | Release note · 2026-12-19-who-closed-box | 4,306 | 263d6a1363e2 |
| [src/app/news/entries/2026-12-20-every-circle-card.json](src/app/news/entries/2026-12-20-every-circle-card.json) | Release note · 2026-12-20-every-circle-card | 4,005 | 6519a1b796c1 |
| [src/app/news/entries/2026-12-20-faster-updates.json](src/app/news/entries/2026-12-20-faster-updates.json) | Release note · 2026-12-20-faster-updates | 3,310 | 83339c23c92d |
| [src/app/news/entries/2026-12-20-liquidation-profile.json](src/app/news/entries/2026-12-20-liquidation-profile.json) | Release note · 2026-12-20-liquidation-profile | 3,696 | 7b86051ba59a |
| [src/app/news/entries/2026-12-20-lmf-mark.json](src/app/news/entries/2026-12-20-lmf-mark.json) | Release note · 2026-12-20-lmf-mark | 2,578 | 6049ae8a57e6 |
| [src/app/news/entries/2026-12-20-range-since-count.json](src/app/news/entries/2026-12-20-range-since-count.json) | Release note · 2026-12-20-range-since-count | 4,501 | 25c1e815ddd2 |
| [src/app/news/entries/2026-12-20-selected-levels-hover.json](src/app/news/entries/2026-12-20-selected-levels-hover.json) | Release note · 2026-12-20-selected-levels-hover | 2,478 | 42ddc9c2bbf7 |
| [src/app/news/entries/2026-12-20-top-bar-customize.json](src/app/news/entries/2026-12-20-top-bar-customize.json) | Release note · 2026-12-20-top-bar-customize | 4,176 | bf1dbc73ba8c |
| [src/app/news/entries/2026-12-20-trader-curve-reading.json](src/app/news/entries/2026-12-20-trader-curve-reading.json) | Release note · 2026-12-20-trader-curve-reading | 3,396 | 65be3f8f0fd2 |
| [src/app/news/entries/2026-12-21-deck-popovers-and-focus-ring.json](src/app/news/entries/2026-12-21-deck-popovers-and-focus-ring.json) | Release note · 2026-12-21-deck-popovers-and-focus-ring | 4,491 | 04b19fe7f231 |
| [src/app/news/entries/2026-12-21-design-studio-overhaul.json](src/app/news/entries/2026-12-21-design-studio-overhaul.json) | Release note · 2026-12-21-design-studio-overhaul | 4,373 | ed1277126f9f |
| [src/app/news/entries/2026-12-21-faster-heatmap-and-analog-mixer.json](src/app/news/entries/2026-12-21-faster-heatmap-and-analog-mixer.json) | Release note · 2026-12-21-faster-heatmap-and-analog-mixer | 4,269 | 28d1022ce9e4 |
| [src/app/news/entries/2026-12-22-connect-ai-stock-indexes.json](src/app/news/entries/2026-12-22-connect-ai-stock-indexes.json) | Release note · 2026-12-22-connect-ai-stock-indexes | 2,943 | 22d9e579b99c |
| [src/app/news/entries/2026-12-22-level-styles.json](src/app/news/entries/2026-12-22-level-styles.json) | Release note · 2026-12-22-level-styles | 3,624 | ffaa91c11af8 |
| [src/app/news/entries/2026-12-22-liq-map-settings.json](src/app/news/entries/2026-12-22-liq-map-settings.json) | Release note · 2026-12-22-liq-map-settings | 4,400 | 675af8909da4 |
| [src/app/news/entries/2026-12-22-liquidations-map-off.json](src/app/news/entries/2026-12-22-liquidations-map-off.json) | Release note · 2026-12-22-liquidations-map-off | 2,261 | b2a06a3f2887 |
| [src/app/news/entries/2026-12-22-liquidations-true-prices.json](src/app/news/entries/2026-12-22-liquidations-true-prices.json) | Release note · 2026-12-22-liquidations-true-prices | 3,644 | 33bd1b9c2e9d |
| [src/app/news/entries/2026-12-22-map-compare.json](src/app/news/entries/2026-12-22-map-compare.json) | Release note · 2026-12-22-map-compare | 3,789 | 25c1fb480283 |
| [src/app/news/entries/2026-12-22-map-older-days.json](src/app/news/entries/2026-12-22-map-older-days.json) | Release note · 2026-12-22-map-older-days | 3,042 | fa72b71d874a |
| [src/app/news/entries/2026-12-22-phone-go-to.json](src/app/news/entries/2026-12-22-phone-go-to.json) | Release note · 2026-12-22-phone-go-to | 2,909 | 05c947883825 |
| [src/app/news/entries/2026-12-22-phone-map-levels.json](src/app/news/entries/2026-12-22-phone-map-levels.json) | Release note · 2026-12-22-phone-map-levels | 3,771 | 8746e5c7d2cb |
| [src/app/news/entries/2026-12-22-pop-up-glass.json](src/app/news/entries/2026-12-22-pop-up-glass.json) | Release note · 2026-12-22-pop-up-glass | 4,717 | 561819b5e33c |
| [src/app/news/entries/2026-12-22-stock-index-finer-book.json](src/app/news/entries/2026-12-22-stock-index-finer-book.json) | Release note · 2026-12-22-stock-index-finer-book | 2,216 | 7b836204fa92 |
| [src/app/news/entries/2026-12-22-studio-glass-page.json](src/app/news/entries/2026-12-22-studio-glass-page.json) | Release note · 2026-12-22-studio-glass-page | 4,293 | 27fed62362da |
| [src/app/news/entries/2026-12-22-trader-group-kept.json](src/app/news/entries/2026-12-22-trader-group-kept.json) | Release note · 2026-12-22-trader-group-kept | 3,371 | 3da10bfed625 |
| [src/app/news/entries/2026-12-22-waves-desktop.json](src/app/news/entries/2026-12-22-waves-desktop.json) | Release note · 2026-12-22-waves-desktop | 3,627 | 5b3b0eae455a |
| [src/app/news/entries/2026-12-23-flow-by-trader.json](src/app/news/entries/2026-12-23-flow-by-trader.json) | Release note · 2026-12-23-flow-by-trader | 4,188 | 24c9dd65856c |
| [src/app/news/entries/2026-12-23-lmf-mark-everywhere.json](src/app/news/entries/2026-12-23-lmf-mark-everywhere.json) | Release note · 2026-12-23-lmf-mark-everywhere | 1,850 | 31c8b99fd319 |
| [src/app/news/entries/2026-12-23-phone-book-walls.json](src/app/news/entries/2026-12-23-phone-book-walls.json) | Release note · 2026-12-23-phone-book-walls | 3,599 | c6e2d3cdb9e3 |
| [src/app/news/entries/2026-12-23-phone-pnl-positions.json](src/app/news/entries/2026-12-23-phone-pnl-positions.json) | Release note · 2026-12-23-phone-pnl-positions | 2,844 | 1ea04e870643 |
| [src/app/news/entries/2026-12-23-phone-sideways-book.json](src/app/news/entries/2026-12-23-phone-sideways-book.json) | Release note · 2026-12-23-phone-sideways-book | 1,448 | 911e4a7e9c73 |
| [src/app/news/entries/2026-12-23-phone-tabs-map-first.json](src/app/news/entries/2026-12-23-phone-tabs-map-first.json) | Release note · 2026-12-23-phone-tabs-map-first | 3,452 | 73d22a1a7f3f |
| [src/app/news/entries/2026-12-23-pointer-ripples.json](src/app/news/entries/2026-12-23-pointer-ripples.json) | Release note · 2026-12-23-pointer-ripples | 3,336 | 376a394e116e |
| [src/app/news/entries/2026-12-23-studio-real-chart.json](src/app/news/entries/2026-12-23-studio-real-chart.json) | Release note · 2026-12-23-studio-real-chart | 3,152 | cad90b96c1d3 |
| [src/app/news/entries/2026-12-23-take-profit-traders.json](src/app/news/entries/2026-12-23-take-profit-traders.json) | Release note · 2026-12-23-take-profit-traders | 4,610 | eb38895cd3dc |
| [src/app/news/entries/2026-12-23-tape-by-trader.json](src/app/news/entries/2026-12-23-tape-by-trader.json) | Release note · 2026-12-23-tape-by-trader | 4,390 | 38cd9aa5ee3b |
| [src/app/news/entries/2026-12-28-india-gex.json](src/app/news/entries/2026-12-28-india-gex.json) | Release note · 2026-12-28-india-gex | 2,248 | dfc964579dc7 |
| [src/app/news/news.ts](src/app/news/news.ts) | Symbols · KINDS, NewsKind, NewsSource, NewsEntry | 4,888 | 72e5bfb24900 |
| [src/app/news/panel.ts](src/app/news/panel.ts) | Symbols · loadNews, toggleNews | 4,163 | 9a74b7e351dc |
| [src/app/news/seen.ts](src/app/news/seen.ts) | Symbols · BUILT_IN, readSeen, together, NewsSeen | 3,457 | 9876d8b2deb6 |
| [src/app/notify/channels.ts](src/app/notify/channels.ts) | Symbols · Request, Answer, Outcome, Problem | 8,432 | c7dd908c9e37 |
| [src/app/notify/delivery.ts](src/app/notify/delivery.ts) | Symbols · ChannelId, Outgoing, Sender, DeliveryEntry | 8,928 | 4e993c8b2bef |
| [src/app/notify/desktop.ts](src/app/notify/desktop.ts) | Symbols · desktopPermission, askDesktop, popUp | 2,624 | d27dda61f00e |
| [src/app/notify/notify.ts](src/app/notify/notify.ts) | Symbols · PhoneChannel, offered, chartUrl, messageOf | 11,184 | b793343c7179 |
| [src/app/notify/panel.ts](src/app/notify/panel.ts) | Symbols · buildNotifyPanel | 16,403 | 0df912d887f9 |
| [src/app/notify/send.worker.ts](src/app/notify/send.worker.ts) | TS · send.worker | 2,343 | 0d1e448e9ac2 |
| [src/app/notify/sender.ts](src/app/notify/sender.ts) | Symbols · SenderLock | 2,787 | e0167858f53c |
| [src/app/notify/settings.ts](src/app/notify/settings.ts) | Symbols · NOTIFY_KEY, notifyKey, TelegramChannel, NtfyChannel | 7,498 | 082d363a43cd |
| [src/app/notify/transport.ts](src/app/notify/transport.ts) | Symbols · Transport | 3,857 | 3bd5e518f822 |
| [src/app/oi-change.ts](src/app/oi-change.ts) | Symbols · oiDeltas, oiDeltaByTime, OiPart, oiTail | 12,405 | c71903929aab |
| [src/app/oi-fine.ts](src/app/oi-fine.ts) | Symbols · OI_FINE_MS, OI_FINE_SERVER_MS, fundingReachMs, fundingFineId | 6,165 | 5ebd9b39e5d4 |
| [src/app/oi-push.ts](src/app/oi-push.ts) | Symbols · OiPush, takeOiPushes, applyOiReading, oiPushValue | 3,679 | 7eb53adad214 |
| [src/app/oi-source.ts](src/app/oi-source.ts) | Symbols · OiCandidate, weakOi, pickOi | 1,038 | c5cdfabf43ac |
| [src/app/orb-candles.ts](src/app/orb-candles.ts) | Symbols · showCandles | 8,736 | 04e09fdba8d0 |
| [src/app/order-side.ts](src/app/order-side.ts) | Symbols · OrderSide, levelsOrderSide, DepthSides, depthOrderSides | 3,292 | 6c2f55642dfc |
| [src/app/paced-get.ts](src/app/paced-get.ts) | Symbols · PacingOptions, saysTooMany, pacedFetcher | 3,688 | 6d0f1d2541fa |
| [src/app/pane-tune.ts](src/app/pane-tune.ts) | Symbols · settingsIcon, READOUT_MIN_PX, Tune, foldCount | 7,079 | 8f6f5ca54f08 |
| [src/app/panes/bar-stats.ts](src/app/panes/bar-stats.ts) | Symbols · sizeBucketLabels, StatInput, StatScale, StatGroup | 71,251 | 7d7cb18e0eb0 |
| [src/app/panes/book-cues.ts](src/app/panes/book-cues.ts) | Symbols · TAU_FRESH_MS, ZONE_STEPS, MERGE_FINEST, LV_STEPS | 76,368 | 4cde8213ec04 |
| [src/app/panes/book-venues.ts](src/app/panes/book-venues.ts) | Symbols · BookVenues | 4,497 | f14afa540dd5 |
| [src/app/panes/candle-pane.ts](src/app/panes/candle-pane.ts) | Symbols · CandlePane | 53,495 | 36fb647b9650 |
| [src/app/panes/column-read.ts](src/app/panes/column-read.ts) | Symbols · COLUMN_MIN_PX, columnAlpha, paintColumn | 1,919 | cf32d4431191 |
| [src/app/panes/cvd-pane.ts](src/app/panes/cvd-pane.ts) | Symbols · TraderFeed, CvdSnapshot, CvdPane | 124,503 | f09aad38b127 |
| [src/app/panes/cvd-strip.ts](src/app/panes/cvd-strip.ts) | Symbols · CircleBatch, StripSnapshot, CvdStrip | 23,230 | 735204c839cf |
| [src/app/panes/delta-pane.ts](src/app/panes/delta-pane.ts) | Symbols · deltaHeldKey, deltaCardLines, DeltaPane, DeltaRow | 41,145 | 4aa533e2652f |
| [src/app/panes/depth-gaps.ts](src/app/panes/depth-gaps.ts) | Symbols · LiqGap, gapText, gapMark, hyperTrackers | 11,364 | c31c9ef940a3 |
| [src/app/panes/depth-lens.ts](src/app/panes/depth-lens.ts) | Symbols · LensSpec, ringWidths, lensWeights, warpColumns | 5,324 | 0e13dc3c0451 |
| [src/app/panes/depth-look.ts](src/app/panes/depth-look.ts) | Symbols · DepthLook, depthLook, BandInput, paintBands | 27,099 | 975dff255ec6 |
| [src/app/panes/flow-link.ts](src/app/panes/flow-link.ts) | Symbols · LinkedMark, LinkScene, isPrint, FlowLink | 19,887 | a39d56197f90 |
| [src/app/panes/footprint.ts](src/app/panes/footprint.ts) | Symbols · validStats, readBar, venueOrderOf, FOOTPRINT_POLICY | 50,286 | ca8e90bf5579 |
| [src/app/panes/funding-pane.ts](src/app/panes/funding-pane.ts) | Symbols · markHour, reachSpan, rateText, rateTicks | 56,582 | 6c36407365e3 |
| [src/app/panes/go-to.ts](src/app/panes/go-to.ts) | Symbols · GO_TO_PAD, CENTER_PRICE_SPAN_MIN, CENTER_PRICE_SPAN_MAX, CENTER_PRICE_SPAN_DEFAULT | 5,458 | 12309cbd132e |
| [src/app/panes/heat-pane.ts](src/app/panes/heat-pane.ts) | Symbols · PROFILE_STRIP_W, setCompactGutters, tradedShown, sideColumns | 669,128 | 9de90757f81f |
| [src/app/panes/heat-zoom.ts](src/app/panes/heat-zoom.ts) | Symbols · MapRegion, regionAt, wheelAxes, holdPixel | 16,110 | 0165cec6cec2 |
| [src/app/panes/ladder-cue-layer.ts](src/app/panes/ladder-cue-layer.ts) | Symbols · CUE_FLOOR_USD, CONTACT_MIN_USD, CueHost, CueLayout | 17,145 | 4782fede23ea |
| [src/app/panes/ladder-cue-paint.ts](src/app/panes/ladder-cue-paint.ts) | Symbols · Box, WASH_UP, cueBox, markBox | 11,430 | e4c6ecd45716 |
| [src/app/panes/ladder-cue-settings.ts](src/app/panes/ladder-cue-settings.ts) | Symbols · CUE_LOOKS, CueLookSetting, HEAT_KINDS, HeatKind | 2,662 | 1f4c9e2623db |
| [src/app/panes/ladder-cues.ts](src/app/panes/ladder-cues.ts) | Symbols · CUE_LIFE_MS, CONTACT_LIFE_MS, MARK_LIFE_MS, CREST_MS | 30,654 | 0c7a91a11c34 |
| [src/app/panes/ladder-curves.ts](src/app/panes/ladder-curves.ts) | Symbols · CURVE_HOLD_MS, CURVE_HIT_PX, lineFraction, lineTicks | 15,929 | caa7bd15c05f |
| [src/app/panes/ladder-info.ts](src/app/panes/ladder-info.ts) | Symbols · byPublication, latestRowChange, LevelFacts, ChangeFact | 10,992 | 08808fa3b8e4 |
| [src/app/panes/ladder-pane.ts](src/app/panes/ladder-pane.ts) | Symbols · LadderPane | 112,249 | 244032e35b89 |
| [src/app/panes/ladder-pieces.ts](src/app/panes/ladder-pieces.ts) | Symbols · BarPiece, barPieces, pieceAt, rankVenues | 4,229 | 8dc4d8ad1f28 |
| [src/app/panes/ladder-weight.ts](src/app/panes/ladder-weight.ts) | Symbols · LadderLength, readLadderLength, DISTANCE_SHARE, WEIGHT_MAX | 3,349 | 22b724c897a8 |
| [src/app/panes/ladder-zoom.ts](src/app/panes/ladder-zoom.ts) | Symbols · GROUPS, ZOOM_STEPS, groupsFor, stepBy | 10,346 | 615d22f5e2f2 |
| [src/app/panes/levels-data.ts](src/app/panes/levels-data.ts) | Symbols · Grouped, MAX_BINS, groupLevels, groupSpan | 12,498 | 31861ccd19b5 |
| [src/app/panes/line-isolate.ts](src/app/panes/line-isolate.ts) | Symbols · LINE_PANES, LinePane, HiddenLines, readHiddenLines | 7,029 | 092b68d14d4c |
| [src/app/panes/line-menu.ts](src/app/panes/line-menu.ts) | Symbols · MenuLine, LineMenuHost, LineMenu | 3,347 | 6812f44ff9e2 |
| [src/app/panes/liq-pane.ts](src/app/panes/liq-pane.ts) | Symbols · LiqPane | 91,017 | 2cf1e4368b5e |
| [src/app/panes/lower-panes.ts](src/app/panes/lower-panes.ts) | Symbols · setHtml, setText, TimePane, oiSourceText | 263,743 | 78c87167c068 |
| [src/app/panes/ls-pane.ts](src/app/panes/ls-pane.ts) | Symbols · lsIds, hlApplies, lsEmptyWhy, hlCardLines | 80,438 | c03c4249db7f |
| [src/app/panes/ls-window.ts](src/app/panes/ls-window.ts) | Symbols · HOLD_PERIODS, stepEnd, populationText, LsHeld | 15,673 | 758911597f68 |
| [src/app/panes/oi-group.ts](src/app/panes/oi-group.ts) | Symbols · OiGrouped, drawnStart, groupBars, groupParts | 10,707 | f59c575c7c97 |
| [src/app/panes/oi-long.ts](src/app/panes/oi-long.ts) | Symbols · OI_LONG_RETRY_MS, OI_LONG_DEADLINE_MS, oiLongPeriod, OiLongAnchor | 11,810 | 6346cee53e9f |
| [src/app/panes/pane-cards.ts](src/app/panes/pane-cards.ts) | Symbols · rankWords, DepthHistoryLines, depthColumns, depthKey | 25,986 | 24f5e43926f5 |
| [src/app/panes/pane-frames.ts](src/app/panes/pane-frames.ts) | Symbols · PaneJob, FRAME_BUDGET_MS, FRESH_MS, MAX_WAIT | 6,305 | 94a74d59b7dd |
| [src/app/panes/pane-table.ts](src/app/panes/pane-table.ts) | Symbols · TableCell, BOX_W, TableSpec, TableRoom | 50,472 | fd35f8474eda |
| [src/app/panes/positions-pane.ts](src/app/panes/positions-pane.ts) | Symbols · PositionsPane | 110,578 | 4b169a741715 |
| [src/app/panes/pull-stack.ts](src/app/panes/pull-stack.ts) | Symbols · PULL_WINDOWS, PullWindow, readPullWindow, RING | 12,275 | cf9a66f6b1b2 |
| [src/app/panes/retained-rows.ts](src/app/panes/retained-rows.ts) | Symbols · RowItem, RetainedRows | 6,364 | 6900a2903155 |
| [src/app/panes/row-marks.ts](src/app/panes/row-marks.ts) | Symbols · RowFound, rowGrow, rowRadius, SUM_R | 10,109 | d8f12d4b4568 |
| [src/app/panes/script-pane.ts](src/app/panes/script-pane.ts) | Symbols · ScriptPane | 102,836 | 29603821d1bf |
| [src/app/panes/size-history-pane.ts](src/app/panes/size-history-pane.ts) | Symbols · sizeTableRows, SizeHistoryPane | 37,052 | 97bffc4c6c1f |
| [src/app/panes/strip.ts](src/app/panes/strip.ts) | Symbols · StripRows, Strip | 11,362 | dc51025b6f7a |
| [src/app/panes/trades-blocks.ts](src/app/panes/trades-blocks.ts) | Symbols · LIST_W, wideEnough, blockColumns, BlockList | 42,170 | 23cf737e4c29 |
| [src/app/panes/trades-inspector.ts](src/app/panes/trades-inspector.ts) | Symbols · Tone, InspectorModel, ListedOrder, BlockLiquidations | 12,514 | 8d500ad6c1c8 |
| [src/app/panes/trades-liq-strip.ts](src/app/panes/trades-liq-strip.ts) | Symbols · LiqStrip | 7,251 | 4823b22f102d |
| [src/app/panes/trades-orders.ts](src/app/panes/trades-orders.ts) | Symbols · TINT_TOP_DARK, OrderList | 62,725 | e031044c7b28 |
| [src/app/panes/trades-traders.ts](src/app/panes/trades-traders.ts) | Symbols · PairFeed, TraderColumns | 26,553 | e7b41298991c |
| [src/app/panes/trades-view.ts](src/app/panes/trades-view.ts) | Symbols · unitLabel, TradesView, refRank | 56,965 | b5eacecf7d31 |
| [src/app/phone-full.ts](src/app/phone-full.ts) | Symbols · FullHost, PhoneFull, DoubleTap | 4,805 | 344b70c578f4 |
| [src/app/pixel-ratio.ts](src/app/pixel-ratio.ts) | Symbols · screenRatio, pixelRatio, deviceLength, Sharpened | 3,583 | aba02162b172 |
| [src/app/placement.ts](src/app/placement.ts) | Symbols · Box, View, Side, Placement | 6,118 | 374fa3dff7e5 |
| [src/app/plus/arrival.ts](src/app/plus/arrival.ts) | Symbols · ARRIVAL_SECONDS, ArrivalClock, ArrivalVia, countsDown | 9,602 | 5327f9b1dca1 |
| [src/app/plus/boot.ts](src/app/plus/boot.ts) | TS · boot | 421 | 69423052a60d |
| [src/app/plus/config.ts](src/app/plus/config.ts) | Symbols · DAY_MS, FREE_DAYS, freeFrom, PLUS_API | 10,849 | 2c5a601d963f |
| [src/app/plus/demo-levels.ts](src/app/plus/demo-levels.ts) | Symbols · demoLevels, demoControl | 2,022 | 920b077fa89c |
| [src/app/plus/demo/chart.ts](src/app/plus/demo/chart.ts) | Symbols · chartHeight, Layout, layoutFor, Chart | 26,940 | 313282b59735 |
| [src/app/plus/demo/control.ts](src/app/plus/demo/control.ts) | Symbols · builtInControl | 4,145 | c03a92016429 |
| [src/app/plus/demo/data.ts](src/app/plus/demo/data.ts) | Symbols · SEED, NOW_PRICE, HH, SNAP_HH | 12,691 | d5d5a6c8cbce |
| [src/app/plus/demo/demo.css](src/app/plus/demo/demo.css) | CSS · demo | 34,789 | 9c76c150a914 |
| [src/app/plus/demo/demo.ts](src/app/plus/demo/demo.ts) | Symbols · DemoControl, DemoOptions, DemoHandle, mountDemo | 21,751 | b5e92f92a2df |
| [src/app/plus/demo/index.ts](src/app/plus/demo/index.ts) | TS · index | 1,202 | c37b3aa9e06b |
| [src/app/plus/demo/model.ts](src/app/plus/demo/model.ts) | Symbols · DemoView, Weights, weightsOf, sameWeights | 10,069 | 93951af9339c |
| [src/app/plus/demo/positions.ts](src/app/plus/demo/positions.ts) | Symbols · BLOCK_HH, BLOCKS, DAY_HH, dotRadius | 7,614 | 09ff316e17ee |
| [src/app/plus/demo/scenes.ts](src/app/plus/demo/scenes.ts) | Symbols · SceneStep, Scene, SCENES, TIERS_SCENES | 8,545 | 570d7e05ef74 |
| [src/app/plus/demo/side-model.ts](src/app/plus/demo/side-model.ts) | Symbols · SideGroup, SideView, SIDE_VIEWS, SideRow | 2,777 | b7ae961f7dbd |
| [src/app/plus/demo/side.ts](src/app/plus/demo/side.ts) | Symbols · SIDE_STEPS, sideAgain, mountSide | 5,558 | b5d76b8b4c56 |
| [src/app/plus/demo/store.ts](src/app/plus/demo/store.ts) | Symbols · DemoTraders, DemoKind, DemoLevels, DemoStore | 3,305 | bef9d4d07675 |
| [src/app/plus/demo/svg.ts](src/app/plus/demo/svg.ts) | Symbols · sv, add, text, money | 3,957 | 0b7447684ad2 |
| [src/app/plus/demo/visuals.ts](src/app/plus/demo/visuals.ts) | Symbols · VisualHosts, mountVisuals | 42,859 | 393f60f9851a |
| [src/app/plus/index.html](src/app/plus/index.html) | HTML · index | 921 | d4a8630599b2 |
| [src/app/plus/key.css](src/app/plus/key.css) | CSS · key | 5,366 | 9b881953c121 |
| [src/app/plus/key.ts](src/app/plus/key.ts) | Symbols · plusDate, KeyAnswer, KeyOutcome, invalidText | 12,591 | 5513266f3006 |
| [src/app/plus/link.ts](src/app/plus/link.ts) | Symbols · LINK_EARLY_MS, LINK_LONGEST_MS, LINK_FAILED_MS, LINK_WAIT_MIN_MS | 20,666 | 8b887b59f250 |
| [src/app/plus/modal.ts](src/app/plus/modal.ts) | Symbols · sheetKey | 663 | b855bcbc46ba |
| [src/app/plus/name.ts](src/app/plus/name.ts) | Symbols · PLUS_NAME | 98 | eee282eebf4a |
| [src/app/plus/page-flow.ts](src/app/plus/page-flow.ts) | Symbols · Answer, Ask, LOOKED, cannotHere | 19,223 | c521520dbeb8 |
| [src/app/plus/page-top.ts](src/app/plus/page-top.ts) | Symbols · buyingFor, money, waitingNote, waitingButton | 7,862 | 840cc29df8d9 |
| [src/app/plus/page.css](src/app/plus/page.css) | CSS · page | 11,766 | 6d2e823d0b50 |
| [src/app/plus/page.ts](src/app/plus/page.ts) | TS · page | 42,088 | 727f3099b6a0 |
| [src/app/plus/paid.ts](src/app/plus/paid.ts) | Symbols · Paid, PaidStore | 6,474 | e3a57bed2bf3 |
| [src/app/plus/panel.ts](src/app/plus/panel.ts) | Symbols · plusButtonAction, PopUi, PopAction, PopView | 39,374 | de90d2892f9d |
| [src/app/plus/pass.ts](src/app/plus/pass.ts) | Symbols · PLUS_STORE, PLUS_GEN_STORE, Held, Grant | 73,785 | 06c7ab0795d6 |
| [src/app/plus/patreon-return.ts](src/app/plus/patreon-return.ts) | Symbols · ATTEMPT_PARAM, PatreonReturn, readReturn, PATREON_STARTED | 3,906 | e19452b23a42 |
| [src/app/plus/patreon.ts](src/app/plus/patreon.ts) | Symbols · returnAddress, patreonStartUrl, localLogin, challengeOf | 37,443 | 885238f88152 |
| [src/app/plus/plus-db.ts](src/app/plus/plus-db.ts) | Symbols · PLUS_DB, OPEN_TIMEOUT_MS, SEED_KEY, SEED_SHAPE | 17,019 | 5f1db4e89b92 |
| [src/app/plus/present.css](src/app/plus/present.css) | CSS · present | 3,992 | 788e1b6708f2 |
| [src/app/plus/present.ts](src/app/plus/present.ts) | Symbols · SITE, SITE_PLUS, SITE_LEGAL, SOURCE | 12,048 | c4b75d453c4a |
| [src/app/plus/request-timeout.ts](src/app/plus/request-timeout.ts) | Symbols · REQUEST_TIMEOUT_MS, withTimeout | 1,378 | e3a11f3abf08 |
| [src/app/plus/schedule.ts](src/app/plus/schedule.ts) | Symbols · BACKOFF_MS, ATTEMPT_MS, Clocks, pageClocks | 7,338 | 5f1237ea752b |
| [src/app/plus/sheet-entry.ts](src/app/plus/sheet-entry.ts) | TS · sheet entry | 1,384 | 15e7df630611 |
| [src/app/plus/sheet.css](src/app/plus/sheet.css) | CSS · sheet | 12,729 | 1e26a6e0c979 |
| [src/app/plus/sheet.ts](src/app/plus/sheet.ts) | Symbols · sheetOpen, closeSheet, DemoMount, demoWith | 18,756 | 8ef2505b6b1b |
| [src/app/plus/tiers.ts](src/app/plus/tiers.ts) | Symbols · TierStanding, tierStanding, plusLit, depthHistoryPass | 3,435 | 972933f00f84 |
| [src/app/positions/day-price.ts](src/app/positions/day-price.ts) | Symbols · ReadBars, DayPrices | 3,744 | fd60d4264a57 |
| [src/app/positions/detail-table.ts](src/app/positions/detail-table.ts) | Symbols · usdShort, bandName, shareText, splitPaint | 14,192 | 62d0799d3fb5 |
| [src/app/positions/detail.ts](src/app/positions/detail.ts) | Symbols · SIZE_EDGES_SHORT, SIZE_EDGES, SIZE_EDGES_FINE, SizeRow | 7,527 | e58e7bf577ec |
| [src/app/positions/flow-range-card.ts](src/app/positions/flow-range-card.ts) | Symbols · FlowRangeInput, FlowRangeCard | 12,162 | f178888054a2 |
| [src/app/positions/format.ts](src/app/positions/format.ts) | Symbols · POSITIONS_FORMAT, DAY_MS, BLOCK_MS, BLOCKS_A_DAY | 20,086 | 5d059aad7640 |
| [src/app/positions/gl-dots.ts](src/app/positions/gl-dots.ts) | Symbols · GlDots | 9,600 | d110ae650eac |
| [src/app/positions/group-circles.ts](src/app/positions/group-circles.ts) | Symbols · Told, circlesOf, unlitWords, CHECK_BACK_MS | 7,988 | 8908c37b61db |
| [src/app/positions/group-pick.ts](src/app/positions/group-pick.ts) | Symbols · GroupPick | 7,865 | c68347acb328 |
| [src/app/positions/group-strip.ts](src/app/positions/group-strip.ts) | Symbols · StripBar, GroupStrip, stripBarsOf, stripBoxOf | 5,671 | 914490b21be6 |
| [src/app/positions/group-words.ts](src/app/positions/group-words.ts) | Symbols · keyOfBand, groupLabel, groupChoices, bandChoices | 4,955 | b2153e99dfcd |
| [src/app/positions/groups-panel.ts](src/app/positions/groups-panel.ts) | Symbols · groupsButtonText, groupRowFigure, ladderReach, PanelBand | 24,695 | 5a6187638ae2 |
| [src/app/positions/hover.ts](src/app/positions/hover.ts) | Symbols · DotHit, dotAt, profitAt, dotLines | 9,476 | 552f78df7056 |
| [src/app/positions/inspector.ts](src/app/positions/inspector.ts) | Symbols · utcDay, blockTime, countText, cutoffNote | 18,780 | ab1fd30dfe9b |
| [src/app/positions/layer.ts](src/app/positions/layer.ts) | Symbols · CLOSED_KEEPS, LitSpan, LitPick, Sets | 30,133 | fbbb0442b968 |
| [src/app/positions/legend.ts](src/app/positions/legend.ts) | Symbols · LegendBlock, legendTitle, BarCircles, barSentence | 12,933 | 2110cb5131bf |
| [src/app/positions/life-figure.ts](src/app/positions/life-figure.ts) | Symbols · lifeFigure | 3,981 | 4161ff560133 |
| [src/app/positions/life-path.ts](src/app/positions/life-path.ts) | Symbols · LifePath, LifeEnd, lifePath, clipPath | 12,379 | 734983078cb3 |
| [src/app/positions/life-words.ts](src/app/positions/life-words.ts) | Symbols · lastedText, LIFE_STALE_MS, isStale, lifeLines | 9,078 | 52da3048d431 |
| [src/app/positions/live-orders.ts](src/app/positions/live-orders.ts) | Symbols · DID, Did, LiveOrder, LivePosition | 36,490 | f6fcc7657015 |
| [src/app/positions/lives-source.ts](src/app/positions/lives-source.ts) | Symbols · LIVES_DAYS, LivesUrls, livesUrls, livesPreview | 13,900 | df2827d4b95e |
| [src/app/positions/lives.ts](src/app/positions/lives.ts) | Symbols · MAX_LIVES, LifeRows, LifeDay, LifeSince | 21,247 | 013f7751dce9 |
| [src/app/positions/minute-price.ts](src/app/positions/minute-price.ts) | Symbols · minutePrice | 1,302 | 1d0a902a2932 |
| [src/app/positions/model.ts](src/app/positions/model.ts) | Symbols · BandGroup, PresetGroup, SizeGroup, ComboGroup | 30,153 | 91cb035e8b7b |
| [src/app/positions/positions.css](src/app/positions/positions.css) | CSS · positions | 22,785 | bf8303e72cdb |
| [src/app/positions/positions.ts](src/app/positions/positions.ts) | Symbols · PointedDot, PositionsEnv, Pointed, RING_PX | 75,636 | 1b4d6e52a962 |
| [src/app/positions/range-card.ts](src/app/positions/range-card.ts) | Symbols · PositionsRange | 35,010 | b5b8b43656be |
| [src/app/positions/range.ts](src/app/positions/range.ts) | Symbols · RangeSpan, Picked, SideSum, EntrySum | 28,908 | 2cb6565e6881 |
| [src/app/positions/settings.ts](src/app/positions/settings.ts) | Symbols · POSITIONS_STORE, PositionsView, PositionsSettings, PositionsDetail | 6,486 | 5b9e542df9a9 |
| [src/app/positions/source.ts](src/app/positions/source.ts) | Symbols · PositionsUrls, positionsUrls, TODAY_EVERY_MS, TODAY_FLOOR_MS | 33,049 | 95d025a5ecc8 |
| [src/app/positions/splat.ts](src/app/positions/splat.ts) | Symbols · DEPTH_ONE, depthOf, DotLook, Rgb | 15,042 | a79521c59d3c |
| [src/app/positions/switch.ts](src/app/positions/switch.ts) | Symbols · PositionsSwitch, positionsSwitch, pressPositions, positionsStand | 2,783 | 1b33f5a7db7d |
| [src/app/positions/toggle.ts](src/app/positions/toggle.ts) | Symbols · positionsTip, minSizeTip, PositionsToggle, FavouritesPanel | 11,965 | 7f0c8308d9a6 |
| [src/app/positions/traces-paint.ts](src/app/positions/traces-paint.ts) | Symbols · TraceGeom, FullGeom, Seg, TracesDraw | 11,503 | e512fb1fa150 |
| [src/app/positions/traces-words.ts](src/app/positions/traces-words.ts) | Symbols · openWords, HowLine, HowWords, howWords | 4,845 | eecbe6375400 |
| [src/app/positions/traces.ts](src/app/positions/traces.ts) | Symbols · TraceBox, Member, memberKey, inBox | 11,312 | 474aff6190cb |
| [src/app/positions/trader/card.ts](src/app/positions/trader/card.ts) | Symbols · TraderRings, TraderCardDeps, Clicked, liveRowFacts | 42,008 | b69fe9ecfcbc |
| [src/app/positions/trader/favourite-source.ts](src/app/positions/trader/favourite-source.ts) | Symbols · FAVOURITE_REFRESH_MS, FAVOURITE_BUSY_MS, FAVOURITE_FAILED_MS, FAVOURITE_CONCURRENCY | 6,799 | dd3d130b6247 |
| [src/app/positions/trader/favourites.ts](src/app/positions/trader/favourites.ts) | Symbols · Favourite, FAVOURITES_MAX, FAVOURITES_STORE, FAVOURITE_STAR_RADIUS | 12,261 | 153bf06fe360 |
| [src/app/positions/trader/model.ts](src/app/positions/trader/model.ts) | Symbols · LifeKey, lifeKey, liveKey, TraderAnswer | 13,488 | a93d8ad225c9 |
| [src/app/positions/trader/source.ts](src/app/positions/trader/source.ts) | Symbols · MORE_DAYS, DayRead, Asked, TraderSource | 5,728 | c4aa049a7082 |
| [src/app/positions/words.ts](src/app/positions/words.ts) | Symbols · positionsStatus | 1,291 | 99641427bf58 |
| [src/app/price-days.ts](src/app/price-days.ts) | Symbols · PriceRow, readPriceDay, joinCells, priceRowsOf | 12,450 | 65333d7dc9dd |
| [src/app/price-history.ts](src/app/price-history.ts) | Symbols · PriceWindow, PriceReader, priceOverviewNeeded, candlePriceRange | 17,887 | 9445037760fc |
| [src/app/price-line.ts](src/app/price-line.ts) | Symbols · CANDLE_LINE_PX, LinePoint, LINE_POINT_PX, thinLine | 4,460 | 56f99fb354cd |
| [src/app/prints.ts](src/app/prints.ts) | Symbols · WirePrint, Print, fromWire, printKey | 17,589 | 904f431b8bde |
| [src/app/public/404.html](src/app/public/404.html) | HTML · 404 | 675 | 901b09d84ae7 |
| [src/app/public/_headers](src/app/public/_headers) | File · headers | 989 | 591b8447be26 |
| [src/app/public/coins.json](src/app/public/coins.json) | JSON keys · version, builtAt, lists, coins | 75,268 | cdbe38d4ba28 |
| [src/app/public/icons/icon-192.png](src/app/public/icons/icon-192.png) | Asset · icon-192 | 515 | 4fdfb91128ae |
| [src/app/public/icons/icon-192.svg](src/app/public/icons/icon-192.svg) | Asset · icon-192 | 359 | 87ee13c761b5 |
| [src/app/public/icons/icon-512.png](src/app/public/icons/icon-512.png) | Asset · icon-512 | 2,103 | fee5148846a8 |
| [src/app/public/icons/icon-512.svg](src/app/public/icons/icon-512.svg) | Asset · icon-512 | 359 | 9063d99686f7 |
| [src/app/public/icons/icon.svg](src/app/public/icons/icon.svg) | Asset · icon | 359 | 9063d99686f7 |
| [src/app/public/llms.txt](src/app/public/llms.txt) | TXT · llms | 1,862 | 29a1ebfe896a |
| [src/app/public/manifest.webmanifest](src/app/public/manifest.webmanifest) | WEBMANIFEST · manifest | 700 | d83432668b0c |
| [src/app/public/privacy/index.html](src/app/public/privacy/index.html) | HTML · index | 5,966 | 584a5260df87 |
| [src/app/public/refunds/index.html](src/app/public/refunds/index.html) | HTML · index | 2,432 | a36673499823 |
| [src/app/public/script-reference.md](src/app/public/script-reference.md) | LiquidityMapperFast script language (version 5) | 31,672 | 987751dc3436 |
| [src/app/public/scripts.json](src/app/public/scripts.json) | JSON keys · name, version, language, reference | 34,209 | 7db2329db91d |
| [src/app/public/terms/index.html](src/app/public/terms/index.html) | HTML · index | 6,362 | 62b7e37c1996 |
| [src/app/quiet.ts](src/app/quiet.ts) | Symbols · track, trackedFetch, quietMs, resetQuiet | 1,992 | a7546484c136 |
| [src/app/range/bars-lines.ts](src/app/range/bars-lines.ts) | Symbols · BarsPaneHeld, BarsFigure, BarsStretch, barsStretch | 27,685 | 9b04cfdd3af4 |
| [src/app/range/delta-lines.ts](src/app/range/delta-lines.ts) | Symbols · DELTA_SHARE_MIN, DeltaPaneHeld, DeltaStretch, deltaStretch | 27,271 | 759e0cf27a82 |
| [src/app/range/depth-lines.ts](src/app/range/depth-lines.ts) | Symbols · DepthLiqRow, LIQ_HOLD, DepthPaneHeld, depthHeldKey | 27,385 | 1715ea2c2773 |
| [src/app/range/funding-lines.ts](src/app/range/funding-lines.ts) | Symbols · FundingPaneHeld, fundingHeldKey, FundingStretch, fundingStretch | 22,225 | d7fafd753066 |
| [src/app/range/ls-lines.ts](src/app/range/ls-lines.ts) | Symbols · LsPaneHeld, LsHlHeld, lsHeldKey, LsVenueStretch | 31,669 | 0307e1b74ad6 |
| [src/app/range/lt-lines.ts](src/app/range/lt-lines.ts) | Symbols · LtPaneHeld, ltHeldKey, LtStretch, Side | 21,719 | 5a68b4ad3c0a |
| [src/app/range/oi-lines.ts](src/app/range/oi-lines.ts) | Symbols · OiPaneHeld, OiLiquidations, stretchBars, amount | 27,856 | 67b3d636e5f4 |
| [src/app/range/oi-summary.ts](src/app/range/oi-summary.ts) | Symbols · OiStretchInput, OiWho, OiVenueChange, OiStretch | 15,220 | 3b44f65acb5a |
| [src/app/range/provider.ts](src/app/range/provider.ts) | Symbols · RangeProvider | 1,104 | 22476dfd0ddc |
| [src/app/range/script-lines.ts](src/app/range/script-lines.ts) | Symbols · ScriptRowHeld, ScriptPaneHeld, scriptHeldKey, ScriptRowInput | 19,950 | 88cf58852112 |
| [src/app/range/selection.ts](src/app/range/selection.ts) | Symbols · RangeSelection, RangePane, MINUTE, draftOf | 6,068 | 6f51d5f76e2e |
| [src/app/range/stats.ts](src/app/range/stats.ts) | Symbols · RangeInput, ProfileBar, StackPart, GridItem | 51,322 | 998580641ab4 |
| [src/app/range/tool.ts](src/app/range/tool.ts) | Symbols · LineList, RangeLead, RangePoint, RangeTool | 38,279 | f9132be91eb5 |
| [src/app/recorded-coins.ts](src/app/recorded-coins.ts) | Symbols · RECORDED_COINS | 651 | af76c604bae0 |
| [src/app/replay/bar.ts](src/app/replay/bar.ts) | Symbols · ReplayBar | 4,465 | ddf8bdcf1cfb |
| [src/app/replay/clock.ts](src/app/replay/clock.ts) | Symbols · REPLAY_SPEEDS, ReplaySpeed, ReplayView, useClocks | 4,703 | 09b834adf987 |
| [src/app/run-local/button.ts](src/app/run-local/button.ts) | Symbols · RunLocalButton | 2,162 | c0a1e79c6cf2 |
| [src/app/run-local/panel.ts](src/app/run-local/panel.ts) | Symbols · RunLocalContext, buildRunLocal | 7,071 | 6d16ba13bebc |
| [src/app/run-local/parts.ts](src/app/run-local/parts.ts) | Symbols · confirm, selectText, asEnglish, commandCode | 3,035 | 3b3b1914636c |
| [src/app/run-local/prompt.ts](src/app/run-local/prompt.ts) | Symbols · REPO_URL, GUIDE_URL, WEBSITE_VENUES, LOCAL_VENUES | 8,558 | 7b06f66b2c74 |
| [src/app/scope.ts](src/app/scope.ts) | Symbols · SCOPE_OPTIONS, kindOf, inScope, activeBooks | 4,792 | 3ce82bb0efcb |
| [src/app/screenshot/capture.ts](src/app/screenshot/capture.ts) | Symbols · Snapshot, Box, intersect, splitTop | 75,770 | 5a9b0b0fb75d |
| [src/app/screenshot/editor.ts](src/app/screenshot/editor.ts) | Symbols · startScreenshot | 44,050 | 4fba0d48e9da |
| [src/app/screenshot/gif-budget.ts](src/app/screenshot/gif-budget.ts) | Symbols · GIF_LIMIT, GIF_SECONDS, Rung, RUNGS | 14,847 | 0f230629804d |
| [src/app/screenshot/gif-encoder.ts](src/app/screenshot/gif-encoder.ts) | Symbols · FrameSettings, ditherFor, MIN_DITHER, mappedWith | 19,227 | 04237f8e6bab |
| [src/app/screenshot/gif-pool.worker.ts](src/app/screenshot/gif-pool.worker.ts) | TS · gif pool.worker | 2,492 | 551fe3c0a3d0 |
| [src/app/screenshot/gif-protocol.ts](src/app/screenshot/gif-protocol.ts) | Symbols · ToCoordinator, ToPoolWorker, PoolToCoordinator, CodeJob | 3,061 | 5e9dde9cd42a |
| [src/app/screenshot/gif-quant.ts](src/app/screenshot/gif-quant.ts) | Symbols · toLab, fromLab, Colors, Histogram | 29,621 | 72f66d4728ce |
| [src/app/screenshot/gif-record.ts](src/app/screenshot/gif-record.ts) | Symbols · GifProgress, GifResult, GifRecording, GifRequest | 16,769 | 28dd5e38be06 |
| [src/app/screenshot/gif.worker.ts](src/app/screenshot/gif.worker.ts) | TS · gif.worker | 7,219 | 9102dffc60c1 |
| [src/app/screenshot/shapes.ts](src/app/screenshot/shapes.ts) | Symbols · Pt, Rect, rectFrom, clampRect | 14,624 | f47c6c9b6e3e |
| [src/app/script/about.ts](src/app/script/about.ts) | Symbols · ScriptAbout, aboutExample, exampleId, builtinOf | 16,256 | db18831c9eaf |
| [src/app/script/alert-news.ts](src/app/script/alert-news.ts) | Symbols · ALERT_FRESH_MS, ALERT_CHARTS, ScriptAlert, fingerprint | 3,110 | 8ce3945c0f04 |
| [src/app/script/bars.ts](src/app/script/bars.ts) | Symbols · SCRIPT_BARS, MOST_SCRIPT_BARS, scriptBarsDefault, readScriptBars | 3,618 | 31648111fe63 |
| [src/app/script/data.ts](src/app/script/data.ts) | Symbols · takerHistory, takerTarget, TakerCandles, setSides | 25,477 | cb24a47c0d95 |
| [src/app/script/depth-feed.ts](src/app/script/depth-feed.ts) | Symbols · MAX_WINDOWS, closeMode, DepthPort, DepthFeed | 24,126 | 3ea7e70e10f6 |
| [src/app/script/depth.ts](src/app/script/depth.ts) | Symbols · DepthBook, DepthMessage, DepthTag, SideWindow | 20,369 | aac6c63aaca9 |
| [src/app/script/examples.ts](src/app/script/examples.ts) | Symbols · ExampleKey, examples, exampleHeight | 27,416 | 78f07223ae39 |
| [src/app/script/host.ts](src/app/script/host.ts) | Symbols · WorkerLike, HostOptions, RunOutcome, ScriptHost | 9,852 | 2261e9422db2 |
| [src/app/script/inputs.ts](src/app/script/inputs.ts) | Symbols · SourceFilter, MarketInfo, filterKey, marketsMatching | 11,242 | 8601abe2dc64 |
| [src/app/script/lang/analysis.ts](src/app/script/lang/analysis.ts) | Symbols · API_VERSION, PLOTS, MAX_PLOTS, STEPS_PER_CANDLE | 21,597 | 8bce8151f339 |
| [src/app/script/lang/builtins.ts](src/app/script/lang/builtins.ts) | Symbols · Instance, makeInstance, Candle, Builtin | 20,593 | c88f1b5acd8f |
| [src/app/script/lang/colors.ts](src/app/script/lang/colors.ts) | Symbols · COLOR_NAMES, rgb, Channels, parseColor | 7,632 | fc0a1f7a1477 |
| [src/app/script/lang/engine.ts](src/app/script/lang/engine.ts) | Symbols · runScript, ScriptRunner, sameCandles, sameDepth | 57,890 | ee981267e549 |
| [src/app/script/lang/index.ts](src/app/script/lang/index.ts) | TS · index | 1,098 | 0a080b797e92 |
| [src/app/script/lang/interpreter.ts](src/app/script/lang/interpreter.ts) | Symbols · Host, Scope, Jump, Budget | 29,276 | e611ecea281a |
| [src/app/script/lang/lexer.ts](src/app/script/lang/lexer.ts) | Symbols · TokenKind, Token, ScriptError, ScriptSyntaxError | 4,882 | aeed9bd04249 |
| [src/app/script/lang/parser.ts](src/app/script/lang/parser.ts) | Symbols · Pos, Expr, Stmt, RESERVED | 15,363 | 9c89cc6cb93f |
| [src/app/script/lang/reference.ts](src/app/script/lang/reference.ts) | Symbols · SITE, REFERENCE_URL, INPUTS, GLOBALS | 48,139 | e8f5c5982de0 |
| [src/app/script/lang/values.ts](src/app/script/lang/values.ts) | Symbols · ScriptRuntimeError, ScriptFunction, NativeFunction, HostObject | 11,571 | f7826d86f03e |
| [src/app/script/lang/walk.ts](src/app/script/lang/walk.ts) | Symbols · numberSites, declaredNames | 3,350 | 16e3d87de9e5 |
| [src/app/script/marks.ts](src/app/script/marks.ts) | Symbols · DrawnMark, MARK_SLOP, markAt, markNearest | 2,967 | 567bd9b296fa |
| [src/app/script/messages.ts](src/app/script/messages.ts) | Symbols · errorText, warningText | 6,963 | a94bc88e130d |
| [src/app/script/paint.ts](src/app/script/paint.ts) | Symbols · Margins, Scale, DEFAULT_MARGINS, styleNum | 40,138 | 1023121f4671 |
| [src/app/script/panel-state.ts](src/app/script/panel-state.ts) | Symbols · choiceIndex, choiceLabel, ScriptsHost, ScriptsPanelState | 6,209 | 6a0d39918fac |
| [src/app/script/panel.ts](src/app/script/panel.ts) | Symbols · refreshStatuses, buildScriptsPanel | 30,021 | 3a9c2065c129 |
| [src/app/script/protocol.ts](src/app/script/protocol.ts) | Symbols · ScriptJob, RunRequest, WorkerMessage, RunResponse | 8,594 | 55a2814a924f |
| [src/app/script/records.ts](src/app/script/records.ts) | Symbols · SCRIPTS_KEY, FILE_FORMAT, MAX_SCRIPTS, ROW_MIN | 11,166 | ed92412936c8 |
| [src/app/script/script.worker.ts](src/app/script/script.worker.ts) | TS · script.worker | 3,304 | 89bd5a82393f |
| [src/app/script/standing.ts](src/app/script/standing.ts) | Symbols · StandingGroup, StandingKind, StandingUnit, StandingBins | 5,910 | 0f3970d021a7 |
| [src/app/script/starter-previous.ts](src/app/script/starter-previous.ts) | Symbols · PREVIOUS_HEATMAP_SOURCES, PREVIOUS_VWAP_SOURCES, PREVIOUS_CVD_SOURCES | 10,764 | 68e3c38cbbc8 |
| [src/app/script/starter.ts](src/app/script/starter.ts) | Symbols · VWAP_SOURCE, HEATMAP_SOURCE, CVD_SOURCE, SWING_SOURCE | 30,678 | d85b5611d09b |
| [src/app/script/table-place.ts](src/app/script/table-place.ts) | Symbols · SIZE_SCALE, SCALE_MIN, REST_INSET, Box | 10,459 | 86bac38128f7 |
| [src/app/script/table.ts](src/app/script/table.ts) | Symbols · inPane, TableAsk, RULE_H, RowHit | 13,457 | 7bb24240e690 |
| [src/app/script/types.ts](src/app/script/types.ts) | Symbols · SCRIPT_API, TableSpot, OptionValue, ScriptRecord | 2,282 | ed995540e405 |
| [src/app/served.ts](src/app/served.ts) | Symbols · fileHost, LOCAL_SERVICE, LocalServer, readHealth | 3,532 | a59abd2b78f8 |
| [src/app/server-source.ts](src/app/server-source.ts) | Symbols · ServerVenues, ServerSource | 10,163 | 6f860d1e8207 |
| [src/app/sheet-plan.ts](src/app/sheet-plan.ts) | Symbols · SheetPlan, SheetWhere, sheetPlan | 3,216 | bdda5efee297 |
| [src/app/sheet.ts](src/app/sheet.ts) | Symbols · Sheet, sheetGlassScrimActive, glassScrimPolygon, scrimFor | 12,050 | f28bb307dc3f |
| [src/app/shortcuts.ts](src/app/shortcuts.ts) | Symbols · Feature, ShortcutAction, ShortcutGroup, KeyName | 19,576 | 550cefa963ea |
| [src/app/size-history/chart-link.ts](src/app/size-history/chart-link.ts) | Symbols · FlowPick, FLOW_HOVER_MAX, sideAt, pickOf | 10,097 | 9d4c366a5e52 |
| [src/app/size-history/model.ts](src/app/size-history/model.ts) | Symbols · BANDS, bandLabel, QUIET_ALPHA, PLAIN_ALPHA | 34,354 | f930993dc4fa |
| [src/app/size-history/switch.ts](src/app/size-history/switch.ts) | Symbols · flowHistoryRows | 907 | 307dae015d78 |
| [src/app/size-history/warm.ts](src/app/size-history/warm.ts) | Symbols · WARM_QUIET_MS, WARM_SETTLE_MS, WARM_LOOK_MS, WARM_MAX_FAILURES | 7,150 | 46c469522651 |
| [src/app/sizes.ts](src/app/sizes.ts) | Symbols · SIZE_FLOOR_USD, SIZE_MAX_USD, COMMON_SIZES, sizeText | 6,608 | a7a1223980e7 |
| [src/app/sound/alert-rules.ts](src/app/sound/alert-rules.ts) | Symbols · Cooldowns, RateCap, BookBins, bookBins | 14,117 | d71f1dcdbfb8 |
| [src/app/sound/alerts.ts](src/app/sound/alerts.ts) | Symbols · AlertPanel, AlertSize, AlertEntry, AlertOut | 31,197 | 2d91a0abea28 |
| [src/app/sound/depth-watch.ts](src/app/sound/depth-watch.ts) | Symbols · DEPTH_MIN_BASELINE, DepthMinute, DepthSignal, depthMinutes | 5,515 | 54be7a44d7dc |
| [src/app/sound/engine.ts](src/app/sound/engine.ts) | Symbols · EngineState, SoundEngine | 3,712 | f1907e5c8feb |
| [src/app/sound/panel.ts](src/app/sound/panel.ts) | Symbols · liqSoundRows, buildSoundPanel, PanelSwitch, panelSwitchOn | 17,782 | 76263c449230 |
| [src/app/sound/rules.ts](src/app/sound/rules.ts) | Symbols · Tier, PanelSounds, DEFAULT_PANEL_SOUNDS, DEPTH_RANGES | 18,773 | f25eecfbbefb |
| [src/app/sound/sounds.ts](src/app/sound/sounds.ts) | Symbols · SoundLogEntry, Sounds | 10,063 | ae94dd3aa82b |
| [src/app/source.ts](src/app/source.ts) | Symbols · BootstrapState, TickMessage, LayersMessage, PrintsMessage | 19,499 | 9cf95fff91e3 |
| [src/app/stat-options.ts](src/app/stat-options.ts) | Symbols · StatOptions, StatGroupId, STAT_GROUP_IDS, DEFAULT_STAT_OPTIONS | 4,019 | 628de2689d55 |
| [src/app/status-leads.ts](src/app/status-leads.ts) | Symbols · leadWords, StatusLeads | 2,871 | 744973665b07 |
| [src/app/statusbar.ts](src/app/statusbar.ts) | Symbols · STALE_PRICE_MS, venueSummary, age, SavingInfo | 12,521 | 2e101fce71f5 |
| [src/app/store.ts](src/app/store.ts) | Symbols · Layer, AVAILABLE_LAYERS, LadderMode, LadderShow | 61,819 | 109b018841bc |
| [src/app/strong-sr.ts](src/app/strong-sr.ts) | Symbols · Detector, strong, mountStrong, clearStrong | 6,159 | eb11051cf58e |
| [src/app/studio-glass.ts](src/app/studio-glass.ts) | Symbols · TAKE_MS, SheetLook, sheetOf, StudioGlass | 12,838 | 06234e100574 |
| [src/app/styles.css](src/app/styles.css) | CSS · styles | 249,465 | 0144cd16d0ea |
| [src/app/tab-title.ts](src/app/tab-title.ts) | Symbols · TabQuote, tabQuote, tabTitle, iconCandle | 7,253 | 7ad63c174e8b |
| [src/app/take-breadth.ts](src/app/take-breadth.ts) | Symbols · TakeCount, TakeBreadth, parseTakeBreadth, BREADTH_W | 7,858 | e07068946d05 |
| [src/app/tape/gl.ts](src/app/tape/gl.ts) | Symbols · ACCENT_MS, DustStyle, TapeGL | 17,972 | 052c36b9db94 |
| [src/app/tape/ring.ts](src/app/tape/ring.ts) | Symbols · STRIDE, BLOCK, CLOCK_REACH_MS, TapeSegment | 10,990 | 9be0cc619a8e |
| [src/app/tape/trace.ts](src/app/tape/trace.ts) | Symbols · Column, secondsPath, TRACE_GAP_MS, traceGapColumns | 6,725 | bd8ce9f3ee73 |
| [src/app/text-fit.ts](src/app/text-fit.ts) | Symbols · fitText, wrapText, paintCentred | 2,242 | 66eb48d0c0eb |
| [src/app/text-size.ts](src/app/text-size.ts) | Symbols · TEXT_SIZES, TEXT_SIZE, TEXT_SIZE_KEY, readTextSize | 5,648 | ad6257aaa11c |
| [src/app/theme-editor.ts](src/app/theme-editor.ts) | Symbols · ThemeEditorState, newThemeEditorState, buildThemeEditor | 16,588 | b552f770ed4e |
| [src/app/theme-pairings.ts](src/app/theme-pairings.ts) | Symbols · RECOMMENDED_THEMES, ACCESSIBILITY_THEMES, recommendedThemes, signatureTheme | 10,970 | 3f968775a65b |
| [src/app/theme.ts](src/app/theme.ts) | Symbols · Frame, FRAMES, Palette, PALETTES | 39,088 | 1ee7c759023d |
| [src/app/time-axis.ts](src/app/time-axis.ts) | Symbols · TimeLabel, timeTicks, TimeAxisOptions, timeAxis | 4,307 | 3b8f46c2326a |
| [src/app/tip.ts](src/app/tip.ts) | Symbols · TipRect, setTip, tipAbove, placeTip | 20,270 | 902296e6fbe5 |
| [src/app/tns/model.ts](src/app/tns/model.ts) | Symbols · FlowView, FLOW_VIEWS, readFlowView, linesView | 19,594 | f7cc62ce8e7d |
| [src/app/toast.ts](src/app/toast.ts) | Symbols · ToastOptions, dismissToast, toast | 1,474 | f5478522c722 |
| [src/app/toolbar.ts](src/app/toolbar.ts) | Symbols · GlassSliderKey, GlassStore, PopupGlassTexts, PopupGlassControls | 271,390 | 7100b0eaf509 |
| [src/app/touch-select.ts](src/app/touch-select.ts) | Symbols · selectTitle, itemsOf, setSelectPreview, openSelectMenu | 7,610 | ce617b2cd7da |
| [src/app/touch.ts](src/app/touch.ts) | Symbols · Pt, PinchInfo, GestureHandlers, GestureOptions | 11,584 | 5c3b43de5bb7 |
| [src/app/tour/demo.ts](src/app/tour/demo.ts) | Symbols · Rect, DemoHooks, setTourDemo, demoReady | 6,483 | bf61b01fe48c |
| [src/app/tour/invite.ts](src/app/tour/invite.ts) | Symbols · TourInvite | 2,055 | bc7057f9c78f |
| [src/app/tour/place.ts](src/app/tour/place.ts) | Symbols · Rect, Size, Where, Prefer | 4,203 | 80727fd6ae75 |
| [src/app/tour/record.ts](src/app/tour/record.ts) | Symbols · TOUR_KEY, TourRecord, TourEvent, readRecord | 2,588 | 3998d39d3560 |
| [src/app/tour/steps.ts](src/app/tour/steps.ts) | Symbols · Arrangement, TargetId, Step, MAX_TITLE | 7,333 | 7474759b5c1c |
| [src/app/tour/targets.ts](src/app/tour/targets.ts) | Symbols · SELECTORS, find, findAll, rectOf | 1,934 | e39247773d5f |
| [src/app/tour/tour.ts](src/app/tour/tour.ts) | Symbols · TourOptions, startTour | 10,903 | 95080556d1a3 |
| [src/app/tpo/layer.ts](src/app/tpo/layer.ts) | Symbols · TpoHub, TpoWindow, TpoFrame, barFor | 41,521 | 2e4db319d55f |
| [src/app/tpo/model.ts](src/app/tpo/model.ts) | Symbols · Alone, Block, blockStart, firstBarAt | 28,410 | 18e5fedf2ea6 |
| [src/app/tpo/paint.ts](src/app/tpo/paint.ts) | Symbols · TpoGeometry, CASING_ALPHA, RectBatch, TpoPaint | 27,786 | 57d6113824d2 |
| [src/app/tpo/panel.ts](src/app/tpo/panel.ts) | Symbols · TpoInfo, buildTpoPanel | 12,083 | c37ca8af55d8 |
| [src/app/tpo/settings.ts](src/app/tpo/settings.ts) | Symbols · TPO_REACH_MS, TpoPeriod, TPO_PERIODS, TpoLook | 9,306 | d3376cd62033 |
| [src/app/traded.ts](src/app/traded.ts) | Symbols · TradedRows, TradedCoins, saidSides, saidTotal | 19,334 | 8c3be7b20a0e |
| [src/app/traded/anchor.ts](src/app/traded/anchor.ts) | Symbols · ProfileAnchorStart, PROFILE_ANCHOR_REACH_MS, PROFILE_FINE_REACH_MS, ANCHOR_BAR_MS | 5,430 | 38e41ca046a3 |
| [src/app/traded/arrange.ts](src/app/traded/arrange.ts) | Symbols · PlacedBand, Arranged, ProfileRoom, MAX_BANDS | 3,976 | 33f6cd34af04 |
| [src/app/traded/carry.ts](src/app/traded/carry.ts) | Symbols · seriesOf, Carry, carryPairs, runPieces | 5,909 | efcf1532856b |
| [src/app/traded/emphasis.ts](src/app/traded/emphasis.ts) | Symbols · EMPHASIS_FLOOR_USD, MEDIAN_SHARE, BAR_ALPHA, LIGHTNESS_LIFT | 10,497 | d7aa7327684d |
| [src/app/traded/levels.ts](src/app/traded/levels.ts) | Symbols · requestStep, answerLevels, touchedAt, periodWindows | 26,191 | 9f0ce7fad5be |
| [src/app/traded/panel.ts](src/app/traded/panel.ts) | Symbols · TradedSources, buildTradedPanel | 33,703 | 33dce8835429 |
| [src/app/traded/placement-panel.ts](src/app/traded/placement-panel.ts) | Symbols · placementGrid, placementSketch, hiddenText | 8,541 | bbf43df78cad |
| [src/app/traded/profiles.ts](src/app/traded/profiles.ts) | Symbols · ProfilePlacement, PLACEMENTS, ProfileStyle, ProfileInstance | 8,370 | ed33767249eb |
| [src/app/traded/sessions.ts](src/app/traded/sessions.ts) | Symbols · localZone, knownZone, wallOf, offsetMs | 8,679 | da04878a678b |
| [src/app/traded/settings.ts](src/app/traded/settings.ts) | Symbols · LineKind, LINE_KINDS, TradedSettings, TradedColors | 19,801 | c65458d3cb3e |
| [src/app/trader-names.ts](src/app/trader-names.ts) | Symbols · NAMES_STORE, nicknamesOn, setNicknames, onNicknames | 1,676 | 25051f15da21 |
| [src/app/trader-tape.ts](src/app/trader-tape.ts) | Symbols · TAPE_EVERY_MS, TAPE_NEXT_MS, TAPE_RETRY_MS, TapeGap | 13,718 | fe9fe2b65898 |
| [src/app/trades/asks.ts](src/app/trades/asks.ts) | Symbols · RecordedAsk, RECORDED_AGAIN_MS, recordedSeam, recordedDue | 1,633 | 6e82a65061f4 |
| [src/app/trades/blocks.ts](src/app/trades/blocks.ts) | Symbols · FlowLike, PrintLike, RecordedPrints, OlderPrints | 44,558 | c123b881d18a |
| [src/app/trades/conveyor.ts](src/app/trades/conveyor.ts) | Symbols · BUF_S, REST_PX, Conveyor | 4,476 | 60c2ac8df4ee |
| [src/app/trades/follow.ts](src/app/trades/follow.ts) | Symbols · scrolledBack, newestStep | 2,221 | b2fd275c659c |
| [src/app/trades/index.ts](src/app/trades/index.ts) | Symbols · RingLike, TradeFilter, SCAN_STEP, TradeRecord | 9,019 | d3f51f6c43af |
| [src/app/trades/liquidations.ts](src/app/trades/liquidations.ts) | Symbols · liqCoins, LiqRow, LiqFilter, liqSideMatches | 7,204 | d4a7ceeb1528 |
| [src/app/trades/pairs.ts](src/app/trades/pairs.ts) | Symbols · PLUS, sideOfTrader, byMinutes, PAIR_SCALE | 8,991 | e138ecdfc391 |
| [src/app/trades/rows.ts](src/app/trades/rows.ts) | Symbols · RowKind, Row, RUN_MAX, rowKind | 5,483 | f3d669dd1d7e |
| [src/app/trades/settings.ts](src/app/trades/settings.ts) | Symbols · TapeMode, TradesSettings, TRADES_DEFAULTS, TRADES_REV5 | 4,461 | 24112a7c347a |
| [src/app/trades/style.ts](src/app/trades/style.ts) | Symbols · Tier, TIERS, TIER_EDGES_USD, DIVIDER_ROW | 8,815 | 29d8717bad4a |
| [src/app/trades/tally.ts](src/app/trades/tally.ts) | Symbols · TallyRing, TallyFilter, tallySeconds, FILL_STEP | 12,730 | 987f62e256ed |
| [src/app/traps.ts](src/app/traps.ts) | Symbols · TRAP_VERSION, TRAP_PARAMS, TrapParams, TrapSide | 27,202 | 5d9ba4d80002 |
| [src/app/types.ts](src/app/types.ts) | Symbols · Kind, Market, CandleRow, OiBar | 998 | b73eb3a5a9c2 |
| [src/app/ui.ts](src/app/ui.ts) | Symbols · PanelOptions, Panel, openedPanel, closePanel | 31,885 | 4c9b081e622b |
| [src/app/ui/fit-grid.ts](src/app/ui/fit-grid.ts) | Symbols · FitCell, FitChoice, chooseFit, sameFit | 20,639 | 229e8cfa5beb |
| [src/app/units.ts](src/app/units.ts) | Symbols · Units, setUnits, units, inCoins | 6,284 | c25e8e9978b2 |
| [src/app/update-check.ts](src/app/update-check.ts) | Symbols · CHECK_EVERY_MS, FIRST_CHECK_MS, SHOWN_AGAIN_MS, QUIET_MS | 23,882 | 1dcf1fd9111c |
| [src/app/update-notice.ts](src/app/update-notice.ts) | Symbols · navigateToUpdate, UpdateNotice | 7,106 | 3e2f7d3cc09c |
| [src/app/venue-dialog.ts](src/app/venue-dialog.ts) | Symbols · openVenueDialog | 4,975 | ec9bbe7cccf0 |
| [src/app/venue-marks.ts](src/app/venue-marks.ts) | Symbols · MarkStyle, VENUE_MARKS, useMarkets, marksEpoch | 10,220 | ad78183b59ad |
| [src/app/venue-notice.ts](src/app/venue-notice.ts) | Symbols · VPN_HINT, blockedVenues, stateOfStatus, IdleVenue | 4,700 | edd6ddb3eea7 |
| [src/app/venues.ts](src/app/venues.ts) | Symbols · venueSlug, venueLabel, VENUE_LINE | 1,659 | caa41c5914e1 |
| [src/app/vertical-text.ts](src/app/vertical-text.ts) | Symbols · writesDown, textRunsDown, DownPiece, layDown | 5,238 | 3adf7b841505 |
| [src/app/view.ts](src/app/view.ts) | Symbols · View, niceStep | 2,124 | dafacdf41d21 |
| [src/app/vite-env.d.ts](src/app/vite-env.d.ts) | TS · vite env.d | 401 | 619d44fa7f47 |
| [src/app/vwap/colours.ts](src/app/vwap/colours.ts) | Symbols · rollingDefault, anchorDefault, lineColor | 2,578 | ebdbef687488 |
| [src/app/vwap/markets.ts](src/app/vwap/markets.ts) | Symbols · VwapSource, MAX_VWAP_MARKETS, VWAP_PICKS, isVwapPick | 5,557 | 42b04b69cc64 |
| [src/app/vwap/paint.ts](src/app/vwap/paint.ts) | Symbols · VwapLine, vwapCode, dashOf, vwapColor | 11,018 | 01d1a44167d8 |
| [src/app/vwap/panel.ts](src/app/vwap/panel.ts) | Symbols · WhaleInfo, RollingReach, VwapMarkets, RuleStart | 28,247 | 38c6ae78d3c3 |
| [src/app/vwap/settings.ts](src/app/vwap/settings.ts) | Symbols · VwapSettings, VwapColors, MAX_ANCHORS, ROLLING_DAYS | 13,367 | dac9b1638221 |
| [src/app/vwap/vwap.ts](src/app/vwap/vwap.ts) | Symbols · VwapPoint, VwapBar, vwapBarsOf, mergeVwapBars | 14,285 | 2aeb29a22cd6 |
| [src/app/wake.ts](src/app/wake.ts) | Symbols · wakeLockSupported, ScreenWake | 1,699 | 7915b20bca65 |
| [src/app/wasm/hlm_kernels.d.ts](src/app/wasm/hlm_kernels.d.ts) | Symbols · blur_rows, merge_by_distance, raster_columns, spread_levels | 5,244 | c698a565d2c7 |
| [src/app/wasm/hlm_kernels.js](src/app/wasm/hlm_kernels.js) | Symbols · blur_rows, merge_by_distance, raster_columns, spread_levels | 13,131 | 3e56c707f6c3 |
| [src/app/wasm/hlm_kernels_bg.wasm](src/app/wasm/hlm_kernels_bg.wasm) | Compiled WebAssembly · hlm_kernels_bg | 33,636 | 33906beba773 |
| [src/app/wasm/hlm_kernels_bg.wasm.d.ts](src/app/wasm/hlm_kernels_bg.wasm.d.ts) | Symbols · memory, blur_rows, merge_by_distance, raster_columns | 997 | 0f821a320e75 |
| [src/app/watermark.ts](src/app/watermark.ts) | Symbols · paintWatermark | 1,634 | b37a099caf4c |
| [src/app/wire.ts](src/app/wire.ts) | TS · wire | 340 | fea3154766d1 |
| [src/app/worker/column-store.ts](src/app/worker/column-store.ts) | Symbols · ColumnStore, toStore, RecordedColumns, withRange | 11,907 | 7d9f5a3e012a |
| [src/app/worker/membership.ts](src/app/worker/membership.ts) | Symbols · dropAbsent | 483 | bc4b9fed9257 |
| [src/app/worker/raster.worker.ts](src/app/worker/raster.worker.ts) | Symbols · WorkerIn, RasterStats, RasterGroup, WorkerOut | 33,508 | 2d486c7371a5 |
| [src/app/zoomed-candles.ts](src/app/zoomed-candles.ts) | Symbols · Bars, zoomedCandles, newestCandle, sameButLast | 5,642 | a655ebad48fa |

[Contents](#contents)

## src/core

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [src/core/book-coverage.mts](src/core/book-coverage.mts) | Symbols · summarizeBookCoverage, annotateBookCoverage | 3,770 | a2795540d1cd |
| [src/core/book-key.mts](src/core/book-key.mts) | Symbols · normalizeBookGrouping, bookResolutionKey, bookKey | 2,511 | 49aac6dcf89b |
| [src/core/book-valuation.mts](src/core/book-valuation.mts) | Symbols · baseSizeUsdRate, usdBookLevels | 8,563 | efb995e6b9d6 |
| [src/core/bounded-json-response.mts](src/core/bounded-json-response.mts) | Symbols · BoundedJsonResponseErrorOptions, BoundedJsonResponseReader, BoundedJsonResponse, BoundedJsonComplexityOptions | 8,527 | 4f68f9f4f797 |
| [src/core/candle-source.mts](src/core/candle-source.mts) | Symbols · CandleRow, NATIVE_CANDLE_INTERVAL, SUPPORTED_CANDLE_INTERVALS, assertSupportedCandleInterval | 4,844 | 34bd3d71f123 |
| [src/core/constants.mts](src/core/constants.mts) | Symbols · DEFAULT_REFRESH_MS, DEFAULT_BINANCE_OI_POLL_MS, DAILY_PROVIDER_TOKEN_BUDGET | 727 | c6777c3a5b80 |
| [src/core/crossing.mts](src/core/crossing.mts) | Symbols · CrossingLevel, crossingDirection, crossed, crossingTargetKey | 2,677 | 66c7f93f70eb |
| [src/core/fixture-state.mts](src/core/fixture-state.mts) | Symbols · FIXTURE_MARKETS, FIXTURE_STATE, cloneFixtureState | 5,212 | 82fc531eb505 |
| [src/core/footprint-execution.mts](src/core/footprint-execution.mts) | Symbols · FOOTPRINT_EXECUTION_MAX_STRING, FOOTPRINT_MAX_EVENT_TIME_MS, FootprintAggressor, FootprintUsdBasis | 11,673 | 7981d3455957 |
| [src/core/footprint-frame.mts](src/core/footprint-frame.mts) | Symbols · FOOTPRINT_FRAME_LIMITS, FOOTPRINT_INTERVALS | 822 | 2579e0227afa |
| [src/core/footprint-grouping.mts](src/core/footprint-grouping.mts) | Symbols · FOOTPRINT_DECIMAL_MAX_DIGITS, FOOTPRINT_DECIMAL_MAX_SCALE, FOOTPRINT_GROUPING_MAX_CELLS, FOOTPRINT_GROUPING_CELL_WORK_BYTES | 6,874 | 851ab96c067a |
| [src/core/footprint-model.mts](src/core/footprint-model.mts) | Symbols · FOOTPRINT_MINUTE_MS, FOOTPRINT_LIMITS, FOOTPRINT_PREFLIGHT_FIXED_WORKSPACE_BYTES, FOOTPRINT_RECLAIM_MAX_WORKING_BYTES | 38,575 | a64aa98b65ab |
| [src/core/heatmap-retention.mts](src/core/heatmap-retention.mts) | Symbols · RetentionCoverage, RetentionFields, RetentionInterval, RetentionObservedSegment | 37,501 | 9d36814bdb2b |
| [src/core/liquidity-frame.mts](src/core/liquidity-frame.mts) | Symbols · LIVE_LIQUIDITY_MAX_FRAME_BYTES, LIVE_LIQUIDITY_MAX_JSON_DEPTH | 1,276 | f8bf6bc07f94 |
| [src/core/liquidity-wire-bound.mts](src/core/liquidity-wire-bound.mts) | Symbols · LIVE_LIQUIDITY_WIRE_BOUND_VERSION, LIVE_LIQUIDITY_HARD_WIRE_BYTES, LIVE_LIQUIDITY_MIN_NEGOTIATED_WIRE_BYTES, LiquidityWireBound | 3,105 | 742300e2f1e0 |
| [src/core/mark-events.mts](src/core/mark-events.mts) | Symbols · MARK_CROSSING_LIMIT, CoalescedMarkEnvelope, mergeMarkPayload | 3,028 | 661fffeb0f6d |
| [src/core/mock-provider-provenance.mts](src/core/mock-provider-provenance.mts) | Symbols · MockProviderProvenance, mockProviderProvenance, createMockReferencePrice | 1,490 | 1dc30577b93d |
| [src/core/native-book-wire-aliases.mts](src/core/native-book-wire-aliases.mts) | Symbols · NATIVE_BOOK_WIRE_ALIASES_VERSION, NATIVE_BOOK_WIRE_ALIASES_WORKING_BYTES, NATIVE_BOOK_WIRE_ALIASES_RESULT_CONTROL_BYTES, NATIVE_BOOK_WIRE_ALIASES_LIMITS | 11,598 | 435713132ca2 |
| [src/core/normalize.mts](src/core/normalize.mts) | Symbols · MarketNormalizationInput, NormalizedMarketCandidate, BookMetadata, BookMetadataContainer | 15,829 | 83ac0567bda7 |
| [src/core/orderbook-venue-controls.mts](src/core/orderbook-venue-controls.mts) | Symbols · ORDERBOOK_VENUE_MAX_SELECTED, ORDERBOOK_VENUE_MAX_CATALOG, ORDERBOOK_VENUE_STATUS_MAX, OrderbookVenueOption | 4,339 | 146ac3b525ef |
| [src/core/orderbook-venue-registry.mts](src/core/orderbook-venue-registry.mts) | Symbols · ORDERBOOK_VENUE_REGISTRY_WIRE_BYTES | 122 | e9af230cfacb |
| [src/core/quota.mts](src/core/quota.mts) | Symbols · QuotaRequest, QuotaState, QuotaRetainedAdmission, QuotaSpendRejection | 16,344 | 756eb8e3faf7 |
| [src/core/representation-limits.mts](src/core/representation-limits.mts) | Symbols · RepresentationSideCounts, RepresentationMetadataInput, RepresentationMetadata, DEFAULT_SERVER_BOOK_LEVELS_PER_SIDE | 5,124 | 8665727f9721 |
| [src/core/rest-retry.mts](src/core/rest-retry.mts) | Symbols · RestRequest, RestRetryPolicy, RestAttemptContext, RestRetryErrorFields | 10,278 | 997dc3d423aa |
| [src/core/retained-budget.mts](src/core/retained-budget.mts) | Symbols · RetainedFeedBudgetState, RetainedBudgetOptions, RetainedBudgetAction, RETAINED_BUDGET_DEFAULTS | 3,120 | fa4e1b8e5559 |
| [src/core/retained-bytes.mts](src/core/retained-bytes.mts) | Symbols · logicalRetainedBytes, logicalRetainedParts, logicalRetainedComponents | 4,695 | d4a1efc2823b |
| [src/core/retained-state-baseline.mts](src/core/retained-state-baseline.mts) | Symbols · RETAINED_STATE_BASELINE_VERSION | 241 | e56e76a9ca7a |
| [src/core/sorted-levels.mts](src/core/sorted-levels.mts) | Symbols · markBestFirst, isBestFirst, bestFirstDirection, mergeBestFirst | 3,105 | 3c8ec5c7863a |
| [src/core/venue-status.mts](src/core/venue-status.mts) | Symbols · venueForFeedId, applyFeedStatus | 1,520 | c2c0ceaadd7b |

[Contents](#contents)

## src/domain

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [src/domain/contracts.ts](src/domain/contracts.ts) | Symbols · Venue, MarketType, BookResolution, BookCoverage | 9,402 | d0712ff3c93f |
| [src/domain/runtime-state.mts](src/domain/runtime-state.mts) | Symbols · RuntimeMarket, RuntimeBook, RuntimeCandle, RuntimeOiSample | 5,723 | 9fc5e1e1b53f |
| [src/domain/venue-registry.mts](src/domain/venue-registry.mts) | Symbols · VENUE_REGISTRY, VenueCapabilitySnapshot, VenueRegistrySnapshotEntry, venueRegistrySnapshot | 19,147 | 9fae2234326d |

[Contents](#contents)

## src/server

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [src/server/feed-selection-store.mts](src/server/feed-selection-store.mts) | Symbols · SavedFeedSelection, loadFeedSelection, saveFeedSelection, anchorProduct | 3,523 | 0641d2da6fc9 |
| [src/server/footprint-store.mts](src/server/footprint-store.mts) | Symbols · FOOTPRINT_SUBSCRIBER_LIMIT, FOOTPRINT_SUBSCRIBER_OWNER_BYTES, initialFootprintSources, FootprintStore | 5,473 | d8e7385a08b3 |
| [src/server/footprint-transport.mts](src/server/footprint-transport.mts) | Symbols · FOOTPRINT_TRANSPORT_LIMITS, FootprintTransportReclaim, FootprintTransportOptions, FootprintTransport | 25,766 | 74d5bd84785a |
| [src/server/history.mts](src/server/history.mts) | Symbols · heatmapReadViewSql, heatmapReadSql, StoredOiBar, StoredCandleBar | 175,545 | dab88d860be6 |
| [src/server/http-contracts.mts](src/server/http-contracts.mts) | Symbols · TransientResponseMemory, JsonResponseSink, StateStreamResponse, StateStreamRequest | 10,921 | 5359d64309e1 |
| [src/server/http.mts](src/server/http.mts) | Symbols · MAX_PROVIDER_REFRESH_FLIGHTS, MAX_DIAGNOSTICS_CACHE_BYTES, parseFixtureFeedCount, parseFixtureBookLevels | 181,143 | cbd6ce44dfc6 |
| [src/server/immutable-session-row-bytes.mts](src/server/immutable-session-row-bytes.mts) | Symbols · IMMUTABLE_SESSION_ROW_BYTES_LIMITS, ImmutableSessionRowBytesReason, ImmutableSessionRowBytesResult, ImmutableSessionLogicalOwnership | 17,569 | 5e44166c7faa |
| [src/server/latest-native-oi.mts](src/server/latest-native-oi.mts) | Symbols · LATEST_NATIVE_OI_LIMITS, LatestNativeOiCounts, LatestNativeOiProjectionOptions, LatestNativeOiProjection | 7,846 | 0906c3a3505f |
| [src/server/liquidity-wire-bound.mts](src/server/liquidity-wire-bound.mts) | Symbols · LIQUIDITY_WIRE_MEASUREMENT_LIMITS, LIQUIDITY_WIRE_MEASUREMENT_SCRATCH_BYTES, LiquidityWireMeasurementReason, LiquidityWireMeasurement | 7,785 | fbb3eb7a865e |
| [src/server/live-feed-config.mts](src/server/live-feed-config.mts) | Symbols · liveFeedConfiguration, rebaseLiveFeedConfiguration | 13,850 | 398924ac2ac2 |
| [src/server/live-feed-transport.mts](src/server/live-feed-transport.mts) | Symbols · retireLiveFeedSocket, waitForLiveFeedSocketOpen, FeedConfigurationRetired, LiveFeedOperationScope | 4,991 | c477c47ffc54 |
| [src/server/live-feeds.mts](src/server/live-feeds.mts) | Symbols · LiveNormalizedMessage, FeedTimer, LiveFeedSocket, LiveFeedRequest | 269,512 | 814bab65f411 |
| [src/server/live-state-tail.mts](src/server/live-state-tail.mts) | Symbols · LIVE_STATE_TAIL_FORMAT, LIVE_STATE_TAIL_LIMITS, LiveStateTailCounts, LiveStateTailMetadata | 9,999 | 29eb5c115195 |
| [src/server/main.mts](src/server/main.mts) | MTS · main | 19,963 | 486c2b2eafc2 |
| [src/server/native-oi-bootstrap.mts](src/server/native-oi-bootstrap.mts) | Symbols · NATIVE_OI_BOOTSTRAP_CONTROL_BYTES, NATIVE_OI_BOOTSTRAP_PROJECTION, NativeOiBootstrapOptions, NativeOiBootstrapResult | 4,370 | 0d7cca89721b |
| [src/server/native-tail-recovery.mts](src/server/native-tail-recovery.mts) | Symbols · nativeTailRecoveryRevision, advanceNativeTailRecovery, nativeTailBaselineMatches, candleOutsideNativeTail | 2,562 | 44f60f298055 |
| [src/server/node-support.mts](src/server/node-support.mts) | Symbols · loadsSqlite, NODE_TOO_OLD | 1,070 | c356a42c8795 |
| [src/server/observed-segment-projection.mts](src/server/observed-segment-projection.mts) | Symbols · ProjectionInterval, ProjectionSegment, historyDisplayTimeStep, ObservedTimeMeanAggregation | 8,561 | b0f5128c049b |
| [src/server/orderbook-control-body.mts](src/server/orderbook-control-body.mts) | Symbols · ORDERBOOK_CONTROL_BODY_BYTES, ORDERBOOK_CONTROL_PARSE_BYTES, OrderbookControlBody, parseOrderbookControlBody | 2,946 | cd19bec8e9bc |
| [src/server/process-memory.mts](src/server/process-memory.mts) | Symbols · ProcessMemoryReservation, ProcessMemorySample, ProcessMemoryMonitor, ProcessMemoryDecision | 1,355 | 9cece947d8fb |
| [src/server/product-discovery.mts](src/server/product-discovery.mts) | Symbols · PublicProductDiscoverySelection, PublicProductDiscoveryFamily, PublicProductPricePrecisionRule, PublicDiscoveredProduct | 36,920 | 534d298e6e2c |
| [src/server/public-market-selection.mts](src/server/public-market-selection.mts) | Symbols · PublicMarketFeedValidationContext, publicMarketFeedOptions, PublicMarketFeedSelectionSpec, PublicMarketFeedAcceptance | 8,270 | 8e4e79d01f4e |
| [src/server/public-orderbook-selection.mts](src/server/public-orderbook-selection.mts) | Symbols · PUBLIC_ORDERBOOK_MAX_SELECTED, PUBLIC_ORDERBOOK_VENUE_IDS, PublicOrderbookVenueId, PUBLIC_ORDERBOOK_DEFAULT_VENUES | 18,064 | b9f71b6bba28 |
| [src/server/realtime.mts](src/server/realtime.mts) | Symbols · StreamFrame, LocalEventBus, LatestOnlyFrameQueue | 7,985 | f67535d129c2 |
| [src/server/request-guard.mts](src/server/request-guard.mts) | Symbols · GuardVerdict, hostnameOf, extraHostsFromEnv, checkRequest | 4,812 | 39aeec391e30 |
| [src/server/rest-transport.mts](src/server/rest-transport.mts) | Symbols · ExchangeRestRequest, ExchangeRestResponse, ExchangeRestTransportOptions, ExchangeRestMemoryError | 12,277 | ab5f067da90d |
| [src/server/retained-budget.mts](src/server/retained-budget.mts) | Symbols · ServerRamLimits, RetainedReclaimContext, RetainedParticipant, RetainedAdmission | 19,736 | b79645b2f4fb |
| [src/server/retire-storage-payload.mts](src/server/retire-storage-payload.mts) | Symbols · retireOwnedStoragePayload | 1,226 | 9d686c22cfbd |
| [src/server/startup-diagnostics.mts](src/server/startup-diagnostics.mts) | Symbols · normalizeHistoryPath, startupFailureRecord | 1,485 | b56dfa389388 |
| [src/server/v2/absorption.mts](src/server/v2/absorption.mts) | Symbols · SqliteAbsorptionStore, AbsorptionRecorder | 11,404 | 7f3f0706e39c |
| [src/server/v2/api.mts](src/server/v2/api.mts) | Symbols · V2Options, V2Handle, attachV2, installV2Async | 109,254 | 5042fb2b11b6 |
| [src/server/v2/backpressure.mts](src/server/v2/backpressure.mts) | Symbols · CLIENT_DROP_BYTES, SNAPSHOT_SKIP_BYTES, FrameKind, SendVerdict | 1,578 | 30813c9d1c8d |
| [src/server/v2/coin-list.mts](src/server/v2/coin-list.mts) | Symbols · CoinList | 3,575 | 050abc1766b9 |
| [src/server/v2/connectors.mts](src/server/v2/connectors.mts) | Symbols · BitmartConnector, CONNECTOR_FACTORIES | 2,318 | 415f2f4992ba |
| [src/server/v2/coverage.mts](src/server/v2/coverage.mts) | Symbols · SqliteCoverageStore, TradeCoverage | 4,546 | f47ab873ddb8 |
| [src/server/v2/flow-sources.mts](src/server/v2/flow-sources.mts) | Symbols · FlowSources | 5,184 | bcb9a54246d8 |
| [src/server/v2/flow.mts](src/server/v2/flow.mts) | Symbols · SqliteFlowStore, FlowRecorder | 4,657 | ead8c2845461 |
| [src/server/v2/footprint.mts](src/server/v2/footprint.mts) | Symbols · encodeSum, decodeSum, SqliteFootprintStore, FootprintRecorder | 12,160 | 69d1c46fbb49 |
| [src/server/v2/full-depth.mts](src/server/v2/full-depth.mts) | Symbols · FullDepthSpec, ownedMarket, FullDepthBooks | 4,615 | a4c09c895bff |
| [src/server/v2/heal-worker.mts](src/server/v2/heal-worker.mts) | Symbols · HEAL_VERIFY_URL, HEAL_LATEST_URL, healHourUrl, HOUR_MAX_BYTES | 33,139 | 3a2a2b5acd56 |
| [src/server/v2/healer.mts](src/server/v2/healer.mts) | Symbols · HEAL_PATH, HEAL_SETTLE_MS, HEAL_RETENTION_MARGIN_MS, parseHealPass | 59,262 | 05527c0e810a |
| [src/server/v2/hosted-markets.mts](src/server/v2/hosted-markets.mts) | Symbols · HOSTED_COINS, HOSTED_HOURS, BookReader, readBook | 12,547 | 1abee312b820 |
| [src/server/v2/levels.mts](src/server/v2/levels.mts) | Symbols · withFar, valueBook | 8,848 | 9b0c3c7a9079 |
| [src/server/v2/liquidations.mts](src/server/v2/liquidations.mts) | Symbols · SqliteLiquidationStore, LiquidationStream | 4,437 | 0cdbf421f06d |
| [src/server/v2/ls-store.mts](src/server/v2/ls-store.mts) | Symbols · LS_STORE_MAX_SERIES, SqliteLsStore | 5,525 | 88916006d8ff |
| [src/server/v2/mcp-ask.mts](src/server/v2/mcp-ask.mts) | Symbols · ANSWER_CHARS, MAX_BARS, MAX_EVENTS, MIN_ORDER_USD | 4,373 | 570fc34fed40 |
| [src/server/v2/mcp-tools.mts](src/server/v2/mcp-tools.mts) | Symbols · McpMarket, McpData, windowOf, answerFrom | 33,428 | 5180963916b5 |
| [src/server/v2/mcp.mts](src/server/v2/mcp.mts) | Symbols · MCP_PATH, MODERN_VERSIONS, LEGACY_VERSIONS, MCP_BODY_BYTES | 17,675 | ace1fccae7ac |
| [src/server/v2/member-downloads.mts](src/server/v2/member-downloads.mts) | Symbols · FREE_BYTES, DownloadOptions, Downloads | 15,283 | d33e7947c7d9 |
| [src/server/v2/member-tools.mts](src/server/v2/member-tools.mts) | Symbols · LEVELS_FROM, MEMBER_CALLS | 24,519 | 9b556b4a3a5c |
| [src/server/v2/member-upstream.mts](src/server/v2/member-upstream.mts) | Symbols · PLUS_LINK_URL, LEVELS_BASE, HISTORY_BASE, MemberError | 10,993 | cace30b47cfe |
| [src/server/v2/member-worker.mts](src/server/v2/member-worker.mts) | Symbols · ToMemberWorker, FromMemberWorker, answerMember | 2,731 | a7f322379b1b |
| [src/server/v2/member.mts](src/server/v2/member.mts) | Symbols · MEMBER_PATH, PLUS_LEVEL, passLevel, MemberStatusBody | 16,439 | 08ea45086470 |
| [src/server/v2/merge.mts](src/server/v2/merge.mts) | MTS · merge | 39 | c78c6c575f48 |
| [src/server/v2/oi-sampler.mts](src/server/v2/oi-sampler.mts) | Symbols · SAMPLED_OI_VENUES, OI_SAMPLE_MS, OI_FALLBACK_MS, OI_READ_DEADLINE_MS | 26,844 | c0fd37636a32 |
| [src/server/v2/paced-read.mts](src/server/v2/paced-read.mts) | Symbols · BAR_SLICE_MS, TURN_MS, letGo, slicesOf | 4,915 | 45d147f4ca93 |
| [src/server/v2/prints.mts](src/server/v2/prints.mts) | Symbols · SqlitePrintStore, PrintStream | 7,412 | a695a23c497e |
| [src/server/v2/prune.mts](src/server/v2/prune.mts) | Symbols · pruneSql, PRUNE_EVERY_MS, PruneClock | 1,811 | 57ae26815670 |
| [src/server/v2/recorder.mts](src/server/v2/recorder.mts) | MTS · recorder | 42 | f24a7f58d2b2 |
| [src/server/v2/series.mts](src/server/v2/series.mts) | MTS · series | 40 | df1e444eae56 |
| [src/server/v2/slow-log.mts](src/server/v2/slow-log.mts) | Symbols · SlowLog, SLOW_SLICE_MS, openSlowLog, slow | 7,777 | fe5ec13f8b8b |
| [src/server/v2/start.mts](src/server/v2/start.mts) | Symbols · LOAD_TURN_MS, HOLD_MS, MAX_HELD, LoadSteps | 11,601 | 79bae269f23a |
| [src/server/v2/store.mts](src/server/v2/store.mts) | Symbols · SqliteColumnStore | 12,962 | d8252173fdea |
| [src/server/v2/venues.mts](src/server/v2/venues.mts) | Symbols · ExtraVenue, RECOMMENDED_EXTRA_VENUES, ExtraVenues | 5,563 | ce4e37f7302c |
| [src/server/v2/wire.mts](src/server/v2/wire.mts) | Symbols · encodeColumns, encodeLt, encodeTape, encodeLevels | 1,862 | 828e2cb6bf01 |
| [src/server/v2/work-lane.mts](src/server/v2/work-lane.mts) | Symbols · LANE_QUIET_MS, Turn, WorkLane | 5,937 | 3ef81eda1193 |
| [src/server/ws-runtime.d.ts](src/server/ws-runtime.d.ts) | TS · ws runtime.d | 1,597 | 8b57307fce86 |

[Contents](#contents)

## src/shared

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [src/shared/absorption-archive.ts](src/shared/absorption-archive.ts) | Symbols · Chunk, AbsorptionArchive | 11,942 | 7e8a1e19d49d |
| [src/shared/absorption-hours.ts](src/shared/absorption-hours.ts) | Symbols · AbsorptionHour | 5,514 | 78c3d83dde1d |
| [src/shared/absorption.ts](src/shared/absorption.ts) | Symbols · ABSORPTION_WINDOW_MS, GROUP_FLOOR_USD, GROUPS_PER_MINUTE, LATE_MS | 56,282 | 5487235148c2 |
| [src/shared/binance-routes.ts](src/shared/binance-routes.ts) | Symbols · Host, useBinanceRoutes, RECHECK_FIRST_MS, Route | 10,072 | 6dddaef871c9 |
| [src/shared/book-side.ts](src/shared/book-side.ts) | Symbols · BookSide | 4,617 | 15121f297886 |
| [src/shared/bybit-full-book.ts](src/shared/bybit-full-book.ts) | Symbols · Side, FullDelta, FullSnapshot, fullSnapshotUrl | 38,044 | 729bac702d57 |
| [src/shared/coins.ts](src/shared/coins.ts) | Symbols · EARLIER_BROWSER_VENUES, COIN_VENUES, CoinVenue, OPTIONAL_VENUES | 24,679 | f89e716a6d4f |
| [src/shared/columns.ts](src/shared/columns.ts) | Symbols · ColumnSet, packLt, ColumnsFrame, CONTIGUOUS_GAP_MS | 2,782 | 4f8145bf0709 |
| [src/shared/connector.ts](src/shared/connector.ts) | Symbols · ConnectorState, ConnectorStatus, TradeEvent, OiEvent | 37,164 | 85629afdf09a |
| [src/shared/coverage.ts](src/shared/coverage.ts) | Symbols · CoverageMetric, COVERAGE_METRICS, MAX_PASS_GAP_MS, MAX_COVERAGE_SPAN_MS | 22,070 | 73b90a1c7311 |
| [src/shared/dhan-replay.ts](src/shared/dhan-replay.ts) | Dhan replay connector for the shared order book | 1,830 | 806566d84365 |
| [src/shared/engine.ts](src/shared/engine.ts) | Symbols · VenueState, VenueStatus, EngineMarket, EngineBootstrap | 73,843 | 6a43dd8fcb4a |
| [src/shared/families.ts](src/shared/families.ts) | Symbols · MarketKind, Lane, Family, familyKey | 1,971 | 6e1e32a91834 |
| [src/shared/far-book.ts](src/shared/far-book.ts) | Symbols · FAR_EVERY_MS, FarBook, FarSource, farSource | 8,918 | a402f3826ec4 |
| [src/shared/flow.ts](src/shared/flow.ts) | Symbols · FLOW_SEC, FLOW_MEMORY_MS, FLOW_STORE_MS, FLOW_RING | 43,218 | 421deff5941c |
| [src/shared/footprint.ts](src/shared/footprint.ts) | Symbols · COLD_CACHE_MINUTES, TradeLike, FootprintRow, SIZE_EDGES | 99,196 | ef379d266d32 |
| [src/shared/grid.ts](src/shared/grid.ts) | Symbols · gridStepFor | 402 | 9e415f51f569 |
| [src/shared/history-hour.ts](src/shared/history-hour.ts) | Symbols · HistoryRows, noRows, HOUR_MS, HistoryColumn | 39,074 | 7a47df674b06 |
| [src/shared/history.ts](src/shared/history.ts) | Symbols · Fetcher, socketRequest, WEB_GET_TIMEOUT_MS, webGet | 37,105 | 93ade0b32ae1 |
| [src/shared/hyperliquid-bounds.ts](src/shared/hyperliquid-bounds.ts) | Symbols · HyperliquidGroupingBounds, hyperliquidGroupingBoundsDecimal, hyperliquidSideStep, hyperliquidBookStep | 6,043 | d3af01aaafaf |
| [src/shared/hyperliquid-join.ts](src/shared/hyperliquid-join.ts) | Symbols · HL_COARSE_FIGS, readsFine, GroupedFrame, Seam | 5,384 | 1718e2015d07 |
| [src/shared/index.ts](src/shared/index.ts) | TS · index | 3,870 | 36d557f78e7c |
| [src/shared/kept-cache.ts](src/shared/kept-cache.ts) | Symbols · PROTECT_MS, KeptCache | 3,740 | 426dedb93508 |
| [src/shared/levels.ts](src/shared/levels.ts) | Symbols · SideLevels, ValuedBook, usableStep, usableEpoch | 7,296 | 5781ba6e3be9 |
| [src/shared/liquidations.ts](src/shared/liquidations.ts) | Symbols · LiquidatedSide, ReportedKind, LiquidationEvent, Liquidation | 13,154 | a8b65e090241 |
| [src/shared/loading.ts](src/shared/loading.ts) | Symbols · Loading | 1,442 | 1acde33b5d1f |
| [src/shared/long-short.ts](src/shared/long-short.ts) | Symbols · LsPopulation, LsMetric, LS_METRICS, LsPoint | 61,402 | d91a58b338e4 |
| [src/shared/lt-sample.ts](src/shared/lt-sample.ts) | Symbols · LT_HALF_LIVES, LT_FIELDS, LT_LENGTH, ltWeight | 3,395 | 1b04609d6ea4 |
| [src/shared/lt-windows.ts](src/shared/lt-windows.ts) | Symbols · LtMinute, LtWindows, ltWindows, validHalf | 2,822 | f2a72320e074 |
| [src/shared/merge.ts](src/shared/merge.ts) | Symbols · MAX_DISTANCE, MergeKernel, KERNEL_FROM, useMergeKernel | 4,064 | e564242e0e66 |
| [src/shared/oi-archive.ts](src/shared/oi-archive.ts) | Symbols · OI_ARCHIVE_DAYS, binanceOiArchiveDay, binanceOiArchive, forgetOiArchive | 6,397 | 769a537babe7 |
| [src/shared/oi-close.ts](src/shared/oi-close.ts) | Symbols · OI_CLOSE_AT_MS, OI_LATE_MS, closeRead, filedAt | 4,026 | 72021cfd953d |
| [src/shared/oi-profile.ts](src/shared/oi-profile.ts) | Symbols · OI_GAP_MS, inverseOiId, oiInstrument, OiProfileAnswer | 5,003 | cc39bfbe377a |
| [src/shared/oi-sides.ts](src/shared/oi-sides.ts) | Symbols · hyperliquidOneSide, oneSidedReading | 1,620 | 475e9e612101 |
| [src/shared/orders.ts](src/shared/orders.ts) | Symbols · FillLike, MarketOrder, ORDER_QUIET_MS, venueOrderKey | 6,042 | c9c3f10ae821 |
| [src/shared/phase26.ts](src/shared/phase26.ts) | Validate and decode binary keyframes and deltas | 11,382 | c0d0fa1f4d98 |
| [src/shared/price-history.ts](src/shared/price-history.ts) | Symbols · PriceHistoryAnswer, PriceTarget, PRICE_QUERY_BARS, PRICE_TIMEFRAMES | 12,383 | 22df5c5f19d5 |
| [src/shared/print-sums.ts](src/shared/print-sums.ts) | Symbols · WHALE_BANDS_USD, SumRow, PrintSumsAnswer, SummedPrint | 4,279 | 41eda9c6c72d |
| [src/shared/prints.ts](src/shared/prints.ts) | Symbols · Print, WirePrint, PrintRow, PrintsOnly | 21,636 | 65cc66c710df |
| [src/shared/profile.ts](src/shared/profile.ts) | Symbols · pointOfControl, valueArea, ValueLevels, levelsOf | 4,176 | ad677d23b66d |
| [src/shared/recorder.ts](src/shared/recorder.ts) | Symbols · COLUMN_MS, SAMPLE_MS, STALE_MS, RETENTION_MS | 53,033 | 4547fd5c8c60 |
| [src/shared/recording-merge.ts](src/shared/recording-merge.ts) | Symbols · fullerFlowMinute, SAME_VOLUME, fullerFootprintMinute, fullerColumn | 3,592 | 0e81202d6481 |
| [src/shared/recovery.ts](src/shared/recovery.ts) | Symbols · HistoryTrade, Cursor, PageRequest, HistorySource | 23,850 | 8618c5c635e5 |
| [src/shared/restart.ts](src/shared/restart.ts) | Symbols · RecordedBefore | 1,843 | ae579fb8c589 |
| [src/shared/series.ts](src/shared/series.ts) | Symbols · TIMEFRAMES, timeframeMs, CandleRow, Candle | 9,198 | 27c3e2714e1b |
| [src/shared/slicers.ts](src/shared/slicers.ts) | Symbols · SlicerKind, SlicerOptions, SLICER_DEFAULTS, GRACE_MS | 21,330 | 4444a5d94dc8 |
| [src/shared/tape.ts](src/shared/tape.ts) | Symbols · TapeBatch, TAPE_BATCH_MS, TAPE_BATCH_MAX, packTape | 4,451 | 4287c9c790cc |
| [src/shared/venues.ts](src/shared/venues.ts) | Symbols · BinanceSpotTrades, BinancePerpTrades, BinanceLiquidations, PERP_SOCKET_TURN | 72,406 | 21a26f2ec66d |
| [src/shared/wire.ts](src/shared/wire.ts) | Symbols · WIRE_COLUMNS, WIRE_LEVELS, WIRE_TAPE, WIRE_LT | 21,215 | 0a93375bb99c |

[Contents](#contents)

## tests

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [tests/absorption-archive.test.mts](tests/absorption-archive.test.mts) | Test · the archive gives back every group and minute as it was given, judges as markedPart does, and lets go… | 17,688 | b933777f4d24 |
| [tests/absorption-hours.test.mts](tests/absorption-hours.test.mts) | Test · the packed hours answer what reading every group answered, and what judging every group gives, at… | 30,968 | 30593f9233f0 |
| [tests/absorption-profile.test.mts](tests/absorption-profile.test.mts) | Test · the column adds up exactly what judging every group gives, more than 4,000 an instrument, store and… | 23,156 | 3efdff651c01 |
| [tests/absorption.test.mts](tests/absorption.test.mts) | Test · the detector marks exactly what the rule marks, at any threshold, and counts the window sums of every… | 70,627 | 4b928112e96e |
| [tests/adapter-review.test.mts](tests/adapter-review.test.mts) | Test · Bitfinex: a lower-case t marks the trading pair, and a capital T is a letter of the symbol | 834 | ce5aa747e487 |
| [tests/adapters.test.mts](tests/adapters.test.mts) | Test · Hyperliquid request descriptors are deterministic and side-effect free | 26,621 | 05e5aec7e081 |
| [tests/agent-tools.test.mts](tests/agent-tools.test.mts) | Test · the tools stay within what browsers take: names, descriptions, schemas | 16,120 | 56cbb8c414cd |
| [tests/anchor-format.test.mts](tests/anchor-format.test.mts) | Test · a date and a time typed on the chart\ | 2,269 | aad2f3aae0aa |
| [tests/anchors.test.mts](tests/anchors.test.mts) | Test · a period starts at midnight, on Monday, on the first of a month, of a quarter, of a year, in the zone | 12,029 | 7fc770a1ecb8 |
| [tests/app-ai-connect.test.mts](tests/app-ai-connect.test.mts) | Test · the prompt names the door on the recorder\ | 16,989 | b36dcb0e1680 |
| [tests/app-alerts.test.mts](tests/app-alerts.test.mts) | Test · a cool-down is per key and lasts its time; the cap counts every kind together | 33,316 | acb8725b0078 |
| [tests/app-anomaly.test.mts](tests/app-anomaly.test.mts) | Test · a spike above mean + k sigma of the bars before it is flagged, the bars around it are not | 2,638 | 0618c6dc437c |
| [tests/app-archive-client.test.mts](tests/app-archive-client.test.mts) | Test · the long history is read in a worker, started once the service has tiles; what it does not keep stays… | 4,115 | 3f1add865773 |
| [tests/app-archive-coverage.test.mts](tests/app-archive-coverage.test.mts) | Test · a book\ | 3,466 | af0f3c1884e5 |
| [tests/app-archive-hub.test.mts](tests/app-archive-hub.test.mts) | Test · an arrival is spliced in only inside what is held, on its grid; one on another grid asks for the book… | 26,334 | e5c6304090fb |
| [tests/app-archive-source.test.mts](tests/app-archive-source.test.mts) | Test · the engine answer goes out at once; the packs come meanwhile, and then each window has one owner | 33,953 | 2c87df95726f |
| [tests/app-archive-tiles.test.mts](tests/app-archive-tiles.test.mts) | Test · levels: nothing under a dollar, then within half a percent of the dollars, saturating at 65535 | 9,774 | f50f64486876 |
| [tests/app-bar-customize.test.mts](tests/app-bar-customize.test.mts) | Test · bar spec key travels in full Backup while local usage stays LOCAL_ONLY | 26,265 | c8ba114a48dc |
| [tests/app-bar-stats.test.mts](tests/app-bar-stats.test.mts) | Test · volume, delta, cumulative delta and the buy/sell split follow the executions of each bar | 41,713 | cbf75378617c |
| [tests/app-book-cues.test.mts](tests/app-book-cues.test.mts) | Test · the first publication of a book is a baseline and a repeat of it is nothing at all | 137,336 | 4064d7260323 |
| [tests/app-book-levels.test.mts](tests/app-book-levels.test.mts) | Test · the order book\ | 1,067 | 9ac6dc451679 |
| [tests/app-browser-source.test.mts](tests/app-browser-source.test.mts) | Test · a worker that fails before it is ready rejects what waits on it, and every request after | 17,653 | b0ec8e969580 |
| [tests/app-btc-only.test.mts](tests/app-btc-only.test.mts) | Test · the coin picker says it above the list and names the levels on BTC\ | 3,935 | 84504041b355 |
| [tests/app-candle-model.test.mts](tests/app-candle-model.test.mts) | Test · saved settings are read field by field, anything that does not check out falls back to its default | 22,473 | a68c64418910 |
| [tests/app-candle-switch.test.mts](tests/app-candle-switch.test.mts) | Test · a zoom out to longer candles lights them in the top bar at once and says so once they have stood | 4,192 | 4bf170443706 |
| [tests/app-cell-menu.test.mts](tests/app-cell-menu.test.mts) | Test · under the Liquidations layer Cell details says it pins the levels there, not the depth of the book | 8,162 | 3d6473abe171 |
| [tests/app-cell-sources.test.mts](tests/app-cell-sources.test.mts) | Test · a cell takes the share of each bin inside its price band and of each column inside its time span | 2,129 | 1a8d7753dc21 |
| [tests/app-chart-extremes.test.mts](tests/app-chart-extremes.test.mts) | Test · the highest high and the lowest low of the candles whose middle is in view, each at the first candle… | 3,436 | 985aa6c612b6 |
| [tests/app-chart-history.test.mts](tests/app-chart-history.test.mts) | Test · a file is read as it was written, and bytes that are not one are refused | 27,979 | bc2c88503444 |
| [tests/app-chips-status.test.mts](tests/app-chips-status.test.mts) | Test · a few venues all get a chip; many get a handful and a menu, and one over the limit just gets its chip | 5,351 | 1e4cc4416f05 |
| [tests/app-client.test.mts](tests/app-client.test.mts) | Test · server frames decode on the client to identical arrays | 19,658 | 1ab1ffb195b5 |
| [tests/app-column-read.test.mts](tests/app-column-read.test.mts) | Test · the column read is shaded from top to bottom in the text colour, cut to the plot | 3,872 | 487e3da3cd4b |
| [tests/app-column-step.test.mts](tests/app-column-step.test.mts) | Test · an old range at a minute\ | 4,477 | 81deee1946b9 |
| [tests/app-columns-early.test.mts](tests/app-columns-early.test.mts) | Test · a history that says the map was answered from the newest recordings asks for its columns whole again;… | 4,881 | 3731b0498f58 |
| [tests/app-css-has.test.mts](tests/app-css-has.test.mts) | Test · the check finds the rules that restyled the page\ | 6,249 | f0cfc94926a0 |
| [tests/app-cue-board.test.mts](tests/app-cue-board.test.mts) | Test · the crest runs out through the cell for an addition and back in for a decrease, over the same time | 28,414 | 756eb3b723ee |
| [tests/app-cue-contacts.test.mts](tests/app-cue-contacts.test.mts) | Test · a buyer\ | 8,102 | 3a48fd3cb1aa |
| [tests/app-cue-trades.test.mts](tests/app-cue-trades.test.mts) | Test · what traded at a row between two snapshots: the orders that reached it on that venue, on the side… | 9,958 | 5d10c65f15bb |
| [tests/app-cvd-flash.test.mts](tests/app-cvd-flash.test.mts) | Test · a line end measures only the flow at its live edge since it was last drawn | 3,113 | d21a887b148c |
| [tests/app-cvd-hero.test.mts](tests/app-cvd-hero.test.mts) | Test · a line is drawn over its own extent, zero kept in view when it starts from zero, with a tenth of air… | 9,889 | 82cc442552f8 |
| [tests/app-cvd-missing.test.mts](tests/app-cvd-missing.test.mts) | Test · with the Spot filter on, the five exchanges that have no spot market are said to be hidden by it, and… | 6,517 | da3084bd609d |
| [tests/app-cvd-model.test.mts](tests/app-cvd-model.test.mts) | Test · exchanges are ranked by volume, a spot twin shares its exchange, and an instrument with no flow is… | 23,795 | 5ee5431265c2 |
| [tests/app-cvd-row-slices.test.mts](tests/app-cvd-row-slices.test.mts) | Test · the minutes asked for are spread along the price\ | 12,249 | 97318c36a03c |
| [tests/app-cvd-row-sums.test.mts](tests/app-cvd-row-sums.test.mts) | Test · a size\ | 8,195 | 4433e575c7e9 |
| [tests/app-cvd-rows.test.mts](tests/app-cvd-rows.test.mts) | Test · orders that are alike are each counted: in an answer, in an answer made of parts, and as the stream… | 50,518 | 058910016d82 |
| [tests/app-cvd-sizes.test.mts](tests/app-cvd-sizes.test.mts) | Test · the bars\x27 timeframe gives at most two bars a pixel column, and holds within a band so a window… | 16,730 | ada7ad31ee55 |
| [tests/app-cvd-strip.test.mts](tests/app-cvd-strip.test.mts) | Test · the default bands are the four of the sample: under 25K, the rest of retail, the middle, and whales | 23,883 | 42c9484236f5 |
| [tests/app-cvd-track.test.mts](tests/app-cvd-track.test.mts) | Test · the minutes before the seconds and the seconds make one running delta, with no step where they meet | 11,282 | 7c67125af94b |
| [tests/app-cvd-traders.test.mts](tests/app-cvd-traders.test.mts) | Test · the cells used here read back as bought and sold | 9,184 | afaaf711bcd9 |
| [tests/app-cvd-window.test.mts](tests/app-cvd-window.test.mts) | Test · the Map span ends at now (the map runs on past it) and starts where the flow does when that is later | 4,238 | 1a1b8bd991ef |
| [tests/app-cvd.test.mts](tests/app-cvd.test.mts) | Test · a venue and its spot twin are one family, and a market of unknown kind counts as a perpetual | 17,959 | 3df39136abc3 |
| [tests/app-data.test.mts](tests/app-data.test.mts) | Test · a ZIP written piece by piece opens, and each file in it is what was written | 8,717 | 4d9b5de15c8f |
| [tests/app-defaults.test.mts](tests/app-defaults.test.mts) | Test · a first visit starts with no pane under the map, the flow column beside it and the book collapsed… | 23,322 | b5a50755de6a |
| [tests/app-depth-bars.test.mts](tests/app-depth-bars.test.mts) | Test · the candles needed are those on screen and the baseline before them, whole, and none past a replay | 9,881 | dbb2dc6aeff5 |
| [tests/app-depth-column-panes.test.mts](tests/app-depth-column-panes.test.mts) | Test · a Depth pane for each column: each column\ | 13,742 | de143041b9a7 |
| [tests/app-depth-copies.test.mts](tests/app-depth-copies.test.mts) | Test · the copies are read field by field from a save, a layout, a layouts file or a backup | 19,123 | d8a2229d1cd5 |
| [tests/app-depth-gaps.test.mts](tests/app-depth-gaps.test.mts) | Test · a gap runs from when the last snapshot stops standing to the next one | 5,951 | c0d3e7b08505 |
| [tests/app-depth-history.test.mts](tests/app-depth-history.test.mts) | Test · a moment is ranked by the closing minute of the window that closed last by then, against the closing… | 23,385 | b4fdacc0920c |
| [tests/app-depth-lens.test.mts](tests/app-depth-lens.test.mts) | Test · ring widths: the first from the price to its band, each next from the band inside it | 5,990 | a8278dfb3955 |
| [tests/app-depth-look.test.mts](tests/app-depth-look.test.mts) | Test · the band under the pointer: the innermost band whose edge is past the pointer, on its side of the… | 16,773 | 23511ae6c2d1 |
| [tests/app-depth-series.test.mts](tests/app-depth-series.test.mts) | Test · a book that keeps its shape while the price climbs has the same depth every minute (no centre from… | 9,474 | 4ca0cded14c3 |
| [tests/app-depth-settings.test.mts](tests/app-depth-settings.test.mts) | Test · the default is five doubling bands from ±0.31 % to ±5 %, drawn in full on a linear scale with the table | 10,081 | 9bd46372151d |
| [tests/app-depth-sound.test.mts](tests/app-depth-sound.test.mts) | Test · percentiles are by nearest rank | 14,813 | cfea75edbef2 |
| [tests/app-depth-start.test.mts](tests/app-depth-start.test.mts) | Test · the row shows once the view is framed and while it begins before the recording, wherever the view ends | 11,876 | 649ec6662f62 |
| [tests/app-depth-zone.test.mts](tests/app-depth-zone.test.mts) | Test · a ring above the price runs up from the band inside it, below the price down from it | 10,041 | ca77de82fce7 |
| [tests/app-device.test.mts](tests/app-device.test.mts) | Test · a narrow window is a phone, a wide one is a desktop | 3,804 | e70fecf24a28 |
| [tests/app-dock.test.mts](tests/app-dock.test.mts) | Test · every window opens on the Map until a tab is tapped (Karl, 2026-12-22; Liq on a phone from 2026-11-29) | 10,492 | 9f3efba8af5c |
| [tests/app-drag.test.mts](tests/app-drag.test.mts) | Test · a press on the title that moves only a few pixels is a click; further than that the window follows… | 7,989 | cf6e954173f2 |
| [tests/app-economic-cues.test.mts](tests/app-economic-cues.test.mts) | Test · the flow column: each lane\ | 7,109 | bd5c4b230527 |
| [tests/app-env-urls.test.mts](tests/app-env-urls.test.mts) | Test · resolveConfiguredUrl keeps fallback when unset and disables on empty or off | 9,069 | 858b1a4c355c |
| [tests/app-favourites.test.mts](tests/app-favourites.test.mts) | Test · starPoints returns 10 symmetric alternating vertices starting straight up | 24,310 | a80344811faa |
| [tests/app-flow-book.test.mts](tests/app-flow-book.test.mts) | Test · live seconds make a series, and a second sent again replaces what the page had | 2,498 | 4842103baa90 |
| [tests/app-flow-ids.test.mts](tests/app-flow-ids.test.mts) | Test · the flow views count venues with a book on the map, their chips left on, inside the Spot / Perp filter | 17,758 | 58b65bee21eb |
| [tests/app-flow-link.test.mts](tests/app-flow-link.test.mts) | Test · a size row\ | 33,143 | 4e9136894f4f |
| [tests/app-footprint-load.test.mts](tests/app-footprint-load.test.mts) | Test · a long view comes in slices, newest first, each bar asked for once; then only the bars that can still… | 38,253 | 06da83bca9af |
| [tests/app-footprint.test.mts](tests/app-footprint.test.mts) | Test · a row gets a bar only when one side dominates, on the dominant side | 4,624 | 6e3ebd2079c2 |
| [tests/app-format-fast.test.mts](tests/app-format-fast.test.mts) | Test · the fast compact form writes what Intl writes: random sizes from $1K to $10 quadrillion, both signs,… | 1,707 | 30301c62f77a |
| [tests/app-gif-budget.test.mts](tests/app-gif-budget.test.mts) | Test · the limit is 15 MB counted the smaller way | 15,335 | 7bffef5073cf |
| [tests/app-gif-capture.test.mts](tests/app-gif-capture.test.mts) | Test · a GIF is named as the picture is, with its own extension | 1,195 | c1f0dc959978 |
| [tests/app-gif-encoder.test.mts](tests/app-gif-encoder.test.mts) | Test · LZW gives back what it was given, for every code size, across table clears and runs | 15,155 | 3048d9f5da48 |
| [tests/app-gif-quant.test.mts](tests/app-gif-quant.test.mts) | Test · CIELAB and back gives the colour again, and lightness runs from black to white | 10,951 | cdfbf7412226 |
| [tests/app-gl-build.test.mts](tests/app-gl-build.test.mts) | Test · a program being built is asked about without waiting: not built, and its link status is not asked… | 7,193 | f9b16199c358 |
| [tests/app-glass-depth.test.mts](tests/app-glass-depth.test.mts) | Test · SURFACE_TABLE classifies every opening/floating surface cleanly and stays aligned with SURFACES | 15,122 | 646b5329e9b4 |
| [tests/app-glass-fills.test.mts](tests/app-glass-fills.test.mts) | Test · the Glass material keeps the fill of every control that is lit, held, or painted the accent | 7,063 | b13b64dc6fb9 |
| [tests/app-glass-hand.test.mts](tests/app-glass-hand.test.mts) | Test · the settings are read whatever was saved, and start as the miniature drew its rings | 2,800 | 5148bdc78b52 |
| [tests/app-glass-join.test.mts](tests/app-glass-join.test.mts) | Test · compact bottom sheets: SURFACE_TABLE, settled eligibility, top-edge-only sparks, frost 0 default, and… | 32,304 | f2a587fe2434 |
| [tests/app-glass-phone.test.mts](tests/app-glass-phone.test.mts) | Test · phone Pop-up glass row writes store.state.glass, resets sliders on kind change, and toggles the reset key | 17,029 | b455f7473c91 |
| [tests/app-glass-solid.test.mts](tests/app-glass-solid.test.mts) | Test · a dropdown\ | 1,242 | 46355d2b96c8 |
| [tests/app-glass-studio.test.mts](tests/app-glass-studio.test.mts) | Test · Design Studio Glass tab: every glass listed whatever Waves is, hover preview, click staging, sliders,… | 48,153 | 8e4a80cca502 |
| [tests/app-glass-surface.test.mts](tests/app-glass-surface.test.mts) | Test · readGlass validates junk and falls back field by field | 16,486 | 2d0c53361348 |
| [tests/app-glass-touch.test.mts](tests/app-glass-touch.test.mts) | Test · a hand at rest sends nothing into the water; a moving one leaves a wake that grows with its speed, to… | 4,603 | a28a5bfc7f1d |
| [tests/app-group-circles.test.mts](tests/app-group-circles.test.mts) | Test · every lane lights its own circles: +PnL, −PnL, Everyone and each of the sixteen, by all-time profit… | 44,881 | 48b9efd370fc |
| [tests/app-group-flows.test.mts](tests/app-group-flows.test.mts) | Test · flowUrls derives group-flows index, day and 4-hour rollup URLs beside the levels URL | 35,573 | fe4aad0c4d90 |
| [tests/app-guide-i18n.test.mts](tests/app-guide-i18n.test.mts) | Test · the guide has words to translate: its text and what its pictures draw | 4,155 | 2ad8ee483f5d |
| [tests/app-guide-search.test.mts](tests/app-guide-search.test.mts) | Test · folding drops case, accents and width, and remembers where every letter came from | 10,276 | 8bc4531ad4de |
| [tests/app-guide.test.mts](tests/app-guide.test.mts) | Test · the Mirror picture says what the profile box says: the heavier side by its price side, about even,… | 16,110 | e9de61953ac5 |
| [tests/app-heat-coins.test.mts](tests/app-heat-coins.test.mts) | Test · a raster in coins: each row over the price in its middle, row 0 the lowest; a row at or below zero… | 8,991 | 476508906246 |
| [tests/app-heat-scale-preview.test.mts](tests/app-heat-scale-preview.test.mts) | Test · scaleViewKey and boundsCover match a view across small live-edge drift and reject view or parameter… | 21,311 | 131958a144f1 |
| [tests/app-heat-scales.test.mts](tests/app-heat-scales.test.mts) | Test · decombColumn keeps dollars exactly, leaves near bins untouched, and spreads far bins across their… | 35,965 | a5bd2613aaa9 |
| [tests/app-heat-window.test.mts](tests/app-heat-window.test.mts) | Test · the neutral position is the percentile baseline itself | 4,777 | c039e3ead3f3 |
| [tests/app-heat-zoom.test.mts](tests/app-heat-zoom.test.mts) | Test · the part of the map under the pointer: chart, price scale (with the profile column), time strip | 27,710 | 8eeac42e292d |
| [tests/app-hl-net.test.mts](tests/app-hl-net.test.mts) | Test · a reading\ | 9,909 | 1fde27b2069b |
| [tests/app-hl-sides.test.mts](tests/app-hl-sides.test.mts) | Test · a file is read when its cells and bands are in the order the page reads, a broken row is left out | 23,334 | ff659cd6ca6b |
| [tests/app-hover-book.test.mts](tests/app-hover-book.test.mts) | Test · the map hover names the side of the book that holds more, and nothing for an empty cell | 758 | 5d5c5d5927d9 |
| [tests/app-hover-rows.test.mts](tests/app-hover-rows.test.mts) | Test · shares round together to 100 by the largest remainders, and a ratio prints two decimals below ten,… | 32,597 | 876d35372180 |
| [tests/app-hub-review.test.mts](tests/app-hub-review.test.mts) | Test · a market that is not the reference has its mark moved by its own live candle, while that is fresh | 20,214 | ba55e97a0280 |
| [tests/app-hub-stand-in.test.mts](tests/app-hub-stand-in.test.mts) | Test · a browser whose chart market is the reference and has no candles fills it from Binance spot, and a… | 11,414 | 4fccf7ea6ad1 |
| [tests/app-i18n-packs.test.mts](tests/app-i18n-packs.test.mts) | Test · the page has words to translate, and every one of them is a plain English sentence | 11,092 | f75ef84c302e |
| [tests/app-i18n.test.mts](tests/app-i18n.test.mts) | Test · the browser\ | 4,717 | d0fe86d90196 |
| [tests/app-infobox.test.mts](tests/app-infobox.test.mts) | Test · a label and its value share a row and the box is as wide as the widest of each plus the gap and padding | 13,158 | 644e07d302e4 |
| [tests/app-labels.test.mts](tests/app-labels.test.mts) | Test · the names at the lines\ | 1,133 | d39bfb46ccfb |
| [tests/app-ladder-cue-settings.test.mts](tests/app-ladder-cue-settings.test.mts) | Test · a page that saved no cue settings gets them on, and every choice it saved is kept | 2,562 | 3a849d117f7c |
| [tests/app-ladder-cue.test.mts](tests/app-ladder-cue.test.mts) | Test · the balance at each distance compares what both sides hold within that distance, and rows the same… | 4,042 | 46c6088f099d |
| [tests/app-ladder-curves.test.mts](tests/app-ladder-curves.test.mts) | Test · venue lines: each venue\ | 14,322 | 18975da15c49 |
| [tests/app-ladder-info-cues.test.mts](tests/app-ladder-info-cues.test.mts) | Test · the figure the pointer reads for a row is the one its cell was lit with: the sum of what changed… | 9,135 | f22103261bf9 |
| [tests/app-ladder-weight.test.mts](tests/app-ladder-weight.test.mts) | Test · a book as deep far away as near keeps its true lengths | 2,797 | 5b88e225f74d |
| [tests/app-ladder-zoom.test.mts](tests/app-ladder-zoom.test.mts) | Test · the zoom steps are strictly increasing so that finer and coarser are unambiguous | 13,617 | 06da445938cd |
| [tests/app-lane-names.test.mts](tests/app-lane-names.test.mts) | Test · six columns of 98 px: each group\ | 13,896 | 14910962bade |
| [tests/app-late-hours.test.mts](tests/app-late-hours.test.mts) | Test · the feeds worker\ | 16,175 | bbba9144ba1a |
| [tests/app-lazy.test.mts](tests/app-lazy.test.mts) | Test · a stale page reloads itself once, and not again within half a minute, so a file that is really… | 991 | 4ee442e5c8c9 |
| [tests/app-levels-coins.test.mts](tests/app-levels-coins.test.mts) | Test · a grouping asked in coins carries each row over the price in its middle, beside the same dollars | 3,405 | d54a3d6f329e |
| [tests/app-levels-memo.test.mts](tests/app-levels-memo.test.mts) | Test · a frame grouped twice the same way is grouped once, and the answer is what grouping it fresh gives | 9,162 | 61a4afa979e6 |
| [tests/app-line-isolate.test.mts](tests/app-line-isolate.test.mts) | Test · a click hides a line and the next shows it again; the last line drawn is never hidden; keys of other… | 5,720 | 1e71e0657bf4 |
| [tests/app-liq-band.test.mts](tests/app-liq-band.test.mts) | Test · a selection is walked from the side the price comes from, and both ways where the price is inside it | 16,041 | ef1006ef214d |
| [tests/app-liq-builder.test.mts](tests/app-liq-builder.test.mts) | Test · saved: Everyone &#124; −PnL is a split of traders; side by side and the scale are read back, and a… | 18,062 | 505323cfe9e2 |
| [tests/app-liq-chips.test.mts](tests/app-liq-chips.test.mts) | Test · every saved choice lights exactly one cell, and the cell says what the phone draws (members and visitors) | 18,321 | 532d6c6fb4f1 |
| [tests/app-liq-cohorts-split.test.mts](tests/app-liq-cohorts-split.test.mts) | Test · Everyone &#124; +PnL &#124; −PnL is a fifth split, a split of traders, drawn where liquidations or… | 23,265 | 62e336a3a063 |
| [tests/app-liq-days.test.mts](tests/app-liq-days.test.mts) | Test · two panes needing different stretches share the days, two questions at a time, the newest first | 11,718 | 34b4bbf71def |
| [tests/app-liq-foot.test.mts](tests/app-liq-foot.test.mts) | Test · the Liq tab\ | 3,920 | e16716c5fea7 |
| [tests/app-liq-heat.test.mts](tests/app-liq-heat.test.mts) | Test · a bucket\ | 47,266 | 0dc324d61502 |
| [tests/app-liq-history.test.mts](tests/app-liq-history.test.mts) | Test · the history lives beside the levels file, and a day is named as the service names it | 27,752 | ff3bc974d6ad |
| [tests/app-liq-levels.test.mts](tests/app-liq-levels.test.mts) | Test · the file is read field by field, and refused whole when any part is off | 36,769 | 96339a7e6d31 |
| [tests/app-liq-look.test.mts](tests/app-liq-look.test.mts) | Test · Fit view puts the largest row in view at four fifths; Steady also counts the rows near the view | 22,592 | 56407b438e4d |
| [tests/app-liq-losing.test.mts](tests/app-liq-losing.test.mts) | Test · the −PnL group is a group of the choice: read back from a save, named apart, and the arrow keys reach it | 44,980 | f9fec847abc0 |
| [tests/app-liq-math.test.mts](tests/app-liq-math.test.mts) | Test · the steady ruler: the largest row within half a view of the view, over four fifths, never below 1 | 5,724 | 3bf8ccf27996 |
| [tests/app-liq-phone-map.test.mts](tests/app-liq-phone-map.test.mts) | Test · a phone\ | 5,740 | ff79e76405f5 |
| [tests/app-liq-pinned.test.mts](tests/app-liq-pinned.test.mts) | Test · a phone\ | 5,666 | 91a7c9e90931 |
| [tests/app-liq-plus.test.mts](tests/app-liq-plus.test.mts) | Test · while Plus is free every visitor reads what Plus opens | 168,396 | ee2754966e0b |
| [tests/app-liq-pnl-split.test.mts](tests/app-liq-pnl-split.test.mts) | Test · +PnL &#124; −PnL is a fourth split, a split of traders: saved and read back, drawn where liquidations… | 21,622 | 9aeb8fcf3019 |
| [tests/app-liq-rim.test.mts](tests/app-liq-rim.test.mts) | Test · the first liquidation lights at once, what follows within the gap waits and lights as one | 12,872 | 600fc9180275 |
| [tests/app-liq-split-phone.test.mts](tests/app-liq-split-phone.test.mts) | Test · the corner buttons are the ones the map shows: the desktop\ | 28,544 | fe31bbac2df7 |
| [tests/app-liq-split-r6.test.mts](tests/app-liq-split-r6.test.mts) | Test · the ask names the columns drawn from sets of their own: the +PnL traders\ | 13,644 | 6157e626bd3d |
| [tests/app-liq-split.test.mts](tests/app-liq-split.test.mts) | Test · a split column is two 100 px sub-columns; it is drawn only where the plot keeps the desktop\ | 43,326 | eb61dbcecd2b |
| [tests/app-liq-stale-words.test.mts](tests/app-liq-stale-words.test.mts) | Test · what is out of date is named: the liquidations (no newer snapshot) or else the stops (no newer order… | 2,127 | 3e80dc327bf2 |
| [tests/app-liq-stripe-groups.test.mts](tests/app-liq-stripe-groups.test.mts) | Test · the stripe\ | 38,326 | 8351bfe5eea3 |
| [tests/app-liquidity-review.test.mts](tests/app-liquidity-review.test.mts) | Test · the highest price a book reaches is inside its row when it is a single price, and outside the row… | 9,086 | dca2860999ad |
| [tests/app-live-flows.test.mts](tests/app-live-flows.test.mts) | Test · liveFlowUrls derives tail, day and 1h rollup URLs beside the levels URL | 55,519 | 7ba1996eda41 |
| [tests/app-live-lanes.test.mts](tests/app-live-lanes.test.mts) | Test · +PnL + −PnL + Unlabelled = Everyone cell by cell, makers null and filled, in rows, bars and coins | 22,889 | b5cdd536a432 |
| [tests/app-look-compat.test.mts](tests/app-look-compat.test.mts) | Test · traded/emphasis.ts re-exports shared oklch and hexOfOklch directly from colour.ts | 21,164 | d75fd40b423d |
| [tests/app-look-preview.test.mts](tests/app-look-preview.test.mts) | Test · look-preview-map generates deterministic BTC dataset, caches max 2 scenes for instant A/B flips, caps… | 36,535 | b691895d45f9 |
| [tests/app-look-scene.test.mts](tests/app-look-scene.test.mts) | Test · the miniature\ | 5,779 | f74d28a21c4e |
| [tests/app-look.test.mts](tests/app-look.test.mts) | Test · readLook validates every field and defaults to Machined Cockpit with live-stream FPS | 106,799 | 1bf2721b3d9b |
| [tests/app-ls-net-view.test.mts](tests/app-ls-net-view.test.mts) | Test · the net view\ | 9,067 | 95fd9a583a49 |
| [tests/app-ls-window.test.mts](tests/app-ls-window.test.mts) | Test · the first look asks for more on each side than the view needs | 26,566 | 21dec51d9701 |
| [tests/app-lt.test.mts](tests/app-lt.test.mts) | Test · weight is 1 at the touch and halves every half-life | 14,598 | 06bf2ac03f10 |
| [tests/app-map-top.test.mts](tests/app-map-top.test.mts) | Test · the map\ | 14,842 | 7af6ce27d91e |
| [tests/app-mirror.test.mts](tests/app-mirror.test.mts) | Test · the mirror price is the hovered price reflected about the mid | 4,965 | fe14d152bd99 |
| [tests/app-net.test.mts](tests/app-net.test.mts) | Test · recorded columns for more instruments than one request serves are fetched in chunks and merged | 26,256 | 5fe87313343c |
| [tests/app-news.test.mts](tests/app-news.test.mts) | Test · every entry is a good one: its name is its id and begins with its day, and it has a text in every… | 18,394 | 90ca8a0d9939 |
| [tests/app-oi-aggregate.test.mts](tests/app-oi-aggregate.test.mts) | Test · venues added together: a venue whose readings start is not counted as positions opened, and one read… | 17,544 | b3bc6cac1e74 |
| [tests/app-oi-fine-hub.test.mts](tests/app-oi-fine-hub.test.mts) | Test · the minute readings stay through a timeframe switch, and go when nothing that uses them is shown | 11,404 | 8a36026a47c7 |
| [tests/app-oi-group.test.mts](tests/app-oi-group.test.mts) | Test · a level grouped into drawn candles keeps the first open, the extremes and the last close | 9,904 | 63865d9411b6 |
| [tests/app-oi-long.test.mts](tests/app-oi-long.test.mts) | Test · the long view is read in the chart\ | 12,462 | 550cd427b0a7 |
| [tests/app-oi-push-hub.test.mts](tests/app-oi-push-hub.test.mts) | Test · a pushed reading moves the newest bar, and one older than the last taken changes nothing | 10,643 | 1e08dd67fc85 |
| [tests/app-oi-push.test.mts](tests/app-oi-push.test.mts) | Test · a push is taken only when it is a whole positive reading, and malformed wire changes nothing | 2,565 | 416f5e489900 |
| [tests/app-oi-reach-hub.test.mts](tests/app-oi-reach-hub.test.mts) | Test · a view reaching before the recent candles reads the older bars once, and keeps them through the refreshes | 15,231 | 140057ebbb56 |
| [tests/app-oi-source.test.mts](tests/app-oi-source.test.mts) | Test · a series is weak with fewer than 30 bars or none in the last few intervals | 1,654 | 7e81d56c7c33 |
| [tests/app-oi-venues-hub.test.mts](tests/app-oi-venues-hub.test.mts) | Test · a choice of markets the pane holds shows at once, before its read answers | 12,049 | 50d36140bbfd |
| [tests/app-oi-venues-series.test.mts](tests/app-oi-venues-series.test.mts) | Test · a series shown afresh wipes the open interest read for it a moment before: the next load shows those… | 8,089 | 5446146285a3 |
| [tests/app-order-side.test.mts](tests/app-order-side.test.mts) | Test · the rule: a long is closed by a sell and a short by a buy; take profits alone keep the shorts\ | 20,448 | 9abd37b26db2 |
| [tests/app-paced-hub.test.mts](tests/app-paced-hub.test.mts) | Test · a zoom that passes column steps asks only for the step it rests on (the page\ | 13,413 | 3d0e87fb9909 |
| [tests/app-pane-cards.test.mts](tests/app-pane-cards.test.mts) | Test · the column under the pointer: each column owns its start and not its end, and outside the series… | 18,449 | aaf20a7e2d78 |
| [tests/app-pane-switches.test.mts](tests/app-pane-switches.test.mts) | Test · every pane under the map follows its switch, the Funding pane included | 4,578 | 046bd551b7b0 |
| [tests/app-personalize.test.mts](tests/app-personalize.test.mts) | Test · a copy of every built-in theme draws exactly as the built-in one | 27,217 | 578238cfd5c6 |
| [tests/app-phone-bar.test.mts](tests/app-phone-bar.test.mts) | Test · a phone\ | 2,521 | 848d02ab1237 |
| [tests/app-phone-flow.test.mts](tests/app-phone-flow.test.mts) | Test · a phone\ | 3,375 | c1ebfcbe3979 |
| [tests/app-phone-full.test.mts](tests/app-phone-full.test.mts) | Test · the ladder fills the screen with one entry of the history, and Back gives the page back | 8,814 | 80f974618715 |
| [tests/app-pixel-ratio.test.mts](tests/app-pixel-ratio.test.mts) | Test · a sharp picture has at least two pixels to a CSS pixel, the screen\ | 4,514 | 707132f6528d |
| [tests/app-placement.test.mts](tests/app-placement.test.mts) | Test · a panel too tall for the room below its button opens above it when there is more room there (it used… | 10,941 | 1d54d804d2b6 |
| [tests/app-plus-bar.test.mts](tests/app-plus-bar.test.mts) | Test · the fold arrow goes only on a phone with the Plus key, and there alone Settings folds the bar | 3,010 | bacce0d89505 |
| [tests/app-plus-checkout-recovery.test.mts](tests/app-plus-checkout-recovery.test.mts) | Test · N1: two tabs asking for the same payment at once, even across isolates, end with one key, and that… | 22,045 | d4f5d0368c67 |
| [tests/app-plus-checkout-review-c2.test.mts](tests/app-plus-checkout-review-c2.test.mts) | Test · C2-3: a gate transaction that ends past the deadline sends nothing | 12,952 | 822329ba3b00 |
| [tests/app-plus-db.test.mts](tests/app-plus-db.test.mts) | Test · the database is lmf-plus, version 1, one store kv; an open answers open, error, or timeout after 3 s… | 44,175 | 9681144e3d13 |
| [tests/app-plus-demo-control.test.mts](tests/app-plus-demo-control.test.mts) | Test · the demo\ | 4,488 | a9d61fc1646d |
| [tests/app-plus-link.test.mts](tests/app-plus-link.test.mts) | Test · a link is taken only in the shape the levels service serves: https (http on this machine), no user,… | 53,813 | 1ef571e8f6fb |
| [tests/app-plus-page-gates.test.mts](tests/app-plus-page-gates.test.mts) | Test · C2-1: a slow first open never offers prices over a payment still waiting: buying waits for the first… | 4,899 | c497e034bc2a |
| [tests/app-plus-page-review.test.mts](tests/app-plus-page-review.test.mts) | Test · Sol 1 (P1): a checkout\ | 17,922 | 5ba0b268cc6e |
| [tests/app-plus-page-top.test.mts](tests/app-plus-page-top.test.mts) | Test · the decision: on sale with no membership the price button; a waiting payment its note; on the pill… | 16,015 | 371da237f793 |
| [tests/app-plus-page.test.mts](tests/app-plus-page.test.mts) | Test · the Plus page opens on the presentation the app\ | 3,698 | 2f0b0bbaca80 |
| [tests/app-plus-popup.test.mts](tests/app-plus-popup.test.mts) | Test · the toolbar\ | 10,564 | 6dab52b02a18 |
| [tests/app-plus-review.test.mts](tests/app-plus-review.test.mts) | Test · Sol 1 (P1): a key given up before its answer is never taken: Replace with B, Cancel, Remove A, then B\ | 13,616 | f8d1e674ce2f |
| [tests/app-plus-schedule.test.mts](tests/app-plus-schedule.test.mts) | Test · instant answers that name no wait: asks at 0, 3, 7, 13, 22, 35, 55 and 85 s, and no ninth | 8,649 | ea03a2e11129 |
| [tests/app-plus-server-double.test.mts](tests/app-plus-server-double.test.mts) | Test · without a secret a repeat replaces the transaction\ | 7,262 | ccc3fe0dd6b6 |
| [tests/app-plus-sheet-review.test.mts](tests/app-plus-sheet-review.test.mts) | Test · Sol sheet 1 (P2): Escape goes to the sheet on top only: the phone\ | 5,106 | a45542a6431a |
| [tests/app-plus-sheet.test.mts](tests/app-plus-sheet.test.mts) | Test · the sheet keeps the keyboard inside it and Escape closes it: Tab from the last control to the first,… | 2,983 | 6796b94e8546 |
| [tests/app-plus.test.mts](tests/app-plus.test.mts) | Test · the free days are today and the seven UTC days before it, whatever the hour | 38,262 | 9ed299320fc1 |
| [tests/app-position-bands.test.mts](tests/app-position-bands.test.mts) | Test · the eight groups are named once: the lanes\ | 16,987 | 650d43b452ef |
| [tests/app-position-combos.test.mts](tests/app-position-combos.test.mts) | Test · a combination is two or three different indices of one split, ascending, and nothing else | 6,275 | c18c737aba9b |
| [tests/app-position-sizes.test.mts](tests/app-position-sizes.test.mts) | Test · the eight by account size are named as the lanes are, and can be chosen in the pane as well | 16,400 | a0bc47e8dbf6 |
| [tests/app-positions-detail.test.mts](tests/app-positions-detail.test.mts) | Test · size rows: edges half-open, each side counted and valued, the block\ | 32,887 | d129e59aeb11 |
| [tests/app-positions-hover.test.mts](tests/app-positions-hover.test.mts) | Test · the small dot over a large one answers, the large one where the pointer is off the small, and nothing… | 7,483 | 5ed6e6a82f78 |
| [tests/app-positions-lives.test.mts](tests/app-positions-lives.test.mts) | Test · a day of positions is read by the names of its fields, and a row that cannot be read is left out | 153,641 | 6411b740c80b |
| [tests/app-positions-range.test.mts](tests/app-positions-range.test.mts) | Test · a selection counts the dots inside its time and its prices, of the chosen traders, its ends half open | 49,931 | 68c23b6c2142 |
| [tests/app-positions-traces.test.mts](tests/app-positions-traces.test.mts) | Test · a box holds the circles first seen in its minutes and standing in its prices, of the traders shown,… | 22,804 | ca143e62f847 |
| [tests/app-positions.test.mts](tests/app-positions.test.mts) | Test · the made-up files read as the service writes them: the index, every day, its dots, and today\ | 116,232 | cda7a05b3226 |
| [tests/app-price-days.test.mts](tests/app-price-days.test.mts) | Test · a day of differences reads as whole rows, and a level that stands is the same list again | 17,594 | e6283a736803 |
| [tests/app-price-history.test.mts](tests/app-price-history.test.mts) | Test · month-scale views choose daily bars, with padded bounded dates | 22,965 | ea9a2bff4d70 |
| [tests/app-prints-sound.test.mts](tests/app-prints-sound.test.mts) | Test · wire rows are checked field by field and malformed ones are dropped | 10,626 | e7287a317bef |
| [tests/app-prints-whole.test.mts](tests/app-prints-whole.test.mts) | Test · a bar\ | 2,893 | a09095906d59 |
| [tests/app-profile-box.test.mts](tests/app-profile-box.test.mts) | Test · beside a liquidation column the box stands against the profile column\ | 12,217 | 1c90d91b4a89 |
| [tests/app-range.test.mts](tests/app-range.test.mts) | Test · a drag becomes the whole minutes it touches; one that reaches the open minute is live and follows the… | 24,597 | b653eb3ca101 |
| [tests/app-rest-card.test.mts](tests/app-rest-card.test.mts) | Test · the heat card reads one price across the picture | 11,521 | 847f982eaffe |
| [tests/app-retained-rows.test.mts](tests/app-retained-rows.test.mts) | Test · kept rows: the first frame draws everything; the same rows again draw nothing and do not move the canvas | 5,983 | 8f59aa55cf45 |
| [tests/app-review-fixes.test.mts](tests/app-review-fixes.test.mts) | Test · a held ranking keeps a family that has slipped out of the top places, with its numbers of now | 5,905 | 8cfc0ae8a754 |
| [tests/app-run-local.test.mts](tests/app-run-local.test.mts) | Test · the prompt names the official repository, the commands the panel lists and what a working copy answers | 9,042 | 8d7d3fadd921 |
| [tests/app-scope.test.mts](tests/app-scope.test.mts) | Test · markets are spot or perpetual by their market type, unknown ones are neither | 3,920 | d39dddabefa5 |
| [tests/app-screenshot.test.mts](tests/app-screenshot.test.mts) | Test · a rectangle dragged in any direction has positive size | 21,242 | 316ba5ac1bb7 |
| [tests/app-self-healing.test.mts](tests/app-self-healing.test.mts) | Test · server 24h flow() heals missing minutes non-blocking (local-first then background onFlowChange) and… | 59,914 | 323570822d77 |
| [tests/app-sheet-plan.test.mts](tests/app-sheet-plan.test.mts) | Test · a touch tablet in the desktop arrangement keeps the whole sheet on every tab, the screenshot included | 4,533 | f809210d3e5a |
| [tests/app-shortcuts-list.test.mts](tests/app-shortcuts-list.test.mts) | Test · a cap keeps its words on one line and its own width | 3,795 | 36db792058d2 |
| [tests/app-side-head.test.mts](tests/app-side-head.test.mts) | Test · a side pane carries its handle, its menu and its close button in its own header, not in a bar of its own | 5,671 | cec32719bff2 |
| [tests/app-size-history.test.mts](tests/app-size-history.test.mts) | Test · the six bands are runs of the eight size boxes, named by their dollars | 35,244 | d93e8464cc6a |
| [tests/app-sizes.test.mts](tests/app-sizes.test.mts) | Test · a size is read as people type it, in either habit of commas and dots | 5,552 | a5dabc07b063 |
| [tests/app-sound-review.test.mts](tests/app-sound-review.test.mts) | Test · fills further apart than the window are separate events even when nothing drained the first one in… | 17,214 | 439f23eb43fd |
| [tests/app-stats-key.test.mts](tests/app-stats-key.test.mts) | Test · the Bar stats header opens its settings from a sliders key that says what it opens | 3,150 | 18fcc831f95d |
| [tests/app-take-breadth.test.mts](tests/app-take-breadth.test.mts) | Test · the counts are read with their sides swapped, as the take profits are, and a file without them or… | 6,322 | 5e922f09c8de |
| [tests/app-tape.test.mts](tests/app-tape.test.mts) | Test · a batch carries every order as columns, a sell as negative USD, and the market ids once each | 12,738 | 88ac4505599e |
| [tests/app-text-fit.test.mts](tests/app-text-fit.test.mts) | Test · a text that fits is left as it is, and so is an empty one | 2,433 | 1feeff546c39 |
| [tests/app-text-size.test.mts](tests/app-text-size.test.mts) | Test · the text begins at a phone\ | 6,295 | 61e20a15ace4 |
| [tests/app-theme.test.mts](tests/app-theme.test.mts) | Test · every theme is complete, listed once, and has a distinct name | 32,676 | ea648b964889 |
| [tests/app-time-axis.test.mts](tests/app-time-axis.test.mts) | Test · the screenshot range uses one tick per calendar month instead of overlapping weekly dates | 7,291 | bc6a6f3b5345 |
| [tests/app-time-zone.test.mts](tests/app-time-zone.test.mts) | Test · UTC writes the UTC clock and the computer\ | 5,435 | 75ac3c36d4fe |
| [tests/app-tip.test.mts](tests/app-tip.test.mts) | Test · a tooltip sits centred under its anchor | 15,204 | a51ac6f6ddf6 |
| [tests/app-tns.test.mts](tests/app-tns.test.mts) | Test · the view is the Tape unless a save holds the flow; a save that named Time & sales or All trades opens… | 20,971 | 5ce21dcef6eb |
| [tests/app-touch.test.mts](tests/app-touch.test.mts) | Test · a quick touch that stays put is a tap | 9,352 | 9042a49fe9e1 |
| [tests/app-tp-curve.test.mts](tests/app-tp-curve.test.mts) | Test · the Levels control offers the take profits\ | 5,823 | d9ec571d0317 |
| [tests/app-trade-blocks.test.mts](tests/app-trade-blocks.test.mts) | Test · the unit and the settings read back: each order by default, a second is 1, a custom length up to… | 35,160 | 9715faacecda |
| [tests/app-trade-bubbles.test.mts](tests/app-trade-bubbles.test.mts) | Test · saved bubble settings are read field by field: the smallest order is any size from the recording\ | 9,587 | 7826b1dce538 |
| [tests/app-trader-card.test.mts](tests/app-trader-card.test.mts) | Test · the service\ | 27,830 | 4612f7fae30c |
| [tests/app-trader-pairs.test.mts](tests/app-trader-pairs.test.mts) | Test · the eight groups by all-time profit fall in the two columns, the rest in neither | 6,758 | dd440a71364b |
| [tests/app-trader-tape.test.mts](tests/app-trader-tape.test.mts) | Test · the two files stand beside the levels file | 14,316 | 17841376199f |
| [tests/app-trades.test.mts](tests/app-trades.test.mts) | Test · the ring records where orders may be missing by write number: the start, a reconnect, a skip an empty… | 24,939 | e919c754f19e |
| [tests/app-trail-gl.test.mts](tests/app-trail-gl.test.mts) | Test · with glass the screen is cleared once, just before the composite draws all of it, and every pass… | 5,248 | 8f3d226d98b1 |
| [tests/app-traps.test.mts](tests/app-traps.test.mts) | Test · a wick that out-bought the rest of the candle, in a candle that closed far below, is flagged as… | 21,654 | 3a10a7761eb9 |
| [tests/app-units-flow-tape.test.mts](tests/app-units-flow-tape.test.mts) | Test · the flow column in coins: lines and labels from the coin series, ranking and the divergence note… | 23,084 | 75f2f27fba2e |
| [tests/app-units-map.test.mts](tests/app-units-map.test.mts) | Test · a footprint bar in coins: each row over its middle, the venues\ | 19,474 | b278802773ab |
| [tests/app-units.test.mts](tests/app-units.test.mts) | Test · coin figures write what Intl writes: random amounts from a trillionth to a thousand trillion, both signs | 3,821 | 73b8f36fc5b0 |
| [tests/app-update-check.test.mts](tests/app-update-check.test.mts) | Test · a build is named by its first script, a hashed file under assets/; the development server\ | 25,809 | 6056d7fe69ea |
| [tests/app-venue-notice.test.mts](tests/app-venue-notice.test.mts) | Test · only chosen venues that the location cannot reach count as blocked | 3,905 | f8edd620e643 |
| [tests/app-vertical-text.test.mts](tests/app-vertical-text.test.mts) | Test · a stylesheet turns vertical text only where the language is not written with its characters standing | 5,448 | e1e01cc50eae |
| [tests/app-warm.test.mts](tests/app-warm.test.mts) | Test · quiet: zero while any of the page\x27s own requests is out, then the time since the last one settled,… | 13,720 | 600c04b18665 |
| [tests/app-watermark.test.mts](tests/app-watermark.test.mts) | Test · the first paint of the watermark leaves the context as it found it: the 100 px bold font it measures… | 1,919 | 19b29475bdd1 |
| [tests/app-waves-energy.test.mts](tests/app-waves-energy.test.mts) | Test · the waves die down under every browser\ | 10,548 | d16839fe6cef |
| [tests/app-waves-field.test.mts](tests/app-waves-field.test.mts) | Test · a pulse queued while the field is not stepped keeps it alive only for its ring time, and is dropped… | 5,582 | 3180206bae37 |
| [tests/app-waves-governor.test.mts](tests/app-waves-governor.test.mts) | Test · a flood of orders starts at most SPAWN_RATE waves a second however many come, and a normal day\ | 38,932 | 91950a729c86 |
| [tests/app-waves-key.test.mts](tests/app-waves-key.test.mts) | Test · the key switches the same setting as the Settings sheet\ | 4,675 | 7bb71167e8b6 |
| [tests/app-waves-slow.test.mts](tests/app-waves-slow.test.mts) | Test · a burst is slow where frames are few and uneven, or very few; never on a screen or a battery saver… | 3,899 | 29fef91e2ff8 |
| [tests/app-waves.test.mts](tests/app-waves.test.mts) | Test · the wave field\ | 1,143 | 14eeac174143 |
| [tests/archive-encoder.mts](tests/archive-encoder.mts) | Symbols · EncColumn, EncFile, encodeTile | 2,304 | a04c3eff5b7d |
| [tests/aster-depth.test.mts](tests/aster-depth.test.mts) | Test · Aster depth subscribes to its native top20 snapshots and preserves partial coverage/provenance | 6,995 | f0af9cc05196 |
| [tests/aster-manager-matrix.test.mts](tests/aster-manager-matrix.test.mts) | Test · Aster descriptors and normalizers preserve active perpetual aggTrade contracts | 11,573 | dc664fb97427 |
| [tests/bar-fit.test.mts](tests/bar-fit.test.mts) | Test · a window the decks fit in at their own size leaves the bar as it is | 10,053 | 2b6d5f157302 |
| [tests/bar-scale.test.mts](tests/bar-scale.test.mts) | Test · one flush is cut and the rest keep their proportions | 5,305 | 4b4db7f082fa |
| [tests/binance-coinm.test.mts](tests/binance-coinm.test.mts) | Test · COIN-M builders use explicit public family without changing legacy IDs or endpoints | 10,429 | 6b977da18c50 |
| [tests/binance-manager-matrix.test.mts](tests/binance-manager-matrix.test.mts) | Test · Binance aggregate trades preserve execution time, side, and strict numeric fields | 13,273 | dc4beb36865b |
| [tests/binance-routes.test.mts](tests/binance-routes.test.mts) | Test · off, every route stays on the usual host whatever happens (the server never turns them on) | 28,096 | 0f9f33ae1eab |
| [tests/binance-spot-live-gap-recovery-smoke.test.mts](tests/binance-spot-live-gap-recovery-smoke.test.mts) | Test · Binance Spot smoke extracts only safe BTCUSDT U/u sequence fields | 8,973 | d86127bbf8c4 |
| [tests/binance-spot-manager-matrix.test.mts](tests/binance-spot-manager-matrix.test.mts) | Test · Binance spot manager filters streams/symbols, hydrates exchangeInfo, and keeps OI unavailable | 13,127 | 22be349556a4 |
| [tests/bitfinex-manager-matrix.test.mts](tests/bitfinex-manager-matrix.test.mts) | Test · Bitfinex descriptors, metadata, and checksum configuration match the public v2 contract | 14,129 | e5a3ca1145d6 |
| [tests/bitget-manager-matrix.test.mts](tests/bitget-manager-matrix.test.mts) | Test · Bitget books allow one documented first-update range bridge, then require exact pseq continuity | 8,398 | 4e813176afa5 |
| [tests/bitmex-manager-matrix.test.mts](tests/bitmex-manager-matrix.test.mts) | Test · BitMEX descriptors and instrument metadata match the public contract | 13,139 | 1e6df20ac779 |
| [tests/bitstamp-manager-matrix.test.mts](tests/bitstamp-manager-matrix.test.mts) | Test · Bitstamp descriptors, metadata, REST snapshot, and provider full snapshots normalize exactly | 11,694 | 473850ae998d |
| [tests/book-coverage.test.mts](tests/book-coverage.test.mts) | Test · source coverage remains distinct from retained rows | 2,261 | e4bfc8a373c2 |
| [tests/book-key.test.mts](tests/book-key.test.mts) | Test · book grouping rejects contradictory native/coarse fields | 662 | 6e36fccec212 |
| [tests/book-markets.test.mts](tests/book-markets.test.mts) | Test · a book stands for its exchange and kind: Binance spot\ | 18,852 | ed57b0f92985 |
| [tests/book-merge-reuse.test.mts](tests/book-merge-reuse.test.mts) | Test · mergeBestFirst equals copying the side and splicing each update in turn, cut included | 6,580 | b69ee82c63da |
| [tests/book-side.test.mts](tests/book-side.test.mts) | Test · book side: it is a Map in every way a connector uses one | 3,613 | f184f8d0d36c |
| [tests/book-step.test.mts](tests/book-step.test.mts) | Test · the browser engine\ | 5,203 | 45abb8af7948 |
| [tests/book-valuation.test.mts](tests/book-valuation.test.mts) | Test · contract book without a documented face value stays out of USD ladders | 9,327 | 923df4f04782 |
| [tests/bounded-json-response-typescript.test.mts](tests/bounded-json-response-typescript.test.mts) | Test · bounded JSON remains stream-only and preserves reader acquisition errors | 4,916 | a1defc216fb9 |
| [tests/browser-waits.test.mts](tests/browser-waits.test.mts) | Test · the map\ | 3,825 | 32169c1d3704 |
| [tests/bybit-depth-session.test.mts](tests/bybit-depth-session.test.mts) | Test · Bybit depth session accepts same-topic/session snapshots and deltas | 5,614 | f418b29520e6 |
| [tests/bybit-family-adapters.test.mts](tests/bybit-family-adapters.test.mts) | Test · Bybit family descriptors select exact public endpoints while preserving default linear identity | 19,348 | 98222aee73dc |
| [tests/bybit-full-book.test.mts](tests/bybit-full-book.test.mts) | Test · bybit full book: the addresses, and frames read whole or not at all | 44,344 | 0ead0ac5e702 |
| [tests/bybit-full-connector.test.mts](tests/bybit-full-connector.test.mts) | Test · Bybit connector: the socket goes live on trades while the book loads; the book is drawn once seeded… | 24,117 | c11b0219772a |
| [tests/bybit-full-liveness.test.mts](tests/bybit-full-liveness.test.mts) | Test · bybit full book: against a moving venue, a side the band needs is covered again within the pace, and… | 1,480 | f3dbc2a117fe |
| [tests/bybit-full-refresh-trace.test.mts](tests/bybit-full-refresh-trace.test.mts) | Test · bybit full book: every call on two simulated venues, the trace the recorder\ | 4,168 | dcfb11c0abd9 |
| [tests/bybit-full-replay.test.mts](tests/bybit-full-replay.test.mts) | Test · bybit full book: a real session seeds on its anchor, passes its audit and applies every delta | 4,331 | 70c68df3848a |
| [tests/bybit-full-sim.mts](tests/bybit-full-sim.mts) | Symbols · BookUnderTest, Rules, SimResult, Grid | 10,800 | a3ee7fd695b6 |
| [tests/bybit-live-feeds.test.mts](tests/bybit-live-feeds.test.mts) | Test · Bybit feed is opt-in and subscribes only when explicitly enabled | 14,459 | 03a0fe6fe323 |
| [tests/bybit-live-manager-smoke.test.mts](tests/bybit-live-manager-smoke.test.mts) | Test · smoke evidence requires per-session ack, healthy snapshot, routed delta, close, and reconnect | 9,206 | 2adf87ca6ff1 |
| [tests/bybit-manager-matrix.test.mts](tests/bybit-manager-matrix.test.mts) | Test · Bybit manager validates the subscribe acknowledgement, replays bounded pre-ack data, and tracks… | 13,331 | 094deab98534 |
| [tests/bybit-snapshot-parity.test.mts](tests/bybit-snapshot-parity.test.mts) | Test · snapshot parity: the page\ | 11,214 | 978b1bd063d7 |
| [tests/bybit.test.mts](tests/bybit.test.mts) | Test · Bybit linear descriptors use public V5 endpoints and deterministic topics | 11,918 | d3ff8cccd201 |
| [tests/candle-colours.test.mts](tests/candle-colours.test.mts) | Test · candle colours read from a save or a layout file keep #rrggbb colours of the three parts only,… | 4,962 | 82a12760d4db |
| [tests/candle-history.test.mts](tests/candle-history.test.mts) | Test · native candle normalizers reject malformed OHLC and preserve interval timing | 11,724 | c629cb634813 |
| [tests/candle-paint.test.mts](tests/candle-paint.test.mts) | Test · every edge of every kind of candle is a whole device pixel, its wick in the middle of its body | 9,807 | 341bb51befce |
| [tests/candle-series-fast.test.mts](tests/candle-series-fast.test.mts) | Test · findCandle and mergeCandle answer what rows.find by key and mergeCandleRows answered, row for row, on… | 9,604 | 434809492f6f |
| [tests/candle-shape.test.mts](tests/candle-shape.test.mts) | Test · at every zoom and on every screen a candle is whole pixels, its wick exactly in the middle of its… | 7,315 | 77436fb3df03 |
| [tests/chart-type.test.mts](tests/chart-type.test.mts) | Test · the Chart type menu ticks the type while the price is drawn, and Hidden while it is not | 6,995 | b83dce9ab954 |
| [tests/coin-markets.test.mts](tests/coin-markets.test.mts) | Test · BTC is read exactly as before: the same instruments, addresses and subscriptions | 28,797 | 26bd257b9c79 |
| [tests/coinbase-manager-matrix.test.mts](tests/coinbase-manager-matrix.test.mts) | Test · Coinbase public descriptors and normalizers preserve spot products and provider-guaranteed continuity | 9,455 | 42b91455d626 |
| [tests/coins.test.mts](tests/coins.test.mts) | Test · a listing in thousands is named for the coin and carries its unit; only the markets that write it so… | 15,745 | a581e914b204 |
| [tests/columns-per-instrument.test.mts](tests/columns-per-instrument.test.mts) | Test · a book list that flaps 26 -&gt; 25 -&gt; 24 -&gt; 26 asks the source nothing after the first answer | 28,065 | a44cfdffd9f2 |
| [tests/columns-tail.test.mts](tests/columns-tail.test.mts) | Test · a tail replaces the columns held from its start and keeps those before, trackers side by side | 13,282 | ad3781cd9f98 |
| [tests/cryptocom-manager-matrix.test.mts](tests/cryptocom-manager-matrix.test.mts) | Test · Crypto.com descriptors, metadata, REST snapshot, and provider envelope normalize exactly | 15,701 | 4c6791ae805e |
| [tests/delta-divergence.test.mts](tests/delta-divergence.test.mts) | Test · a swing stands beyond the k candles before it and level with or beyond the k after, all closed | 3,325 | 555e7db8fea0 |
| [tests/delta.test.mts](tests/delta.test.mts) | Test · a candle\ | 9,643 | 980374072b1e |
| [tests/depth-session-snapshots.test.mts](tests/depth-session-snapshots.test.mts) | Test · a level that leaves a checksum venue\ | 2,732 | 3f430df39878 |
| [tests/deribit-keepalive.test.mts](tests/deribit-keepalive.test.mts) | Test · Deribit is sent a small request a minute (it closes a socket that only listens every 10 minutes), and… | 746 | fe850fa7699e |
| [tests/deribit-live-feeds.test.mts](tests/deribit-live-feeds.test.mts) | Test · Deribit\ | 5,438 | af42e7318757 |
| [tests/deribit-manager-matrix.test.mts](tests/deribit-manager-matrix.test.mts) | Test · Deribit manager requires an exact JSON-RPC subscription result and answers server test_request heartbeats | 8,026 | 754d93b23058 |
| [tests/desk-fold.test.mts](tests/desk-fold.test.mts) | Test · a desktop folds the Flow column first when the map would be left too little plot (Karl, 2026-11-03:… | 8,693 | 4beaf5e4c046 |
| [tests/dock-drop.test.mts](tests/dock-drop.test.mts) | Test · a pointer outside the working area drops nothing | 6,868 | 3768ff056b2c |
| [tests/dock-model.test.mts](tests/dock-model.test.mts) | Test · a plan is read from anything: ids are side panes standing once, a pane left out goes home, sizes are… | 15,575 | 87952ca3ad7e |
| [tests/dock-presets.test.mts](tests/dock-presets.test.mts) | Test · the ready-made layouts: six, each named and explained, each id once | 14,901 | 42ec1ddfc03b |
| [tests/draw-alerts.test.mts](tests/draw-alerts.test.mts) | Test · a level goes off when the price moves through it or touches it, never while it stays on one side or… | 7,275 | 4a469fdaf78c |
| [tests/draw-controller.test.mts](tests/draw-controller.test.mts) | Test · a level is one click; the weak magnet lands it on the candle\ | 45,280 | 63c535d78412 |
| [tests/draw-geometry.test.mts](tests/draw-geometry.test.mts) | Test · a line is clipped to the box, between its points or run on past either end | 16,756 | 53bd55815c6e |
| [tests/draw-magnet.test.mts](tests/draw-magnet.test.mts) | Test · weak catches the candle\ | 4,010 | e68c32fe015c |
| [tests/draw-model.test.mts](tests/draw-model.test.mts) | Test · a new drawing has exactly its kind\ | 12,257 | a64e40d44756 |
| [tests/dydx-aster-depth-manager.test.mts](tests/dydx-aster-depth-manager.test.mts) | Test · manager creates metadata-backed depth specs, exact subscriptions, ACK gates and full native roots | 16,061 | 4fa56f650aab |
| [tests/dydx-depth.test.mts](tests/dydx-depth.test.mts) | Test · dYdX depth uses the exact unbatched native channel and complete price/size snapshot | 4,314 | 13b9196e4c18 |
| [tests/dydx-manager-matrix.test.mts](tests/dydx-manager-matrix.test.mts) | Test · dYdX descriptors and normalizers preserve active perpetual trade contracts | 9,544 | f7eabad29e27 |
| [tests/emphasis.test.mts](tests/emphasis.test.mts) | Test · how one-sided a row is: thin rows are pulled to even, a large one-sided row is fully so | 8,461 | 305e39b7390c |
| [tests/engine-deferred.test.mts](tests/engine-deferred.test.mts) | Test · the recordings handed over after the start: what came meanwhile counts once, what they hold is not… | 23,930 | 9cb20fc814b4 |
| [tests/fake-dom.mts](tests/fake-dom.mts) | Symbols · FakeEvent, ClassList, FakeElement, FakeText | 12,432 | eecb72bb2dd3 |
| [tests/far-book.test.mts](tests/far-book.test.mts) | Test · far book: where each venue\ | 15,567 | 84f5e66d2371 |
| [tests/feed-selection-store.test.mts](tests/feed-selection-store.test.mts) | Test · a saved selection round-trips and unknown or duplicate venues are dropped | 4,430 | d1b9ca2fbd34 |
| [tests/fit-grid.test.mts](tests/fit-grid.test.mts) | Test · everything on the identity line when it fits there, a grid of its own when it does not | 6,232 | 68ea33f87e28 |
| [tests/fixtures/builtins-before.mts](tests/fixtures/builtins-before.mts) | Symbols · BEFORE, WINDOW_FUNCTIONS | 4,458 | f6aed40f1c29 |
| [tests/fixtures/bybit-full-refresh-trace.json.br](tests/fixtures/bybit-full-refresh-trace.json.br) | BR · bybit full refresh trace.json | 320,571 | 49719f0e92e3 |
| [tests/fixtures/bybit-full-session.json](tests/fixtures/bybit-full-session.json) | JSON keys · category, symbol, note, frames | 83,824 | 670b3e5ce747 |
| [tests/fixtures/bybit-full-session.trace.json](tests/fixtures/bybit-full-session.trace.json) | JSON · bybit full session.trace | 26,198 | cd8cf3bca509 |
| [tests/fixtures/bybit-snapshot-parity.json](tests/fixtures/bybit-snapshot-parity.json) | JSON keys · symbol, cases | 28,345 | 8259dee22bae |
| [tests/fixtures/history-hour-footprint-f32.bin](tests/fixtures/history-hour-footprint-f32.bin) | BIN · history hour footprint f32 | 1,160 | 924f9d414cd5 |
| [tests/fixtures/history-hour-trades.bin](tests/fixtures/history-hour-trades.bin) | BIN · history hour trades | 8,584 | 000c6f32569a |
| [tests/fixtures/history-hour.bin](tests/fixtures/history-hour.bin) | BIN · history hour | 91,156 | 0f3045ca1015 |
| [tests/fixtures/hour-file.mts](tests/fixtures/hour-file.mts) | Symbols · printsFile | 1,791 | 8c6f6b88c501 |
| [tests/fixtures/hyperliquid-two-groupings.json](tests/fixtures/hyperliquid-two-groupings.json) | JSON · hyperliquid two groupings | 13,285 | 69dc6504f503 |
| [tests/fixtures/kraken-v2-public-2026-10-01.mts](tests/fixtures/kraken-v2-public-2026-10-01.mts) | Symbols · KRAKEN_V2_PUBLIC_SNAPSHOT | 8,137 | b7afdda236e9 |
| [tests/fixtures/retained-bytes-scanner-ascii-manual.mts](tests/fixtures/retained-bytes-scanner-ascii-manual.mts) | Symbols · logicalRetainedBytes, logicalRetainedParts, logicalRetainedComponents | 5,094 | c45a97be08d5 |
| [tests/fixtures/retained-bytes-scanner-ascii-regex.mts](tests/fixtures/retained-bytes-scanner-ascii-regex.mts) | Symbols · logicalRetainedBytes, logicalRetainedParts, logicalRetainedComponents | 5,027 | aa64435dc9d2 |
| [tests/fixtures/retained-bytes-scanner-before.mts](tests/fixtures/retained-bytes-scanner-before.mts) | Symbols · logicalRetainedBytes, logicalRetainedParts, logicalRetainedComponents | 4,750 | 98e910476063 |
| [tests/fixtures/retained-bytes-scanner-scalar-inline.mts](tests/fixtures/retained-bytes-scanner-scalar-inline.mts) | Symbols · logicalRetainedBytes, logicalRetainedParts, logicalRetainedComponents | 5,069 | 1c4787927e89 |
| [tests/fixtures/script-builtins-2026-10-27.mts](tests/fixtures/script-builtins-2026-10-27.mts) | Symbols · MakeRunner, BUILTIN_SCRIPTS, candles, builtinDigests | 18,926 | 1104d5f5001e |
| [tests/fixtures/tpo-btc-2026-09-28.mts](tests/fixtures/tpo-btc-2026-09-28.mts) | Symbols · TPO_BTC_2026_09_28 | 49,274 | 11c3510f7c21 |
| [tests/fixtures/xyz100-hour-2026-12-17T14.bin](tests/fixtures/xyz100-hour-2026-12-17T14.bin) | BIN · xyz100 hour 2026 12 17T14 | 123,554 | 063917097d79 |
| [tests/flow-coins.test.mts](tests/flow-coins.test.mts) | Test · a series kept in coins: each second over its own price, a second without one over the last price… | 6,460 | 59f89fa066c7 |
| [tests/flow-extend.test.mts](tests/flow-extend.test.mts) | Test · flowRowsOnly | 16,667 | d6ad513201ce |
| [tests/footprint-grouping.test.mts](tests/footprint-grouping.test.mts) | Test · zero-origin exact half-open boundary bins are identical for both aggressor sides | 3,773 | 022c56dba7ff |
| [tests/footprint-lists.test.mts](tests/footprint-lists.test.mts) | Test · every order from $25K is kept as signed USD in its minute; a line at a box edge adds up to the boxes… | 13,497 | 5a0076152b8c |
| [tests/footprint-marks.test.mts](tests/footprint-marks.test.mts) | Test · a candle\ | 6,651 | 9e0937f94be3 |
| [tests/footprint-store.test.mts](tests/footprint-store.test.mts) | Test · initial source discovery accepts normalized fixture HL BTC, Binance linear/spot with separate native… | 4,696 | cc191562ea5c |
| [tests/footprint-sums.test.mts](tests/footprint-sums.test.mts) | Test · a minute saved keeps its sums beside its rows, and the start reads an older minute from them alone,… | 10,710 | ee54b80afda0 |
| [tests/foundation.test.mts](tests/foundation.test.mts) | Test · fixture state has both native venues and all requested layers | 3,317 | 5ead0d5ccb53 |
| [tests/fps-meter.test.mts](tests/fps-meter.test.mts) | Test · an interval counts for the nearest common rate within 8 %, and none when it is no screen\ | 16,802 | b2d493678947 |
| [tests/funding-reach.test.mts](tests/funding-reach.test.mts) | Test · the mark is at the first bar, where that is later than the first two hours of the view | 6,929 | a61a19d0e9cb |
| [tests/funding.test.mts](tests/funding.test.mts) | Test · Hyperliquid: hourly funding put per eight hours, each record\ | 70,291 | 67eec812bfdf |
| [tests/gateio-live-feeds.test.mts](tests/gateio-live-feeds.test.mts) | Test · Gate.io live depth subscribes, registers a contract market, and feeds the grouped-book state | 4,429 | 6ae7b9e429ed |
| [tests/gateio-manager-matrix.test.mts](tests/gateio-manager-matrix.test.mts) | Test · Gate.io manager requires a matching success acknowledgement and handles JSON/Buffer pong frames | 6,984 | ec8e04aa59e2 |
| [tests/gateio.test.mts](tests/gateio.test.mts) | Test · Gate.io USDT futures descriptors use bounded public order-book endpoints | 4,756 | 59099612a0e7 |
| [tests/gex-cockpit.test.mts](tests/gex-cockpit.test.mts) | Test · separate premium depth, partial bands, configurable LT and no fabricated trades | 13,054 | 9fbabb1c173e |
| [tests/gex-dhan.test.mts](tests/gex-dhan.test.mts) | Test · connection scope, atomic separate sides, gap invalidates all, no stale side pairing | 26,869 | 9d317d62bf51 |
| [tests/gex-history.test.mts](tests/gex-history.test.mts) | Test · reference normalizers, scale and five factor weights retain unavailable state | 3,823 | b558629fff37 |
| [tests/gex-mcx.test.mts](tests/gex-mcx.test.mts) | Test · futures archive uses dated option clocks and quote multiplier once | 10,480 | 923775ddfc09 |
| [tests/gex-panel.test.mts](tests/gex-panel.test.mts) | Test · GEX seeks only to available, matching, still valid premium snapshots | 3,679 | 0b2140284015 |
| [tests/gex-paper.test.mts](tests/gex-paper.test.mts) | Test · paper candidates use explicit prices and costs, then reject stale or unquoted contracts | 6,386 | 33d2813a19db |
| [tests/gex-research.test.mts](tests/gex-research.test.mts) | Test · paper research keeps modelled outcomes separate from observed exits and warns on a small sample | 2,865 | 0a8f282f8bd9 |
| [tests/gex-session.test.mts](tests/gex-session.test.mts) | Test · dated official-format synthetic master to offline 91-minute replay | 11,734 | b9aa53dd4832 |
| [tests/gex.test.mts](tests/gex.test.mts) | Test · BSM prices preserve put-call parity and bounded IV inversion | 9,103 | 84d0b35d31ac |
| [tests/gif-decode.mts](tests/gif-decode.mts) | Symbols · DecodedFrame, DecodedGif, lzwDecode, decodeGif | 6,013 | 615b08f85f4a |
| [tests/go-to.test.mts](tests/go-to.test.mts) | Test · positionSpot | 8,029 | 38b4beafee49 |
| [tests/heat-canvas.test.mts](tests/heat-canvas.test.mts) | Test · a cell is shaded as the shader leaves it on its canvas: colour times alpha, at alpha squared | 16,169 | cf106956a8c6 |
| [tests/history-import-footprint.test.mts](tests/history-import-footprint.test.mts) | Test · footprint minutes and absorption groups and minutes read back as the page stores them; insane ones… | 28,579 | 03e97938b42e |
| [tests/history-import.test.mts](tests/history-import.test.mts) | Test · an hour file written by the service reads back whole: its hour, every book of the page, sane columns | 35,593 | e03967d9cbb6 |
| [tests/history-late.test.mts](tests/history-late.test.mts) | Test · hours that come in after the page opened end up where they would be had they come before it: every pane\ | 41,131 | 648a71f099ca |
| [tests/history-memory.test.mts](tests/history-memory.test.mts) | Test · the classes: a phone in the hand, a tablet, a desktop; each a share, a desktop none | 22,650 | 1bd3dbd15e51 |
| [tests/history-observation-runs.test.mts](tests/history-observation-runs.test.mts) | Test · conflicting observed overlap is retained and measured without blocking valid later native buckets | 4,833 | c0bbf487bcb8 |
| [tests/history-observed-mean.test.mts](tests/history-observed-mean.test.mts) | Test · book mask is proved from native integrated bounds minus outages, not first-cell positive support | 4,806 | 9cdc66955ff5 |
| [tests/history-session-size-cache.test.mts](tests/history-session-size-cache.test.mts) | Test · explicit external mutable headers retain caller identity and stay freshly measured after nested edits | 2,644 | 8a21797c8639 |
| [tests/history-window.test.mts](tests/history-window.test.mts) | Test · a phone reads the last few hours of the recorded history, anything else the day; a choice or a… | 6,406 | bb41e1e99da5 |
| [tests/history.test.mts](tests/history.test.mts) | Test · SQLite WAL history preserves OI observations and crossing provenance | 25,958 | 9bb9f7c75520 |
| [tests/hosted-markets.test.mts](tests/hosted-markets.test.mts) | Test · coverage: the server recorded it, and only the hours it has count | 9,930 | c751abace153 |
| [tests/http-json-body.test.mts](tests/http-json-body.test.mts) | Test · refresh POST rejects invalid JSON bodies before provider or quota work and preserves object/manual… | 4,094 | b4d36f1412bc |
| [tests/htx-manager-matrix.test.mts](tests/htx-manager-matrix.test.mts) | Test · HTX descriptors and normalizers preserve bounded USDT-swap snapshot semantics | 9,224 | bed0253b0cc2 |
| [tests/hyperliquid-join.test.mts](tests/hyperliquid-join.test.mts) | Test · the two groupings of one moment join into one book: every order once, the coarse row at the seam cut… | 7,227 | fea63b69ac21 |
| [tests/hyperliquid-manager-matrix.test.mts](tests/hyperliquid-manager-matrix.test.mts) | Test · Hyperliquid echoes match exact channel, namespaced coin, candle interval and book grouping | 12,024 | 9342e1fea893 |
| [tests/hyperliquid-native-selection.test.mts](tests/hyperliquid-native-selection.test.mts) | Test · Hyperliquid native override preserves API case with unchanged canonical IDs | 7,804 | 236abb91208f |
| [tests/hypertracker-mock.test.mts](tests/hypertracker-mock.test.mts) | Test · mock provider generates stable identities, exact sides and USD values, and both trigger-order subtypes | 12,356 | 2253f4aa26f9 |
| [tests/hypertracker.test.mts](tests/hypertracker.test.mts) | Test · HyperTracker descriptors require explicit paths for unverified layer exports | 16,093 | 75d66ed4ea4f |
| [tests/idb-newest-first.test.mts](tests/idb-newest-first.test.mts) | Test · some of the stored large trades: the largest of those sizes and markets, whatever larger ones there are | 6,382 | 25bba8922efe |
| [tests/immutable-session-logical.test.mts](tests/immutable-session-logical.test.mts) | Test · immutable logical reuse dominates authoritative fresh alias/cycle-safe visitor and duplicate JSON… | 8,367 | 0df41c338c62 |
| [tests/immutable-session-row-bytes.test.mts](tests/immutable-session-row-bytes.test.mts) | Test · sealed Unicode/nested aliases and duplicate references have exact UTF8 sizes without retained strings | 15,041 | 1d73136562e5 |
| [tests/inverse-market-valuation.test.mts](tests/inverse-market-valuation.test.mts) | Test · inverse metadata survives initial market registration and exact runtime book valuation | 3,876 | af8e41a5ec6e |
| [tests/kept-cache.test.mts](tests/kept-cache.test.mts) | Test · the least recently asked goes first once nothing kept was asked within PROTECT_MS | 4,855 | 567b02096ec2 |
| [tests/keylevels.test.mts](tests/keylevels.test.mts) | Test · months start on the 1st at midnight in their zone, and a month whose clocks change is an hour longer… | 32,160 | 128c4fe3cb4e |
| [tests/kraken-manager-matrix.test.mts](tests/kraken-manager-matrix.test.mts) | Test · Kraken descriptors, metadata, and the documented CRC32 example are exact | 19,173 | be5f836ac928 |
| [tests/kucoin-manager-matrix.test.mts](tests/kucoin-manager-matrix.test.mts) | Test · KuCoin descriptors and normalizers preserve documented spot Level-50 semantics | 12,566 | d88ff84d1e6b |
| [tests/ladder-pieces.test.mts](tests/ladder-pieces.test.mts) | Test · a Compact bar keeps the venue order, and venues too narrow to see share one piece at its end | 3,567 | e5067120fd28 |
| [tests/layer-boundaries.test.mts](tests/layer-boundaries.test.mts) | Test · boundary scanner resolves .js -&gt; .ts, flags dynamic imports, catches… | 21,446 | 97c45c6fe09b |
| [tests/layout-maximize.test.mts](tests/layout-maximize.test.mts) | Test · a pane is maximized only where it covers another: the map alone, a pane switched off and a phone… | 8,228 | 1ebc3ab1a377 |
| [tests/layouts.test.mts](tests/layouts.test.mts) | Test · the timeframes the settings accept are the chart\ | 20,233 | 18b2d5fbfb31 |
| [tests/lines-calendar.test.mts](tests/lines-calendar.test.mts) | Test · the ${period} calendar picks what a chart zoomed out drew, panned forth and back, at every count | 7,602 | 0ba1f8ce58ca |
| [tests/liquidations.test.mts](tests/liquidations.test.mts) | Test · Binance: a forced SELL closes a long, at its average fill price, its filled size; another market\ | 18,216 | 34631abdecd9 |
| [tests/liquidity-wire-measurement.test.mts](tests/liquidity-wire-measurement.test.mts) | Test · native DTO dual measurement is exact for ASCII, Unicode, escapes and shared occurrences | 3,256 | 56508420dd18 |
| [tests/live-feed-config.test.mts](tests/live-feed-config.test.mts) | Test · central public startup activates major4 and leaves all other implemented peers opt-in | 7,757 | 666cdd14b00a |
| [tests/live-feed-depth-recovery.test.mts](tests/live-feed-depth-recovery.test.mts) | Test · buffered contiguous delta admission refusal is not reported as an exchange bridge gap | 10,720 | a4125f2d63de |
| [tests/live-feed-lifecycle.test.mts](tests/live-feed-lifecycle.test.mts) | Test · elapsed opening deadline terminates a still-active handshake and cleans one-time listeners | 8,980 | 81b09f13f729 |
| [tests/live-feed-recovery.test.mts](tests/live-feed-recovery.test.mts) | Test · a start that throws after retiring the old feeds is retried with the last good configuration | 8,634 | 7e6f780be46b |
| [tests/live-feed-reference-backfill.test.mts](tests/live-feed-reference-backfill.test.mts) | Test · venue-only start skips reference backfill and awaits no ancillary history while normal OI polling… | 7,669 | 3c909d88c011 |
| [tests/live-feeds.test.mts](tests/live-feeds.test.mts) | Test · manager stays disabled and performs no transport work by default | 104,072 | 161e06cb0ae4 |
| [tests/live-history-cadence.test.mts](tests/live-history-cadence.test.mts) | Test · native live HTTP history factory defaults to closed 60-second buckets | 5,045 | b55dc7f6ac78 |
| [tests/live-transport-enforcement.test.mts](tests/live-transport-enforcement.test.mts) | Test · manager enforces venue connection budgets and releases ownership on stop | 12,241 | deaa97af55b0 |
| [tests/long-short-store.test.mts](tests/long-short-store.test.mts) | Test · a series kept by the backing is read after a restart only from where it ended: the hours since, not… | 17,908 | fde8d5222fec |
| [tests/long-short.test.mts](tests/long-short.test.mts) | Test · a reading must add up: shares to 1 and the ratio to long over short, within the rounding; never a… | 103,153 | 87b0fab9c255 |
| [tests/lt-lane.test.mts](tests/lt-lane.test.mts) | Test · the tracker windows are the numbers the columns path holds: at every step and half-life, across what… | 29,174 | 66f4d30f9a11 |
| [tests/m2-persistence.test.mts](tests/m2-persistence.test.mts) | Test · native closed candles, observed OI, and quota survive restart without raw duplication | 11,776 | 5b8e32cfa33f |
| [tests/manager-native-trade-batch.test.mts](tests/manager-native-trade-batch.test.mts) | Test · one validated native Hyperliquid frame calls one synchronous batch with the exact ordered decoded rows | 14,172 | 004e518269e6 |
| [tests/manager-status-coalescing.test.mts](tests/manager-status-coalescing.test.mts) | Test · telemetry bursts keep exact internal counters and ingest every frame without status admission each frame | 10,440 | bfc05f25a1dc |
| [tests/mark-events.test.mts](tests/mark-events.test.mts) | Test · coalesced marks preserve distinct crossings and declare overflow | 2,257 | 8c98ff240c7c |
| [tests/market-choice.test.mts](tests/market-choice.test.mts) | Test · picks are exchanges and kinds, never ids: the same picks give BTC\ | 5,375 | 6a813e08cf2a |
| [tests/mcp-protocol.test.mts](tests/mcp-protocol.test.mts) | Test · the newer revision: discover, the list of tools and a call, each request on its own | 20,550 | bd0ce102fdb8 |
| [tests/mcp-tools.test.mts](tests/mcp-tools.test.mts) | Test · coverage: each market, since when, live or not, and how much of the day and week it recorded | 18,170 | 627dcf16e7d8 |
| [tests/measures.test.mts](tests/measures.test.mts) | Test · a bucket is the round length nearest to three pixels wide, two at the least, never finer than the… | 41,160 | 8b017ba37856 |
| [tests/member.test.mts](tests/member.test.mts) | Test · a pass is known by its shape, and says its level | 29,757 | 62c79be038d0 |
| [tests/mexc-manager-matrix.test.mts](tests/mexc-manager-matrix.test.mts) | Test · MEXC contract descriptors and normalizers preserve bounded perpetual full-depth semantics | 8,927 | 1154e2c4bc5c |
| [tests/native-oi-bootstrap.test.mts](tests/native-oi-bootstrap.test.mts) | Test · full live input remains unchanged while bootstrap borrows latest exact rows and provenance | 6,330 | 57e1a3e76399 |
| [tests/native-tail-recovery.test.mts](tests/native-tail-recovery.test.mts) | Test · scalar recovery baseline defaults only missing revision to zero and fails closed on exhaustion | 4,105 | 04edc5941b42 |
| [tests/news-check.test.mts](tests/news-check.test.mts) | Test · a change of the page needs an entry, and one entry is enough for what is published with it | 3,467 | 1c8b4413cc88 |
| [tests/nlns.test.mts](tests/nlns.test.mts) | Test · the four readings: open interest up or down, given to buyers or sellers at market | 23,461 | bb46321c1a80 |
| [tests/normalize-fast-paths.test.mts](tests/normalize-fast-paths.test.mts) | Test · the sorted-snapshot fast path equals sortedBook(bookFromSnapshot()) whenever it answers, and answers… | 6,864 | 59a8012ff761 |
| [tests/notify-channels.test.mts](tests/notify-channels.test.mts) | Test · Telegram is only ever asked with a GET or a form: never JSON or a header of the page\ | 5,506 | 08aeba9962ed |
| [tests/notify-delivery.test.mts](tests/notify-delivery.test.mts) | Test · a lane sends a burst at once, then one every few seconds, and no more than its hour allows | 8,660 | 6aac5be7ccb8 |
| [tests/notify-settings.test.mts](tests/notify-settings.test.mts) | Test · kept settings are read field by field, and a channel without what it needs is off | 6,049 | 0c2401f00aaa |
| [tests/notify-transport.test.mts](tests/notify-transport.test.mts) | Test · a request waits for the worker to say it is ready, and its time is counted only from then | 2,648 | a47dd327c38a |
| [tests/observed-segment-projection.test.mts](tests/observed-segment-projection.test.mts) | Test · ordinary frozen arrays still copy support and never implicitly enter the trusted mask path | 2,666 | 237f198c709c |
| [tests/oi-archive.test.mts](tests/oi-archive.test.mts) | Test · a day of Binance\ | 5,801 | 401ee8c79875 |
| [tests/oi-close.test.mts](tests/oi-close.test.mts) | Test · a venue read once a minute is read at once, then at each minute\ | 2,668 | c4919e35dd78 |
| [tests/oi-history-live-minute.test.mts](tests/oi-history-live-minute.test.mts) | Test · the feed manager | 7,944 | e9a6999d7745 |
| [tests/oi-profile.test.mts](tests/oi-profile.test.mts) | Test · a change between two readings came about in the minutes after the first up to the end of the second;… | 9,478 | fa640bca524b |
| [tests/oi-sampler.test.mts](tests/oi-sampler.test.mts) | Test · the server samples the venues the feed manager does not read, writing their history first, oldest first | 38,710 | e1c75af6435f |
| [tests/oi-ws-feeds.test.mts](tests/oi-ws-feeds.test.mts) | Test · a Bybit ticker snapshot is a one-sided native reading stamped with the exchange push time | 10,164 | 205111c9c0f8 |
| [tests/okx-bitget-live-feeds.test.mts](tests/okx-bitget-live-feeds.test.mts) | Test · OKX and Bitget public L2 sessions subscribe, normalize, and route snapshots/deltas | 16,712 | 6568189cc71c |
| [tests/okx-bitget-spot-adapters.test.mts](tests/okx-bitget-spot-adapters.test.mts) | Test · spot descriptors select only the public instrument family and books endpoints | 19,845 | 1b31c7fac337 |
| [tests/okx-bitget.test.mts](tests/okx-bitget.test.mts) | Test · OKX public descriptors target swap books and stable sequencing fields | 9,963 | ca858cbdad21 |
| [tests/okx-manager-matrix.test.mts](tests/okx-manager-matrix.test.mts) | Test · OKX manager requires a matching subscription acknowledgement and handles pong before book decode | 5,796 | bb542029d61e |
| [tests/orderbook-control-body.test.mts](tests/orderbook-control-body.test.mts) | Test · only bounded native control fields survive body parsing | 1,129 | 2ed900356ba6 |
| [tests/orderbook-venue-controls.test.mts](tests/orderbook-venue-controls.test.mts) | Test · all twenty selectable depth integrations agree with the runtime capability registry | 5,069 | 56ceefc79b91 |
| [tests/orders.test.mts](tests/orders.test.mts) | Test · the fills of one market order become one order: its size, its average price, the prices it reached… | 9,337 | a08ebb449a9d |
| [tests/paced-get.test.mts](tests/paced-get.test.mts) | Test · one host has at most a few requests out at a time; another host has its own queue | 4,116 | cb4289f4ed52 |
| [tests/paced-read.test.mts](tests/paced-read.test.mts) | Test · slices cover the window without gap or overlap, cut only at whole steps | 7,547 | ff21770d6708 |
| [tests/pane-frames.test.mts](tests/pane-frames.test.mts) | Test · the panes draw in turns: what does not fit the frame waits for the next, keeping its place (2026-12-04) | 6,573 | 439e646ddb61 |
| [tests/pane-table.test.mts](tests/pane-table.test.mts) | Test · a table goes beside the plot where it has the room, the last columns going first, and on a… | 121,141 | 308777bdd4d0 |
| [tests/phase26.test.mts](tests/phase26.test.mts) | Test · Python key, chained deltas, deletion, no-op and exact nanoseconds | 2,753 | 20324104346e |
| [tests/phase3-adapters.test.mts](tests/phase3-adapters.test.mts) | Test · capabilities deny padded depths and unsupported semantics | 4,076 | 9fcf12216e35 |
| [tests/phase3-columns.test.mts](tests/phase3-columns.test.mts) | Test · exact positions and short ladders survive projection without padding | 2,935 | 6d74598cae32 |
| [tests/phemex-manager-matrix.test.mts](tests/phemex-manager-matrix.test.mts) | Test · Phemex descriptors and normalizers preserve scaled spot contracts | 11,545 | 12d134f73c8c |
| [tests/plus-browser-double.mts](tests/plus-browser-double.mts) | Symbols · HOUR, API, OPEN_WAIT_MS, passOf | 5,419 | e23911f35daf |
| [tests/plus-db-fake.mts](tests/plus-db-fake.mts) | Symbols · RequestInfo, Hold, FakeRequest, FakeOpenRequest | 18,103 | b73809718c10 |
| [tests/plus-demo.test.mts](tests/plus-demo.test.mts) | Test · the demo\ | 80,522 | 02fe30cbb53a |
| [tests/plus-free-page.test.mts](tests/plus-free-page.test.mts) | Test · the pages a visitor reads say Plus is a membership on Patreon, which takes its payments and refunds,… | 8,380 | 32b62bba0dab |
| [tests/plus-groups-text.test.mts](tests/plus-groups-text.test.mts) | Test · a removed trader group is named nowhere in the page, its packs, the Guide, the help, README.md,… | 2,180 | ea4428edc204 |
| [tests/plus-launch.test.mts](tests/plus-launch.test.mts) | Test · under the tiers the price is Plus\ | 14,631 | 9bde219f9843 |
| [tests/plus-restore-flag.test.mts](tests/plus-restore-flag.test.mts) | Test · offersReceipt: PLUS_RESTORE or an open sale | 1,205 | d93e57bed23f |
| [tests/plus-sale-gate.test.mts](tests/plus-sale-gate.test.mts) | Test · the checkout stays gated: no Paddle token and no price id until the checkout recovery is redesigned… | 1,376 | bb7edd785dd4 |
| [tests/plus-server-double.mts](tests/plus-server-double.mts) | Symbols · DOUBLE_API, DAY_MS, MAX_KEYS, Answer | 17,830 | 32e190f0c529 |
| [tests/plus-side.test.mts](tests/plus-side.test.mts) | Test · the sheet\ | 3,142 | 1f2c047e4562 |
| [tests/plus-tiers.test.mts](tests/plus-tiers.test.mts) | Test · the shipped switches since the launch: PLUS_FREE and PLUS_TIERS both true (the tiers in force, never… | 123,483 | 5e985d516311 |
| [tests/price-history.test.mts](tests/price-history.test.mts) | Test · the overview prefers Binance, distinguishes spot aliases and contracts, and never borrows BTC for… | 13,676 | e5562ff28571 |
| [tests/price-line.test.mts](tests/price-line.test.mts) | Test · the countdown: time left in the candle under way, mm:ss below an hour and h:mm:ss from one | 4,087 | 87db0ccf6c43 |
| [tests/product-discovery.test.mts](tests/product-discovery.test.mts) | Test · explicit unsupported categories reject before constructing a public request | 25,342 | 33fc6666e806 |
| [tests/profile-anchor.test.mts](tests/profile-anchor.test.mts) | Test · an anchor starts at the candle clicked, on the estimate\ | 8,734 | a54a1a994831 |
| [tests/profile-metrics.test.mts](tests/profile-metrics.test.mts) | Test · liquidations by price: shorts liquidated in the first side, longs in the second, only the instruments… | 3,709 | f6363fa7a703 |
| [tests/profile-placement.test.mts](tests/profile-placement.test.mts) | Test · an older save becomes places: each of its columns right of the map, its profile along the top as it… | 23,440 | a29561871fe4 |
| [tests/provider-history.test.mts](tests/provider-history.test.mts) | Test · provider history | 349 | 63ce9ec8c97d |
| [tests/provider-quota-safety.test.mts](tests/provider-quota-safety.test.mts) | Test · automatic eligibility reports the local UTC reset while manual reserve remains eligible now | 3,565 | 1447fe558f58 |
| [tests/provider-switch.test.mts](tests/provider-switch.test.mts) | Test · a superseded mock layer flight cannot overwrite the new provider or its status | 4,472 | 025dd7f404f3 |
| [tests/provider-track-a-model.test.mts](tests/provider-track-a-model.test.mts) | Test · provisional crossing belongs to the source level target and cannot migrate to another price, side,… | 13,399 | 81c109c59b1f |
| [tests/provider-track-a.test.mts](tests/provider-track-a.test.mts) | Test · pagination declarations reject malformed tokens and never complete contradictory missing-row claims | 14,344 | b020c6ce30d8 |
| [tests/public-depth-apply-rows.test.mts](tests/public-depth-apply-rows.test.mts) | Test · merging updates into a sorted book gives exactly what a full rebuild gave | 3,730 | 6aa75becc252 |
| [tests/public-depth-live-smoke.test.mts](tests/public-depth-live-smoke.test.mts) | Test · public depth live smoke records both providers without raw payloads | 12,069 | 623be0292e10 |
| [tests/public-market-controls.test.mts](tests/public-market-controls.test.mts) | Test · verified public families keep native IDs distinct and preserve configured same-asset optional streams | 3,359 | 916829f60c92 |
| [tests/public-market-quote-basis.test.mts](tests/public-market-quote-basis.test.mts) | Test · native non-stable quote activation fails closed even when USD conversion labels are supplied | 4,363 | f8de7b1418ad |
| [tests/public-market-selection.test.mts](tests/public-market-selection.test.mts) | Test · choosing a new verified asset keeps default major4 requested on that same asset | 14,243 | 7f2d7563657b |
| [tests/public-orderbook-selection.test.mts](tests/public-orderbook-selection.test.mts) | Test · bounded catalog lists all twenty supported native depth venues without a live-availability claim | 23,214 | f750b01bc1fa |
| [tests/public-wire-contract-regressions.test.mts](tests/public-wire-contract-regressions.test.mts) | Test · selected Gate metadata uses the documented single-contract object endpoint | 6,612 | d7ee18a4d381 |
| [tests/pull-stack.test.mts](tests/pull-stack.test.mts) | Test · the base grid is five of the finest step, and a row is a whole number of its bins or nothing | 11,466 | 61bdf15fc292 |
| [tests/range-bars-lines.test.mts](tests/range-bars-lines.test.mts) | Test · 1: delta % is pooled over the stretch, not the average of the candles\ | 21,609 | b80cdf0e6beb |
| [tests/range-delta-lines.test.mts](tests/range-delta-lines.test.mts) | Test · the flow of the candles that start in the selection: delta and volume added up, bought and sold made… | 21,475 | 7932a7dc9c16 |
| [tests/range-depth-lines.test.mts](tests/range-depth-lines.test.mts) | Test · a column lacking a venue, one with no centre, one with no book and time outside the columns drawn are… | 14,352 | 12456b4fd9ca |
| [tests/range-funding-lines.test.mts](tests/range-funding-lines.test.mts) | Test · settled funding counts each settlement for the time it paid for, inside the selection, weighted by… | 12,083 | 2708a2db6854 |
| [tests/range-liq-box.test.mts](tests/range-liq-box.test.mts) | Test · a box of one bucket and one snapshot holds what the pointer reads there, never the dollars to the mark | 7,941 | 2c4f97791fb1 |
| [tests/range-ls-lines.test.mts](tests/range-ls-lines.test.mts) | Test · a reading counts for the time its drawn step covers: until the next within three periods, else one… | 22,941 | aa75d88cd066 |
| [tests/range-lt-lines.test.mts](tests/range-lt-lines.test.mts) | Test · a window lacking a venue, and time no window covers, are said and never measured | 15,625 | 10e9178bc178 |
| [tests/range-oi-lines.test.mts](tests/range-oi-lines.test.mts) | Test · one market: the known change with its percentage, the level, and nothing pretended where nothing is known | 15,059 | d149583b7ad0 |
| [tests/range-oi-stretch.test.mts](tests/range-oi-stretch.test.mts) | Test · one market: the level before the first bar and after the last, the change the bars add up to, and the… | 9,577 | a7a2b2c66be2 |
| [tests/range-oi.test.mts](tests/range-oi.test.mts) | Test · the open interest at the start (the sample before, if recent), at the end (the last inside), and the… | 2,211 | 75c5f2d03861 |
| [tests/range-pane-select.test.mts](tests/range-pane-select.test.mts) | Test · a drag in a pane that sums up its bars holds whole bars as it goes, and says how many | 3,420 | e2aa524132be |
| [tests/range-script-lines.test.mts](tests/range-script-lines.test.mts) | Test · uncovered time is stated, never counted: candles before the run, missing candles and NaN values stay… | 16,395 | 60af5052cef6 |
| [tests/range.test.mts](tests/range.test.mts) | Test · an order is counted once, in the row of the price it started at, and never makes a row of its own | 13,686 | 3a135c560c95 |
| [tests/realtime-scalar-metrics.test.mts](tests/realtime-scalar-metrics.test.mts) | Test · scalar peak counters preserve diagnostic parity through three slots, replacement, drain and close | 5,422 | 1112720439be |
| [tests/realtime.test.mts](tests/realtime.test.mts) | Test · priority mark slot precedes a pending state and merges bounded crossings | 9,230 | 66335b644250 |
| [tests/recorder-read-back.test.mts](tests/recorder-read-back.test.mts) | Test · reading depth back gives every answer that holding the week gave, across the edge of what memory… | 55,018 | cd2a49209ac0 |
| [tests/recording-review.test.mts](tests/recording-review.test.mts) | Test · flow: closing writes the minute that is still open, and a recorder that starts in that minute carries… | 16,438 | c727f7994c18 |
| [tests/replay.test.mts](tests/replay.test.mts) | Test · the replay clock: runs at its speed, holds while paused, keeps its moment across a speed change,… | 4,108 | 10271938c7d1 |
| [tests/request-guard.test.mts](tests/request-guard.test.mts) | Test · host names are read from the Host header without port or brackets | 8,312 | de9bb1041cdb |
| [tests/required-public-family-manager.test.mts](tests/required-public-family-manager.test.mts) | Test · COIN-M candles/trades/OI/history use verified metadata and an observed mark price | 20,941 | d08048a0564e |
| [tests/rest-retry.test.mts](tests/rest-retry.test.mts) | Test · REST coordinator shares one in-flight request by venue and request key | 5,931 | 3cdc86feb502 |
| [tests/rest-transport.test.mts](tests/rest-transport.test.mts) | Test · exchange REST transport returns bounded JSON and preserves the request envelope | 12,341 | a55011bf8133 |
| [tests/restart-replay.test.mts](tests/restart-replay.test.mts) | Test · the recordings reach to the end of the last second the flow holds, or of the last minute the… | 8,601 | 852e2f7f8628 |
| [tests/retained-budget-coordinator.test.mts](tests/retained-budget-coordinator.test.mts) | Test · history reclaim drops only session rows and protects pending durable/failure rows | 12,289 | 594fd8d2d961 |
| [tests/retained-budget.test.mts](tests/retained-budget.test.mts) | Test · retained budget planner reports no pressure and recovery | 2,622 | e17df72bfdfa |
| [tests/retained-bytes.test.mts](tests/retained-bytes.test.mts) | Test · logical retained bytes count UTF-8 strings and shared aliases once | 1,886 | b26fa10bc85e |
| [tests/retained-transport-ownership.test.mts](tests/retained-transport-ownership.test.mts) | Test · feed owner excludes native WebSocket/TLS and timer graphs without touching throwing getters | 7,964 | b1beebc330db |
| [tests/retention.test.mts](tests/retention.test.mts) | Test · retention oracle computes duration-weighted mean and peak | 12,122 | 01f4809c154f |
| [tests/script-about.test.mts](tests/script-about.test.mts) | Test · every script that comes with the page has a description: a lead sentence and a few short paragraphs,… | 10,462 | b046ee4b046d |
| [tests/script-candles.test.mts](tests/script-candles.test.mts) | Test · the history rows\ | 2,249 | daaa184c3834 |
| [tests/script-depth.test.mts](tests/script-depth.test.mts) | Test · a size is reached walking out from the close, each bin\ | 39,957 | b380c666b091 |
| [tests/script-engine.test.mts](tests/script-engine.test.mts) | Test · a cumulative delta, as the shortest script writes it | 25,990 | 56ae8c4757d9 |
| [tests/script-examples.test.mts](tests/script-examples.test.mts) | Test · every example reads, declares the options it reads, runs without a warning and draws, within its steps | 33,987 | 0f7d0eddbad5 |
| [tests/script-host.test.mts](tests/script-host.test.mts) | Test · a run is answered with one result per script, in the order asked | 10,356 | a9a9616c27f6 |
| [tests/script-inputs.test.mts](tests/script-inputs.test.mts) | Test · a candle\ | 11,533 | 28561f392cc9 |
| [tests/script-levels.test.mts](tests/script-levels.test.mts) | Test · levels came with language version 3 | 18,642 | 422af50d4139 |
| [tests/script-marks.test.mts](tests/script-marks.test.mts) | Test · a mark holds a value, a text and a tip a candle, given in order or as an object with its colour | 26,164 | 6da4c3d4eb01 |
| [tests/script-outputs.test.mts](tests/script-outputs.test.mts) | Test · the built-in scripts of 2026-10-27 draw exactly what they drew before the interpreter was made… | 10,509 | 80fa7078c16a |
| [tests/script-paint.test.mts](tests/script-paint.test.mts) | Test · the candles in view, with one either side so a line runs off the edges | 6,691 | 6363bb770392 |
| [tests/script-panel-state.test.mts](tests/script-panel-state.test.mts) | Test · a script opened and left unchanged opens on the list next time; one with changes opens where it was,… | 5,703 | e9a47c086c5e |
| [tests/script-parser.test.mts](tests/script-parser.test.mts) | Test · the tokens of a script, with where each starts and whether a line break came before it | 4,564 | 71ce3a2d12c5 |
| [tests/script-records.test.mts](tests/script-records.test.mts) | Test · a script read back keeps what it was and drops what it cannot be | 6,608 | 340b04aa2ef3 |
| [tests/script-reference.test.mts](tests/script-reference.test.mts) | Test · the reference describes every function with a history and every plot the interpreter has, and nothing… | 11,954 | a25a835faa9e |
| [tests/script-starter.test.mts](tests/script-starter.test.mts) | Test · a browser that never kept scripts starts with the VWAP on and the heat map, the CVD and the highs and… | 16,001 | 78d32bb62a59 |
| [tests/script-table.test.mts](tests/script-table.test.mts) | Test · a table is what the newest candle writes: one row a call, in the order they run, and nothing from the… | 27,020 | 02f18cbae1a4 |
| [tests/script-taker-history.test.mts](tests/script-taker-history.test.mts) | Test · a set\ | 14,445 | 924e1064e630 |
| [tests/script-windows.test.mts](tests/script-windows.test.mts) | Test · each function over a window answers what the loop over its window answered, to the last bit where it… | 14,782 | 6b0fe4460877 |
| [tests/second-review-app.test.mts](tests/second-review-app.test.mts) | Test · a tick that is older than the snapshot does not put its close on the candle the snapshot has just set | 27,617 | 420381d38255 |
| [tests/second-review-core.test.mts](tests/second-review-core.test.mts) | Test · Binance perpetual: a snapshot asked for by a connection that has ended is not the next connection\ | 10,868 | 537fa9d646d3 |
| [tests/server-immutable-trade-accounting.test.mts](tests/server-immutable-trade-accounting.test.mts) | Test · server immutable trade accounting | 1,492 | 00ae65199a6c |
| [tests/server-native-publication-accounting.test.mts](tests/server-native-publication-accounting.test.mts) | Test · native complete publication preflight preserves repeated books, metadata and exact JSON boundaries | 4,556 | e9869652cd1a |
| [tests/server-self-healing.test.mts](tests/server-self-healing.test.mts) | Test · auth & consent isolation: strict 3-URL allowlist, Bearer ONLY on verify probe, zero MCP member tools,… | 85,903 | 2b3e57622d43 |
| [tests/server-stall-reads.test.mts](tests/server-stall-reads.test.mts) | Test · the footprint and flow stores let minutes past the retention go through the key | 17,420 | c6bae680cd38 |
| [tests/server-test-helpers.mts](tests/server-test-helpers.mts) | Symbols · defined, fields, list, numeric | 1,884 | ef4f2bc520c4 |
| [tests/server.test.mts](tests/server.test.mts) | Test · SSE state reader waits for a complete frame split across chunks | 39,983 | 85134efd33f0 |
| [tests/shared-coverage.test.mts](tests/shared-coverage.test.mts) | Test · live passes make one stretch; a pass that comes too late (a frozen page) starts another, and the time… | 11,688 | 68a6ebb1f79f |
| [tests/shared-engine.test.mts](tests/shared-engine.test.mts) | Test · select starts the wanted venues, stops the others and lists every venue with its state | 34,598 | b02c9a31c36d |
| [tests/shared-flow.test.mts](tests/shared-flow.test.mts) | Test · the recorder sums taker buys and sells per second and counts a trade once | 18,458 | 012b052e340d |
| [tests/shared-history.test.mts](tests/shared-history.test.mts) | Test · candles walk back page by page and aggregate to the timeframe | 14,727 | 627cbdaa98b9 |
| [tests/shared-recovery.test.mts](tests/shared-recovery.test.mts) | Test · each venue\ | 21,156 | 3b54583a9cb1 |
| [tests/shared-wire.test.mts](tests/shared-wire.test.mts) | Test · shared encoders match fixed pre-refactor (8a744b3d) binary fixtures byte-for-byte | 25,309 | 952c0da766d6 |
| [tests/shortcuts.test.mts](tests/shortcuts.test.mts) | Test · letters by what they type, digits by where they are, and the keys that need a modifier on some layouts | 18,435 | e9304cbbf770 |
| [tests/slicers.test.mts](tests/slicers.test.mts) | Test · a fixed clip every three seconds is an exact episode: onset, alert fifteen minutes on, end once it stops | 15,589 | 77e85d151d8c |
| [tests/slow-log.test.mts](tests/slow-log.test.mts) | Test · without a file the log writes nothing and costs nothing | 7,669 | 395b8f7ccb48 |
| [tests/spot-venues.test.mts](tests/spot-venues.test.mts) | Test · OKX spot sizes are BTC, not contracts, while the swap keeps its contract size | 6,066 | d5fa29a2f4bd |
| [tests/start-door.test.mts](tests/start-door.test.mts) | Test · the door for AI apps waits at the start\ | 3,921 | f8b4dcca4faf |
| [tests/start-load.test.mts](tests/start-load.test.mts) | Test · each store read a page at a time gives what one read of it gave, in the same order | 30,831 | 903162f302f4 |
| [tests/startup-diagnostics.test.mts](tests/startup-diagnostics.test.mts) | Test · startup diagnostics classify readonly SQLite failure without hiding the path | 1,335 | 26be9c03a8ac |
| [tests/startup-process.test.mts](tests/startup-process.test.mts) | Test · fixture startup rejects readonly history before listening with path and SQLite code | 8,289 | 5c0f738c2ef5 |
| [tests/tab-title.test.mts](tests/tab-title.test.mts) | Test · the tab\ | 2,688 | 05be89fda6b4 |
| [tests/taker-rows.test.mts](tests/taker-rows.test.mts) | Test · the chart\ | 2,918 | 91d8a47d3183 |
| [tests/toolbar-heat-key.test.mts](tests/toolbar-heat-key.test.mts) | Test · the full bar\ | 4,309 | d2ede6747b97 |
| [tests/toolbar-tools-deck.test.mts](tests/toolbar-tools-deck.test.mts) | Test · the Plus button placed (the tiers, on since the launch, or Plus sold): Plus and the Guide share the… | 3,926 | 03f32ee9d1f7 |
| [tests/tour-demo.test.mts](tests/tour-demo.test.mts) | Test · a right-button drag: right zooms time in, up zooms price in, about the point pressed, which stays… | 3,083 | a3bbf1ee781a |
| [tests/tour.test.mts](tests/tour.test.mts) | Test · a card goes below a wide target when it fits, centred on it and kept inside the window | 9,344 | 8112bbc7ccc4 |
| [tests/tpo-layer.test.mts](tests/tpo-layer.test.mts) | Test · panning by a day or refreshing the newest candles keeps every closed window\ | 14,766 | a05580b1ad9a |
| [tests/tpo.test.mts](tests/tpo.test.mts) | Test · a day of Binance BTC at $50 rows gives the calls study TPO-1 measured | 29,631 | 0c3efac26177 |
| [tests/traded-carry.test.mts](tests/traded-carry.test.mts) | Test · the window under way carries the one just before it, however many windows are drawn | 20,156 | 4ab1bf8fb884 |
| [tests/traded.test.mts](tests/traded.test.mts) | Test · the recorder answers the traded volume by price over a window, per instrument, and says how far back… | 19,496 | 658337c6d13e |
| [tests/trades-follow.test.mts](tests/trades-follow.test.mts) | Test · a held list is scrolled back only when it stands older than the row its hold began at | 2,814 | a3ed692d7ddd |
| [tests/typescript-boundaries.test.mts](tests/typescript-boundaries.test.mts) | Test · normalized market identity is canonical text and rejects malformed wire identity | 862 | 38317d556342 |
| [tests/ui-static-fallback.test.mts](tests/ui-static-fallback.test.mts) | Test · missing compiled UI returns an explicit build-required response instead of source HTML | 11,338 | c054a451efa6 |
| [tests/v2-api-hardening.test.mts](tests/v2-api-hardening.test.mts) | Test · an impossible window or an inherited timeframe name is a 400, never an exception out of the request… | 16,627 | e711548c239f |
| [tests/v2-backpressure.test.mts](tests/v2-backpressure.test.mts) | Test · the marks are the ones the page was tuned against: skip snapshots from 4 MB, drop a client past 16 MB | 2,111 | fe05d1e60ada |
| [tests/v2-connector-continuity.test.mts](tests/v2-connector-continuity.test.mts) | Test · Binance spot: a range that overlaps what was applied is applied again, one wholly behind it is… | 10,568 | 7acd0a23cd00 |
| [tests/v2-connectors.test.mts](tests/v2-connectors.test.mts) | Test · HitBTC applies sequenced updates, deletes zero-quantity levels and discards the book on a gap | 16,088 | 25a3f0af0fa6 |
| [tests/v2-crossed-book.test.mts](tests/v2-crossed-book.test.mts) | Test · a healthy book is not crossed, whatever order its levels arrive in | 3,024 | faa41eb2ca91 |
| [tests/v2-depth-recorder.test.mts](tests/v2-depth-recorder.test.mts) | Test · gridStepFor picks a 1-2-5 step near 0.02% of price | 47,546 | 392e7c7230c1 |
| [tests/v2-flow-sources.test.mts](tests/v2-flow-sources.test.mts) | Test · a venue with a book on the server gets its trade socket, one that the feed manager already covers… | 5,017 | 8f709940ce79 |
| [tests/v2-flow.test.mts](tests/v2-flow.test.mts) | Test · recorded flow survives a restart and what is past retention is dropped on write | 9,080 | 74e2ebecfdf9 |
| [tests/v2-full-depth.test.mts](tests/v2-full-depth.test.mts) | Test · full depth: only a linear USDT perpetual of one coin a unit is owned | 8,860 | cbac2402c04f |
| [tests/v2-live-socket.test.mts](tests/v2-live-socket.test.mts) | Test · the live socket speaks every heartbeat even when nothing else changes, so a client can tell a quiet… | 22,816 | d361d3bb9ab4 |
| [tests/v2-merge.test.mts](tests/v2-merge.test.mts) | Test · bucket widths grow with distance: divisors of the grid step up to it, power-of-two multiples beyond,… | 5,118 | 27217c524f9d |
| [tests/v2-price-history.test.mts](tests/v2-price-history.test.mts) | Test · the server reads exchange prices outside its recording, reuses them and writes no overview candles to… | 4,977 | c1c80787831b |
| [tests/v2-prints.test.mts](tests/v2-prints.test.mts) | Test · only trades at or above the floor are kept, each venue trade id once, oldest first | 13,671 | 06c96208bbbe |
| [tests/v2-sizes.test.mts](tests/v2-sizes.test.mts) | Test · sizes: each window is the last N whole minutes up to the open one, the instruments are added, and the… | 14,878 | 95b4f0918469 |
| [tests/venue-marks.test.mts](tests/venue-marks.test.mts) | Test · every exchange has a mark of its own: a spot market is its exchange\ | 6,887 | 82a597938828 |
| [tests/venue-registry.test.mts](tests/venue-registry.test.mts) | Test · venue registry exposes unique venues and explicit capability states | 10,317 | 1bd133f0145e |
| [tests/venue-status.test.mts](tests/venue-status.test.mts) | Test · feed status ownership is explicit and isolated by venue | 2,508 | 6d78b5d1b545 |
| [tests/venue-transport.test.mts](tests/venue-transport.test.mts) | Test · venue control frames are venue-native and unsubscribe is symmetrical | 10,820 | 9ef3d7856349 |
| [tests/volume-profile.test.mts](tests/volume-profile.test.mts) | Test · the point of control is the busiest row; a tie goes to the row nearest the middle of what traded,… | 45,716 | 6d8f6c30bbea |
| [tests/volume-strip.test.mts](tests/volume-strip.test.mts) | Test · the strip: the recording where it reaches, the market\ | 25,414 | 1ddf660d0f01 |
| [tests/vwap.test.mts](tests/vwap.test.mts) | Test · the VWAP is each bar\ | 30,835 | 57f8014abea7 |
| [tests/webmcp-token.test.mts](tests/webmcp-token.test.mts) | Test · the page carries Chrome | 1,304 | 7e5434e96a62 |
| [tests/whale.test.mts](tests/whale.test.mts) | Test · an order lands in the highest size band it reaches, and a sum from a band adds that band and the… | 5,383 | 9334806a81bc |
| [tests/whitebit-manager-matrix.test.mts](tests/whitebit-manager-matrix.test.mts) | Test · WhiteBIT descriptors and metadata preserve the official spot/futures units | 12,626 | 3b8bbcafa088 |
| [tests/work-lane.test.mts](tests/work-lane.test.mts) | Test · jobs run one after another, each to its end before the next begins, and a job that throws does not… | 8,561 | c5be6ad580b5 |
| [tests/ws-transport.test.mts](tests/ws-transport.test.mts) | Test · production websocket transport accepts the limit and rejects oversized plain and compressed messages | 4,270 | e7c5801a8a31 |
| [tests/zoomed-candles.test.mts](tests/zoomed-candles.test.mts) | Test · the chart\ | 8,570 | c3bfef3e28dd |

[Contents](#contents)

## work

| Release path | Details | Bytes | Blob |
|---|---|---:|---|
| [work/options_fileindex.py](work/options_fileindex.py) | Rebuild the GitHub OPTIONS index from staged files and check document links. | 10,310 | 40e4e3681bb3 |

[Contents](#contents)

## One Chart • 31 December 2026 • isolated India build index-Zj_7j5PH.js

- src/app/gex-one.ts and gex-scenario.worker.ts handle signed rankings, event checks, durations and frozen changes using the existing pricing engine.
- src/app/gex-desk.ts and gex-desk.css add the Guide, Moments, lower strips and sampled book. gex-native.ts and panes/heat-pane.ts own the chart joins and transforms.
- src/app/gex-cockpit-model.ts, gex-cockpit.ts, dhan-source.ts, main.ts, orb-candles.ts and sound/alerts.ts integrate range, ranking, source labels, layout and the currency guard.
- tests/gex-one.test.mts and tests/gex-mcx.test.mts exercise boundaries and scenario invariants. src/app/news/entries/2026-12-31-india-chart.json is a local announcement candidate. Check the publication date before release.
Evidence in 2026-12-30/approved-continue-the-existing-options-gex/outputs/One-Chart-verification.html and One-Chart-offline-evidence.zip. The companion trace retains all 2,886 original IDs.

## One Chart local publication • 31 December 2026 at 17:22 IST

The approved frontend index-Zj_7j5PH.js was published on 18108 and 63863. Each served 79/79 tested files byte-for-byte. The 63863 HTML wrapper was preserved. Prior entry index-FNDTHvqo.js remains available. Rollback on isolated copies restored all 315 and 222 original file hashes, retaining inert additional bundles. No live switchback or service restart. This supersedes the earlier publication status only.

Chromium loaded both pages with market traffic intercepted. Historical GOLD replay delivered 74 frames and three chain updates. Captured SILVER matched. CRUDEOIL correctly withheld exposure and selected the 7,200 quote pair. Tests covered seven main chart and ten analytics selections, four synthetic cash/index cases and mismatched exchange rejection. 218 focused and 224 original chart tests passed. Live stock GEX is blocked here. The expected pinned cash publication route is absent in backend/orb20.py and a HEAD probe returned 404. No live broker verification, real order flow, monetary GEX, full-session proof or production certification. Existing evidence gates remain closed.
Evidence in 2026-12-30/approved-continue-the-existing-options-gex/outputs/One-Chart-publication.md and One-Chart-publication-evidence.zip. Full pre-publication backup in One-Chart-before-publication.zip.

## India data candidate • 31 December 2026

- scripts/gex-session.mts and backend/orb20.py carry approved reports to the optional local equity route. backend/test_orb20.py and tests/gex-dhan.test.mts cover publication and rejection paths.
- backend/gex-mcx.ts, scripts/gex-mcx.mts, src/app/cvd/burst.ts, src/app/gex-native.ts and tests/gex-mcx.test.mts cover the depth, unit and classified tape checks. GEX-OFFLINE.md describes inputs, privileges and limits.
- GEX-Requirement-Trace.csv in 2026-12-27/re/outputs retains prior status and adds individual evidence for this candidate.

Evidence and SHA-256 recovery files in 2026-12-30/approved-continue-the-existing-options-gex/outputs/India-data-evidence.zip. See India-data-verification.md beside the ZIP. These are local source changes only. The previous localhost publication is unchanged.

## 31 December 2026 • Published index-BmlbMBOM.js

The estimated-flow record reader is in backend/gex-mcx.ts with CLI scripts/gex-mcx.mts, Check records in src/app/gex-native.ts and tests/gex-mcx.test.mts. Release news is in src/app/news/entries/2026-12-31-india-flow.json. The 18108 launcher is work/active-chart-host.py in the 2026-12-30/approved-continue-the-existing-options-gex workspace. The earlier 63863 wrapper remains. Preserve the launcher and active-chart-state.json in that workspace. Do not replay historical launch or publication scripts. The external trace adds 13 live evidence notes. See outputs/India-live-verification.md, India-live-evidence.zip, India-activation-backup.zip and Live-GOLD-activity.csv in that workspace.

## Local One Chart P0 continuation • index-Dd1As7qG.js

- scripts/gex-session.mts checks within-stream cash identity and ordinals. tests/gex-dhan.test.mts covers the private writer.
- backend/gex-mcx.ts, scripts/gex-mcx.mts and tests/gex-mcx.test.mts cover depth-batch, OI revisions and repeated last-trade times.
- src/app/gex-one.ts, gex-native.ts, gex-desk.ts and tests/gex-one.test.mts cover compact history, pressure, alerts, range and Zero Curve inspection.
- backend/gex-paper.ts and tests/gex-paper.test.mts validate observed exit terms, quote and expiry.
- GEX-OFFLINE.md explains record contracts. See One-Chart-P0-report.md and One-Chart-P0-evidence.zip in the 2026-12-30 One Chart workspace outputs.


### One Chart session and flow review · 31 December 2026 IST · index-mgDgV0M0.js

src/app/gex-markers.ts stores two retention windows. gex-one.ts validates compact restore and matches flow files. gex-native.ts and gex-desk.ts bind the historical review, opt-in alert and markers. main.ts uses the existing sound engine. dhan-source.ts supplies every completed minute. backend/gex-mcx.ts and scripts/gex-mcx.mts validate classified futures or paired estimates. See tests/gex-one.test.mts and tests/gex-mcx.test.mts. Local evidence is in One-Chart-session-evidence.zip.


### One Chart publication · 31 December 2026 IST · mgDgV0M0

Published index-mgDgV0M0.js to both charts. Retained all previous non-HTML assets. Backup and isolated reversal verified for both. 79 HTTP files per host matched the approved build. Native direct and embedded Chromium, 14 tabs, 17 control round trips, drawing toolbar, history, scenarios and market fixtures passed. Data and sockets intercepted. Genuine publisher, depth, units, live flow, paper gates and full-session behavior remain outside this publication proof. See One-Chart-mgDgV0M0-report.md and One-Chart-mgDgV0M0-evidence.zip.


### One Chart More menu and hints (CZRh2eON, isolated)

The 63863 raw dashboard in src/app/gex-cockpit.ts uses the existing menu and tooltip system for import, reload, research mode and close. The original launcher can still find Relay copy. src/app/tip.ts preserves the next menu hint when pointer movement transfers focus. tests/app-tip.test.mts covers delayed and immediate hints and dismissal. The previous build lacked More. The first candidate lost the second hint. The fixed candidate passed 8 tooltip tests, 813 regression tests, TypeScript and Vite (large chunk warning). Intercepted Chromium verified all six hint texts, the four actions, one automatic research load, keyboard controls, 14 tabs and menu bounds at 1536, 1024 and 390 pixels wide. The browser test targets the dashboard navigation to distinguish it from the launcher. Saved GOLD and synthetic replay stayed separate. No deployment or live verification. Evidence and rollback copies in One-Chart-header-evidence.zip.

### 63863 header published on 2026-12-31

Activated index-CZRh2eON.js only on 63863. Verified backup of 260 files, rollback rehearsal, 79 served files and Chromium menu actions with intercepted market data. Native iframe navigation verified with 18108 unchanged. See work/header-published.log, work/header-rollout/served.json and outputs/One-Chart-header-63863-backup.zip in the 2026-12-30 project.


### 63863 compact chart header CeWoUdWw

Published on 63863 only. src/app/gex-cockpit.ts and src/app/gex-edge.css move full chart and restore into the header and Open 18108 into More. Browser check with intercepted market data verified hints, new tab URL, Escape, restore, single chart connection and 34 extra pixels at 807 by 686. All 14 tabs passed in isolation, 813 tests passed and TypeScript passed. Rollback restored all 272 prior files in rehearsal. Verified 79 served assets. See work/row-published.log, work/row-publish.log and outputs/One-Chart-row-63863-backup.zip in the 2026-12-30 workspace.


### One Chart calendar verification | 2027-01-01 IST

backend/orb20.py reuses dated sessions in resolve_calendar, validates book time and filters completed_minutes. backend/test_orb20.py adds calendar_refresh_checks and calendar_continuity. One-Chart-calendar-evidence.zip contains logs, screenshots and reversible OPTIONS and isolated Trade Vision patches. No relay files were changed.


### Chart-only activation results | 1 January 2027 IST

One-Chart-18108-live-evidence.zip contains the 1 January 2027 browser results, history calculations and chart status checks. The running copy in work/calendar-launch/release matches backend/orb20.py. Private recovery data is in work/calendar-launch/chart-backup.zip in the 2026-12-30 One Chart workspace.


### Premium and decision panels | candidate CYBcU9uz

gex-cockpit-model.ts premiumLadder is shared by Replay and One Chart. gex-native.ts premiumView and guideEvidence bind the original chart. gex-desk.ts and CSS render panels. gex-mcx.ts retains up to eight assigned observations for file review. See One-Chart-panels-evidence.zip.

### Panels published 2027-01-01 IST - One-Chart-panels-published.zip

Deployment evidence for both panel views, screenshots, HTTP manifests and isolated rollback. See work/panels-published/both-before.zip for the backup in the 2026-12-30 workspace.

### GOLD live check 2027-01-01 IST - GOLD-panel-check.zip

GOLD-panel-check.md and ZIP in 2026-12-30 workspace outputs. Source patch, live passive observations, build, tests and isolated screenshots.

### Shared option delivery 2027-01-01 IST - One-Chart-shared-options.zip

Shared option host, native page routing, tape validator, test evidence and reversible source patch in the 2026-12-30 workspace. See One-Chart-shared-options.md.


### Local chart publication and isolated switching | 1 January 2027

Published index-Bys7eiA7.js to 18108 and 63863. HTTP verification 79/79 per site, including the dashboard shell transform. Rollback rehearsed on isolated copies. Only 18108 restarted (9572 to 32784), 63863 stayed on 17004. Historical SBIN last sampled candle OHLC matched at four intervals. Both chart UIs handled six isolated selections. Live SBIN remained stale at sequence 134659 at 17:04:50 IST. No cash publisher, independent MCX handoff or genuine trade feed. No live switch. See One-Chart-sync-published.md and One-Chart-sync-evidence.zip.


### CE and PE visibility verification | 1 January 2027

Published India entry index-CY-MUcQx.js to 18108 and 63863 without restarting either host. Both sites matched all 79 HTTP assets. Rehearsed rollback on isolated copies, 79/79 per site. Premium opens by default at 1300px or wider, including when quotes are unavailable. The CE and PE shortcuts expose reported bid × ask depth counts and recent print counts or unavailable states. The chart selection identifies the instrument separately from the option contract. Verified both localhost UIs at 510, 830 and 1600px with stale SBIN and no live market requests. Tested 12 linked views and Replay separation. Captured GOLD and simulated books/prints passed isolated switching and withdrawal. TypeScript and 114 regression tests passed. Stale SBIN, missing publishers and live trade availability remain unresolved. See One-Chart-visible-evidence.zip.


### Linked chart selection | 1 January 2027 | offline candidate
Distribution and mapping in backend/gex-dhan.ts, backend/gex-session.ts, scripts/gex-session.mts, backend/orb20.py. Trade validation in backend/gex-mcx.ts. Linked chart state in src/app/dhan-source.ts, gex-native.ts and gex-desk.ts. Tests in backend/test_orb20.py and tests/gex-dhan.test.mts. See One-Chart-linked.md for evidence and live blockers.


### One Chart after-hours publication 2027-01-01 · index-CAfhnxTG.js
src/app/gex-desk.css and src/app/gex-native.ts cover the no-book panel fallback. One-Chart-after-hours.zip contains the browser and release evidence. The preview is isolated.


### Independent Dhan handoff · 2027-01-01 offline integration
- backend/gex-dhan.ts
- backend/gex-mcx.ts
- backend/orb20.py
- backend/gex_provider.py
- backend/gex-provider-books.ts
- backend/gex-provider-mcx.ts
- scripts/gex-session.mts
- scripts/gex-follow.mts
- src/app/gex-native.ts
- src/app/gex-desk.ts
- tests/gex-dhan.test.mts
- tests/gex-provider-books.test.mts
- tests/gex-provider-mcx.test.mts
- backend/test_gex_provider.py
See Independent-provider-verification.md for producer, consumer and test boundaries.


### Published India frontend · 2027-01-01 21:04 IST · index-B82z5I-a.js
Chart-publication-evidence.zip contains release manifests, verification logs and browser screenshots. Private backups remain in work/chart-release.

## SBIN after-hours verification 2027-01-01

backend/orb20.py and backend/test_orb20.py cover archive identity, closed minutes and chart-only persistence. backend/gex_provider.py and backend/test_gex_provider.py reuse the ORB history downloader. See SBIN-candle-check.md and SBIN-candle-check.zip. Both localhost charts restored 19 sampled minutes after 18108 restart and refresh. Full provider history, independent activation and live recovery remain pending.

## White One Chart publication 2027-01-01 | index-D9cxIdi0.js

src/app/gex-desk.ts and gex-desk.css own the two rows, hints, folds and session bookmarks. gex-native.ts supplies cash summary inputs. dhan-source.ts and orb-candles.ts reuse the existing seek, recording, layers, More menu, size control and guide. Evidence in White-One-Chart-checks.zip. Rollback archive in work/white-release/both-before.zip in the 2026-12-30 continuation workspace.

## One Chart toolbar | 2027-01-02 IST | index-fI7uPKME.js

src/app/gex-cockpit.ts filters five shortcuts from the embedded toolbar and keeps One chart selected for menu studies. See One-Chart-toolbar-checks.zip in continuation outputs.


## Expiry board | 2027-01-02 IST | index-DzCgArvM.js

src/app/gex-native.ts owns expiryWait, expiryWatch, waitingBoard, expiryGuide and expiryComparison. src/app/gex-desk.css styles the board. tests/gex-mcx.test.mts covers blocked states, symbol and venue isolation and failed-break cautions. See Expiry-board-checks.zip in continuation outputs and work/expiry-release/both-before.zip for rollback.

## Cash catalog and publisher | 2027-01-02

backend/phase1_master.py builds and checks dated cash catalogs. scripts/gex-session.mts accepts cashCatalog during linked preparation. backend/gex.ts cancels exact opposite gamma terms. Regressions are in backend/test_gex_provider.py and tests/gex.test.mts. Configuration notes are in GEX-OFFLINE.md.


## Source audit · pass 2

[Current checkpoint](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/START-HERE.md). Static callers in Semantic-review.zip / callers.csv. orb20.py:794 and 1314 use background tasks for option_packet and cash_packet. See audit.md for indirect references. Static evidence only.


## Main file index

[Review evidence](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Main-source-index.zip). Pass 3. Main queue 2,473 paths, 2,468 distinct input hashes. 39 files completed by source review. 2,434 still need semantic review. Next O/src/app/gex-markers.ts 1-164. Static evidence only. modules.csv maps imports. controls.csv maps guards, calls and outputs. Check dynamic imports in gex-session.mts:161–164,179–180 and gex-dhan.ts:727–730.


## Source review 4

[File index](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Source-review-4.zip). Pass 4. Verified 26,887 input paths and 10,125 distinct SHA-256 values. 27 additional main files reviewed. 2,407 main files remain. Resume O/src/app/gex-heat.ts 1–284. Static evidence only. behavior.csv lists calls, references, control flow and effect hints. routes.csv traces five entry points. Fingerprints cover baseline input bytes only.

## Main source review 5

[Main review 5](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Main-review-5.zip). Static index for 2,407 pending paths, 2,402 distinct SHA-256 values. 25 full reads added. 118/2,500 main files complete. 2,382 remain. Resume O/src/app/gex-desk.css 1-224 via queue.csv Remaining. See audit.md for limits and test gaps. No runtime or removal clearance.
