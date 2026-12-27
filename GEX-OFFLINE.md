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
