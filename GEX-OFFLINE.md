# Indian GEX | Offline foundation

## 2027-01-02 | Documentation checkpoint

[Start](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/START-HERE.md) · [Architecture](docs/fable/PLAN.md) · [Files](FILEINDEX.md) · [Gaps](FINISHED-AND-REMAINING.md) · [ORB](../../../../2026-12-13/continue-my-existing-trade-vision-project/work/trade-vision-integration/docs/fable/CONTEXT.md) · [Trace](../../../../2026-12-27/re/outputs/GEX-Requirement-Trace.csv) · [Receipts](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/Project-audit.zip)

**Read-only recovery.** These are prerequisites, not authority to run historical scripts.

1. Check local Git HEAD, dirty paths and the prior source manifest. Match O and TV separately. Never load credentials for an audit.
2. Check the dated CSV, segment, market window, tick interpretation, lot, settlement and policy pin. Rebuild for a changed date only in an approved workflow. Check verified OI units. Jan 2 catalog is historical.
3. Verify independent publisher isolation and capacity. The protected shared service is out of scope. A separate port alone cannot prove isolation. Use no test policy on a real host.
4. Trace the existing launcher in the continuation workspace, work/candles/release/chart-host.py lines 13–22. Startup reads GEX_PRIVATE_HANDOFF and GEX_POLICY_CATALOG together. Validate policies.json or one policy hash, private current.gex and current.mcx. Keep files outside web roots.
5. Match fresh selection and exact expiry before trusting the board. No link → 503. No valid fresh selection → 409 after binding. Revision, epoch or deadline change → reject. A browser refresh cannot create the missing publication.
6. For an approved release, verify both served manifests, single chart and iframe, selection clearing and replay isolation. Paper checks stay closed on stale, estimated or incomplete evidence.

Historical recovery evidence. work/expiry-release/both-before.zip SHA-256 1098a19dd985ab8782b48525bcf72b3b2079968c11c5918d3cc73ab1d7cd2d65. Saved backup.log records isolated rollback 80/80 per port. Verify the target version and live ownership again before any separately approved restore. Never restore over an unknown newer build.

---

Earlier entries below retain their original dates and evidence limits. Use the checkpoint above for current status.


## P0F · MCX paired quote verification · 29 December 2026 IST · PARTIAL

In One chart, Paired quotes computes a separate implied futures reference for each matched expiry. At assumed zero rates, each unlocked CE/PE spread pair bounds F between K + CE bid − PE ask and K + CE ask − PE bid. Intersect the three tightest pairs and use the midpoint of their common range. With fewer than three or an empty intersection, withhold fitted exposure. At each strike intersect the call spread with the parity-adjusted put spread. Invert the out-of-the-money premium at that midpoint using the shared Black-76 solver and require both repriced legs to stay in their spreads. The declared session close is an expiry proxy. Reported IV keeps the original chain header and provider percentages available for audit. OI exposure remains normalized. Neither view establishes exchange-time synchronization.

Save snapshot exports the market-only JSON. The optional mcx-paper-v1 input is local research evidence. Bind inputHash to the exact snapshot SHA-256, futureKey to MCX_COMM followed by a colon and security ID, expiry to the option expiry and asOf to the selected receipt in nanoseconds. The tape requires venue-side attribution, matching book and print units, a continuous classified sequence, ordered timestamped touches and prompt prints. Compare depletion and refill at the same price. This cannot prove intent or genuine absorption. Cost records require a matching listed ID, one lot, declared contract and quotation sizes in a common unit and contract-note lines in paise reconciling to entry and exit fees in rupees. See mcxEvidence in src/app/gex-cockpit-model.ts and the tests in tests/gex-cockpit.test.mts. No local file can authenticate its own source or activate a setup. Scenario points are repriced theoretical values minus displayed ask. Liquidity, slippage and realized fees are unknown.

## P0F · MCX matched chains · 29 December 2026 IST · PARTIAL

In ORB mode the One chart button exposes Read MCX chain. The same-origin POST /orb-mcx in backend/orb20.py uses a single-flight read through the existing loopback market bridge. It checks selection before and after. backend/gex-mcx.ts validates orb-mcx-v1 copies against the dated contract list and calls backend/gex.ts for Black-76 calculations. src/app/gex-cockpit.ts uses the same parser for file replay and the manual read. scripts/gex-edge.mts scopes normalized axes to these views. The manual read requires the local Playwright browser runtime. Historical copies are untrusted research inputs. Never use receipt as trade time.

The exposure map uses IV-covered OI, the pain calculation uses all reported OI and the stress table reprices a ±1% futures move using selected time and IV shocks minus the displayed ask in quote points. Missing spreads or model disagreement suppress stress output. Unknown execution costs and unavailable trade classification block paper entries. An expiry switch now builds audit rows on expansion. The 18-switch local median synchronous handler time fell from 46.8 to 1.25 ms on the identical captured input. This excludes asynchronous drawing and does not measure FPS or end-to-end latency.

The first G1/G2 build implements contract validation and modeled gamma exposure for declared Indian stock and index option universes. It does not issue trade recommendations. Phase 3 remains paused.

## Run locally

Use Node 24.14 (tested) in the extracted folder. No package download or broker keys are needed. In PowerShell run

```powershell
Get-Content demo.ndjson | node scripts/gex.mts
node --test tests/gex.test.mts
```

Inside OPTIONS, supply your own file to the same command. Each line is a self-contained snapshot, including its declared contract universe. The CLI emits one line with ordinal and SHA-256 of each input line. A bad line emits BLOCKED and null levels, continues with the next snapshot and sets a nonzero final exit code. Use the input hash, calendar, master and as-of time to identify results.

## Contract

- Use the supplied demo.ndjson as the exact schema. Provide trusted master and calendar revisions, one underlying and one NSE_FNO or BSE_FNO segment per snapshot. Include all selected OPTIDX or OPTSTK instruments, both Phase 3 instrument and extension metadata, settlement instants by expiry, and one quote per declared identity. Multiple snapshots can use different revisions, underlyings, expiries, strikes, lots and ticks.
- Supply decimal strings for nanosecond clocks, integer quanta and OI. Age limits are nanoseconds. Set oiUnit to contracts or units with explicit unitSource. Use annualized decimal IV. Spot and strike are rupees. Feed adapters must verify IV scale and contract lot semantics. Underlying, settlement and complete universe are caller-supplied. The engine compares identities and times but cannot independently authenticate a supplied master or discover a contract omitted from both lists.
- Optional optionBooks accepts an array of exact Rust Phase 3 projection JSON strings. Book identity, revision stamps, tick and age are checked. The existing reader supports 5/20/200 with partial ladders. Reported bid/ask ticks describe option premiums only. GEX itself needs no depth. This is a per-snapshot calculation, without cross-line continuity checks.
- Engine uses ACT/365, zero carry, frozen IV and OI. Modeled INR exposure for a 1% move uses CE positive and PE negative as an assumption. Output contains signed strike totals, per-expiry and combined walls and net/gross, plus combined crossings. Sweep defaults to ±10% and 0.0001 price tolerance. It checks two grid densities with extra samples near each strike and refines bracketed crossings. No numerical guarantee for arbitrary inputs. Oversized sweeps, unstable counts and unresolved underflow can block. A neutral designation uses a 2% net/gross threshold. No inferred dealer inventory.
- Adapted MIT calculation logic from Edge-GEX-Lab gexlab/engine/gex.py at local base d606559727fe22b80d2abaa6ad551ba72f22af45. Notice retained in backend/gex.ts. The existing Phase 3 contract reader is included. No GammaGEX scoring code copied.

## Verification and remaining gates

18 new tests and nine earlier adapter and column tests passed. Two identical runs through 120 single-expiry and 60 paired synthetic snapshots passed exposure comparisons. All 208 crossings on single-expiry examples matched the previous refined synthetic reference to within 0.000012 points. The paired comparisons verify sums, not paired root accuracy. Separate stress case recovered both hidden near-expiry roots. The synthetic demo is not a real exchange listing or proof of profitability.

Remaining work includes a trusted master and calendar loader, feed unit verification, chain coverage against independent listings, synchronized futures and spot candles, full session replay, ORB, expected move, a chart overlay and independent historical validation. Original chart and recorder are unchanged. No live data was used.

## G1 and G2 session replay

The v1 CLI remains available. This additional offline path uses a separately pinned policy and dated master for one underlying and session per invocation. It never opens a broker connection. Use Node 24.14 and Python on PATH in the OPTIONS root.

```powershell
$env:GEX_TEST_DIR = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
node --test tests/gex-session.test.mts
$d = $env:GEX_TEST_DIR
Get-Content "$d/session.ndjson" | node scripts/gex-session.mts "$d" "$d/policy.json" (Get-Content "$d/pin.txt") | Set-Content -Encoding utf8NoBOM "$d/result.ndjson"
```

In the India chart choose **GEX · Offline**, then open result.ndjson. The slider controls only this report. Prices refer to its underlying. The imported report is independent of the displayed depth chart and is not authenticated by the viewer. Only use trusted generated files. The viewer accepts up to 32 MiB. No signal, automated sizing or order submission is enabled.

### Input and output

- Use phase1_master.py to archive a dated detailed master with explicit tick units. The script rechecks its revision, raw hash and calendar window. Obtain the policy SHA-256 from a trusted source separate from the report. A matching hash establishes identity, not exchange approval.
- Supply exactly one continuous session window, dated expiry-to-settlement mapping, same-underlying future ID and settlement time, optional non-expiring drift tenor, calendar revision, OI unit and source and maximum ages in nanoseconds. Dated instruments determine strikes, ticks and lots. Scope is NSE_FNO / BSE_FNO OPTIDX or OPTSTK with corresponding FUTIDX or FUTSTK. Use another policy for a new daily master, rollover or selection. The drift tenor is supplied, not computed from holiday counts.
- NDJSON frames use the test fixture schema. Each frame pins master, calendar, segment, underlying, time, spot, futures and a quote for every listed leg in the selected series. Times are nanosecond strings. IV is annualized decimal. Quotes use bid/ask in INR and optional cumulative volume in underlying units, not contracts. The first three bars are completed, available five-minute underlying bars with start and availability times. Supply them when the opening range first becomes available.
- Missing required legs, out-of-order frames, future/stale data, contract errors or off-tick option quotes block that frame. Coverage 100% means every selected master leg supplied OI and IV. It does not mean every leg has an executable market. Absent bid/ask can disable EM. No estimated substitute for missing OI. The v1 projection checks apply to optional optionBooks. Source depth remains 5/20/200.
- Reported DEX uses signed Black-Scholes delta times OI units and spot. Vanna and elapsed-day charm are OI-weighted derivatives of delta, with no inferred dealer inventory. Flow uses the current delta times changes in cumulative volume. A reset suppresses that interval. Flow balance is a proxy, not observed aggressor flow. ATM put-minus-call IV compares the same strike interpolation. Drift is measured in volatility points against a valid observation at session open.
- ORB freezes three completed bars. Expected move requires a synchronized same-day ATM straddle at exactly open plus 15 minutes. Use linear interpolation between adjacent paired strikes and bid/ask midpoints. Missing anchors stay unavailable. History requires exact 15/30/60-minute lookbacks. Attribution successively changes spot, elapsed time, IV then OI. Its contributions depend on order.
- The CLI streams reports. The history window holds up to one hour of accepted samples, so memory depends on sampling frequency and chain size. Use minute snapshots. This path has no independently verified throughput limit. Source clocks, correct OI and volume semantics, calendar truth, split sessions, automatic rollover and live compatibility require separate qualification. The old composite score is intentionally excluded pending calibration.


## GEX One Chart | offline verification

The One chart control opens the workspace alongside the existing offline GEX panel entry. Load a validated india-session-v1 NDJSON report. Follow chart uses a matching synthetic capture. Independent research separates the report clock from the premium replay. Spot levels belong to the underlying axis. Signed CE positive and PE negative is an assumption. Unsigned and volume sensitivity are research modes. Never use traded volume as evidence of new open positions.

The companion GEX-Offline-Evidence.zip contains a loopback-only demo.py, input fixtures, browser checks and recovery sources. From this repository, set $x to the extracted evidence folder (fresh directory). With the existing toolchain and sibling Edge-GEX-Lab checkout, run

~~~powershell
$env:VITE_DHAN='1'
node node_modules/vite/bin/vite.js build --config vite.config.mts --outDir "$x/final"
python -X utf8 -B "$x/demo.py" $x
~~~

Close the temporary browser to end the demo. No credentials required. The report files are synthetic. A sampled spot interval does not establish exchange OHLC or order flow. The momentum display is experimental. Scenario results are hypothetical. No trade routing.


## MCX historical research and cursor verification

Use One chart → Choose File with an mcx-watch-v1 .json file for independent futures-options research. The existing equity-session NDJSON format is unchanged. Prepare a file from an approved stored market-watch response with the following command.

~~~powershell
node --experimental-transform-types scripts/gex-mcx.mts archive.json policy.json new-output.json
~~~

The policy pins the SHA-256 of the original bytes, capture time, symbol, expected filtered count, expiry clocks, rate, age policy, OI units, quotation and contract amounts in consistent units. See policy.json in the accompanying MCX evidence. The CLI verifies the original hash. Browser input is a derived local file whose declared provenance is not a digital signature. Never use it for orders or real-time guidance.

Each listed expiry uses its own declared future. The research map uses recent traded last prices to infer IV with Black-76. Open interest coverage is measured within the supplied rows. Both sides must be priced and at least 80% of reported OI must survive. This does not establish whole-market completeness. The underlying is marked FUT. Exposure uses a CE-positive and PE-negative hypothesis. The session chart and volume-based momentum require additional data and are disabled in this path.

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

## P0F offline verification · PARTIAL

Use One chart with a matched local report for synchronized books. Depth sync reports touch OFI, visible weighted depth and instrument-specific ladders. Expiry board compares exposure, PCR, raw OI walls and changes over available samples. Momentum uses one selected expiry in signed OI mode. Its legacy cumulative zero differs from the repriced Zero Gamma curve. The source confidence field is a model statistic with no calibrated probability meaning.

Saved GOLD window observations use completed minute bars and receipt groups. ATR uses the arithmetic mean of the last 14 true ranges. VWAP uses volume-weighted bar typical prices. Missing trade direction stays unavailable. A displayed paired refill is a proxy based on depletion, eligible trades and later same-price restoration. It cannot establish dealer identity or hidden orders.

Local evidence in GEX-P0F-Evidence.zip contains synthetic replay, separate saved historical checks, numerical references and screenshots. The P0F checkpoint lists open boundaries.

### P0F continuation · paper observations

In One chart the eight most recent prints remain a display sample. The full-window panel uses strictly bracketed receipt times across up to 64 retained books. Estimated prints and prints in a book receipt millisecond are excluded. Persistence counts consecutive observations with the same best price. The overlap is the smaller of a same-price reduction and eligible opposite-side quantity. It is neither a fill nor an individual order lifetime.

ORB study uses completed five-minute bars. A return inside invalidates the previous outside direction. A retest touches the edge and closes outside on the same side. A missing interval interrupts classification. Structure labels describe adjacent bars. Paper plan offers an optional premium cap including entered friction, explicit depth filtering, reasons by contract and shock tables at 5, 15, 30 and 60 minutes. Its estimates cannot establish exit liquidity.

The main card and expanded checks use one decision state. An independent file without linked depth is blocked for guidance but remains available for research. The report does not certify futures aggressors, costs, fillable lots or validated historical advantage.

## P0F relay and paper evidence

Status is PARTIAL. This code ships dormant. The India launcher does not open a live feed. No token or broker endpoint is consumed. Do not use the legacy snapshot bridge as this relay. Its compatibility is unverified.

### Host boundary

- [Dhan adapter](backend/gex-dhan.ts) uses the documented [market packet layouts](https://github.com/dhan-oss/DhanHQ-py/blob/main/src/dhanhq/marketfeed.py), [full-depth layouts](https://github.com/dhan-oss/DhanHQ-py/blob/main/src/dhanhq/fulldepth.py) and [chain fields](https://github.com/dhan-oss/dhanhq-skills/blob/main/skills/dhanhq/references/option-chain.md). The local envelopes below are project interfaces. They have no implied provider endorsement.
- Supply the dated Universe, segment mapping, exact tick, security ID, lot revision, underlying identity and evidence for OI and volume units. Use activeFutures to select eligible contracts and listedSeries to rank actual listed intervals by expiry. Switch to a new session on rollover. No automatic master download or rollover scheduler is installed. Cash spot valuation rejects MCX in this adapter. Preserve the independent MCX archive model.
- One RelayClient per physical packet sequence domain. Use a distinct feed for overlapping ticker and deep-book identities. Supply verified entitlements, depth-specific limits, retry and freshness settings. The host owns the monotonic poll scheduler and must explicitly authorize and enable the client. Heartbeat only proves transport activity. Session checks observation ages separately. On invalidation clear prices, REST replies and books for every affected session. Resume with fresh snapshots and separately proven session sequence continuity or a policy-pinned reset.
- The optional loopbackPort sends subscription groups with depth and request to /p0f/market. It accepts concatenated unnumbered packets, a single base64 packet with string sequence and channel, heartbeat text, or an error status. POST /p0f/optionchain expects an exact request echo plus body and clock. The latter must carry observed, available and oiObserved as integer nanosecond strings. No reliable OI time means no qualified chain. Feed limits and OI cadence must come from the authorized service. Require local access controls, origin checks and relay-side authorization before deployment.
- A verified Phase 3 projection must accompany linked depth. RelaySession compares identity, tick, receipt and projected quantities, prices and order counts. The existing Session then checks completeness, freshness and dataset binding. No synthetic Rust output is generated by the adapter. The tests use explicit synthetic projection fixtures.
- A live host must supply trusted master binding, a genuine bounded relay, session reset policy and clocks, projection producer, calendar, classified trade source, historical and fee evidence, and publication to the linked chart. These deployment steps have not been qualified. Unknown sequence coverage and missing data keep the decision blocked.

### Paper review

Open Eight paper checks in the existing cockpit. A local JSON file follows DecisionEvidence in [the paper engine](backend/gex-paper.ts). It must match the report inputHash, capture, futureKey, asOf, dataset and epoch. The UI evaluates it only on the full linked signed OI view. The evaluator accepts no boolean pass overrides.

- The tape section requires contiguous source-classified futures prints in receipt order with unique IDs and exchange clocks. The window is open at start and closed at through. Identical repeats count once. Conflicts, estimates and gaps invalidate that gate. LTP, LTQ and book movements never become verified trade sides. VWAP, dispersion and 70% volume-profile rows describe the supplied interval.
- Execution requires a dated cost and slippage policy, explicit units, depth at both touches, a maximum spread and debit, current OI, volume, bracket and time horizon. The table compares modeled long premiums. Available size can disappear. A stop is never a guaranteed fill.
- Research needs matched ORB and ORB+P0F records from earlier sessions, observed exits or explicit abstentions, chronological windows and minimum sample policy. This is a comparison check only. The file is local and unsigned. Numbers, declared coverage, provenance and calibration still need independent review. Synthetic passes demonstrate code paths only.
- The twelve setup rows use completed candles. Wall and zero tests use a reference known at bar start. I and J require aligned futures depth and classified prints. K uses experimental score thresholds. Rows are observations, not twelve independently validated execution plans.

### Reproduce offline

Run `node --experimental-transform-types --test tests/gex*.mts` and `npm run typecheck` with the existing project dependencies. The transport test binds a temporary 127.0.0.1 port only. Test inputs and rejection cases are in [the relay tests](tests/gex-dhan.test.mts). No broker test, execution service or performance qualification is included.

### Linked decision qualification

The linked runs used separate synthetic CE and PE premium charts. The nested decision details open after evidence import. Chronological replay can continue displaying a prior report within its age limit, but a different premium receipt, ambiguous nanosecond, missing native book or changed epoch cannot reuse its paper decision. The linked checks require a complete matching capture and matching projected rows. A stale paper decision disappears on seek. A return to the exact receipt re-evaluates the evidence.

For European cash-spot scenarios the discounted difference S exp(−qT) − K exp(−rT) must lie between call bid minus put ask and call ask minus put bid. The check requires matched expiry, strike, settlement, lot, depth and quote times under the existing freshness policy. A rejection means the pair is unsuitable under the current model. It does not imply an arbitrage, a bad exchange quote or an observed fill. The check is separate from the MCX archive path.

The browser proof covers a synthetic matched book and independent rejection cases for data health, completed close, room, classified flow, unsigned mode, depth, risk budget and future outcomes. An unsigned local evidence file cannot authenticate its source. The positive historical check used two simulated held-out observations. It only proves that the branch runs. Real-world validation, event classification and profitability are open. No credential or live integration is activated.

## P0F final offline build — classifier and charge attribution

PASS in the original linked chart with synthetic data. PARTIAL for provider integration. The classifier name, source status, broker reference, contract, quantity, individual charge lines and total are visible under Eight paper checks when matched. Slippage is a separate estimate. No approved real classified tape or broker charge note was supplied. No live activation.

The offline India Vite build and typecheck passed. 82 GEX tests passed. Linked CE and PE simulations each exercised all eight checks, including rejection cases. Independent repricing and microprice checks passed. The synthetic MCX board used three expiries on one future, 25 strikes each. The relay host renewed the selected catalog revision and retired a stale socket in simulation. This does not verify provider entitlement, production renewal, fills or real results.

### Relay publication and source contract

- backend/gex-dhan.ts implements the opt-in DatedRelay host, RelayClient, ChartPublisher, mcxBoard and publicationCopy. A separately authorized host supplies a dated catalog, capability policy, bindings, monotonic polling and relay port. Publish complete snapshots to a host-owned buffer, retaining independent sessions on rollover. Missing or expired catalogs stop processing. No background broker connection or automated master download is enabled.
- ONE-CHART accepts an explicit launch fragment `#gex-copy=<sha256>` on HTTP 127.0.0.1 only. Relay copy fetches the uncompressed, length-delimited /api/v3/gex/publication snapshot from that origin, without redirects or credentials. The external host must provide this route and a separately trusted digest. The browser test uses an ephemeral synthetic route. Original file imports remain available for unverified research.
- The host takes a separately pinned normalized proof. It binds the paper record to the report input, dataset, clock, future and contiguous venue-side sequence range. The receipt gives the instrument key, declared units or lots, quantity, availability and entry/exit paise. The audit supplies classifier, broker, redacted reference, synthetic or contract-note kind and individual INR line items in integer paise per side. Totals must reconcile with the paper fee inputs. Match only that contract. No inference from quote ticks, guessed direction, tariff defaults or extrapolation to other sizes. Direct unverified imports remain paper-only.
- A SHA-256 match checks integrity. It cannot verify a supplier identity or authenticate a broker statement. Only normalized copies are supported. Do not publish raw account statements or identifiers. Actual use needs an approved independently checked trade-source export, dated unit specifications, itemized contract note and matching execution evidence. Later statements cannot inform an earlier replay decision.
- MCX uses quoted IV with Black-76 and the declared future, not equity spot. Each board uses one future. Different underlying futures require separate bindings. Reject a stale or incomplete series. MCX paper decisions and live operation remain unqualified.

## Controlled ORB market-data check · 29 December 2026 IST · PARTIAL

Read-only snapshots from the user's existing ORB market bridge reached the original India chart in isolated Chromium. Only the sampled MCX GOLD future 559933, expiry 2027-02-05, five levels, was verified. This supersedes the offline-only status for that path alone. No new broker session, subscription changes, recorder operations, orders, installs or deployment.

- VERIFIED — Four accepted live snapshots in the final run. Independent bid/ask math agreed on spread, imbalance and microprice. The first 15 completed provider minutes gave 125022 to 125449. Three cursor jumps were marked as gaps. No continuous tape claim. Simulated disconnect in the isolated buffer held the guide. It recovered on the first accepted book. Five saved windows from an earlier sample matched in historical ONE-CHART.
- FAILED — The local expiries action returned HTTP 400 (Select an available MCX future) even though directory search matched the current ID. The bridge report does not establish an exchange or broker rejection. No substitution of another expiry or security.
- PENDING — Matching chain, CE/PE, basis, live GEX and Greeks, classified trades, absorption, fees, slippage, live premium risk, entitlement, rollover and provider reconnect. Decisions remained BLOCKED. Long-run memory, event completeness and physical GPU qualification remain open.
- Build and typecheck passed. 84 GEX tests passed in the full local rerun. Python ORB tests passed at 5/20/200 levels with invalid inputs, duplicate handling, clock and reset checks. No production readiness claim.

### Read-only ORB stream and guide

backend/orb20.py validates the status, market session, contract, ladder, last trade and receipt times before updating the history cache. The stream emits the declared session opening time in milliseconds for supported same-day session windows. A conflicting same-cursor book holds the stream. A later cursor or new stream is required for recovery. Quantities and order counts outside the browser's unsigned 32-bit range are rejected. A cursor gap is evidence of missing observations in the sample, not an exchange sequence.

src/app/dhan-source.ts uses the existing /stream path. In ORB mode, expand ORB evidence · paper only. It shows the instrument, separate book and last-trade clocks, observed gaps, the opening range, last completed 5-minute close and conditional invalidation. A stale stream holds the chart. src/app/gex-cockpit-model.ts shares openingRange with historical ORB windows. It uses only consecutive completed minute bars up to the book time. The sampled guide caches one range per provider revision, opening time and minute. Historical replay suspends the current guide. A price break cannot qualify an options setup alone.

The test host exposed only static application assets and the application's existing stream on a temporary loopback port. A separate isolated read-only browser used the existing local market snapshot request, with credentials omitted. Directory and expiry checks were separate. A simulated loss changed only the local copy of connected status. The normal companion launcher and original recorder were never used. The separately approved P0F socket/REST relay contract remains distinct. Its late-open, authorization and silence checks now run at callback time, before accepting messages or delayed REST replies.

Five retained windows of 1,200 observations each, iterated 20 times, gave matching input and result hashes before and after removing unused weighting work from intermediate ladder validation. One short run measured 620.43 to 582.00 ms wall time, 782 to 782 ms total process CPU and 118419456 to 117383168 bytes ending RSS. These are observations, not statistically established gains.

## India chart data handoff and local audits • 31 December 2026

Local candidate only. The earlier static publication did not enable this backend. The installation and any live connection require separate approval.

### Equity session publication

- The trusted producer is the existing `DatedRelay.publish` / `ChartPublisher.write` path in `backend/gex-dhan.ts`. Feed its complete single-line RESEARCH reports to the new `scripts/gex-session.mts --publish <private absolute directory> <independent policy SHA-256>` mode using Node with `--experimental-transform-types`. This mode consumes standard input. The existing offline master/session CLI remains separate. It cannot establish spot identity by itself.
- Each report must carry an exact NSE_EQ or BSE_EQ spotKey, matching FNO segment, policy, complete priced options and advancing source time. Each universe or policy change needs its own operator-approved binding. The publisher calls readReports, verifyExposure and publicationCopy. A single writer replaces current.gex in the dedicated directory. Each file contains 64 lower-case hex digits, LF, then the unchanged UTF-8 publication. An invalid report replaces the handoff with BLOCKED. After a producer stops, the final packet expires by its own validity window.
- The existing Python chart host accepts an optional `--cash-link <private absolute directory> <independent policy SHA-256>` pair. Use an access-controlled local directory outside the served UI with only the designated producer allowed to write. Do not select a directory containing an unrelated current.gex. The checksum detects changes in transit. It does not authenticate an untrusted producer. A live producer, authorized data, calendar, real OI timestamps and valid unit evidence remain necessary.
- GET /api/v3/gex/publication reads a bounded packet on a worker thread. It checks the policy and bytes, source time, validity, open session, symbol, equity security ID, derivative segment and current buffer epoch. Cross-site requests are refused. It returns no-store and x-gex-sha256 on success. A stale, mismatched or changed selection returns 409. An absent or invalid handoff returns 503. No broker call is made by this endpoint. The browser separately recomputes exposure and waits for a compatible book.
- IDX_I ticker-only production ingestion remains separate. Never manufacture a traded index order book. Never repurpose 63863 replay publications as live inputs.
- Depth reads require three distinct canonical IDs, linked contracts and the active session generation. The browser transport timeout now leaves room for the existing 20-second relay request. A longer transport timeout does not increase the 15-second receipt lifetime. A single batch receipt does not certify exchange-time synchronization. Only allowlisted diagnostic categories may leave the bridge.

### Check records and audit commands

Use the existing Check records button with local JSON, or the audit modes of scripts/gex-mcx.mts. Imports are separate from the trading decision. The offline examples in the evidence ZIP are synthetic. Do not treat their ratios as provider specifications.

- `--oi <dhan.json> <mcx.json>` compares final open interest. Each input is an array with day, symbol, expiry, strike, right, oi, source and stage final. The exchange input must declare unit lots. The UI takes an object with kind oi, dhan and mcx. Raw counts retain their original mismatch status. A constant integer ratio needs at least two paired days, positive CE and PE observations, distinct sources and no missing keys. Never apply a ratio to other contracts or monetary exposure.
- `--depth-units <dhan.json> <mcx.json>` compares separate, contemporaneous book records. Use kind depth-units in the UI. Each record identifies day, symbol, expiry, strike, right, security id in id, revision, exchange time as a decimal nanosecond string in time, side bid or ask, level 1 to 5, price, tick, quantity and source. The independent comparison source must specify lots. Require a single revision and both bid and ask for the same CE/PE pair and time on two days. End-of-day OI cannot verify depth quantities.
- `--flow <tape.json>` checks a supplied classified option pair. See optionFlowAudit in backend/gex-mcx.ts. Require classification venue-side, complete coverage, reported units, start and through in nanoseconds, separate CE/PE keys, ticks and sequence endpoints, plus an explicit reference, windowSec, baselineSec, k and minQuantity. The right-closed test window follows at least twelve non-overlapping reference windows. Use only continuous, complete, per-instrument sequences and trustworthy coverage evidence. The classifier rejects non-classified trades and duplicate prints. Flat variance has no finite z-score. A passing file check establishes internal consistency only. It cannot certify venue provenance, calibrate thresholds, trigger an alert or qualify a paper setup.
- The [DhanHQ Python SDK Full packet parser](https://github.com/dhan-oss/DhanHQ-py/blob/main/src/dhanhq/marketfeed.py) exposes five rows, OI, last quantity and last trade time. It does not establish the aggressor side of each print or the needed exchange quantity conversion. The review reused the local code. No third-party installation or source copy was needed.

### Estimated option flow and activation update • 31 December 2026

The local candidate described above has since been published as index-BmlbMBOM.js. The optional stock route is installed but unconfigured. The passive 18108 launcher currently has no stock policy or cash handoff. A trusted source and an independently supplied policy binding remain necessary.

Use Check records with kind estimated-flow or scripts/gex-mcx.mts --estimated-flow <file>. The normalized example in India-live-evidence.zip is synthetic. Supply segment, symbol, expiry, strike, source, unit reported, start and through as whole-second nanosecond strings, and the same explicit burst policy as the classified audit. Each CE and PE leg needs a distinct contract key, right, tick, stable stream label and one sample in each successive right-closed one-second bucket including the initial baseline. Each sample carries epoch milliseconds received and time, cumulative volume, last quantity, price, bid, ask, bidQty and askQty. Reject missing buckets, invalid spreads and inter-leg receipt differences above 500 ms. The submitter is responsible for contract provenance and stream continuity. Start a new file on reset.

The calculation follows the existing ORB high-water and previous-book rules. Only increases above the high watermark count. Limit attribution to the smaller of the increase and last quantity, leaving missing or stale trades unknown. Compare eligible prices with the previous spread, then use tick direction inside. Pressure equals estimated signed volume divided by captured volume. Counter corrections suppress both bursts. Volume and signed burst windows are receipt-based and use the shared quantityBurst statistic. No alert, monetary conversion, order or decision gate can be enabled by this file. The current GOLD chain lacks the continuous one-second option observations needed for this estimate.

## Independent depth and session checks • Dd1As7qG

Use Check records with a local JSON file of kind depth-batch, or run node --experimental-transform-types scripts/gex-mcx.mts --depth-batch FILE. Supply source, chain (the unmodified orb-mcx-v1 record including generation), batch (commodityDepth shape plus the corresponding generation), futureTick from the applicable master and asOf as the captured evaluation clock in milliseconds. Use an independent authorized export. Preserve the original receipt and last-trade clocks. Never substitute today's time. The synthetic test example is offline-inputs/p013-books.json in the evidence ZIP. That example uses a historical GOLD chain and simulated ladders.

The parser derives option IDs and ticks from the selected listed pair and checks the contract, receipt, sides and generation. It rejects stale input, crossed sides and invalid quantities. Five rows on each side of all three books reports complete shape only. The submitted future tick, generation, times and file provenance need independent authentication. These files never populate live quotes or authorize paper execution.

Use matching revision strings on all final OI rows for a single contract revision. If only some rows carry the field or revisions conflict, the diagnostic ratio is unavailable. Older records without any revision remain exploratory. Reported OI, depth quantity, lots and currency are separate. Duplicate last-trade times contribute no new estimated direction.

The cash writer expects one trusted session per invocation and adjacent ordinals after its first row. A changing spot key, contract binding or missing ordinal invalidates the output. The launcher still requires a genuine upstream writer and independent pin. A rejected writer needs a newly validated stream. Do not connect replay reports to a trading host.

The native desk keeps approximately 61 minutes of detailed profiles and an in-memory archive of earlier level and heat values for the current scope. Each scope caps cell storage at 32 MiB and 4096 older samples. Summary retention ends on reset, scope eviction or reload. The archive carries no executable quotes. Detailed replay and the local marker cache retain their earlier limits. Missing intervals stay blank. One pressure sample per second supports a 30-minute trail without holding every book.


### One Chart session and flow review · 31 December 2026 IST · index-mgDgV0M0.js

For local review only. Check records accepts kind futures-tape (CLI --futures-tape) with classification venue-side, coverage complete, reported units, segment, symbol, expiry, source, start and through as nanosecond strings, and contract with right FUT, segment-qualified key, tick, first and last sequence strings and classified trades. File claims are unverified. Never use this output for guidance.

For estimated-flow, supply matching CE and PE one-second samples including the initial reading and a complete baseline of at least 12 windows. The duration must be a whole number of windows on one IST date and fit the 4 MiB browser import limit. Check records then Review bursts checks symbol, segment, expiry, strike, IDs, tick, continuity, initial and final volumes and bracketing observations within one second. The chart must have detailed observations from this run. Latest or Dismiss exits review. Unknown volume remains unknown. EST marks show the first window of each burst run with visual spacing. No execution price is implied.

Gamma alerts and gamma sound both default off. Enable both and the chart Sounds control for a chime. No sound is promised on muted or locked browsers. The native heat and regime archive uses the same origin, trading date, generation, model and contract fingerprint. It needs a fresh matching observation. Detailed cache lasts 61 minutes. Older compact samples use a rolling day of disk retention and up to 4,096 entries or 32 MiB of heat cells per loaded scope. This cannot recover unobserved minutes. Cached samples carry no authority for current quotes, trading decisions or audible alerts.

### Shared option delivery 2027-01-01 IST - One-Chart-shared-options.zip

## Independent MCX handoff

The candidate chart host offers two mutually exclusive launch options in passive map mode. Both are off by default. The independent option --option-link points to a private directory outside the web root. The trusted local publisher must atomically replace current.mcx there. Do not place credentials or private account records in this file. It is market data visible to clients of the chart host.

Use 64 lowercase hexadecimal SHA-256 digits over the exact UTF-8 JSON body followed by LF and the body, at most 32 MiB. This detects corruption. It does not authenticate the provider. Use the existing depth-batch shape. Supply kind = depth-batch, a nonempty source, asOf in epoch milliseconds, futureTick, the full orb-mcx-v1 chain, and batch. The generation must match the currently observed ORB session. The selected future, expiry, chainAt, strike, verified CE and PE security IDs must match. The batch includes generation, symbol, future, expiry, strike, ce, pe, chainAt, received_at_ms and books keyed by the three IDs. Bids and asks are arrays of up to five [price, quantity] levels in best-first order. last_trade_time is optional in DD/MM/YYYY HH:mm:ss IST format.

Each option book may include trades, an oldest-first array of up to 128 individual prints with exactly key (the leg ID string), id (a unique source trade ID), at (epoch ms), price and qty (positive reported integer quantity). Supply recent prints only. Source times must not exceed receipt. The chart checks the tick and discards invalid input. Side is unknown. Omit trades if only a quote is available. No quote, volume change or last-trade clock is converted to a trade. The UI shows at most eight recent rows for the selected side. This is a rolling window, with no full-session completeness claim.

The other mode, --shared-options, reuses the ORB commodity routes. It would issue read requests to the relay, so leave it disabled under a no-relay instruction. It can provide quote snapshots only. The independent option path still requires an existing fresh passive ORB underlying. It cannot change that instrument, broker subscriptions or the separate ORB app. For cash, keep the existing --cash-link current.gex publication and policy pin. A stale or absent publisher blocks that market.


### Linked chart selection | 1 January 2027 | offline candidate
Reused DatedRelay, ChartPublisher, OptionHub and native chart analytics. Explicit derivatives require matching contracts and paired options. The independent writer supports catalog pins and validated MCX batches. The selected premium or future stays on its own axis. No signal or paper gate was enabled by this link.
Evidence in One-Chart-linked.zip. Build index-DoQBjPLI.js, typecheck, Python host suite and 117/117 focused Node tests passed. Eight synthetic NSE/BSE cases on each browser path, plus a captured GOLD chain with simulated depth and prints on both paths. Twelve linked tabs checked for the embedded GOLD case. The live host returned stale SBIN and cash HTTP 503 at 18:55 IST. This candidate was not deployed. Independent provider, valid contract policies, actual trade source and market-hours checks remain open.

The existing single-policy --publish path remains valid. The private --publish-linked mode of scripts/gex-session.mts accepts normalized india-session-v1 lines or validated depth-batch JSON lines via trusted stdin. Its directory must be private and outside the UI. Use the independently provisioned policy digest or catalog:<sha256> of the exact policies.json bytes, an array of distinct policy digests. Use the identical pin with the chart host cash-link setting. The producer invalidates the other market file on changes. Never target a shared relay or put test files into a live input directory.
The optional DatedRelay follow callback reads a cached fresh chart identity with an epoch and instrument. It requires an authorized independent port, dated revisions, a verified spotKey and spotTick for equity/index universes and futureLot for explicit futures. It does not start a provider. Its MCX research snapshots are not 5-level batches. A validated orb-mcx-v1 chain plus matched depth-batch and actual execution IDs are required. Missing fields must stay missing.


### One Chart after-hours publication 2027-01-01 · index-CAfhnxTG.js
Published both local sites with verified backups and rollback rehearsals. The 18108 chart host alone changed from PID 32784 to 28900. The dashboard stayed on PID 17004. The connected selection remained SBIN. The chart reader was open but stale, sequence 134659. Real ORB selection, recorder, shared relay and subscriptions were unchanged.
The Premium and Guide panels had no main chart container before a fresh book arrived. Their fallback position covered controls and was clipped by the toolbar. The revised CSS anchors them below it and permits overflow only in that case. Linked studies use a fallback panel if the heat pane is absent.
79/79 HTTP files verified per site. Three widths, pointer targets, both premium buttons, eight blocked checks, all 12 linked views and replay separation verified with the deployed pages. TypeScript and 117 focused Node checks passed before the last CSS-only adjustment. Final build and browser checks passed. A large bundle warning remains.
Offline review at http://127.0.0.1:18296/ uses captured and synthetic fixtures, test depth and prints, and fixed clocks. Its adapter replaces the two localhost origins only in its own responses. It is temporary and does not update the normal sites. Independent market-data inputs and full-session live acceptance remain open.


### Independent Dhan handoff · 2027-01-01 offline integration
The adapter reuses ORB transport, NSE options, MCX commodity_chain, linked_expiries, option rows, candle parser and Full decoder. BSE and IDX_I use the original transport with the pinned venue and security ID. scripts/gex-follow.mts drives DatedRelay from the passive chart identity. scripts/gex-session.mts now supports --prepare-linked and --publish-linked with --follow. ChartPublisher supplies current.gex and the MCX adapter supplies current.mcx to OptionHub. Stale selections revoke both.

Offline verification covered 127 focused Node checks, eight provider tests, the Python host suite, typecheck, the India build and eight fixture selections. Both CE and PE controls worked. Exact execution coverage, live inputs and deployment remain open. See Independent-provider-verification.md and Independent-provider-evidence.zip.

## Configuration for a future authorized session

Keep handoffs outside the static sites. A manifest has port, masterRoot and revisions. Each revision contains available, validFrom and validUntil as decimal nanoseconds and series for one venue, underlying, trading day and calendar. Each series uses the existing dated session policy fields, including futureId, futureEnd, settlement, open, close, quote ages, model and evidenced OI units. Add spotKey and spotTick for cash or index series. An indexSource is required for IDX_I. Select eligible expiries in settlement. Use independent, reviewed, dated inputs. Never substitute fixtures for these.

1. The gex-session CLI uses Node --experimental-transform-types and --prepare-linked MANIFEST SHA256 PRIVATE_DIRECTORY. This offline step creates provider.json and policies.json. Verify both hashes against the approved input.
2. The chart host supports --map-only --option-link DIRECTORY --cash-link DIRECTORY catalog:HASH. The staged recovery launcher accepts GEX_PRIVATE_HANDOFF and GEX_POLICY_CATALOG. Its initialization was tested separately. Preserve the existing recovery data during any approved handover.
3. Only after distinct authorization, entitlement and account-wide capacity are verified, the adapter accepts --enable-market --orb-app ORB_APP --port PORT --plan PLAN --sha256 HASH. MCX additionally requires --mcx-links and --mcx-sha256 for a pinned unpacked MCX instrument list compatible with ORB mcx_links. Only the separate adapter process should receive GEX_DHAN_CLIENT_ID and GEX_DHAN_ACCESS_TOKEN. Never put secrets in the chart, plan, logs or chat.
4. The writer accepts --publish-linked DIRECTORY catalog:HASH --follow PLAN SHA256. It follows fresh independent /source selections from 18108. The private adapter serves /p0f/market, /p0f/optionchain and /p0f/opening. It uses a single upstream socket, at most 100 instruments per batch and 5,000 per socket. The writer rotates expiries with a minimum 3.1 seconds between requests. Missing prices, invalid IV, incomplete cash chains, expired policies or missing MCX parent proof can withhold output.
5. Verify advancing sequence, receipt times, last-trade times, matching IDs, expiry, strike and tick on both live views. Recheck calculations, reconnects and session stability. Leave execution and paper checks closed until independently supported.


### Published India frontend · 2027-01-01 21:04 IST · index-B82z5I-a.js
Both localhost charts now serve index-B82z5I-a.js. All 80 HTTP files matched per site, including the established 63863 HTML wrapper. Both 79-file backups passed isolated upgrade and rollback rehearsal. Older static assets remain available. Only 18108 restarted, from PID 28900 to 39428. The 63863 dashboard stayed on PID 17004. Both recovery launchers restored the saved state offline. After restart, the chart caches retained 300 RELIANCE and 1,200 SBIN frames.

Chromium verified the direct and embedded chart, CE and PE controls, Premium and Guide, eight checks and three viewport widths. All twelve linked panels opened with stale data blocked. The replay view stayed separate. No JavaScript errors were observed. These checks do not verify market calculations during trading hours.

The last check showed stale SBIN at sequence 134659, the passive reader open, independent options mode and the cash publisher unconfigured. No live Dhan connection was attempted. The five-socket limit is per user. Free capacity, a separate authorized session, a verified current policy catalog and MCX contract links remain prerequisites. The test catalog was excluded. No recorder, relay or subscription changes were made.

## Cash catalog and publisher | 2027-01-02

The offline daily importer now accepts python -B backend/phase1_master.py ROOT DAY --source CSV --cash-catalog --tick-unit paise --index-tick-unit INR when those units have been confirmed. Use an empty private root and the actual effective ISO day. The strict original import path remains unchanged. Save the original raw CSV separately and check its digest against DAY/cash.json. The catalog records stock and index feed IDs, exact futures, paired dates, flagged gaps and exclusions. Match the index on the same venue and symbol using its INDEX record. A derivative parent code is insufficient for an index feed.

For scripts/gex-session.mts --prepare-linked, set the top-level cashCatalog field to the reviewed SHA-256 of DAY/cash.json in the dated manifest. Keep masterRoot pointed at ROOT. The pin covers one effective day. A dated cash series still requires explicit day, underlying, segment, futureEnd, settlement map, exchange calendar, open and close, quote and OI age limits, OI unit and evidence, and the other existing session policy settings. Use approved session clocks. The loader fills master, futureId, spotKey, spotTick, indexSource for indices and recognized weekly/monthly expiryKinds. Conflicting bindings or missing dates fail closed. The manual bindings for older manifests remain supported.

No live activation follows from creating a catalog. A verified private plan, genuine unit evidence, isolated entitlement, a fresh chart selection and a reviewed handover remain necessary. In a separately authorized activation, pass the private directory and the catalog pin returned by --prepare-linked to the launcher via GEX_PRIVATE_HANDOFF and GEX_POLICY_CATALOG. The latter is the policies.json pin prefixed with catalog, distinct from the cashCatalog input digest. Leave credentials outside the host. Never reuse the 2 January test sessions.


## Source audit · pass 2

[Current checkpoint](../../../../2026-12-30/approved-continue-the-existing-options-gex/outputs/START-HERE.md). 20–97 validates policy and increasing clock. Per-pin ordinal continuity starts after first packet. Each file replaced separately. Follow mode blocks both outputs on exit. Plain stdin EOF can leave last packet until stale. 103–135 supplied continuous session is not exchange certification. 166–182 prepare-linked writes two exclusive files sequentially. Failure on policies.json can leave provider.json alone. 37–54 pinned ORB loader. 75–119 request 15/21, index depth zero only. 357–475 one socket owner, peer and selection checks, path cooldown, 429 contention. Generic 502 loses cause. Receipt time cannot establish exchange observation. 262–349 completed one-minute history, last eligible plan within eight days, ID recheck before replace. 532–536 requires absolute private handoff beside plan. No quota proof. Static evidence only.
