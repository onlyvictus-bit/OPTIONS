param([ValidateSet('setup','verify','run','depthlens','research','test')][string]$Task='run')
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:PYTHONUTF8 = '1'
$env:PYTHONNOUSERSITE = '1'
$env:NEXT_TELEMETRY_DISABLED = '1'
$py = Join-Path $PSScriptRoot '.venv/Scripts/python.exe'
$lens = Join-Path $PSScriptRoot 'backend/hyperliquid-market-depth-analyzer'
function Invoke-IndiaStep {
    $Exe, $Arguments = $args
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Step failed ($LASTEXITCODE) $Exe $Arguments" }
}
if ($Task -eq 'setup') {
    foreach ($tool in 'python','node','npm.cmd','cargo') { Get-Command $tool -ErrorAction Stop | Out-Null }
    Invoke-IndiaStep python -c 'import sys; assert sys.version_info >= (3,12)'
    Invoke-IndiaStep node -e 'if(parseInt(process.versions.node)<24) process.exit(1)'
    if (!(Test-Path $py)) { Invoke-IndiaStep python -m venv .venv }
    Invoke-IndiaStep $py -m pip install --disable-pip-version-check --only-binary=:all: -r backend/requirements.txt
    Invoke-IndiaStep $py -m pip check
    Invoke-IndiaStep $py -m playwright install chromium
    Invoke-IndiaStep npm.cmd ci --no-fund --no-audit
    Invoke-IndiaStep npm.cmd run build:tools
    $env:VITE_DHAN='1'
    $env:HLM_SOURCEMAP='off'
    Invoke-IndiaStep node node_modules/vite/bin/vite.js build --config vite.config.mts --outDir ../../dist-phase26
    Invoke-IndiaStep cargo build --locked --manifest-path backend/phase2/Cargo.toml --target-dir backend/phase2/target --bin of-core --example phase25 --example phase3
    Invoke-IndiaStep cargo build --locked --manifest-path "$lens/Cargo.toml" --target-dir "$lens/target/dhan" -p analytics --bin dhan
    Write-Output 'India setup completed'
    return
}
if (!(Test-Path $py)) {throw 'Run India.ps1 setup first'}
if ($Task -eq 'run') { Invoke-IndiaStep $py -B backend/phase26_server.py }
if ($Task -eq 'verify') {
    Invoke-IndiaStep $py -B backend/phase26_check.py
    Invoke-IndiaStep $py -B backend/phase3_check.py
    Invoke-IndiaStep $py -B "$lens/verify_dhan.py" "$lens/crates/fixtures/synthetic-eq-v1.parquet"
}
if ($Task -eq 'test') {
    Invoke-IndiaStep npm.cmd run build:tools
    Invoke-IndiaStep node --test build/tools/tests/phase3-adapters.test.mjs build/tools/tests/phase3-columns.test.mjs
    Invoke-IndiaStep $py -B backend/test_orb20.py
    Invoke-IndiaStep $py -B -m unittest discover -s backend -p 'test_*.py'
    Invoke-IndiaStep cargo test --locked --offline --manifest-path backend/phase2/Cargo.toml
    Invoke-IndiaStep cargo test --locked --offline --manifest-path "$lens/Cargo.toml" --target-dir "$lens/target/dhan" -p analytics
}
if ($Task -eq 'depthlens') {
    Set-Location -LiteralPath $lens
    Invoke-IndiaStep pnpm.cmd install --frozen-lockfile
    Set-Location apps/web
    Invoke-IndiaStep node node_modules/next/dist/bin/next build --webpack
    Invoke-IndiaStep $py -B "$lens/verify_dhan_ui.py" "$lens/crates/fixtures/synthetic-eq-v1.parquet"
}
if ($Task -eq 'research') {
    Set-Location -LiteralPath $lens
    $sample=Join-Path $lens 'target/dhan/example.json'
    if (!(Test-Path $sample)) {Invoke-IndiaStep $py -B dhan_import.py crates/fixtures/synthetic-eq-v1.parquet $sample}
    Write-Output "Open http://127.0.0.1:3387/dhan and choose $sample"
    Set-Location apps/web
    Invoke-IndiaStep node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3387
}
