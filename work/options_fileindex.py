"""Rebuild the GitHub OPTIONS index from staged files and check document links."""
from pathlib import Path
from urllib.parse import quote, unquote
from collections import defaultdict
import json,re,subprocess
base=Path(__file__).resolve().parents[1]
import argparse,posixpath
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--check',action='store_true',help='Compare the staged index with the staged tree')
args=parser.parse_args()
repo=base
out=base/'FILEINDEX.md'
def git(*args,**kw):
    return subprocess.check_output(['git','-C',str(repo),*args],**kw)
def link(p,title=None):
    rel=p.relative_to(base).as_posix()
    return '['+(title or rel).replace('[',r'\[').replace(']',r'\]')+']('+quote(rel,safe='/.-_')+')'
def clean(s):
    return re.sub(r'\s+',' ',s).strip().replace('|','&#124;').replace('<','&lt;').replace('>','&gt;').replace(chr(96),"'").replace('[','(').replace(']',')')
def short(s):
    s=clean(s)
    return s if len(s)<=105 else s[:102].rsplit(' ',1)[0]+'…'
def describe(name,data):
    p=Path(name)
    key=p.name
    fixed={'GEX-HYBRID-REVIEW.md':'GEX and ORB integration review, numerical failures, chart design and build acceptance tests',
           'India.ps1':'Windows setup, verify, test, run, depthlens and research commands',
           'INDIA.md':'Dependencies, install steps and offline replay URLs',
           'phase26_server.py':'Launch the original UI on loopback with synthetic RAM and retained WebSocket feeds',
           'phase26_check.py':'Browser checks for top-20 parity, seek, midpoint and GIF export',
           'phase26_bench.py':'Measure browser pacing and memory with deterministic depth input',
           'phase25_run.py':'Build the replay fixture and run the projection and rule engine',
           'dhan-source.ts':'Connect Dhan, ORB and archive sources to the original chart and controls',
           'orb20.py':'Optional ORB snapshot and history bridge for an external local service',
           'dhan_feed.py':'Offline 5-level Full packet decoder extracted from the isolated recorder',
           'phase26.ts':'Validate and decode binary keyframes and deltas',
           'phase26-feed.ts':'Worker WebSocket reception, transferable buffers and acknowledgements',
           'dhan-replay.ts':'Dhan replay connector for the shared order book',
           'pages.yml.disabled':'Inactive upstream Pages workflow',
           'LICENSE':'License terms and attribution', 'Cargo.lock':'Pinned Rust dependency resolution',
           'package-lock.json':'Pinned npm dependency resolution','pnpm-lock.yaml':'Pinned DepthLens workspace dependencies',
           '.gitignore':'Git exclusions','requirements.txt':'Pinned Windows Python environment',
           'synthetic-eq-v1.parquet':'Generated synthetic equity fixture, 60 observations',
           'phase1_rules.mjs':'Headless simulation host for the chart rule interpreter'}
    if key in fixed:return fixed[key]
    if p.suffix.lower() in ('.png','.ico','.jpg','.webp','.gif','.svg','.wasm','.woff2'):
        return ('Compiled WebAssembly' if p.suffix=='.wasm' else 'Asset')+' · '+clean(p.stem)
    s=data.decode('utf-8-sig',errors='replace')
    if key.endswith('.test.mts'):
        m=re.search(r"""(?m)^\s*(?:test|it|describe)\(\s*['"\x60]([^'"\x60\n]{6,})""",s)
        return 'Test · '+short(m[1] if m else key[:-9].replace('-',' '))
    if p.suffix=='.md':
        m=re.search('(?m)^# +(.+)',s)
        return short(m[1] if m else p.stem)
    if '/news/entries/' in name:return 'Release note · '+clean(p.stem)
    if '/i18n/' in name and p.suffix=='.json':return 'Translation catalog · '+clean(p.stem)
    if p.suffix=='.py':
        m=re.match(r"""(?:\x22{3}|\x27{3})([^\n"]+)""",s)
        if m:return short(m[1])
    names=re.findall(r'(?m)^(?:export (?:default )?(?:async )?(?:abstract )?(?:class|function|const|interface|type|enum)|pub (?:fn|struct|enum|trait)|(?:async )?def|class)\s+([A-Za-z_]\w*)',s)
    if names:return 'Symbols · '+', '.join(names[:4])
    if p.suffix=='.json':
        try:
            obj=json.loads(s)
            if isinstance(obj,dict):return 'JSON keys · '+short(', '.join(list(obj)[:4]))
        except ValueError:pass
    return clean((p.suffix[1:].upper() or 'File')+' · '+p.stem.replace('-',' ').replace('_',' '))
groups=defaultdict(list)
if git('ls-files','-u'):
    raise SystemExit('Resolve merge conflicts before generating the index.')
rows=git('ls-files','--stage','-z').decode().strip('\0').split('\0')
rows=[x for x in rows if x.split('\t')[1]!='FILEINDEX.md']
raw=git('cat-file','--batch',input=''.join(x.split('\t')[0].split()[1]+'\n' for x in rows).encode())
i=0
for row in rows:
    meta,name=row.split('\t',1)
    oid=meta.split()[1]
    end=raw.index(b'\n',i)
    obj,typ,size=raw[i:end].decode().split()
    assert obj==oid and typ=='blob'
    i=end+1
    data=raw[i:i+int(size)]
    i+=int(size)+1
    key=name.split('/')[0] if '/' in name else 'Root'
    if key=='src':key='/'.join(name.split('/')[:2])
    if name.startswith('backend/hyperliquid-'):key='DepthLens'
    elif name.startswith('backend/phase2/'):key='Rust core'
    elif name.startswith('backend/recorder/'):key='Recorder copy'
    groups[key].append((name,describe(name,data),len(data),obj[:12]))
assert i==len(raw)
groups['Root'].append(('FILEINDEX.md','This generated inventory','—','—'))
lines=['# OPTIONS file index','',
    f'**{len(rows)+1:,} indexed files** · [Progress and remaining work](FINISHED-AND-REMAINING.md) · [Integration plan](docs/fable/PLAN.md) · [Windows setup](INDIA.md)','',
    'Each file path opens its repository file. Use the contents below or search for a filename. Details identify the role, a sample test or selected symbols. The inventory includes local changes since the [earlier application snapshot](https://github.com/onlyvictus-bit/OPTIONS/tree/e7c975105e2a2cdd42289428c22dc8eca6866da1).','',
    'Sizes are Git blob bytes. IDs are the first 12 characters of the Git blob hash. The index omits its own size and hash to avoid a circular dependency. File presence alone does not prove runtime coverage.','',
    '**Phase 3 offline hardening is paused.** [Verified results](FINISHED-AND-REMAINING.md#current-build-and-decision) · [Current architecture](docs/architecture.md#india-offline-architecture) · [Deferred work](FINISHED-AND-REMAINING.md#deferred-phase-3-work)','',
    'The local checkpoint recorded 303 passing regression checks and two archive runs with one million trades each. The 1/4/8-pane tests on one chart missed the rendering target. Independent charts and full-depth reconstruction remain open.','',
    '## Start here','',
    '**[Offline GEX sessions](GEX-OFFLINE.md)** · [Build order and release tests](GEX-HYBRID-REVIEW.md#build-order-and-release-tests). First verify that spot, futures, CE/PE quotes and open interest belong to the same underlying and were available at the replay time.','',
    '| Task | File |','|---|---|']
for title,path in [
    ('Calculate an offline GEX session','scripts/gex-session.mts'),
    ('Inspect the chart dialog','src/app/gex-panel.ts'),
    ('Review the GEX and ORB plan','GEX-HYBRID-REVIEW.md'),
    ('Review the offline architecture','docs/architecture.md'),
    ('Verify three original chart routes','backend/phase3_check.py'),
    ('Check mixed CE, PE and futures','backend/test_phase31_instruments.py'),
    ('Trace sequence and Parquet validation','backend/phase3_store.py'),
    ('Reproduce boundary cases','backend/test_phase3_contract.py'),
    ('Trace the typed worker','src/app/browser/phase26-feed.ts'),
    ('Inspect the subscription supervisor','backend/phase2/phase3-adapters.ts'),
    ('Install and run','INDIA.md'),('Windows commands','India.ps1'),('Start the synthetic server','backend/phase26_server.py'),('Trace the browser adapter','src/app/dhan-source.ts'),('Inspect storage','backend/phase24_store.py'),('Inspect Rust book analytics','backend/hyperliquid-market-depth-analyzer/crates/analytics/src/lib.rs'),('Check legacy replay','backend/phase26_check.py')]:
    lines.append('| '+title+' | '+link(repo/path,path)+' |')
lines+=['','## Contents','','| Section | Files | Bytes |','|---|---:|---:|']
def anchor(k):return k.lower().replace(' ','-').replace('/','').replace('.','')
for k,files in sorted(groups.items()):
    lines.append(f'| [{k}](#{anchor(k)}) | {len(files)} | {sum(x[2] for x in files if isinstance(x[2],int)):,} |')
lines+=['','[Regenerate and verify this index](FINISHED-AND-REMAINING.md#maintenance)','']
for k,files in sorted(groups.items()):
    lines+=['## '+k,'','| Release path | Details | Bytes | Blob |','|---|---|---:|---|']
    for name,desc,n,oid in sorted(files):
        lines.append(f'| {link(repo/name,name)} | {desc} | {format(n,',') if isinstance(n,int) else n} | {oid} |')
    lines+=['','[Contents](#contents)','']
text='\n'.join(lines).rstrip()+'\n'
paths={row.split('\t')[1] for row in rows}|{'FILEINDEX.md'}
if args.check and git('show',':FILEINDEX.md').decode('utf8')!=text:
    raise SystemExit('Staged FILEINDEX.md is stale. Regenerate and stage it.')
docs={'FILEINDEX.md':text}
for name in ['FINISHED-AND-REMAINING.md','docs/fable/PLAN.md','README.md','INDIA.md','docs/architecture.md','GEX-HYBRID-REVIEW.md']:
    doc=git('show',':'+name).decode('utf8')
    docs[name]=doc.split('<p align="center">')[0] if name=='README.md' else doc
links=0
for name,doc in docs.items():
    for dest in re.findall(r'\]\(([^)]+)\)',doc):
        if dest.startswith(('https://','http://127.0.0.1:')):continue
        path,_,frag=dest.partition('#')
        target=posixpath.normpath(posixpath.join(posixpath.dirname(name),unquote(path))) if path else name
        if target not in paths:raise SystemExit(f'Broken link in {name}: {dest}')
        if frag and not any(anchor(x)==frag for x in re.findall(r'^## (.*)$',docs[target],re.M)):
            raise SystemExit(f'Broken heading in {name}: {dest}')
        links+=1
indexed=[unquote(x) for x in re.findall(r'^\| \[.*?\]\(([^)]+)\) \| .*? \| [\d,—]+ \| (?:[0-9a-f]{12}|—) \|$',text,re.M)]
if len(indexed)!=len(paths) or set(indexed)!=paths:raise SystemExit('File coverage mismatch')
if not args.check:out.write_bytes(text.encode('utf8'))
print('Verified',len(paths),'unique files in',len(groups),'sections and',links,'relative links.')
