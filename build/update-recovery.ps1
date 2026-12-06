param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('Backup', 'Apply', 'DeltaUpdate', 'SparseDeltaUpdate', 'Verify', 'Restore', 'Commit', 'Cleanup', 'GetApplicationBackup', 'RestoreApplicationBackup', 'ClearUpdateBackups')]
  [string]$Action,
  [Parameter(Mandatory = $true)]
  [string]$InstallDir,
  [Parameter(Mandatory = $true)]
  [string]$UserDataDir,
  [long]$ProgressWindow = 0,
  [string]$PayloadDir = '',
  [string]$ExpectedManifestHash = '',
  [string]$TargetVersion = ''
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ($Action -notin @('Cleanup', 'GetApplicationBackup')) { . "$PSScriptRoot\update-io.ps1" }

function Get-ManagedPath([string]$Target) {
  $absolute = [IO.Path]::GetFullPath($Target).TrimEnd('\')
  if ($absolute -eq [IO.Path]::GetPathRoot($Target).TrimEnd('\') -or $null -eq [IO.Directory]::GetParent($absolute)) {
    throw 'An update directory must not be a drive root.'
  }
  return $absolute
}

# Backup/staging are outside INSTDIR because electron-builder removes it during updates.
$installPath = Get-ManagedPath $InstallDir
$userDataPath = Get-ManagedPath $UserDataDir
$parent = [IO.Directory]::GetParent($installPath)
$profileParent = [IO.Directory]::GetParent($userDataPath).FullName
$profileName = [IO.Path]::GetFileName($userDataPath)
$backupPath = Join-Path $parent.FullName 'lira.backup'
$stagingPath = Join-Path $parent.FullName 'lira.backup.new'
$pendingPath = Join-Path $parent.FullName 'lira.update-pending.json'
$pendingTempPath = "$pendingPath.tmp"
$progressPath = Join-Path $parent.FullName 'lira.update-progress.jsonl'
$errorPath = Join-Path $parent.FullName 'lira.update-errors.jsonl'
$incrementalStagePath = Join-Path $parent.FullName 'lira.update-stage'
$applyingLockPath = Join-Path $parent.FullName 'lira.update-applying.lock'
$launchAfterFlagPath = Join-Path $parent.FullName 'lira.launch-after-update.flag'
$profileStagingPath = "$userDataPath.update-restore"
$managedTrees = @($installPath, $backupPath, $stagingPath, $userDataPath, $profileStagingPath)
foreach ($left in $managedTrees) {
  foreach ($right in $managedTrees) {
    if ($left -ne $right -and $left.StartsWith($right + '\', [StringComparison]::OrdinalIgnoreCase)) {
      throw 'Application, profile and backup directories must not overlap.'
    }
  }
}
if (@($managedTrees | ForEach-Object { $_.ToUpperInvariant() } | Select-Object -Unique).Count -ne $managedTrees.Count -or $pendingPath -in $managedTrees) {
  throw 'Invalid update directories.'
}

# Changes made by this version's startup/data migrations. Library images are content-addressed
# and retained when catalogs change; external browser profiles and downloaded modules stay live.
$profileChangeKinds = @{
  'data\nativeSpaces.json' = 'File'
  'data\spaces' = 'Directory'
  'data\nativeAssets.json' = 'File'
  'assets\library\catalog.json' = 'File'
  'Local Storage' = 'Directory'
}
$profileChangeParents = @('data', 'assets', 'assets\library')

function Assert-RegularPath([string]$Target) {
  if ('LiraUpdateIO' -as [type]) {
    [LiraUpdateIO]::AssertRegularPath($Target)
    return
  }
  $ancestor = $Target
  while ($ancestor) {
    if (Test-Path -LiteralPath $ancestor) {
      $item = Get-Item -LiteralPath $ancestor -Force
      if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked path: $ancestor" }
    }
    $ancestorDirectory = [IO.Directory]::GetParent($ancestor)
    $ancestor = if ($ancestorDirectory) { $ancestorDirectory.FullName } else { $null }
  }
}

function Assert-RegularTree([string]$Target) {
  # Reject junctions and symlinks before any recursive copy/removal, including ancestors.
  if ('LiraUpdateIO' -as [type]) {
    [LiraUpdateIO]::AssertRegularTree($Target)
    return
  }
  Assert-RegularPath $Target
  if (Test-Path -LiteralPath $Target) {
    foreach ($item in Get-ChildItem -LiteralPath $Target -Recurse -Force) {
      if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked path: $($item.FullName)" }
    }
  }
}

function Remove-UpdateTree([string]$Target) {
  # Check exact, resolved targets before every recursive removal.
  $resolved = [IO.Path]::GetFullPath($Target)
  if ($resolved -notin @($installPath, $backupPath, $stagingPath, $profileStagingPath, $incrementalStagePath)) { throw 'Removal outside update directories.' }
  Assert-RegularTree $resolved
  if (Test-Path -LiteralPath $resolved) { Remove-Item -LiteralPath $resolved -Recurse -Force }
}

$script:stage = 'Preparando backup'
$script:totalFiles = 0
$script:totalBytes = 0L
$script:movedAppBytes = 0L
$script:verificationBase = 0L
$script:progressClock = [Diagnostics.Stopwatch]::StartNew()
$script:lastProgress = -1000L
$script:deltaStats = $null
$script:failureStage = $null

function Report-Progress([string]$Stage = $script:stage, [bool]$Force = $false) {
  if ($Stage -ne $script:stage) { $script:stage = $Stage; $Force = $true }
  if (-not $Force -and $script:progressClock.ElapsedMilliseconds - $script:lastProgress -lt 250) { return }
  $script:lastProgress = $script:progressClock.ElapsedMilliseconds
  $bytes = if ($Stage.StartsWith('Verificando')) { [LiraUpdateIO]::VerificationReadBytes - $script:verificationBase } else { [LiraUpdateIO]::SourceReadBytes }
  $text = '{0}: {1}/{2} arquivos - {3:N1}/{4:N1} MB' -f $Stage, [LiraUpdateIO]::FilesCopied, $script:totalFiles, ($bytes / 1MB), ($script:totalBytes / 1MB)
  [LiraUpdateIO]::SetProgress($ProgressWindow, $text)
  $event = [pscustomobject]@{
    Stage = $Stage; FilesCopied = [LiraUpdateIO]::FilesCopied; TotalFiles = $script:totalFiles
    SourceReadBytes = [LiraUpdateIO]::SourceReadBytes; VerificationReadBytes = [LiraUpdateIO]::VerificationReadBytes
    TotalBytes = $script:totalBytes; MovedAppBytes = $script:movedAppBytes
    ElapsedMs = $script:progressClock.ElapsedMilliseconds
  }
  if ($null -ne $script:deltaStats) {
    foreach ($name in @('FilesKept', 'FilesChanged', 'BackupBytes', 'ApplyBytes', 'WrittenBytes')) {
      $event | Add-Member -NotePropertyName $name -NotePropertyValue $script:deltaStats.$name
    }
  }
  # Progress diagnostics must never interrupt a completed transaction (e.g. on a full disk).
  try {
    Assert-RegularPath $progressPath
    [IO.File]::AppendAllText($progressPath, ($event | ConvertTo-Json -Compress) + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
  } catch {}
}

function Get-ProfilePath([string]$Name) {
  if ([IO.Path]::GetFileName($Name) -ne $Name -or
      ($Name -ne $profileName -and -not $Name.StartsWith("$profileName-inst-", [StringComparison]::OrdinalIgnoreCase))) {
    throw 'Invalid profile in backup manifest.'
  }
  $target = Join-Path $profileParent $Name
  foreach ($managed in @($installPath, $backupPath, $stagingPath, $profileStagingPath, $pendingPath)) {
    if ($target -eq $managed -or $target.StartsWith($managed + '\', [StringComparison]::OrdinalIgnoreCase) -or
        $managed.StartsWith($target + '\', [StringComparison]::OrdinalIgnoreCase)) {
      throw 'The profile overlaps an application or recovery directory.'
    }
  }
  return $target
}

function Remove-ProfileTree([string]$Name) {
  $target = Get-ProfilePath $Name
  Assert-RegularTree $target
  if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Recurse -Force }
}

function Get-TreeSnapshot([string]$Source) {
  Assert-RegularPath $Source
  $tree = [LiraUpdateIO]::SnapshotTree($Source)
  return [pscustomobject]@{ Existed = $tree.Existed; Files = @($tree.Files); Directories = @($tree.Directories); Storage = $null }
}

function Get-ProfileChangesSnapshot([string]$ProfileToSnapshot) {
  $source = Get-ProfilePath $ProfileToSnapshot
  Assert-RegularPath $source
  $existed = Test-Path -LiteralPath $source -PathType Container
  if (-not $existed -and (Test-Path -LiteralPath $source)) { throw 'Invalid profile directory.' }
  $files = [Collections.Generic.List[object]]::new()
  $directories = [Collections.Generic.List[string]]::new()
  $parents = @(foreach ($name in $profileChangeParents) {
    $target = Get-SnapshotChild $source $name
    Assert-RegularPath $target
    if (Test-Path -LiteralPath $target -PathType Leaf) { throw 'Invalid profile parent directory.' }
    $exists = Test-Path -LiteralPath $target -PathType Container
    if ($exists) { $directories.Add($name) }
    [pscustomobject]@{ Name = $name; Existed = [bool]$exists }
  })
  $targets = @(foreach ($name in $profileChangeKinds.Keys) {
    $target = Get-SnapshotChild $source $name
    Assert-RegularPath $target
    $kind = $profileChangeKinds[$name]
    $exists = Test-Path -LiteralPath $target
    if ($exists) {
      $item = Get-Item -LiteralPath $target -Force
      if ($item.PSIsContainer -ne ($kind -eq 'Directory')) { throw 'Invalid mutable profile entry.' }
      if ($kind -eq 'Directory') {
        $tree = Get-TreeSnapshot $target
        $directories.Add($name)
        foreach ($directory in $tree.Directories) { $directories.Add((Join-Path $name $directory)) }
        foreach ($file in $tree.Files) {
          $files.Add([pscustomobject]@{ Name = (Join-Path $name $file.Name); Length = $file.Length; Hash = $null })
        }
      } else { $files.Add([pscustomobject]@{ Name = $name; Length = $item.Length; Hash = $null }) }
    }
    [pscustomobject]@{ Name = $name; Kind = $kind; Existed = [bool]$exists }
  })
  return [pscustomobject]@{
    Name = $ProfileToSnapshot; Existed = [bool]$existed; Files = @($files.ToArray())
    Directories = @($directories.ToArray()); Targets = $targets; Parents = $parents
  }
}

function Assert-ProfileChanges($Profile) {
  $seen = @()
  foreach ($target in $Profile.Targets) {
    if (-not $profileChangeKinds.ContainsKey($target.Name) -or $target.Kind -ne $profileChangeKinds[$target.Name] -or
        $target.Existed -isnot [bool] -or $target.Name -in $seen -or ($target.Existed -and -not $Profile.Existed)) {
      throw 'Invalid mutable profile scope.'
    }
    $seen += $target.Name
    if ($target.Kind -eq 'File') {
      $count = @($Profile.Files | Where-Object { $_.Name -eq $target.Name }).Count
      if ($count -ne [int]$target.Existed) { throw 'Incomplete mutable file snapshot.' }
    }
  }
  if ($seen.Count -ne $profileChangeKinds.Count) { throw 'Missing mutable profile scope.' }
  foreach ($file in $Profile.Files) {
    $owner = @($Profile.Targets | Where-Object {
      ($_.Kind -eq 'File' -and $file.Name -eq $_.Name) -or
      ($_.Kind -eq 'Directory' -and $file.Name.StartsWith($_.Name + '\', [StringComparison]::OrdinalIgnoreCase))
    })
    if ($owner.Count -ne 1 -or -not $owner[0].Existed) { throw 'File outside mutable profile scope.' }
  }
  $seenParents = @()
  foreach ($parentState in $Profile.Parents) {
    if ($parentState.Name -notin $profileChangeParents -or $parentState.Name -in $seenParents -or
        $parentState.Existed -isnot [bool] -or ($parentState.Existed -and -not $Profile.Existed)) { throw 'Invalid profile parent state.' }
    $seenParents += $parentState.Name
  }
  if ($seenParents.Count -ne $profileChangeParents.Count) { throw 'Missing profile parent state.' }
  $directoryTargets = @($profileChangeKinds.Keys | Where-Object { $profileChangeKinds[$_] -eq 'Directory' })
  foreach ($directory in $Profile.Directories) {
    $allowed = ($directory -in $profileChangeParents)
    if (-not $allowed) {
      foreach ($dirTarget in $directoryTargets) {
        if ($directory -eq $dirTarget -or $directory.StartsWith($dirTarget + '\', [StringComparison]::OrdinalIgnoreCase)) {
          $allowed = $true
          break
        }
      }
    }
    if (-not $allowed) { throw 'Directory outside mutable profile scope.' }
  }
}

function Assert-ProfileChangeTargets($Profile) {
  $live = Get-ProfilePath $Profile.Name
  foreach ($target in $Profile.Targets) {
    $destination = Get-SnapshotChild $live $target.Name
    if ($target.Kind -eq 'Directory') { Assert-RegularTree $destination }
    else {
      Assert-RegularPath $destination
      if (Test-Path -LiteralPath $destination -PathType Container) { throw 'A mutable file was replaced by a directory.' }
    }
  }
}

function Restore-ProfileChanges($Profile, [string]$StagedProfile) {
  $live = Get-ProfilePath $Profile.Name
  # Never delete the profile root: images, modules, browser sessions and unknown files were not
  # copied and must retain their original files, including entries created after the snapshot.
  foreach ($target in $Profile.Targets) {
    $destination = Get-SnapshotChild $live $target.Name
    if ($target.Kind -eq 'Directory') {
      Assert-RegularTree $destination
      if (Test-Path -LiteralPath $destination) { Remove-Item -LiteralPath $destination -Recurse -Force }
    } else { Assert-RegularPath $destination }
    if ($target.Existed) {
      $source = Get-SnapshotChild $StagedProfile $target.Name
      Assert-RegularPath $source
      $null = [IO.Directory]::CreateDirectory([IO.Directory]::GetParent($destination).FullName)
      if ($target.Kind -eq 'Directory') { [IO.Directory]::Move($source, $destination) }
      else { [LiraUpdateIO]::PublishFile($source, $destination) }
    } elseif ($target.Kind -eq 'File' -and (Test-Path -LiteralPath $destination)) {
      Remove-Item -LiteralPath $destination -Force
    }
  }
  # Remove only empty parent directories which did not exist before the update.
  foreach ($parentState in $Profile.Parents | Sort-Object { $_.Name.Length } -Descending) {
    $directory = Get-SnapshotChild $live $parentState.Name
    Assert-RegularPath $directory
    if (-not $parentState.Existed -and (Test-Path -LiteralPath $directory -PathType Container) -and
        @(Get-ChildItem -LiteralPath $directory -Force).Count -eq 0) { [IO.Directory]::Delete($directory, $false) }
  }
  Assert-RegularPath $live
  if (-not $Profile.Existed -and (Test-Path -LiteralPath $live -PathType Container) -and
      @(Get-ChildItem -LiteralPath $live -Force).Count -eq 0) { [IO.Directory]::Delete($live, $false) }
}

function Get-RenamedApplicationSnapshot {
  Assert-RegularPath $installPath
  $existed = Test-Path -LiteralPath (Join-Path $installPath 'Lira.exe') -PathType Leaf
  $files = @(if ($existed) {
    # Directory.Move preserves the entire tree. Only the entry points are needed for recovery checks;
    # enumerating Chromium/resources before the rename needlessly visits thousands of files.
    foreach ($name in @('Lira.exe', 'resources\app.asar', 'Uninstall Lira.exe')) {
      $file = Join-Path $installPath $name
      if ($name -eq 'Uninstall Lira.exe' -and -not (Test-Path -LiteralPath $file)) { continue }
      Assert-RegularPath $file
      $item = Get-Item -LiteralPath $file -Force
      if ($item.PSIsContainer) { throw "Invalid application entry point: $name" }
      [pscustomobject]@{ Name = $name; Length = $item.Length; Hash = $null }
    }
  })
  return [pscustomobject]@{ Existed = [bool]$existed; Files = $files; Directories = @(); Storage = 'renamed' }
}

function Get-SnapshotChild([string]$Directory, [string]$Name) {
  $candidate = [IO.Path]::GetFullPath((Join-Path $Directory $Name))
  if (-not $candidate.StartsWith($Directory + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Invalid backup entry.' }
  return $candidate
}

function Assert-TreeSnapshot($Tree, [string]$Directory, [bool]$Moved = $false) {
  if ($Tree.Existed -isnot [bool]) { throw 'Invalid snapshot state.' }
  if (-not $Tree.Existed) {
    if (@($Tree.Files).Count -ne 0) { throw 'Invalid absent directory snapshot.' }
    return
  }
  if (-not (Test-Path -LiteralPath $Directory -PathType Container)) { throw "Missing backup directory: $Directory" }
  [LiraUpdateIO]::VerifyTree($Directory, [LiraUpdateFile[]]@($Tree.Files), $Moved, [Action]{ Report-Progress })
}

function Assert-ManifestIdentity($Snapshot) {
  if ($Snapshot.InstallDir -ne $installPath) { throw 'Invalid backup installation directory.' }
  if ($Snapshot.PSObject.Properties.Name -contains 'FormatVersion') {
    if ($Snapshot.FormatVersion -notin @(2, 3, 4, 5, 6) -or $Snapshot.UserDataDir -ne $userDataPath) { throw 'Invalid backup profile directory.' }
    if ($Snapshot.FormatVersion -ge 4) {
      $transaction = [Guid]::Empty
      if (-not [Guid]::TryParse([string]$Snapshot.TransactionId, [ref]$transaction)) { throw 'Invalid recovery transaction.' }
    }
  }
}

function Get-RollbackMarker($Snapshot, [string]$Directory) {
  return Get-SnapshotChild $Directory ".lira-rollback-$($Snapshot.TransactionId)"
}

function Get-RenamedApplicationSource($Snapshot, [string]$Directory) {
  $source = Join-Path $Directory 'app'
  if ($Snapshot.Application.Existed -and -not (Test-Path -LiteralPath $source -PathType Container)) {
    # The directory rename is atomic, but a later profile replacement may fail. The marker moves
    # with the original directory and lets the next attempt recognize an already restored app.
    $marker = Get-RollbackMarker $Snapshot $installPath
    Assert-RegularPath $marker
    if (-not (Test-Path -LiteralPath $marker -PathType Leaf) -or
        [IO.File]::ReadAllText($marker) -ne $Snapshot.TransactionId) { throw 'Missing renamed application backup.' }
    return $installPath
  }
  return $source
}

function Assert-BackupSnapshot($Snapshot, [string]$Directory) {
  Assert-ManifestIdentity $Snapshot
  if ($Snapshot.PSObject.Properties.Name -contains 'FormatVersion' -and $Snapshot.FormatVersion -eq 6) {
    Assert-DeltaSnapshot $Snapshot $Directory
    return
  }
  $renamed = $Snapshot.PSObject.Properties.Name -contains 'FormatVersion' -and $Snapshot.FormatVersion -ge 4
  if ($renamed) { Assert-RegularPath $Directory } else { Assert-RegularTree $Directory }
  if ($Snapshot.PSObject.Properties.Name -notcontains 'FormatVersion') {
    # Pending backups made by the previous release contained only application files.
    if (@($Snapshot.Files).Count -eq 0) { throw 'Empty legacy backup.' }
    Assert-TreeSnapshot ([pscustomobject]@{ Existed = $true; Files = $Snapshot.Files }) $Directory
    return
  }
  $moved = $renamed -or ($Snapshot.FormatVersion -eq 3 -and $Snapshot.Application.Storage -eq 'moved')
  $appSource = if ($renamed) { Get-RenamedApplicationSource $Snapshot $Directory } else { Join-Path $Directory 'app' }
  Assert-RegularPath $appSource
  Assert-TreeSnapshot $Snapshot.Application $appSource $moved
  $names = @()
  foreach ($profile in $Snapshot.Profiles) {
    $null = Get-ProfilePath $profile.Name
    if ($profile.Name -in $names) { throw 'Duplicate backup profile.' }
    $names += $profile.Name
    $profileSource = Join-Path (Join-Path $Directory 'user-data') $profile.Name
    if ($Snapshot.FormatVersion -eq 5) {
      Assert-ProfileChanges $profile
      foreach ($target in $profile.Targets | Where-Object { $_.Kind -eq 'Directory' -and $_.Existed }) {
        if (-not (Test-Path -LiteralPath (Get-SnapshotChild $profileSource $target.Name) -PathType Container)) { throw 'Missing mutable directory snapshot.' }
      }
    }
    Assert-RegularTree $profileSource
    Assert-TreeSnapshot $profile $profileSource
  }
  if ($profileName -notin $names) { throw 'Missing primary profile snapshot.' }
}

function Copy-SnapshotTree($Tree, [string]$Source, [string]$Destination, [string]$CopyStage = 'Copiando saves') {
  if ($Tree.Existed) {
    $directories = if ($Tree.PSObject.Properties.Name -contains 'Directories') { $Tree.Directories } else {
      @(Get-ChildItem -LiteralPath $Source -Directory -Recurse -Force | ForEach-Object { $_.FullName.Substring($Source.Length + 1) })
    }
    Report-Progress $CopyStage $true
    # Cross the PowerShell/.NET boundary once per tree. Per-file cmdlets and callbacks dominate
    # small Chromium save files even when there are only a few hundred megabytes to copy.
    $entries = [LiraUpdateFile[]]@($Tree.Files)
    [LiraUpdateIO]::CopyTree($Source, $Destination, $entries, [string[]]$directories, [Action]{ Report-Progress })
    # Keep the entries updated by native IO as one array, including the hashes for the manifest.
    $Tree.Files = $entries
    $verificationStage = if ($CopyStage -eq 'Copiando saves') { 'Verificando backup' } else { 'Verificando restauracao' }
    Report-Progress $verificationStage $true
    Assert-TreeSnapshot $Tree $Destination
  }
}

function Move-UpdateTree([string]$Source, [string]$Destination) {
  $sourcePath = [IO.Path]::GetFullPath($Source)
  $destinationPath = [IO.Path]::GetFullPath($Destination)
  $stageApp = Join-Path $stagingPath 'app'
  $backupApp = Join-Path $backupPath 'app'
  $allowed = ($sourcePath -eq $installPath -and $destinationPath -eq $stageApp) -or
    ($sourcePath -in @($stageApp, $backupApp) -and $destinationPath -eq $installPath) -or
    ($sourcePath -eq $stagingPath -and $destinationPath -eq $backupPath)
  if (-not $allowed) { throw 'Move outside update directories.' }
  # Renaming a directory does not traverse its descendants. Validate the exact source/destination
  # and ancestors, leaving recursive checks for operations which actually read or delete a tree.
  Assert-RegularPath $sourcePath
  Assert-RegularPath $destinationPath
  [IO.Directory]::Move($sourcePath, $destinationPath)
}

function Write-Pending($Journal) {
  Assert-RegularTree $pendingPath
  Assert-RegularTree $pendingTempPath
  [LiraUpdateIO]::WriteDurableText($pendingTempPath, ($Journal | ConvertTo-Json -Depth 5))
  [LiraUpdateIO]::PublishFile($pendingTempPath, $pendingPath)
}

function Read-Recovery {
  Assert-RegularTree $pendingPath
  $journal = Get-Content -LiteralPath $pendingPath -Raw -Encoding UTF8 | ConvertFrom-Json
  Assert-ManifestIdentity $journal
  if ($journal.PSObject.Properties.Name -notcontains 'BackupDir') {
    return [pscustomobject]@{ Journal = $journal; Snapshot = $journal; Directory = $backupPath; Preparing = $false }
  }
  if ($journal.BackupDir -notin @($backupPath, $stagingPath)) { throw 'Invalid recovery location.' }
  # A crash between the atomic rename and journal replacement may leave either location.
  foreach ($location in @($journal.BackupDir, $backupPath, $stagingPath) | Select-Object -Unique) {
    Assert-RegularPath $location
    $file = Join-Path $location 'snapshot.json'
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { continue }
    Assert-RegularTree $file
    $snapshot = Get-Content -LiteralPath $file -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($snapshot.TransactionId -eq $journal.TransactionId) {
      Assert-ManifestIdentity $snapshot
      return [pscustomobject]@{ Journal = $journal; Snapshot = $snapshot; Directory = $location; Preparing = $journal.Phase -eq 'Preparing' }
    }
  }
  throw 'The recovery snapshot could not be found.'
}

function Undo-Preparation($Recovery) {
  Report-Progress 'Devolvendo aplicativo' $true
  $appSource = Join-Path $Recovery.Directory 'app'
  if ($Recovery.Snapshot.Application.Existed -and (Test-Path -LiteralPath $appSource -PathType Container)) {
    Assert-TreeSnapshot $Recovery.Snapshot.Application $appSource $true
    Remove-UpdateTree $installPath
    Move-UpdateTree $appSource $installPath
  } elseif ($Recovery.Snapshot.Application.Existed -and -not (Test-Path -LiteralPath (Join-Path $installPath 'Lira.exe'))) {
    throw 'The original application is missing.'
  }
  Remove-UpdateTree $Recovery.Directory
  Remove-Item -LiteralPath $pendingPath -Force
  Report-Progress 'Aplicativo preservado; atualizacao cancelada' $true
}

. "$PSScriptRoot\update-delta.ps1"

# Preserve the original error even if undoing a failed preparation updates the
# progress label. Diagnostics must never replace the actual failure or its exit code.
trap {
  $failure = $_
  try {
    Assert-RegularPath $errorPath
    $event = [pscustomobject]@{
      Time = [DateTime]::UtcNow.ToString('o'); Action = $Action
      Stage = $(if ($script:failureStage) { $script:failureStage } else { $script:stage })
      ErrorType = $failure.Exception.GetBaseException().GetType().FullName
      Message = $failure.Exception.GetBaseException().Message
      ScriptLine = $failure.InvocationInfo.ScriptLineNumber
    }
    [IO.File]::AppendAllText($errorPath, ($event | ConvertTo-Json -Compress) + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
  } catch {}
  break
}

$recoveryMutex = $null
$recoveryLocked = $false
# Keep the backup and journal stable while checking whether the backup can be removed.
# The full installer and the incremental applier both use this script.
try {
  if ($Action -notin @('GetApplicationBackup', 'Verify')) {
    $hash = [Security.Cryptography.SHA256]::Create()
    try {
      $key = [Convert]::ToBase64String($hash.ComputeHash([Text.Encoding]::UTF8.GetBytes($parent.FullName.ToUpperInvariant()))).Replace('/', '_')
    } finally { $hash.Dispose() }
    $recoveryMutex = [Threading.Mutex]::new($false, "Global\LiraUpdateRecovery-$key")
    try {
      $recoveryLocked = $recoveryMutex.WaitOne(0)
    } catch [Threading.AbandonedMutexException] {
      $recoveryLocked = $true
    }
    if (-not $recoveryLocked) { throw 'Another update operation is in progress.' }
  }
switch ($Action) {
  'Backup' {
    if ($PayloadDir) {
      # Validate the incoming payload even when this installation needs its one
      # full transition. Future updates can then use the installed manifest.
      if (Test-Path -LiteralPath (Join-Path $installPath $deltaManifestName)) {
        Backup-Delta $PayloadDir
        return
      }
      $null = Get-DeltaPayload $PayloadDir
    }
    Assert-RegularTree $pendingPath
    if (Test-Path -LiteralPath $pendingPath) { throw 'An unfinished update must be recovered first.' }
    Assert-RegularPath $backupPath
    Assert-RegularPath $stagingPath
    Assert-RegularTree $progressPath
    if (Test-Path -LiteralPath $progressPath) { Remove-Item -LiteralPath $progressPath -Force }
    Report-Progress 'Preparando backup' $true
    $application = Get-RenamedApplicationSnapshot
    $profileNames = @($profileName)
    if (Test-Path -LiteralPath $profileParent) {
      foreach ($entry in Get-ChildItem -LiteralPath $profileParent -Directory -Force) {
        if ($entry.Name.StartsWith("$profileName-inst-", [StringComparison]::OrdinalIgnoreCase)) { $profileNames += $entry.Name }
      }
    }
    $profiles = @(foreach ($name in $profileNames) { Get-ProfileChangesSnapshot $name })
    if (-not $application.Existed -and @($profiles | Where-Object { $_.Existed }).Count -eq 0) { return }
    $snapshot = [pscustomobject]@{
      FormatVersion = 5; TransactionId = [Guid]::NewGuid().ToString(); InstallDir = $installPath; UserDataDir = $userDataPath
      Application = $application; Profiles = $profiles
    }
    Remove-UpdateTree $stagingPath
    $null = [IO.Directory]::CreateDirectory($stagingPath)
    foreach ($profile in $profiles) {
      $script:totalFiles += @($profile.Files).Count
      foreach ($file in $profile.Files) { $script:totalBytes += $file.Length }
    }
    try {
      foreach ($profile in $profiles) {
        Copy-SnapshotTree $profile (Get-ProfilePath $profile.Name) (Join-Path (Join-Path $stagingPath 'user-data') $profile.Name)
      }
      # Save the old uninstaller before moving INSTDIR. NSIS still needs it at its original path.
      $uninstaller = Join-Path $installPath 'Uninstall Lira.exe'
      $uninstallerBytes = if ($application.Existed -and (Test-Path -LiteralPath $uninstaller)) { [IO.File]::ReadAllBytes($uninstaller) } else { $null }
      Set-Content -LiteralPath (Join-Path $stagingPath 'snapshot.json') -Value ($snapshot | ConvertTo-Json -Depth 8) -Encoding UTF8
      $journal = [pscustomobject]@{
        FormatVersion = 5; TransactionId = $snapshot.TransactionId; InstallDir = $installPath; UserDataDir = $userDataPath
        BackupDir = $stagingPath; Phase = 'Preparing'
      }
      Write-Pending $journal
      if ($application.Existed) {
        Report-Progress 'Movendo aplicativo' $true
        Move-UpdateTree $installPath (Join-Path $stagingPath 'app')
        foreach ($file in $application.Files) { $script:movedAppBytes += $file.Length }
        if ($null -ne $uninstallerBytes) {
          $null = [IO.Directory]::CreateDirectory($installPath)
          [IO.File]::WriteAllBytes($uninstaller, $uninstallerBytes)
        }
      }
      # Each profile has already had exactly one destination verification; a directory move copies no app bytes.
      Report-Progress 'Removendo backup anterior' $true
      Remove-UpdateTree $backupPath
      Move-UpdateTree $stagingPath $backupPath
      $journal.BackupDir = $backupPath
      $journal.Phase = 'Installing'
      Write-Pending $journal
      Report-Progress 'Backup pronto' $true
    } catch {
      $backupFailure = $_
      $script:failureStage = $script:stage
      try {
        if (Test-Path -LiteralPath $pendingPath) { Undo-Preparation (Read-Recovery) }
        else { Remove-UpdateTree $stagingPath }
      } catch { Write-Warning "Recovery files were preserved: $_" }
      throw $backupFailure
    }
  }
  'Apply' {
    if (-not $PayloadDir) { throw 'Missing incoming application directory.' }
    Apply-Delta $PayloadDir
  }
  'DeltaUpdate' {
    if (-not $PayloadDir) { throw 'Missing incoming application directory.' }
    Invoke-DeltaUpdate $PayloadDir
  }
  'SparseDeltaUpdate' {
    if (-not $PayloadDir) { throw 'Missing incoming application directory.' }
    Invoke-SparseDeltaUpdate $PayloadDir $ExpectedManifestHash $TargetVersion
  }
  'Verify' {
    $manifest = Read-DeltaManifest $installPath
    Assert-DeltaFilesOnDisk $installPath $manifest.Files
    $null = Get-DeltaDescriptor $installPath 'Uninstall Lira.exe'
  }
  'GetApplicationBackup' {
    foreach ($target in @($backupPath, $pendingPath, $applyingLockPath)) { Assert-RegularPath $target }
    $exists = Test-Path -LiteralPath $backupPath -PathType Container
    $busy = (Test-Path -LiteralPath $pendingPath) -or (Test-Path -LiteralPath $applyingLockPath)
    $version = $null
    if ($exists -and -not $busy) {
      try {
        $backup = Get-ApplicationBackup
        if ($null -ne $backup) { $version = $backup.Version }
      } catch { Write-Verbose "Could not inspect application backup: $($_.Exception.GetBaseException().Message)" }
    }
    @{ exists = $exists; busy = $busy; version = $version } | ConvertTo-Json -Compress
  }
  'ClearUpdateBackups' {
    foreach ($target in @($pendingPath, $applyingLockPath, $backupPath)) { Assert-RegularPath $target }
    if ((Test-Path -LiteralPath $pendingPath) -or (Test-Path -LiteralPath $applyingLockPath)) {
      throw 'An update or recovery is in progress.'
    }
    if (Test-Path -LiteralPath $backupPath -PathType Container) { Remove-UpdateTree $backupPath }
  }
  'RestoreApplicationBackup' {
    Assert-RegularPath $pendingPath
    $startRestore = -not (Test-Path -LiteralPath $pendingPath)
    if ($startRestore) {
      $backup = Get-ApplicationBackup
      if ($null -eq $backup) { throw 'No compatible application backup was found.' }
      $snapshot = $backup.Snapshot
      $journal = [pscustomobject]@{
        FormatVersion = 6; TransactionId = $snapshot.TransactionId; InstallDir = $installPath; UserDataDir = $userDataPath
        BackupDir = $backupPath; Phase = 'RestoringApplication'
      }
      $recovery = [pscustomobject]@{ Journal = $journal; Snapshot = $snapshot; Directory = $backupPath; Preparing = $false }
    } else {
      $recovery = Read-Recovery
      if ($recovery.Snapshot.FormatVersion -ne 6 -or $recovery.Journal.Phase -ne 'RestoringApplication') {
        throw 'An unfinished update must be recovered first.'
      }
    }
    Restore-Delta $recovery -StartApplicationRestore:$startRestore
    (Read-DeltaManifest $installPath).Version
  }
  'Restore' {
    Assert-RegularTree $pendingPath
    if (-not (Test-Path -LiteralPath $pendingPath)) { return }
    $recovery = Read-Recovery
    if ($recovery.Snapshot.PSObject.Properties.Name -contains 'FormatVersion' -and $recovery.Snapshot.FormatVersion -eq 6) {
      Restore-Delta $recovery
      return
    }
    if ($recovery.Preparing) { Undo-Preparation $recovery; return }
    $snapshot = $recovery.Snapshot
    $snapshotDirectory = $recovery.Directory
    Report-Progress 'Restaurando Lira' $true
    Assert-BackupSnapshot $snapshot $snapshotDirectory
    Assert-RegularTree $installPath
    $legacy = $snapshot.PSObject.Properties.Name -notcontains 'FormatVersion'
    $renamed = -not $legacy -and $snapshot.FormatVersion -ge 4
    $scoped = -not $legacy -and $snapshot.FormatVersion -eq 5
    $application = if ($legacy) { [pscustomobject]@{ Existed = $true; Files = $snapshot.Files } } else { $snapshot.Application }
    if (-not $renamed) {
      $script:totalFiles = @($application.Files).Count
      foreach ($file in $application.Files) { $script:totalBytes += $file.Length }
    }
    if (-not $legacy) {
      foreach ($profile in $snapshot.Profiles) {
        $script:totalFiles += @($profile.Files).Count
        foreach ($file in $profile.Files) { $script:totalBytes += $file.Length }
      }
    }
    $script:verificationBase = [LiraUpdateIO]::VerificationReadBytes
    $appSource = if ($renamed) { Get-RenamedApplicationSource $snapshot $snapshotDirectory } elseif ($legacy) { $snapshotDirectory } else { Join-Path $snapshotDirectory 'app' }
    if ($snapshotDirectory -eq $stagingPath) {
      # Preserve the recovery source after an interrupted publication before reusing staging.
      Remove-UpdateTree $backupPath
      Move-UpdateTree $stagingPath $backupPath
      $snapshotDirectory = $backupPath
      $appSource = if ($renamed) { Get-RenamedApplicationSource $snapshot $backupPath } else { Join-Path $backupPath 'app' }
    }
    # Stage and verify saved profiles before replacing live data. New application backups return
    # by directory rename; old copied formats still need their original copy-based recovery.
    Remove-UpdateTree $stagingPath
    if (-not $renamed) { Copy-SnapshotTree $application $appSource (Join-Path $stagingPath 'app') 'Restaurando aplicativo' }
    if (-not $legacy) {
      Remove-UpdateTree $profileStagingPath
      foreach ($profile in $snapshot.Profiles) {
        if ($scoped) { Assert-ProfileChangeTargets $profile }
        else { Assert-RegularTree (Get-ProfilePath $profile.Name) }
        Copy-SnapshotTree $profile (Join-Path (Join-Path $snapshotDirectory 'user-data') $profile.Name) (Join-Path $profileStagingPath $profile.Name) 'Restaurando saves'
      }
    }
    if ($renamed) {
      if (-not $application.Existed) { Remove-UpdateTree $installPath }
      elseif ($appSource -ne $installPath) {
        Report-Progress 'Devolvendo aplicativo' $true
        Remove-UpdateTree $installPath
        $marker = Get-RollbackMarker $snapshot $appSource
        Assert-RegularPath $marker
        [IO.File]::WriteAllText($marker, $snapshot.TransactionId)
        Move-UpdateTree $appSource $installPath
      }
    } else {
      Remove-UpdateTree $installPath
      if ($application.Existed) { Move-UpdateTree (Join-Path $stagingPath 'app') $installPath }
    }
    if (-not $legacy) {
      foreach ($profile in $snapshot.Profiles) {
        if ($scoped) {
          Restore-ProfileChanges $profile (Get-SnapshotChild $profileStagingPath $profile.Name)
          continue
        }
        Remove-ProfileTree $profile.Name
        if ($profile.Existed) {
          # Staging alongside APPDATA also supports installations on another volume.
          $source = Get-SnapshotChild $profileStagingPath $profile.Name
          $destination = Get-ProfilePath $profile.Name
          Assert-RegularTree $source
          Assert-RegularPath $destination
          [IO.Directory]::Move($source, $destination)
        }
      }
      Remove-UpdateTree $profileStagingPath
    }
    Remove-UpdateTree $stagingPath
    Remove-Item -LiteralPath $pendingPath -Force
    if ($renamed -and $application.Existed) {
      # Removing this small marker is best effort only after the transaction is committed.
      try { Remove-Item -LiteralPath (Get-RollbackMarker $snapshot $installPath) -Force -ErrorAction Stop } catch {}
    }
    Report-Progress 'Lira restaurado' $true
  }
  'Commit' {
    Assert-RegularTree $pendingPath
    if (Test-Path -LiteralPath $pendingPath) {
      $snapshot = Get-Content -LiteralPath $pendingPath -Raw -Encoding UTF8 | ConvertFrom-Json
      Assert-ManifestIdentity $snapshot
      if ($snapshot.PSObject.Properties.Name -contains 'FormatVersion' -and $snapshot.FormatVersion -eq 6) {
        if ($snapshot.Phase -ne 'Applied') { throw 'The differential update has not finished.' }
        $recovery = Read-Recovery
        [LiraUpdateIO]::VerifyFilesMetadata($installPath, (ConvertTo-UpdateFiles $recovery.Snapshot.NewFiles))
      }
      Remove-Item -LiteralPath $pendingPath -Force
    }
  }
  'Cleanup' {
    # A full uninstall removes recovery artifacts, while retaining the live profile.
    foreach ($target in @($backupPath, $stagingPath, $profileStagingPath, $incrementalStagePath, $pendingPath, $pendingTempPath, $progressPath, $applyingLockPath, $launchAfterFlagPath)) { Assert-RegularTree $target }
    Remove-UpdateTree $backupPath
    Remove-UpdateTree $stagingPath
    Remove-UpdateTree $profileStagingPath
    Remove-UpdateTree $incrementalStagePath
    if (Test-Path -LiteralPath $pendingPath) { Remove-Item -LiteralPath $pendingPath -Force }
    if (Test-Path -LiteralPath $pendingTempPath) { Remove-Item -LiteralPath $pendingTempPath -Force }
    if (Test-Path -LiteralPath $progressPath) { Remove-Item -LiteralPath $progressPath -Force }
    if (Test-Path -LiteralPath $applyingLockPath) { Remove-Item -LiteralPath $applyingLockPath -Force }
    if (Test-Path -LiteralPath $launchAfterFlagPath) { Remove-Item -LiteralPath $launchAfterFlagPath -Force }
  }
}
} finally {
  if ($recoveryLocked) { $recoveryMutex.ReleaseMutex() }
  if ($null -ne $recoveryMutex) { $recoveryMutex.Dispose() }
}
