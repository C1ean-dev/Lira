$ErrorActionPreference = 'Stop'

$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$nativeDir = Join-Path $projectRoot 'native\process-audio-capture'
$project = Join-Path $nativeDir 'process-audio-capture.vcxproj'
$binDir = Join-Path $projectRoot 'native\bin'
$targetExe = Join-Path $binDir 'process-audio-capture.exe'
$cacheDir = Join-Path $projectRoot '.scratch\build-cache\process-audio-capture'
$cachedExe = Join-Path $cacheDir 'process-audio-capture.exe'
$hashFile = Join-Path $cacheDir 'build.sha256'

$vswhere = 'C:\Program Files (x86)\Microsoft Visual Studio\Installer\vswhere.exe'
if (-not (Test-Path -LiteralPath $vswhere)) {
  throw 'Visual Studio Build Tools não foi encontrado. Instale o componente Desktop development with C++.'
}

$installPath = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $installPath) {
  throw 'O compilador C++ do Visual Studio não foi encontrado.'
}

$toolset = 'v143'
$vcDir = Join-Path $installPath 'MSBuild\Microsoft\VC'
if (Test-Path -LiteralPath $vcDir) {
  $toolsets = @(Get-ChildItem -Path "$vcDir\*\Platforms\x64\PlatformToolsets\*" -Directory -ErrorAction SilentlyContinue | ForEach-Object { $_.Name })
  if ($toolsets -contains 'v145') {
    $toolset = 'v145'
  } elseif ($toolsets -contains 'v143') {
    $toolset = 'v143'
  } elseif ($toolsets.Count -gt 0) {
    $toolset = $toolsets[0]
  }
}

function Get-NativeInputHash {
  param(
    [string]$RootDir,
    [string]$SourceDir,
    [string]$ScriptPath,
    [string]$PlatformToolset
  )

  $sha = [Security.Cryptography.SHA256]::Create()
  try {
    $encoding = [Text.UTF8Encoding]::new($false)
    $header = $encoding.GetBytes("toolset=$PlatformToolset`n")
    $sha.TransformBlock($header, 0, $header.Length, $null, 0) | Out-Null

    $inputFiles = @()
    if (Test-Path -LiteralPath $ScriptPath -PathType Leaf) {
      $inputFiles += Get-Item -LiteralPath $ScriptPath
    }
    if (Test-Path -LiteralPath $SourceDir -PathType Container) {
      $sourcePrefix = $SourceDir.TrimEnd('\') + '\'
      $nativeFiles = Get-ChildItem -LiteralPath $SourceDir -Recurse -File -ErrorAction Stop | Where-Object {
        $rel = $_.FullName.Substring($sourcePrefix.Length)
        $segments = $rel.Split('\')
        -not ($segments -contains 'obj' -or $segments -contains 'bin')
      }
      $inputFiles += $nativeFiles
    }

    $rootPrefix = $RootDir.TrimEnd('\') + '\'
    $sorted = $inputFiles | Sort-Object { $_.FullName.ToLowerInvariant() }
    foreach ($file in $sorted) {
      $relPath = $file.FullName.Substring($rootPrefix.Length).Replace('\', '/')
      $metaBytes = $encoding.GetBytes("file:$relPath`n")
      $sha.TransformBlock($metaBytes, 0, $metaBytes.Length, $null, 0) | Out-Null
      $fileBytes = [IO.File]::ReadAllBytes($file.FullName)
      $sha.TransformBlock($fileBytes, 0, $fileBytes.Length, $null, 0) | Out-Null
      $nl = $encoding.GetBytes("`n")
      $sha.TransformBlock($nl, 0, $nl.Length, $null, 0) | Out-Null
    }

    $sha.TransformFinalBlock([byte[]]::new(0), 0, 0) | Out-Null
    return ([BitConverter]::ToString($sha.Hash) -replace '-', '').ToLowerInvariant()
  } finally {
    $sha.Dispose()
  }
}

function Get-FileSha256 {
  param([string]$FilePath)
  return (Get-FileHash -LiteralPath $FilePath -Algorithm SHA256).Hash.ToLowerInvariant()
}

$inputHash = Get-NativeInputHash -RootDir $projectRoot -SourceDir $nativeDir -ScriptPath $PSCommandPath -PlatformToolset $toolset

if ((Test-Path -LiteralPath $hashFile -PathType Leaf) -and (Test-Path -LiteralPath $cachedExe -PathType Leaf)) {
  $cachedHash = (Get-Content -LiteralPath $hashFile -Raw -Encoding UTF8).Trim()
  $cachedItem = Get-Item -LiteralPath $cachedExe
  if ($cachedHash -eq $inputHash -and $cachedItem.Length -gt 0) {
    if (-not (Test-Path -LiteralPath $binDir)) {
      New-Item -ItemType Directory -Path $binDir -Force | Out-Null
    }
    $needsCopy = $true
    if (Test-Path -LiteralPath $targetExe -PathType Leaf) {
      if ((Get-FileSha256 $targetExe) -eq (Get-FileSha256 $cachedExe)) {
        $needsCopy = $false
      }
    }
    if ($needsCopy) {
      Copy-Item -LiteralPath $cachedExe -Destination $targetExe -Force
    }
    Write-Host "[process-audio-capture] Cache hit ($($inputHash.Substring(0, 12))); skipped MSBuild."
    exit 0
  }
}

$msbuild = Join-Path $installPath 'MSBuild\Current\Bin\MSBuild.exe'
& $msbuild $project '/t:Build' "/p:Configuration=Release;Platform=x64;PlatformToolset=$toolset" '/m'
if ($LASTEXITCODE -ne 0) {
  throw "A compilação do capturador nativo falhou (código $LASTEXITCODE)."
}

if (-not (Test-Path -LiteralPath $targetExe -PathType Leaf)) {
  throw "Binário nativo esperado não foi gerado em $targetExe."
}

New-Item -ItemType Directory -Path $cacheDir -Force | Out-Null
$tmpExe = "$cachedExe.tmp"
$tmpHash = "$hashFile.tmp"
Copy-Item -LiteralPath $targetExe -Destination $tmpExe -Force
Move-Item -LiteralPath $tmpExe -Destination $cachedExe -Force
[IO.File]::WriteAllText($tmpHash, "$inputHash`n", [Text.UTF8Encoding]::new($false))
Move-Item -LiteralPath $tmpHash -Destination $hashFile -Force
Write-Host "[process-audio-capture] Built and cached ($($inputHash.Substring(0, 12)))."
