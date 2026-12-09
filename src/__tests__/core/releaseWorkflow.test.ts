import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { load } from 'js-yaml'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { findApprovedPrRun } from '../../../scripts/find-release-pr-ci.mjs'
import { findReleaseNotes } from '../../../scripts/find-release-notes.mjs'

const testJobIds = ['verify-rnnoise-wasm', 'test-unit-and-browser', 'test-installer-windows']

describe('release publication', () => {
  const workflow = load(readFileSync('.github/workflows/release.yml', 'utf8')) as any
  const androidWorkflow = load(readFileSync('.github/workflows/android.yml', 'utf8')) as any
  const ciWorkflow = load(readFileSync('.github/workflows/ci.yml', 'utf8')) as any

  it('serializes release tag allocation via concurrency and prepares a draft release at github.sha', () => {
    // Manual runs on other refs also share the same release tag namespace.
    expect(workflow.concurrency?.group).toBe('lira-release-publication')
    expect(workflow.concurrency?.['cancel-in-progress']).toBe(false)

    const prepareJob = workflow.jobs.prepare
    expect(prepareJob['runs-on']).toBe('ubuntu-latest')
    const tagStep = prepareJob.steps.find((step: any) => step.id === 'tag')
    expect(tagStep.run).toMatch(/git fetch origin --tags[\s\S]*node scripts\/bump-version\.js --print-only/)

    const draftStep = prepareJob.steps.find((step: any) => /gh release create\b/.test(step.run ?? ''))
    expect(draftStep).toBeTruthy()
    expect(draftStep.run).toContain('--draft')
    expect(draftStep.run).toContain('--target "${{ github.sha }}"')
  })

  it('creates a draft with custom notes when supplied and generates notes otherwise', () => {
    const prepare = workflow.jobs.prepare
    const draft = prepare.steps.find((step: any) => /gh release create\b/.test(step.run ?? ''))
    expect(prepare.permissions['pull-requests']).toBe('read')
    expect(draft.run).toContain('node scripts/find-release-notes.mjs > "$notes_file"')
    expect(draft.run).toContain('notes_args=(--generate-notes)')
    expect(draft.run).toContain('notes_args=(--notes-file "$notes_file")')
    expect(draft.run).toContain('"${notes_args[@]}"')
  })

  it('uses only the explicit release note from the PR merged at this commit', async () => {
    const repository = 'C1ean-dev/Lira'
    const sha = 'merge-commit'
    const pull = {
      merged_at: '2026-12-09T12:00:00Z',
      merge_commit_sha: sha,
      base: { ref: 'main', repo: { full_name: repository } },
      body: '## O que mudou nesta versão\r\n\r\natualizaçao no perfil \r\n\r\n## Testes\r\nTestes locais passaram.',
    }
    const get = vi.fn().mockResolvedValue([
      { ...pull, merge_commit_sha: 'another-commit', body: '## O que mudou nesta versão\nOutro PR' },
      pull,
    ])
    await expect(findReleaseNotes({ repository, sha, get })).resolves.toBe('atualizaçao no perfil')
    expect(get).toHaveBeenCalledWith(`/repos/${repository}/commits/${sha}/pulls`)
  })

  it.each(['Resumo sem nota de versão', '## O que mudou nesta versão\n\n## Testes\nOK'])(
    'keeps automatic notes when a merged PR has no explicit notes (%s)',
    async (body) => {
      const repository = 'C1ean-dev/Lira'
      const sha = 'merge-commit'
      const get = vi.fn().mockResolvedValue([{
        merged_at: '2026-12-09T12:00:00Z',
        merge_commit_sha: sha,
        base: { ref: 'main', repo: { full_name: repository } },
        body,
      }])
      await expect(findReleaseNotes({ repository, sha, get })).resolves.toBeNull()
    },
  )

  it('checks PR CI in parallel with preparation and runs the three suites as a fallback', () => {
    const checkJob = workflow.jobs['check-pr-ci']
    expect(checkJob.needs).toBeUndefined()
    expect(checkJob.if).toBe("github.ref == 'refs/heads/main'")
    expect(checkJob.permissions).toEqual({ actions: 'read', contents: 'read', 'pull-requests': 'read' })
    expect(checkJob.outputs.reuse).toBe('${{ steps.pr-ci.outputs.reuse }}')
    for (const testJobId of testJobIds) {
      expect(workflow.jobs[testJobId]?.needs).toBe('check-pr-ci')
      expect(workflow.jobs[testJobId]?.if).toBe("${{ !cancelled() && (needs.check-pr-ci.result != 'success' || needs.check-pr-ci.outputs.reuse != 'true') }}")
    }
    for (const buildJobId of ['build-and-release', 'android']) {
      expect(workflow.jobs[buildJobId]?.needs).toBe('prepare')
    }

    const unitSteps = workflow.jobs['test-unit-and-browser'].steps
    const unitIndex = unitSteps.findIndex((step: any) => step.run === 'npm run test:unit:ci')
    const playwrightIndex = unitSteps.findIndex((step: any) => step.run === 'node scripts/ensure-playwright-chromium.mjs')
    const browserIndex = unitSteps.findIndex((step: any) => step.run === 'npm run test:core:browser')
    expect(unitIndex).toBeGreaterThan(-1)
    expect(playwrightIndex).toBeGreaterThan(unitIndex)
    expect(browserIndex).toBeGreaterThan(playwrightIndex)

    const winTestSteps = workflow.jobs['test-installer-windows'].steps
    expect(winTestSteps.some((step: any) => step.run === 'npm run test:installer:win')).toBe(true)

    const buildJob = workflow.jobs['build-and-release']
    expect(buildJob['runs-on']).toBe('windows-latest')
    const checkoutStep = buildJob.steps.find((step: any) => step.uses === 'actions/checkout@v4')
    expect(checkoutStep.with?.clean).toBeUndefined()
    const setupNodeStep = buildJob.steps.find((step: any) => step.uses === 'actions/setup-node@v4')
    expect(setupNodeStep.with?.cache).toBe('npm')

    const syncIndex = buildJob.steps.findIndex((step: any) => /^npm ci\b/.test(step.run ?? ''))
    const setVerIndex = buildJob.steps.findIndex((step: any) => /node scripts\/bump-version\.js --set-version/.test(step.run ?? ''))
    const buildIndex = buildJob.steps.findIndex((step: any) => /^[ \t]*npm run build[ \t]*$/m.test(step.run ?? ''))
    const uploadIndex = buildJob.steps.findIndex((step: any) => /gh release upload\b/.test(step.run ?? ''))
    expect(syncIndex).toBeGreaterThan(-1)
    expect(setVerIndex).toBeGreaterThan(syncIndex)
    expect(buildIndex).toBeGreaterThan(setVerIndex)
    expect(uploadIndex).toBeGreaterThan(buildIndex)
    expect(buildJob.steps[buildIndex].env?.GH_TOKEN).toBeUndefined()

    expect(workflow.jobs.android.uses).toBe('./.github/workflows/android.yml')
    expect(workflow.jobs.android.with?.commit_sha).toBe('${{ github.sha }}')
  })

  it('signs Windows metadata from the current build on a separate runner before uploading it', () => {
    const buildJob = workflow.jobs['build-and-release']
    const packageStep = buildJob.steps.find((step: any) => step.id === 'package')
    expect(packageStep.run).toMatch(/windows-update-signing\.mjs check-keys[\s\S]*exit \$LASTEXITCODE[\s\S]*npm run build/)
    expect(buildJob.outputs.update_public_keys).toBe('${{ steps.package.outputs.update_public_keys }}')
    const prepareIndex = buildJob.steps.findIndex((step: any) => /windows-update-signing\.mjs prepare\b/.test(step.run ?? ''))
    const artifactIndex = buildJob.steps.findIndex((step: any) => step.uses === 'actions/upload-artifact@v4')
    expect(prepareIndex).toBeGreaterThan(buildJob.steps.indexOf(packageStep))
    expect(artifactIndex).toBeGreaterThan(prepareIndex)
    const artifact = buildJob.steps[artifactIndex].with
    expect(artifact.path).toBe('release/windows-update-metadata.json')
    expect(JSON.stringify(buildJob)).not.toContain('LIRA_WINDOWS_UPDATE_PRIVATE_KEY')

    const signingJob = workflow.jobs['sign-windows-update']
    expect(signingJob.if).toBe("github.ref == 'refs/heads/main'")
    expect(signingJob.needs).toEqual(['prepare', 'build-and-release'])
    expect(signingJob['runs-on']).toBe('ubuntu-latest')
    expect(signingJob.environment).toBe('windows-update-signing')
    const downloadIndex = signingJob.steps.findIndex((step: any) => step.uses === 'actions/download-artifact@v4')
    const signIndex = signingJob.steps.findIndex((step: any) => /windows-update-signing\.mjs sign\b/.test(step.run ?? ''))
    const uploadIndex = signingJob.steps.findIndex((step: any) => /gh release upload\b.*lira-win-x64-release\.json/.test(step.run ?? ''))
    expect(downloadIndex).toBeGreaterThan(-1)
    expect(signingJob.steps[downloadIndex].with.name).toBe(artifact.name)
    expect(signIndex).toBeGreaterThan(downloadIndex)
    expect(signingJob.steps[signIndex].env).toMatchObject({
      LIRA_WINDOWS_UPDATE_PUBLIC_KEYS: '${{ needs.build-and-release.outputs.update_public_keys }}',
      LIRA_WINDOWS_UPDATE_PRIVATE_KEY: '${{ secrets.LIRA_WINDOWS_UPDATE_PRIVATE_KEY }}',
    })
    expect(uploadIndex).toBeGreaterThan(signIndex)
  })

  it('requires both builds, Windows signing and successful tests before publishing, then prunes separately', () => {
    const publishJob = workflow.jobs.publish
    expect(publishJob['runs-on']).toBe('ubuntu-latest')
    expect(publishJob.needs).toEqual([
      'prepare',
      'check-pr-ci',
      'verify-rnnoise-wasm',
      'test-unit-and-browser',
      'test-installer-windows',
      'build-and-release',
      'sign-windows-update',
      'android',
    ])
    const publishCondition = publishJob.if.replace(/\s+/g, ' ')
    expect(publishCondition).toContain("!cancelled() && needs.prepare.result == 'success' && needs.build-and-release.result == 'success' && needs.sign-windows-update.result == 'success' && needs.android.result == 'success'")
    expect(publishCondition).toContain("((needs.check-pr-ci.result == 'success' && needs.check-pr-ci.outputs.reuse == 'true') || (needs.verify-rnnoise-wasm.result == 'success' && needs.test-unit-and-browser.result == 'success' && needs.test-installer-windows.result == 'success'))")
    expect(publishJob.steps).toHaveLength(1)
    expect(publishJob.steps[0].env?.GH_REPO).toBe('${{ github.repository }}')
    expect(publishJob.steps[0].run).toMatch(/gh release edit "\$TAG_NAME" -R "\$GH_REPO" --draft=false --latest/)

    const pruneJob = workflow.jobs['prune-releases']
    expect(pruneJob['runs-on']).toBe('ubuntu-latest')
    expect(pruneJob.needs).toEqual(['prepare', 'publish'])
    expect(pruneJob.steps.some((step: any) => step.run === 'node scripts/prune-releases.mjs')).toBe(true)

    // Keep drafts intact on test failures so "Re-run failed jobs" can publish uploaded assets.
    expect(workflow.jobs['cleanup-draft']).toBeUndefined()
  })

  it('builds Android APKs on ubuntu-latest with pipefail-safe sdkmanager', () => {
    const apkJob = androidWorkflow.jobs['build-apk']
    expect(apkJob['runs-on']).toBe('ubuntu-latest')

    const sdkStep = apkJob.steps.find((step: any) => /sdkmanager/.test(step.run ?? ''))
    expect(sdkStep).toBeTruthy()
    expect(sdkStep.run).toContain('set +o pipefail')
    expect(sdkStep.run).toContain('PIPESTATUS[1]')
    expect(sdkStep.run).toContain('set -o pipefail')

    const gradleStep = apkJob.steps.find((step: any) => /\.\/gradlew :app:assembleRelease/.test(step.run ?? ''))
    expect(gradleStep).toBeTruthy()
    expect(gradleStep.run).not.toContain('--no-daemon')
  })

  it('keeps Android signing keystores out of the checkout and Git index', () => {
    const tracked = execFileSync('git', ['ls-files', '-z', '--', 'android'], { encoding: 'utf8' })
    expect(tracked.split('\0').filter(file => /\.(?:jks|keystore|p12|pfx)$/i.test(file))).toEqual([])

    const localKeystores = ['.jks', '.keystore', '.p12', '.pfx'].map(ext => `android/app/local-signing${ext}`)
    const ignored = execFileSync('git', ['check-ignore', '--no-index', '--', ...localKeystores], { encoding: 'utf8' })
    expect(ignored.trim().split(/\r?\n/)).toEqual(localKeystores)
  })

  it('reads release credentials only from explicit Gradle environment variables and isolates debug signing', () => {
    const gradle = readFileSync('android/app/build.gradle', 'utf8')
    const signing = gradle.slice(gradle.indexOf('def keystorePath'), gradle.indexOf('repositories {'))
    for (const variable of ['LIRA_KEYSTORE_PATH', 'LIRA_STORE_PASSWORD', 'LIRA_KEY_ALIAS', 'LIRA_KEY_PASSWORD']) {
      const environmentLine = signing.split(/\r?\n/).find(line => line.includes(`environmentVariable("${variable}")`))
      expect(Boolean(environmentLine)).toBe(true)
      expect(Boolean(environmentLine?.includes('?:'))).toBe(false)
    }
    expect(signing.includes('lira-release.jks')).toBe(false)
    expect(signing.includes('debug {')).toBe(false)
  })

  it('installs the rotated Android app under an identity separate from the legacy app', () => {
    const newId = 'com.lira.app.mobile'
    const gradle = readFileSync('android/app/build.gradle', 'utf8')
    const capacitor = readFileSync('capacitor.config.ts', 'utf8')
    const strings = readFileSync('android/app/src/main/res/values/strings.xml', 'utf8')
    expect(gradle).toContain(`applicationId "${newId}"`)
    expect(capacitor).toContain(`appId: '${newId}'`)
    expect(strings).toContain(`<string name="package_name">${newId}</string>`)
    expect(strings).toContain(`<string name="custom_url_scheme">${newId}</string>`)
  })

  it('rejects APKs using the legacy application ID before copying the release asset', () => {
    const steps = androidWorkflow.jobs['build-apk'].steps
    const gradleStep = steps.find((step: any) => /\.\/gradlew :app:assembleRelease/.test(step.run ?? ''))
    expect(gradleStep.env.EXPECTED_APPLICATION_ID).toBe('com.lira.app.mobile')
    expect(gradleStep.run).toMatch(/aapt2[^\n]* dump packagename[\s\S]*ACTUAL_APPLICATION_ID[\s\S]*EXPECTED_APPLICATION_ID[\s\S]*exit 1[\s\S]*cp /)
  })

  it('publishes only a release APK verified against the expected signing certificate', () => {
    const apkJob = androidWorkflow.jobs['build-apk']
    expect(apkJob.environment).toBe('android-release')
    const tagStep = apkJob.steps.find((step: any) => step.id === 'tag')
    expect(tagStep.run).toMatch(/git checkout --detach[\s\S]*git ls-files --error-unmatch -- android\/app\/lira-release\.jks[\s\S]*exit 1/)
    const gradleStep = apkJob.steps.find((step: any) => /\.\/gradlew :app:assembleRelease/.test(step.run ?? ''))
    expect(gradleStep.env).toMatchObject({
      KEYSTORE_BASE64: '${{ secrets.ANDROID_RELEASE_KEYSTORE_BASE64 }}',
      LIRA_STORE_PASSWORD: '${{ secrets.ANDROID_RELEASE_STORE_PASSWORD }}',
      LIRA_KEY_ALIAS: '${{ secrets.ANDROID_RELEASE_KEY_ALIAS }}',
      LIRA_KEY_PASSWORD: '${{ secrets.ANDROID_RELEASE_KEY_PASSWORD }}',
      EXPECTED_CERT_SHA256: '${{ vars.ANDROID_RELEASE_CERT_SHA256 }}',
    })
    expect(gradleStep.run).toMatch(/for name in KEYSTORE_BASE64 LIRA_STORE_PASSWORD LIRA_KEY_ALIAS LIRA_KEY_PASSWORD EXPECTED_CERT_SHA256; do[\s\S]*exit 1[\s\S]*base64 --decode/)
    expect(gradleStep.run).toMatch(/base64 --decode > "\$LIRA_KEYSTORE_PATH"[\s\S]*unset KEYSTORE_BASE64[\s\S]*java \.\.\/scripts\/VerifyAndroidKeystore\.java "\$LIRA_KEYSTORE_PATH" "\$EXPECTED_CERT_SHA256"[\s\S]*\.\/gradlew :app:assembleRelease/)
    expect(gradleStep.run).toContain('mktemp -d "$RUNNER_TEMP/')
    expect(gradleStep.run).toContain("trap 'rm -rf -- \"$signing_dir\"' EXIT")
    expect(gradleStep.run).toContain('--no-configuration-cache')
    expect(gradleStep.run).not.toMatch(/app-debug|assembleDebug|GITHUB_ENV/)
    expect(apkJob.env.ANDROID_VERIFY_BUILD_TOOLS).toBe('37.0.0')
    const sdkStep = apkJob.steps.find((step: any) => step.name === 'Configure Java and Android SDK')
    expect(sdkStep.run).toContain('"build-tools;$ANDROID_VERIFY_BUILD_TOOLS"')
    expect(gradleStep.run).toContain('verify_tools="$ANDROID_HOME/build-tools/$ANDROID_VERIFY_BUILD_TOOLS"')
    expect(gradleStep.run).toMatch(/java -cp "\$verify_tools\/lib\/apksigner\.jar" \.\.\/scripts\/VerifyAndroidApk\.java "\$apk" "\$EXPECTED_CERT_SHA256"[\s\S]*aapt2[\s\S]*cp /)
    const uploadStep = apkJob.steps.find((step: any) => /gh release upload\b/.test(step.run ?? ''))
    expect(apkJob.steps.indexOf(gradleStep)).toBeLessThan(apkJob.steps.indexOf(uploadStep))
  })

  it('runs PR validation checks in ci.yml with cancel-in-progress concurrency', () => {
    expect(ciWorkflow.on?.pull_request?.branches).toContain('main')
    expect(ciWorkflow.concurrency?.['cancel-in-progress']).toBe(true)
    expect(Object.keys(ciWorkflow.jobs)).toEqual(
      expect.arrayContaining(testJobIds),
    )
    const steps = ciWorkflow.jobs['test-unit-and-browser'].steps
    const checkout = steps.findIndex((step: any) => step.uses === 'actions/checkout@v4')
    const record = steps.findIndex((step: any) => step.id === 'tested-tree')
    const browser = steps.findIndex((step: any) => step.run === 'npm run test:core:browser')
    const upload = steps.findIndex((step: any) => step.uses === 'actions/upload-artifact@v4')
    expect(record).toBeGreaterThan(checkout)
    expect(record).toBeLessThan(browser)
    expect(upload).toBeGreaterThan(browser)
    expect(steps[record].run).toContain("git rev-parse 'HEAD^{tree}'")
    expect(steps[upload].with.name).toBe('lira-pr-ci-${{ github.event.pull_request.number }}-${{ github.run_attempt }}-${{ steps.tested-tree.outputs.sha }}')
  })
})

describe('matching a completed PR run to the release content', () => {
  const repository = 'owner/lira'
  const sha = 'a'.repeat(40)
  const head = 'b'.repeat(40)
  const tree = 'c'.repeat(40)
  const root = `/repos/${repository}`
  const pull = { number: 247, merge_commit_sha: sha, merged_at: '2026-11-30T12:00:00Z',
    head: { sha: head }, base: { ref: 'main', repo: { full_name: repository } } }
  const run = { id: 71, run_number: 7, run_attempt: 2, event: 'pull_request', head_sha: head,
    status: 'completed', conclusion: 'success', pull_requests: [{ number: pull.number }] }
  const artifact = { name: `lira-pr-ci-${pull.number}-2-${tree}`, expired: false }
  const jobs = ['Verify RNNoise Rust WASM', 'Unit and Core Browser Tests', 'Windows Installer Tests']
    .map(name => ({ name, status: 'completed', conclusion: 'success' }))

  function gitHub({ pulls = [pull], runs = [run], artifacts = [artifact], completedJobs = jobs } = {}) {
    return vi.fn(async (route: string) => {
      switch (route) {
        case `${root}/commits/${sha}/pulls`: return pulls
        case `${root}/actions/workflows/ci.yml/runs?event=pull_request&head_sha=${head}`: return { workflow_runs: runs }
        case `${root}/actions/runs/71/artifacts?name=${artifact.name}`: return { artifacts }
        case `${root}/actions/runs/71/attempts/2/jobs`: return { jobs: completedJobs }
        default: throw new Error(`Unexpected API request: ${route}`)
      }
    })
  }

  it('reuses all three successful checks for the same tree, even with a different PR head SHA', async () => {
    const get = gitHub()
    await expect(findApprovedPrRun({ repository, sha, tree, get })).resolves.toEqual({ pull: 247, run: 71, attempt: 2 })
  })

  it.each([
    ['no merged PR matches the release commit', { pulls: [{ ...pull, merge_commit_sha: head }] }],
    ['the CI belongs to a different PR', { runs: [{ ...run, pull_requests: [{ number: 248 }] }] }],
    ['the latest CI failed', { runs: [run, { ...run, run_number: 8, conclusion: 'failure' }] }],
    ['the Git tree differs', { artifacts: [{ ...artifact, name: `lira-pr-ci-${pull.number}-2-${head}` }] }],
    ['the evidence came from an older attempt', { artifacts: [{ ...artifact, name: `lira-pr-ci-${pull.number}-1-${tree}` }] }],
    ['the evidence expired', { artifacts: [{ ...artifact, expired: true }] }],
    ['a required job was skipped', { completedJobs: [jobs[0], jobs[1], { ...jobs[2], conclusion: 'skipped' }] }],
  ] satisfies [string, Parameters<typeof gitHub>[0]][])('requires the release suites when %s', async (_reason, response) => {
    await expect(findApprovedPrRun({ repository, sha, tree, get: gitHub(response) })).resolves.toBeNull()
  })
})

function hasTool(command: string, args: string[]): boolean {
  const probe = spawnSync(command, args, { stdio: 'ignore' })
  return !probe.error && probe.status === 0
}

const hasJdk = hasTool('java', ['-version']) && hasTool('keytool', ['-help'])

describe.skipIf(!hasJdk)('Android keystore integrity verification', () => {
  const verifier = path.resolve('scripts/VerifyAndroidKeystore.java')
  const storePassword = 'test-store-password'
  const keyPassword = 'test-key-password'
  const temporaryRoot = path.resolve(tmpdir())
  let directory = ''
  let p12Path = ''
  let jksPath = ''
  let certOnlyJksPath = ''
  let fingerprint = ''
  let otherFingerprint = ''

  const runKeytool = (args: string[]) => execFileSync('keytool', args, { cwd: directory, stdio: 'pipe' })
  const verify = (
    keystorePath: string,
    expectedFingerprint = fingerprint,
    overrides: Partial<Record<'LIRA_STORE_PASSWORD' | 'LIRA_KEY_ALIAS' | 'LIRA_KEY_PASSWORD', string>> = {},
  ) => {
    const result = spawnSync('java', [verifier, keystorePath, expectedFingerprint], {
      cwd: directory,
      encoding: 'utf8',
      env: {
        ...process.env,
        LIRA_STORE_PASSWORD: storePassword,
        LIRA_KEY_ALIAS: 'release',
        LIRA_KEY_PASSWORD: storePassword,
        ...overrides,
      },
    })
    expect(result.error).toBeUndefined()
    return result
  }

  beforeAll(() => {
    directory = mkdtempSync(path.join(temporaryRoot, 'lira-keystore-test-'))
    p12Path = path.join(directory, 'fixture.p12')
    jksPath = path.join(directory, 'fixture.jks')
    certOnlyJksPath = path.join(directory, 'cert-only.jks')

    for (const alias of ['release', 'other']) {
      runKeytool([
        '-genkeypair', '-keyalg', 'RSA', '-keysize', '2048',
        '-alias', alias, '-keystore', p12Path, '-storetype', 'PKCS12',
        '-storepass', storePassword, '-dname', `CN=Lira Keystore Test ${alias}`,
      ])
    }
    runKeytool([
      '-genkeypair', '-keyalg', 'RSA', '-keysize', '2048',
      '-alias', 'release', '-keystore', jksPath, '-storetype', 'JKS',
      '-storepass', storePassword, '-keypass', keyPassword,
      '-dname', 'CN=Lira JKS Test',
    ])

    const releaseCert = runKeytool(['-exportcert', '-alias', 'release', '-keystore', p12Path, '-storepass', storePassword])
    const otherCert = runKeytool(['-exportcert', '-alias', 'other', '-keystore', p12Path, '-storepass', storePassword])
    const jksCert = runKeytool(['-exportcert', '-alias', 'release', '-keystore', jksPath, '-storepass', storePassword])
    fingerprint = createHash('sha256').update(releaseCert).digest('hex')
    otherFingerprint = createHash('sha256').update(otherCert).digest('hex')

    const certFile = path.join(directory, 'release.cer')
    writeFileSync(certFile, releaseCert)
    runKeytool([
      '-importcert', '-noprompt', '-alias', 'release', '-file', certFile,
      '-keystore', certOnlyJksPath, '-storetype', 'JKS', '-storepass', storePassword,
    ])
    // Ensure JKS fixture has a distinct fingerprint saved if needed for assertion.
    writeFileSync(path.join(directory, 'jks.sha256'), createHash('sha256').update(jksCert).digest('hex'))
  })

  afterAll(() => {
    if (directory) {
      expect(path.dirname(directory)).toBe(temporaryRoot)
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it('accepts a valid PKCS12 keystore matching the alias and expected certificate SHA-256', () => {
    const result = verify(p12Path, fingerprint.toUpperCase())
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain(`Verified Android keystore signing certificate SHA-256: ${fingerprint}`)
  })

  it('accepts a valid JKS keystore with separate store and key passwords', () => {
    const jksSha256 = readFileSync(path.join(directory, 'jks.sha256'), 'utf8').trim()
    const result = verify(jksPath, jksSha256, { LIRA_KEY_PASSWORD: keyPassword })
    expect(result.status, result.stderr).toBe(0)
  })

  it('rejects a corrupted or empty keystore file before running Gradle', () => {
    const corruptPath = path.join(directory, 'corrupt.jks')
    writeFileSync(corruptPath, 'not-a-valid-keystore')
    const emptyPath = path.join(directory, 'empty.jks')
    writeFileSync(emptyPath, '')

    const corruptResult = verify(corruptPath)
    expect(corruptResult.status).not.toBe(0)
    expect(corruptResult.stderr).toContain('Keystore integrity verification failed')

    const emptyResult = verify(emptyPath)
    expect(emptyResult.status).not.toBe(0)
    expect(emptyResult.stderr).toContain('Keystore file is missing, unreadable, or empty')
  })

  it('rejects a keystore when LIRA_STORE_PASSWORD is wrong', () => {
    const result = verify(p12Path, fingerprint, { LIRA_STORE_PASSWORD: 'wrong-store-password' })
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('Keystore integrity verification failed')
  })

  it('rejects a keystore when LIRA_KEY_ALIAS does not exist', () => {
    const result = verify(p12Path, fingerprint, { LIRA_KEY_ALIAS: 'missing-alias' })
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('expected LIRA_KEY_ALIAS')
  })

  it('rejects a keystore alias that only holds a certificate without a private key', () => {
    const result = verify(certOnlyJksPath, fingerprint)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('expected LIRA_KEY_ALIAS')
  })

  it('rejects a keystore when LIRA_KEY_PASSWORD cannot unlock the private key', () => {
    const jksSha256 = readFileSync(path.join(directory, 'jks.sha256'), 'utf8').trim()
    const result = verify(jksPath, jksSha256, { LIRA_KEY_PASSWORD: 'wrong-key-password' })
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('Keystore private key verification failed')
  })

  it('rejects a valid keystore whose certificate SHA-256 differs from EXPECTED_CERT_SHA256', () => {
    const result = verify(p12Path, otherFingerprint)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('Keystore signing certificate mismatch')
  })
})
