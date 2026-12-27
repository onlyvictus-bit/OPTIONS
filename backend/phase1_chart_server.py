"""Read-only original LiquidityMapperFast host for sealed offline depth captures."""
import json
import re
import sqlite3
import threading
from contextlib import closing
from pathlib import Path

import duckdb
import pyarrow
import uvicorn
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from phase1_binary import Decoder
from phase1_raw import ROOT
from phase1_sync import attach
from phase1_depth_index import page, frame
from phase1_index_instruments import metadata
from fastapi.responses import Response
import zlib

DIST = Path(__file__).resolve().parents[1] / "dist-phase26"
NAME = re.compile(r"[a-zA-Z0-9_-]{1,64}")
NO_CACHE = {"Cache-Control": "no-store"}
BAD_ARCHIVE = (ValueError, TypeError, KeyError, OverflowError, OSError, sqlite3.Error,
               pyarrow.ArrowException, duckdb.Error, zlib.error)


def sealed(root, key):
    folder = root / key
    path = folder / "capture.sqlite"
    if (not NAME.fullmatch(key) or folder.is_symlink() or folder.resolve() != folder
            or path.is_symlink() or not path.is_file()):
        raise HTTPException(404, "Unknown raw archive")
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=1)) as db:
        meta, active, tail, end = db.execute(
            "select identity,active,tail,(select max(last) from segments) from state where id=1"
        ).fetchone()
    if active or tail != end:
        raise HTTPException(409, "Capture still open or interrupted")
    info = json.loads(meta)
    if info["schema"] != 1 or info["source"] != "offline_binary" or info["sampled"] is not False:
        raise ValueError("Expected raw binary evidence")
    decoder = Decoder(info["segment"], info["sid"], info["level"], info["tick"])
    return folder, decoder


def create_app(root=ROOT, dist=DIST, *, preview=None, adapter_status=None, replay_page=page):
    root = Path(root).resolve()
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1"])
    lock = threading.BoundedSemaphore(1)

    @app.middleware("http")
    async def offline_only(request, call_next):
        if (request.url.path in ("/", "/index.html") and
                request.query_params.getlist("feed") != ["raw"]):
            response = RedirectResponse("/?feed=raw", headers=NO_CACHE)
        else:
            response = await call_next(request)
            if (response.headers.get("content-type", "").startswith("text/html")
                    and request.url.path not in ("/", "/index.html")):
                response = RedirectResponse("/?feed=raw", headers=NO_CACHE)
        response.headers["Content-Security-Policy"] = "connect-src 'self'; frame-ancestors 'none'"
        return response

    @app.get("/raw-index.json")
    def index():
        archives = [] if preview is None else [preview.catalog()]
        for path in sorted(root.iterdir()) if root.is_dir() else ():
            try:
                _, d = sealed(root, path.name)
                extras = metadata(path, d)
            except (HTTPException, *BAD_ARCHIVE):
                continue
            archives.append(dict(key=path.name, level=d.level, segment=d.segment, sid=d.sid, **extras))
        return JSONResponse(archives, headers=NO_CACHE)

    @app.get("/raw.json")
    def read(key: str, start: int = Query(0, ge=0, le=2**53-1),
             limit: int = Query(300, ge=1, le=300),
             from_ns: int | None = Query(None, ge=0, le=2**63-1),
             to_ns: int | None = Query(None, ge=0, le=2**63-1)):
        if from_ns is not None and to_ns is not None and from_ns >= to_ns:
            raise HTTPException(422, "Empty time range")
        if not lock.acquire(timeout=8):
            raise HTTPException(503, "Raw history reader busy", headers={"Retry-After": "2"})
        try:
            if preview is not None and key==preview.key:
                return JSONResponse(preview.read(start,limit,from_ns,to_ns),headers=NO_CACHE)
            folder, decoder = sealed(root, key)
            instrument = dict(exchange_segment=decoder.segment, security_id=decoder.sid,
                              symbol=decoder.market, tick_size=float(decoder.step))
            instrument.update(metadata(folder, decoder))
            result = replay_page(folder, instrument, decoder.level, frame, start, limit, from_ns, to_ns)
            if result is None:
                raise HTTPException(416, "No complete book in this range")
            body, rev, built = result
            body, rev = attach(folder, instrument, body, rev)
            return Response(body, media_type="application/json", headers={
                **NO_CACHE, "X-Depth-Index": "built" if built else "hit", "X-Depth-Revision": rev})
        except BAD_ARCHIVE as exc:
            raise HTTPException(409, "Invalid or incomplete raw segment") from exc
        finally:
            lock.release()

    if adapter_status is not None:
        @app.get("/adapter.json")
        def adapter_summary():
            return JSONResponse(adapter_status,headers=NO_CACHE)

    app.mount("/", StaticFiles(directory=dist, html=True))
    return app


if __name__ == "__main__":
    uvicorn.run(create_app(), host="127.0.0.1", port=18143, access_log=False)
