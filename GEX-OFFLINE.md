# Indian GEX | Offline foundation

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
