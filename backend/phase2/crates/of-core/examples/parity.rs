//! Tiny cross-target test ABI. No imported JS or pointer arguments.
use analytics::{Book, Level};
use of_core::{Retention, project_json};
use rust_decimal::Decimal;

// SAFETY: unique export name, C ABI, no dereferences or external linkage.
#[unsafe(no_mangle)]
pub extern "C" fn of_core_parity_v2() -> i32 {
    let Ok(frame) = project_json(
        include_str!("../tests/corpus/v1.json"),
        Retention::default(),
    ) else {
        return 0;
    };
    if frame.fingerprint().as_deref()
        != Ok("8d5c7056bc8030733ef8961d4c83646745bda5caa289469001e06b8ae3a46d86")
    {
        return 0;
    }
    let row = |price: i64| Level {
        price: Decimal::from(price),
        size: Decimal::from(2),
        orders: 1,
    };
    let book = Book {
        bids: vec![row(99), row(98)],
        asks: vec![row(101), row(102)],
    };
    let Some(fill) = book.simulate("buy", Decimal::from(4), false) else {
        return 0;
    };
    (frame.microprice == "100.015"
        && book.concentration().bids.levels_observed == 2
        && fill.average_price == Some(Decimal::new(1015, 1))
        && !fill.partial) as i32
}
