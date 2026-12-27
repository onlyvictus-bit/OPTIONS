"""Offline decoder extracted from the isolated recorder copy."""
from typing import Any
import struct

FULL_PACKET = struct.Struct("<BHBIfHIfIIIIIIffff100s")
DEPTH_PACKET = struct.Struct("<IIHHff")

def decode_full_packet(data: bytes) -> dict[str, Any]:
    """Decode Dhan v2 Full packet 8, including its five depth levels."""
    if not isinstance(data, bytes) or len(data) < FULL_PACKET.size:
        raise ValueError("Dhan Full packet is truncated")
    values = FULL_PACKET.unpack(data[:FULL_PACKET.size])
    if values[0] != 8:
        raise ValueError("Expected Dhan Full packet type 8")
    depth_bytes = values[18]
    bids: list[dict[str, float | int]] = []
    asks: list[dict[str, float | int]] = []
    for offset in range(0, 5 * DEPTH_PACKET.size, DEPTH_PACKET.size):
        bid_qty, ask_qty, bid_orders, ask_orders, bid_price, ask_price = DEPTH_PACKET.unpack(
            depth_bytes[offset : offset + DEPTH_PACKET.size]
        )
        bids.append({"price": float(bid_price), "quantity": int(bid_qty), "orders": int(bid_orders)})
        asks.append({"price": float(ask_price), "quantity": int(ask_qty), "orders": int(ask_orders)})
    return {
        "security_id": str(values[3]),
        "segment_code": values[2],
        "price": float(values[4]),
        "quantity": int(values[5]),
        "time": int(values[6]),
        "volume": int(values[8]),
        "open_interest": int(values[11]),
        "bids": bids,
        "asks": asks,
    }
