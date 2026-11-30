import { existsSync, readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'

describe('realtime regression tests in CI and locally', () => {
  it('gates release publication on unit and core browser regression checks without a duplicate core-realtime workflow', () => {
    expect(existsSync('.github/workflows/core-realtime.yml')).toBe(false)
    const workflow = load(readFileSync('.github/workflows/release.yml', 'utf8')) as any
    const steps = workflow.jobs['test-unit-and-browser'].steps as Array<{ run?: string }>
    expect(steps.some(step => step.run === 'npm run test:unit:ci')).toBe(true)
    expect(steps.some(step => step.run === 'node scripts/ensure-playwright-chromium.mjs')).toBe(true)
    expect(steps.some(step => step.run === 'npm run test:core:browser')).toBe(true)
    expect(workflow.jobs.publish.needs).toContain('test-unit-and-browser')

    const ciWorkflow = load(readFileSync('.github/workflows/ci.yml', 'utf8')) as any
    const ciSteps = ciWorkflow.jobs['test-unit-and-browser'].steps as Array<{ run?: string }>
    expect(ciSteps.some(step => step.run === 'npm run test:unit:ci')).toBe(true)
    expect(ciSteps.some(step => step.run === 'node scripts/ensure-playwright-chromium.mjs')).toBe(true)
    expect(ciSteps.some(step => step.run === 'npm run test:core:browser')).toBe(true)
  })

  it('preserves the local unit and browser test commands', () => {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'))
    expect(scripts.test).toContain('vitest run src/__tests__')
    expect(scripts['test:core:browser']).toContain('scripts/core-realtime.browser.test.mjs')
  })
})
