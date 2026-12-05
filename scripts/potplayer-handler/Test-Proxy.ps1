Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$sourceProxy = Join-Path $PSScriptRoot 'PotPlayerProxy.cs'
$temporaryProxy = Join-Path $env:TEMP "115Master-PotPlayerProxy-Test-$([Guid]::NewGuid().ToString('N')).exe"

try {
  if ($PSVersionTable.PSEdition -ne 'Desktop' -or $PSVersionTable.PSVersion.Major -ne 5) {
    throw 'Proxy tests must run with Windows PowerShell 5.1 (powershell.exe).'
  }

  Add-Type `
    -Path $sourceProxy `
    -ReferencedAssemblies @(
      'System.dll',
      'System.Core.dll',
      'System.Web.Extensions.dll',
      'System.Windows.Forms.dll'
    ) `
    -OutputAssembly $temporaryProxy `
    -OutputType ConsoleApplication

  & $temporaryProxy --self-test
  if ($LASTEXITCODE -ne 0) {
    throw 'PotPlayer proxy self-test failed.'
  }
}
finally {
  for ($attempt = 0; $attempt -lt 10; $attempt++) {
    Remove-Item -LiteralPath $temporaryProxy -Force -ErrorAction SilentlyContinue
    if (-not (Test-Path -LiteralPath $temporaryProxy)) {
      break
    }
    Start-Sleep -Milliseconds 200
  }
}
