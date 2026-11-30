import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'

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

  it('starts test jobs in parallel with prepare while packaging jobs depend on prepare', () => {
    for (const testJobId of ['verify-rnnoise-wasm', 'test-unit-and-browser', 'test-installer-windows']) {
      expect(workflow.jobs[testJobId]?.needs).toBeUndefined()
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

  it('gates lightweight publication behind all jobs, runs pruning separately, and preserves drafts for re-runs', () => {
    const publishJob = workflow.jobs.publish
    expect(publishJob['runs-on']).toBe('ubuntu-latest')
    expect(publishJob.needs).toEqual([
      'prepare',
      'verify-rnnoise-wasm',
      'test-unit-and-browser',
      'test-installer-windows',
      'build-and-release',
      'android',
    ])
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
      expect.arrayContaining(['verify-rnnoise-wasm', 'test-unit-and-browser', 'test-installer-windows']),
    )
  })
})
