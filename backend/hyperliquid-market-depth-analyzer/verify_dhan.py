"""Compare all levels in one or more synthetic Parquet exports to DepthLens output."""
from decimal import Decimal
import json
from pathlib import Path
import sys
import tempfile

import pyarrow.parquet as pq
from dhan_import import convert

if not sys.argv[1:]:
    raise SystemExit('Pass one or more synthetic Parquet source paths')
with tempfile.TemporaryDirectory() as tmp:
    for i,path in enumerate(sys.argv[1:]):
        source = Path(path)
        out = Path(tmp)/f"{i}.json"
        convert(source,out)
        actual = json.loads(out.read_text())["books"]
        expected = pq.read_table(source).to_pylist()
        assert len(actual) == len(expected) > 0
        for a,e in zip(actual,expected):
            assert a["market"] == e["dex"]+":"+e["coin"]
            assert a["observed_at"] == e["time"].isoformat().replace("+00:00","Z")
            for side in ("bids","asks"):
                assert [(Decimal(l["price"]),Decimal(l["size"]),l["orders"]) for l in a[side]] == [(Decimal(l["px"]),Decimal(l["sz"]),l["n"]) for l in e[side]]
            assert Decimal(a["metrics"]["spread"]) == Decimal(e["asks"][0]["px"])-Decimal(e["bids"][0]["px"])
        print("PASS", source, len(actual), len(actual[0]["bids"]),len(actual[0]["asks"]))
    broken = expected[0]
    broken["asks"][0]["px"] = broken["bids"][0]["px"]
    import pyarrow as pa
    bad = Path(tmp)/"bad.parquet"
    pq.write_table(pa.Table.from_pylist([broken]),bad)
    try:
        convert(bad,Path(tmp)/"bad.json")
    except ValueError as ex:
        assert "invalid Dhan book" in str(ex)
    else:
        raise AssertionError("Locked book accepted")
    print("PASS rejected locked book")
