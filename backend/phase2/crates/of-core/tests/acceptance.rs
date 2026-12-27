use of_core::*;
use serde_json::{Value, json};
const OLD: &str = include_str!("corpus/v1.json");
#[test]
fn atomic_book() {
    let snapshot = valid("book",json!({"kind":"snapshot","source_depth":20,"depth_per_side":20,"truncated":false,"book":{"model":"MBP","rows":[{"side":"bid","px_ticks":10,"qty":1},{"side":"ask","px_ticks":11,"qty":2}]}}));
    let mut state = BookState::default();
    state.apply(&snapshot).unwrap();
    let mut delta = valid("book",json!({"kind":"delta","base_seq":3,"edits":{"model":"MBP","rows":[{"op":"set","row":{"side":"bid","px_ticks":10,"qty":9}},{"op":"delete","row":{"side":"ask","px_ticks":12,"qty":0}}]}}));
    delta.header.ordinal = 4;
    assert!(delta.validate().is_ok());
    assert!(state.apply(&delta).is_err());
    assert_eq!(state.last_ordinal(), Some(3));
    assert_eq!(state.levels()[0].qty, 1);
    if let Body::Delta { edits: Changes::MBP { rows }, .. } = &mut delta.body {
        rows.pop();
    }
    state.apply(&delta).unwrap();
    assert_eq!(state.levels()[0].qty, 9);
}
#[test]
fn regression() {
    let p = project_json(OLD, Retention::default()).unwrap();
    assert_eq!(p.microprice, "100.015");
    assert_eq!(p.received_ns, 1766547900000000123);
    assert_eq!(
        p.fingerprint().unwrap(),
        "8d5c7056bc8030733ef8961d4c83646745bda5caa289469001e06b8ae3a46d86"
    );
    let mut v: Value = serde_json::from_str(OLD).unwrap();
    v["extra"] = json!(false);
    assert_eq!(
        project_json(&v.to_string(), Retention::Top20)
            .unwrap()
            .fingerprint(),
        p.fingerprint()
    );
    v["version"] = json!(3);
    assert!(project_json(&v.to_string(), Retention::Top20).is_err());
}
#[test]
fn width() {
    let mut v: Value = serde_json::from_str(OLD).unwrap();
    for n in 1..200 {
        v["book"]["bids"]
            .as_array_mut()
            .unwrap()
            .push(json!({"price":format!("{:.2}",100.-n as f64*0.05),"size":"10","orders":1}));
    }
    let p = project_json(&v.to_string(), Retention::default()).unwrap();
    assert_eq!(
        (p.display_bids, p.saved_bids, p.saved_asks, p.truncated),
        (200, 20, 1, true)
    );
    assert_eq!(
        project_json(&v.to_string(), Retention::Explicit200)
            .unwrap()
            .saved_bids,
        200
    );
    v["book"]["bids"][199]["price"] = json!("90.051");
    assert!(project_json(&v.to_string(), Retention::Top20).is_err());
}
#[test]
fn grid() {
    let t = Tick::parse("0.05").unwrap();
    assert_eq!(t.ticks("100.05"), Ok(2001));
    assert!(t.ticks("100.051").is_err());
    assert_eq!(t.wire_ticks(100.05, WirePrice::Depth64), Ok(2001));
    assert_eq!(t.wire_ticks(100.05f32 as f64, WirePrice::Full32), Ok(2001));
    assert!(t.wire_ticks(100.051, WirePrice::Depth64).is_err());
    assert!(t.wire_ticks(f64::NAN, WirePrice::Depth64).is_err());
}
#[test]
fn raw_unit() {
    let mut i:Instrument=serde_json::from_value(json!({"key":"s","venue":"D","segment":"NSE_FNO","native_id":"11","revision":1,"currency":"INR","tick_num":1,"tick_den":20,"qty_num":1,"qty_den":1,"qty_unit":"unknown","lot_quanta":75,"multiplier_num":1,"multiplier_den":1,"valuation":"linear","session_calendar":"fixture"})).unwrap();
    assert!(i.quanta(2).is_err());
    i.qty_unit = QtyUnit::Lots;
    assert!(i.quanta(2).is_err());
    i.unit_source = Some("fixture-v1".into());
    assert_eq!(i.quanta(2), Ok(150));
    assert!(i.quanta(u64::MAX).is_err());
    i.qty_unit = QtyUnit::Shares;
    assert_eq!(i.quanta(2), Ok(2));
    i.qty_den = 3;
    assert!(i.quanta(2).is_err());
}
fn valid(channel: &str, body: Value) -> Event {
    serde_json::from_value(json!({"header":{"version":2,"run":"a","instrument":"s","revision":1,"channel":channel,"epoch":1,"ordinal":3,"subindex":0,"received_ns":100,"elapsed_ns":0,"receipt_precision_ns":1,"sequence_scope":"unknown","source":"synthetic","adapter_revision":"a","dataset_revision":"b","feature_revision":"c","time_basis":"receipt","session":{"trading_date":"2025-12-24","utc_date":"2025-12-24","phase":"continuous","initial_balance":true}},"body":body})).unwrap()
}
#[test]
fn provenance() {
    let mut t = valid(
        "inferred",
        json!({"kind":"trade","px_ticks":1,"qty":10,"aggressor":"unknown","is_estimated":true,"from_ordinal":1,"to_ordinal":2}),
    );
    assert!(t.validate().is_ok());
    t.header.channel = Channel::Trades;
    assert!(t.validate().is_err());
    let mut g = valid(
        "book",
        json!({"kind":"gap","reason":"auth_lost","id":"a","phase":"open"}),
    );
    assert!(g.validate().is_ok());
    g.header.first_seq = Some(1);
    g.header.last_seq = Some(2);
    assert!(g.validate().is_err());
    for n in [1, 2] {
        assert_eq!(valid("book",json!({"kind":"gap","reason":"backpressure_drop","id":"a","phase":"open","first_missing":5,"last_missing":6,"missing_count":n})).validate().is_ok(),n==2);
    }
}
#[test]
fn mbo() {
    for ask in [9, 10, 11] {
        assert_eq!(valid("book",json!({"kind":"snapshot","source_depth":20,"depth_per_side":20,"truncated":false,"book":{"model":"MBO","rows":[{"side":"bid","px_ticks":10,"qty":1,"order_id":"a"},{"side":"ask","px_ticks":ask,"qty":2,"order_id":"b"}]}})).validate().is_ok(),ask==11);
    }
}
