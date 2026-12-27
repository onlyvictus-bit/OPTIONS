"""Replay only on loopback, using the original compiled LiquidityMapperFast UI."""
import json,sys,tempfile,uvicorn
from pathlib import Path
from phase23_preview import build as preview,fixture_slot,DAY
from phase1_master import load_master
from phase24_journal import Journal
from phase24_store import project
from phase23_check import check
OUT=Path('outputs/phase24')

def build(root):
    def publish(folder,status):
        master=load_master(root.parent/'master',DAY,status['master'])
        calendar=fixture_slot(master,['ce']).calendar
        reader=project(folder,root.parent/'hot',calendar)
        status.update(tier=reader.m['tier'],revision=reader.m['revision'],counts=reader.m['counts'])
        return reader.page
    app,p=preview(root,archive_type=Journal,replay_factory=publish)
    return app,p

if __name__=='__main__':
    if sys.argv[1:]==['--serve']:
        with tempfile.TemporaryDirectory() as tmp:
            app,_=build(Path(tmp)/'raw')
            uvicorn.run(app,host='127.0.0.1',port=18146,access_log=False)
    elif len(sys.argv)==1:
        check(build,OUT)
        status=json.loads((OUT/'adapter.json').read_text())
        assert status['tier']=='hot' and status['counts']['gap']==2
        assert status['counts']['key']+status['counts'].get('delta',0)==181
        print('COLD_CHART_OK')
    else:raise SystemExit('expected no arguments or --serve')
