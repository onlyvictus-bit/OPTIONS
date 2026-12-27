//! One process per ordered input. Standalone mode verifies a complete domain.
//! --projected is used only after the bundle ledger verifies coverage and resets.
use of_core::{Body, BookRows, BookState, Changes, Event, GapPhase, SequenceScope};
use std::{
    collections::{BTreeMap, BTreeSet},
    io::{self, BufRead},
};
// Dhan fixture dates are ISO Gregorian days. Work in days to avoid i64 ns overflow.
fn day(iso: &str) -> Option<i64> {
    if iso.len() != 10 || !iso.is_ascii() {
        return None;
    }
    let y: i64 = iso[..4].parse().ok()?;
    let m: usize = iso[5..7].parse().ok()?;
    let d: i64 = iso[8..].parse().ok()?;
    if !(1970..=2262).contains(&y)
        || !(1..=12).contains(&m)
        || format!("{y:04}-{m:02}-{d:02}") != iso
    {
        return None;
    }
    let leap = y % 4 == 0 && (y % 100 != 0 || y % 400 == 0);
    let lengths = [
        31,
        if leap { 29 } else { 28 },
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31,
    ];
    if !(1..=lengths[m - 1]).contains(&d) {
        return None;
    }
    let before = |y: i64| y / 4 - y / 100 + y / 400;
    Some(
        (y - 1970) * 365 + before(y - 1) - before(1969) + lengths[..m - 1].iter().sum::<i64>() + d
            - 1,
    )
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let (projected, echo) = match std::env::args().nth(1).as_deref() {
        None => (false, true),
        Some("--projected") => (true, false),
        Some("--conformance") => (true, true),
        _ => return Err("unknown mode".into()),
    };
    let mut books = BTreeMap::new();
    let mut cursors = BTreeMap::new();
    let mut trades = BTreeSet::new();
    let mut ordinal = 0;
    let mut elapsed = 0;
    let mut count = 0u64;
    for line in io::stdin().lock().lines() {
        let line = line?;
        if line.len() > 1048576 {
            return Err("oversized".into());
        }
        let event: Event = serde_json::from_str(&line)?;
        let h = &event.header;
        if h.ordinal <= ordinal || h.elapsed_ns < elapsed {
            return Err("order".into());
        }
        ordinal = h.ordinal;
        elapsed = h.elapsed_ns;
        let instrument = (&h.run, &h.instrument, h.revision);
        let local_day = |ns: i64| Some((ns / 1_000_000_000 + 19800) / 86400);
        if h.received_ns <= 0
            || !(1..=1_000_000_000).contains(&h.receipt_precision_ns)
            || h.received_ns as u64 % h.receipt_precision_ns != 0
            || day(&h.session.utc_date) != Some(h.received_ns / 86_400_000_000_000)
            || day(&h.session.trading_date) != local_day(h.received_ns)
            || h.exchange_ns
                .is_some_and(|stamp| local_day(stamp) != local_day(h.received_ns))
        {
            return Err("Dhan session clock".into());
        }
        if !projected {
            if let (Some(first), Some(last)) = (h.first_seq, h.last_seq) {
                let key = (
                    h.run.clone(),
                    h.sequence_scope,
                    (h.sequence_scope == SequenceScope::Instrument)
                        .then(|| (h.instrument.clone(), h.revision)),
                    (h.sequence_scope == SequenceScope::Channel).then_some(h.channel),
                );
                if let Some(prev) = cursors.insert(key, last) {
                    if prev.checked_add(1) != Some(first) {
                        return Err("sequence discontinuity".into());
                    }
                }
            }
            if let Body::Trade {
                trade_id: Some(id), ..
            } = &event.body
            {
                if !trades.insert((h.run.clone(), h.instrument.clone(), h.revision, id.clone())) {
                    return Err("duplicate or conflicting trade".into());
                }
            }
            if let Body::Gap {
                phase: GapPhase::Open,
                first_missing: Some(first),
                last_missing: Some(last),
                ..
            } = &event.body
            {
                let key = (h.run.clone(), SequenceScope::Connection, None, None);
                if cursors.get(&key).and_then(|p| p.checked_add(1)) != Some(*first) {
                    return Err("gap start".into());
                }
                cursors.insert(key, *last);
            }
        }
        let size_ok = |q: u64| q <= u64::from(u32::MAX);
        let fits = match &event.body {
            Body::Snapshot {
                book: BookRows::MBP { rows },
                ..
            } => rows.iter().all(|r| size_ok(r.qty)),
            Body::Snapshot {
                book: BookRows::MBO { rows },
                ..
            } => rows.iter().all(|r| size_ok(r.qty)),
            Body::Delta {
                edits: Changes::MBP { rows },
                ..
            } => rows.iter().all(|r| size_ok(r.row.qty)),
            Body::Delta {
                edits: Changes::MBO { rows },
                ..
            } => rows.iter().all(|r| size_ok(r.row.qty)),
            _ => true,
        };
        if !fits {
            return Err("Dhan quantity".into());
        }
        match &event.body {
            Body::Trade { qty, .. } if !size_ok(*qty) => return Err("Dhan quantity".into()),
            Body::Snapshot { .. } | Body::Delta { .. } => {
                let state = books
                    .entry((
                        instrument.0.clone(),
                        instrument.1.clone(),
                        instrument.2,
                        h.epoch,
                    ))
                    .or_insert_with(BookState::default);
                state.apply_projected(&event)?;
            }
            _ => event.validate()?,
        }
        if echo {
            println!("{}", serde_json::to_string(&event)?);
        }
        count += 1;
    }
    if !echo {
        println!("{count}");
    }
    Ok(())
}
