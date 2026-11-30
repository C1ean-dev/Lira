import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const rootDir = path.resolve(__dirname, '..')
const require = createRequire(import.meta.url)

function findBrowserCacheRoot(executablePath) {
  if (!executablePath) return null
  let current = path.dirname(executablePath)
  for (let depth = 0; depth < 6; depth += 1) {
    const base = path.basename(current)
    if (/^chromium-\d+$/i.test(base)) {
      return path.dirname(current)
    }
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }
  return null
}

function findHeadlessShellBinary(dir) {
  if (!dir || !fs.existsSync(dir)) return null
  const queue = [{ current: dir, depth: 0 }]
  while (queue.length > 0) {
    const { current, depth } = queue.shift()
    let entries
    try {
      entries = fs.readdirSync(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name)
      if (entry.isFile() && /^(chrome-)?headless[_-]shell(\.exe)?$/i.test(entry.name)) {
        return fullPath
      }
      if (entry.isDirectory() && depth < 3) {
        queue.push({ current: fullPath, depth: depth + 1 })
      }
    }
  }
  return null
}

function getHeadlessShellRevision() {
  try {
    const browsersJsonPath = require.resolve('playwright-core/browsers.json')
    const data = JSON.parse(fs.readFileSync(browsersJsonPath, 'utf8'))
    const entry = Array.isArray(data?.browsers)
      ? data.browsers.find(browser => browser?.name === 'chromium-headless-shell')
      : null
    return entry?.revision || null
  } catch {
    return null
  }
}

function resolveChromiumStatus(chromium) {
  const executablePath = chromium.executablePath()
  const hasChromium = Boolean(executablePath) && fs.existsSync(executablePath)
  const headlessRevision = getHeadlessShellRevision()

  if (!headlessRevision) {
    return { executablePath, hasChromium, headlessShellPath: null, hasHeadlessShell: true }
  }

  const cacheRoot = findBrowserCacheRoot(executablePath)
  const headlessDir = cacheRoot
    ? path.join(cacheRoot, `chromium_headless_shell-${headlessRevision}`)
    : null
  const headlessShellPath = findHeadlessShellBinary(headlessDir)
  return {
    executablePath,
    hasChromium,
    headlessShellPath,
    hasHeadlessShell: Boolean(headlessShellPath),
  }
}

function hasMissingSharedLibsOnLinux(binaryPaths) {
  if (process.platform !== 'linux') return false
  for (const binPath of binaryPaths) {
    if (!binPath || !fs.existsSync(binPath)) continue
    const check = spawnSync('ldd', [binPath], { encoding: 'utf8' })
    if (check.error) continue
    if (/not found/i.test(check.stdout || '')) {
      return true
    }
  }
  return false
}

function runPlaywrightCli(args) {
  const cliPath = path.join(rootDir, 'node_modules', 'playwright', 'cli.js')
  const result = spawnSync(process.execPath, [cliPath, ...args], {
    cwd: rootDir,
    env: process.env,
    stdio: 'inherit',
  })
  if (result.error) {
    throw result.error
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

export async function ensurePlaywrightChromium() {
  const { chromium } = await import('playwright')
  let status = resolveChromiumStatus(chromium)

  if (!status.hasChromium || !status.hasHeadlessShell) {
    console.log(
      `[playwright] Installing Chromium (chromium=${status.hasChromium}, headlessShell=${status.hasHeadlessShell})...`,
    )
    runPlaywrightCli(['install', 'chromium'])
    status = resolveChromiumStatus(chromium)
  } else {
    console.log(`[playwright] Chromium already present at ${status.executablePath}; skipping download.`)
  }

  if (hasMissingSharedLibsOnLinux([status.executablePath, status.headlessShellPath])) {
    console.log('[playwright] Missing Linux shared libraries detected; running playwright install-deps chromium...')
    runPlaywrightCli(['install-deps', 'chromium'])
  }

  return status
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename
if (isMain) {
  await ensurePlaywrightChromium()
}
