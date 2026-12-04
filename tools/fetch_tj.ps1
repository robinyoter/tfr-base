# Copies the regional TFR figures shown on tfr.theojaffee.net (compiled by Theo Jaffee, credited on the site)
# into atlas/data/tj/, then commits and pushes them. No code from that site is copied.
# Run from the repo folder:  powershell -ExecutionPolicy Bypass -File tools\fetch_tj.ps1
$ErrorActionPreference = 'Stop'
git pull --ff-only
$base = 'https://tfr.theojaffee.net/data/sub/'
$out = Join-Path (Get-Location) 'atlas\data\tj'
New-Item -ItemType Directory -Force -Path $out | Out-Null
function Get-One($rel) {
  $dst = Join-Path $out ($rel -replace '/', '\')
  New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
  Invoke-WebRequest -UseBasicParsing -Uri ($base + $rel) -OutFile $dst
  Start-Sleep -Milliseconds 150
}
Get-One 'index.json'; Get-One 'overseas.json'
$index = Get-Content (Join-Path $out 'index.json') -Raw | ConvertFrom-Json
$n = 0
foreach ($p in $index.PSObject.Properties) {
  $iso = $p.Name
  try { Get-One "$iso.json"; $n++ } catch { Write-Host "skip $iso" }
  if ($p.Value.children) {
    $sub = Get-Content (Join-Path $out "$iso.json") -Raw | ConvertFrom-Json
    $codes = @{}
    foreach ($e in $sub.epochs) { foreach ($g in $e.topo.objects.units.geometries) { $codes[$g.properties.c] = 1 } }
    foreach ($c in $codes.Keys) { try { Get-One "$iso/$c.json" } catch { Write-Host "skip $iso/$c" } }
  }
  Write-Host "$iso done"
}
Write-Host "$n countries downloaded"
git add atlas/data/tj
git commit -m "Add regional TFR data from tfr.theojaffee.net (compiled by Theo Jaffee, tfr.theojaffee.net)"
git push
