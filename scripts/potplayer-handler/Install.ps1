param(
  [Parameter(Position = 0)]
  [string]$PotPlayerPath,
  [switch]$Choose
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Select-PotPlayerExecutable {
  Add-Type -AssemblyName System.Windows.Forms
  $dialog = New-Object System.Windows.Forms.OpenFileDialog
  $dialog.Title = 'Select PotPlayer executable'
  $dialog.Filter = 'PotPlayer executable (PotPlayerMini*.exe)|PotPlayerMini*.exe|Executable (*.exe)|*.exe'
  $dialog.CheckFileExists = $true
  $dialog.Multiselect = $false
  if ($dialog.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
    throw 'PotPlayer selection was cancelled.'
  }
  return $dialog.FileName
}

function Test-PotPlayerExecutable {
  param([Parameter(Mandatory = $true)][string]$Path)

  return (
    (Test-Path -LiteralPath $Path -PathType Leaf) -and
    [IO.Path]::GetFileName($Path) -match '^PotPlayerMini(64)?\.exe$'
  )
}

function Install-ProxyExecutable {
  param([Parameter(Mandatory = $true)][string]$InstallDirectory)

  $sourceProxy = Join-Path $PSScriptRoot 'PotPlayerProxy.cs'
  if (-not (Test-Path -LiteralPath $sourceProxy -PathType Leaf)) {
    throw 'PotPlayerProxy.cs was not found next to Install.ps1.'
  }

  $sourceHash = (Get-FileHash -LiteralPath $sourceProxy -Algorithm SHA256).Hash.ToLowerInvariant().Substring(0, 12)
  $installedProxy = Join-Path $InstallDirectory "PotPlayerProxy-$sourceHash.exe"
  if (-not (Test-Path -LiteralPath $installedProxy -PathType Leaf)) {
    $temporaryProxy = Join-Path $InstallDirectory "PotPlayerProxy-$sourceHash-$([Guid]::NewGuid().ToString('N')).tmp.exe"
    try {
      Add-Type `
        -Path $sourceProxy `
        -ReferencedAssemblies @(
          'System.dll',
          'System.Core.dll',
          'System.Web.Extensions.dll',
          'System.Windows.Forms.dll'
        ) `
        -OutputAssembly $temporaryProxy `
        -OutputType WindowsApplication
      Move-Item -LiteralPath $temporaryProxy -Destination $installedProxy
    }
    catch {
      Remove-Item -LiteralPath $temporaryProxy -Force -ErrorAction SilentlyContinue
      throw "Unable to compile the PotPlayer proxy helper with Windows PowerShell 5.1/.NET Framework 4.8. $($_.Exception.Message)"
    }
  }

  $selfTest = Start-Process -FilePath $installedProxy -ArgumentList '--self-test' -PassThru
  if (-not $selfTest.WaitForExit(60000)) {
    Stop-Process -Id $selfTest.Id -Force -ErrorAction SilentlyContinue
    throw 'The compiled PotPlayer proxy helper self-test timed out.'
  }
  if ($selfTest.ExitCode -ne 0) {
    throw 'The compiled PotPlayer proxy helper failed its self-test.'
  }
  return $installedProxy
}

try {
  if ($PSVersionTable.PSEdition -ne 'Desktop' -or $PSVersionTable.PSVersion.Major -ne 5) {
    throw 'Run Install.cmd so the helper is compiled with Windows PowerShell 5.1.'
  }

  $registeredCandidates = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\PotPlayerMini64.exe',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\PotPlayerMini64.exe',
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\PotPlayerMini.exe',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\PotPlayerMini.exe'
  ) | ForEach-Object {
    if (Test-Path -LiteralPath $_) {
      $registeredPath = (Get-Item -LiteralPath $_).GetValue('')
      if ($registeredPath) {
        $registeredPath.ToString().Trim().Trim('"').Trim()
      }
    }
  }

  $candidates = @($registeredCandidates) + @(
    (Join-Path $env:ProgramFiles 'DAUM\PotPlayer\PotPlayerMini64.exe'),
    (Join-Path $env:ProgramFiles 'DAUM\PotPlayer\PotPlayerMini.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'DAUM\PotPlayer\PotPlayerMini.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\PotPlayer\PotPlayerMini64.exe'),
    (Join-Path $env:USERPROFILE 'scoop\apps\potplayer\current\PotPlayerMini64.exe')
  ) | Where-Object { $_ -and (Test-PotPlayerExecutable -Path $_) }

  if ($Choose) {
    $PotPlayerPath = Select-PotPlayerExecutable
  }
  elseif ([string]::IsNullOrWhiteSpace($PotPlayerPath)) {
    if ($candidates.Count -gt 0) {
      $PotPlayerPath = $candidates[0]
      Write-Host "Detected PotPlayer: $PotPlayerPath"
      $answer = Read-Host 'Use this path? [Y/n]'
      if ($answer -match '^[Nn]') {
        $PotPlayerPath = Select-PotPlayerExecutable
      }
    }
    else {
      $PotPlayerPath = Select-PotPlayerExecutable
    }
  }

  $PotPlayerPath = [IO.Path]::GetFullPath($PotPlayerPath)
  if (-not (Test-PotPlayerExecutable -Path $PotPlayerPath)) {
    throw 'Please select PotPlayerMini64.exe or PotPlayerMini.exe.'
  }

  $installDirectory = Join-Path $env:LOCALAPPDATA '115Master\PotPlayerHandler'
  New-Item -ItemType Directory -Path $installDirectory -Force | Out-Null
  $installedProxy = Install-ProxyExecutable -InstallDirectory $installDirectory

  $settingsKey = 'HKCU:\Software\115Master\PotPlayerHandler'
  New-Item -Path $settingsKey -Force | Out-Null
  New-ItemProperty -Path $settingsKey -Name PlayerPath -Value $PotPlayerPath -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $settingsKey -Name HelperPath -Value $installedProxy -PropertyType String -Force | Out-Null

  $protocolKey = 'HKCU:\Software\Classes\master115-potplayer'
  $commandKey = Join-Path $protocolKey 'shell\open\command'
  New-Item -Path $commandKey -Force | Out-Null
  Set-Item -Path $protocolKey -Value 'URL:115Master PotPlayer Protocol'
  New-ItemProperty -Path $protocolKey -Name 'URL Protocol' -Value '' -PropertyType String -Force | Out-Null
  Set-Item -Path $commandKey -Value ('"{0}" "%1"' -f $installedProxy)

  $legacyHelper = Join-Path $installDirectory 'Open.ps1'
  Remove-Item -LiteralPath $legacyHelper -Force -ErrorAction SilentlyContinue

  $leftovers = @()
  Get-ChildItem -LiteralPath $installDirectory -Filter 'PotPlayerProxy-*.exe' | Where-Object {
    $_.FullName -ne $installedProxy
  } | ForEach-Object {
    try {
      Remove-Item -LiteralPath $_.FullName -Force
    }
    catch {
      $leftovers += $_.Name
    }
  }

  Write-Host ''
  Write-Host '115Master PotPlayer handler installed successfully.' -ForegroundColor Green
  Write-Host "PotPlayer: $PotPlayerPath"
  Write-Host 'Protocol: master115-potplayer://'
  Write-Host 'Authenticated 115 playback uses a temporary 127.0.0.1 Range proxy.'
  if ($leftovers.Count -gt 0) {
    Write-Warning 'An older helper is still in use and will be removed by a later reinstall.'
  }
  Write-Host 'Run Install.cmd again at any time to update the handler or change the executable path.'
}
catch {
  Write-Host "Installation failed: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
