import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TEST_FILE_PATTERN = /\.test\.(?:ts|tsx|js|mjs)$/

export const DEFAULT_EXCLUDES = Object.freeze([
  '**/node_modules/**',
  '**/.claude/**',
  '**/dist/**',
])

/**
 * Single source of truth for Vitest suites that exercise Windows-only APIs
 * (PowerShell, NSIS/makensis, Win32 P/Invoke, or Windows GStreamer runtime).
 * In Tier 3 CI, these run in parallel on `windows-latest` while all remaining
 * suites run on `ubuntu-latest`.
 */
export const WINDOWS_ONLY_TEST_FILES = Object.freeze([
  'src/__tests__/media/gstreamerLive.test.ts',
  'src/__tests__/media/gstreamerRuntime.test.ts',
  'src/__tests__/services/incrementalUpdater.test.ts',
  'src/__tests__/services/installerDelta.test.ts',
  'src/__tests__/services/installerIo.test.ts',
  'src/__tests__/services/installerPackageCompile.test.ts',
  'src/__tests__/services/installerRecovery.test.ts',
  'src/__tests__/services/installerRollbackExit.test.ts',
  'src/__tests__/services/installerScript.test.ts',
  'src/__tests__/services/installerSelectiveBackup.test.ts',
  'src/__tests__/services/spotifyBrowser.test.ts',
  'src/__tests__/services/spotifyNativeWindow.test.ts',
  'src/__tests__/services/startupAutoUpdate.test.ts',
  'src/__tests__/services/trayDevelopmentIsolation.test.ts',
  'src/__tests__/services/updateIoHarness.test.ts',
])

export function discoverAllTestFiles(rootDir = root) {
  const testsRoot = path.join(rootDir, 'src', '__tests__')
  const discovered = []

  function visit(currentDir) {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const fullPath = path.join(currentDir, entry.name)
      if (entry.isDirectory()) {
        visit(fullPath)
      } else if (entry.isFile() && TEST_FILE_PATTERN.test(entry.name)) {
        discovered.push(path.relative(rootDir, fullPath).replaceAll('\\', '/'))
      }
    }
  }

  visit(testsRoot)
  discovered.sort()
  return discovered
}

export function selectSuiteFiles(suite, rootDir = root) {
  const windowsSet = new Set(WINDOWS_ONLY_TEST_FILES)
  if (suite === 'windows-installer') {
    return [...WINDOWS_ONLY_TEST_FILES]
  }
  if (suite === 'cross-platform') {
    return discoverAllTestFiles(rootDir).filter(file => !windowsSet.has(file))
  }
  throw new Error(`Unknown CI test suite: "${suite}". Expected "cross-platform" or "windows-installer".`)
}

export function parseCliArgs(argv) {
  let suite = ''
  const extraArgs = []
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--') {
      extraArgs.push(...argv.slice(i + 1))
      break
    }
    if (arg.startsWith('--suite=')) {
      suite = arg.slice('--suite='.length)
    } else if (arg === '--suite') {
      suite = argv[i + 1] || ''
      i += 1
    } else {
      extraArgs.push(arg)
    }
  }
  if (!suite) {
    throw new Error('Missing required --suite flag. Use --suite=cross-platform or --suite=windows-installer.')
  }
  return { suite, extraArgs }
}

export function resolveVitestBin() {
  return path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs')
}

export function buildVitestArgs(suite, extraArgs = [], vitestBin = resolveVitestBin()) {
  if (suite === 'cross-platform') {
    return [
      vitestBin,
      'run',
      'src/__tests__',
      ...DEFAULT_EXCLUDES.flatMap(pattern => ['--exclude', pattern]),
      ...WINDOWS_ONLY_TEST_FILES.flatMap(file => ['--exclude', file]),
      ...extraArgs,
    ]
  }
  if (suite === 'windows-installer') {
    return [
      vitestBin,
      'run',
      ...WINDOWS_ONLY_TEST_FILES,
      ...extraArgs,
    ]
  }
  throw new Error(`Unknown CI test suite: "${suite}". Expected "cross-platform" or "windows-installer".`)
}

export function warmUpWindowsPowerShell({ platform = process.platform, runSync = execFileSync } = {}) {
  if (platform !== 'win32') return false
  const systemRoot = process.env.SystemRoot || 'C:\\Windows'
  const candidate = path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const executable = fs.existsSync(candidate) ? candidate : 'powershell.exe'
  try {
    runSync(
      executable,
      [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        "$ProgressPreference='SilentlyContinue'; ConvertTo-Json @{ok=1} -Compress | Out-Null",
      ],
      { windowsHide: true, stdio: 'ignore', timeout: 30_000 },
    )
    return true
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.warn(`[run-ci-tests] PowerShell warm-up skipped: ${message}`)
    return false
  }
}

export function runCiTests(argv = process.argv.slice(2)) {
  const { suite, extraArgs } = parseCliArgs(argv)
  if (suite === 'windows-installer') {
    // Initialize Windows PowerShell 5.1 ModuleAnalysisCache once sequentially so
    // parallel Vitest workers don't contend on "Preparing modules for first use.".
    warmUpWindowsPowerShell()
  }
  const args = buildVitestArgs(suite, extraArgs)
  return new Promise(resolve => {
    const child = spawn(process.execPath, args, {
      cwd: root,
      env: process.env,
      stdio: 'inherit',
      shell: false,
    })
    child.once('error', error => {
      console.error(`[run-ci-tests] Failed to launch vitest for suite "${suite}": ${error.message}`)
      resolve(1)
    })
    child.once('close', (code, signal) => {
      resolve(code ?? (signal === 'SIGINT' ? 130 : signal === 'SIGTERM' ? 143 : 1))
    })
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runCiTests()
}
