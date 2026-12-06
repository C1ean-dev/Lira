import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { parse } from 'dotenv'
import { describe, expect, it } from 'vitest'

describe('relay configuration in published apps', () => {
  it('provides credential endpoint templates without static TURN secrets', () => {
    const template = parse(readFileSync('.env.example', 'utf8'))
    expect(template.VITE_TURN_CREDENTIALS_URL).toMatch(/^https:\/\/.+\/turn\/credentials$/)
    expect(template.VITE_METERED_TURN_CREDENTIALS_URL).toMatch(/^https:\/\/.+\/turn\/metered-credentials$/)
    expect(template.VITE_TURN_URLS).toBeUndefined()
    expect(template.VITE_TURN_USERNAME).toBeUndefined()
    expect(template.VITE_TURN_CREDENTIAL).toBeUndefined()
  })

  it.each([
    ['release.yml', 'build-and-release', 'Build and Package Electron App'],
    ['android.yml', 'build-apk', 'Build web bundle'],
  ])('bundles only credential service URLs and never embeds TURN credentials or API secrets in %s', (file, job, stepName) => {
    const workflow = load(readFileSync(`.github/workflows/${file}`, 'utf8')) as any
    const env = workflow.jobs[job].steps.find((step: any) => step.name === stepName).env
    expect(env.VITE_TURN_CREDENTIALS_URL).toBe('${{ secrets.VITE_TURN_CREDENTIALS_URL }}')
    expect(env.VITE_METERED_TURN_CREDENTIALS_URL).toBe('${{ secrets.VITE_METERED_TURN_CREDENTIALS_URL }}')
    expect(env.VITE_TURN_URLS).toBeUndefined()
    expect(env.VITE_TURN_USERNAME).toBeUndefined()
    expect(env.VITE_TURN_CREDENTIAL).toBeUndefined()
    expect(Object.keys(env).some(key => /CLOUDFLARE.*TOKEN|CLOUDFLARE.*KEY|METERED.*KEY/.test(key))).toBe(false)
  })
})
