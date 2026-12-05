# Starts tools/benchmark-collector.mjs in the background unless it is already running.
# Usage: powershell -ExecutionPolicy Bypass -File tools\start-collector.ps1 [-Out <dir>] [-Port 12525]
param(
    [string]$Out = "$env:USERPROFILE\Downloads\bitburner",
    [int]$Port = 12525
)
$ErrorActionPreference = "Stop"
$statusFile = Join-Path $Out "collector-status.json"
if (Test-Path $statusFile) {
    $status = Get-Content $statusFile -Raw | ConvertFrom-Json
    $proc = Get-Process -Id $status.pid -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -eq "node") { Write-Output "collector already running (pid $($status.pid), connected=$($status.connected))"; exit 0 }
}
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) {
    $node = Get-ChildItem "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe",
        "$env:USERPROFILE\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty FullName
}
if (-not $node) { throw "node.exe not found; install Node.js LTS" }
$script = Join-Path $PSScriptRoot "benchmark-collector.mjs"
$log = Join-Path $Out "collector.log"
$p = Start-Process -FilePath $node -ArgumentList "`"$script`"", "--out", "`"$Out`"", "--port", $Port `
    -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError "$log.err" -PassThru
Write-Output "collector started (pid $($p.Id)); log: $log"
