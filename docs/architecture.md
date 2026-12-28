# Architecture

LiquidityMapperFast ships as a static web app with an optional local Node.js recorder, built from four small modules under the MIT
licence so other tools can reuse the core pieces without pulling in the full page. The three TypeScript runtime modules have zero npm
or Node runtime dependencies; the optional Rust/WASM kernel crate uses `wasm-bindgen` to export flat typed-array functions.

## India offline architecture

This section describes the local OPTIONS build through Phase 3.4. The upstream modules below remain available. [Tested behavior and deferred gates](../FINISHED-AND-REMAINING.md) · [Design decisions](fable/PLAN.md) · [Windows replay commands](../INDIA.md)

```text
Generated Indian depth packets + dated master + session calendar
    → Slot checks each connection envelope before routing by instrument
    → Per-instrument preview validates identity, clocks and native size
    → Rust book validation + DepthLens microprice + independent comparison
    ├─ In-memory replay ring → legacy binary or lazy typed columns
    ├─ Existing archive → saved replay and supporting chart metadata
    └─ Optional fixture export → verified Parquet readback → typed saved replay
            ↓
    Browser feed worker → original LiquidityMapperFast chart
    Typed routes run the subscription supervisor before transfer
```

### Boundaries and source ownership

| Boundary | Implementation | What must survive |
|---|---|---|
| Metadata | [Dated master](../backend/phase1_master.py), [session and slot](../backend/phase23_adapter.py), [subscription limits](../backend/phase23_slots.py) | Segment, native ID, revision, strike, expiry, right, tick, lot and calendar. Never infer physical units from lot size. |
| Admission | [Contract binding](../backend/phase3_contract.py), [preview](../backend/phase2_preview.py) | Exact price ticks, native unsigned 32-bit quantities, populated rows only, receipt precision, elapsed clock, epoch, source counter and collector ordinal. |
| Book and analytics | [Rust state](../backend/phase2/crates/of-core/src/contract.rs), [projection](../backend/phase2/crates/of-core/src/lib.rs), [DepthLens](../backend/hyperliquid-market-depth-analyzer/crates/analytics/src/lib.rs) | Validate atomic book edits. Compare the projected microprice to the best bid/ask calculation. The research dashboard stays separate. |
| Storage | [Archive](../backend/phase24_store.py), [typed export and import](../backend/phase3_store.py), [Rust validation](../backend/phase2/crates/of-core/examples/phase3.rs) | Default up to 20 levels per side. Saving 200 requires explicit selection. The separate typed format stores instruments, extensions, events and levels. Pin its manifest and sequence policy independently. |
| Transport | [Server](../backend/phase26_server.py), [backpressure and ACKs](../backend/phase25_transport.py) | Charge the unsent backlog, encode typed messages on demand and bound each cache. Preserve receipt time, source sequence, archive ordinal, book index and wire part independently. |
| Worker and UI | [Decoder](../src/shared/phase26.ts), [supervisor](../backend/phase2/phase3-adapters.ts), [feed worker](../src/app/browser/phase26-feed.ts), [chart source](../src/app/dhan-source.ts) | Validate typed columns and subscription capability before transfer. Preserve the original chart, indicators, controls and drawing tools. |

### Loopback replay routes

| WebSocket path | Payload and scope |
|---|---|
| `/api/v3/ws` | Existing binary memory replay. Remains available without typed export. |
| `/api/v3/ws/columns` | Typed memory stream, tested with 200 levels per side. |
| `/api/v3/ws/saved` | Existing saved archive, tested with the shared top 20. |
| `/api/v3/ws/bundle` | Opt-in restored Parquet rows. The fixture uses `--bundle`, `/api/v3/bundle-meta` and the original synthetic archive for chart seeding. |

The [three-route test](../backend/phase3_check.py) compares typed memory, existing saved and typed saved. The [legacy regression](../backend/phase26_check.py) tests the original binary route. The supervisor runs on typed replay subscriptions. The offline checks do not qualify live reconnects, a general historical file browser or simultaneous independent charts.

### Ordering and recovery

The [ordered validator](../backend/phase3_store.py) separates connection, instrument and channel counters from replay position. One connection can carry several instruments. An instrument-specific view can skip another security's envelope. A complete capture must account for interior holes. Declare filtered coverage explicitly and retain the policy with the manifest. Unknown counters stay unknown.

Within a declared missing range, recovery requires a new counter domain, a matching open gap, newer epoch, valid baseline and closure. Continuing the original domain requires the next sequence after the missing range. The recorded gap stays visible. Reject conflicting confirmed trades, retain anonymous trades and keep estimates separate. The temporary duplicate index and validation spool require scratch space. Streaming verification avoids allocating the full result list.

## Layers

| Layer | Entry point | Runtime | What it does |
| --- | --- | --- | --- |
| **Data plane** | `src/shared/index.ts` | Browser, Web Worker, Node `>=22.13` | `BookConnector`, `Engine` (deterministic `step(now)` loop), exchange connectors (`venues.ts`, `bybit-full-book.ts`), `ValuedBook` valuation and touch splitting, distance merging (`mergeByDistance`), minute depth/footprint/flow/absorption recorders with pluggable `*Store` interfaces, fill-to-order rebuilding (`OrderBuilder`), trade coverage and gap recovery, and internal v2 binary framing (`wire.ts`). Zero npm/Node dependencies and no imports outside `src/shared/`. |
| **Compute kernels** | `crates/hlm-kernels/` (`src/app/wasm/`) | Rust (`rlib`) + WebAssembly (`cdylib`) | Stateless pure functions over flat typed arrays (`spread_levels`, `raster_columns`, `blur_rows`, `merge_by_distance`). JavaScript owns all state, validation and I/O; `src/shared/merge.ts` runs the exact same merge in JavaScript when WASM is not installed. |
| **Heatmap renderer** | `src/app/heatmap/index.ts` | Browser canvas | `heatRenderer(canvas)` draws an interleaved `[bid, ask]` `Float32Array` grid (row 0 = lowest price) over viewport `Bounds`, using WebGL2 (`HeatGL`) or a matching 2D-canvas fallback (`HeatCanvas`), plus pure colour ramps (`ramp.ts`), contrast windows (`window.ts`) and coin-unit scaling (`coins.ts`). Free of app state, theme chrome and i18n. |
| **Script interpreter** | `src/app/script/lang/index.ts` | Browser, Web Worker, Node | Clean-room, zero-`eval` indicator VM: prototype-less objects, per-step and allocation budgets, constant-time rolling windows up to 100,000 bars, and incremental live-bar evaluation (`createRunner`). `reference.ts` stays outside the execution barrel because it formats human-readable docs. |

Pure chart arithmetic (`src/app/tpo/model.ts`, `src/app/vwap/vwap.ts`, `src/app/keylevels/levels.ts`, `src/app/range/oi-summary.ts`, etc.)
and `src/app/source.ts` depend on plain data shapes in `src/app/types.ts` and `src/app/footprint/types.ts` rather than the page's store
or canvas panes. `tests/layer-boundaries.test.mts` enforces these import boundaries on every `npm test`.

### Library build

`npm run build:lib` (`tsconfig.lib.json`) compiles the three TypeScript entry points with `.d.ts` declaration files into `build/lib/`
(the root package stays `"private": true`).

## App chrome and local server

- **`src/app/`** (outside the modules above) is the opinionated single-page workbench: layout, docking, phone/tablet sheets, themes,
  twelve language packs (`src/app/i18n/`), built-in Guide (`src/app/guide/`), screenshot annotator (`src/app/screenshot/`), drawing
  tools, alerts, WebMCP page tools (`src/app/agent/`), and the optional Plus client UI (`src/app/plus/`).
  - `src/app/panes/heat-pane.ts` is the main chart host; as overlays change, keep pure calculation separate from pane drawing (following
    the measure registration pattern in `src/app/measures/measure.ts`) and keep `HeatRenderer` free of pane state.
- **`src/server/v2/`** wraps the `src/shared/` recorders in `node:sqlite` stores and serves `/api/v2/*` HTTP routes plus `/api/v2/ws`
  binary frames (`src/shared/wire.ts`, wrapped as zero-copy `Buffer`s in `src/server/v2/wire.mts`).
  - **Local programmatic access:** `src/server/request-guard.mts` blocks foreign browser `Origin` headers and unexpected `Host` values
    to protect localhost against cross-site browser requests. Non-browser local clients (`curl`, scripts, bots) omit `Origin` and can
    query `/api/v2/*` and `/api/v2/ws` directly while the local server is running.
  - **Binary wire status:** the `u32`-length-prefixed JSON header + 8-byte-aligned typed-array payload format in `src/shared/wire.ts`
    is an **internal, unversioned** protocol co-shipped by the server and page. Decoders validate frame structure, part kinds, offset
    alignment, buffer bounds, disjoint part ranges, tracker section indices, strictly increasing finite timestamps, side lengths and
    column-count sums at ingress while keeping zero-copy typed-array views for aligned `ArrayBuffer` inputs (`SharedArrayBuffer` is
    rejected with `TypeError`; callers must keep zero-copy buffers immutable while decoded views are read).
- **Legacy v1 server stack (`src/adapters/`, `src/core/`, `src/domain/`, and the non-`v2` files in `src/server/`):** retained for
  older server-only venue adapters and valuation helpers (`src/server/v2/levels.mts` reads `src/core/book-valuation.mts`; legacy
  retained-budget helpers remain wired into `src/server/http.mts` and `src/server/history.mts`). When a v1 venue needs real work, port
  it to a `BookConnector` in `src/shared/`—following `src/server/v2/full-depth.mts`—so both the browser page and the local server share
  one implementation.

## Examples

Compile tools/examples once with `npm run build:tools` (they are strictly typechecked by `npm run typecheck`):

```bash
node build/tools/examples/headless-engine.mjs          # offline custom BookConnector + Engine
node build/tools/examples/headless-engine.mjs --live 8 # live BTC feeds in Node (no browser)
node build/tools/examples/wire-roundtrip.mjs           # encode/decode v2 binary frames
node build/tools/examples/wire-roundtrip.mjs --live    # attach to ws://127.0.0.1:8787/api/v2/ws
node build/tools/examples/script-eval.mjs              # run a sandboxed indicator script
```

To use the standalone heatmap renderer in a browser app, import `heatRenderer`, `buildLut` and `colourWindow` from
`src/app/heatmap/index.ts`, create `const renderer = heatRenderer(canvas)`, mount/read `renderer.canvas` (the 2D fallback can replace
the supplied canvas if a WebGL2 context had already claimed it), size it with `renderer.resize(w, h, dpr)`, install a colour ramp with
`renderer.setLut(buildLut(dark))` before drawing in `'size'` mode, upload a flat `Float32Array` of `w * h * 2` `[bid, ask]` values
covering `bounds`, and call `draw(view, style)`.

## Self-hosting service URLs

Forks and self-hosted static builds can override or disable the optional remote services at **build time** without editing source files:

- `VITE_HISTORY_BASE`: base `https://` URL of a compatible history service (e.g. `https://history.example/v1`), or `off` / empty string
  to disable remote history and run strictly from live exchange feeds.
- `VITE_LIQ_LEVELS_URL`: `https://` URL of a compatible liquidation-levels JSON endpoint, or `off` / empty string to hide the layer
  (including the Depth pane's `Levels` source, resolving saved `Levels` layouts to `Order book`). Custom non-default origins are always
  read unauthenticated so a first-party Plus pass is never sent to another host.

Malformed, non-HTTPS (outside `localhost`, `127.0.0.1`, or `[::1]`), query/fragment-bearing (including bare `?` or `#`), or
credential-bearing values resolve to empty (`''`) rather than silently falling back to the default hosted service. Runtime query-string
overrides (`?history=`, `?levels=`, `?plus=`) stay **strictly loopback-only** on every build to prevent spoofed chart links and
cross-origin credential leaks (a loopback `?levels=` target only receives a Plus pass when paired with a loopback `?plus=` issuer). See
[deployment.md](deployment.md) for hosting details and the [terms](https://liquiditymapper.com/terms/#data-credit) for attribution when
consuming data from `liquiditymapper.com`.


## GEX One Chart | offline verification

The opt-in path from dhan-source.ts passes capture and replay context into gex-cockpit.ts. The pre-existing panel remains available. gex-cockpit-model.ts handles selection. gex-selection.worker.ts isolates repricing from the chart. backend/gex.ts supplies the exposure kernel. gex-session.ts ties dated instruments and time to research and paper calculations. Quantity units must be explicit. A cumulative counter decrease invalidates subsequent totals without reinitialization. Zero crossings require stable successive grids or an unresolved result.

scripts/gex-edge.mts and vite.config.mts adapt MIT Edge-GEX-Lab sources from the sibling checkout at build time using its existing toolchain. src/app/gex-edge.ts mounts isolated visualizations. Preserve upstream notices. This build is not self-contained without those sources. GammaGEX reference weights are separate from the local proxy. No broker execution or external scoring service is involved.


## MCX historical research and cursor verification

scripts/gex-mcx.mts verifies the pinned offline response. backend/gex-mcx.ts validates expiry and future links, timestamps and units. backend/gex.ts uses the common pricing and sweep kernels with matched rate and carry for Black-76. Exposure uses contract size divided by quote size exactly once. Separate futures never share a price axis. src/app/gex-cockpit.ts reuses the original Edge profile and board. The commodity mode bypasses equity replay and paper decisions. Session click handling uses exact report nanoseconds independently from the ISO display clock. The GammaGEX cumulative level is confined to the legacy momentum diagnostic.

## P0 offline continuation · 28 December 2026

Linked replay now carries the premium book microprice, a bounded book trail and eight source-labelled tape rows into One chart. A 200-level synthetic stream matched 181 microprices and the browser matched the sampled historical and latest weighted depth, band quantities and tape. Board totals checked over three expiries. The paper horizon and expiry curves use the same costs as the scenario log. Headless AMD D3D11 acceleration observed. The separate archived GOLD snapshot has no usable depth. No MCX depth link, visual equivalence or long-session certification is implied. See GEX-P0-Checkpoint.md and GEX-P0-Evidence.zip in the delivery folder.

## GEX P0B · 28 December 2026

The offline India build uses VITE_DHAN=1. This compile-time choice includes the original application adapter. Verification uses loopback synthetic replay only. Both GEX entry points verify displayed report exposure against normalized options, with one cached check per immutable row. The checks compare strike exposure, walls, net, gross, reported roots and expiry pain levels. They cannot authenticate a source that changes both inputs and outputs. The normal CDF retains the central series and evaluates deep tails directly. Puts use the negative tail for price, delta and carry. Paper input validation enforces a net reward-to-risk floor of one and rejects invalid costs, times and off-tick observed bids.

On the combined screen, premium touch OFI is the signed best-bid change minus the best-ask change, including quote improvements and retreats. Refills are visible quantity restored after depletion, capped by outstanding depletion and reset whenever the touch changes. Held quantity counts only observed aggressor prints at an unchanged opposite touch strictly between snapshot milliseconds. Same-ms ambiguity and estimates are excluded. The window uses up to 64 contiguous books and the visible eight prints. Sampled evidence cannot establish participant identity, hidden orders, execution causality or confirmed absorption. Do not substitute premium evidence for futures flow. The historical GOLD snapshot remains independent.

## P0C • synchronized offline books

The optional synchronizedBooks array uses the Phase 3 projection reader. Each group requires a complete report counter and capture, a dated matching futures key and paired option rights by strike and expiry. The source clocks must respect maxBookSkewNs and the quote age limit. Book receipts and exchange times cannot be in the future. A linked native book at the same timestamp must agree with the projected prices and quantities. Depth sync shows source skew, depth counts, microprices, sampled OFI and near-depth imbalance. It does not establish an uninterrupted exchange event stream. Unknown quantity units remain unconverted.

An optional completedBar is a session-aligned five-minute observation available after the opening range. The ORB study separates completed closes from sampled observations. A close beyond either edge does not authorize trading. Existing pressure measurements use visible depletion and restoration and a held-price proxy. No inference of participant identity or hidden liquidity.

## P0D · archived MCX option quotes and replay outcomes

Open One chart and choose MCX-GOLD-L1.json. The independent historical view reads the archived MCX response locally, checks its SHA-256, validates fields and exposes two-sided quotes, last-traded legs and all legs. The archived request supplies symbol and expiry. The hash protects the response against accidental changes but cannot authenticate the supplied URL. Confirmed 14 July 2026 15:54:59 IST, 29 July expiry, 166 strikes, 332 legs, 84 valid two-sided and 40 with volume and last price. This supersedes earlier statements about missing top-of-book quotes. The separate market watch has no usable queues. Do not join the two snapshots or treat cumulative volume as prints.

The offline synthetic replay checked 93 microprices in 31 three-instrument groups. On the last 64 books and eight observed prints, paired refill takes the minimum of depletion, eligible print volume inside the interval and next-book recovery at the same touch. Bid 200 and ask 800 in eight intervals are absorption proxies. ORB study accepts one active trial, re-arms inside the range and tests subsequent completed bars against midpoint and 2R. At 09:40 IST a downside close preceded a 09:55 stop touch. Rewind, missing bars, both touches and target-only were exercised in the browser. These are synthetic underlying observations. No fill, profit or real GOLD event sequence is established. Historical multilevel GOLD books, continuous trades, synchronized opening bars and full-day qualification remain open. See GEX-P0D-Checkpoint.md.

## P0E · read-only ORB verification and contract directory

One chart accepts dhan-contracts-v1 reference files and orb-window-v1 historical futures or underlying windows. The scoped master export passes explicitly selected, unexpired contracts through the existing strict Phase 1 parser. A mixed-date public CSV failed the strict import as expected. Raw ticks remain in source units. The directory exercises both 0 and -0.01 futures strike placeholders and rejects nonpositive option strikes. Checked 4,386 GOLD and 4,147 NIFTY contracts across 30 option expiries in Chromium.

Three read-only samples from the already running local ORB client were passed through the file input by an isolated test harness. All three displayed microprices matched the last retained book. Stale last trades continued to block the live trading view. No automatic permanent feed was enabled. No recorder controls or subscriptions changed. The host raw replay index was intentionally absent during file tests.

GOLD 559933, 5 February 2027 expiry. Two retained windows captured 28 December 2026 overlap by 126 exact records. The 2,274 observations include repeated trade fields. Seven invalid ladders excluded two receipt groups. The last valid state of each remaining millisecond produced 449 states and 445 eligible transitions after gap resets. Visible refill was 1 bid and 4 ask, touch OFI +21. Only one cumulative volume increase occurred. Absorption remains unconfirmed. The 818 minute bars start at the declared 09:00 IST open. The upside 09:55 close reached its 2R reference in the five-minute bar ending 10:10. This is a historical barrier check with no execution inference.

Real synchronized CE and PE depth, a complete trade tape, exchange continuity and live-fresh qualification remain open. Full-day and physical GPU tests were excluded. Evidence and scoped export scripts are in GEX-P0E-Evidence.zip. See GEX-P0E-Checkpoint.md.

## P0F offline data flow

The session validates the replay clock, policy and instrument metadata, then checks each synchronized book against the capture revision. Depth state advances at the end of accepted evaluation. Read-only report imports pin provenance, session, future, coverage and filter across rows. Browser validation rejects future observations, stale legs, negative or fractional quantities, inconsistent Greek signs, expiry mismatches and invalid spreads. These structural checks do not authenticate an untrusted file.

The Edge profile sweep shares the GEX leg selection and compensated net-exposure evaluator. The displayed curve samples the model. The separately refined signed roots remain authoritative within the reported band and tolerance. The board sums underlying OI units once and differences cumulative volume only between eligible samples. Unsigned exposure and exploratory volume must stay distinct from signed OI guidance.

A historical future with minute candles and sampled depth has its own evidence boundary. It can show arithmetic ATR, bar-volume-weighted typical prices, dispersion, visible concentration, touch movement and opening-range barrier observations. Individual order lifetime, trade direction and true absorption cannot be reconstructed from that input alone.

### P0F continuation · evidence limits

The bounded source trail stops at identity and gap boundaries. A binary search selects prints from the same receipt interval. The cockpit computes overlapping depletion and signed volume separately from the eight-row tape. The paper comparison and stress grid share quote and budget checks. Fixed-policy walk-forward rows require common opportunity IDs, timestamps, input hashes and underlyings. Only horizons ending strictly before a fold count as mature. Overlapping evaluation labels are rejected. The evaluator accepts externally supplied observations and does not authenticate or generate history.
