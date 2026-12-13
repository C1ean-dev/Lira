import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { resolveE2eOutput } from '../../../scripts/e2e/local-system.mjs'

describe('system E2E output directory isolation', () => {
  it('uses distinct default directories for single-user and two-user suites', () => {
    const previous = process.env.LIRA_E2E_OUTPUT
    delete process.env.LIRA_E2E_OUTPUT
    try {
      expect(resolveE2eOutput('single', '')).toBe(path.resolve('.scratch/e2e-single'))
      expect(resolveE2eOutput('system', '')).toBe(path.resolve('.scratch/e2e-system'))
      // Suítes de telas dentro das pastas que o CI sobe como artefato
      expect(resolveE2eOutput('telas-single', '')).toBe(path.resolve('.scratch/e2e-single/telas-single'))
      expect(resolveE2eOutput('telas-digibot', '')).toBe(path.resolve('.scratch/e2e-single/telas-digibot'))
      expect(resolveE2eOutput('telas-duo', '')).toBe(path.resolve('.scratch/e2e-system/telas-duo'))
      expect(resolveE2eOutput(undefined, undefined)).toBe(path.resolve('.scratch/e2e-system'))
    } finally {
      if (previous === undefined) delete process.env.LIRA_E2E_OUTPUT
      else process.env.LIRA_E2E_OUTPUT = previous
    }
  })

  it('places each suite in its own subdirectory when LIRA_E2E_OUTPUT is set', () => {
    const customRoot = path.join('tmp', 'lira-e2e-artifacts')
    const singleDir = resolveE2eOutput('single', customRoot)
    const systemDir = resolveE2eOutput('system', customRoot)

    expect(singleDir).toBe(path.resolve(customRoot, 'single'))
    expect(systemDir).toBe(path.resolve(customRoot, 'system'))
    expect(singleDir).not.toBe(systemDir)

    const previous = process.env.LIRA_E2E_OUTPUT
    process.env.LIRA_E2E_OUTPUT = customRoot
    try {
      expect(resolveE2eOutput('single')).toBe(path.resolve(customRoot, 'single'))
      expect(resolveE2eOutput('system')).toBe(path.resolve(customRoot, 'system'))
    } finally {
      if (previous === undefined) delete process.env.LIRA_E2E_OUTPUT
      else process.env.LIRA_E2E_OUTPUT = previous
    }
  })

  it('keeps both E2E suites isolated without mutating LIRA_E2E_OUTPUT', () => {
    const singleSource = readFileSync('scripts/system-single.e2e.test.mjs', 'utf8')
    const systemSource = readFileSync('scripts/system.e2e.test.mjs', 'utf8')

    expect(singleSource).toContain("localSystem({ suite: 'single' })")
    expect(singleSource).not.toContain('process.env.LIRA_E2E_OUTPUT')
    expect(systemSource).toContain("localSystem({ suite: 'system' })")
  })
})
