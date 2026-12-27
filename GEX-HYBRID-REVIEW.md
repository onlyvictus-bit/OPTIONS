# GEX × ORB | What belongs in OPTIONS

**Assessment and design only.** Phase 3 stays paused. Sources include the current 1,292-line GEX.md, both local working copies, the earlier integration, current OPTIONS release sources, isolated arithmetic checks and public references. The original file remains unchanged.

**Recommendation.** Retain LiquidityMapperFast and its DepthLens book calculations. When development resumes, first prove that one opening-range decision can be replayed using only information available at that moment. Include a deliberate mismatch that the existing time check alone would accept. Keep directional guidance disabled until incremental value is measured.

[Build evidence](#what-exists) · [Numerical tests](#what-the-numbers-show) · [Design](#one-screen) · [Paper routine](#opening-range-routine) · [Roadmap](#build-order-and-release-tests)

## What exists

| Local evidence | Verified behavior or source | Boundary |
|---|---|---|
| GEX.md lines 1–963 and 964–1292 | First 963 logical lines match the earlier document after line-ending normalization. The added 329 lines contain a later integration review, design and tests. | The earlier “unimplemented” description applies to the proposed full cockpit. The later claim of partial comparison code is supported. |
| Both LiquidityMapperFast and options-release copies of src/app/dhan-source.ts | A synthetic NIFTY link to port 18105 and a Compare snapshot dialog. The dialog requires sideways mode. It shows score, bid/ask, walls and nearest flip. | Source files differ. The compare button is outside raw, archive and ORB branches. The ORB reader name does not demonstrate a computed opening range. |
| Sibling work/orb20.py, compare(), lines 340–372 | Paused state, 60 possible frame indices, one selected expiry, GammaGEX score, Edge request, DepthLens timestamp and depth checks, second state read. | Outside the release tree. Same clock does not identify a market. The result omits all-root, coverage and model detail. No continuous join established. |
| Sibling work/hub.py, make_chains() and retained Math7.txt | 60 one-second frames, 31 strikes × two sides × two expiries, lot 25, synthetic spot near 25,000. The saved book example is near 100. | Cannot test a 15-minute ORB, a 15-minute hold or 60-minute ghosts. This is a comparison fixture, not a coherent underlying and hedge. |
| options-release/backend/phase3_check.py and phase26_server.py | Prior chart check uses feed=raw. Typed bundle integration is a separate path. The raw source can publish midpoint as LTP. | No proof that a GEX decision reached the Phase 3 chart. A midpoint series cannot silently supply official index OHLC. |
| Prior Phase 3 checkpoint | CE/PE/future slot checks, dated contracts, depth, history, replay, original chart and DepthLens are useful building blocks. | Earlier 303 checks are not GEX tests. Million-trade history is not chain history. Single-chart rendering missed the target. No fresh end-to-end browser or broker run in this review. |

**Local revisions.** GammaGEX base 35c7ec90ab016e5dd2637b7e99823ab57769ac01 has a modified monitor. Edge base d606559727fe22b80d2abaa6ad551ba72f22af45 has modified calendar, service, formatting and LiveMap. The Indian demonstration relies on local modifications. A fresh upstream checkout alone does not reproduce it.

### Six sources worth comparing

| Source | Reuse decision | Constraint |
|---|---|---|
| [Edge-GEX-Lab](https://github.com/simonro/Edge-GEX-Lab) | Primary reference for percentage-move exposure, vector repricing, crossings, provenance, views and scenario explanations. | Local MIT license present. Replace US defaults, expiry classification, grid, timing and size baselines. |
| [GammaGEX](https://github.com/aakash-code/GammaGEX) | Compare delta-volume, skew, squeeze, score components and older snapshots. | Local README and setup classifier say MIT. No root LICENSE found in this checkout. Confirm grant and notices before copying. Preserve a legacy score only for comparisons. |
| [DhanHQ Python](https://github.com/dhan-oss/DhanHQ-py) | Consult provider field mappings if a Dhan adapter is later approved. | No live SDK needed for fixtures. Keep account and order functions outside the research process. |
| [OpenAlgo](https://github.com/marketcalls/openalgo) | Optional adapter reference for the alternate feed described in A. | An additional server creates reconciliation and operating costs. No second feed needed for G1. |
| [vollib](https://github.com/vollib/vollib) | Candidate independent Black, Black–Scholes and dividend-aware numerical reference. | Compare conventions first. No installation or performance claim. |
| [QuantLib](https://github.com/lballabio/QuantLib) | Candidate independent checks for pricing assumptions, time and sensitivity conventions. | Additional build and dependency weight. Defer unless simpler checks disagree. |

Only the first two received local implementation inspection. The other four were screened at public project level. License review, runtime compatibility and benchmarks for those four remain open. [Upstox field documentation](https://upstox.com/developer/api-documentation/get-pc-option-chain/) lists OI, previous OI, quotes and Greeks. [NSE’s chain](https://www.nseindia.com/option-chain) labels OI in contracts. That label cannot establish the unit of every broker payload. Reconcile the exact instrument, timestamp and quantity basis before multiplying.

## What the numbers show

Fresh checks used the installed Python and NumPy, selected local calculation functions extracted with Python AST, simple record substitutes and just the arithmetic of the synthetic generator. No server, credentials, recorder, application imports or trading calls. The tests exercise the arithmetic, not the entire provider or screen.

| Question | Result | Decision |
|---|---|---|
| Are the exposure numbers incompatible? | All 120 frame-expiry pairs agreed after scaling with identical gamma. At S = 25,000, −6,835,341.06646 × 250 = −1,708,835,266.62. The independent vector evaluation agreed within the stated test tolerance. | Use one ₹ per 1% field. Preserve the legacy scale under a different name. Never average these outputs. |
| Can the new value feed the old score? | With the optional distance boost disabled, the same first observation moved the GEX component from 50.34 to 100. The 30% weight alone can move the composite by 14.90 points with everything else frozen. | Version and recalibrate before changing units. Do not turn a unit conversion into a market event. |
| Can both expiries be concatenated? | The strike-only helper returned −5,715,751.55 in legacy units for both inputs combined. The two separate totals sum to −12,551,092.61. | A same-strike row overwrites the previous expiry. This is a demonstrated misuse risk. The current bridge selects the first expiry. Key legs before aggregation. |
| How many flips exist? | Refined ±10% sweep found two in 99 cases, one in 10 and none in 11. The default sweep found the same counts on these 120 fixtures. | Display all crossings, mark the nearest and show the sign in each interval. A missing flip stays missing. |
| How precise is the nearest flip? | Across 109 cases with roots, median absolute discrepancy 9.24 points, maximum 81.78, with 86 over five points. Largest discrepancy across any matched roots 115.41. | Current NIFTY fallback uses 1% of spot, or about 250 points. Densify around strikes, bracket sign changes, refine and verify convergence. |
| Can an entire regime disappear? | An extra constructed case used 600 seconds to expiry, spot 25,000, IV 16%, strikes 25,000 / 25,100 / 25,200, signed units +25k / −25k / +25k. Default grid found zero crossings. Half-point grid found two near 25,049.94 and 25,149.94. | Refining only detected brackets is insufficient. Sample between strikes, near expiry peaks and on both sides of candidate zeros before root refinement. |
| Does Indian settlement imply Indian classifications? | Local settlement IN maps to 10:00 UTC. The expiry-kind helper still classifies third Friday as monthly, other Fridays weekly and everything else daily. It returned daily for 30 December 2025. | Resolve series from the dated exchange master. [NSE contract specifications](https://www.nseindia.com/products-services/equity-derivatives-contract-specifications) describe Tuesday expiry and holiday adjustment. Do not infer series from weekday alone. |

Numerical reference for 120 cases used 10,001 grid points, followed by bisection around observed crossings. These are algorithm differences on synthetic curves. The reference cannot prove every possible root, reliable market levels or a profit advantage. Wide, weak roots can be immaterial. Report gross magnitude, slope and sensitivity to IV, stale OI and universe selection alongside distance.

### Calculation contract and implementation corrections

1. **Identity before math.** Key by venue, segment, underlying ID, expiry instant, strike in exact units, right, security ID and master revision. Distinguish quote, OI, trade, book, valuation and first-available times. Reject unit ambiguity, duplicate leg identities, stale observations and wrong underlyings. Link futures explicitly by expiry. A mixed master revision requires a recorded transition.
2. **Exposure.** For OI in contracts use Q = OI × dated lot. For underlying units Q = OI. For the baseline, d₁ = [ln(S/K) + σ²T/2] / (σ√T), Γ = φ(d₁)/(Sσ√T). Use decimal IV, positive time in years, and gamma per underlying point. Leg contribution = assumed sign × Γ × Q × S² × 0.01. This estimates delta change valued at spot for a small 1% move. It is neither realized hedge volume nor option profit. Compare zero-carry with a separately specified dividend/carry or forward model. Keep spot and futures Greeks in compatible units.
3. **Aggregate.** Net = sum of signed legs. Gross = sum of absolute legs before netting. CE positive and PE negative is one convention. Display unsigned concentration and reversed-sign sensitivity. Flipping every sign reverses regime but leaves roots and magnitude walls unchanged. A global reversal alone cannot test mixed inventory. Stress signs by expiry and strike. [Cboe’s US study](https://www.cboe.com/insights/posts/0-dt-es-decoded-positioning-trends-and-market-impact) illustrates how balanced activity can leave small net exposure. It supplies no Indian dealer positions.
4. **Walls and roots.** Pick each side’s largest absolute strike total within the stated band, ties nearest spot then lower strike. Show top clusters and runner-up margin. A call wall below spot is possible. Sweep total GEX by repricing every leg at hypothetical spots with IV, OI and time fixed. The GammaGEX cumulative-strike diagnostic even returns spot in one no-crossing branch. Never use that fallback as a tradable line. Prefer an explicit unavailable state.
5. **Regime.** For gross > 0, record |net|/gross. Edge uses below 2% neutral and a separate below 10% low-influence rule for guidance. Check absolute size and sensitivity as well. A tiny gross with near-perfect sign alignment can still be irrelevant. Price crossing a stationary root and a recalculated root moving across price are different events.
6. **Coverage.** Keep the proposed 80% contract-count minimum as a visual hard lock and show usable/expected rows. Edge config separately requires at least 98% estimated absolute GEX coverage inside ±5% for its capture gate, with a stale-OI fraction limit of 1% and earlier OI-weight coverage diagnostics. Never label an 80% count as an exposure pass. Missing rows need an expected universe. If an omitted leg cannot be bounded, mark unknown and block. Show measured, estimated and dropped totals. Apply separate ATM and execution-quote checks.
7. **Momentum.** The source weights five inputs, GEX 30%, delta flow 25%, squeeze 20%, vanna/charm 15%, skew 10%. The sixth item is the composite. Local direction uses >55 and <45. The supplied 60/40, 65, 70 and 90 are alternative experiments. Negative GEX raises the score regardless of breakout direction. Therefore separate expansion potential from bullish/bearish direction. A composite and the inputs it already contains are correlated evidence.
8. **Flow and Greeks.** Signed DEX = Σ Δ × Q × S with put delta already negative. No second subtraction. For a bar use Σ Δ at a declared time × incremental volume in underlying units. Differencing cumulative Δ×volume also adds old volume × change in delta. A 0.40 to 0.50 delta change on 10,000 old units creates +1,000 proxy units with zero new volume. Reset-aware volume differences avoid that artifact. GammaGEX uses absolute delta × total volume per side. Neither method alone identifies the aggressor. Vanna ≈ vega × gamma / IV and charm ≈ theta × gamma × 0.01 are legacy fallbacks. Verify against central differences of delta with respect to decimal IV and elapsed time, including units and sign, before displaying.
9. **Volatility.** Keep matched tenor and absolute delta for skew. Freeze a valid opening IV baseline. Compare drift to max(0.5 vol points, 5% of opening IV) as a test. Separate non-expiring drift tenor from same-day straddle. Anchor EM to 09:30 IST spot ± synchronized same-day ATM CE+PE, with 09:45 a distinct variant. No same-day contract means no 0DTE band. A rolling Sσ√T range can coexist under another name. Neither is a daily price limit.
10. **Evidence.** Relevant local paths are GammaGEX/src/calculators/{gex_calculator,momentum_score,delta_flow,vanna_charm}.py, scripts/monitor.py, Edge-GEX-Lab/gexlab/{config,service}.py, engine/{gex,calendar,dex,voldrift,straddle_move}.py, guidance/build.py and web/src/lib/alerts.ts. Hashes and reproducible arithmetic probes accompany this review.

## One screen

**Default at 1440 × 900.** Give the original chart 60% of width, the profile 15% and the decision column 25%. Reserve 28% of the left area’s height for linked lower panes. Collapse charts before hiding the data warning. Keep the main chart interactive while a worker recalculates. This is an illustrative state, not a screenshot.

```text
NIFTY · SPOT    5m    PAPER REPLAY    09:35 IST    OI age ?    Coverage ?    SIGN ASSUMED
┌──────────────────────────────────────────┬─────────────────┬─────────────────────────────┐
│ UNDERLYING · price + opening range       │ GEX by strike   │ BLOCKED                     │
│ 25,000  ━━━━━ call concentration         │       │█████    │ OI timestamp unavailable    │
│ 24,960  ····· frozen expected upper      │       │         │                             │
│ 24,840  ●     last closed index candle   │       │         │ ✓ Range complete            │
│ 24,830  ═════ opening high               │       │         │ ✓ Close above range         │
│ 24,790  ┄┄┄┄┄ modeled crossing           │       │         │ ? Futures confirmation      │
│ 24,760  ═════ opening low                │       │         │ ? CE executable quote       │
│ 24,700  ━━━━━ put concentration          │ █████ │         │                             │
├──────────────────────────────────────────┴─────────────────┤ No candidate or trade price │
│ FUTURES · depth, spread, OFI, confirmed trades if present   │ Explain · History · Replay  │
│ OPTIONS · ΔOI, IV drift, proxy flow, wall change            │ Data quality · Source times │
└────────────────────────────────────────────────────────────┴─────────────────────────────┘
Cockpit                  Session heat                  Expiry board                Plan / Replay
```

**Axis contract.** Spot shows original strike prices. A futures panel may show L + (F − S) with synchronized spot and futures, basis age and contract ID. A CE or PE chart keeps its premium scale, linked to a separate underlying strip by time. Never plot a 25,000 strike on a ₹150 premium axis. Do not invent an index order book. Identify the tradable book used for confirmation. If the main heatmap is futures, use futures price coordinates for every transformed marker. Compare the profile center and host coordinate within one device pixel across pan, zoom, resize, DPI and symbol changes.

**Visual priorities.** Crimson call wall, emerald put wall, amber dashed crossings, cyan ORB and muted EM dots. Label the zone “room to next level”. Avoid “guaranteed support”, “day limit” or “dealer capitulation”. Negative model gamma can accompany either direction. Use a sign ribbon at each as-of sample. Add 15/30/60-minute ghosts with distinct shapes, stable scale and age. Show raw OI and signed/unsigned alternatives. Volume-added mode is a sensitivity study. Keep paper decisions on signed OI and disable directional output while unsigned. Never backfill future observations.

**Drill-down.** Session heat shows strike × minute with price, wall paths and gaps. Board shows actual expiries with per-side coverage, net/gross, concentration and totals. Plan shows IDs, input times, formulas, assumptions, excluded rows and alternative interpretations. Pine export is a timestamped static reference. Copy and voice are opt-in. Speech requires 15 continuous observed minutes for migration, 0.1% crossing margin and 10-minute cooldown. Reset after gaps or symbol change. Show hidden-tab lag and discard stale queued prices.

## Opening range routine

| Question at the decision time | Evidence to use | State when evidence fails |
|---|---|---|
| Is this a tradable observation? | Exact IDs, lot and units, quote age, OI age, ATM legs, chain coverage and economic relationship | BLOCKED. Hide candidate, prices and pending speech. |
| Did price actually leave the range? | Form [09:15,09:30) IST on a normal session from three complete bars. First full post-range close is 09:35. Calendar overrides win. | WAIT inside. WATCH on a provisional break. Do not use a 09:35 close at 09:30. |
| Is there room? | Distance to the nearest forward obstacle, cluster and frozen band. Test structural invalidation before setting a target. | CAUTION if levels conflict. BLOCKED when worst-entry reward fails the minimum. |
| Is the move accepted? | Hold or retest of the range boundary, futures basis, spread and order-flow imbalance. Verify trades before interpreting aggressive volume. | Missing mandatory confirmation blocks. Conflicting observations flag CAUTION. |
| Can a real option express it? | Listed CE/PE, expiry, absolute delta, synchronized bid and ask, tick, displayed quantity, spread and slippage at the simulated size. | No eligible candidate when a mandatory quote or fill assumption fails. |
| What changes the decision? | Return inside range, price failure, deteriorating quote, stale chain, new expiry or input correction | INVALIDATED with prior state retained. Data loss has display priority. |

### Four hypotheses to test separately

- **Upside continuation.** Close above opening high, room to the next level, futures buying evidence and limited offer replenishment. Track CE candidates. A disappearing offer can be a cancellation. Require corroboration before calling it consumption.
- **Downside continuation.** Close below opening low, room below and evidence of selling. Track PE candidates. A high expansion score must not automatically disqualify the short direction.
- **Failed downside break.** Near a put concentration, confirmed aggressive selling produces little further decline, bids replenish and price reclaims the level. Evaluate a CE reversal separately.
- **Failed upside break.** Near a call concentration, confirmed aggressive buying stalls, offers replenish and price rejects the level. Evaluate a PE reversal separately. Without trade-side evidence, label only a failed break.

Mixed regime or missing inputs can leave all four empty. A flip crossing alone does not create a scenario. The system should show **the next observation that would change the state**, alongside why it is waiting.

### What the numerical example actually buys

Using the original illustrative spot 24,840, invalidation 24,785 and upper band 24,960 gives 55 points of reference risk, 120 points of room and 2.18:1. If the next obstacle is 24,870, the same geometry is only 30/55 = 0.55. With the original target and a delayed reference of 24,875, it becomes 85/90 = 0.94. A WATCH can expire before confirmation arrives. Recompute at the decision time. Never book the earlier price.

Test the source’s 0.1 ATR buffer, distinct 0.25 ATR fade and target-gap rules, and maximum two forward targets. Explicitly version daily versus intraday ATR. Use completed bars, round prices conservatively to ticks and require positive risk from the worst feasible edge. A target needs an independent structural rationale. A frozen band is context unless that variant is tested.

For a long option simulate entry at the available ask and exit at the future available bid, adjusted for depth, latency, lot size and dated costs. Record unfilled quantity. Compare ATM, one step ITM/OTM and the proposed 0.45–0.50 and 0.60–0.65 absolute-delta ranges without promising a best strike. At the moment of entry, scenario-reprice across IV and elapsed-time cases. Actual future quotes belong only in the outcome ledger. Never convert the index ratio into a CE/PE return or an automatic risk budget.

## Additional decisions worth testing

| Question | Calculation and decision value |
|---|---|
| Did the wall really change? | Revalue the old chain with new spot, then time, IV and finally OI. Report additions, removals and residual. This waterfall is order-dependent. Reverse the order as a sensitivity check. Avoid calling repricing a new position. |
| Is a wall move just a ranking swap? | Show leader versus runner-up, share of nearby gross, three-strike cluster center and distance. If two near-equal strikes exchange rank, lower the alert priority. |
| Did price cross the flip, or did the flip cross price? | Compare old curve at old and new spot, then new curve at new spot. Tag price-driven, model-driven, mixed or ambiguous. Match roots by interval and direction, not array index. |
| Does the result survive missing data? | Remove one major strike, perturb IV and compare near expiry against all expiries. Flag unstable walls and roots or an unobservable exposure bound. |
| Is time running out? | Track time from break to confirmation, remaining room and quote deterioration. Compare early, retest and late entries at executable times. |
| Is the option consuming the expected advantage? | Rank valid candidates by spread, depth, assumed impact, IV sensitivity and time decay. A correct index direction can still lose after costs. |
| Is the same evidence counted three times? | Compare ORB with raw OI, GEX and a score stripped of GEX. Add order-flow evidence last. Avoid treating price-derived Greeks as independent confirmations. |
| Are two indices genuinely confirming? | Align NIFTY, BANKNIFTY, relevant heavyweights and India VIX by availability. Check shared constituents and missing peers. Treat rotation as a hypothesis. |
| Does the filter help more than it harms? | Replay blocked and missed opportunities with the same latency and cost rules. Separate sound risk exclusions from over-filtering. |
| What about sizing and holding? | Compare fixed paper risk and standardized fractional variants before any score sizing. Separate exit on failure, time stop, 15:00 flat and close. Test expiry pinning, volatility strategies, vanna/charm drift, exhaustion and news windows in separate cohorts. |

## Build order and release tests

**No build** keeps the paused comparison as a reference. **Smallest useful test** reuses one single-expiry fixture and tests parity. **Recommended hybrid** adds a second expiry and aligned spot, futures and CE/PE timelines because that is where parity alone fails.

1. **On Phase 3 resumption, prove identity and time.** Create one synthetic regular session covering at least 09:15–10:45 IST with both directions, two actual master-defined expiries and explicit timestamps. Keep chain, spot, futures and premium prices economically consistent. Include a wrong underlying at the correct time, late OI, missing ATM, stale quotes, a reset, a contract switch and a missing opening bar. Each must produce the expected state. A separate revision fixture changes lot and tick. No original recorder needed.
2. **G1/G2 offline, before screen work.** Export one immutable snapshot at each decision time containing available-at, raw source IDs, master/calendar, expiry set, model and units, coverage, dropped rows, net/gross, roots, walls, ORB, EM and reason codes. Verify per-leg parity, sum of expiries, zero or multiple roots, the near-expiry counterexample and no-lookahead. Replay twice and compare exact IDs and numerical tolerances. Changing tomorrow’s rows must leave today’s outputs unchanged.
3. **Phase 4 evidence, independently.** Qualify book OFI, trade classification, replenishment and absorption. Preserve separate confirmed and estimated lanes. Keep the GEX display descriptive until that evidence is usable. “Phase 4.5” is an optional planning label.
4. **G3/G4, Phase 5 Stage 3.** Start in the original chart with a synchronized profile and a read-only reason panel. Add Session and Board only after axis and time tests. Cache by underlying, expiry set, availability time, revision, units and model. Share immutable outputs. Reprice all affected legs on spot/time changes, reuse static metadata, run sweeps off the render thread and drop superseded displays without dropping input events. Benchmark equal inputs with and without GEX across separate chart instances. Measure latency, CPU, GPU, memory, missed frames and stale output.
5. **G5/G6, Phase 5 Stage 4.** Record WAIT, WATCH CE/PE, CAUTION, BLOCKED, CE/PE PAPER and INVALIDATED transitions with reasons. Compare A ORB, B + flow, C ORB + OI, D ORB + GEX, E ORB + GEX + flow, F E + execution screens, G reversed signs and H unsigned concentration. Also compare E to ORB + raw OI + flow. Apply the same executable fill model to every arm. Use identical dates and opportunity IDs, chronological holdouts, day-level uncertainty, drawdown, adverse/favorable excursion, false breaks, fill rate, cost-adjusted expectancy, missed opportunities and expiry splits. Freeze thresholds before evaluation.
6. **Production qualification stays separate.** Twenty sessions or 100 observations can expose instrumentation bugs. They do not establish an edge. Retain directional GEX only if it adds robust unseen-session value over simpler controls after costs. If unsigned concentrations perform equally well, keep the simpler view. If neither helps, keep GEX as an optional research layer.

**தமிழில் சுருக்கம்.** ஒரே நேரம் இருந்தால் மட்டும் இரண்டு தரவுகளும் ஒரே சந்தையைக் குறிக்காது. முதலில் NIFTY விலை, அதனுடன் தொடர்புடைய futures, CE/PE விலைகள், OI ஆகியவற்றை ஒரே நேரவரிசையில் சரிபார்க்க வேண்டும். 09:30க்கு முதல் 15 நிமிட வரம்பு தெரியும். அதற்குப் பிறகான முதல் 5 நிமிட மெழுகுவர்த்தி 09:35க்குத்தான் முடியும். கணக்கில் கிடைக்கும் 2.18 என்பது குறியீட்டின் புள்ளி விகிதம். அது ஆப்ஷன் லாப விகிதம் அல்ல. தரவு சரியில்லையெனில் காரணத்தைக் காட்டி வழிகாட்டலை நிறுத்த வேண்டும்.
