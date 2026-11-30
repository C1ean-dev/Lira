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

    const syncIndex = buildJob.steps.findIndex((step: any) => step.run === 'node scripts/ci-sync-deps.mjs')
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

  it('builds Android APKs on ubuntu-latest with pipefail-safe sdkmanager and temporary keystore cleanup', () => {
    const apkJob = androidWorkflow.jobs['build-apk']
    expect(apkJob['runs-on']).toBe('ubuntu-latest')

    const sdkStep = apkJob.steps.find((step: any) => /sdkmanager/.test(step.run ?? ''))
    expect(sdkStep).toBeTruthy()
    expect(sdkStep.run).toContain('set +o pipefail')
    expect(sdkStep.run).toContain('PIPESTATUS[1]')
    expect(sdkStep.run).toContain('set -o pipefail')

    const restoreStep = apkJob.steps.find((step: any) => /LIRA_KEYSTORE_PATH=/.test(step.run ?? ''))
    expect(restoreStep).toBeTruthy()
    expect(restoreStep.run).toContain('$RUNNER_TEMP/lira-release.jks')
    expect(restoreStep['working-directory']).toBeUndefined()

    const cleanupKeystoreStep = apkJob.steps.find(
      (step: any) => step.if === 'always()' && /rm -f "\$RUNNER_TEMP\/lira-release\.jks"/.test(step.run ?? ''),
    )
    expect(cleanupKeystoreStep).toBeTruthy()

    const gradleStep = apkJob.steps.find((step: any) => /\.\/gradlew :app:assembleRelease/.test(step.run ?? ''))
    expect(gradleStep).toBeTruthy()
    expect(gradleStep.run).not.toContain('--no-daemon')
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
