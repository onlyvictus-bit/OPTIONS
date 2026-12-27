"""Optional instrument.json for a sealed archive. CLI creates offline fixtures only."""
import json
import math
from datetime import date
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory


def metadata(folder, decoder):
    path = Path(folder) / "instrument.json"
    if path.is_symlink():
        raise ValueError("linked instrument metadata")
    try:
        with path.open("rb") as f:
            raw = f.read(8193)
    except FileNotFoundError:
        return {}
    if len(raw) > 8192:
        raise ValueError("oversized instrument metadata")
    data = json.loads(raw.decode("utf-8"))
    if (not isinstance(data, dict) or data.get("exchange_segment") != decoder.segment
            or data.get("security_id") != decoder.sid
            or data.get("tick_size") != float(decoder.step)
            or type(data.get("tick_size")) not in (int, float)):
        raise ValueError("instrument identity mismatch")
    kind, name, lot = (data.get(k) for k in ("instrument_type", "symbol", "lot_size"))
    if (kind not in ("equity", "future", "option", "commodity")
            or not isinstance(name, str) or not name.strip() or len(name) > 96
            or not name.isprintable() or any(c in name for c in "<>")
            or type(lot) is not int or not 0 < lot < 2**31
            or (kind == "equity") != decoder.segment.endswith("_EQ")
            or (kind == "commodity" and decoder.segment != "MCX_COMM")):
        raise ValueError("bad instrument metadata")
    result = dict(symbol=name, lot_size=lot, instrument_type=kind)
    expiry = data.get("expiry")
    if expiry is not None or kind in ("future", "option"):
        if (kind == "equity" or not isinstance(expiry, str)
                or date.fromisoformat(expiry).isoformat() != expiry):
            raise ValueError("bad contract expiry")
        result["expiry"] = expiry
    side, strike = data.get("side"), data.get("strike")
    if kind == "option":
        if (side not in ("CE", "PE") or type(strike) not in (int, float)
                or not 0 < strike <= 10**12 or not math.isfinite(strike)):
            raise ValueError("bad option metadata")
        result.update(side=side, strike=strike)
    elif side is not None or strike is not None:
        raise ValueError("unexpected option metadata")
    return result


# Deliberately synthetic identifiers and specifications, never broker defaults.
# segment, security id, requested depth, tick, populated rows, base price, lot, type, side
CASES = {
    "stock": ("NSE_EQ", "900001", 5, "0.05", 5, 1260, 1, "equity", None),
    "future": ("NSE_FNO", "900002", 20, "0.10", 20, 25000, 50, "future", None),
    "ce": ("NSE_FNO", "900003", 200, "0.05", 200, 135, 50, "option", "CE"),
    "pe": ("NSE_FNO", "900004", 20, "0.05", 13, 120, 50, "option", "PE"),
    "mcx": ("MCX_COMM", "900005", 200, "1", 117, 125000, 1, "future", None),
}


def packet(case, j, seconds):
    from phase1_packets import HEADER, ROW, SEGMENTS
    from recorder.app.dhan_feed import DEPTH_PACKET, FULL_PACKET
    segment, sid, depth, tick, count, base, lot, _, _ = case
    security = SEGMENTS[segment], int(sid)
    def px(offset):
        return float(base + Decimal(tick) * ((j % 11) + offset))
    def qty(i):
        return lot * (20 + (i * 13 + j) % 43)
    if depth == 5:
        rows = b"".join(DEPTH_PACKET.pack(qty(i), qty(i+1), 3, 4, px(-i), px(1+i))
                        for i in range(count))
        return FULL_PACKET.pack(8, FULL_PACKET.size, *security, px(0), 1, seconds,
                                base, j+1, 0, 0, 0, 0, 0, base, base+1, base-1, base, rows)
    def half(code):
        rows = b"".join(ROW.pack(px(-i if code == 41 else 1+i), qty(i), 3)
                        for i in range(count))
        return HEADER.pack(HEADER.size+len(rows), code, *security,
                           count if depth == 200 else j+1) + rows
    return half(41) + half(51)


def generate(root, name, samples=72, *, save_depth=20):
    from phase1_binary import Decoder
    from phase1_raw import Recorder
    case = CASES[name]
    decoder = Decoder(*case[:4])
    dest = root / ("synthetic-index-" + name)
    if dest.exists():
        raise FileExistsError(dest)
    spec = dict(exchange_segment=decoder.segment, security_id=decoder.sid,
                tick_size=float(decoder.step), symbol="SYNTH-" + name.upper(),
                lot_size=case[6], instrument_type=case[7])
    if case[7] != "equity":
        spec["expiry"] = "2026-01-27"
    if case[8]:
        spec.update(strike=25000, side=case[8])
    with TemporaryDirectory(dir=root) as tmp:
        stage = Path(tmp)  # keep the index in the final root namespace
        (stage / "instrument.json").write_text(json.dumps(spec), encoding="utf-8")
        metadata(stage, decoder)
        with Recorder(stage, case[:4], save_depth=save_depth) as writer:
            for j in range(samples):
                seconds = 1766547900 + j*5
                ns = seconds * 10**9
                payload = packet(case, j, seconds)
                book, = decoder.feed(payload, ns)
                if any(len(book[side]) != case[4] for side in ("bids", "asks")):
                    raise ValueError("fixture depth")
                writer.append(payload, ns, j+1)
        stage.rename(dest)
    return dest


if __name__ == "__main__":
    from phase1_raw import ROOT
    for name in CASES:
        print(generate(ROOT, name))
