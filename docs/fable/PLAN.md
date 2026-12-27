# OPTIONS integration plan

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
