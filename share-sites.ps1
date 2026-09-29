<#
  Publishes both local storefronts on temporary public HTTPS URLs, so someone
  outside this network (a client in another country) can open them on a phone.

  Free, and needs no account at either end. The URLs are random and live only
  while this window stays open -- close it or press Ctrl+C and both links die.

  Prerequisites, both already running:
    WordPress  docker compose up -d      (in D:\zain-v7\site)   -> :8090
    Next.js    .\restart-v9.ps1          (in D:\zain-v9)        -> :3000
#>

$ErrorActionPreference = 'Stop'

$logDir = Join-Path $env:TEMP 'tecbro-tunnels'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$sites = @(
    [pscustomobject]@{ Name = 'Next.js  '; Port = 3000 },
    [pscustomobject]@{ Name = 'WordPress'; Port = 8090 }
)

# Refuse to publish a port nothing is serving -- a dead tunnel looks like a
# broken site to whoever you sent the link to.
foreach ($s in $sites) {
    $up = Test-NetConnection -ComputerName 127.0.0.1 -Port $s.Port -InformationLevel Quiet -WarningAction SilentlyContinue
    if (-not $up) { throw "Nothing is listening on port $($s.Port) -- start the $($s.Name.Trim()) site first." }
}

Write-Host ''
Write-Host 'Opening tunnels...' -ForegroundColor Cyan

$runs = @()
foreach ($s in $sites) {
    $log = Join-Path $logDir "$($s.Port).log"
    if (Test-Path $log) { Remove-Item $log -Force }
    $p = Start-Process -FilePath 'cloudflared' `
        -ArgumentList 'tunnel', '--no-autoupdate', '--url', "http://localhost:$($s.Port)" `
        -RedirectStandardError $log -RedirectStandardOutput "$log.out" `
        -PassThru -WindowStyle Hidden
    $runs += [pscustomobject]@{ Site = $s; Log = $log; Proc = $p }
}

# cloudflared prints the assigned URL to stderr a few seconds after starting.
foreach ($r in $runs) {
    $url = $null
    for ($i = 0; $i -lt 60; $i++) {
        if (Test-Path $r.Log) {
            $m = Select-String -Path $r.Log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -AllMatches -ErrorAction SilentlyContinue
            if ($m) { $url = $m.Matches[0].Value; break }
        }
        Start-Sleep -Milliseconds 1000
    }
    $r | Add-Member -NotePropertyName Url -NotePropertyValue $url
}

Write-Host ''
Write-Host '  Send these two links to the client:' -ForegroundColor Green
Write-Host ''
foreach ($r in $runs) {
    if ($r.Url) { Write-Host ('   {0}  {1}' -f $r.Site.Name, $r.Url) }
    else        { Write-Host ('   {0}  FAILED - see {1}' -f $r.Site.Name, $r.Log) -ForegroundColor Red }
}
Write-Host ''
Write-Host '  Both links stay alive only while this window is open.' -ForegroundColor Yellow
Write-Host '  Press Ctrl+C to close them.' -ForegroundColor Yellow
Write-Host ''

try {
    while ($true) {
        Start-Sleep -Seconds 5
        foreach ($r in $runs) {
            if ($r.Proc.HasExited) { Write-Host ('{0} tunnel exited.' -f $r.Site.Name.Trim()) -ForegroundColor Red }
        }
    }
}
finally {
    foreach ($r in $runs) { if (-not $r.Proc.HasExited) { Stop-Process -Id $r.Proc.Id -Force -ErrorAction SilentlyContinue } }
    Write-Host 'Tunnels closed.' -ForegroundColor Cyan
}
