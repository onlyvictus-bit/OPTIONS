# India terminal for Windows x64

## Offline Phase 3 candidate

Setup also compiles the Rust phase3 example used to validate typed Parquet bundles. After rebuilding, verify runs the existing replay suite and [the paired chart check](backend/phase3_check.py). Test builds the Node checks and runs the adapter and column tests alongside the backend suites.

With the local server running, open [synthetic full depth with typed columns](http://127.0.0.1:18148/?feed=raw&key=synthetic-memory&binary=1&speed=10&transport=columns) or [saved top 20](http://127.0.0.1:18148/?feed=raw&key=synthetic-sync&binary=1&speed=10). Allow about two minutes per contract for the paired chart paths at 10x. Verification runs CE and PE sequentially. The default server demonstrates CE. Only synthetic memory supports this column mode. The default transport and recorder remain unchanged. Raw sizes have unknown physical units. No live subscription or database migration is required.

### Additional typed replay

After the India build, use the existing environment to start the optional local fixture.

    .\.venv\Scripts\python.exe -B backend/phase26_server.py --bundle

Open [typed saved top 20](http://127.0.0.1:18148/?feed=raw&key=synthetic-sync&binary=1&speed=10&transport=bundle). This flag generates and verifies a temporary typed bundle. The worker consumes the restored rows. The original saved route remains available. Default startup skips bundle export and eager column serialization. No real data selection is supported by this fixture. Verification covers the three routes per option.

## Setup

Extract the entire repository in a fresh short path such as C:\dev\OPTIONS. Use PowerShell in the extracted root. Install Python 3.14 x64 (python on PATH), Node 24 with npm, Rust 1.95 stable MSVC with Cargo, Visual Studio 2022 C++ Build Tools and a Windows SDK. For the optional separate research dashboard also install pnpm (tested with 9.15.4, upstream specifies 10.6.3). Setup downloads packages and a Playwright Chromium browser. npm ci replaces the local node_modules. No keys or databases needed.

    .\India.ps1 setup
    .\India.ps1 verify
    .\India.ps1 test
    .\India.ps1 run

If Windows blocks the downloaded script, review it and use Unblock-File .\India.ps1 where permitted.

After startup open [200 levels in memory](http://127.0.0.1:18148/?feed=raw&key=synthetic-memory&binary=1&speed=10) or [20 retained levels](http://127.0.0.1:18148/?feed=raw&key=synthetic-sync&binary=1&speed=10). Speed accepts integers from 1 to 10. Use Depth replay seek and Latest depth. Ctrl+C stops the server and discards the temporary fixture. The experimental renderer adds &gpu=dirty. No physical GPU performance guarantee.

Verify exercises both streams in the original application, compares the top 20, seeks, exports a GIF, checks DepthLens ingestion and rejects a locked book. Evidence goes under outputs/phase26. Test runs the backend unit tests. A book midpoint is not an executed trade.

## Optional separate DepthLens dashboard

After setup run .\India.ps1 depthlens once to build and test the Next.js /dhan interface, then .\India.ps1 research. Open [DepthLens](http://127.0.0.1:3387/dhan) and load the generated example.json printed by the command. This route reads a local export. The regular Hyperliquid dataset downloader and Rust Axum server are independent upstream tools, unnecessary for the India dashboard. Their sources and lockfiles are included. The test Parquet fixture contains programmatically generated SYNTHETIC books only.

## Included source

* Root frontend derived from Karlheinzniebuhr/LiquidityMapperFast 04e38f663e, MIT. backend/hyperliquid-market-depth-analyzer derives from ranajahanzaib/hyperliquid-market-depth-analyzer bcedd53dd6, MIT, with local Dhan changes. Both licenses are retained.
* backend/recorder/app contains offline parsing and daily journal code from the isolated copy. The feed module is restricted to packet decoding. Phase 2.3 handles validation and subscriptions, 2.4 handles journal and Parquet storage, 2.5 handles ordered replay and the local rule VM, 2.6 serves the UI. backend/phase2 links the local DepthLens Rust analytics crate. Storage uses DuckDB and PyArrow.
* No keys, vault, live broker session, original recorder, personal recordings or external ORB application. orb20.py is a separate optional bridge for a compatible user-supplied local ORB page and snapshot service. Normal setup and replay never launch the companion or require ORB. The unrelated GEX research endpoint is excluded. This distribution does not enable live trading or broker login.
