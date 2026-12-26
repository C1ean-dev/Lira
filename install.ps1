[CmdletBinding()]
param(
    [ValidateSet('windows', 'android')]
    [string]$Platform = $(if ($env:LIRA_PLATFORM) { $env:LIRA_PLATFORM } else { 'windows' }),
    [switch]$DownloadOnly = ($env:LIRA_DOWNLOAD_ONLY -eq '1'),
    [switch]$Silent = ($env:LIRA_SILENT -eq '1'),
    [switch]$NoLaunch = ($env:LIRA_NO_LAUNCH -eq '1'),
    [string]$Dir = $(if ($env:LIRA_DIR) { $env:LIRA_DIR } else { '' }),
    [switch]$Help
)

& {
    Set-StrictMode -Version Latest
    $ErrorActionPreference = 'Stop'

    if ($Help) {
        @'
Lira Installer (Windows PowerShell)

Uso:
  irm https://raw.githubusercontent.com/C1ean-dev/Lira/main/install.ps1 | iex

Opcoes (ao executar como script):
  -Platform windows|android   Escolhe o instalador Windows (.exe) ou Android (.apk)
  -DownloadOnly               Apenas baixa e verifica o SHA-256 sem executar o instalador
  -Silent                     Passa /S ao instalador Windows (instalacao silenciosa)
  -NoLaunch                   Passa /NOLAUNCH ao instalador Windows (nao abre o app ao terminar)
  -Dir <pasta>                Diretorio onde salvar o arquivo baixado
  -Help                       Mostra esta ajuda

Variaveis de ambiente (para uso com irm ... | iex):
  $env:LIRA_DOWNLOAD_ONLY = '1'
  $env:LIRA_SILENT        = '1'
  $env:LIRA_NO_LAUNCH     = '1'
  $env:LIRA_PLATFORM      = 'android'
  $env:LIRA_DIR           = "$HOME\Downloads"
'@ | Write-Output
        return
    }

    $Repo = 'C1ean-dev/Lira'
    $CacheUrl = 'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest'
    $GitHubApiUrl = "https://api.github.com/repos/$Repo/releases/latest"
    $ReleaseDownloadBase = "https://github.com/$Repo/releases/download"

    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
        if ([Enum]::GetNames([Net.SecurityProtocolType]) -contains 'Tls13') {
            [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls13
        }
    } catch {}

    function Write-LiraLog([string]$Message) {
        Write-Host "[Lira] $Message"
    }

    function Select-ReleaseAsset {
        param(
            [Parameter(Mandatory = $true)]$Data,
            [Parameter(Mandatory = $true)][string]$Extension,
            [Parameter(Mandatory = $true)][bool]$CheckStale
        )

        if ($null -eq $Data) { return $null }
        $props = $Data.PSObject.Properties.Name
        if (($props -contains 'draft') -and ($Data.draft -eq $true)) { return $null }
        if (($props -contains 'prerelease') -and ($Data.prerelease -eq $true)) { return $null }
        if ($CheckStale -and ($props -contains 'stale') -and ($Data.stale -eq $true)) { return $null }

        $tagName = if ($props -contains 'tag_name') { [string]$Data.tag_name } else { '' }
        if ($tagName -notmatch '^v?\d+\.\d+\.\d+$') { return $null }
        if (-not ($props -contains 'assets') -or $null -eq $Data.assets) { return $null }

        $asset = $null
        foreach ($candidate in @($Data.assets)) {
            if ($null -eq $candidate) { continue }
            $cProps = $candidate.PSObject.Properties.Name
            if (-not ($cProps -contains 'name')) { continue }
            $name = [string]$candidate.name
            if ($name.ToLowerInvariant().EndsWith($Extension)) {
                $asset = $candidate
                break
            }
        }
        if ($null -eq $asset) { return $null }

        $assetName = [string]$asset.name
        if ($assetName -notmatch '^[A-Za-z0-9._ -]+$' -or $assetName.Contains('..')) {
            return $null
        }

        $expectedSha256 = ''
        if ($asset.PSObject.Properties.Name -contains 'digest' -and $asset.digest) {
            $rawDigest = [string]$asset.digest
            if ($rawDigest -match '^sha256:([a-fA-F0-9]{64})$') {
                $expectedSha256 = $Matches[1].ToLowerInvariant()
            }
        }

        return [PSCustomObject]@{
            TagName        = $tagName
            AssetName      = $assetName
            ExpectedSha256 = $expectedSha256
        }
    }

    $extension = if ($Platform -eq 'android') { '.apk' } else { '.exe' }
    $release = $null

    Write-LiraLog 'Consultando ultima versao no servidor do Lira...'
    try {
        $cacheData = Invoke-RestMethod -Uri $CacheUrl -Headers @{ 'Accept' = 'application/json'; 'User-Agent' = 'lira-install-script' } -TimeoutSec 25 -MaximumRedirection 0
        $release = Select-ReleaseAsset -Data $cacheData -Extension $extension -CheckStale $true
    } catch {
        $release = $null
    }

    if ($null -eq $release) {
        Write-Warning '[Lira] Servidor de cache indisponivel ou desatualizado; consultando GitHub Releases...'
        try {
            $ghData = Invoke-RestMethod -Uri $GitHubApiUrl -Headers @{ 'Accept' = 'application/vnd.github+json'; 'User-Agent' = 'lira-install-script' } -TimeoutSec 15 -MaximumRedirection 0
            $release = Select-ReleaseAsset -Data $ghData -Extension $extension -CheckStale $false
        } catch {
            $release = $null
        }
    }

    if ($null -eq $release) {
        throw '[Lira] Nao foi possivel obter os metadados da ultima versao do Lira.'
    }

    $encodedName = [Uri]::EscapeDataString($release.AssetName)
    $downloadUrl = "$ReleaseDownloadBase/$($release.TagName)/$encodedName"
    $willRunInstaller = (-not $DownloadOnly) -and ($Platform -eq 'windows')

    $tempDir = $null
    if (-not [string]::IsNullOrWhiteSpace($Dir)) {
        New-Item -ItemType Directory -Path $Dir -Force | Out-Null
        $targetFile = Join-Path (Resolve-Path $Dir).Path $release.AssetName
    } elseif ($willRunInstaller) {
        $tempDir = Join-Path ([IO.Path]::GetTempPath()) ("lira-install-" + [Guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
        $targetFile = Join-Path $tempDir $release.AssetName
    } else {
        $downloadsDir = Join-Path $HOME 'Downloads'
        if (Test-Path -LiteralPath $downloadsDir) {
            $targetFile = Join-Path $downloadsDir $release.AssetName
        } else {
            $targetFile = Join-Path (Get-Location).Path $release.AssetName
        }
    }

    $partialFile = "$targetFile.part"

    try {
        Write-LiraLog "Baixando Lira $($release.TagName) ($($release.AssetName))..."
        $curlCmd = Get-Command 'curl.exe' -ErrorAction SilentlyContinue
        if ($curlCmd) {
            & $curlCmd.Source --fail --location --proto '=https' --tlsv1.2 --retry 2 --connect-timeout 15 --progress-bar -H 'User-Agent: lira-install-script' --output $partialFile $downloadUrl
            if ($LASTEXITCODE -ne 0) {
                throw "curl.exe falhou com codigo $LASTEXITCODE ao baixar $downloadUrl"
            }
        } else {
            $prevProgress = $ProgressPreference
            try {
                $ProgressPreference = 'SilentlyContinue'
                Invoke-WebRequest -Uri $downloadUrl -OutFile $partialFile -Headers @{ 'User-Agent' = 'lira-install-script' } -UseBasicParsing
            } finally {
                $ProgressPreference = $prevProgress
            }
        }

        Move-Item -LiteralPath $partialFile -Destination $targetFile -Force

        if (-not [string]::IsNullOrEmpty($release.ExpectedSha256)) {
            Write-LiraLog 'Verificando integridade SHA-256...'
            $actualSha256 = (Get-FileHash -LiteralPath $targetFile -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($actualSha256 -ne $release.ExpectedSha256) {
                Remove-Item -LiteralPath $targetFile -Force -ErrorAction SilentlyContinue
                throw "[Lira] Falha na verificacao SHA-256! Esperado $($release.ExpectedSha256), obtido $actualSha256."
            }
            Write-LiraLog 'Integridade SHA-256 confirmada.'
        }

        if ($willRunInstaller) {
            Write-LiraLog "Iniciando instalador do Lira $($release.TagName)..."
            $installerArgs = @()
            if ($Silent) { $installerArgs += '/S' }
            if ($NoLaunch) { $installerArgs += '/NOLAUNCH' }

            if ($installerArgs.Count -gt 0) {
                $proc = Start-Process -FilePath $targetFile -ArgumentList $installerArgs -Wait -PassThru
            } else {
                $proc = Start-Process -FilePath $targetFile -Wait -PassThru
            }
            if ($proc.ExitCode -ne 0) {
                throw "[Lira] O instalador retornou codigo $($proc.ExitCode)."
            }
            Write-LiraLog 'Instalacao concluida!'
        } else {
            Write-LiraLog "Arquivo salvo em: $targetFile"
        }
    } finally {
        if (Test-Path -LiteralPath $partialFile) {
            Remove-Item -LiteralPath $partialFile -Force -ErrorAction SilentlyContinue
        }
        if ($null -ne $tempDir -and (Test-Path -LiteralPath $tempDir)) {
            Remove-Item -LiteralPath $tempDir -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}
