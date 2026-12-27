use analytics::Book;
use serde_json::{Value, json};
use std::io::{self, BufRead};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    for line in io::stdin().lock().lines() {
        let record: Value = serde_json::from_str(&line?)?;
        let book: Book = serde_json::from_value(record.clone())?;
        if book.validate().is_err()
            || book.bids.is_empty()
            || book.asks.is_empty()
            || book.bids.len().max(book.asks.len()) > 200
            || book.bids.iter().chain(&book.asks).any(|l| l.size.is_zero())
            || book.bids.windows(2).any(|p| p[0].price <= p[1].price)
            || book.asks.windows(2).any(|p| p[0].price >= p[1].price)
            || book.bids[0].price >= book.asks[0].price
        {
            return Err("invalid Dhan book".into());
        }
        println!(
            "{}",
            json!({"market":record["market"], "observed_at":record["observed_at"],
            "bids":book.bids, "asks":book.asks, "metrics":book.metrics(),
            "bid_hhi":book.concentration().bids.hhi,
            "buy_100":book.simulate("buy", 100.into(), false)})
        );
    }
    Ok(())
}
