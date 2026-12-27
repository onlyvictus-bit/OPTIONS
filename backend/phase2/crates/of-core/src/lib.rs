//! Deterministic, offline canonical depth projections. No clock, file or socket access.
#![forbid(unsafe_code)]
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
pub mod contract;
pub use contract::*;

pub type Result<T> = std::result::Result<T, &'static str>;
const SCALE: i128 = 1_000_000_000_000;
/// Up to twelve fractional places. Scientific notation, signs and lossy rounding
/// are intentionally disallowed in this normalized (post wire decoder) boundary.
fn units(value: &str) -> Result<i128> {
    let (whole, fraction) = value.split_once('.').unwrap_or((value, ""));
    if value.ends_with('.')
        || fraction.len() > 12
        || whole.is_empty()
        || whole.len() > 13
        || !whole
            .bytes()
            .chain(fraction.bytes())
            .all(|b| b.is_ascii_digit())
    {
        return Err("invalid decimal");
    }
    let n = whole.parse::<i128>().map_err(|_| "decimal")? * SCALE
        + if fraction.is_empty() {
            0
        } else {
            fraction.parse::<i128>().map_err(|_| "decimal")?
                * 10i128.pow(12 - fraction.len() as u32)
        };
    if !(1..=1_000_000_000_000 * SCALE).contains(&n) {
        return Err("price range");
    }
    Ok(n)
}
#[derive(Clone, Copy, Debug)]
pub struct Tick(i128);
impl Tick {
    pub fn parse(step: &str) -> Result<Self> {
        Ok(Self(units(step)?))
    }
    pub fn ticks(self, price: &str) -> Result<i64> {
        let n = units(price)?;
        if n % self.0 != 0 {
            return Err("off-grid price");
        }
        i64::try_from(n / self.0).map_err(|_| "tick overflow")
    }
    pub fn price(self, n: i64) -> Result<Decimal> {
        let raw = self.0.checked_mul(n as i128).ok_or("price overflow")?;
        if !(1..=1_000_000_000_000 * SCALE).contains(&raw) {
            return Err("price range");
        }
        Ok(Decimal::from_i128_with_scale(raw, 12).normalize())
    }
    /// Dhan Full uses binary32, deep-book sides binary64. Only a unique
    /// tick may survive a binary round trip. Never key a book by float.
    pub fn wire_ticks(self, input: f64, width: WirePrice) -> Result<i64> {
        if !input.is_finite() || input <= 0. || input > 1e12 {
            return Err("wire price");
        }
        let n = (input / (self.0 as f64 / SCALE as f64)).round();
        if n < 1. || n >= i64::MAX as f64 {
            return Err("wire tick range");
        }
        let n = n as i64;
        let to_float = |t| {
            self.price(t)?
                .to_string()
                .parse::<f64>()
                .map_err(|_| "conversion")
        };
        let target = to_float(n)?;
        match width {
            WirePrice::Full32 => {
                if f64::from(target as f32) != input
                    || [n - 1, n + 1]
                        .iter()
                        .any(|&i| to_float(i).is_ok_and(|x| f64::from(x as f32) == input))
                {
                    return Err("off-grid or ambiguous binary32");
                }
            }
            WirePrice::Depth64 => {
                let ulp = input.next_up() - input;
                if (input - target).abs() > ulp || self.0 as f64 / SCALE as f64 <= 2. * ulp {
                    return Err("off-grid or ambiguous binary64");
                }
            }
        }
        Ok(n)
    }
}
pub enum WirePrice {
    Full32,
    Depth64,
}
#[derive(Clone, Copy, Default, Debug, PartialEq, Eq)]
pub enum Retention {
    #[default]
    Top20,
    Explicit200,
}
impl Retention {
    pub fn limit(self) -> usize {
        match self {
            Self::Top20 => 20,
            Self::Explicit200 => 200,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DecodedLevel {
    pub price: String,
    pub size: String,
    pub orders: u32,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DecodedBook {
    pub market: String,
    pub observed_at: i64,
    pub bids: Vec<DecodedLevel>,
    pub asks: Vec<DecodedLevel>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Request {
    #[serde(default = "legacy")]
    pub version: u16,
    pub epoch: u64,
    pub ordinal: u64,
    #[serde(default)]
    pub subindex: u32,
    pub level: u16,
    pub tick: String,
    pub book: DecodedBook,
    #[serde(default)]
    pub exchange_ns: Option<i64>,
    #[serde(default)]
    pub elapsed_ns: Option<u64>,
    #[serde(default)]
    pub master_revision: Option<String>,
    #[serde(default)]
    pub calendar_revision: Option<String>,
    #[serde(default)]
    pub adapter_revision: Option<String>,
    #[serde(default)]
    pub dataset_revision: Option<String>,
}
fn legacy() -> u16 {
    1
}
#[derive(Clone, Debug, Serialize)]
pub struct Projection {
    pub schema_version: u16,
    pub source_version: u16,
    pub market: String,
    pub epoch: u64,
    pub ordinal: u64,
    pub subindex: u32,
    pub exchange_ns: Option<i64>,
    pub received_ns: i64,
    pub elapsed_ns: Option<u64>,
    pub master_revision: Option<String>,
    pub calendar_revision: Option<String>,
    pub adapter_revision: Option<String>,
    pub dataset_revision: Option<String>,
    pub source_depth: u16,
    pub recorded_depth: u16,
    pub tick: String,
    pub qty_unit: QtyUnit,
    pub sequence_scope: SequenceScope,
    pub display_bids: usize,
    pub display_asks: usize,
    pub saved_bids: usize,
    pub saved_asks: usize,
    pub truncated: bool,
    pub rows: Vec<Level>,
    pub microprice: String,
}
impl Projection {
    /// SHA of the ordered struct (not a map), containing original event clocks.
    /// Never substitute machine replay timestamps. Include projection width.
    pub fn fingerprint(&self) -> Result<String> {
        let bytes = serde_json::to_vec(self).map_err(|_| "encoding")?;
        Ok(Sha256::digest(bytes)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect())
    }
}
impl Request {
    pub fn project(&self, mode: Retention) -> Result<Projection> {
        if !matches!(self.version, 1 | 2) {
            return Err("unsupported version");
        }
        if self.epoch == 0
            || self.ordinal == 0
            || self.book.observed_at <= 0
            || self.exchange_ns.is_some_and(|v| v <= 0)
        {
            return Err("identity or clock");
        }
        if !matches!(self.level, 5 | 20 | 200) {
            return Err("depth");
        }
        let (segment, id) = self.book.market.split_once(':').ok_or("market")?;
        if !matches!(
            segment,
            "NSE_EQ"
                | "NSE_FNO"
                | "MCX_COMM"
                | "BSE_EQ"
                | "BSE_FNO"
                | "NSE_CURRENCY"
                | "BSE_CURRENCY"
        ) || !id.bytes().all(|b| b.is_ascii_digit())
            || id.starts_with('0')
            || id.parse::<i32>().is_err()
        {
            return Err("instrument");
        }
        let tick = Tick::parse(&self.tick)?;
        let limit = mode.limit().min(self.level as usize);
        let mut rows = Vec::with_capacity(2 * limit);
        let mut top = analytics::Book {
            bids: vec![],
            asks: vec![],
        };
        for (side, levels, dest) in [
            (Side::Bid, &self.book.bids, &mut top.bids),
            (Side::Ask, &self.book.asks, &mut top.asks),
        ] {
            if levels.is_empty() || levels.len() > self.level as usize {
                return Err("missing or oversized side");
            }
            let mut prev = None;
            for (i, v) in levels.iter().enumerate() {
                let px = tick.ticks(&v.price)?;
                if prev.is_some_and(|before| match side {
                    Side::Bid => px >= before,
                    Side::Ask => px <= before,
                }) {
                    return Err("unordered side");
                }
                prev = Some(px);
                let qty = v.size.parse::<u32>().map_err(|_| "quantity")?;
                if qty == 0 || !v.size.bytes().all(|b| b.is_ascii_digit()) {
                    return Err("invalid size");
                }
                if i == 0 {
                    dest.push(analytics::Level {
                        price: tick.price(px)?,
                        size: Decimal::from(qty),
                        orders: v.orders,
                    })
                }
                if i < limit {
                    rows.push(Level {
                        side,
                        px_ticks: px,
                        qty: qty.into(),
                        orders: Some(v.orders),
                    })
                }
            }
        }
        if top.bids[0].price >= top.asks[0].price {
            return Err("locked or crossed");
        }
        let microprice = top
            .metrics()
            .microprice
            .ok_or("microprice")?
            .normalize()
            .to_string();
        let display_bids = self.book.bids.len();
        let display_asks = self.book.asks.len();
        Ok(Projection {
            schema_version: 2,
            source_version: self.version,
            market: self.book.market.clone(),
            epoch: self.epoch,
            ordinal: self.ordinal,
            subindex: self.subindex,
            exchange_ns: self.exchange_ns,
            received_ns: self.book.observed_at,
            elapsed_ns: self.elapsed_ns,
            master_revision: self.master_revision.clone(),
            calendar_revision: self.calendar_revision.clone(),
            adapter_revision: self.adapter_revision.clone(),
            dataset_revision: self.dataset_revision.clone(),
            source_depth: self.level,
            recorded_depth: limit as u16,
            tick: tick.price(1)?.to_string(),
            qty_unit: QtyUnit::Unknown,
            sequence_scope: SequenceScope::Unknown,
            display_bids,
            display_asks,
            saved_bids: display_bids.min(limit),
            saved_asks: display_asks.min(limit),
            truncated: display_bids > limit || display_asks > limit,
            rows,
            microprice,
        })
    }
}
pub fn project_json(line: &str, mode: Retention) -> Result<Projection> {
    if line.len() > 1_048_576 {
        return Err("oversized envelope");
    }
    serde_json::from_str::<Request>(line)
        .map_err(|_| "invalid JSON envelope")?
        .project(mode)
}
