"""Private one-instrument, one-IST-day source journal. One writer, indexed readers."""
from __future__ import annotations

from collections import OrderedDict, defaultdict
from contextlib import closing
from datetime import date, datetime, timezone, timedelta
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import zlib

IST = timezone(timedelta(hours=5, minutes=30))
KINDS = {"ticks", "books", "history", "option_chain", "quality", "rejected"}
SCHEMA = """
CREATE TABLE IF NOT EXISTS instrument (singleton INTEGER PRIMARY KEY CHECK(singleton=1), metadata TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS payloads (id INTEGER PRIMARY KEY, digest BLOB NOT NULL UNIQUE, body BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS events (
 id INTEGER PRIMARY KEY, kind TEXT NOT NULL, at_ms INTEGER NOT NULL, receipt INTEGER NOT NULL,
 queued_ns INTEGER NOT NULL, stream TEXT, payload INTEGER NOT NULL REFERENCES payloads(id),
 has_ms INTEGER NOT NULL, UNIQUE(kind,queued_ns,at_ms));
CREATE INDEX IF NOT EXISTS by_time ON events(kind,at_ms,id);
PRAGMA user_version=1;
"""

def day_path(root, day, segment, sid):
    if (segment not in ("NSE_EQ","NSE_FNO","MCX_COMM") or not re.fullmatch("[0-9]{1,15}", sid)
            or date.fromisoformat(day).isoformat()!=day):
        raise ValueError("Invalid day or instrument")
    p = Path(root)/day[:7]/segment/sid/(day+".sqlite3")
    if not p.resolve().is_relative_to(Path(root).resolve()):
        raise ValueError("Invalid archive path")
    return p

def _pack(obj):
    return json.dumps(obj, allow_nan=False, sort_keys=True, separators=(",", ":"))

def _reader(path):
    return sqlite3.connect(Path(path).resolve().as_uri()+"?mode=ro", uri=True, timeout=3)

def identity(path):
    with closing(_reader(path)) as db:
        meta = db.execute("SELECT metadata FROM instrument").fetchone()
        return json.loads(meta[0]) if meta else None

def read_rows(path, kind, *, after_ms=None, before_ms=None, limit=None, asof_ms=None):
    """Inclusive start, exclusive end. Candle filters use bar time, optional as-of uses receipt."""
    if kind not in KINDS or (limit is not None and (type(limit)!=int or limit<=0)):
        raise ValueError("Invalid archive query")
    where, args = ["kind=?"], [kind]
    for value, clause in ((after_ms,"at_ms>=?"),(before_ms,"at_ms<?"),(asof_ms,"receipt*1000<?")):
        if value is not None:
            where.append(clause)
            args.append(value)
    query = "SELECT * FROM events WHERE "+" AND ".join(where)
    if kind=="history":
        query = "SELECT * FROM events WHERE id IN (SELECT MAX(id) FROM events WHERE "+" AND ".join(where)+" GROUP BY at_ms)"
    if limit is not None:
        query = "SELECT * FROM ("+query+" ORDER BY at_ms DESC,id DESC LIMIT ?)"
        args.append(limit)
    sql = ("SELECT e.at_ms,e.receipt,e.queued_ns,e.stream,e.has_ms,p.body FROM ("+query+
           ") e JOIN payloads p ON p.id=e.payload ORDER BY e.at_ms,e.id")
    with closing(_reader(path)) as db:
        meta = json.loads(db.execute("SELECT metadata FROM instrument").fetchone()[0])
        cache=OrderedDict()
        for at,receipt,queued,stream,has_ms,blob in db.execute(sql,args):
            if blob not in cache:
                if len(cache)>=128:
                    cache.popitem(last=False)
                cache[blob]=zlib.decompress(blob)
            data=json.loads(cache[blob])
            if has_ms:
                data["received_at_ms"]=at
            if kind=="history":
                data={"bars":[data]}
            yield {"schema":1,"received_at":receipt,"queued_at_ns":queued,"data":data,
                   "instrument":dict(meta,stream_id=stream) if stream else meta.copy()}

class DailyStore:
    """Writer-owned handles. Each transaction commits a single partition."""
    def __init__(self,root):
        self.root=Path(root)
        self.handles=OrderedDict()
        self.reused=0
        self.skipped=0
        self.appended=0

    def close(self):
        while self.handles:
            self.handles.popitem()[1].close()

    def _connect(self,path):
        if path in self.handles:
            self.handles.move_to_end(path)
            return self.handles[path]
        if len(self.handles)>=8:
            self.handles.popitem(last=False)[1].close()
        path.parent.mkdir(parents=True,exist_ok=True)
        db=sqlite3.connect(path,timeout=1)
        try:
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("PRAGMA synchronous=FULL")
            version=db.execute("PRAGMA user_version").fetchone()[0]
            if version==0:
                db.executescript("BEGIN;"+SCHEMA+"COMMIT;")
            elif version!=1:
                raise ValueError("Unknown archive schema")
        except Exception:
            db.close()
            raise
        self.handles[path]=db
        return db

    def write_batch(self, batch):
        groups=defaultdict(list)
        paths={}
        for kind,record in batch:
            if kind not in KINDS:
                raise ValueError("Invalid market source")
            i=record["instrument"]
            data=record["data"]
            receipt=record["received_at"]
            for item in data["bars"] if kind=="history" else (data,):
                at=int(item["time"]*1000 if kind=="history" else item.get("received_at_ms",receipt*1000))
                day=datetime.fromtimestamp(at//1000,IST).date().isoformat()
                key=(day,i["exchange_segment"],i["security_id"])
                if key not in paths:
                    paths[key]=day_path(self.root,*key)
                groups[paths[key]].append((kind,record,at,item))
        for path,rows in groups.items():
            self._write(self._connect(path),rows)

    def _write(self,db,rows):
        reused=skipped=appended=0
        with db:
            db.execute("BEGIN IMMEDIATE")
            stored=db.execute("SELECT metadata FROM instrument").fetchone()
            meta=json.loads(stored[0]) if stored else {}
            initial=meta.copy()
            for kind,record,at,source in rows:
                i=record["instrument"]
                for k,v in i.items():
                    if k=="stream_id": continue
                    if k in meta and meta[k]!=v and k not in ("display_name","trading_symbol"):
                        raise ValueError("Conflicting archive identity")
                    meta.setdefault(k,v)
                payload=source.copy()
                has_ms=payload.pop("received_at_ms",None) is not None
                if kind=="history":
                    payload={k:float(v) if k!="time" else int(v) for k,v in payload.items()}
                raw=_pack(payload).encode()
                digest=hashlib.sha256(raw).digest()
                found=db.execute("SELECT id FROM payloads WHERE digest=?",(digest,)).fetchone()
                if found:
                    pid=found[0]
                    if kind=="history":
                        previous=db.execute("SELECT payload FROM events WHERE kind='history' AND at_ms=? ORDER BY id DESC LIMIT 1",(at,)).fetchone()
                        if previous and previous[0]==pid:
                            skipped+=1
                            continue
                    reused+=1
                else:
                    pid=db.execute("INSERT INTO payloads(digest,body) VALUES(?,?)",(digest,zlib.compress(raw,1))).lastrowid
                params=(kind,at,record["received_at"],record["queued_at_ns"],i.get("stream_id"),pid,has_ms)
                result=db.execute("INSERT INTO events(kind,at_ms,receipt,queued_ns,stream,payload,has_ms) VALUES(?,?,?,?,?,?,?) ON CONFLICT(kind,queued_ns,at_ms) DO NOTHING",params)
                if not result.rowcount:
                    old=db.execute("SELECT payload,stream FROM events WHERE kind=? AND queued_ns=? AND at_ms=?",(kind,record["queued_at_ns"],at)).fetchone()
                    if old!=(pid,i.get("stream_id")):
                        raise ValueError("Source receipt collision")
                appended+=result.rowcount
            if initial!=meta:
                db.execute("INSERT INTO instrument VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET metadata=excluded.metadata",(_pack(meta),))
        self.reused+=reused
        self.skipped+=skipped
        self.appended+=appended

