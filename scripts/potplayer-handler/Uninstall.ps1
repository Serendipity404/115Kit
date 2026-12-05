Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

try {
  Remove-Item -Path 'HKCU:\Software\Classes\master115-potplayer' -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -Path 'HKCU:\Software\115Master\PotPlayerHandler' -Recurse -Force -ErrorAction SilentlyContinue

  $installDirectory = Join-Path $env:LOCALAPPDATA '115Master\PotPlayerHandler'
  if (Test-Path -LiteralPath $installDirectory) {
    Remove-Item -LiteralPath $installDirectory -Recurse -Force -ErrorAction SilentlyContinue
  }

  Write-Host '115Master PotPlayer handler uninstalled.' -ForegroundColor Green
  if (Test-Path -LiteralPath $installDirectory) {
    Write-Warning 'A proxy helper is still in use. Close PotPlayer, then delete the following directory:'
    Write-Warning $installDirectory
  }
}
catch {
  Write-Host "Uninstallation failed: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
