import { execFileSync, spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const ROOT = path.resolve(process.cwd())
const INSTALL_SH = path.join(ROOT, 'install.sh')
const INSTALL_PS1 = path.join(ROOT, 'install.ps1')
const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function findBashExecutable(): string | null {
  const candidates = process.platform === 'win32'
    ? [
        'C:\\Program Files\\Git\\bin\\bash.exe',
        'C:\\Program Files (x86)\\Git\\bin\\bash.exe',
      ]
    : ['/bin/bash', '/usr/bin/bash', 'bash']
  for (const candidate of candidates) {
    if (candidate === 'bash' || fs.existsSync(candidate)) {
      const check = spawnSync(candidate, ['--version'], { encoding: 'utf8' })
      if (check.status === 0) return candidate
    }
  }
  return null
}

function toPosixPath(value: string): string {
  if (process.platform !== 'win32') return value
  const normalized = value.replace(/\\/g, '/')
  return normalized.replace(/^([A-Za-z]):/, (_match, drive: string) => `/${drive.toLowerCase()}`)
}

function sha256Hex(content: Buffer | string): string {
  return crypto.createHash('sha256').update(content).digest('hex')
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map(dir => fsp.rm(dir, { recursive: true, force: true })))
})

describe('one-liner install scripts', () => {
  it('keeps install.sh with LF line endings and documents both install commands in README', () => {
    const shBytes = fs.readFileSync(INSTALL_SH)
    expect(shBytes.includes(0x0d)).toBe(false)

    const sh = shBytes.toString('utf8')
    expect(sh).toContain('https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest')
    expect(sh).toContain('https://api.github.com/repos/${REPO}/releases/latest')
    expect(sh).toContain('https://github.com/${REPO}/releases/download')
    expect(sh).toContain("--proto '=https' --tlsv1.2")

    const ps1 = fs.readFileSync(INSTALL_PS1, 'utf8')
    expect(ps1).toContain('https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest')
    expect(ps1).toContain('https://api.github.com/repos/$Repo/releases/latest')
    expect(ps1).toContain('https://github.com/$Repo/releases/download')
    expect(ps1).toContain('Tls12')
    expect(ps1).toContain('Get-FileHash')

    const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')
    expect(readme).toContain('bash <(curl -fsSL https://raw.githubusercontent.com/C1ean-dev/Lira/main/install.sh)')
    expect(readme).toContain('irm https://raw.githubusercontent.com/C1ean-dev/Lira/main/install.ps1 | iex')
  })

  it('validates install.sh syntax, help, server-first download, fallback, SHA-256 verification, and pure-awk JSON parsing', () => {
    const bash = findBashExecutable()
    if (!bash) return

    const shPath = toPosixPath(INSTALL_SH)
    const syntax = spawnSync(bash, ['-n', shPath], { encoding: 'utf8' })
    expect(syntax.status, syntax.stderr).toBe(0)

    const help = spawnSync(bash, [shPath, '--help'], { encoding: 'utf8' })
    expect(help.status).toBe(0)
    expect(help.stdout).toContain('https://raw.githubusercontent.com/C1ean-dev/Lira/main/install.sh')

    const runMockedSh = (opts: {
      cacheJson?: string
      cacheStatus?: number
      githubJson?: string
      githubStatus?: number
      binaryPayload: string
      args: string[]
      forceAwkOnly?: boolean
    }) => {
      const workDir = makeTempDir('lira-install-sh-')
      const mockBin = path.join(workDir, 'bin')
      const outDir = path.join(workDir, 'out')
      fs.mkdirSync(mockBin, { recursive: true })
      fs.mkdirSync(outDir, { recursive: true })

      const cacheFile = path.join(workDir, 'cache.json')
      const ghFile = path.join(workDir, 'github.json')
      const binFile = path.join(workDir, 'payload.bin')
      const logFile = path.join(workDir, 'curl.log')
      fs.writeFileSync(cacheFile, opts.cacheJson ?? '', 'utf8')
      fs.writeFileSync(ghFile, opts.githubJson ?? '', 'utf8')
      fs.writeFileSync(binFile, opts.binaryPayload, 'utf8')

      const mockCurl = [
        '#!/usr/bin/env bash',
        'set -euo pipefail',
        'out=""',
        'url=""',
        'while [[ $# -gt 0 ]]; do',
        '  case "$1" in',
        '    -o|--output) out="$2"; shift 2 ;;',
        '    -H|--proto|--connect-timeout|--max-time|--retry) shift 2 ;;',
        '    -*) shift ;;',
        '    *) url="$1"; shift ;;',
        '  esac',
        'done',
        `printf '%s\\n' "$url" >> "${toPosixPath(logFile)}"`,
        'if [[ "$url" == *"code.run/updates/lira/latest"* ]]; then',
        `  [[ ${opts.cacheStatus ?? 200} -eq 200 ]] || exit 22`,
        `  cp "${toPosixPath(cacheFile)}" "$out"`,
        'elif [[ "$url" == *"api.github.com/repos/C1ean-dev/Lira/releases/latest"* ]]; then',
        `  [[ ${opts.githubStatus ?? 200} -eq 200 ]] || exit 22`,
        `  cp "${toPosixPath(ghFile)}" "$out"`,
        'elif [[ "$url" == *"github.com/C1ean-dev/Lira/releases/download/"* ]]; then',
        `  cp "${toPosixPath(binFile)}" "$out"`,
        'else',
        '  exit 22',
        'fi',
        '',
      ].join('\n')
      const mockCurlPath = path.join(mockBin, 'curl')
      fs.writeFileSync(mockCurlPath, mockCurl, { mode: 0o755 })

      if (opts.forceAwkOnly) {
        // Shadow jq, python3, and node with non-existent commands by keeping a clean minimal PATH
        // containing mockBin + core system utilities (excluding node/python3/jq if possible)
        // by wrapping command lookup in a small launcher that unsets PATH entries containing them,
        // or defining shell functions in a tiny wrapper script.
      }

      const wrapperScript = path.join(workDir, 'run.sh')
      const extraDisable = opts.forceAwkOnly
        ? [
            'command() {',
            '  if [[ "${1:-}" == "-v" && ( "${2:-}" == "jq" || "${2:-}" == "python3" || "${2:-}" == "node" ) ]]; then return 1; fi',
            '  builtin command "$@"',
            '}',
            'export -f command',
          ].join('\n')
        : ''
      fs.writeFileSync(
        wrapperScript,
        [
          '#!/usr/bin/env bash',
          `export PATH="${toPosixPath(mockBin)}:$PATH"`,
          extraDisable,
          `source "${shPath}" "$@"`,
          '',
        ].join('\n'),
        { mode: 0o755 },
      )

      const res = spawnSync(bash, [toPosixPath(wrapperScript), ...opts.args, '--dir', toPosixPath(outDir)], {
        encoding: 'utf8',
      })
      const urls = fs.existsSync(logFile)
        ? fs.readFileSync(logFile, 'utf8').trim().split(/\r?\n/).filter(Boolean)
        : []
      return { res, outDir, urls }
    }

    const exePayload = 'fake-lira-windows-installer-bytes'
    const exeHash = sha256Hex(exePayload)
    const apkPayload = 'fake-lira-android-apk-bytes'
    const apkHash = sha256Hex(apkPayload)

    // 1. Server-first Windows download + SHA-256 verification (compact JSON + pure awk fallback)
    const compactCache = JSON.stringify({
      tag_name: 'v2.0.0',
      body: 'Decoy text: "draft": true, "stale": true, "tag_name": "v9.9.9", "name": "fake.exe"',
      stale: false,
      assets: [
        { name: 'Lira.Setup.2.0.0.exe', size: exePayload.length, digest: `sha256:${exeHash}`, browser_download_url: 'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/assets/10' },
        { name: 'Lira-v2.0.0.apk', size: apkPayload.length, digest: `sha256:${apkHash}`, browser_download_url: 'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/assets/11' },
      ],
    })
    const serverFirst = runMockedSh({
      cacheJson: compactCache,
      binaryPayload: exePayload,
      args: ['--windows', '--download-only'],
      forceAwkOnly: true,
    })
    expect(serverFirst.res.status, serverFirst.res.stderr).toBe(0)
    expect(serverFirst.urls).toEqual([
      'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest',
      'https://github.com/C1ean-dev/Lira/releases/download/v2.0.0/Lira.Setup.2.0.0.exe',
    ])
    expect(fs.readFileSync(path.join(serverFirst.outDir, 'Lira.Setup.2.0.0.exe'), 'utf8')).toBe(exePayload)

    // 2. Fallback to GitHub pretty-printed JSON when cache is stale (Android APK + pure awk fallback)
    const prettyGh = JSON.stringify({
      tag_name: 'v2.1.0',
      draft: false,
      prerelease: false,
      body: 'Notes mentioning "name": "wrong.apk" and "draft": true',
      assets: [
        { name: 'Lira-v2.1.0.apk', size: apkPayload.length, digest: `sha256:${apkHash}` },
      ],
    }, null, 2)
    const staleFallback = runMockedSh({
      cacheJson: JSON.stringify({ tag_name: 'v1.0.0', stale: true, assets: [{ name: 'Lira-v1.0.0.apk' }] }),
      githubJson: prettyGh,
      binaryPayload: apkPayload,
      args: ['--android', '--download-only'],
      forceAwkOnly: true,
    })
    expect(staleFallback.res.status, staleFallback.res.stderr).toBe(0)
    expect(staleFallback.urls).toEqual([
      'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest',
      'https://api.github.com/repos/C1ean-dev/Lira/releases/latest',
      'https://github.com/C1ean-dev/Lira/releases/download/v2.1.0/Lira-v2.1.0.apk',
    ])
    expect(fs.readFileSync(path.join(staleFallback.outDir, 'Lira-v2.1.0.apk'), 'utf8')).toBe(apkPayload)

    // 3. Rejects tampered binary on SHA-256 mismatch and deletes the file
    const tampered = runMockedSh({
      cacheJson: compactCache,
      binaryPayload: 'tampered-bytes',
      args: ['--windows', '--download-only'],
    })
    expect(tampered.res.status).not.toBe(0)
    expect(tampered.res.stderr).toMatch(/SHA-256/i)
    expect(fs.existsSync(path.join(tampered.outDir, 'Lira.Setup.2.0.0.exe'))).toBe(false)

    // 4. Rejects path traversal asset name
    const unsafeName = runMockedSh({
      cacheJson: JSON.stringify({
        tag_name: 'v2.0.0',
        stale: false,
        assets: [{ name: '../evil.exe', digest: `sha256:${exeHash}` }],
      }),
      cacheStatus: 200,
      githubStatus: 500,
      binaryPayload: exePayload,
      args: ['--windows', '--download-only'],
    })
    expect(unsafeName.res.status).not.toBe(0)
    expect(fs.readdirSync(unsafeName.outDir)).toEqual([])
  })

  it.skipIf(process.platform !== 'win32')('validates install.ps1 AST, help, server-first download, fallback, and SHA-256 verification on Windows', () => {
    const parseOut = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `$e=$null;$t=$null;[System.Management.Automation.Language.Parser]::ParseFile('${INSTALL_PS1.replace(/'/g, "''")}',[ref]$t,[ref]$e)|Out-Null;Write-Output $e.Count`,
      ],
      { encoding: 'utf8' },
    )
    expect(parseOut.trim()).toBe('0')

    const helpOut = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', INSTALL_PS1, '-Help'],
      { encoding: 'utf8' },
    )
    expect(helpOut).toContain('irm https://raw.githubusercontent.com/C1ean-dev/Lira/main/install.ps1 | iex')

    const exePayload = 'ps1-fake-lira-windows-installer'
    const exeHash = sha256Hex(exePayload)
    const apkPayload = 'ps1-fake-lira-android-apk'
    const apkHash = sha256Hex(apkPayload)

    const runMockedPs1 = (opts: {
      cacheJson?: string
      githubJson?: string
      binaryPayload: string
      psArgs: string
    }) => {
      const workDir = makeTempDir('lira-install-ps1-')
      const outDir = path.join(workDir, 'out')
      const logFile = path.join(workDir, 'calls.log')
      const binFile = path.join(workDir, 'payload.bin')
      const cacheFile = path.join(workDir, 'cache.json')
      const ghFile = path.join(workDir, 'gh.json')
      fs.mkdirSync(outDir, { recursive: true })
      fs.writeFileSync(binFile, opts.binaryPayload, 'utf8')
      if (opts.cacheJson !== undefined) fs.writeFileSync(cacheFile, opts.cacheJson, 'utf8')
      if (opts.githubJson !== undefined) fs.writeFileSync(ghFile, opts.githubJson, 'utf8')

      const harness = path.join(workDir, 'harness.ps1')
      fs.writeFileSync(
        harness,
        `
$global:LiraTestLogFile = '${logFile.replace(/'/g, "''")}'
$global:LiraTestCacheFile = '${cacheFile.replace(/'/g, "''")}'
$global:LiraTestGhFile = '${ghFile.replace(/'/g, "''")}'
$global:LiraTestBinFile = '${binFile.replace(/'/g, "''")}'

function Invoke-RestMethod {
  param([string]$Uri, $Headers, [int]$TimeoutSec, [int]$MaximumRedirection)
  Add-Content -LiteralPath $global:LiraTestLogFile -Value $Uri
  if ($Uri -like '*code.run/updates/lira/latest*') {
    if (-not (Test-Path -LiteralPath $global:LiraTestCacheFile)) { throw 'cache offline' }
    return (Get-Content -Raw -LiteralPath $global:LiraTestCacheFile | ConvertFrom-Json)
  }
  if ($Uri -like '*api.github.com/repos/C1ean-dev/Lira/releases/latest*') {
    if (-not (Test-Path -LiteralPath $global:LiraTestGhFile)) { throw 'github offline' }
    return (Get-Content -Raw -LiteralPath $global:LiraTestGhFile | ConvertFrom-Json)
  }
  throw "Unexpected metadata URL: $Uri"
}

function Get-Command {
  param([string]$Name, [string]$ErrorAction)
  if ($Name -eq 'curl.exe') { return $null }
  Microsoft.PowerShell.Core\\Get-Command @PSBoundParameters
}

function Invoke-WebRequest {
  param([string]$Uri, [string]$OutFile, $Headers, [switch]$UseBasicParsing)
  Add-Content -LiteralPath $global:LiraTestLogFile -Value $Uri
  Copy-Item -LiteralPath $global:LiraTestBinFile -Destination $OutFile -Force
}

& '${INSTALL_PS1.replace(/'/g, "''")}' ${opts.psArgs} -Dir '${outDir.replace(/'/g, "''")}'
`,
        'utf8',
      )

      const res = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', harness], {
        encoding: 'utf8',
      })
      const urls = fs.existsSync(logFile)
        ? fs.readFileSync(logFile, 'utf8').trim().split(/\r?\n/).filter(Boolean)
        : []
      return { res, outDir, urls }
    }

    // 1. Server-first Windows download + SHA-256 verification
    const cacheOk = JSON.stringify({
      tag_name: 'v2.0.0',
      stale: false,
      assets: [
        { name: 'Lira.Setup.2.0.0.exe', digest: `sha256:${exeHash}` },
      ],
    })
    const winRes = runMockedPs1({
      cacheJson: cacheOk,
      binaryPayload: exePayload,
      psArgs: '-Platform windows -DownloadOnly',
    })
    expect(winRes.res.status, winRes.res.stderr).toBe(0)
    expect(winRes.urls).toEqual([
      'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest',
      'https://github.com/C1ean-dev/Lira/releases/download/v2.0.0/Lira.Setup.2.0.0.exe',
    ])
    expect(fs.readFileSync(path.join(winRes.outDir, 'Lira.Setup.2.0.0.exe'), 'utf8')).toBe(exePayload)

    // 2. Fallback to GitHub when cache is stale (Android APK)
    const fallbackRes = runMockedPs1({
      cacheJson: JSON.stringify({ tag_name: 'v1.0.0', stale: true, assets: [{ name: 'Lira-v1.0.0.apk' }] }),
      githubJson: JSON.stringify({
        tag_name: 'v2.1.0',
        draft: false,
        prerelease: false,
        assets: [{ name: 'Lira-v2.1.0.apk', digest: `sha256:${apkHash}` }],
      }),
      binaryPayload: apkPayload,
      psArgs: '-Platform android -DownloadOnly',
    })
    expect(fallbackRes.res.status, fallbackRes.res.stderr).toBe(0)
    expect(fallbackRes.urls).toEqual([
      'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest',
      'https://api.github.com/repos/C1ean-dev/Lira/releases/latest',
      'https://github.com/C1ean-dev/Lira/releases/download/v2.1.0/Lira-v2.1.0.apk',
    ])
    expect(fs.readFileSync(path.join(fallbackRes.outDir, 'Lira-v2.1.0.apk'), 'utf8')).toBe(apkPayload)

    // 3. Rejects tampered binary on SHA-256 mismatch and deletes the file
    const badHashRes = runMockedPs1({
      cacheJson: cacheOk,
      binaryPayload: 'corrupted-installer',
      psArgs: '-Platform windows -DownloadOnly',
    })
    expect(badHashRes.res.status).not.toBe(0)
    expect(badHashRes.res.stderr).toMatch(/SHA-256/i)
    expect(fs.existsSync(path.join(badHashRes.outDir, 'Lira.Setup.2.0.0.exe'))).toBe(false)
  })
})
