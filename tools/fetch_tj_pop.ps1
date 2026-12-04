# Copies the regional population shares used by tfr.theojaffee.net (GHS-POP based, compiled by Theo Jaffee)
# into atlas/data/tjpop/, then commits and pushes them.
# Run from the repo folder:  powershell -ExecutionPolicy Bypass -File tools\fetch_tj_pop.ps1
$ErrorActionPreference = 'Stop'
git pull --ff-only
$base = 'https://tfr.theojaffee.net/data/subpop/'
$out = Join-Path (Get-Location) 'atlas\data\tjpop'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$index = Get-Content 'atlas\data\tj\index.json' -Raw | ConvertFrom-Json
foreach ($p in $index.PSObject.Properties) {
  $iso = $p.Name
  try { Invoke-WebRequest -UseBasicParsing -Uri "$base$iso.json" -OutFile (Join-Path $out "$iso.json") } catch { Write-Host "skip $iso" }
  if ($p.Value.children) {
    New-Item -ItemType Directory -Force -Path (Join-Path $out $iso) | Out-Null
    Get-ChildItem "atlas\data\tj\$iso" -Filter *.json | ForEach-Object {
      try { Invoke-WebRequest -UseBasicParsing -Uri "$base$iso/$($_.Name)" -OutFile (Join-Path $out "$iso\$($_.Name)") } catch { Write-Host "skip $iso/$($_.Name)" }
    }
  }
  Start-Sleep -Milliseconds 100
}
git add atlas/data/tjpop
git commit -m "Add regional population shares from tfr.theojaffee.net (GHS-POP, compiled by Theo Jaffee)"
git push
