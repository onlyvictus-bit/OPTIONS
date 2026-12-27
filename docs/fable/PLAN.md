# OPTIONS integration plan

[File index](../../FILEINDEX.md) · [Progress and acceptance checks](../../FINISHED-AND-REMAINING.md) · [Windows setup](../../INDIA.md)

This is the repository edition of the local project plan. It carries forward the six design sections from the terminal merge specification. The initial five-project prototype covered one NSE cash instrument and five depth levels. For this release, use the [India launcher](../../India.ps1) and the retained-depth policy below.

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
