"""Convert one offline Dhan instrument to DepthLens research data. No network."""
import argparse
from datetime import timezone
import json
from pathlib import Path
import subprocess
import sys

import pyarrow.parquet as parquet

ROOT = Path(__file__).resolve().parent
BINARY = ROOT / "target" / "dhan" / "debug" / ("dhan.exe" if sys.platform == "win32" else "dhan")


def convert(source: Path, output: Path):
    snapshots = []
    last_time = market = None
    reader = parquet.ParquetFile(source)
    if not 1 <= reader.metadata.num_rows <= 10000:
        raise ValueError("Select a single nonempty slice of at most 10,000 snapshots.")
    for batch in reader.iter_batches(columns=["dex", "coin", "time", "bids", "asks"]):
        for row in batch.to_pylist():
            dex, coin, ts = row["dex"], row["coin"], row["time"]
            if dex not in ("dhan_nse_eq", "dhan_nse_fno") or not coin or not ts or not ts.tzinfo:
                raise ValueError("Need Dhan segment, symbol and timezone-aware observation time.")
            instrument = f"{dex}:{coin}"
            if market and market != instrument:
                raise ValueError("Select one instrument.")
            if last_time is not None and ts < last_time:
                raise ValueError("Unordered timestamps.")
            last_time, market = ts, instrument
            book = dict(market=market, observed_at=ts.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"))
            for side in ("bids", "asks"):
                book[side] = [dict(price=l["px"], size=l["sz"], orders=l["n"]) for l in row[side]]
            snapshots.append(json.dumps(book, allow_nan=False))
    proc = subprocess.run([str(BINARY)], input="\n".join(snapshots)+"\n", capture_output=True, encoding="utf-8")
    if proc.returncode:
        raise ValueError(proc.stderr)
    rows = [json.loads(line) for line in proc.stdout.splitlines()]
    if len(rows) != len(snapshots):
        raise ValueError("Incomplete conversion")
    with output.open("x", encoding="utf-8") as stream:
        json.dump({"format":"depthlens-dhan-v1", "books":rows}, stream)
    print(market, len(rows), rows[0]["observed_at"], rows[-1]["observed_at"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    convert(args.source, args.output)
