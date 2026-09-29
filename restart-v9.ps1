# Rebuilds and restarts the v9 web server safely.
# Deleting .next while a server is running leaves the old process serving HTML
# that points at CSS chunks the new build never emitted, so the site renders
# unstyled. Always: stop -> clean -> build -> start -> verify.

param([switch]$SkipBuild)

function Stop-Port($port) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}

Stop-Port 3000
Start-Sleep -Seconds 2
if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) {
  Write-Output "ERROR: port 3000 still held"; exit 1
}

Set-Location D:\zain-v9\web

if (-not $SkipBuild) {
  Remove-Item -Recurse -Force .next -ErrorAction SilentlyContinue
  # next/image caches optimised variants separately and a rebuild does not
  # clear them, so a replaced image keeps serving its old version
  Remove-Item -Recurse -Force .next\cache\images -ErrorAction SilentlyContinue
  $build = & npx next build 2>&1
  $ok = $build | Select-String -Pattern "Compiled successfully"
  if (-not $ok) { Write-Output "BUILD FAILED"; $build | Select-Object -Last 25; exit 1 }
  Write-Output "build ok"
}

Start-Process -FilePath "cmd.exe" -ArgumentList "/c","npx next start -p 3000 > `"$env:TEMP\v8web.log`" 2>&1" -WindowStyle Hidden

for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Seconds 1
  try {
    $r = Invoke-WebRequest -Uri http://127.0.0.1:3000/ -UseBasicParsing -TimeoutSec 3
    if ($r.StatusCode -eq 200) { break }
  } catch { }
}

# the page must reference a stylesheet that actually resolves
$html = (Invoke-WebRequest -Uri http://127.0.0.1:3000/ -UseBasicParsing).Content
$css = [regex]::Match($html, '/_next/static/chunks/[^"]+\.css').Value
if (-not $css) { Write-Output "ERROR: no stylesheet referenced"; exit 1 }
$cssRes = Invoke-WebRequest -Uri ("http://127.0.0.1:3000" + $css) -UseBasicParsing
Write-Output ("server up   css " + $css + "   status " + $cssRes.StatusCode + "   bytes " + $cssRes.RawContentLength)
