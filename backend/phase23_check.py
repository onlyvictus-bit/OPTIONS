"""Original application browser checks over an isolated local-only test service."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json,socket,threading,time
import uvicorn
from urllib.request import urlopen
from phase2_verify import parity,browser
from phase23_preview import build

def check(build=build,out=Path('outputs/phase23')):
    out.mkdir(exist_ok=True,parents=True)
    with TemporaryDirectory() as tmp,socket.socket() as listener:
        built=[]
        def capture(root):
            app,preview=build(root)
            assert len(preview.projections)==181
            assert all(p['adapter_revision']=='phase23-v1' and p['subindex']==1 and
                       p['master_revision'] and p['calendar_revision'] for p in preview.projections)
            built.append(app)
            return app,preview
        parity(Path(tmp)/'raw',build=capture)
        listener.bind(('127.0.0.1',0))
        url=f'http://127.0.0.1:{listener.getsockname()[1]}/'
        service=uvicorn.Server(uvicorn.Config(built[0],log_level='error',access_log=False,timeout_keep_alive=1,timeout_graceful_shutdown=5))
        # Use a socket-only selector loop for the isolated HTTP harness.
        # Keep Playwright on its own normal Windows subprocess loop.
        import asyncio
        def serve():
            with asyncio.Runner(loop_factory=asyncio.SelectorEventLoop) as runner:
                runner.run(service.serve(sockets=[listener]))
        worker=threading.Thread(target=serve,daemon=True)
        worker.start()
        try:
            for _ in range(200):
                if service.started:break
                time.sleep(.05)
            assert service.started
            with urlopen(url+'adapter.json',timeout=5) as response:status=json.load(response)
            assert status['synthetic'] and status['books']==181 and status['warmed']==180
            assert (status['level'],status['saved'],status['phase'])==(200,20,'CONTINUOUS')
            (out/'adapter.json').write_text(json.dumps(status,indent=2))
            browser(url,out)
        finally:
            service.should_exit=True
            worker.join(timeout=15)
            assert not worker.is_alive() and not service.server_state.connections and not service.server_state.tasks
    print('ADAPTER_CHART_OK')
if __name__=='__main__':check()
