//! One bounded NDJSON stream per isolated timeline. Restart or send null at gaps.
use of_core::{Retention, Side, project_json};
use rust_decimal::Decimal;
use serde_json::json;
use sha2::{Digest, Sha256};
use std::io::{self, BufRead, Read, Write};
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mode = match std::env::args().nth(1).as_deref() {
        None => Retention::Top20,
        Some("--save-200") => Retention::Explicit200,
        _ => return Err("mode".into()),
    };
    let mut prev = None;
    let mut input = io::stdin().lock();
    let mut out = io::stdout().lock();
    loop {
        let mut line = Vec::new();
        if (&mut input).take(1048578).read_until(b'\n', &mut line)? == 0 {
            return Ok(());
        }
        if line.pop() != Some(b'\n') || line.len() > 1048576 {
            return Err("frame".into());
        }
        if line == b"null" {
            prev = None;
            writeln!(out, "null")?;
            out.flush()?;
            continue;
        }
        let p = project_json(std::str::from_utf8(&line)?, mode)?;
        let b = &p.rows[0];
        let a = p.rows.iter().find(|r| r.side == Side::Ask).ok_or("ask")?;
        let (bp, bq, ap, aq) = (b.px_ticks, b.qty as i64, a.px_ticks, a.qty as i64);
        let id = (
            &p.market,
            p.epoch,
            &p.tick,
            p.recorded_depth,
            &p.master_revision,
            &p.calendar_revision,
            &p.adapter_revision,
            &p.dataset_revision,
        );
        let key = serde_json::to_vec(&id)?;
        let ofi = match prev.take() {
            Some((prior, ob, x, oa, y)) if prior == key => Some(
                i64::from(bp >= ob) * bq - i64::from(bp <= ob) * x - i64::from(ap <= oa) * aq
                    + i64::from(ap >= oa) * y,
            ),
            _ => None,
        };
        prev = Some((key, bp, bq, ap, aq));
        let imbalance = (Decimal::from(bq - aq) / Decimal::from(bq + aq))
            .normalize()
            .to_string();
        let payload = serde_json::to_vec(&(
            "phase25-v1",
            id,
            p.ordinal,
            p.subindex,
            p.exchange_ns,
            &p.rows,
            &p.microprice,
            ofi,
            &imbalance,
        ))?;
        let hash = Sha256::digest(payload)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>();
        let metrics = json!({"imbalance":imbalance,"bid_levels_observed":p.saved_bids,"ask_levels_observed":p.saved_asks,"crossed":false});
        let decision = json!({"state":hash,"microprice":p.microprice,"ofi":ofi,"metrics":metrics,"ordinal":p.ordinal,"market":p.market});
        writeln!(out, "{}", decision)?;
        out.flush()?;
    }
}
