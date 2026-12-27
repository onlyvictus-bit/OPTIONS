"""Bounded, isolated replay of synthetic decisions. Never dispatches alerts."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import threading

ROOT = Path(__file__).resolve().parent
HOST = ROOT / 'phase1_rules.mjs'
VM = ROOT.parent / 'build' / 'tools' / 'src' / 'app' / 'script'
MAX_ROWS = 4096
MAX_BYTES = 4 * 1024**2
_WORKERS = threading.BoundedSemaphore(2)


def _version(threshold, cooldown_ns):
    h = hashlib.sha256(f'simulation-v1/{threshold}/{cooldown_ns}'.encode())
    for p in [HOST, Path(__file__).resolve(), *sorted(VM.rglob('*.js'))]:
        h.update(p.relative_to(ROOT.parent).as_posix().encode() + b'\0')
        h.update(hashlib.sha256(p.read_bytes()).digest())
    return h.hexdigest()


def _pack(rows):
    data = bytearray()
    for i, row in enumerate(rows):
        if i >= MAX_ROWS:
            raise BufferError('simulation backlog')
        if type(row) is not dict or row.get('synthetic') is not True:
            raise ValueError('synthetic input required')
        if len(row) > 64:
            raise BufferError('oversized row')
        for name in ('sampled','gap_before','heartbeat_ok','is_downsampled','alerts_enabled','continuous_eligible'):
            if name in row and type(row[name]) is not bool:
                raise ValueError('invalid flag')
        # Pass only the rule contract to the interpreter.
        fields = ('synthetic','market','seq_no','ingest_ts_ns','metrics','kind','session','auth',
                  'health','sampled','gap_before','heartbeat_ok','is_downsampled','alerts_enabled',
                  'continuous_eligible','auth_seconds')
        event = {k:row[k] for k in fields if k in row}
        for chunk in json.JSONEncoder(allow_nan=False,separators=(',',':')).iterencode(event):
            if len(chunk)>16384:
                raise BufferError('oversized field')
            data.extend(chunk.encode())
            if len(data)>=MAX_BYTES:
                raise BufferError('simulation bytes')
        data.append(10)
    return data


def simulate(rows, *, threshold='0.5', cooldown_ns=1_000_000_000, timeout=10):
    """One complete bounded replay per call. Never split a run to reset cooldown."""
    _policy(threshold,cooldown_ns,timeout)
    if not _WORKERS.acquire(blocking=False):
        raise BufferError('simulation workers busy')
    try:
        data = _pack(rows)
        version = _version(threshold,cooldown_ns)
        proc = subprocess.run(**_command(threshold),input=bytes(data),timeout=timeout,check=True)
        lines = proc.stdout.splitlines()
        if len(lines)!=data.count(10) or len(proc.stdout)>MAX_BYTES or version!=_version(threshold,cooldown_ns):
            raise RuntimeError('invalid rule batch or revision drift')
        outbox, decisions, last = [], [], {}
        for payload,line in zip(data.splitlines(),lines,strict=True):
            row, result = json.loads(payload), json.loads(line)
            _decide(row,result,version,last,cooldown_ns,outbox)
            decisions.append(result)
        return dict(rule_version=version,outbox=outbox,decisions=decisions)
    finally:
        _WORKERS.release()

def _policy(threshold,cooldown_ns,timeout):
    if (type(threshold) is not str or not re.fullmatch(r'(?:0\.\d{1,8}|1)',threshold)
            or float(threshold)<=0 or type(cooldown_ns) is not int or not 0<=cooldown_ns<2**63
            or type(timeout) not in (float,int) or not 0<timeout<=30):
        raise ValueError('invalid rule policy')

def _command(threshold):
    node = shutil.which('node')
    if not node:
        raise RuntimeError('Node unavailable')
    env = {k:os.environ[k] for k in ('SYSTEMROOT','WINDIR') if k in os.environ}
    return dict(args=[node,'--max-old-space-size=64','--permission',
                           '--allow-fs-read='+str(ROOT.parent/'build'/'tools'),
                           '--allow-fs-read='+str(HOST),str(HOST),'--threshold='+threshold],
                          cwd=ROOT,env=env,stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL)

def _decide(row,result,version,last,cooldown_ns,outbox):
    if (result.get('offline') is not True or result.get('delivered') is not False
            or result.get('decision') not in ('SUPPRESSED','NO_MATCH','MATCH')):
        raise RuntimeError('rule protocol error')
    if result['decision']!='SUPPRESSED':
        if any(result.get(k)!=row.get(k) for k in ('market','seq_no','ingest_ts_ns')):
            raise RuntimeError('uncorrelated decision')
    result['rule_version'] = version
    if result['decision']=='MATCH':
        side = result['reason']
        if side not in ('BID_IMBALANCE','ASK_IMBALANCE'):
            raise RuntimeError('unknown signal')
        key = (result['market'],side)
        now = int(result['ingest_ts_ns'])
        if key in last and now-last[key] < cooldown_ns:
            result.update(decision='SUPPRESSED',reason='COOLDOWN',signal=side)
        else:
            last[key] = now
            result['signal_id'] = f"{version}|{key[0]}|{side}|{result['seq_no']}|{now}"
            outbox.append(result.copy())
