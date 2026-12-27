"""Start the built Next app briefly and compare the rendered ladder with a synthetic Parquet file."""
import json
from pathlib import Path
import os
import socket
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect
from dhan_import import ROOT, convert


def verify(paths):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        port = sock.getsockname()[1]
    base = f"http://127.0.0.1:{port}"
    with (ROOT/"ui-server.log").open("w") as log, tempfile.TemporaryDirectory() as tmp:
        server = subprocess.Popen(["node","node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",str(port)],
                                  cwd=ROOT/"apps/web",stdout=log,stderr=subprocess.STDOUT,
                                  env=dict(os.environ,NEXT_TELEMETRY_DISABLED="1"))
        try:
            for i in range(80):
                if server.poll() is not None:
                    raise RuntimeError("Next failed to start. See ui-server.log.")
                try:
                    with urlopen(base+"/dhan",timeout=1) as response:
                        if response.status==200: break
                except OSError:
                    time.sleep(.25)
            with sync_playwright() as p:
                browser=p.chromium.launch(headless=True)
                page=browser.new_page()
                page.route("**/*",lambda route: route.continue_() if route.request.url.startswith(base+"/") else route.abort())
                page.goto(base+"/dhan",wait_until="networkidle")
                for i,source in enumerate(paths):
                    target=Path(tmp)/f"test-{i}.json"
                    convert(Path(source),target)
                    books=json.loads(target.read_text())["books"]
                    page.locator("input[type=file]").set_input_files(str(target))
                    expect(page.locator("h2")).to_contain_text(books[0]["market"])
                    for j,side in enumerate(("bids","asks")):
                        rows=page.locator("table").nth(j).locator("tbody tr")
                        expect(rows).to_have_count(len(books[0][side]))
                        assert rows.first.locator("td").all_text_contents()[:3]==[str(books[0][side][0][key]) for key in ("price","size","orders")]
                    page.get_by_role("button",name="Play").click()
                    expect(page.get_by_role("slider")).not_to_have_value("0")
                    page.get_by_role("button",name="Pause").click()
                    page.get_by_role("slider").press("End")
                    expect(page.get_by_role("slider")).to_have_value(str(len(books)-1))
                    expect(page.locator("tbody").first.locator("tr").first.locator("td").nth(1)).to_have_text(books[-1]["bids"][0]["size"])
                    print("UI PASS",books[0]["market"],len(books[0]["bids"]),len(books))
                page.locator("input[type=file]").set_input_files(dict(name="bad.json",mimeType="application/json",buffer=b"{}"))
                expect(page.locator("main").get_by_role("alert")).to_contain_text("Invalid export")
                expect(page.locator("table")).to_have_count(0)
                print("UI PASS invalid input clears stale data")
                browser.close()
        finally:
            server.terminate()
            server.wait(timeout=10)


if __name__=="__main__":
    if not sys.argv[1:]:
        raise SystemExit("Pass one or more synthetic Parquet files")
    verify(sys.argv[1:])
