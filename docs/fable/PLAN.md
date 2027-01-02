# OPTIONS integration plan

## 2027-01-02 | Documentation checkpoint

[Start](../../../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/START-HERE.md) · [Files](../../FILEINDEX.md) · [Gaps](../../FINISHED-AND-REMAINING.md) · [Recovery](../../GEX-OFFLINE.md) · [ORB](../../../../../../2026-12-13/continue-my-existing-trade-vision-project/work/trade-vision-integration/docs/fable/CONTEXT.md) · [Trace](../../../../../../2026-12-27/re/outputs/GEX-Requirement-Trace.csv) · [Receipts](../../../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Project-audit.zip)

**Scope** OPTIONS main 6638834 and separate Trade Vision main ccad834a with local changes. Current means last checked source. Runtime claims carry their own date.

~~~text
Trade Vision selection → passive chart reader → 18108 → One Chart iframe in 63863
Independent provider, when authorized
  dated master + verified market window + units → resolveRelated
  /p0f/market + /p0f/optionchain → DatedRelay → ChartPublisher
  approved cash publication → current.gex → read_cash → native chart
  independent commodity publication → current.mcx → OptionHub
63863 synthetic replay → offline studies only
~~~

| ID | Decision | Reason | Acceptance still due |
|---|---|---|---|
| A1 | One owner per selection. Bind venue, ID, expiry, side, tick, lot, epoch and time. | Same symbol can trade on two venues. | Real changes across spot, futures and options without stale carryover. |
| A2 | Reuse ORB parsing with a separate publisher. | Existing selection switch calls feed.stop and feed.start. | Prove dedicated capacity and isolation first. |
| A3 | Keep the original chart and separate research replay. | SYNTHX cannot validate SBIN or GOLD. | Fresh matching views over a full session. |
| A4 | Keep candidate, published assets and Git revision separate. | Source and deployed bytes differ. | Match manifest, rendered values and provenance per release. |
| A5 | Preserve historical files. Add one index and versioned receipts. | A rewrite loses original claims. A list alone loses evidence. | Recheck changed hashes, dependency paths and gaps. |

| Milestone | Evidence | Result |
|---|---|---|
| M1 | d8ee6e9 → bb6835d → 6638834 | Local Git history. Final tree 9afffcb0a78550ab1f2f76ca679a090cdbe5f420. |
| M2 | Toolbar + Expiry board | Historical static release. Replay keeps its own tabs. |
| M3 | Cash catalog + offset cancellation | Offline evidence. Activation blocked. |
| M4 | Documentation recovery | Trace sources compared line by line. Structural receipts and individual function states in audit ZIP. |
| M5 | Next validation | Review provider boundaries first. Separate approval for any live, publishing or process action. |

Rollback reference only. Compare source to parent bb6835d. Preserve dirty trees and untracked files. Never reset automatically. A Git rollback cannot restore a running host. See Recovery for the separate asset backup.

---

Earlier entries below retain their original dates and evidence limits. Use the checkpoint above for current status.


## P0 offline recheck · 30 December 2026 IST · partial

Base d8ee6e9 matched public main. Both static entries remained index-FNDTHvqo.js. Fresh index-CAzQ1His.js matched all 78 files of the isolated candidate. No runtime change. See the local P0-offline-evidence.zip in the 2026-12-30 continuation outputs.

1. Retain the existing nearest strike guard. Captured CRUDEOIL 7216/7217 reproduced 3250 on the old assets. New direct and embedded playback selected 7200 for quotes only. Explicit 7250 and stale hiding passed. Replacing the engine adds drift. Static publication needs separate approval and backups.
2. Keep relay checks in place. In memory the active GOLD fixture rejected other symbols, old generation, duplicate IDs, wrong expiry and cooldown. A valid mock returned 5/4/3 levels. The saved 502 lost its exact reason. No relay restart or inference of provider failure.
3. Preserve paired IV. Three GOLD snapshots independently matched. Two strict front intervals incomplete. The experimental 41.31 and 45.39 remain outside guidance. All 81 fixed-input scenario points agreed within 0.005 reported units.
4. Keep quantity, actual charges, fills and four unsupported native gates unverified. Reuse Check records only with approved independent records.
5. Replay health remains 404 on 63863. Empty and ready in-memory tests gave 503 and sequence 13 with 13 matching frame hashes. Activation requires a separate launcher decision.
6. Screenshot study only. Preserve the chart, right liquidity profile and independent axes. Consider optional signed profile placement, separate net extrema and frozen-input price scenarios after approval. No application layout change.

Verification included four TS projects, isolated Vite with a large chunk warning, Python host fixtures and 95 focused tests with local sockets enabled. No sustained live, hardware or profitability qualification.

## Option depth and contract verification · 30 Dec 2026 IST
Preserve the passive chart and active ORB connection. Check depth errors at the relay and chart independently, then test dated cash scenarios, evidence checks and browser behavior. Back up both static sites and transfer only the 18108 reader after isolated tests. Limit live verification to the approved GOLD, SILVER and CRUDEOIL reads. Require actual quantities and matching units before enabling cash slippage.

### Published and candidate evidence

The approved handover saved 1,200 earlier chart samples, 1,500 bars and one archive in work/p0f8/p0bridge-handover.json. Only passive chart 18108 changed process. The new epoch refilled to 1,200 samples. There is no continuity claim across restart. Both sites served index-FNDTHvqo.js and all 50 assets matched. The original recorder, 8771 relay and subscriptions were excluded.

- **Online GOLD** · 22:07–22:08 IST. Three updates over 62 seconds, 74 sampled frames, two expiries with 450 legs each, zero observed JS errors. Front-expiry modeled net, gross, fitted price, both walls, Zero Gamma and Max Pain matched separate numerical checks on each update. EM matched when available. The 123000 pair on the middle update was incompatible with the fitted price. Both adjacent strict front intervals remain incomplete. Next expiry displayed 34.74 on the third sample. See p0bridge-online.log and p0bridge-independent.log.
- **Depth blocked** · POST /orb-option-depth reached the new handler. GOLD returned 502. SILVER and CRUDEOIL chains and underlying quotes were read once each through the relay. Both option batches were refused. No live size, synchronized option trade clocks, walk cost, absorption or fill claims. The relay returns a string error field. The local source parser now recognizes it in isolated checks. Confirm the exact rejection and safely isolate the relay lifecycle before any activation. Never restart the shared feed to change an error message.
- **Candidate only** · index-CAzQ1His.js. In the published build, use explicit strikes when no fitted future exists. CRUDEOIL replay exposed an erroneous lowest-strike fallback. With the correction a fresh 7216/7217 book selected 7200. Ambiguous futures fits still suppress GEX. A separate two-clock midpoint comparison on captured GOLD showed 41.31 and 45.39. It cannot enable paired GEX, the strict score or paper guidance.
- **Offline** · 95 tests, type checks and isolated browser controls. A mismatched BSE cash and NSE derivative fixture was rejected. Matched NSE/BSE stocks and indices passed ten interval selection checks and disconnect tests. Ten controls also exercised on captured SILVER and CRUDEOIL using top-of-book fixtures. No online stocks or exhaustive timeframe claim. Replay health in the candidate returns 503 when empty. HTML, raw data, pinned publication and 13/13 WebSocket frames matched the running 63863 fixture. That server still lacks the route. See p0bridge-replay2-host.log and p0final-*.log.
- **Check records** · local normalized JSON up to 4 MiB. Use kind `oi` with `dhan` and `mcx` arrays, `charges` with the CLI note fields, or `fill` with its quote and fills fields. These use the existing comparisons in scripts/gex-mcx.mts and cannot adjust the live model. Standard series terms are limited to verified mappings for this date. See [MCX SILVER](https://www.mcxindia.com/products/bullion/silver) and [MCX CRUDEOIL](https://www.mcxindia.com/en/market-data/get-quote/OPTFUT/CRUDEOIL/15JAN2027/CE/7500.00). Contract economics are separate from unconfirmed OI and quantity units. Charge estimates require contract-note confirmation.

The existing GEX-Requirement-Trace.csv has 18 incremental evidence entries. Recovery is relative to the dirty pre-change snapshot in p0bridge-before.zip. The static rollback indexes are p0bridge-original-18108.html and p0bridge-original-63863.html.

## Local chart verification · 30 Dec 2026 IST

Two static chart copies updated after isolated tests and backup. All 50 assets matched at each port. 95 tests passed. Published One Chart on 63863 loaded the 18108 GOLD chart and its Depth sync, Momentum and ORB study views. The 21:12:31 option receipt matched independent net, gross, fitted future, walls, zero, pain and straddle calculations. At strike 123500 the two displayed round-trip fee estimates matched independent decimal arithmetic. The options chain carried no sizes. The running chart returned HTTP 405 on POST /orb-option-depth. The independent relay batch reads also failed. No restarts or subscriptions changed. Paper remained blocked, and one observation cannot support interval momentum. The separate 63863 health URL returned 404.

SILVER and CRUDEOIL live chain and futures quote reads were checked against the dated directory. Isolated rendering used these captures with only one quoted level per side and explicitly simulated order-count metadata. SILVER matched, CRUDEOIL held at 60.1% coverage. Neither was selected on the running chart. The dated cash policy covers the matching standard GOLD series only. The offline reconciliation commands remain separate from the chart. See work/p0f8/active3-hashes.json, active3-retest.log, active3-math.log and current-mcx.log in the 2026-12-27/re workspace.

## MCX P0.4–5 · Offline reconciliation

Use the existing chart captures only. Check final OI by day and contract on both sides across multiple sessions. Reuse the paper ladder to compare immediate and delayed weighted prices, and reconcile separate fill benchmarks and contract-note charges where evidence exists. Keep unmatched and intraday inputs out of monetary GEX and claimed execution results.

**Results** · 95 tests passed, strict typecheck passed. All 34 intraday copies came from 30 Dec 2026. Four previous put OI counts agreed throughout. No matching final sessions, redacted fills or broker note in approved evidence. GEX remains per reported count. Compare [Dhan pricing](https://dhan.co/pricing/) with [Dhan commodity guidance](https://dhan.co/blog/commodity-trading/what-exactly-does-a-commodity-trader-do/) before applying a futures cap. A dated tariff may supply brokerageCapPpm for the lower of flat and percentage fees. No futures cap is inferred.

Run `node --experimental-transform-types scripts/gex-mcx.mts --depth frames.json 5 2000 1500` from the checkout for each captured file. This checks both directions at five reported units after 2 s, using only observations received by that instant. Reject stale books, gaps above 1.5 s, epoch changes and windows without a newer observation. Eight independent files contain 827 frames. 641 usable comparisons agreed with the separate calculation and 186 were unavailable. Mean signed costs versus the original touch were +2.20 points buy and +3.52 sell. These overlapping observations are simulated prices, with no execution or monetary claim. Evidence and reproducible calculation in work/p0f8/match-depth.json and match-check.py.

Other local modes consume normalized JSON only. `--oi` compares two final row arrays with distinct source identifiers, an exact contract key, exchange lots and paired nonzero CE and PE on two or more dates. `--fill` compares one complete order with its benchmark book before the decision. `--charges` compares supplied Dhan note totals in paise with an explicit dated single buy and sell tariff. See scripts/gex-mcx.mts for fields. No source authentication, PDF extraction, daily charge allocation or broker access. No live decision gate uses these checks.

## MCX P0.3–5 · Depth and cash evidence

Reuse the native depth and paper views. Check the actual chart and current provider capabilities first. Preserve every supplied level, distinguish a full provider feed from an independent 20-level input and never extrapolate a five-row ladder. Compare previous OI with dated exchange rows. Price one-lot premium and estimated fees separately from assumptions on open interest and book sizes. Scope reference inputs by contract and date. Reject stale or mismatched evidence and never unlock a decision from a fee estimate.

**Verification checkpoint** · Changes isolated. No service changes or publication. The ORB frontend selects five for MCX. Trade Vision dhan_service.py, dhan_feed.py and dhan_socket.cjs reject 20/200 for MCX, consistent with [Dhan FullDepth](https://github.com/dhan-oss/dhanhq-skills/blob/main/skills/dhanhq/references/live-feed.md). The actual ORB decoder assembled synthetic NSE F&O 200×200 and 23×200. The mapper preserved 5/20/200 and sparse supplied books. The running chart provided 67 GOLD futures observations, all five bids and five asks. Three chain requests returned 200, two bodies captured and the third lost on browser close. Neither copy included top sizes. One parity fit matched the independent calculation and one was ambiguous. No observed options execution or continuity claim.

Standard GOLD reference for 30 Dec 2026, option 31 Dec and future 5 Feb 2027 only. [Exchange quotation](https://www.mcxindia.com/en/market-data/get-quote/OPTFUT/GOLD/31DEC2026/PE/118000.00) gives 1,000 g divided by 10 g. Previous OI matched four put strikes in both copies. Current OI and displayed sizes remain unverified. The chart preserves GEX per reported count. Estimate one buy at ask and one sale at bid using [Dhan rates](https://dhan.co/pricing/) and [MCX rates cross-check](https://zerodha.com/charges/). Includes brokerage, exchange fees, SEBI, GST, buy stamp and sell CTT. No implied fill, delivery or exercise. Only walk displayed depth when sourced units and current matched books support it.

Eight independent fee comparisons passed. Isolated browser replay used captured quotes and simulated ladders. 92 GEX and liquidity tests passed. See GEX-Requirement-Trace.csv and work/p0f8/c345-* in the 2026-12-27/re workspace for evidence, hashes and recovery.

## P0.3 · Selected commodity option depth

The existing native MCX tab reads a chain. A chain cannot supply a full ladder. Reuse the Trade Vision context quote transport for one explicitly requested batch of the active future and exact selected CE and PE. Bind the request to the validated chain, generation and master. Check book ticks, sizes, ordering, individual trade times and freshness before display. Keep it separate from the paper gate, with no new subscriptions or automatic broker requests. Test the relay, host and browser in isolation before any activation.

### P0.3 verification · source and isolated runtime only

The previous Full packet route was separate from the native chain tab. The chart now requests a single explicitly selected snapshot via /orb-option-depth. The existing Trade Vision context handler uses /marketfeed/quote for exactly three master-verified IDs. A generation change, wrong pair, stale chain or invalid ladder prevents use. The UI shows an independent last trade for each leg, interprets supported time strings as IST and separates the common receipt. Changing selection, suspending the chart or exceeding 15 seconds clears the snapshot. No scheduled polling or trade authorization was added.

Evidence in work/p0f8 under 2026-12-27/re. The initial missing interfaces failed in p03-red-*. The final p03-regress, p03-final-py, p03-final-host, p03-final-type, p03-build and p03-browser checks passed. A sandboxed in-process host check stalled and was stopped. The isolated rerun passed. Vite warned about bundle size. The three-book browser example combined a previously captured GOLD chain with simulated quotes. Actual MCX quote timestamps, timezone, entitlements and depth remain unverified. Deployment is pending an isolated relay lifecycle and separate authorization. No host, feed or subscription was changed.

## Dhan activation and paper evidence · P0.1–P0.7

Keep the existing adapter, chart and paper engine. Activation depends on a process isolated from the recording feed. Check the running chart read-only for option size fields. Exercise per-contract last trade clocks, standard books and eligible deep books with offline packets. Gate currency conversion on an identified unit source, and use a dated explicit fee schedule and visible quantities for paper estimates. Reject unsupported depth, crossed clocks, inferred executions and repeated historical evidence. Verify the build and record separate live, replay and simulated boundaries.

### 2026-12-30 verification · PARTIAL

- P0.1–2. No relay restart. Trade Vision shutdown stops its feed. Running chart 18108 delivered three GOLD chain responses in 60.9 seconds. Across 1,350 call and 1,350 put rows there were no bid/ask quantity fields. Upstream delivery and activation remain unresolved. No recorder, subscription or account changes.
- P0.3–4. In the isolated relay, validate segment capability before subscription and decoding. Associate full-packet clocks with matching legs and verify the depth against ticks, receipt and chain touch. Reject unsupported deep feeds. Expose per-leg times and published sizes in relay-copy audit. Existing chart OI stays unscaled pending provider proof. Contract-to-quotation conversions tested with two declared policies.
- P0.5–7. Optional execution tariff is supplied as dated inputs in paise and parts per million. Estimate ordinary intraday premium order fees, immediate unwind and visible ladder impact. Keep the stricter touch requirement for the decision gate. No broker reconciliation or fill claim. Reset estimated flow across discontinuities. Require distinct snapshots for decision evidence while allowing file-level hashes for general studies.
- Final offline checks. TypeScript, isolated Vite build and 90/90 GEX and liquidity checks passed. An earlier regression overrestricted archive hashes. Corrected the scope and reran. The production bundle size warning remains. Isolated browser replays showed 38.83 in the earlier sample and incomplete Dec 31 Momentum in the latest sample due to the 123500 pair missing a common IV fit. Jan 29 showed 34.54. GOLD live chart observations predate these edits. No asset publication or service change.
- Evidence is in the existing 2026-12-27/re/work/p0f8 priority-* files and 17 feature entries of outputs/GEX-Requirement-Trace.csv. Keep live execution and sustained reliability unqualified.

## Dhan quote and Momentum evidence review

Trace the documented Dhan fields through the existing relay and OPTIONS. Test raw and missing quote sizes independently, and distinguish a prior quote conflict from a missing current Greek. Leave execution gated. Verify the source against fixtures and captured GOLD. Check the running chart separately without restarting services or changing subscriptions.

### Dhan fields · 30 December 2026 IST

- The [official chain example](https://github.com/dhan-oss/dhanhq-skills/blob/main/skills/dhanhq/references/option-chain.md) includes bid and ask sizes. Trade Vision dropped both at _option_rows. Preserve each safe integer separately with no lot conversion. Depth sync labels them as reported sizes. Missing, observed zero and positive values remain distinct. They never satisfy the execution gate.
- The earlier 125000 pair implied 123263.5–123278.5 versus 123262 fitted. The next interval changed by 27 calls and one put. Momentum now names the prior or current leg behind missing Greeks and withholds the score. An isolated replay of two later receipts returned 38.83 using CE 158 and PE 701. The score remains experimental.
- Offline source checks passed for 22 Python data tests, 79 GEX tests, type checking, India build and isolated Chromium. The size test used captured GOLD with deliberately artificial size fields. The live 18108 check retained the previously published index-DIgV9awq.js and running relay. Three matched GOLD chains over 61 seconds had 2700 rows, no size fields, 71 chart frames and 72 blocked guide samples. The updated source is unpublished. Never restart a shared service to activate it without separately proving isolation and obtaining approval.
- The [MCX GOLD option](https://www.mcxindia.com/docs/default-source/options/gold-option-december-2026-contract-onwards.pdf) and [GOLD future](https://www.mcxindia.com/docs/default-source/about-us/gold-february-2027-contract-onwards.pdf) specifications establish 100 quote units per standard contract. Retain normalized GEX until feed OI units are verified. Last trade time is insufficient to synchronize OI and book quotes. No confirmed aggressor tape, all-in charges, executable quantity or sustained performance evidence.
- Updated 13 existing requirement rows. Recovery and evidence use fields-* under 2026-12-27/re/work/p0f8.

## GOLD continuity and evidence review

Scope covers the existing white chart and its linked studies. Reproduce the failed-fit cache boundary, missing volume coupling and timing issues using prior GOLD responses plus targeted negative tests. Keep the validated single forward model, without picking an arbitrary winner when quote support ties. Preserve valid observations, store explicit breaks and suppress comparisons through them. Keep unrelated analytics available when optional inputs are missing. Verify the original UI, reconnect guard, refresh and blocked state before the approved asset-only update. Then measure GOLD online via ordinary read-only refresh and update feature rows in the existing trace.

### GOLD continuity results · 30 December 2026 IST · index-DIgV9awq.js

- Missing volume previously rejected valid OI and quotes. The chart now withholds dependent interval flow and momentum while retaining the independently fitted exposure. Malformed counters still fail. Nine targeted tests and all 79 GEX cases passed. Type checks and the India build passed with a bundle size warning.
- A failed paired fit previously changed the cache identity. The original browser replay lost the gap. The same captured sequence now holds and recovers, preserving two valid samples separated by a checksummed break through reload. A second run removed one volume field. The 5s view showed two net bars with no change in OI, velocity or delta proxy plotted across the gap. Linked GOLD study and isolated NSE cases passed under controlled inputs.
- Backed up the index of each local chart, then verified the served entry on 18108 and 63863. New index SHA-256 306a053f55e6b2d236c43ddd666b2be19942d60277b8b70364b6efb6c9d1c399. No restart.
- Original 18108 online, GOLD 559933, 16:45–16:47 IST. Five HTTP 200 reads over 121.8 seconds. The first and third had unresolved ties at 51/53. Reads 2 and 4 each had a unique winner under the existing three-tightest rule. Read 5 had a single maximum. The independent interval enumeration, Black-76 calculation, walls, Max Pain, expected move and zero crossing matched the three displayed front-expiry snapshots. Twenty modeled premium changes agreed on reads 2 and 4.
- All 123 guide samples blocked. Individual exchange clocks, OI units and cash multiplier, execution sizes, classified tape, fees, slippage and historical validation remain unresolved. The screenshot shows two gaps. The 127 frames and zero observed page exceptions do not establish continuous exchange coverage or sustained reliability.
- After publication the served 63863 wrapper and 18108 chart passed the three linked studies with captured input. December momentum stayed incomplete when replaying the separate 16:45–16:47 online window. Its last interval lacked Greeks for 28 changed volume units. January had five modeled fits in source replay. Neither observation establishes live trading suitability.
- See the 34 updated rows of the existing GEX-Requirement-Trace.csv in 2026-12-27/re/outputs and fitguard evidence under 2026-12-27/re/work/p0f8. Recovery uses fitguard-before.zip, the two index backups and fitguard-recovery.patch. No general acceptance upgrade.

## White chart evidence review · 30 December 2026 IST

Measure the existing GOLD page at normal refresh cadence with automatic reconnect off. Check the current book and each dated pair against the visible guide, distinguish observation time from exchange time, and reproduce false positives. Keep uncertain fits, unavailable execution proofs and stale signals blocked. Test corrections against the captured window before updating the two approved local chart copies. Record individual results and limitations in the existing GEX-Requirement-Trace.csv.

### White chart results · index-B6nC_BGa.js

- Original 18108 browser window, 16:17–16:21 IST. Ten /orb-mcx successes, 260 sampled futures frames and 7 usable front-expiry snapshots. Three responses had tied candidate fits. The guide showed an options pass even when the selected 123500 pair lacked fitted IV at 94.38% aggregate OI coverage. A separate boundary test reproduced admission of a future book.
- Fixed quoteReadiness, nativeSnapshot and guideLocation in src/app/gex-native.ts. Check both selected spreads, fit and OI. Test room at the close and latest mark. Preserve the blocked explanation on a quiet tape, withholding premium scenarios. Report tied support from backend/gex-mcx.ts. Continue to block unsupported evidence.
- Before publishing, all 79 GEX tests, strict type checks, the India build, isolated NSE and linked GOLD browser checks passed. Replayed the original failure against the corrected page including both missing IVs, book-only, tie, valid pair and disconnect. Asset backups and manifest under work/p0f8 relative to the 2026-12-27/re workspace. No service restarts.
- Online repeat 16:26–16:28 IST. Five /orb-mcx successes, 122 sampled frames, four front-expiry fits. Fourth tied at 51/53. Fifth recovered. Zero page errors. Independent Python bisection and repricing matched net, gross, walls, roots, pain, ATM move and fitted future across those four samples, plus 40 ask-relative premium scenarios (15 minutes forward, IV unchanged). All 124 guide samples remained blocked. These are different windows with changing prices. They do not measure performance improvements.
- No per-leg exchange or OI clocks, CE/PE queue quantities, confirmed aggressor tape, monetary multiplier evidence, actual fees, exits, slippage, or unseen-session validation. No continuous availability or full-day performance sign-off. No recorder access. No open-source substitution can establish absent market observations.
- Feature trace in outputs/GEX-Requirement-Trace.csv. Preserved all 2886 IDs and source text, updated 60 feature rows (18 verified in stated scope, 20 partial, 21 blocked, one unverified). Earlier generic section evidence is retained for reference. Evidence files include gold-window-frames.json, gold-verified-frames.json, both corresponding chain captures, window-browser.log, white-check.py, verified-math.log, window-assets.json and window-recovery.patch.

## Read-only GOLD tab qualification

Verify 18108 GOLD inside the 63863 wrapper using the existing chart stream and chain only. Reconcile dated contract identity, consecutive counter differences, quoted pairs, covered OI and completed chart candles. Preserve separate clocks and do not infer depth from option prices. Keep any partial-universe score explicitly experimental and outside paper decisions.

### Results · 30 December 2026 IST

- The MCX adapter lacked interval inputs. Use consecutive validated matching series with lot one and separate ATM midpoint IVs for skew. Do not carry baselines over failure, session changes or resets. Withhold scores on changed volume outside common fits. Keep the research calculation separate from trade guidance. Require completed minutes only through the last completed five-minute boundary.
- Passed the India build, type checks, 79 GEX tests, isolated NSE and captured GOLD browser runs before publication. Both local chart copies served index-Co5o5iTY.js. No restarts.
- Live read-only check from 63863 One Chart into 18108. GOLD MCX_COMM 559933 future 2027-02-05, expiries 2026-12-31 and 2027-01-29. Three chain responses with 450 legs each per expiry, 56 futures books, 1,272 candle records and zero browser page errors. These are sampled observations on separate clocks.
- Front receipts at 15:17:01, 15:17:31 and 15:18:02. Warmup, then CE +131 and PE +400 with 44 increments blocked because the prior 125,000 pair implied a minimum 123,518 against a fitted 123,517.25. Next interval CE +147 PE +278, 55 common pairs, 99.95% minimum fitted OI. Python independent five-factor replication yielded 43.04067169224. No new volume in the second expiry for the last interval.
- At 15:18:09 the futures microprice was 123,497. Option prices came from a chain receipt 7.08 seconds earlier. Validated IDs and quotes only. No CE/PE queue sizes or per-leg timestamp evidence. ORB 123,320–123,708, midpoint 123,514. All 72 post-range rows agreed with the archived candles across three checks.
- Cumulative counters assumed. Listed lot one removes a numerical distinction between contracts and units for this sample. Cash conversion, non-unit lot feeds, continuous availability and trade direction remain unverified. No inferred fills.
- Evidence under C:/Users/sakth/Documents/Codex/2026-12-27/re/work/p0f8 includes gold-proof.py and gold-proof.log, gold-after-*.png, gold-study-assets.json, gold-study-<port>-backup.html, gold-tab-before.zip and gold-tab-recovery.patch.

## Link Momentum, Depth sync and ORB study to the active chart

Published locally after approval · index-CO5aTb2u.js · 18108 and 63863. The wrapper checks the sender and origin and requests only named views. No parent book or score is injected into the child. Replay and chart sources stay separate. The chart uses current, matching depth groups and marks insufficient ladder reach. Completed provider bars remain usable during a quiet tape. Confirmed execution and paper guidance remain blocked without evidence.

Type checks, the India build and 79 GEX tests passed. Isolated Chromium exercised the served assets on both ports. The shared synthetic history produced 49.62, 49.24 and 50.12 for the three expiries. Matched depth had 2 ms skew. Disconnect cleared the study. Captured SILVER and CRUDEOIL chains were paired with simulated depth and candles. Incomplete volume evidence withheld MCX scores. CRUDEOIL withheld GEX below the existing 80% threshold. No fresh broker data or real orders were used. See 2026-12-27/re/work/p0f8/linked-host-*.log, linked-tabs-assets.json, linked-tabs-before.zip and linked-tabs-recovery.patch. Both previous HTML entry files have separate backups.

Keep 18108 in charge of its selected instrument, expiry and clock. Send only view commands from the 63863 wrapper. Keep Replay chart studies on verified report time. Compare momentum per expiry, identify partial books, preserve stale-data blocks and test the embedded application before publishing either local asset set.

## Four-market relay check and decimal option quotes

30 December 2026 · Read-only relay directory and expiry checks left GOLD selected. SILVER returned 528 option legs and CRUDEOIL 408. At CRUDEOIL strike 7,450 the parity endpoint of 193 was rejected after subtraction lost floating-point precision. The paired MCX calculation now permits rounding error capped at one millionth of the smaller quote tick. Both legs must still reprice inside the original spreads. A one-tick mismatch remains rejected. The pre-fix test fitted 3 of 4 pairs. The fix fitted all 4.

The independent Black-76 check and isolated chart using saved chains and simulated depth agree on SILVER at 97.73% fitted OI, normalized net 3,099,835.07 and Zero Gamma 142,349.83. CRUDEOIL improved from 76 to 77 fitted pairs (85,857 of 127,581 OI, 67.30%). Suppression below 80% passed. The independent diagnostic fit for CRUDEOIL does not qualify as a publishable signal. Neither check verifies continuous synchronized live depth.

The relay listed 2,865 NSE equity entries and three RELIANCE expiries. The NSE chain path archives data and was excluded. The directory lacked BSE_EQ and IDX_I and the chart host returned 404 for the trusted publication route. NSE and BSE equity and index simulations passed in the embedded chart, each with 150 legs, 25 strikes across three expiries and stale-data suppression. Live checks still need safe, matching read-only publications. Type checks and all 76 GEX tests passed. The generic Vite build could not start the Indian replay. The isolated build using VITE_DHAN=1 passed all six browser cases. No publication, subscriptions or restarts. Evidence in 2026-12-27/re/work/p0f8 includes four-markets.log, four-math.log, four-engine-fixed.log, four-regress.log, india-*.log, four-before.zip and four-change.patch.

## Shared chart analytics and read-only GOLD check

30 December 2026 · The shared deployment on 18108 and the 63863 One Chart uses index-B3QXmqzo.js. The other replay tabs retain their own data. The Analytics button shows the native strip. Dashboard observations follow the exchange, security, session, expiry, valuation, epoch and quote deadline. A last trade is unnecessary for visible resting depth. The app withholds unsupported flow and trade guidance. Partial bands report only visible totals. The timeframe selector follows the main toolbar or a manual interval. The options window covers observed samples over 15, 30 or 60 minutes, including when grouping by a longer timeframe. IV drift is measured from the first observation in the selected window. Missing inputs remain unavailable.

A standalone pinned publication may carry a later positive ordinal. Multi-line archives still require strict numbering. Type checks, 98 targeted tests and synthetic NSE/BSE and MCX browser tests passed. Live NSE/BSE remains blocked because the chart host has no trusted cash publication at /api/v3/gex/publication. No automatic fallback to synthetic values.

The previous 18108 process timed out and held 25.7 GB private memory. The local deployment launcher work/p0f8/orbdesk-switch.py now uses one outstanding snapshot, a separate browser worker renewed after 180 observations and explicit processing acknowledgement. This host configuration lives outside the Git checkout. Switching back to plain orb20.py would bypass the worker. The original allocation source is unproven. The first live check failed. The backup captured 1,155 candles, one archive and 1,200 historical books. The new live window started under a fresh epoch. The active process resumed from the backup after a Windows socket timeout during port handover.

The repeat read-only GOLD check received 73 sampled books and three chain responses with two expiries and 225 strikes each. An independent calculation matched all three displayed front-expiry net and gross exposures, walls, Zero Gamma, Max Pain and straddle EM. Values are normalized per reported OI. Per-leg timestamps, cash conversion, aggressor evidence, order execution and continuous market availability remain unverified. A final layout-only change kept the normal candle panel compact when the last trade is stale. The served embedded view passed using mock book-only inputs. See work/p0f8/pulse-retest-chain.log, pulse-independent.log, pulse-rotation.log, panehot-assets.json, centre-panehot-host.log and pulse-changes.patch in the 2026-12-27/re workspace.

## Shared One Chart recovery

Keep one copy of the chart on 18108 for both links. Verify expiry switching, reload, disconnect and identity boundaries. Persist only time-bounded historical observations, never a live status or a decision. Reuse the existing session publication and pricing engines for compatible Indian chains. Verify chart interaction and unit boundaries with isolated feeds.

30 December 2026 · Published index-By2XEQKu.js to 18108 and 63863 after isolated tests. All 50 assets matched on each host. Keep the original backup indexes with the asset manifest in work/p0f8. The embedded chart continues to use 18108. No process restart or feed change.

- History now follows each eligible expiry across selection and reload. IndexedDB keeps recent model inputs by market, contract and session. Restore requires fresh matching data. A missing observation stays unavailable. A disconnected chart holds until recovery. The Zero Curve has its own hover region and numerical noise no longer adds direction arrows.
- Build, all four TypeScript configurations and 98 targeted tests passed. The served browser test with simulated chain and stream retained all three historical values through an expiry round trip, reload and disconnect. The browser reported no errors. See centre-recoverhost.log and recovergex-assets.json in work/p0f8.
- NSE and BSE cash fixtures passed using a simulated session publication. The host on 18108 returned 404 for GET /api/v3/gex/publication. A trusted matching session with spotKey and X-GEX-SHA256 is required. Do not substitute synthetic replay. GOLD depth was fresh at two readings, with one intervening chart HTTP timeout. Continuous live GEX remains unverified.

## GEX history across chart views (previous release)

30 December 2026 · Both local hosts serve index-yyVwKa_V.js. One chart on 63863 embeds the 18108 application directly. Keep further updates scoped to this shared view. Historical points use the last eligible sample at or before the target, within the provider deadline and less than one minute old. Tooltip rates use elapsed minutes. The 15-minute model decomposition applies price, time, IV and OI in that order. Reported MCX OI retains its own scale. This release kept history only in memory, superseded by the recovery change above.

Verification in 2026-12-27/re/work/p0f8 includes marker-tests.log (97 passed), marker-type.code, marker-build.code, centre-markerfinal.log (isolated replay), centre-nativehost.log (served One chart with simulated GOLD, missing archive guard and 15/30/60-minute history), markers-crosscheck.py (148 replay strike rows and four modeled GOLD points), markers-assets.json and both markers-PORT-old.html backups. Real broker data and universal instrument coverage remain unverified. No recorder or service restart.

Reuse the Edge painter and original pricing functions. Check 15/30/60 minute strike history independently of visible range, enforce comparable contracts and clocks, and verify labels, units and marker inspection on replay and simulated ORB before either local asset update.

## Approved amendment · 30 December 2026 IST · implemented locally

The revised request supersedes the centre-only proposal below. On raw replay at 127.0.0.1 port 63863 replace both displayed plots with the original port 18108 ORB application. Preserve research tabs, premium tape and depth, eight paper checks and historical controls. Keep the raw replay process as their data source. The ORB chart owns its independent instrument, clock, theme and tools. Its host allows only the 63863 loopback origin to frame GET /?feed=orb as an iframe. No cross-origin data bridge or shared signals. Use Full chart for the wide toolbar.

The compact redraw was discarded. A separate page would lose the combined workspace. Embedding the complete original app preserves its own controls and settings. Keep the frame mounted through replay refreshes. At market close with no matching archived depth, use validated completed provider minutes for the native chart. Never substitute depth from another instrument. Gate verification and gaps are recorded in FINISHED-AND-REMAINING.md.

### Approved follow-up · isolate ORB and replay

Keep the full independent ORB screen on One chart. A label alone leaves unrelated signals beside the ORB chart, and copying replay levels onto GOLD would mix instruments. Provide a dedicated replay selection within the same workspace, route board picks there, and reuse the existing synchronized Edge chart. Restore map layers, avoid unsupported replay host probes and share the validated paper request. Verify using the pinned replay, incorrect prices, missing evidence, manual overrides and isolated browser checks before switching only the 63863 assets.

### Local acceptance · 63863 only

The backed-up index was replaced after isolated checks. The served entry is index-YrWnjadJ.js. All 49 build assets matched over loopback. One chart now isolates the full 18108 frame. Replay chart owns premium depth, the guide and the matching synthetic underlying. Board picks set the replay expiry and strike and suppress unrelated depth. The Edge Map renders grouped extra levels. The replay host skips the unsupported health probe. Paper Plan defaults to the guide's validated comparison request and offers manual overrides. The guide and default T1 both showed 4.81 with ₹15 estimated friction at the pinned 10:20 replay time. The additional T2 scenario is separate.

All four TypeScript projects passed, along with 94 GEX tests. The isolated and served Chromium runs exercised all original tabs and Replay chart. The browser used synthetic replay with simulated ORB data, including one retained frame through tab changes. No live data qualification. Evidence in 2026-12-27/re/work/p0f8 includes centre-isofinal.log, centre-servedfix.log, tabs-servedfix-*.png, tabs-before.zip, tabs-source.patch, tabs-previous-index.html and tabs-new-hashes.json. The previous index and existing hashed assets remain available for rollback.

### Replay tab verification before the fixes

The 63863 synthetic publication with SHA-256 6b82211de97646d09da5eeef44a76d2f7f1d0e374c42080949f5be0e2a03974c opened all 13 tabs in isolated Chromium. The loopback-enabled run passed 94 GEX tests. Independent checks covered 73 snapshots, the 150 displayed contracts and 75 populated board cells in each of four modes. At 10:20 IST the paper guide used a 5-minute midpoint stop scenario with ₹15 costs. The manual planner used a 15-minute opposite-edge scenario with zero default costs. Neither represents a fill.

Open findings include Map ignoring ORB and Max pain overlays, a board selection returning to independent ORB instead of displaying the selected replay strike, and two HTTP 404 responses to the host health probe. The selection is visible in Profiles. Expected move and confirmed premium absorption lack evidence at this cursor. No live qualification. Local evidence under 2026-12-27/re/work/p0f8 includes centre-tabs.json, centre-controls.json, centre-feature.json, centre-matrix.json, tab-tests-local.log and tab-math.py with tab-math.log.

## One Chart centre replacement proposal

**Status — design proposal only.** The requested area is the upper middle of One chart in the linked replay screenshot. The user confirmed the native white chart style from port 18108 for the underlying with GEX overlays. Keep the original option premium chart below. This plan authorizes no application update or restart.

### Purpose and boundaries

Read the underlying move, locate the next strike and see how exposure changed at that time. Keep the selected option's tape and ladder on the left, its premium heatmap below and the paper checks on the right. The centre owns the underlying price scale. The lower pane owns the CE or PE premium scale. Link time and identity only. Keep existing tabs, minimize buttons, replay controls, indicators, drawings, depth, order book, flow and journal intact.

### Recommended layout

```text
Existing One chart tabs and replay controls
+----------------+-------------------------------------------+-----------------+
| Premium tape   | Underlying / IST   5m   Session   Layers  | Decision guide  |
| Premium depth  | Expiry   All strikes   Net   Fit   View   | Eight checks    |
|                | Candles + GEX history | Profile | Curve   | Risk and reason |
| DepthLens      | Shared time cursor    | aligned to price  | Invalidation    |
|                | Existing options history and data status   |                 |
+----------------+-------------------------------------------+-----------------+
Existing option premium heatmap, drawings, indicators and independent price axis
```

At the supplied 1215 × 686 viewport the centre is roughly 725 × 338 CSS pixels. Target two compact rows, a plot of at least 220 px and a single status line. Put lower-priority switches inside Layers. Keep the history strip reachable below the plot. Use the measured centre size after either side collapses. At wide widths expose layer shortcuts. At narrow widths allow one exposure rail at a time and a keyboard-accessible switch. Below 1101 px follow the existing dock reflow. Offer centre-only expansion and Escape to restore the previous geometry and focus. Avoid page-wide scrolling and clipped controls.

Use a light plotting surface, thin grid, dark numeric labels, red call wall, green put wall, amber dashed zero gamma and cyan ORB. Label every line and separate collisions. Distinguish GEX history from observed order-book liquidity in the legend. Default to readable candles with an adjustable exposure tint. Keep the profile, zero curve and candles on a single underlying price transform. Supply hover values via keyboard as well as pointer.

### Choice of implementation

| Approach | Advantage | Cost |
| --- | --- | --- |
| Keep the current HeatSession | No migration risk | The present plot and control layout remain |
| Restyle the existing combined view | Lowest implementation cost | Native pan, zoom and price-aligned overlays still need verification |
| **Reuse native chart drawing inside the existing centre** | Preserves the workspace and uses its existing clock | Requires isolated chart state and a rendering adapter |

Use the confirmed native drawing approach. Compare it with Classic under the same replay cursor and require alignment and interaction tests before changing the default. Avoid an iframe, another broker connection, a second calculation engine or copying the entire app. Keep the original combined renderer under **View → Classic**.

### Source map and data contract

- [gex-cockpit.ts](../../src/app/gex-cockpit.ts) builds the desk around line 522 and mounts the plot around lines 748–780. Branch only for the combined view. Replace the plot mount and reorganize its controls. Keep the parent, both asides, options history, cursor checks and other tabs. Preserve setModel and destroy semantics, including cancellation of a late async mount.
- [gex-edge.ts](../../src/app/gex-edge.ts) and [scripts/gex-edge.mts](../../scripts/gex-edge.mts) currently route combined and Session heat to HeatSession. Keep the original components for Classic and research tabs. Reuse the selected snapshot history, curve and marks. The current model groups spot samples into minute bars. Preserve that provenance. Do not promote sampled OHLC to provider candles or treat a constant display coverage field as measured quality.
- [gex-native.ts](../../src/app/gex-native.ts) has a module-level current model, global redraw events and a host-specific MCX loader. Separate model-driven painting from the loader. Pass an explicit per-view model and chart bounds into the reusable drawing functions. Preserve the existing white screen's entry points. Loading the centre must not request /orb-mcx or open another socket.
- [heat-pane.ts](../../src/app/panes/heat-pane.ts) and [candle-paint.ts](../../src/app/candle-paint.ts) provide native coordinate and candle drawing patterns. Reuse compatible drawing primitives, share the y transform with strike bars and keep premium book state independent. Recalculate bounds on resize, zoom and pixel-ratio changes.
- [gex-cockpit-model.ts](../../src/app/gex-cockpit-model.ts) and [dhan-source.ts](../../src/app/dhan-source.ts) retain cursor authority. The original Edge hit test assumes fixed margins. Use the new plot's actual coordinate bounds for inverse time lookup. A click on the strike rail selects a strike. A click on the curve inspects a hypothetical price. Neither seeks replay.
- [gex-edge.css](../../src/app/gex-edge.css) scopes layout and theme changes to the combined centre. Preserve the current side-width preferences. Leave [gex-session.ts](../../backend/gex-session.ts), [gex.ts](../../backend/gex.ts) and [gex-mcx.ts](../../backend/gex-mcx.ts) authoritative for instrument resolution and quantitative outputs.

### Trading screen behaviour

1. Resolve the underlying from the linked contract and dated master. Display the basis as spot, index or identified future. Keep MCX futures distinct from spot. Reject unlinked symbols, expiries or epochs. Never feed option premium prices into the underlying axis.
2. Use the verified replay cursor. Read the latest eligible observation at or before that time. Hover previews a timestamp without changing paper decisions. Click to seek, pause to freeze and Latest to resume. Independent research stays clearly labelled. No future data on backward seeks.
3. Preserve 1/3/5/15/30/60-minute candles, 30/60-minute and session ranges, expiry and strike selection, Fit day and All strikes. Preserve Net, Call, Put, Unsigned, OI and existing exploratory volume semantics. Label OI-only versus experimental series. In unsigned mode suppress signed interpretations and flip signals.
4. Offer individual toggles for exposure history, walls, zero gamma, zero curve, ORB, expected move and max pain. Show all valid crossings in details, nearest on the plot, and no crossing when appropriate. Keep expiry-specific pain separate. Include 15/30/60-minute profile markers only for eligible historical observations. Never invent missing candles, quote pairs, volume or history.
5. Show source, timestamp, age, coverage, units and sign assumption. If evidence is stale, missing or mismatched, respect the existing block and hold rules. Clear the prior model on identity changes. Keep synthetic examples clearly identified and preserve every paper gate. No order controls.

### Delivery and acceptance after approval

| Stage | Deliverable | Pass condition |
| --- | --- | --- |
| 1. Baseline | Capture Classic, the white reference and proposed centre at the same size | Compare layout separately from prices. Use identical linked fixtures for numerical comparisons. Record existing controls and cursor behaviour. |
| 2. Isolation | Add an opt-in Native / Classic switch for One chart only | Switching retains time, selected strike, expiry and side widths. One renderer remains mounted. No extra feed traffic. |
| 3. Plot | Add candles, overlays, profile, curve, legends and controls | Price-to-strike alignment within one CSS pixel through pan, zoom, resize and rail collapse. Compare raw values to the same backend snapshot before display rounding. |
| 4. Link | Connect selection, replay and evidence states | Verify expiry-board selection, paused and backward seeks, repeated timestamps, missing data, rollover and invalid joins. No future values, stale paper setups or premium-axis contamination. |
| 5. Regression | Run the existing typechecks and focused GEX suites, then exercise the original app in an isolated browser | Test 1215 × 686 and 1536 × 686, narrow layouts, two pixel ratios, keyboard controls and repeated view changes. Include 25+ strikes, three expiries, CE/PE, futures, sparse depth, no crossing and multiple crossings. Confirm no lost analytical events or growing listener counts. |
| 6. Review | Present matched screenshots and numerical differences | Keep Classic available. Change the default only after review. A chart-host update or restart needs fresh approval. |

If the native view fails, switch back to Classic using the same snapshot and cursor. Report the renderer error separately from data-quality failures. No reset of the market connection, storage or recorder is required.

## GOLD continuity checks - 29 December 2026 IST

Keep the original white chart and the passive reader. A larger timeout cannot correct torn ladders. Recover the anchored suffix, validate each receipt and quarantine ambiguous transitions. Only coherent terminal depth can survive a torn receipt. Mark a missing terminal book at the next valid boundary. Keep the chart window bounded to min(1200, floor(120000 / depth)) books. Reset on changed identity or epoch. Do not merge the old process window into the new session.

A single tight spread could veto the chain. Use the largest simultaneous overlap of the paired quote intervals by strike, requiring a majority and at least three. Only unique agreement with the three tightest pairs breaks ties. Reprice both legs, retain all OI in the denominator and keep the two-sided 80% gate. For a failed fit, freeze the same selection for at most five minutes with HELD and block guidance. Ambiguous executions, forced exits and absent quotes stay unavailable. Verification and limits are recorded at the top of FINISHED-AND-REMAINING.md.

## Indian white chart · liquidity verification and recovery

Retain the upstream renderer and use the Indian source for sampled depth, classified evidence where available and separate estimates. Recover only attributable buffered observations. Keep gaps visible and do not use a price or OI change as proof of liquidation. Verify an OI stress overlay, absorption evidence, volume precision, native chart widths and replay in isolation before updating only port 18108. Preserve the recorder and subscriptions.

### Verification update · 29 December 2026 IST

The chart host checks the previous rolling tick suffix against the cursor displacement and validates each intervening depth snapshot before admitting a batch. A mismatch preserves the gap. Browser recovery accepts a contiguous, same-contract suffix only. Missing market identity no longer reserves a GEX column. The original absorption renderer now receives estimated held-touch observations and the Indian heatmap shows OI stress separately. Upstream reference is LiquidityMapperFast 04e38f6 (MIT). Evidence in the local work/p0f8 directory includes india-verified.log, india-verified-host.log, india-sim.log, india-actual.log, india-assets.json and india-old-index.html. Live GOLD had two gap flags within 81 books. No full continuity or forced-liquidation claim. At 23:26:26 IST the chart had 246 GOLD books and three gaps. Two MCX reads returned 200 but the paired-quote and OI coverage gate withheld GEX.

## One chart side panels · 29 December 2026

The premium tape and depth panel and decision guide each have a minimize button and a restore tab. The chart uses the freed width. Browser preferences persist independently. Synthetic linked replay in Chromium verified both sides, keyboard restore, switching views, unchanged cursor and eight unchanged paper checks at 1215 and 1536 px. This is a local build.

## P0F · MCX paired quote verification · 29 December 2026 IST · PARTIAL

Use separate paired and provider views inside the original MCX pane. Retain the provider fields and the quote-derived reference for comparison. Require crossing and spread checks, repeatable replay and isolated evidence. Read-only GOLD sampling and replay passed in an isolated build. Publication, exchange-time synchronization, genuine classified trade data, cost and fill provenance remain open. See GEX-OFFLINE.md for the data contract and FINISHED-AND-REMAINING.md for numerical evidence.

## P0F · MCX matched chains · 29 December 2026 IST · PARTIAL

Reuse the existing ORB bridge, MCX validator, Black-76 engine and Edge views. The prior generic option request failed for commodities. Keep reads manual and per-expiry until synchronized leg and OI timestamps, classified executions and verified costs are available. No second broker connection. Reject changed generation, instrument, stream, cursor regression, stale feed and incomplete identity. See GEX-OFFLINE.md and FINISHED-AND-REMAINING.md for acceptance boundaries. The isolated browser read succeeded. Subsequent presentation and stress guards were verified by replay of the same capture.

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

## Controlled ORB market-data check · 29 December 2026 IST · PARTIAL

Read-only snapshots from the user's existing ORB market bridge reached the original India chart in isolated Chromium. Only the sampled MCX GOLD future 559933, expiry 2027-02-05, five levels, was verified. This supersedes the offline-only status for that path alone. No new broker session, subscription changes, recorder operations, orders, installs or deployment.

- VERIFIED — Four accepted live snapshots in the final run. Independent bid/ask math agreed on spread, imbalance and microprice. The first 15 completed provider minutes gave 125022 to 125449. Three cursor jumps were marked as gaps. No continuous tape claim. Simulated disconnect in the isolated buffer held the guide. It recovered on the first accepted book. Five saved windows from an earlier sample matched in historical ONE-CHART.
- FAILED — The local expiries action returned HTTP 400 (Select an available MCX future) even though directory search matched the current ID. The bridge report does not establish an exchange or broker rejection. No substitution of another expiry or security.
- PENDING — Matching chain, CE/PE, basis, live GEX and Greeks, classified trades, absorption, fees, slippage, live premium risk, entitlement, rollover and provider reconnect. Decisions remained BLOCKED. Long-run memory, event completeness and physical GPU qualification remain open.
- Build and typecheck passed. 84 GEX tests passed in the full local rerun. Python ORB tests passed at 5/20/200 levels with invalid inputs, duplicate handling, clock and reset checks. No production readiness claim.

### White ORB map with optional exposure

- The GEX button beside the candle interval toggles an in-place strip and two price-aligned columns. The original heatmap, book profile and separate research view remain available. Fit GEX adjusts only the vertical viewport. Recenter restores candle framing.
- The MCX futures path uses the existing paired Black-76 engine. It checks future ID, symbol, segment, maturity, quote receipt and book times. Signed exposure assumes CE positive and PE negative. The zero curve stays signed in all profile modes. EM is the paired ATM quote midpoint sum to expiry. The last hour of observed strike profiles supplies optional historical markers. No backfill of unobserved intervals.
- Offline browser check passed at 1215 × 686 and 1536 × 820 with a saved GOLD chain and simulated book. Two expiries, 225 strikes each, four exposure modes, strike choice, fit, disconnect and missing endpoint were checked. The GEX suite passed 87 tests. No continuous live, non-MCX or full hour qualification.
- The approved chart asset update on 18108 was verified by HTML and JavaScript retrieval. Its older host lacks the read-only POST /orb-mcx handler present in the release source. Live publication remains pending. Keep the host and recorder unchanged.

### Main white chart integration, approved 1C through 10C

1. Validate the read-only relay independently using the existing MCX and normalization code. Isolate the chart from the recorder, subscriptions and account actions. Check paired quotes, freshness and mismatch handling before local activation.
2. Keep existing Depth, Flow by, Tape and Order Book components intact. Add theme, heat blending, zoom, exposure detail, historical paths, premium comparisons and optional paper/research controls to the native map.
3. Check the compiled application with saved and simulated inputs, then verify the local chart under observed conditions. Keep missing order flow, costs, risk and historical evidence blocked.

#### White chart live check · 29 December 2026 IST

- Supersedes the older missing-handler note above. Local chart 18108 uses backend/orb20.py in map-only mode and ../LiquidityMapperFast/dist-book. The existing local ORB bridge supplies sampled futures data and the read-only /orb-mcx option map. The handover kept an already published archive listing in memory. A new map-only process skips archive discovery. Restart requires separate approval.
- src/app/dhan-source.ts provides the book clock. src/app/gex-native.ts reuses the paired MCX calculations and existing research views. src/app/panes/heat-pane.ts anchors the profile, curve and levels to the original price scale. A transient hold hides the map until book identity and freshness match again. Disconnect or clock changes invalidate the prior context.
- Original Depth, Flow by, Tape and Order Book remain in place. Compiled browser controls checked at 1215 × 686 and 1536 × 820 with saved and simulated data, including stale recovery, disconnect and unavailable route. Type checks, build, ORB normalization and 87 GEX tests passed.
- Evidence under 2026-12-27/re/work/p0f8 includes recover-live.log, recover-live-1.png, recover-live-guide.png, recover-check.mts, main-independent.py and recover-assets.json. Served index SHA-256 e76bb8c26fb1cde0c09c3dfa096b3f5cfbf7b4599eaaf53a104e735c36bb1c4c. Recovery patch recover-hardening.patch includes prior pending changes against HEAD.

#### White chart continuity · 29 December 2026

The saved two-expiry fixture reproduced empty expiry and strike fields on a stale trade. Preserve the last matched snapshot as visibly held history during temporary feed interruptions. Stage a newer chain until the same contract book catches up. Block guidance while held, suppress duplicate heartbeats and clear on identity or stream loss. Check cold start, delayed receipts, refresh failure, recovery, controls and live read-only samples. Raising freshness limits would mask missing data.

- Supersedes the previous transient hold behavior. The native exposure view now keeps a bounded historical picture with an amber receipt time for up to five minutes after a matched publication. The decision view blocks while held. The live book threshold remains 15 seconds and chain receipts remain limited to 60 seconds. The pending slot admits a newer chain only after the book reaches its timestamp. The host and original panel implementations were unchanged.
- Reproduced empty expiry and strike on the old build. Compiled browser regression covered changed OI ahead of the book, identical heartbeat, stale recovery, HTTP 429 retry, expiry switch with strike preservation, disconnect and missing endpoint. The India build, four strict TypeScript projects and all 87 GEX tests passed including isolated loopback. The 18108 browser session showed a real hold and recovery between two publications. Three UI readings matched the shared engine. Python rechecked the four expiry snapshots using the fitted IVs, including net, gross, reported crossings, walls and Max Pain.
- Evidence in 2026-12-27/re/work/p0f8 uses the continuous- prefix for browser and live logs, screenshots, fixture harnesses, hashes, old HTML and the recovery patch including pending source changes. Served index SHA-256 0faa67d66fd4e310f747c4efb02dbdba525a2af4cd4ec34fde91c1ef6ac58038.

#### ORB quote and trade clock isolation · 29 December 2026

At 21:26:20 the connected GOLD snapshot had a 1.78 s old book but a 16.02 s old trade. The trade gate stopped the depth chart. Keep the receipt deadline, independently gate trades and require positive evidence of fresh matching depth before serving a quote-only update. Test stale trades, actual transport loss, replay and recovery before the approved chart-only restart. No change to subscriptions or upstream services.

The live cross-check reproduced HTTP 429 from the local single-reader lock with overlapping chart requests. Share a bounded read for matching selection and epoch. Refuse unrelated, expired and failed results. Exercise concurrent readers, cancellation, recovery and identity changes before applying a chart-host update.

- Verified the clock fix in the served white chart, index SHA-256 2f139a713e920a3ae5372dc9bbe5532ca5b006fa1a4eebeef707200b4e9c0c3f. Restart preserved 752 completed bars and one cached archive. Only port 18108 changed process. Backend and browser checks passed, including stale trade handling and 88 GEX tests. The 21:33 IST socket capture showed five consecutive quote-only frames before fresh trade recovery. The 21:36 IST two-update and expiry-switch test showed guidance blocked and matched the independent checks with the same fitted IVs.
- Shared-read source supersedes the running single-reader lock only after activation. The isolated test reproduced two HTTP 429 responses and then verified all three callers share a single result. The ten-second cache is bounded to one matching identity and epoch. Keep stale quote, closed session, transport failure and reset guards.
- Evidence in 2026-12-27/re/work/p0f8 includes snapshot-clocks.log, receipt-quote-stream.log, receipt-browser.log, receipt-live-1.png, final-clock-live.log, shared-python.log and receipt-hardening.patch. The patch includes previous pending work against HEAD. The earlier receipt-live browser helper failed its final wait under CSP. The final-clock rerun used visible text and passed.

## One Chart • 19 features • local milestone
Approved scope covers original map integration and isolated tests only. Preserve the existing shell, drawings, advanced views and source boundaries. Use the native model, quote history and HeatPane transforms. Separate tabs alone miss the routine workflow. A standalone panel would drift from the chart clock. Use a shared as-of view and test an older cursor against future leakage first.
1. Signed extrema, level paths, heat, profile and curve on the existing price axis.
2. Shared inspection time, observed intervals, regime, estimated flow and source-qualified events.
3. Inline Guide, clock, frozen scenarios, pressure and five compact cards.
4. Verify fixtures, controls, themes, sizing, performance and strict gates. Keep unsupported inputs unavailable. Rollback uses one-before.zip and a scoped diff.

## One Chart • 31 December 2026 • isolated India build index-Zj_7j5PH.js

Local source only on d8ee6e9. 10 bounded offline checks verified, 7 partial, 2 blocked. Direct and embedded historical GOLD replay used 74 frames and 3 chain updates. 174 regression tests plus 44 separate core and news tests passed. Four strict TypeScript projects and isolated build passed. Live data, deployment, execution and production readiness remain unverified.
Evidence in 2026-12-30/approved-continue-the-existing-options-gex/outputs/One-Chart-verification.html and One-Chart-offline-evidence.zip. The companion trace retains all 2,886 original IDs.

- OC-01 · master-0911 · Major negative gamma · VERIFIED · gex-one.extremes → gex-native.observation / paintExposure
- OC-02 · master-0910 · Major positive gamma · VERIFIED · gex-one.extremes → native and cockpit rankings
- OC-03 · master-0853 · Dynamic Zero Gamma · VERIFIED · backend/gex.summarize → paintExposure
- OC-04 · master-1084 · Gamma regime timeline · PARTIAL · gex-one.durations → gex-desk.paint
- OC-05 · master-0783 · Charm and Vanna clock · VERIFIED · gex-one.clockChange → gex-desk.render
- OC-06 · master-1333 · Gamma crossing alerts · PARTIAL · gex-one.transition / events → gex-desk.update
- OC-07 · master-0425 · If price moves · VERIFIED · gex-desk.run → gex-scenario.worker → repriceSelection
- OC-08 · master-0825 · Net GEX · VERIFIED · gex-native.strikeValues / chartSample → profile and strip
- OC-09 · master-1376 · Zero curve · PARTIAL · backend/gex.summarizeFuture → paintExposure / probeExposure
- OC-10 · master-1361 · Session heat · PARTIAL · panes/heat-pane → gex-native.paintSessionHeat
- OC-11 · master-1423 · CVD · PARTIAL · dhan-analytics.analytics → dhan-source.showContext → gex-desk.paint
- OC-12 · master-1428 · Option flow · BLOCKED · gex-native.chartSample → gex-desk.render
- OC-13 · master-1402 · Market compass · PARTIAL · gex-one.balance / bookPressure → gex-desk.drawCompass
- OC-14 · master-1436 · Today range · PARTIAL · gex-cockpit-model.sampledRange → native dashboard
- OC-15 · master-0789 · Option context · VERIFIED · gex-native.dashboard → atmValue / existing 25Δ skew
- OC-16 · master-1433 · LT weighted depth · VERIFIED · gex-cockpit-model.depthStats → ltWeight / gex-desk.bars
- OC-17 · master-0558 · 0–1% band imbalance · VERIFIED · depthStats → dashboard near card
- OC-18 · master-0559 · 1–2.5% resting depth · VERIFIED · depthStats → dashboard far card
- OC-19 · master-1338 · Flow burst · BLOCKED · cvd/burst → sound/alerts.#flow guard and gex-desk.render

Keep price and receipt identity with the native chart. The backfilled marker cache cannot supply a full scenario snapshot. Historical inspection trims model information and never opens gates. Short screens use Details and scrollable panels. Secondary sampled candles start minimized. A fresh short ORB workspace starts with DepthLens available from its control. No shared service changes.

## One Chart local publication • 31 December 2026 at 17:22 IST

The approved frontend index-Zj_7j5PH.js was published on 18108 and 63863. Each served 79/79 tested files byte-for-byte. The 63863 HTML wrapper was preserved. Prior entry index-FNDTHvqo.js remains available. Rollback on isolated copies restored all 315 and 222 original file hashes, retaining inert additional bundles. No live switchback or service restart. This supersedes the earlier publication status only.

Chromium loaded both pages with market traffic intercepted. Historical GOLD replay delivered 74 frames and three chain updates. Captured SILVER matched. CRUDEOIL correctly withheld exposure and selected the 7,200 quote pair. Tests covered seven main chart and ten analytics selections, four synthetic cash/index cases and mismatched exchange rejection. 218 focused and 224 original chart tests passed. Live stock GEX is blocked here. The expected pinned cash publication route is absent in backend/orb20.py and a HEAD probe returned 404. No live broker verification, real order flow, monetary GEX, full-session proof or production certification. Existing evidence gates remain closed.
Evidence in 2026-12-30/approved-continue-the-existing-options-gex/outputs/One-Chart-publication.md and One-Chart-publication-evidence.zip. Full pre-publication backup in One-Chart-before-publication.zip.

## 31 December 2026 • India data and continuity

Approved scope covers isolated improvements and verification. Preserve the running recorder, shared relay, subscriptions and chart processes. Keep the existing engines and a single opt-in handoff with independent policy pinning. Reusing the replay server as a live feed would cross environments. Adding a second broker client would create unnecessary dependencies.

1. Stock publication — local writer, host and browser exercised for matched NSE_EQ and BSE_EQ with stale blocking. Activation requires a trusted current producer, correct spot key, calendar and policy. A traded index book must never be simulated for production.
2. MCX depth — reject aliased identities, protect generation and retain safe failure categories. Actual handler tested with injected quotes. Keep the historical GOLD failure unresolved until the specific refusal is observed.
3. Continuity — use complete synthetic stock sessions, captured GOLD and repeated timeframe changes. Live switches remain unverified.
4. Units — preserve raw OI differences, audit same-event depth independently. No monetary conversion from synthetic ratios.
5. Flow — classified CE/PE and burst audits stay file-only. Genuine print coverage and threshold calibration pending.
6. Reliability — simulated session gaps, duplicate rejection and short browser profiling completed. Live reconnect, resource trends and full-session qualification pending.

Evidence and SHA-256 recovery files in 2026-12-30/approved-continue-the-existing-options-gex/outputs/India-data-evidence.zip. See India-data-verification.md beside the ZIP. These are local source changes only. The previous localhost publication is unchanged.

## Approved activation and six checks • 31 December 2026 IST

The user approved "restart ONLY 18108 chart host, publish latest frontend to both charts and verify live read-only market data." The running 18108 host is a passive bounded worker launcher, not bare orb20. Preserve its worker rotation and current chart history. Verify backups and isolated rollback, the old listener identity, fresh source and process scope before switching. Preserve 63863 wrapper and process. No changes to the recorder, relay, subscriptions, trading account or credentials. No commit or push.

Use an independently pinned producer only if genuine reports and policy exist. Otherwise keep the stock route unavailable and disclose it. Test MCX on the already selected instrument, never rotate a shared subscription. Reuse the existing ORB high-water counter and previous-book rule for explicitly estimated file checks, separated from venue-side evidence. Keep conversion and decision gates closed. Verify continuity, UI values, status codes, cached state, asset bytes and memory. A full session cannot be inferred from a short run.

## India activation • 31 December 2026 IST

The user approved the 18108-only restart, publication to both charts and read-only verification. Both hosts served 79/79 files of index-BmlbMBOM.js. The original 63863 process and wrapper were retained. The new 18108 chart launcher preserves passive snapshot worker rotation. Both source versions restored the selected 1,500 bars and one chart depth archive in rehearsal. The current handover also saved 1,200 prior books as history, with a new epoch for live observations. One inactive candle cache was not exportable. The host now reports one history key instead of two. No original recorder operations, relay changes, subscription changes, broker account access, installation, orders, commit or push.

806 tests passed plus four TypeScript configurations, the Python host checks and isolated browser checks. Live GOLD front expiry showed 14 distinct observations compared with independent Black-76 pricing within 0.011 in displayed units. All seven main intervals retained matching data. Later-expiry ambiguity blocked the scenario until expiry selection returned to a fitted chain. Two 503 chain failures and an actual feed interruption were observed. The chart blocked stale values and later recovered. Browser socket reconnection was exercised separately. Full-session reliability and a leak-free verdict remain unverified.

The 18108 stock route is active but returns 503 without a configured genuine publisher. The MCX GOLD 123500 pair returned 501 because the active relay declined the commodity-depth request schema. Its older generic quote path cannot supply option ladders. Do not infer the original 502 cause. OI remains in reported units and 11 eligible volume changes do not prove trade initiation. Estimated flow is a local record audit only. No guidance gate was relaxed.

See 2026-12-30/approved-continue-the-existing-options-gex/outputs/India-live-verification.md, India-live-evidence.zip and India-activation-backup.zip.

## P0.1–P0.13 continuation • approved local scope

Baseline d8ee6e9 plus 27 preserved paths. First check trusted publication and independent depth inputs (1–2), unit evidence and estimated flow with bursts (3–5). Reuse native observations for session retention, range, compass, crossing and curve inspection (6–9). Check existing paper risk (10), instrument regression and endurance in isolation (11–12), then verify source recovery against the Git base (13). Prefer extending the current chart to keeping a one-hour limit or retaining unbounded original chains. No recorder, shared relay, subscriptions, broker, service changes or forced gates.

### Local review outcome • Dd1As7qG

P0.1–5 retain trusted inputs and independent evidence boundaries. P0.6–9 reuse the existing native chart and store compact older levels instead of retaining full chains. P0.10 blocks invalid observed exits. P0.11–12 passed bounded offline tests with a rising heap trend requiring further measurement. P0.13 uses an isolated, reversible source patch and SHA-256 manifest. All 2,886 trace IDs retained with 19 new notes. Current hosts remain on the previous release. Live completion and deployment are open. See One-Chart-P0-report.md for individual acceptance boundaries.

## Remaining One Chart work after Dd1As7qG

All 29 local paths and the external requirement trace matched the P0 ZIP at entry. Extend the current IndexedDB marker design with compact session history following validated scope and contract checks. Keep the one-hour quote review limit. Use the existing sound engine for optional visual-cross notifications. Validate curve, range and pressure with controlled observations. Extend local evidence import with paired flow chronology and policy-based offline markers, separated from live guidance. Verify publisher and depth handoffs and units using approved evidence. Isolated checking only. No data-service operation, deployment, unapproved commit or push.


### One Chart session and flow review · 31 December 2026 IST · index-mgDgV0M0.js

The local milestone reused the chart, IDB schema, paired model, native range, classifiedTape, quantityBurst and SoundEngine. Verified 813 regressions, host suite, TypeScript, isolated build and both Chromium views. Compact history is display only and cannot grant a gate. Three test roots aligned through zoom and historical cursor changes. Estimated file markers appear only on a deliberately pinned matched pair. Both tape paths reject fading activity. See One-Chart-session-report.md, the 19-row audit and the evidence ZIP. Live obligations remain open.

### Approved frontend publication · mgDgV0M0

Check the pinned candidate and previous served trees. Back up both, rehearse restoring both on copies, add only hashed assets and atomically replace each index. Check HTTP bytes, original wrappers and isolated browser behavior. Keep old bundles accessible. No service, feed or subscription operation.


### One Chart publication · 31 December 2026 IST · mgDgV0M0

Published index-mgDgV0M0.js to both charts. Retained all previous non-HTML assets. Backup and isolated reversal verified for both. 79 HTTP files per host matched the approved build. Native direct and embedded Chromium, 14 tabs, 17 control round trips, drawing toolbar, history, scenarios and market fixtures passed. Data and sockets intercepted. Genuine publisher, depth, units, live flow, paper gates and full-session behavior remain outside this publication proof. See One-Chart-mgDgV0M0-report.md and One-Chart-mgDgV0M0-evidence.zip.


### Approved One Chart header simplification

Limit changes to the 63863 research header. Reuse the existing dropdown and short hover and focus hints. Preserve all four actions, the launcher hook, chart isolation and all tabs. Verify with intercepted browser traffic including the 1536 by 686 view. No publication in this development milestone.


### One Chart More menu and hints (CZRh2eON, isolated)

The 63863 raw dashboard in src/app/gex-cockpit.ts uses the existing menu and tooltip system for import, reload, research mode and close. The original launcher can still find Relay copy. src/app/tip.ts preserves the next menu hint when pointer movement transfers focus. tests/app-tip.test.mts covers delayed and immediate hints and dismissal. The previous build lacked More. The first candidate lost the second hint. The fixed candidate passed 8 tooltip tests, 813 regression tests, TypeScript and Vite (large chunk warning). Intercepted Chromium verified all six hint texts, the four actions, one automatic research load, keyboard controls, 14 tabs and menu bounds at 1536, 1024 and 390 pixels wide. The browser test targets the dashboard navigation to distinguish it from the launcher. Saved GOLD and synthetic replay stayed separate. No deployment or live verification. Evidence and rollback copies in One-Chart-header-evidence.zip.

### 63863 header published on 2026-12-31

Activated index-CZRh2eON.js only on 63863. Verified backup of 260 files, rollback rehearsal, 79 served files and Chromium menu actions with intercepted market data. Native iframe navigation verified with 18108 unchanged. See work/header-published.log, work/header-rollout/served.json and outputs/One-Chart-header-63863-backup.zip in the 2026-12-30 project.


### Approved One Chart row removal

Move full and restore controls into the existing header, retain chart source hints, and move the standalone chart link into More. Verify the dashboard at 807 pixels, study routing, preserved frame, all views, backups and rollback before publishing static files on 63863 alone.


### 63863 compact chart header CeWoUdWw

Published on 63863 only. src/app/gex-cockpit.ts and src/app/gex-edge.css move full chart and restore into the header and Open 18108 into More. Browser check with intercepted market data verified hints, new tab URL, Escape, restore, single chart connection and 34 extra pixels at 807 by 686. All 14 tabs passed in isolation, 813 tests passed and TypeScript passed. Rollback restored all 272 prior files in rehearsal. Verified 79 served assets. See work/row-published.log, work/row-publish.log and outputs/One-Chart-row-63863-backup.zip in the 2026-12-30 workspace.

### 2027-01-01 | 63863 chart modes and saved candles

LIVE opens the embedded 18108 chart. REPLAY keeps synthetic data separate. DISCONNECTED is an automatic status and retry button. Saved OHLC uses the last archived minute as the chart clock. Live depth and guidance remain unavailable without fresh validated input.

Checked 51 matching frontend assets on each port and observed multiple historical GOLD candles in Chrome ending 31 Dec 2026 at 23:52 IST, close 124367. The isolated overnight and recovery test used simulated books. The cached chart status reported Session not open and 1500 history entries. The local upstream calendar returned unknown for MCX GOLD on 1 Jan 2027 in isolation. Running upstream version and broker health remain unverified. No recorder or shared relay changes. Backup and checks are in the 2026-12-30 workspace under work/chart-mode (before.zip, hashes2.json, test2.py).

### 2027-01-01 | Chart-only calendar recovery

Approved for 63863 and the existing passive 18108 chart process only. Reproduce the unknown calendar refusal. Resolve only unknown dates using IST and public, date-specific exchange timings and holidays. Reject conflicting or unavailable data, explicit closures, stale observations and invalid books. Keep the existing feed, identity controls and broker gates unchanged. Test synthetic rollover, special hours, closures and regressions before chart-only handover. Preserve chart history and check actual advancing prices, trade and receipt times on the embedded chart. No upstream changes.


### Calendar continuity across years

Reuse the date-specific chart resolver for passive books and both MCX chain snapshots. Keep explicit closures authoritative. Recover verified completed provider minutes, handle exchange-local rollover and expire cached approvals at the actual close. Test future dates, missing schedules, identity changes and short sessions. Stage upstream compatibility separately without changing the running relay or its checkout. No live deployment, restart, broker call or recorder access.


### One Chart calendar verification | 2027-01-01 IST

Verified offline across five segments and five years through 2100. The isolated upstream adapter also passed the early-open and short-day tests. The 813 selected Node regressions, Python chart-host suite and three intercepted browser cases passed. Live verification remains open for MCX chains, restored candle history and exchange rollover. Separate chart-host activation is required. Keep the shared relay unchanged.


### 18108 activation | 1 January 2027 IST

INTENT: Back up and validate chart-only state and rollback before the approved 18108 host restart. Check the passive stream, provider history, MCX selection guard and 63863 embedded chart in order. Keep relay, recorder and subscriptions unchanged.


### Chart-only activation results | 1 January 2027 IST

Only 18108 restarted (39596 to 9572). The 63863 listener stayed on 17004. Both browser views showed live SBIN, and four sampled archive intervals matched saved prices. The provider returned no historical candles to the chart. MCX rejected a mismatched SBIN selection (409). Cash publisher 503 and dashboard health 404 remain open. Recheck when an MCX future is already selected. The upstream calendar patch remains isolated. No shared service changes.


### One Chart premium and guide | 1 January 2027

INTENT: Reuse validated CE/PE depth, audit estimates and the native eight checks. Add independent collapsible premium and guide access inside the original map. Preserve underlying book and Replay. No extra polling, synthetic linkage, new gate approvals or deployment. Verify pair changes, stale data, missing data and archive recovery paths.


### Premium and decision panels | candidate CYBcU9uz

Offline India build, typecheck and 814 regression tests passed. Direct and embedded browser fixtures confirmed option identity, CE/PE depth, estimate-only tape, stale clearing, eight checks and return from Replay. Separate local frontend publication remains pending.


### Approved panels publication | 1 January 2027

INTENT: Verify and back up both active manifests. Rehearse rollback on copies before a static-only switch. Check served files, real chart UI, matched offline data, replay and return. Preserve subscriptions and all services.

### Panels published 2027-01-01 IST - One-Chart-panels-published.zip

Published Premium tape and depth and Decision guide to 18108 and 63863 at 15:38 IST, 1 January 2027. Both served index-CYBcU9uz.js with 79/79 resources verified. Isolated rollback restored 79/79 on each copy. Chromium verified both panels and Replay return. SBIN was stale. Populated GOLD depth and estimated tape used isolated test inputs. No live execution or full-session claim.

### GOLD panel check | 1 January 2027

Check the current symbol and both published panels without changing the feed. Reuse the existing validated per-leg last trade clock. Distinguish an unavailable live trade source from an empty matched file and explain the chart blocker. Keep actual GOLD verification separate from isolated regressions. No activation in this scope.

### GOLD live check 2027-01-01 IST - GOLD-panel-check.zip

Live GOLD depth and premium tape blocked on both hosts. The passive chart reported stale NSE SBIN in four checks, sequence 134659, during the MCX window. No GOLD request was sent through the shared relay. Unpublished candidate index-ZsmRAFxt.js identifies the missing tape source and displays validated per-leg quote trade times. Typecheck, 164 tests and two isolated browser paths passed.

### Shared option delivery | 1 January 2027

Use the existing 18108 ORB selection, chain loader and validated pair logic. Test a single background owner, a separate local independent input, actual-print validation and native studies from 63863. Keep Replay separate. No live relay calls, deployment, recorder or subscription changes. Prove local and live results separately.

### Shared option delivery 2027-01-01 IST - One-Chart-shared-options.zip

Unpublished India build index-Bys7eiA7.js. 165 focused tests, typecheck and isolated host checks passed. Direct and embedded GOLD fixture tests passed, including 12 live views and Replay isolation. Actual chart source at 16:39 IST remained stale SBIN sequence 134659. No live GOLD books or execution proof, deployment or service changes.


### Approved shared-options publication | 1 January 2027

INTENT: Verify and back up both active manifests. Rehearse rollback on copies before the isolated 18108 restart and static switch. Check served files, real chart UI, matched offline data, replay and return. Leave subscriptions, recorder, shared relay and 63863 process unchanged.


### Local chart publication and isolated switching | 1 January 2027

Published index-Bys7eiA7.js to 18108 and 63863. HTTP verification 79/79 per site, including the dashboard shell transform. Rollback rehearsed on isolated copies. Only 18108 restarted (9572 to 32784), 63863 stayed on 17004. Historical SBIN last sampled candle OHLC matched at four intervals. Both chart UIs handled six isolated selections. Live SBIN remained stale at sequence 134659 at 17:04:50 IST. No cash publisher, independent MCX handoff or genuine trade feed. No live switch. See One-Chart-sync-published.md and One-Chart-sync-evidence.zip.

### Visible option status on both localhost charts | 1 January 2027

INTENT: Keep Premium in view on wide screens and provide direct CE / PE access on compact charts. Show only validated option depth and trade counts, identify the ORB selection and preserve blocked/replay states. Test a separate build and rehearse static rollback before local publication. No feed or host changes.


### CE and PE visibility verification | 1 January 2027

Published India entry index-CY-MUcQx.js to 18108 and 63863 without restarting either host. Both sites matched all 79 HTTP assets. Rehearsed rollback on isolated copies, 79/79 per site. Premium opens by default at 1300px or wider, including when quotes are unavailable. The CE and PE shortcuts expose reported bid × ask depth counts and recent print counts or unavailable states. The chart selection identifies the instrument separately from the option contract. Verified both localhost UIs at 510, 830 and 1600px with stale SBIN and no live market requests. Tested 12 linked views and Replay separation. Captured GOLD and simulated books/prints passed isolated switching and withdrawal. TypeScript and 114 regression tests passed. Stale SBIN, missing publishers and live trade availability remain unresolved. See One-Chart-visible-evidence.zip.

### ORB selection and independent publications | 1 January 2027
INTENT: Reuse DatedRelay, ChartPublisher, OptionHub, the native exposure verifier and the premium panel. Keep the ORB feed and its contract price axis unchanged. A symbol-only match is unsafe. Require exact market IDs, sides, listed pairs and fresh revision-bound inputs. Prefer a single host cache over browser provider calls. Keep replay separate.
- CHECK: python -B backend/test_orb20.py. EXPECT: current and new independent publication cases pass.
- CHECK: node --experimental-transform-types --test tests/gex-dhan.test.mts. EXPECT: master, expiry, option and publisher cases pass.
- CHECK: isolated India build and Chromium. EXPECT: correct selected instrument, premium and blocked states before any activation.
- Independent fresh provider access, live switching, activation and full-session acceptance are separate from offline code proof.


### Linked chart selection | 1 January 2027 | offline candidate
Reused DatedRelay, ChartPublisher, OptionHub and native chart analytics. Explicit derivatives require matching contracts and paired options. The independent writer supports catalog pins and validated MCX batches. The selected premium or future stays on its own axis. No signal or paper gate was enabled by this link.
Evidence in One-Chart-linked.zip. Build index-DoQBjPLI.js, typecheck, Python host suite and 117/117 focused Node tests passed. Eight synthetic NSE/BSE cases on each browser path, plus a captured GOLD chain with simulated depth and prints on both paths. Twelve linked tabs checked for the embedded GOLD case. The live host returned stale SBIN and cash HTTP 503 at 18:55 IST. This candidate was not deployed. Independent provider, valid contract policies, actual trade source and market-hours checks remain open.

### After-hours check | 1 January 2027
INTENT: make the linked candidate interactive with an isolated loopback preview. Keep the deployed origins and all live inputs outside the test. Reuse existing fixture builders, the actual chart bundle and replay frames. Mark the time, provenance and separate scales. Exercise both chart layouts, switching, stale hold, recovery and the premium and guide panels. Verify the preview cannot request the live endpoints. Market-hours acceptance is deferred.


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

## Closed-session chart recovery, 2027-01-01
Approved scope covers chart-only handover, retention and isolated recovery. Reproduce the missing lot in the restored cash selection. Reuse the validated chart archive, ORB completed-minute feed and MarketData.history_instrument. Reject stale books and mismatched contracts. Preserve the existing browser resume path. Verify both sites after handover and refresh. No provider activation without independent capacity proof.

## SBIN after-hours verification 2027-01-01

backend/orb20.py and backend/test_orb20.py cover archive identity, closed minutes and chart-only persistence. backend/gex_provider.py and backend/test_gex_provider.py reuse the ORB history downloader. See SBIN-candle-check.md and SBIN-candle-check.zip. Both localhost charts restored 19 sampled minutes after 18108 restart and refresh. Full provider history, independent activation and live recovery remain pending.

## White One Chart controls
Reuse native Moments and depth seek, paper gates, signed and unsigned exposure and the filtered cash repricing engine. Move existing controls once, keep recording provenance visible and preserve the independent replay workspace. Verify both chart sizes, controls, numerical samples, isolation, rollback and HTTP assets before acceptance.

## White One Chart publication 2027-01-01 | index-D9cxIdi0.js

Published to 18108 and 63863 after isolated rollback. 80/80 HTTP files per site. Both browser runs exercised recorded SBIN controls. Retry intercepted. 135 focused tests and TypeScript passed. Eight isolated cases plus a single-expiry synthetic volume check passed. Live source stale. Multiple dates and live reconnect pending.

## One Chart toolbar | 2027-01-02 IST | index-fI7uPKME.js

Approved toolbar reduction published on both ports after isolated rollback checks. Browser tests verified nine buttons on One Chart and fourteen in offline replay. All four menu studies remain accessible. 127 focused and eight tooltip tests passed. Live book unavailable.


## Expiry board | 2027-01-02 IST | index-DzCgArvM.js

Approved diagnostics, expiry comparison, strike inspection and gated guidance shipped on both chart hosts. The chart owns selection and model inputs. Host health can explain missing data only. Preserve the original HeatBoard and keep historical replay separate. TypeScript and 137 focused regressions passed. Two-date GOLD playback, missing quotes, stale cutoff, selected PE and BSE fixtures, browser navigation and isolated rollback passed. Next acceptance needs an authorized cash publisher and fresh market-hours data. See Expiry-board-checks.zip.

## Cash catalog and publisher | 2027-01-02

Cash publisher milestone. Reuse the ORB provider, dated master and linked-session loader. Scoped catalog plus pinned bindings verified against the public CSV. Four offline switches, two isolated process initializations, eight served-asset fixture views and four candidate views passed. The balanced SENSEX regression required exact gamma cancellation. No live authorization inferred. See Cash-publisher-verification.md in the continuation outputs.

## OPTIONS main publication | 2027-01-02

Approved scope covers the pending One Chart, expiry guidance and cash catalog source, tests, release note and project documentation. Pre-push checks passed across four TypeScript projects, 179 Node tests, ten provider tests and the offline chart host suite. Keep broker sessions, runtime data and the separate Trade Vision checkout outside this publication. Verify the pushed revision against GitHub main. The live cash publisher still needs independent activation.


## Source audit · pass 2

[Current checkpoint](../../../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/START-HERE.md). 18/18 priority files reviewed cumulatively. 11,091 new lines. 0 priority lines pending. Resume outside priority at OPTIONS backend/gex-session.ts 1-196, then 215-330. Lines 197-214 checked for volume only. Static evidence only.


## Main file index

[Review evidence](../../../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Main-source-index.zip). Pass 3. Main queue 2,473 paths, 2,468 distinct input hashes. 39 files completed by source review. 2,434 still need semantic review. Next O/src/app/gex-markers.ts 1-164. Static evidence only.


## Source review 4

[File index](../../../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Source-review-4.zip). Pass 4. Verified 26,887 input paths and 10,125 distinct SHA-256 values. 27 additional main files reviewed. 2,407 main files remain. Resume O/src/app/gex-heat.ts 1–284. Static evidence only.

## Main source review 5

[Main review 5](../../../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Main-review-5.zip). Static index for 2,407 pending paths, 2,402 distinct SHA-256 values. 25 full reads added. 118/2,500 main files complete. 2,382 remain. Resume O/src/app/gex-desk.css 1-224 via queue.csv Remaining. See audit.md for limits and test gaps. No runtime or removal clearance.
