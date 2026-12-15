import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_EXCLUDES,
  WINDOWS_ONLY_TEST_FILES,
  buildVitestArgs,
  discoverAllTestFiles,
  parseCliArgs,
  selectSuiteFiles,
  warmUpWindowsPowerShell,
} from '../../../scripts/run-ci-tests.mjs'

describe('CI parallel test split', () => {
  it('lists only existing, unique POSIX test paths under src/__tests__', () => {
    expect(WINDOWS_ONLY_TEST_FILES.length).toBeGreaterThan(0)
    expect(new Set(WINDOWS_ONLY_TEST_FILES).size).toBe(WINDOWS_ONLY_TEST_FILES.length)

    for (const file of WINDOWS_ONLY_TEST_FILES) {
      expect(file, `Windows-only test must use POSIX separators: ${file}`).not.toContain('\\')
      expect(file, `Windows-only test must live under src/__tests__: ${file}`).toMatch(/^src\/__tests__\/.+\.test\.(?:ts|tsx|js|mjs)$/)
      expect(existsSync(path.resolve(file)), `Missing Windows-only test file: ${file}`).toBe(true)
    }
  })

  it('partitions 100% of src/__tests__ into disjoint cross-platform and windows-installer suites', () => {
    const allFiles = discoverAllTestFiles()
    const crossPlatform = selectSuiteFiles('cross-platform')
    const windowsOnly = selectSuiteFiles('windows-installer')

    const crossSet = new Set(crossPlatform)
    const overlap = windowsOnly.filter(file => crossSet.has(file))
    expect(overlap).toEqual([])

    const union = [...crossPlatform, ...windowsOnly].sort()
    expect(union).toEqual(allFiles)
  })

  it('builds valid Vitest CLI arguments for each suite and preserves default excludes', () => {
    const crossArgs = buildVitestArgs('cross-platform', ['--bail=1'], 'vitest.mjs')
    expect(crossArgs.slice(0, 3)).toEqual(['vitest.mjs', 'run', 'src/__tests__'])
    for (const pattern of DEFAULT_EXCLUDES) {
      const idx = crossArgs.indexOf(pattern)
      expect(idx).toBeGreaterThan(2)
      expect(crossArgs[idx - 1]).toBe('--exclude')
    }
    for (const file of WINDOWS_ONLY_TEST_FILES) {
      const idx = crossArgs.indexOf(file)
      expect(idx).toBeGreaterThan(2)
      expect(crossArgs[idx - 1]).toBe('--exclude')
    }
    expect(crossArgs.at(-1)).toBe('--bail=1')

    const winArgs = buildVitestArgs('windows-installer', [], 'vitest.mjs')
    expect(winArgs).toEqual(['vitest.mjs', 'run', ...WINDOWS_ONLY_TEST_FILES])

    expect(() => buildVitestArgs('unknown-suite', [], 'vitest.mjs')).toThrow(/Unknown CI test suite/)
  })

  it('parses both --suite=<name> and --suite <name> CLI styles', () => {
    expect(parseCliArgs(['--suite=cross-platform'])).toEqual({ suite: 'cross-platform', extraArgs: [] })
    expect(parseCliArgs(['--suite', 'windows-installer', '--', '--reporter=dot'])).toEqual({
      suite: 'windows-installer',
      extraArgs: ['--reporter=dot'],
    })
    expect(() => parseCliArgs([])).toThrow(/Missing required --suite flag/)
  })

  it('pre-warms Windows PowerShell once on win32 and skips on non-Windows platforms', () => {
    const runSync = vi.fn()
    expect(warmUpWindowsPowerShell({ platform: 'linux', runSync })).toBe(false)
    expect(runSync).not.toHaveBeenCalled()

    expect(warmUpWindowsPowerShell({ platform: 'win32', runSync })).toBe(true)
    expect(runSync).toHaveBeenCalledTimes(1)
    const [exe, args] = runSync.mock.calls[0]
    expect(String(exe).toLowerCase()).toContain('powershell.exe')
    expect(args).toContain('-NoLogo')
    expect(args).toContain('-NoProfile')
    expect(args).toContain('-NonInteractive')

    const failingRunSync = vi.fn(() => {
      throw new Error('spawn failed')
    })
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      expect(warmUpWindowsPowerShell({ platform: 'win32', runSync: failingRunSync })).toBe(false)
    } finally {
      warnSpy.mockRestore()
    }
  })
})
