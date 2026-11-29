import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const rootDir = path.resolve(__dirname, '..')
const pkgPath = path.join(rootDir, 'package.json')
const SEMVER_RE = /^\d+\.\d+\.\d+$/

export function computeVersionCode(version = '1.1.80') {
  const normalized = String(version || '1.1.80').replace(/^v/i, '').trim()
  const [major = 1, minor = 0, patch = 0] = normalized.split('.').map(part => Number.parseInt(part, 10))
  const safeMajor = Number.isFinite(major) ? major : 1
  const safeMinor = Number.isFinite(minor) ? minor : 0
  const safePatch = Number.isFinite(patch) ? patch : 0
  return (safeMajor * 100000) + (safeMinor * 1000) + safePatch
}

export function buildVersionMetadata(version) {
  const normalized = String(version || '').replace(/^v/i, '').trim()
  if (!SEMVER_RE.test(normalized)) {
    throw new Error(`Invalid semantic version: "${version}" (expected X.Y.Z)`)
  }
  return {
    version: normalized,
    tagName: `v${normalized}`,
    releaseTitle: `Lira - v${normalized}`,
    versionCode: computeVersionCode(normalized),
  }
}

export function calculateNextVersion(currentVersion = '1.1.80', latestGitTag = '') {
  let targetVersion = (currentVersion || '1.1.80').trim()

  if (latestGitTag && latestGitTag.trim()) {
    const latestVer = latestGitTag.replace(/^v/i, '').trim()
    const [pMaj = 0, pMin = 0, pPatch = 0] = targetVersion.split('.').map(Number)
    const [lMaj = 0, lMin = 0, lPatch = 0] = latestVer.split('.').map(Number)

    const isPkgNewer =
      pMaj > lMaj ||
      (pMaj === lMaj && pMin > lMin) ||
      (pMaj === lMaj && pMin === lMin && pPatch > lPatch)

    if (!isPkgNewer) {
      targetVersion = `${lMaj}.${lMin}.${lPatch + 1}`
    }
  }

  return buildVersionMetadata(targetVersion)
}

export function determineNextVersion(targetPkgPath = pkgPath, cwd = rootDir) {
  const pkg = JSON.parse(fs.readFileSync(targetPkgPath, 'utf8'))
  let latestTag = ''

  try {
    const tagsOutput = execSync('git tag -l "v*" --sort=-v:refname', {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()

    latestTag = tagsOutput ? tagsOutput.split(/\r?\n/)[0]?.trim() : ''
  } catch (e) {
    console.warn('[bump-version] Warning reading git tags:', e instanceof Error ? e.message : e)
  }

  return calculateNextVersion(pkg.version, latestTag)
}

export function setPackageVersion(version, targetPkgPath = pkgPath) {
  const metadata = buildVersionMetadata(version)
  const pkg = JSON.parse(fs.readFileSync(targetPkgPath, 'utf8'))
  pkg.version = metadata.version
  fs.writeFileSync(targetPkgPath, JSON.stringify(pkg, null, 2) + '\n')
  return metadata
}

export function parseBumpArgs(argv = []) {
  let printOnly = false
  let setVersion = null

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--print-only') {
      printOnly = true
    } else if (arg === '--set-version') {
      const next = argv[i + 1]
      if (!next || next.startsWith('--')) {
        throw new Error('--set-version requires a version value (e.g. --set-version 1.1.244)')
      }
      setVersion = next
      i += 1
    } else if (arg.startsWith('--set-version=')) {
      setVersion = arg.slice('--set-version='.length)
      if (!setVersion) {
        throw new Error('--set-version requires a version value (e.g. --set-version=1.1.244)')
      }
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  if (printOnly && setVersion !== null) {
    throw new Error('--print-only and --set-version cannot be combined')
  }

  return { printOnly, setVersion }
}

function exportGithubOutputs(metadata) {
  const githubOutput = process.env.GITHUB_OUTPUT
  if (!githubOutput) return
  fs.appendFileSync(
    githubOutput,
    [
      `version=${metadata.version}`,
      `tag_name=${metadata.tagName}`,
      `release_title=${metadata.releaseTitle}`,
      `version_code=${metadata.versionCode}`,
      '',
    ].join('\n'),
  )
  console.log(
    `[bump-version] Exported to GITHUB_OUTPUT: version=${metadata.version}, tag_name=${metadata.tagName}, release_title=${metadata.releaseTitle}, version_code=${metadata.versionCode}`,
  )
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename
if (isMain) {
  const { printOnly, setVersion } = parseBumpArgs(process.argv.slice(2))

  let metadata
  if (setVersion !== null) {
    metadata = setPackageVersion(setVersion)
    console.log(`[bump-version] Set package.json version to: ${metadata.version}`)
  } else if (printOnly) {
    metadata = determineNextVersion()
    console.log(
      `[bump-version] Computed next version (print-only): version=${metadata.version}, tag_name=${metadata.tagName}, release_title=${metadata.releaseTitle}, version_code=${metadata.versionCode}`,
    )
  } else {
    metadata = determineNextVersion()
    setPackageVersion(metadata.version)
    console.log(`[bump-version] Updated package.json version to: ${metadata.version}`)
  }

  exportGithubOutputs(metadata)
}
