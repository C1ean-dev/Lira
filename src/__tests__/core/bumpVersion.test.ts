import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { describe, it, expect } from 'vitest'
import { calculateNextVersion } from '../../utils/versionUtils'
import {
  computeVersionCode,
  parseBumpArgs,
  setPackageVersion,
} from '../../../scripts/bump-version.js'

describe('Dynamic Version Calculation (calculateNextVersion)', () => {
  it('should auto-increment patch version when current version is equal to latest tag', () => {
    const result = calculateNextVersion('1.1.80', 'v1.1.80')
    expect(result.version).toBe('1.1.81')
    expect(result.tagName).toBe('v1.1.81')
    expect(result.releaseTitle).toBe('Lira - v1.1.81')
  })

  it('should auto-increment patch version when current version is lower than latest tag', () => {
    const result = calculateNextVersion('1.1.75', 'v1.1.80')
    expect(result.version).toBe('1.1.81')
    expect(result.tagName).toBe('v1.1.81')
  })

  it('should respect manually bumped package.json if it is already newer than latest tag', () => {
    const result = calculateNextVersion('1.2.0', 'v1.1.80')
    expect(result.version).toBe('1.2.0')
    expect(result.tagName).toBe('v1.2.0')
    expect(result.releaseTitle).toBe('Lira - v1.2.0')
  })

  it('should handle missing latest tag by defaulting to current version', () => {
    const result = calculateNextVersion('1.1.81', '')
    expect(result.version).toBe('1.1.81')
    expect(result.tagName).toBe('v1.1.81')
  })
})

describe('scripts/bump-version.js CLI and helpers', () => {
  it('computes monotonic Android versionCode matching Gradle formula', () => {
    expect(computeVersionCode('1.1.98')).toBe(101098)
    expect(computeVersionCode('v1.1.243')).toBe(101243)
    expect(computeVersionCode('2.3.4')).toBe(203004)
  })

  it('parses --print-only and --set-version flags cleanly', () => {
    expect(parseBumpArgs([])).toEqual({ printOnly: false, setVersion: null })
    expect(parseBumpArgs(['--print-only'])).toEqual({ printOnly: true, setVersion: null })
    expect(parseBumpArgs(['--set-version', '1.1.244'])).toEqual({ printOnly: false, setVersion: '1.1.244' })
    expect(parseBumpArgs(['--set-version=1.1.245'])).toEqual({ printOnly: false, setVersion: '1.1.245' })
    expect(() => parseBumpArgs(['--print-only', '--set-version', '1.1.244'])).toThrow()
    expect(() => parseBumpArgs(['--set-version'])).toThrow()
    expect(() => parseBumpArgs(['--unknown'])).toThrow()
  })

  it('supports --print-only without modifying package.json and writes all GITHUB_OUTPUT keys', () => {
    const beforePkg = fs.readFileSync('package.json', 'utf8')
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lira-bump-print-'))
    const ghOutput = path.join(tmpDir, 'github_output.txt')
    try {
      execFileSync(process.execPath, ['scripts/bump-version.js', '--print-only'], {
        env: { ...process.env, GITHUB_OUTPUT: ghOutput },
        encoding: 'utf8',
      })
      expect(fs.readFileSync('package.json', 'utf8')).toBe(beforePkg)
      const output = fs.readFileSync(ghOutput, 'utf8')
      expect(output).toMatch(/^version=\d+\.\d+\.\d+$/m)
      expect(output).toMatch(/^tag_name=v\d+\.\d+\.\d+$/m)
      expect(output).toMatch(/^release_title=Lira - v\d+\.\d+\.\d+$/m)
      expect(output).toMatch(/^version_code=\d+$/m)
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it('writes an explicit version via setPackageVersion without reading git tags', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lira-bump-set-'))
    const tmpPkg = path.join(tmpDir, 'package.json')
    try {
      fs.writeFileSync(tmpPkg, JSON.stringify({ name: 'lira', version: '1.1.1' }, null, 2) + '\n')
      const meta = setPackageVersion('v1.2.3', tmpPkg)
      expect(meta).toEqual({
        version: '1.2.3',
        tagName: 'v1.2.3',
        releaseTitle: 'Lira - v1.2.3',
        versionCode: 102003,
      })
      const updated = JSON.parse(fs.readFileSync(tmpPkg, 'utf8'))
      expect(updated.version).toBe('1.2.3')
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })
})
