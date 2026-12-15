param(
  [Parameter(Mandatory = $true)]
  [string]$InstallDir,
  [Parameter(Mandatory = $true)]
  [string]$UserDataDir,
  [Parameter(Mandatory = $true)]
  [string]$StageDir,
  [int]$WaitPid = 0,
  [switch]$LaunchAfter,
  [switch]$SilentBoot,
  [switch]$ForceKill,
  [switch]$RestoreBackup,
  [string]$TargetVersion = '',
  [string]$ExpectedManifestHash = ''
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Set-StrictMode -Version Latest

# Use pure .NET APIs before acquiring the lock so the startup handshake never stalls
# waiting for Windows PowerShell 5.1 module auto-loading (Microsoft.PowerShell.Utility/Management).
$installPath = [IO.Path]::GetFullPath($InstallDir).TrimEnd('\')
$userDataPath = [IO.Path]::GetFullPath($UserDataDir).TrimEnd('\')
$stagePath = [IO.Path]::GetFullPath($StageDir).TrimEnd('\')
$payloadPath = [IO.Path]::Combine($stagePath, 'payload')
$parentDir = [IO.Directory]::GetParent($installPath).FullName
$pendingPath = [IO.Path]::Combine($parentDir, 'lira.update-pending.json')
$lockPath = [IO.Path]::Combine($parentDir, 'lira.update-applying.lock')
$launchFlagPath = [IO.Path]::Combine($parentDir, 'lira.launch-after-update.flag')
$logPath = [IO.Path]::Combine($env:TEMP, 'lira_incremental_update.log')
$recoveryScript = [IO.Path]::Combine($PSScriptRoot, 'update-recovery.ps1')

function Format-JsonString([string]$Value) {
  if ($null -eq $Value) { return '""' }
  $sb = [Text.StringBuilder]::new($Value.Length + 2)
  [void]$sb.Append('"')
  for ($i = 0; $i -lt $Value.Length; $i++) {
    $ch = $Value[$i]
    switch ([int]$ch) {
      34 { [void]$sb.Append('\"') }
      92 { [void]$sb.Append('\\') }
      8  { [void]$sb.Append('\b') }
      12 { [void]$sb.Append('\f') }
      10 { [void]$sb.Append('\n') }
      13 { [void]$sb.Append('\r') }
      9  { [void]$sb.Append('\t') }
      default {
        if ([int]$ch -lt 32) {
          [void]$sb.AppendFormat('\u{0:x4}', [int]$ch)
        } else {
          [void]$sb.Append($ch)
        }
      }
    }
  }
  [void]$sb.Append('"')
  return $sb.ToString()
}

function Write-UpdateLog([string]$Message) {
  try {
    $line = '[{0}] {1}' -f ([DateTime]::UtcNow.ToString('o')), $Message
    [IO.File]::AppendAllText($logPath, $line + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
  } catch {}
}

function Get-RunningLiraProcesses([string]$InstallRoot) {
  $exePath = Join-Path $InstallRoot 'Lira.exe'
  $found = @()
  foreach ($proc in @(Get-Process -Name 'Lira' -ErrorAction SilentlyContinue)) {
    try {
      $procPath = $proc.MainModule.FileName
      if ($procPath -and [string]::Equals($procPath, $exePath, [StringComparison]::OrdinalIgnoreCase)) {
        $found += $proc
      }
    } catch {
      # Access denied or exiting process: treat as potentially belonging to Lira.
      $found += $proc
    }
  }
  return $found
}

function Stop-InstalledAppProcesses([string]$InstallRoot) {
  foreach ($proc in (Get-RunningLiraProcesses $InstallRoot)) {
    try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch {}
  }
  $helperPath = Join-Path $InstallRoot 'resources\native\process-audio-capture.exe'
  foreach ($proc in @(Get-Process -Name 'process-audio-capture' -ErrorAction SilentlyContinue)) {
    try {
      $procPath = $proc.MainModule.FileName
      if (-not $procPath -or [string]::Equals($procPath, $helperPath, [StringComparison]::OrdinalIgnoreCase)) {
        Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
      }
    } catch {
      try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch {}
    }
  }
  $stopDeadline = [DateTime]::UtcNow.AddSeconds(3)
  while ([DateTime]::UtcNow -lt $stopDeadline) {
    if (@(Get-RunningLiraProcesses $InstallRoot).Count -eq 0) { break }
    Start-Sleep -Milliseconds 100
  }
  Start-Sleep -Milliseconds 150
}

function Update-UninstallDisplayVersion([string]$InstallRoot, [string]$Version) {
  if ([string]::IsNullOrWhiteSpace($Version)) { return }
  $cleanVer = $Version.Trim().TrimStart('v', 'V')
  try {
    $rootKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
    if (-not (Test-Path -LiteralPath $rootKey)) { return }
    foreach ($subKey in @(Get-ChildItem -LiteralPath $rootKey -ErrorAction SilentlyContinue)) {
      try {
        $props = Get-ItemProperty -LiteralPath $subKey.PSPath -ErrorAction SilentlyContinue
        $loc = if ($props.PSObject.Properties.Name -contains 'InstallLocation') { [string]$props.InstallLocation } else { '' }
        $uninst = if ($props.PSObject.Properties.Name -contains 'UninstallString') { [string]$props.UninstallString } else { '' }
        $matchesInstall =
          ($loc -and [string]::Equals($loc.TrimEnd('\'), $InstallRoot, [StringComparison]::OrdinalIgnoreCase)) -or
          ($uninst -and $uninst.IndexOf($InstallRoot, [StringComparison]::OrdinalIgnoreCase) -ge 0)
        if ($matchesInstall) {
          Set-ItemProperty -LiteralPath $subKey.PSPath -Name 'DisplayVersion' -Value $cleanVer -ErrorAction SilentlyContinue
          Write-UpdateLog "Updated Uninstall DisplayVersion to $cleanVer at $($subKey.PSChildName)"
        }
      } catch {}
    }
  } catch {
    Write-UpdateLog "Non-fatal Uninstall registry update error: $_"
  }
}

function Invoke-RecoveryAction([string]$ActionName, [string]$Payload = '', [string]$ManifestHash = '', [string]$ExpectedVersion = '') {
  $recoveryParams = @{
    Action = $ActionName
    InstallDir = $installPath
    UserDataDir = $userDataPath
  }
  if ($Payload) { $recoveryParams.PayloadDir = $Payload }
  if ($ManifestHash) { $recoveryParams.ExpectedManifestHash = $ManifestHash }
  if ($ExpectedVersion) { $recoveryParams.TargetVersion = $ExpectedVersion }
  & $recoveryScript @recoveryParams
}

function Remove-StageDirectorySafely([string]$Directory) {
  try {
    if (-not (Test-Path -LiteralPath $Directory)) { return }
    $item = Get-Item -LiteralPath $Directory -Force
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { return }
    Remove-Item -LiteralPath $Directory -Recurse -Force -ErrorAction SilentlyContinue
  } catch {}
}

$lockCreated = $false
$shouldLaunch = [bool]$LaunchAfter
$applied = $false
$deferredForActiveApp = $false
$restoreFailure = $false
$restoreStarted = $false

try {
  Write-UpdateLog "Starting incremental apply. InstallDir=$installPath StageDir=$stagePath WaitPid=$WaitPid SilentBoot=$SilentBoot LaunchAfter=$LaunchAfter TargetVersion=$TargetVersion"

  if (-not $RestoreBackup -and -not [IO.Directory]::Exists($payloadPath)) {
    throw "Staged payload directory not found: $payloadPath"
  }
  if (-not $RestoreBackup -and $ExpectedManifestHash -notmatch '^[a-fA-F0-9]{64}$') {
    throw 'Missing or invalid expected manifest hash for incremental update.'
  }

  # Publish active applier lock using pure .NET so handshake completes before any module auto-load.
  $startedAtJson = Format-JsonString ([DateTime]::UtcNow.ToString('o'))
  $targetVersionJson = Format-JsonString $TargetVersion
  $lockPayload = '{{"Pid":{0},"StartedAt":{1},"TargetVersion":{2}}}' -f $PID, $startedAtJson, $targetVersionJson
  $lock = [IO.File]::Open($lockPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::Read)
  try {
    $lockCreated = $true
    $bytes = [Text.Encoding]::UTF8.GetBytes($lockPayload)
    $lock.Write($bytes, 0, $bytes.Length)
  } finally { $lock.Dispose() }

  if ($WaitPid -gt 0) {
    $deadline = [DateTime]::UtcNow.AddSeconds(15)
    while ([DateTime]::UtcNow -lt $deadline) {
      $p = Get-Process -Id $WaitPid -ErrorAction SilentlyContinue
      if ($null -eq $p) { break }
      Start-Sleep -Milliseconds 100
    }
  }

  $running = @(Get-RunningLiraProcesses $installPath)
  if ($running.Count -gt 0 -and ($RestoreBackup -or ($SilentBoot -and -not $ForceKill)) -and $WaitPid -gt 0) {
    # Allow Chromium subprocesses of the exiting --startup-update tree a short grace window to finish exiting.
    $graceDeadline = [DateTime]::UtcNow.AddMilliseconds(2500)
    while ([DateTime]::UtcNow -lt $graceDeadline) {
      Start-Sleep -Milliseconds 100
      $running = @(Get-RunningLiraProcesses $installPath)
      if ($running.Count -eq 0) { break }
    }
  }
  if ($running.Count -gt 0) {
    if ($RestoreBackup) { throw 'Close all running Lira instances before restoring the backup.' }
    if ($SilentBoot -and -not $ForceKill) {
      # The user opened Lira before silent boot finished staging. Never kill an active user session;
      # leave the verified staged update in place so the running app can offer instant one-click apply.
      $deferredForActiveApp = $true
      Write-UpdateLog "Active Lira instance detected during SilentBoot ($($running.Count) process(es)); deferring apply and preserving stage."
      exit 0
    }
    Stop-InstalledAppProcesses $installPath
  }

  if ($RestoreBackup) {
    $restoreStarted = $true
    $TargetVersion = Invoke-RecoveryAction 'RestoreApplicationBackup'
    $applied = $true
    Update-UninstallDisplayVersion $installPath $TargetVersion
    Write-UpdateLog "Previous application version restored: $TargetVersion"
    return
  }

  if (Test-Path -LiteralPath $pendingPath) {
    Write-UpdateLog 'Recovering unfinished previous transaction before sparse delta apply.'
    Invoke-RecoveryAction 'Restore'
  }

  Invoke-RecoveryAction 'SparseDeltaUpdate' $payloadPath $ExpectedManifestHash $TargetVersion
  Invoke-RecoveryAction 'Commit'
  $applied = $true

  if ([string]::IsNullOrWhiteSpace($TargetVersion)) {
    try {
      $manifestObj = Get-Content -LiteralPath (Join-Path $installPath 'resources\update-manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
      $TargetVersion = [string]$manifestObj.Version
    } catch {}
  }
  Update-UninstallDisplayVersion $installPath $TargetVersion
  Write-UpdateLog "Incremental update applied and committed successfully (version=$TargetVersion)."
} catch {
  $errMsg = $_.Exception.GetBaseException().Message
  $errPos = if ($_.InvocationInfo) { $_.InvocationInfo.ScriptName + ':' + $_.InvocationInfo.ScriptLineNumber } else { '' }
  Write-UpdateLog "Incremental apply failed ($errPos): $errMsg"
  if ($RestoreBackup) {
    $restoreFailure = $lockCreated
    if ($restoreStarted -and (Test-Path -LiteralPath $pendingPath)) {
      try {
        $TargetVersion = Invoke-RecoveryAction 'RestoreApplicationBackup'
        $applied = $true
        $restoreFailure = $false
        Update-UninstallDisplayVersion $installPath $TargetVersion
        return
      } catch {
        Write-UpdateLog "Application restoration could not resume (backup preserved): $($_.Exception.GetBaseException().Message)"
      }
    }
  } elseif ($lockCreated -and -not $applied -and (Test-Path -LiteralPath $pendingPath)) {
    try {
      Write-UpdateLog 'Rolling back failed incremental update.'
      Invoke-RecoveryAction 'Restore'
      Write-UpdateLog 'Rollback completed cleanly.'
    } catch {
      Write-UpdateLog "Rollback also failed (backup preserved): $($_.Exception.GetBaseException().Message)"
    }
  }
  exit 1
} finally {
  if ($lockCreated -and (Test-Path -LiteralPath $launchFlagPath)) {
    $shouldLaunch = $true
    try { Remove-Item -LiteralPath $launchFlagPath -Force -ErrorAction SilentlyContinue } catch {}
  }
  if ($lockCreated -and ($applied -or (-not $RestoreBackup -and -not $deferredForActiveApp))) {
    Remove-StageDirectorySafely $stagePath
  }
  if ($lockCreated -and (Test-Path -LiteralPath $lockPath)) {
    try { Remove-Item -LiteralPath $lockPath -Force -ErrorAction SilentlyContinue } catch {}
  }
  if ($lockCreated -and $shouldLaunch -and ($applied -or -not (Test-Path -LiteralPath $pendingPath))) {
    $appExe = Join-Path $installPath 'Lira.exe'
    if (Test-Path -LiteralPath $appExe -PathType Leaf) {
      try {
        Write-UpdateLog "Launching Lira: $appExe --post-update"
        Start-Process -FilePath $appExe -ArgumentList '--post-update' -WorkingDirectory $installPath | Out-Null
      } catch {
        Write-UpdateLog "Failed to launch Lira after update: $_"
      }
    }
  }
  if ($restoreFailure) {
    try {
      Add-Type -AssemblyName System.Windows.Forms
      $message = 'O Lira preservou o backup. Consulte o log lira_incremental_update.log na pasta temporaria do Windows.'
      if (-not $restoreStarted) { $message = 'Feche todas as instancias do Lira antes de tentar novamente.' }
      if (Test-Path -LiteralPath $pendingPath) {
        $message = 'O Lira preservou o backup. Execute o instalador do Lira para concluir a recuperacao.'
      }
      [void][Windows.Forms.MessageBox]::Show($message, 'Falha ao restaurar o backup do Lira', 'OK', 'Error')
    } catch {}
  }
}
