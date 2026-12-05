import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { describe, expect, it, vi } from 'vitest'
import { findApprovedPrRun } from '../../../scripts/find-release-pr-ci.mjs'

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
    expect(buildJob['runs-on']).toEqual(['self-hosted', 'windows', 'x64'])
    const checkoutStep = buildJob.steps.find((step: any) => step.uses === 'actions/checkout@v4')
    expect(checkoutStep.with?.clean).toBe(false)
    const setupNodeStep = buildJob.steps.find((step: any) => step.uses === 'actions/setup-node@v4')
    expect(setupNodeStep.with?.cache).toBeUndefined()

    const syncIndex = buildJob.steps.findIndex((step: any) => /^npm ci\b/.test(step.run ?? ''))
    const setVerIndex = buildJob.steps.findIndex((step: any) => /node scripts\/bump-version\.js --set-version/.test(step.run ?? ''))
    const buildIndex = buildJob.steps.findIndex((step: any) => step.run === 'npm run build')
    const uploadIndex = buildJob.steps.findIndex((step: any) => /gh release upload\b/.test(step.run ?? ''))
    expect(syncIndex).toBeGreaterThan(-1)
    expect(setVerIndex).toBeGreaterThan(syncIndex)
    expect(buildIndex).toBeGreaterThan(setVerIndex)
    expect(uploadIndex).toBeGreaterThan(buildIndex)
    expect(buildJob.steps[buildIndex].env?.GH_TOKEN).toBeUndefined()

    expect(workflow.jobs.android.uses).toBe('./.github/workflows/android.yml')
    expect(workflow.jobs.android.with?.commit_sha).toBe('${{ github.sha }}')
  })

  it('requires both builds and successful tests before publishing, then prunes separately', () => {
    const publishJob = workflow.jobs.publish
    expect(publishJob['runs-on']).toBe('ubuntu-latest')
    expect(publishJob.needs).toEqual([
      'prepare',
      'check-pr-ci',
      'verify-rnnoise-wasm',
      'test-unit-and-browser',
      'test-installer-windows',
      'build-and-release',
      'android',
    ])
    const publishCondition = publishJob.if.replace(/\s+/g, ' ')
    expect(publishCondition).toContain("!cancelled() && needs.prepare.result == 'success' && needs.build-and-release.result == 'success' && needs.android.result == 'success'")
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
    expect(gradleStep.run).toContain('mktemp -d "$RUNNER_TEMP/')
    expect(gradleStep.run).toContain("trap 'rm -rf -- \"$signing_dir\"' EXIT")
    expect(gradleStep.run).toContain('--no-configuration-cache')
    expect(gradleStep.run).not.toMatch(/app-debug|assembleDebug|GITHUB_ENV/)
    expect(gradleStep.run).toMatch(/apksigner[^\n]* verify --print-certs[\s\S]*ACTUAL_CERT_SHA256[\s\S]*EXPECTED_CERT_SHA256[\s\S]*exit 1[\s\S]*cp /)
    const uploadStep = apkJob.steps.find((step: any) => /gh release upload\b/.test(step.run ?? ''))
    expect(apkJob.steps.indexOf(gradleStep)).toBeLessThan(apkJob.steps.indexOf(uploadStep))
  })

  const fingerprint = 'ab'.repeat(32)
  const otherFingerprint = 'cd'.repeat(32)
  const legacySigner = `Signer #1 certificate SHA-256 digest: ${fingerprint}`
  const v3Signer = `V3.0 Signer: certificate SHA-256 digest: ${fingerprint}`
  const sourceStamp = `Source Stamp Signer certificate SHA-256 digest: ${otherFingerprint}`

  it.each([
    { name: 'a legacy signer', output: legacySigner, publish: true },
    { name: 'a Build Tools 37 v3.0 signer', output: v3Signer, publish: true },
    { name: 'the signer plus a source stamp', output: `${v3Signer}\n${sourceStamp}`, publish: true },
    { name: 'a different signer', output: v3Signer.replace(fingerprint, otherFingerprint), publish: false },
    { name: 'a second signer', output: `${legacySigner}\n${legacySigner.replace('#1', '#2')}`, publish: false },
    { name: 'a duplicate digest', output: `${v3Signer}\n${v3Signer}`, publish: false },
    { name: 'a signer for another Android SDK range', output: `${v3Signer}\nV3.1 Signer: (minSdkVersion=33, maxSdkVersion=2147483647) certificate SHA-256 digest: ${otherFingerprint}`, publish: false },
    { name: 'only a source stamp', output: sourceStamp.replace(otherFingerprint, fingerprint), publish: false },
    { name: 'an invalid digest', output: `${v3Signer} unexpected`, publish: false },
    { name: 'apksigner failure', output: v3Signer, verifyStatus: '1', publish: false },
  ])('gates the APK upload on $name', ({ output, verifyStatus = '0', publish }) => {
    const step = androidWorkflow.jobs['build-apk'].steps.find((entry: any) =>
      entry.name === 'Build and verify signed release APK')
    const apkVerification = step.run.slice(step.run.indexOf('verification='))
    const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-s'], {
      input: `
        apksigner() { printf '%s\\n' "$SIGNER_OUTPUT"; return "$VERIFY_STATUS"; }
        aapt2() { printf '%s\\n' 'com.lira.app.mobile'; }
        cp() { printf '%s\\n' 'APK approved'; }
        apksigner=apksigner
        aapt2=aapt2
        apk=app-release.apk
        TAG_NAME=v1.2.3
        EXPECTED_APPLICATION_ID=com.lira.app.mobile
        ${apkVerification}
      `,
      env: { ...process.env, EXPECTED_CERT_SHA256: fingerprint, SIGNER_OUTPUT: output, VERIFY_STATUS: verifyStatus },
      encoding: 'utf8',
    })

    expect(result.error).toBeUndefined()
    expect(result.status, result.stderr).toBe(publish ? 0 : 1)
    expect(result.stdout.includes('APK approved')).toBe(publish)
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
