# Copies the regional population shares used by tfr.theojaffee.net (GHS-POP based, compiled by Theo Jaffee)
# into atlas/data/tjpop/, then commits and pushes them.
# Run from the repo folder:  powershell -ExecutionPolicy Bypass -File tools\fetch_tj_pop.ps1
# Safe to re-run: files already downloaded are skipped, failures are listed at the end.
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
git pull --rebase
$base = 'https://tfr.theojaffee.net/data/subpop/'
$out = Join-Path (Get-Location) 'atlas\data\tjpop'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$index = Get-Content 'atlas\data\tj\index.json' -Raw | ConvertFrom-Json
$ok = 0; $failed = @()
function Get-One($url, $file) {
  if ((Test-Path $file) -and ((Get-Item $file).Length -gt 0)) { return $true }
  for ($i = 0; $i -lt 3; $i++) {
    try { Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $file -TimeoutSec 60 -ErrorAction Stop; return $true }
    catch {
      if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 404) { return $false }
      Start-Sleep -Seconds 2
    }
  }
  return $false
}
foreach ($p in $index.PSObject.Properties) {
  $iso = $p.Name
  if (Get-One "$base$iso.json" (Join-Path $out "$iso.json")) { $ok++ } else { $failed += $iso }
  if ($p.Value.children -and (Test-Path "atlas\data\tj\$iso")) {
    New-Item -ItemType Directory -Force -Path (Join-Path $out $iso) | Out-Null
    foreach ($f in Get-ChildItem "atlas\data\tj\$iso" -Filter *.json) {
      if (Get-One "$base$iso/$($f.Name)" (Join-Path $out "$iso\$($f.Name)")) { $ok++ } else { $failed += "$iso/$($f.Name)" }
    }
  }
  Write-Host "$iso done"
  Start-Sleep -Milliseconds 100
}
Write-Host "Downloaded: $ok. Not available: $($failed.Count) $($failed -join ', ')"
git add atlas/data/tjpop
git commit -m "Add regional population shares from tfr.theojaffee.net (GHS-POP, compiled by Theo Jaffee)"
git push
