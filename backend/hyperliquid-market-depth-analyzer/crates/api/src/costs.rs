use chrono::NaiveDate;
use rust_decimal::Decimal;
use serde::Deserialize;
use serde_json::{Value, json};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CostSchedule {
    revision: String,
    venue: String,
    first_day: String,
    last_day: String,
    charges: Vec<Charge>,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Charge {
    name: String,
    side: String,
    basis: String,
    bps: Decimal,
    #[serde(default)]
    taxable: Option<bool>,
}
impl CostSchedule {
    pub fn price(
        &self,
        venue: &str,
        day: NaiveDate,
        side: &str,
        turnover: Decimal,
    ) -> Result<Value, &'static str> {
        if !venue.starts_with("dhan_")
            || self.venue != venue
            || self.revision.trim().is_empty()
            || day
                < self
                    .first_day
                    .parse::<NaiveDate>()
                    .map_err(|_| "invalid start")?
            || day
                > self
                    .last_day
                    .parse::<NaiveDate>()
                    .map_err(|_| "invalid end")?
            || self.charges.is_empty()
            || self.charges.len() > 32
            || !matches!(side, "buy" | "sell")
            || turnover < Decimal::ZERO
        {
            return Err("inapplicable cost schedule");
        }
        let mut total = Decimal::ZERO;
        let mut taxable = Decimal::ZERO;
        let mut parts = Vec::new();
        let mut names = std::collections::BTreeSet::new();
        for basis in ["turnover", "fees"] {
            for c in &self.charges {
                if !matches!(c.side.as_str(), "buy" | "sell" | "both")
                    || !matches!(c.basis.as_str(), "turnover" | "fees")
                    || c.name.trim().is_empty()
                    || c.bps < Decimal::ZERO
                    || c.bps > Decimal::from(10000)
                    || (c.taxable == Some(true) && c.basis == "fees")
                {
                    return Err("invalid charge");
                }
                if c.basis != basis || (c.side != "both" && c.side != side) {
                    continue;
                }
                if !names.insert(&c.name) {
                    return Err("duplicate charge");
                }
                let base = if basis == "fees" { taxable } else { turnover };
                let rate = c.bps.checked_div(Decimal::from(10000)).ok_or("rate")?;
                let amount = base.checked_mul(rate).ok_or("overflow")?.round_dp(2);
                if c.taxable.unwrap_or(basis == "turnover") {
                    taxable = taxable.checked_add(amount).ok_or("overflow")?
                }
                total = total.checked_add(amount).ok_or("overflow")?;
                parts.push(json!({"name":c.name,"amount_inr":format!("{amount:.2}")}));
            }
        }
        Ok(
            json!({"revision":self.revision,"trading_date":day.to_string(),"charges":parts,"total_inr":format!("{total:.2}")}),
        )
    }
}
