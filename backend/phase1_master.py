"""Phase 1. Explicit offline Dhan detailed master import and dated IST sessions.

Calendar schema: {"YYYY-MM-DD":{"NSE_EQ":[["PRE_OPEN","09:00","09:15"],
["CONTINUOUS","09:15","15:30"]]}}. Use "HOLIDAY" or "CLOSED" explicitly.
Windows are [open,close). Supply the exchange-approved calendar for that product.
No default exchange hours. The operator supplies the master date and tick unit.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import os
import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path
from tempfile import TemporaryDirectory
from types import MappingProxyType
from typing import Mapping

IST = timezone(timedelta(hours=5, minutes=30))
SEGMENTS = {('NSE','E'):'NSE_EQ', ('BSE','E'):'BSE_EQ', ('NSE','D'):'NSE_FNO',
            ('BSE','D'):'BSE_FNO', ('MCX','M'):'MCX_COMM',
            ('NSE','C'):'NSE_CURRENCY', ('BSE','C'):'BSE_CURRENCY'}
REQUIRED = set('EXCH_ID SEGMENT SECURITY_ID INSTRUMENT SYMBOL_NAME LOT_SIZE TICK_SIZE SM_EXPIRY_DATE'.split())
PHASES = {'PRE_OPEN','CONTINUOUS','CLOSING_AUCTION','POST_CLOSE','BREAK'}


def _date(value):
    day = date.fromisoformat(str(value))
    if day.isoformat() != str(value):
        raise ValueError('Expected YYYY-MM-DD')
    return day


def _positive(value):
    try:
        number = Decimal(value)
    except (InvalidOperation, TypeError) as e:
        raise ValueError('Invalid decimal') from e
    if not number.is_finite() or not Decimal('1e-10') <= number <= Decimal('1e18') or len(number.as_tuple().digits)>20:
        raise ValueError('Number outside supported precision')
    return number


def _sid(s):
    if not re.fullmatch('[0-9]{1,10}', str(s)) or not 0 < int(s) <= 4294967295:
        raise ValueError('Invalid security ID')
    return str(int(s))


@dataclass(frozen=True)
class Master:
    trading_date: str
    revision: str
    instruments: Mapping
    out_of_scope: int

    def lookup(self, segment, security_id):
        return self.instruments[(segment, _sid(security_id))]

    def select(self, segment, *, security_id=None, symbol=None, instrument=None,
               expiry=None, side=None, strike=None):
        """No implicit front month or guessed symbol. Reject ambiguous selections."""
        if segment not in SEGMENTS.values() or (security_id is None and not symbol):
            raise ValueError('Specify segment and security ID or symbol')
        if symbol is not None and (not isinstance(symbol, str) or not symbol.strip()):
            raise ValueError('Invalid symbol')
        if side is not None and side not in ('CE', 'PE'):
            raise ValueError('Invalid option side')
        if expiry is not None:
            expiry = _date(expiry).isoformat()
        if strike is not None:
            if isinstance(strike, bool):
                raise ValueError('Invalid strike')
            strike = _positive(str(strike))
        candidates = ([self.lookup(segment, security_id)] if security_id is not None
                      else self.instruments.values())
        found = None
        for row in candidates:
            if row['exchange_segment'] != segment:
                continue
            if symbol is not None and symbol.strip().upper() not in row['aliases']:
                continue
            if any(value is not None and row.get(key) != value for key, value in
                   [('instrument', instrument), ('expiry', expiry), ('side', side), ('strike', strike)]):
                continue
            if found is not None:
                raise ValueError('Ambiguous contract. Specify security ID or complete contract')
            found = row
        if found is None:
            raise KeyError('Unknown contract on selected trading date')
        return found


def _parse(raw, day, tick_unit):
    if tick_unit not in ('paise','INR'):
        raise ValueError('Specify paise or INR')
    revision = hashlib.sha256(f"dhan-v1:{day}:{tick_unit}:".encode() + raw).hexdigest()
    rows = csv.DictReader(io.TextIOWrapper(io.BytesIO(raw), encoding='utf-8-sig', newline=''), strict=True)
    columns = [c.strip().upper() for c in rows.fieldnames or []]
    if not REQUIRED.issubset(columns) or len(set(columns)) != len(columns):
        raise ValueError('Missing or duplicate Dhan detailed columns')
    rows.fieldnames = columns
    records, skipped = {}, 0
    for row in rows:
        if None in row or None in row.values():
            raise ValueError(f'Ragged row {rows.line_num}')
        r = {k:v.strip() for k,v in row.items()}
        seg = SEGMENTS.get((r['EXCH_ID'].upper(),r['SEGMENT'].upper()))
        kind = r['INSTRUMENT'].upper()
        equity = kind == 'EQUITY'
        if not seg or not (equity or kind.startswith(('FUT','OPT'))):
            skipped += 1
            continue
        if equity != seg.endswith('_EQ') or not r['SYMBOL_NAME']:
            raise ValueError(f'Incompatible master row {rows.line_num}')
        sid = _sid(r['SECURITY_ID'])
        lot = _positive(r['LOT_SIZE'])
        if lot != int(lot):
            raise ValueError('Fractional lot')
        tick = _positive(r['TICK_SIZE']) / (100 if tick_unit=='paise' else 1)
        expiry = None
        if not equity:
            expiry = datetime.fromisoformat(r['SM_EXPIRY_DATE']).date()
            if expiry < day:
                raise ValueError(f'Expired on supplied master date at row {rows.line_num}')
        # The copied feed uses the underlying for cash and MCX. Keep exact aliases
        # supplied on this row, never a synthesized trading symbol.
        aliases = tuple(dict.fromkeys(r[k].upper() for k in
                        ('SYMBOL_NAME','UNDERLYING_SYMBOL','SEM_TRADING_SYMBOL') if r.get(k)))
        values = dict(trading_date=day.isoformat(), exchange_segment=seg, security_id=sid,
                      symbol=r['SYMBOL_NAME'], underlying=r.get('UNDERLYING_SYMBOL') or None, aliases=aliases, instrument=kind, lot_size=int(lot),
                      tick_size=tick, expiry=expiry.isoformat() if expiry else None,
                      revision=revision, tick_unit=tick_unit)
        if kind.startswith('OPT'):
            side = r.get('OPTION_TYPE','').upper()
            if side not in ('CE','PE'):
                raise ValueError('Missing CE or PE')
            values.update(side=side, strike=_positive(r.get('STRIKE_PRICE')))
        if (seg,sid) in records:
            raise ValueError(f'Duplicate identity at row {rows.line_num}')
        records[seg,sid] = MappingProxyType(values)
    if not records:
        raise ValueError('No supported contracts')
    return Master(day.isoformat(),revision,MappingProxyType(records),skipped)


def archive_csv(root, day, source, *, tick_unit='paise'):
    """Publish an immutable daily snapshot. Raw hash plus interpretation are pinned."""
    day = _date(day)
    raw = Path(source).read_bytes()
    master = _parse(raw,day,tick_unit)
    root = Path(root)
    root.mkdir(parents=True,exist_ok=True)
    dest = root / day.isoformat()
    meta = dict(schema=1, day=day.isoformat(), sha256=hashlib.sha256(raw).hexdigest(), revision=master.revision, tick_unit=tick_unit,
                supported=len(master.instruments), out_of_scope=master.out_of_scope)
    with TemporaryDirectory(dir=root) as temp:
        stage = Path(temp)/'publish'
        stage.mkdir()
        for name, data in [('detailed.csv',raw), ('manifest.json',json.dumps(meta,sort_keys=True).encode())]:
            with (stage/name).open('xb') as f:
                f.write(data)
                f.flush()
                os.fsync(f.fileno())
        try:
            stage.rename(dest)
        except OSError:
            if not dest.is_dir():
                raise
            if (dest/'manifest.json').read_bytes() != (stage/'manifest.json').read_bytes():
                raise ValueError('Master revision conflict')
            if (dest/'detailed.csv').read_bytes() != raw:
                raise ValueError('Master content mismatch')
    return master.revision


def load_master(root, day, revision=None):
    day = _date(day)
    folder = Path(root)/day.isoformat()
    meta = json.loads((folder/'manifest.json').read_text(encoding='utf-8'))
    raw = (folder/'detailed.csv').read_bytes()
    if (meta['schema']!=1 or meta['day']!=day.isoformat() or
            hashlib.sha256(raw).hexdigest()!=meta['sha256'] or
            (revision is not None and revision!=meta['revision'])):
        raise ValueError('Master revision mismatch')
    master = _parse(raw,day,meta['tick_unit'])
    if master.revision!=meta['revision']:
        raise ValueError('Master interpretation mismatch')
    if (len(master.instruments),master.out_of_scope)!=(meta['supported'],meta['out_of_scope']):
        raise ValueError('Master counts mismatch')
    return master


def _minute(t):
    if t=='24:00':
        return 1440
    if not re.fullmatch(r'([01]\d|2[0-3]):[0-5]\d', t):
        raise ValueError('Invalid local time')
    return int(t[:2])*60+int(t[3:])


def session_at(instant, segment, calendar, expiry=None):
    """Return a closed gate unless this dated product calendar positively permits it."""
    if instant.utcoffset() is None:
        raise ValueError('Timezone-aware timestamp required')
    local = instant.astimezone(IST)
    day = local.date().isoformat()
    answer = dict(trading_date=day, utc_date=instant.astimezone(timezone.utc).date().isoformat(),
                  phase='UNKNOWN', continuous=False, initial_balance=False)
    if expiry and _date(expiry)<local.date():
        return dict(answer,phase='EXPIRED')
    windows = calendar.get(day,{}).get(segment)
    if windows is None or segment not in SEGMENTS.values():
        return answer
    if windows in ('HOLIDAY','CLOSED'):
        return dict(answer,phase=windows)
    if not isinstance(windows,list) or not windows:
        raise ValueError('Missing session windows')
    minute = local.hour*60+local.minute
    prev,anchor = 0,None
    answer['phase']='CLOSED'
    for phase,start,end in windows:
        a,b = _minute(start),_minute(end)
        if phase not in PHASES or not prev<=a<b:
            raise ValueError('Unknown, overlapping or unordered phase')
        prev=b
        if phase=='CONTINUOUS' and anchor is None:
            anchor=a
        if a<=minute<b:
            answer.update(phase=phase,continuous=phase=='CONTINUOUS',
                          initial_balance=phase=='CONTINUOUS' and minute<anchor+60)
    return answer


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('day')
    p.add_argument('--source',type=Path)
    p.add_argument('--tick-unit',choices=['paise','INR'],default='paise')
    p.add_argument('--lookup',nargs=2,metavar=('SEGMENT','ID'))
    args=p.parse_args()
    if args.source:
        print(archive_csv(args.root,args.day,args.source,tick_unit=args.tick_unit))
    registry=load_master(args.root,args.day)
    print(registry.revision,len(registry.instruments),registry.out_of_scope)
    if args.lookup:
        print(json.dumps(dict(registry.lookup(*args.lookup)), default=str))

