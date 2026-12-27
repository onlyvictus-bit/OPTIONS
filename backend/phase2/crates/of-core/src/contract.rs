//! Logical v2 contract. No provider, I/O or execution code.
use crate::Result;
use serde::{Deserialize, Serialize};
macro_rules! words {
 ($name:ident:$($word:ident),+) => {
 #[derive(Clone,Copy,Debug,Eq,PartialEq,Ord,PartialOrd,Serialize,Deserialize)]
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
    /// Reject an incomplete master row before it is used to convert a book.
    /// A source can legitimately have an unknown quantity *unit*.  That state
    /// is retained, but it may not be converted into another unit.
    pub fn validate(&self) -> Result<()> {
        if self.key.trim().is_empty()
            || self.venue.trim().is_empty()
            || self.segment.trim().is_empty()
            || self.native_id.trim().is_empty()
            || self.revision == 0
            || self.currency.trim().is_empty()
            || self.tick_num == 0
            || self.tick_den == 0
            || self.qty_num == 0
            || self.qty_den == 0
            || self.lot_quanta == 0
            || self.multiplier_num == 0
            || self.multiplier_den == 0
            || self.session_calendar.trim().is_empty()
        {
            return Err("invalid instrument");
        }
        Ok(())
    }
    /// Convert raw size only when the source confirms the wire unit.
    /// qty_num / qty_den describe quanta per *single unit*, not the lot multiplier.
    pub fn quanta(&self, qty: u64) -> Result<u64> {
        self.validate()?;
        if self.valuation != Valuation::Linear || qty == 0 {return Err("unsupported conversion");}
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
#[serde(deny_unknown_fields)]
pub struct Level {
    pub side: Side,
    pub px_ticks: i64,
    pub qty: u64,
    pub orders: Option<u32>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Order {
    pub side: Side,
    pub px_ticks: i64,
    pub qty: u64,
    pub order_id: String,
    pub priority: Option<u64>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Session {
    pub trading_date: String,
    pub utc_date: String,
    pub phase: Phase,
    pub calendar_revision: Option<String>,
    pub master_revision: Option<String>,
    pub initial_balance: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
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
#[serde(tag = "model", deny_unknown_fields)]
pub enum BookRows {
    MBP { rows: Vec<Level> },
    MBO { rows: Vec<Order> },
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Edit<T> {
    pub op: Change,
    pub row: T,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "model", deny_unknown_fields)]
pub enum Changes {
    MBP { rows: Vec<Edit<Level>> },
    MBO { rows: Vec<Edit<Order>> },
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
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
#[serde(deny_unknown_fields)]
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
            (None, None) if matches!(h.sequence_scope, SequenceScope::None | SequenceScope::Unknown) => (),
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
                // base_seq is native sequence space.  It need not be related
                // to the collector's globally increasing ordinal.
                if h.channel != Channel::Book || h.first_seq.is_some_and(|first| first <= *base_seq) || !valid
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
                        let (mut bids, mut asks) = (std::collections::BTreeSet::new(), std::collections::BTreeSet::new());
                        let (mut nb, mut na) = (0, 0);
                        for r in rows {
                            if r.px_ticks <= 0 || r.qty == 0 {
                                return Err("level");
                            }
                            if r.side == Side::Bid {
                                if ask.is_some() || bid.is_some_and(|p| r.px_ticks >= p) || !bids.insert(r.px_ticks) {
                                    return Err("bid");
                                }
                                bid = Some(r.px_ticks);
                                nb += 1;
                            } else {
                                if ask.is_some_and(|p| r.px_ticks <= p) || !asks.insert(r.px_ticks) {
                                    return Err("ask");
                                }
                                ask = Some(r.px_ticks);
                                na += 1;
                            }
                        }
                        if nb == 0
                            || na == 0
                            || bids.last() >= asks.first()
                            || nb.max(na) > *depth_per_side as usize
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

/// The validated, advertised book scope for one `(run, instrument, revision,
/// epoch)` stream.  It has no persistence or provider concerns.  In
/// particular, a successful `apply` is atomic.  Callers can keep the previous
/// state after any error and open a gap or seek a new snapshot as appropriate.
#[derive(Clone, Debug, Default)]
pub struct BookState {
    identity: Option<BookIdentity>,
    source_depth: u32,
    depth_per_side: u32,
    truncated: bool,
    rows: Option<BookStore>,
    last_ordinal: u64,
    last_sequence: Option<u64>,
    elapsed_ns: u64,
    scope: Option<SequenceScope>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct BookIdentity {
    run: String,
    instrument: String,
    revision: u32,
    epoch: u64,
}

#[derive(Clone, Debug)]
enum BookStore {
    Mbp {
        bids: std::collections::BTreeMap<i64, Level>,
        asks: std::collections::BTreeMap<i64, Level>,
    },
    Mbo {
        orders: std::collections::BTreeMap<String, Order>,
    },
}

impl BookState {
    pub fn is_initialized(&self) -> bool {
        self.rows.is_some()
    }

    pub fn last_ordinal(&self) -> Option<u64> {
        (self.last_ordinal != 0).then_some(self.last_ordinal)
    }

    pub fn depth_per_side(&self) -> Option<u32> {
        self.rows.as_ref().map(|_| self.depth_per_side)
    }

    /// A canonical, price-sorted view used by tests and downstream projections.
    /// MBO orders retain their identity in `orders`; this view is intentionally
    /// not an aggregate order book.
    pub fn levels(&self) -> Vec<Level> {
        match self.rows.as_ref() {
            Some(BookStore::Mbp { bids, asks }) => bids
                .values().rev()
                .chain(asks.values())
                .cloned()
                .collect(),
            Some(BookStore::Mbo { orders }) => orders
                .values()
                .map(|order| Level {
                    side: order.side,
                    px_ticks: order.px_ticks,
                    qty: order.qty,
                    orders: None,
                })
                .collect(),
            None => Vec::new(),
        }
    }

    pub fn orders(&self) -> Vec<Order> {
        match self.rows.as_ref() {
            Some(BookStore::Mbo { orders }) => orders.values().cloned().collect(),
            _ => Vec::new(),
        }
    }

    pub fn apply(&mut self, event: &Event) -> Result<()> {
        self.apply_inner(event, false)
    }

    /// Only for an ordered projection after the enclosing domain has checked coverage.
    /// Delta predecessor and book identity are still checked against this book.
    pub fn apply_projected(&mut self, event: &Event) -> Result<()> {
        self.apply_inner(event, true)
    }

    fn apply_inner(&mut self, event: &Event, projected: bool) -> Result<()> {
        event.validate()?;
        if event.header.channel != Channel::Book {
            return Err("not a book event");
        }
        let identity = BookIdentity {
            run: event.header.run.clone(),
            instrument: event.header.instrument.clone(),
            revision: event.header.revision,
            epoch: event.header.epoch,
        };
        if let Some(current) = &self.identity {
            if current != &identity || event.header.ordinal <= self.last_ordinal
                || event.header.elapsed_ns < self.elapsed_ns
                || Some(event.header.sequence_scope) != self.scope {
                return Err("book stream discontinuity");
            }
        }
        // Validate every condition which can reject before replacing or
        // editing state.  This keeps failed snapshots and deltas atomic.
        if projected || event.header.sequence_scope == SequenceScope::Connection {
            if let Some(seq) = self.last_sequence {
                if event.header.first_seq.is_none_or(|first| first <= seq) {
                    return Err("non-increasing projected sequence");
                }
            }
        } else {
            Self::validate_sequence(&event.header, self.last_sequence)?;
        }

        match &event.body {
            Body::Snapshot {
                source_depth,
                depth_per_side,
                truncated,
                book,
            } => {
                let next = Self::snapshot_store(book)?;
                Self::validate_store(&next, *depth_per_side)?;
                if let Some(previous) = &self.rows {
                    if std::mem::discriminant(previous) != std::mem::discriminant(&next) {
                        return Err("book model changed");
                    }
                }
                self.identity = Some(identity);
                self.source_depth = *source_depth;
                self.depth_per_side = *depth_per_side;
                self.truncated = *truncated;
                self.rows = Some(next);
            }
            Body::Delta { base_seq, edits } => {
                let current = self.rows.as_ref().ok_or("delta needs snapshot")?;
                let expected = self.last_sequence.unwrap_or(self.last_ordinal);
                if *base_seq != expected {
                    return Err("delta predecessor");
                }
                let mut next = current.clone();
                Self::apply_delta(&mut next, edits)?;
                Self::validate_store(&next, self.depth_per_side)?;
                self.rows = Some(next);
            }
            _ => return Err("not a depth transition"),
        }

        // A snapshot establishes the next source sequence.  It can have no
        // source sequence, in which case deltas use the previous ordinal only
        // for the synthetic contract fixtures.
        self.elapsed_ns = event.header.elapsed_ns;
        self.scope = Some(event.header.sequence_scope);
        self.last_sequence = event.header.last_seq;
        self.last_ordinal = event.header.ordinal;
        Ok(())
    }

    fn validate_sequence(header: &Header, previous: Option<u64>) -> Result<()> {
        match (previous, header.first_seq, header.last_seq) {
            (None, None, None) => Ok(()),
            (None, Some(_), Some(_)) => Ok(()),
            (Some(previous), Some(first), Some(last))
                if previous < u64::MAX && first == previous + 1 && last >= first => Ok(()),
            (Some(_), None, None) => Err("lost source sequence"),
            _ => Err("sequence discontinuity"),
        }
    }

    fn snapshot_store(book: &BookRows) -> Result<BookStore> {
        match book {
            BookRows::MBP { rows } => {
                let mut bids = std::collections::BTreeMap::new();
                let mut asks = std::collections::BTreeMap::new();
                for row in rows {
                    let target = if row.side == Side::Bid { &mut bids } else { &mut asks };
                    if target.insert(row.px_ticks, row.clone()).is_some() {
                        return Err("duplicate level");
                    }
                }
                Ok(BookStore::Mbp { bids, asks })
            }
            BookRows::MBO { rows } => {
                let mut orders = std::collections::BTreeMap::new();
                for row in rows {
                    if orders.insert(row.order_id.clone(), row.clone()).is_some() {
                        return Err("duplicate order");
                    }
                }
                Ok(BookStore::Mbo { orders })
            }
        }
    }

    fn apply_delta(store: &mut BookStore, edits: &Changes) -> Result<()> {
        match (store, edits) {
            (BookStore::Mbp { bids, asks }, Changes::MBP { rows }) => {
                for edit in rows {
                    let levels = if edit.row.side == Side::Bid { &mut *bids } else { &mut *asks };
                    match edit.op {
                        Change::Set => {
                            levels.insert(edit.row.px_ticks, edit.row.clone());
                        }
                        Change::Delete => {
                            if levels.remove(&edit.row.px_ticks).is_none() {
                                return Err("delete missing level");
                            }
                        }
                        _ => return Err("invalid MBP operation"),
                    }
                }
            }
            (BookStore::Mbo { orders }, Changes::MBO { rows }) => {
                for edit in rows {
                    match edit.op {
                        Change::Add => {
                            if orders.contains_key(&edit.row.order_id) {
                                return Err("add existing order");
                            }
                            orders.insert(edit.row.order_id.clone(), edit.row.clone());
                        }
                        Change::Replace => {
                            if !orders.contains_key(&edit.row.order_id) {
                                return Err("replace missing order");
                            }
                            orders.insert(edit.row.order_id.clone(), edit.row.clone());
                        }
                        Change::Delete => {
                            let prior = orders.get(&edit.row.order_id).ok_or("delete missing order")?;
                            if prior.side != edit.row.side || prior.px_ticks != edit.row.px_ticks {
                                return Err("delete identity mismatch");
                            }
                            orders.remove(&edit.row.order_id);
                        }
                        _ => return Err("invalid MBO operation"),
                    }
                }
            }
            _ => return Err("book model changed"),
        }
        Ok(())
    }

    fn validate_store(store: &BookStore, depth: u32) -> Result<()> {
        match store {
            BookStore::Mbp { bids, asks } => {
                if bids.is_empty()
                    || asks.is_empty()
                    || bids.len().max(asks.len()) > depth as usize
                    || bids.last_key_value().unwrap().0 >= asks.first_key_value().unwrap().0
                    || bids.values().chain(asks.values()).any(|row| row.px_ticks <= 0 || row.qty == 0)
                {
                    return Err("invalid MBP state");
                }
            }
            BookStore::Mbo { orders } => {
                let mut bid = None;
                let mut ask = None;
                let mut bid_prices = std::collections::BTreeSet::new();
                let mut ask_prices = std::collections::BTreeSet::new();
                for order in orders.values() {
                    if order.order_id.is_empty() || order.px_ticks <= 0 || order.qty == 0 {
                        return Err("invalid MBO state");
                    }
                    match order.side {
                        Side::Bid => {
                            bid = Some(bid.map_or(order.px_ticks, |p: i64| p.max(order.px_ticks)));
                            bid_prices.insert(order.px_ticks);
                        }
                        Side::Ask => {
                            ask = Some(ask.map_or(order.px_ticks, |p: i64| p.min(order.px_ticks)));
                            ask_prices.insert(order.px_ticks);
                        }
                    }
                }
                if bid.is_none()
                    || ask.is_none()
                    || bid.unwrap() >= ask.unwrap()
                    || bid_prices.len().max(ask_prices.len()) > depth as usize
                {
                    return Err("invalid MBO state");
                }
            }
        }
        Ok(())
    }
}
