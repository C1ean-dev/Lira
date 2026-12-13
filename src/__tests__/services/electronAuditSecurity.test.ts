import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'
import * as policy from '../../../electron/securityPolicy'

const main = readFileSync('electron/main.ts', 'utf8')

describe('privileged desktop inputs', () => {
  it('accepts only HTTP(S) links without embedded credentials', () => {
    expect(policy.externalWebUrl('https://github.com/C1ean-dev/Lira')).toBe('https://github.com/C1ean-dev/Lira')
    for (const value of [null, 'file:///tmp/example', 'custom:example', 'https://user@example.com', 'http:\\example.com']) {
      expect(policy.externalWebUrl(value)).toBeNull()
    }
    expect(policy.externalAppLink('spotify:search:Music%20Lira')).toBe('spotify:search:Music%20Lira')
    expect(policy.externalAppLink('spotify:other:unknown')).toBeNull()
  })

  it('validates LLM endpoint URLs and sanitizes LLM request headers', () => {
    expect(policy.allowLlmEndpointUrl('https://api.openai.com/v1/chat/completions')).toBe('https://api.openai.com/v1/chat/completions')
    expect(policy.allowLlmEndpointUrl('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent')).toContain('generativelanguage.googleapis.com')
    expect(policy.allowLlmEndpointUrl('http://localhost:11434/v1/chat/completions')).toBe('http://localhost:11434/v1/chat/completions')
    expect(policy.allowLlmEndpointUrl('http://127.0.0.1:1234/v1/chat/completions')).toBe('http://127.0.0.1:1234/v1/chat/completions')
    for (const bad of [
      null,
      '',
      'http://api.openai.com/v1/chat/completions',
      'file:///etc/passwd',
      'https://user:pass@api.openai.com/v1',
      'https://169.254.169.254/latest/meta-data',
      'http://169.254.169.254/latest/meta-data',
    ]) {
      expect(policy.allowLlmEndpointUrl(bad)).toBeNull()
    }

    const sanitized = policy.sanitizeLlmRequestHeaders({
      Authorization: 'Bearer sk-test',
      'X-Goog-Api-Key': 'AIza-test',
      Cookie: 'session=evil',
    })
    expect(sanitized).toEqual({
      authorization: 'Bearer sk-test',
      'x-goog-api-key': 'AIza-test',
      'content-type': 'application/json',
    })
    expect(policy.sanitizeLlmRequestHeaders({ Authorization: 'Bearer a\r\nX-Injected: 1' })).toBeNull()
  })

  it('matches the loaded app document and allows fragment changes', () => {
    expect(policy.isAppDocument('file:///Lira/dist/index.html#/chat', 'file:///Lira/dist/index.html')).toBe(true)
    expect(policy.isAppDocument('file:///Lira/dist/other.html', 'file:///Lira/dist/index.html')).toBe(false)
    expect(policy.isAppDocument('https://localhost:5174/', 'https://localhost:5173/')).toBe(false)
  })

  it('pins TLS certificates and restricts update URLs across Electron release checks and downloads', () => {
    expect(policy.allowIncrementalReleaseUrl(new URL('https://github.com/C1ean-dev/Lira/releases/download/v1.2.3/lira-win-x64-release.json'), false)).toBe(true)
    expect(policy.allowIncrementalReleaseUrl(new URL('https://release-assets.githubusercontent.com/github-production-release-asset/123'), true)).toBe(true)
    expect(policy.allowIncrementalReleaseUrl(new URL('http://github.com/C1ean-dev/Lira/releases/download/v1.2.3/lira-win-x64-release.json'), false)).toBe(false)
    expect(policy.allowIncrementalReleaseUrl(new URL('https://evil.example/github-production-release-asset/123'), true)).toBe(false)

    const checkWin = main.slice(main.indexOf('async function checkWindowsUpdate'), main.indexOf('function matchesUpdateVersion'))
    expect(checkWin).toContain('pinnedUpdateFetch')
    expect(checkWin).toContain('verifiedGitHubAsset: true')
    expect(checkWin).toContain('authenticateWindowsInstaller')
  })

  it('requires the application main frame on the sensitive IPC entry points', () => {
    for (const channel of ['open-external', 'broadcast-presence', 'remove-presence', 'save-native-spaces',
      'download-update', 'download-and-install-update', 'apply-update', 'send-cross-message', 'fetch-cross-messages',
      'secure-storage:encrypt', 'secure-storage:decrypt', 'meeting-summary:request', 'request-firewall-access', 'set-screen-source']) {
      const start = main.indexOf(`ipcMain.handle('${channel}',`)
      expect(start, channel).toBeGreaterThanOrEqual(0)
      expect(main.slice(start, start + 450), channel).toContain('isTrustedAppFrame(event)')
    }
  })

  it('does not carry a persisted dependency tree into release builds', () => {
    const release = readFileSync('.github/workflows/release.yml', 'utf8')
    expect(release).not.toContain('-e node_modules')
    expect(release).not.toContain('ci-sync-deps.mjs')
    const workflow = load(release) as {
      jobs: { 'build-and-release': { steps: { run?: string }[] } }
    }
    expect(workflow.jobs['build-and-release'].steps.some(step => /^npm ci\b/m.test(step.run ?? ''))).toBe(true)
  })

  it('treats the executable path as data when creating restricted firewall rules', () => {
    const firewall = main.slice(main.indexOf('async function isFirewallRuleAllowed'), main.indexOf("ipcMain.handle('get-app-settings'"))
    expect(firewall).not.toContain('profile=any')
    expect(firewall).not.toMatch(/process\.execPath\.replace/)
    expect(firewall).toContain('localport=9000-9031')
    expect(firewall).toContain("execFile('powershell.exe'")
  })

  it('locks Mermaid and the build tools to their supported dependency versions', () => {
    const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8'))
    const dependency = (parent: string, name: string) =>
      packages[`node_modules/${parent}/node_modules/${name}`] ?? packages[`node_modules/${name}`]
    expect(dependency('@excalidraw/mermaid-to-excalidraw', 'nanoid').version).toBe('5.1.16')
    expect(dependency('dir-compare', 'minimatch').version).toBe('3.1.5')
    expect(dependency('filelist', 'minimatch').version).toBe('5.1.9')
  })
})
