# DepthLens offline Dhan replay

Use the same synthetic Parquet exports as the shared recorder tests. This path needs no broker, market connection, account, token, original recorder, or Hyperliquid download. It leaves the stock Hyperliquid route and its database separate.

From this repository root, use Rust 1.95 with the workspace Cargo cache, Python with PyArrow, Node 24 and pnpm 10.6.3.

    cargo build --offline --locked -p analytics --bin dhan --target-dir target/dhan
    python dhan_import.py ../test60/depth.parquet target/dhan/example.json
    cd apps/web
    node node_modules/next/dist/bin/next build --webpack
    node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3387

Open http://127.0.0.1:3387/dhan and select the example.json file. Use a new destination name on each export. The client reads the selected JSON on the device. The importer accepts one instrument per file and ordered UTC-aware observations, with a limit of 10,000 snapshots and 200 levels per side. The file picker accepts exports up to 64 MiB. Use smaller slices for large books. All timestamps display in UTC. Both synthetic and recorded data use their original instrument identifiers. Only synthetic exports have been tested.

The Rust analytics module computes the observed spread, midpoint, concentration and hypothetical 100-unit buy against each static snapshot. No order gets sent. Futures lot sizes, delays and fees are outside that simulation. The play control advances at two observations per second, preserving record order, not market speed.

Verification from this repository root, with Python Playwright and Chrome for the UI check:

    python verify_dhan.py ../test60/depth.parquet
    python verify_dhan_ui.py ../test60/depth.parquet

Both scripts accept multiple files. The first compares every level and tests rejection of a locked book. The second starts Next on an ephemeral loopback port, exercises the actual browser controls, tests invalid input and closes its own server. The Next standalone deployment warning concerns serving from a copied build. The checks use the built project in place with all dependencies installed.
