import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const rootDir = path.resolve(__dirname, '..')
const defaultLockfilePath = path.join(rootDir, 'package-lock.json')
const defaultStampPath = path.join(rootDir, '.scratch', 'build-cache', 'npm-lock.sha256')
const defaultNodeModulesDir = path.join(rootDir, 'node_modules')

export function computeDepsStamp(lockfilePath = defaultLockfilePath) {
  if (!fs.existsSync(lockfilePath)) {
    throw new Error(`Lockfile not found at ${lockfilePath}`)
  }
  const hash = crypto.createHash('sha256')
  hash.update(fs.readFileSync(lockfilePath))
  hash.update(`\nnode=${process.version}\nplatform=${process.platform}\narch=${process.arch}\n`)
  return hash.digest('hex')
}

export function hasReusableNodeModules(nodeModulesDir = defaultNodeModulesDir) {
  return (
    fs.existsSync(nodeModulesDir) &&
    fs.existsSync(path.join(nodeModulesDir, '.package-lock.json'))
  )
}

export function syncDependencies({
  cwd = rootDir,
  lockfilePath = defaultLockfilePath,
  stampPath = defaultStampPath,
  nodeModulesDir = defaultNodeModulesDir,
} = {}) {
  const expectedStamp = computeDepsStamp(lockfilePath)
  const existingStamp = fs.existsSync(stampPath)
    ? fs.readFileSync(stampPath, 'utf8').trim()
    : ''

  if (existingStamp === expectedStamp && hasReusableNodeModules(nodeModulesDir)) {
    console.log(`[ci-sync-deps] Lockfile stamp matched (${expectedStamp.slice(0, 12)}); skipping npm ci.`)
    return { skipped: true, stamp: expectedStamp }
  }

  console.log(
    `[ci-sync-deps] Syncing dependencies via npm ci (stampMatch=${existingStamp === expectedStamp}, nodeModulesReady=${hasReusableNodeModules(nodeModulesDir)})...`,
  )

  if (fs.existsSync(stampPath)) {
    fs.rmSync(stampPath, { force: true })
  }

  const npmArgs = ['ci', '--prefer-offline', '--no-audit', '--no-fund']
  const env = {
    ...process.env,
    ONNXRUNTIME_NODE_INSTALL_CUDA: process.env.ONNXRUNTIME_NODE_INSTALL_CUDA || 'skip',
  }

  const result = process.platform === 'win32'
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm', ...npmArgs], {
      cwd,
      env,
      stdio: 'inherit',
    })
    : spawnSync('npm', npmArgs, {
      cwd,
      env,
      stdio: 'inherit',
    })

  if (result.error) {
    throw result.error
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }

  fs.mkdirSync(path.dirname(stampPath), { recursive: true })
  fs.writeFileSync(stampPath, `${expectedStamp}\n`, 'utf8')
  console.log(`[ci-sync-deps] Updated lockfile stamp (${expectedStamp.slice(0, 12)}).`)
  return { skipped: false, stamp: expectedStamp }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename
if (isMain) {
  syncDependencies()
}
