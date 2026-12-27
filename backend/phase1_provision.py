"""Publish local reference pairs once per IST day, with no network or credential access.

Place detailed.csv and calendar.json under ROOT/inbox/YYYY-MM-DD. Calendar format
matches phase1_master.session_at with segment:security_id and segment:instrument
overrides. Existing archived pairs are never overwritten. The input date must
come from the data owner. No dates are inferred from file timestamps.
"""
from __future__ import annotations

import csv
import hashlib
import json
import os
from datetime import datetime, timezone
from decimal import Decimal, DecimalException
from pathlib import Path
from tempfile import TemporaryDirectory

from phase1_master import IST, SEGMENTS, archive_csv, load_master, session_at


def _unique(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError('Duplicate calendar key')
    return obj


def _calendar(raw,day):
    days = json.loads(raw.decode('utf-8-sig'),object_pairs_hook=_unique)
    if not isinstance(days,dict) or day not in days:
        raise ValueError('Missing calendar day')
    schedule = days[day]
    if not isinstance(schedule,dict) or not schedule:
        raise ValueError('Missing calendar day')
    instant = datetime.fromisoformat(day).replace(tzinfo=IST)
    for key,windows in schedule.items():
        segment,sep,suffix=key.partition(':')
        if segment not in SEGMENTS.values() or (sep and not suffix.isalnum()) or windows is None:
            raise ValueError('Invalid calendar scope')
        session_at(instant,segment,{day:{segment:windows}})
    return schedule,hashlib.sha256(raw).hexdigest()


def _check_overrides(schedule,master):
    # A typo in a special closing time must never fall back to a wider session.
    overrides = {scope for scope in schedule if ':' in scope}
    if not overrides:
        return
    for (segment,sid), record in master.instruments.items():
        overrides.discard(segment+':'+sid)
        overrides.discard(segment+':'+record['instrument'])
        if not overrides:
            return
    raise ValueError('Unknown calendar override for this master')


def _signature(folder):
    result=[]
    for name in ('manifest.json','detailed.csv','calendar.json'):
        path=folder/name
        try:
            stat=path.stat()
        except FileNotFoundError:
            result.append(None)
        else:
            result.append((stat.st_ino,stat.st_size,stat.st_mtime_ns,stat.st_ctime_ns))
    return tuple(result)


class Provisioner:
    def __init__(self,root,*,tick_unit='paise'):
        self.root=Path(root)
        self.tick_unit=tick_unit
        self._key=None
        self._pair=None

    def _load(self,day,*,verify=False):
        inbox=self.root/'inbox'/day
        archive=self.root/'reference'
        dest=archive/day
        for folder in (inbox,dest):
            if folder.resolve()!=self.root.resolve()/folder.parent.name/day:
                raise ValueError('Indirect reference directory')
            if any((folder/n).is_symlink() for n in ('detailed.csv','calendar.json','manifest.json')):
                raise ValueError('Indirect reference file')
        if not dest.exists():
            if not all((inbox/n).is_file() for n in ('detailed.csv','calendar.json')):
                return None
            archive.mkdir(parents=True,exist_ok=True)
            raw=(inbox/'calendar.json').read_bytes()
            schedule,revision=_calendar(raw,day)
            with TemporaryDirectory(dir=archive) as temp:
                stage=Path(temp)/day
                archive_csv(temp,day,inbox/'detailed.csv',tick_unit=self.tick_unit)
                _check_overrides(schedule,load_master(temp,day))
                manifest=stage/'manifest.json'
                meta=json.loads(manifest.read_bytes())
                meta['calendar_revision']=revision
                for file,data in [(stage/'calendar.json',raw),(manifest,json.dumps(meta,sort_keys=True).encode())]:
                    with file.open('wb') as f:
                        f.write(data)
                        f.flush()
                        os.fsync(f.fileno())
                try:
                    stage.rename(dest)
                except OSError:
                    if not dest.is_dir():
                        raise
        signature=(day,_signature(dest),_signature(inbox))
        if verify or signature!=self._key:
            self._key=None
            self._pair=None
            m=json.loads((dest/'manifest.json').read_bytes(),object_pairs_hook=_unique)
            schedule,revision=_calendar((dest/'calendar.json').read_bytes(),day)
            if revision!=m['calendar_revision'] or m['tick_unit']!=self.tick_unit:
                raise ValueError('Reference revision mismatch')
            for name,digest in [('detailed.csv',m['sha256']),('calendar.json',revision)]:
                f=inbox/name
                if f.exists() and hashlib.sha256(f.read_bytes()).hexdigest()!=digest:
                    raise ValueError('Conflicting reference')
            master=load_master(archive,day,m['revision'])
            _check_overrides(schedule,master)
            if signature!=(day,_signature(dest),_signature(inbox)):
                raise ValueError('Reference changed while reading')
            self._pair=(master,schedule,revision)
            self._key=signature
        return self._pair

    @staticmethod
    def _state(instant,record,schedule):
        segment=record['exchange_segment']
        scopes=(segment+':'+record['security_id'],segment+':'+record['instrument'],segment)
        scope=next((key for key in scopes if key in schedule),None)
        if scope is None:
            return None
        day=record['trading_date']
        state=session_at(instant,segment,{day:{segment:schedule[scope]}},record['expiry'])
        return dict(state,calendar_scope=scope,expiry_day=record['expiry']==day)

    def select(self,ms,segment,*,master_revision=None,calendar_revision=None,**selection):
        """Cold path for a new selection. Verify bytes even on a warm cache.

        A closed or holiday session can be selected for history. Only continuous
        periods are eligible for continuous-session analysis. No live permissions.
        """
        if type(ms) is not int or not 0 <= ms <= 9223372036854:
            raise ValueError('Expected a supported receipt timestamp in milliseconds')
        instant=datetime.fromtimestamp(ms//1000,timezone.utc)
        day=instant.astimezone(IST).date().isoformat()
        pair=self._load(day,verify=True)
        if pair is None:
            raise FileNotFoundError('Missing reference pair for '+day)
        master,schedule,revision=pair
        if ((master_revision is not None and master.revision!=master_revision) or
                (calendar_revision is not None and revision!=calendar_revision)):
            raise ValueError('Pinned reference mismatch')
        record=master.select(segment,**selection)
        state=self._state(instant,record,schedule)
        if not state:
            raise ValueError('Missing session for selected contract')
        kind=record['instrument']
        instrument_type='equity' if kind=='EQUITY' else 'option' if kind.startswith('OPT') else 'future'
        instrument={key:record[key] for key in ('exchange_segment','security_id','symbol',
                    'lot_size','tick_size','expiry','side','strike') if key in record}
        instrument['instrument_type']=instrument_type
        return dict(state,metadata_status='MATCHED',instrument=instrument,contract=kind,
                    master_revision=master.revision,calendar_revision=revision)

    def resolve(self,ms,meta):
        result=dict(phase='UNKNOWN',continuous=False,initial_balance=False,trading_date=None,
                    utc_date=None,master_revision=None,calendar_revision=None,metadata_status='INVALID')
        try:
            if type(ms) is not int or ms<0:
                return result
            instant=datetime.fromtimestamp(ms//1000,timezone.utc)
            day=instant.astimezone(IST).date().isoformat()
            result.update(trading_date=day,utc_date=instant.date().isoformat())
            pair=self._load(day)
            if not pair:
                return dict(result,metadata_status='MISSING')
            master,schedule,revision=pair
            result.update(master_revision=master.revision,calendar_revision=revision)
            segment=meta['exchange_segment']
            try:
                record=master.lookup(segment,meta['security_id'])
            except (KeyError,ValueError):
                return dict(result,metadata_status='MISMATCH')
            symbol=meta.get('symbol')
            if not isinstance(symbol,str) or symbol.upper() not in record['aliases']:
                return dict(result,metadata_status='MISMATCH')
            for k in ('expiry','side','strike','lot_size','tick_size'):
                value=meta.get(k)
                if k in ('strike','tick_size') and value is not None:
                    value=Decimal(str(value))
                if isinstance(value,bool) or value!=record.get(k):
                    return dict(result,metadata_status='MISMATCH')
            state=self._state(instant,record,schedule)
            if not state:
                return dict(result,metadata_status='UNKNOWN_SCHEDULE')
            return dict(result,**state,metadata_status='MATCHED')
        except (ValueError,TypeError,AttributeError,KeyError,OSError,OverflowError,csv.Error,DecimalException):
            return result
