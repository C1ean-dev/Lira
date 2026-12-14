import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { build as viteBuild, type Plugin, type PluginOption } from 'vite'
import { describe, expect, it, vi } from 'vitest'
import * as policy from '../../../electron/securityPolicy'

function parseDirectives(csp: string): Map<string, string[]> {
  const directives = new Map<string, string[]>()
  for (const part of csp.split(';')) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const [name, ...values] = trimmed.split(/\s+/)
    directives.set(name, values)
  }
  return directives
}

function flattenPlugins(options: PluginOption[] | undefined): Plugin[] {
  const result: Plugin[] = []
  for (const item of options ?? []) {
    if (!item) continue
    if (Array.isArray(item)) result.push(...flattenPlugins(item))
    else if (typeof item === 'object' && 'name' in item) result.push(item as Plugin)
  }
  return result
}

describe('Electron Content Security Policy (issue #290)', () => {
  it('builds a strict production CSP header without unsafe-inline scripts, unsafe-eval, or wildcards', () => {
    const csp = policy.buildContentSecurityPolicy({ mode: 'production', target: 'header' })
    const directives = parseDirectives(csp)

    expect(directives.get('default-src')).toEqual(["'self'"])
    expect(directives.get('base-uri')).toEqual(["'self'"])
    expect(directives.get('object-src')).toEqual(["'none'"])
    expect(directives.get('frame-src')).toEqual(["'none'"])
    expect(directives.get('frame-ancestors')).toEqual(["'none'"])
    expect(directives.get('form-action')).toEqual(["'self'"])

    const indexHtml = readFileSync('index.html', 'utf8')
    const onloadMatch = /onload="([^"]+)"/.exec(indexHtml)
    expect(onloadMatch).not.toBeNull()
    const expectedOnloadHash = `'sha256-${createHash('sha256').update(onloadMatch![1], 'utf8').digest('base64')}'`

    const scriptSrc = directives.get('script-src') ?? []
    expect(scriptSrc).toContain("'self'")
    expect(scriptSrc).toContain("'wasm-unsafe-eval'")
    expect(scriptSrc).toContain('blob:')
    expect(scriptSrc).toContain("'unsafe-hashes'")
    expect(scriptSrc).toContain(expectedOnloadHash)
    expect(scriptSrc).not.toContain("'unsafe-inline'")
    expect(scriptSrc).not.toContain("'unsafe-eval'")
    expect(scriptSrc).not.toContain('*')
    expect(scriptSrc).not.toContain('https:')

    const styleSrc = directives.get('style-src') ?? []
    expect(styleSrc).toEqual(expect.arrayContaining(["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com']))

    const fontSrc = directives.get('font-src') ?? []
    expect(fontSrc).toEqual(expect.arrayContaining(["'self'", 'data:', 'lira-board-font:', 'https://fonts.gstatic.com']))

    const imgSrc = directives.get('img-src') ?? []
    expect(imgSrc).toEqual(
      expect.arrayContaining([
        "'self'",
        'data:',
        'blob:',
        'https://shared.fastly.steamstatic.com',
        'https://images.igdb.com',
        'https://digi-api.com',
        'https://*.scdn.co',
        'https://*.spotifycdn.com',
        'https://*.spotifycdn.net',
        'https://assets.tcgdex.net',
        'https://pokemondungeon.com',
        'https://archives.bulbagarden.net',
        'https://upload.wikimedia.org',
      ]),
    )
    expect(imgSrc).not.toContain('*')

    const mediaSrc = directives.get('media-src') ?? []
    expect(mediaSrc).toEqual(expect.arrayContaining(["'self'", 'data:', 'blob:']))

    const workerSrc = directives.get('worker-src') ?? []
    expect(workerSrc).toEqual(expect.arrayContaining(["'self'", 'blob:']))

    const connectSrc = directives.get('connect-src') ?? []
    expect(connectSrc).toEqual(
      expect.arrayContaining([
        "'self'",
        'data:',
        'blob:',
        'lira-board-font:',
        'https://p01--lira--tj9yvq5j5cgs.code.run',
        'wss://p01--lira--tj9yvq5j5cgs.code.run',
        'https://0.peerjs.com',
        'wss://0.peerjs.com',
        'wss://broker.emqx.io:8084',
        'wss://broker.hivemq.com:8884',
        'https://api.github.com',
        'https://github.com',
        'https://cdn.jsdelivr.net',
        'https://huggingface.co',
        'https://*.huggingface.co',
        'https://*.hf.co',
        'https://openrouter.ai',
        'https://api.openai.com',
        'https://generativelanguage.googleapis.com',
        'https://api.anthropic.com',
        'https://api.groq.com',
        'https://digi-api.com',
      ]),
    )
    expect(connectSrc).not.toContain('*')
    expect(connectSrc).not.toContain('https:')
    expect(connectSrc).not.toContain('wss:')
  })

  it('omits frame-ancestors in the meta CSP while preserving all other production directives', () => {
    const headerDirectives = parseDirectives(
      policy.buildContentSecurityPolicy({ mode: 'production', target: 'header' }),
    )
    const metaDirectives = parseDirectives(
      policy.buildContentSecurityPolicy({ mode: 'production', target: 'meta' }),
    )

    expect(metaDirectives.has('frame-ancestors')).toBe(false)
    headerDirectives.delete('frame-ancestors')
    expect([...metaDirectives.entries()]).toEqual([...headerDirectives.entries()])
  })

  it('adds only the required HTTPS origins for extra TURN endpoints in production', () => {
    const csp = policy.buildContentSecurityPolicy({
      mode: 'production',
      target: 'header',
      extraConnectOrigins: [
        'https://turn-primary.example.test:8443/turn/credentials',
        'https://turn-metered.example.test/turn/metered-credentials',
        'http://insecure-turn.example.test/turn/credentials',
        'https://user:pass@credentialed.example.test/turn',
      ],
    })
    const connectSrc = parseDirectives(csp).get('connect-src') ?? []

    expect(connectSrc).toContain('https://p01--lira--tj9yvq5j5cgs.code.run')
    expect(connectSrc).toContain('https://turn-primary.example.test:8443')
    expect(connectSrc).toContain('https://turn-metered.example.test')
    expect(connectSrc).not.toContain('wss://turn-primary.example.test:8443')
    expect(connectSrc).not.toContain('wss://turn-metered.example.test')
    expect(connectSrc).not.toContain('http://insecure-turn.example.test')
    expect(connectSrc).not.toContain('https://credentialed.example.test')
  })

  it('adds dev server and HMR allowances only in development mode', () => {
    const devCsp = policy.buildContentSecurityPolicy({
      mode: 'development',
      target: 'header',
      devServerUrl: 'http://192.168.1.50:5173',
    })
    const directives = parseDirectives(devCsp)

    expect(directives.get('script-src')).toContain("'unsafe-inline'")
    expect(directives.get('script-src')).not.toContain("'unsafe-eval'")
    expect(directives.get('connect-src')).toEqual(
      expect.arrayContaining([
        'http://localhost:*',
        'ws://localhost:*',
        'http://127.0.0.1:*',
        'ws://127.0.0.1:*',
        'http://192.168.1.50:5173',
        'ws://192.168.1.50:5173',
      ]),
    )
  })

  it('replaces existing Content-Security-Policy headers case-insensitively without dropping other headers', () => {
    const updated = policy.applyContentSecurityPolicyHeaders(
      {
        'content-type': ['text/html; charset=utf-8'],
        'content-security-policy': ["default-src * 'unsafe-eval'"],
      },
      { mode: 'production' },
    )

    expect(updated['content-type']).toEqual(['text/html; charset=utf-8'])
    expect(updated['content-security-policy']).toBeUndefined()
    expect(updated['Content-Security-Policy']).toEqual([
      policy.buildContentSecurityPolicy({ mode: 'production', target: 'header' }),
    ])
  })

  it('injects a single CSP meta tag after <meta charset="UTF-8"> within the first 1024 bytes and before head resources', () => {
    const realIndexHtml = readFileSync('index.html', 'utf8')
    const metaCsp = policy.buildContentSecurityPolicy({ mode: 'production', target: 'meta' })
    const withDuplicate = realIndexHtml.replace(
      '<head>',
      '<head>\n    <meta http-equiv="Content-Security-Policy" content="default-src *">',
    )
    const injected = policy.injectCspMetaTag(withDuplicate, metaCsp)

    const cspMatches = injected.match(/<meta\s+http-equiv=["']Content-Security-Policy["'][^>]*>/gi) ?? []
    expect(cspMatches).toHaveLength(1)

    const charsetMatch = /<meta\s+charset=["']UTF-8["']\s*\/?>/i.exec(injected)
    expect(charsetMatch).not.toBeNull()
    const charsetEndBytes = Buffer.byteLength(
      injected.slice(0, charsetMatch!.index + charsetMatch![0].length),
      'utf8',
    )
    expect(charsetEndBytes).toBeLessThanOrEqual(1024)

    const cspIdx = injected.indexOf('http-equiv="Content-Security-Policy"')
    expect(cspIdx).toBeGreaterThan(charsetMatch!.index)
    expect(cspIdx).toBeLessThan(injected.indexOf('<link'))
    expect(cspIdx).toBeLessThan(injected.indexOf('<style'))
    expect(cspIdx).toBeLessThan(injected.indexOf('<script'))
  })

  it('loads TURN endpoints from .env.local with Vite precedence into both the built meta CSP and Electron header CSP', async () => {
    const tempDir = mkdtempSync(path.join(os.tmpdir(), 'lira-csp-env-'))
    const capturedElectronEntries: any[] = []
    const prevTurnUrl = process.env.VITE_TURN_CREDENTIALS_URL
    const prevMeteredUrl = process.env.VITE_METERED_TURN_CREDENTIALS_URL

    try {
      vi.resetModules()
      vi.stubEnv('VITEST', '')
      delete process.env.VITE_TURN_CREDENTIALS_URL
      delete process.env.VITE_METERED_TURN_CREDENTIALS_URL
      vi.doMock('vite-plugin-electron', () => ({
        default: (entries: any[]) => {
          capturedElectronEntries.push(...entries)
          return []
        },
      }))
      vi.doMock('vite-plugin-electron-renderer', () => ({
        default: () => ({ name: 'mock-renderer' }),
      }))

      const { default: viteConfig } = await import('../../../vite.config')
      const configPlugins = flattenPlugins(viteConfig.plugins)
      const cspMetaPlugin = configPlugins.find((plugin) => plugin.name === 'electron-csp-meta')
      expect(cspMetaPlugin).toBeDefined()

      const mainEntry = capturedElectronEntries.find((entry) => entry.entry === 'electron/main.ts')
      expect(mainEntry).toBeDefined()

      const fixtureRoot = path.join(tempDir, 'app')
      const outDir = path.join(tempDir, 'dist')
      const mainOutDir = path.join(tempDir, 'out')
      const envDir = path.join(tempDir, 'env')

      const fs = await import('node:fs/promises')
      await fs.mkdir(fixtureRoot, { recursive: true })
      await fs.mkdir(envDir, { recursive: true })

      // Populate fixture index.html from the real template with a minimal entry script.
      const realHtml = readFileSync('index.html', 'utf8')
      await fs.writeFile(path.join(fixtureRoot, 'entry.js'), 'export const turn = [import.meta.env.VITE_TURN_CREDENTIALS_URL, import.meta.env.VITE_METERED_TURN_CREDENTIALS_URL];\n')
      await fs.writeFile(path.join(fixtureRoot, 'index.html'), realHtml.replace('/src/main.tsx', './entry.js'))

      await fs.writeFile(
        path.join(envDir, '.env'),
        [
          'VITE_TURN_CREDENTIALS_URL=https://turn-base.example.test/turn/credentials',
          'VITE_METERED_TURN_CREDENTIALS_URL=https://metered-base.example.test/turn/metered-credentials',
        ].join('\n'),
      )
      await fs.writeFile(
        path.join(envDir, '.env.local'),
        [
          'VITE_TURN_CREDENTIALS_URL=https://turn-local.example.test:8443/turn/credentials',
          'VITE_METERED_TURN_CREDENTIALS_URL=https://metered-local.example.test/turn/metered-credentials',
        ].join('\n'),
      )

      await viteBuild({
        configFile: false,
        root: fixtureRoot,
        envDir,
        mode: 'production',
        logLevel: 'silent',
        plugins: [cspMetaPlugin!],
        build: { outDir, emptyOutDir: true },
      })

      const builtHtml = readFileSync(path.join(outDir, 'index.html'), 'utf8')
      const cspMatches = [...builtHtml.matchAll(/<meta\s+http-equiv=["']Content-Security-Policy["']\s+content="([^"]+)"/gi)]
      expect(cspMatches).toHaveLength(1)

      const charsetMatch = /<meta\s+charset=["']UTF-8["']\s*\/?>/i.exec(builtHtml)
      expect(charsetMatch).not.toBeNull()
      const charsetEndBytes = Buffer.byteLength(
        builtHtml.slice(0, charsetMatch!.index + charsetMatch![0].length),
        'utf8',
      )
      expect(charsetEndBytes).toBeLessThanOrEqual(1024)
      expect(cspMatches[0].index!).toBeGreaterThan(charsetMatch!.index)
      expect(cspMatches[0].index!).toBeLessThan(builtHtml.indexOf('<link'))
      expect(cspMatches[0].index!).toBeLessThan(builtHtml.indexOf('<style'))
      expect(cspMatches[0].index!).toBeLessThan(builtHtml.indexOf('<script'))

      const metaConnectSrc = parseDirectives(cspMatches[0][1]).get('connect-src') ?? []
      expect(metaConnectSrc).toContain('https://p01--lira--tj9yvq5j5cgs.code.run')
      expect(metaConnectSrc).toContain('https://turn-local.example.test:8443')
      expect(metaConnectSrc).toContain('https://metered-local.example.test')
      expect(metaConnectSrc).not.toContain('https://turn-base.example.test')
      expect(metaConnectSrc).not.toContain('https://metered-base.example.test')
      expect(metaConnectSrc).not.toContain('wss://turn-local.example.test:8443')
      expect(metaConnectSrc).not.toContain('wss://metered-local.example.test')

      // Verify Electron main build plugin resolves the exact same .env.local TURN URLs.
      const mainPlugins = flattenPlugins(mainEntry.vite?.plugins)
      const mainTurnPlugin = mainPlugins.find((plugin) => plugin.name === 'lira-electron-turn-csp-env')
      expect(mainTurnPlugin).toBeDefined()

      await fs.writeFile(
        path.join(fixtureRoot, 'main-probe.ts'),
        `
        import { applyContentSecurityPolicyHeaders } from ${JSON.stringify(path.resolve('electron/securityPolicy.ts'))}
        declare const __LIRA_TURN_CREDENTIALS_URL__: string | undefined
        declare const __LIRA_METERED_TURN_CREDENTIALS_URL__: string | undefined
        const headers = applyContentSecurityPolicyHeaders(undefined, {
          mode: 'production',
          extraConnectOrigins: [__LIRA_TURN_CREDENTIALS_URL__, __LIRA_METERED_TURN_CREDENTIALS_URL__].filter(Boolean) as string[],
        })
        export const csp = headers['Content-Security-Policy'][0]
        `,
      )

      await viteBuild({
        configFile: false,
        root: fixtureRoot,
        envDir,
        mode: 'production',
        logLevel: 'silent',
        plugins: [mainTurnPlugin!],
        build: {
          outDir: mainOutDir,
          emptyOutDir: true,
          lib: { entry: path.join(fixtureRoot, 'main-probe.ts'), formats: ['es'], fileName: () => 'probe.mjs' },
        },
      })

      const { pathToFileURL } = await import('node:url')
      const { csp: headerCsp } = await import(pathToFileURL(path.join(mainOutDir, 'probe.mjs')).href)
      const headerDirectives = parseDirectives(headerCsp)
      const headerConnectSrc = headerDirectives.get('connect-src') ?? []

      expect(headerDirectives.get('frame-ancestors')).toEqual(["'none'"])
      expect(headerDirectives.get('script-src')).not.toContain("'unsafe-inline'")
      expect(headerDirectives.get('script-src')).not.toContain("'unsafe-eval'")
      expect(headerConnectSrc).toContain('https://p01--lira--tj9yvq5j5cgs.code.run')
      expect(headerConnectSrc).toContain('https://turn-local.example.test:8443')
      expect(headerConnectSrc).toContain('https://metered-local.example.test')
      expect(headerConnectSrc).not.toContain('https://turn-base.example.test')
      expect(headerConnectSrc).not.toContain('wss://turn-local.example.test:8443')
      expect(headerConnectSrc).not.toContain('wss://metered-local.example.test')

      // Verify mode-specific precedence (.env.staging.local overrides .env.local in staging mode)
      await fs.writeFile(
        path.join(envDir, '.env.staging.local'),
        'VITE_TURN_CREDENTIALS_URL=https://turn-staging.example.test/turn/credentials\n',
      )
      await viteBuild({
        configFile: false,
        root: fixtureRoot,
        envDir,
        mode: 'staging',
        logLevel: 'silent',
        plugins: [cspMetaPlugin!],
        build: { outDir, emptyOutDir: true },
      })
      const stagingHtml = readFileSync(path.join(outDir, 'index.html'), 'utf8')
      const stagingMetaMatch = /<meta\s+http-equiv=["']Content-Security-Policy["']\s+content="([^"]+)"/i.exec(stagingHtml)
      expect(stagingMetaMatch).not.toBeNull()
      const stagingConnectSrc = parseDirectives(stagingMetaMatch![1]).get('connect-src') ?? []
      expect(stagingConnectSrc).toContain('https://turn-staging.example.test')
      expect(stagingConnectSrc).not.toContain('https://turn-local.example.test:8443')

      // Verify process.env overrides .env.local
      process.env.VITE_TURN_CREDENTIALS_URL = 'https://turn-env.example.test/turn/credentials'
      await viteBuild({
        configFile: false,
        root: fixtureRoot,
        envDir,
        mode: 'production',
        logLevel: 'silent',
        plugins: [cspMetaPlugin!],
        build: { outDir, emptyOutDir: true },
      })
      const envHtml = readFileSync(path.join(outDir, 'index.html'), 'utf8')
      const envMetaMatch = /<meta\s+http-equiv=["']Content-Security-Policy["']\s+content="([^"]+)"/i.exec(envHtml)
      expect(envMetaMatch).not.toBeNull()
      const envConnectSrc = parseDirectives(envMetaMatch![1]).get('connect-src') ?? []
      expect(envConnectSrc).toContain('https://turn-env.example.test')
      expect(envConnectSrc).not.toContain('https://turn-local.example.test:8443')
    } finally {
      if (prevTurnUrl === undefined) delete process.env.VITE_TURN_CREDENTIALS_URL
      else process.env.VITE_TURN_CREDENTIALS_URL = prevTurnUrl
      if (prevMeteredUrl === undefined) delete process.env.VITE_METERED_TURN_CREDENTIALS_URL
      else process.env.VITE_METERED_TURN_CREDENTIALS_URL = prevMeteredUrl
      vi.unstubAllEnvs()
      vi.doUnmock('vite-plugin-electron')
      vi.doUnmock('vite-plugin-electron-renderer')
      rmSync(tempDir, { recursive: true, force: true })
    }
  })

  it('wires webRequest.onHeadersReceived in Electron main and meta CSP in Vite production builds', () => {
    const mainSource = readFileSync('electron/main.ts', 'utf8')
    expect(mainSource).toContain('webRequest.onHeadersReceived')
    expect(mainSource).toContain('applyContentSecurityPolicyHeaders')

    const viteConfigSource = readFileSync('vite.config.ts', 'utf8')
    expect(viteConfigSource).toContain('injectCspMetaTag')
  })

  it('keeps PixiJS and offline RNNoise compatible with a CSP that disallows unsafe-eval', () => {
    const pixiRenderer = readFileSync('src/engine/pixi/PixiWorldRenderer.ts', 'utf8')
    expect(pixiRenderer).toContain("import 'pixi.js/unsafe-eval'")

    const rnnoiseOffline = readFileSync('src/media/rnnoiseOffline.ts', 'utf8')
    expect(rnnoiseOffline).not.toMatch(/\bnew\s+Function\b/)
    expect(rnnoiseOffline).not.toMatch(/\beval\s*\(/)
  })
})
