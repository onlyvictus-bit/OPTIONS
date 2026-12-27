//! Logical v2 contract. No provider, I/O or execution code.
use crate::Result;
use serde::{Deserialize, Serialize};
macro_rules! words {
 ($name:ident:$($word:ident),+) => {
 #[derive(Clone,Copy,Debug,Eq,PartialEq,Serialize,Deserialize)]
 #[serde(rename_all="snake_case")]
 pub enum $name { $( $word ),+ }
 };
}
words!(QtyUnit:Unknown,Shares,Contracts,Lots,Units);
words!(SequenceScope:Unknown,None,Connection,Instrument,Channel);
words!(Side:Bid,Ask);
words!(Channel:Book,Trades,Inferred,Context);
words!(DataSource:Direct,Relay,Import,Synthetic);
words!(Phase:PreOpen,Continuous,ClosingAuction,PostClose,Break,Closed,Holiday,Expired,Unknown);
words!(Aggressor:Buy,Sell,Unknown);
words!(Clock:Receipt,Exchange);
words!(Reason:Disconnect,Sleep,Sequence,Overflow,Invalid,Stale,Restart,Clock,Disk,MissingFile,AuthLost,HistoryBeginsHere,Late,Rotation,BackpressureDrop);
words!(GapPhase:Open,Close);
words!(Change:Set,Delete,Add,Replace);
words!(Valuation:Linear,Inverse,Reference);
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Instrument {
    pub key: String,
    pub venue: String,
    pub segment: String,
    pub native_id: String,
    pub revision: u32,
    pub currency: String,
    pub tick_num: u64,
    pub tick_den: u64,
    pub qty_num: u64,
    pub qty_den: u64,
    pub qty_unit: QtyUnit,
    pub unit_source: Option<String>,
    pub lot_quanta: u64,
    pub multiplier_num: u64,
    pub multiplier_den: u64,
    pub valuation: Valuation,
    pub session_calendar: String,
    pub expiry_ns: Option<i64>,
}
impl Instrument {
    /// Convert raw size only when the source confirms the wire unit.
    /// qty_num / qty_den describe quanta per *single unit*, not the lot multiplier.
    pub fn quanta(&self, qty: u64) -> Result<u64> {
        if self
            .unit_source
            .as_ref()
            .is_none_or(|s| s.trim().is_empty())
            || self.qty_den == 0
            || self.qty_num == 0
        {
            return Err("unverified conversion");
        }
        let n = match self.qty_unit {
            QtyUnit::Unknown => return Err("unknown wire unit"),
            QtyUnit::Lots if self.lot_quanta == 0 => return Err("unknown lot size"),
            QtyUnit::Lots => u128::from(qty) * u128::from(self.lot_quanta),
            _ => {
                let p = u128::from(qty) * u128::from(self.qty_num);
                if p % u128::from(self.qty_den) != 0 {
                    return Err("fractional quantum");
                }
                p / u128::from(self.qty_den)
            }
        };
        u64::try_from(n).map_err(|_| "quantity overflow")
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Level {
    pub side: Side,
    pub px_ticks: i64,
    pub qty: u64,
    pub orders: Option<u32>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Order {
    pub side: Side,
    pub px_ticks: i64,
    pub qty: u64,
    pub order_id: String,
    pub priority: Option<u64>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Session {
    pub trading_date: String,
    pub utc_date: String,
    pub phase: Phase,
    pub calendar_revision: Option<String>,
    pub master_revision: Option<String>,
    pub initial_balance: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Header {
    pub version: u16,
    pub run: String,
    pub instrument: String,
    pub revision: u32,
    pub channel: Channel,
    pub epoch: u64,
    pub ordinal: u64,
    pub subindex: u32,
    pub exchange_ns: Option<i64>,
    pub received_ns: i64,
    pub elapsed_ns: u64,
    pub receipt_precision_ns: u64,
    pub first_seq: Option<u64>,
    pub last_seq: Option<u64>,
    pub sequence_scope: SequenceScope,
    pub source: DataSource,
    pub adapter_revision: String,
    pub dataset_revision: String,
    pub feature_revision: String,
    pub session: Session,
    pub time_basis: Clock,
    pub watermark_ns: Option<i64>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "model")]
pub enum BookRows {
    MBP { rows: Vec<Level> },
    MBO { rows: Vec<Order> },
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Edit<T> {
    pub op: Change,
    pub row: T,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "model")]
pub enum Changes {
    MBP { rows: Vec<Edit<Level>> },
    MBO { rows: Vec<Edit<Order>> },
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Body {
    Snapshot {
        source_depth: u32,
        depth_per_side: u32,
        truncated: bool,
        book: BookRows,
    },
    Delta {
        base_seq: u64,
        edits: Changes,
    },
    Trade {
        px_ticks: i64,
        qty: u64,
        aggressor: Aggressor,
        is_estimated: bool,
        trade_id: Option<String>,
        from_ordinal: Option<u64>,
        to_ordinal: Option<u64>,
    },
    Gap {
        id: String,
        reason: Reason,
        phase: GapPhase,
        last_good: Option<u64>,
        next_good: Option<u64>,
        first_missing: Option<u64>,
        last_missing: Option<u64>,
        missing_count: Option<u64>,
    },
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Event {
    pub header: Header,
    pub body: Body,
}
impl Event {
    pub fn validate(&self) -> Result<()> {
        let h = &self.header;
        if h.version != 2
            || h.revision == 0
            || h.exchange_ns.is_some_and(|n| n <= 0)
            || (h.session.initial_balance && h.session.phase != Phase::Continuous)
            || h.ordinal == 0
            || h.epoch == 0
            || h.received_ns <= 0
            || h.receipt_precision_ns == 0
            || h.run.is_empty()
            || h.instrument.is_empty()
            || h.dataset_revision.is_empty()
            || h.adapter_revision.is_empty()
            || h.feature_revision.is_empty()
            || (h.time_basis == Clock::Exchange && h.exchange_ns.is_none())
        {
            return Err("invalid metadata");
        }
        match (h.first_seq, h.last_seq) {
            (None, None) => (),
            (Some(a), Some(b))
                if a <= b
                    && !matches!(
                        h.sequence_scope,
                        SequenceScope::None | SequenceScope::Unknown
                    ) =>
            {
                ()
            }
            _ => return Err("unverified sequence"),
        }
        match &self.body {
            Body::Trade {
                px_ticks,
                qty,
                is_estimated,
                trade_id,
                from_ordinal,
                to_ordinal,
                ..
            } => {
                if *px_ticks <= 0 || *qty == 0 {
                    return Err("trade");
                }
                if *is_estimated {
                    if h.channel != Channel::Inferred
                        || trade_id.is_some()
                        || !matches!((from_ordinal,to_ordinal),(Some(a),Some(b)) if *a>0&&a<b&&*b<=h.ordinal)
                    {
                        return Err("estimate provenance");
                    }
                } else if h.channel != Channel::Trades
                    || from_ordinal.is_some()
                    || to_ordinal.is_some()
                {
                    return Err("trade provenance");
                }
            }
            Body::Gap {
                id,
                reason,
                first_missing,
                last_missing,
                missing_count,
                ..
            } => match (first_missing, last_missing, missing_count) {
                _ if id.trim().is_empty() => return Err("missing gap ID"),
                (None, None, None) if *reason != Reason::BackpressureDrop => (),
                (Some(a), Some(b), Some(n)) if *n > 0 && b.checked_sub(*a) == Some(n - 1) => (),
                _ => return Err("loss range"),
            },
            Body::Delta { base_seq, edits } => {
                let valid = match edits {
                    Changes::MBP { rows } => {
                        !rows.is_empty()
                            && rows.iter().all(|e| {
                                e.row.px_ticks > 0
                                    && matches!(
                                        (e.op, e.row.qty),
                                        (Change::Delete, 0) | (Change::Set, 1..)
                                    )
                            })
                    }
                    Changes::MBO { rows } => {
                        !rows.is_empty()
                            && rows.iter().all(|e| {
                                !e.row.order_id.is_empty()
                                    && e.row.px_ticks > 0
                                    && matches!(
                                        (e.op, e.row.qty),
                                        (Change::Delete, 0) | (Change::Add | Change::Replace, 1..)
                                    )
                            })
                    }
                };
                if h.channel != Channel::Book || *base_seq == 0 || *base_seq >= h.ordinal || !valid
                {
                    return Err("delta base or edit");
                }
            }
            Body::Snapshot {
                source_depth,
                depth_per_side,
                truncated,
                book,
            } => {
                if h.channel != Channel::Book
                    || *depth_per_side == 0
                    || depth_per_side > source_depth
                    || (depth_per_side == source_depth && *truncated)
                {
                    return Err("scope");
                }
                match book {
                    BookRows::MBP { rows } => {
                        let (mut bid, mut ask) = (None, None);
                        let mut nb = 0;
                        for r in rows {
                            if r.px_ticks <= 0 || r.qty == 0 {
                                return Err("level");
                            }
                            if r.side == Side::Bid {
                                if ask.is_some() || bid.is_some_and(|p| r.px_ticks >= p) {
                                    return Err("bid");
                                }
                                bid = Some(r.px_ticks);
                                nb += 1;
                            } else {
                                if ask.is_some_and(|p| r.px_ticks <= p)
                                    || r.px_ticks <= rows[0].px_ticks
                                {
                                    return Err("ask");
                                }
                                ask = Some(r.px_ticks);
                            }
                        }
                        if nb == 0
                            || ask.is_none()
                            || nb.max(rows.len() - nb) > *depth_per_side as usize
                        {
                            return Err("width");
                        }
                    }
                    BookRows::MBO { rows } => {
                        let mut ids = std::collections::BTreeSet::new();
                        let mut bids = std::collections::BTreeSet::new();
                        let mut asks = std::collections::BTreeSet::new();
                        for r in rows {
                            if r.side == Side::Bid {
                                bids.insert(r.px_ticks);
                            } else {
                                asks.insert(r.px_ticks);
                            }
                        }
                        if bids.is_empty()
                            || asks.is_empty()
                            || bids.last() >= asks.first()
                            || bids.len().max(asks.len()) > *depth_per_side as usize
                        {
                            return Err("MBO scope or spread");
                        }
                        if rows.is_empty()
                            || rows.iter().any(|r| {
                                r.order_id.is_empty()
                                    || r.px_ticks <= 0
                                    || r.qty == 0
                                    || !ids.insert(&r.order_id)
                            })
                        {
                            return Err("order");
                        }
                    }
                }
            }
        }
        Ok(())
    }
}
