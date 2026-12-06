import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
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

describe('Electron Content Security Policy (issue #290)', () => {
  it('builds a strict production CSP header without unsafe-inline scripts, unsafe-eval, or wildcards', () => {
    const csp = (policy as any).buildContentSecurityPolicy({ mode: 'production', target: 'header' })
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
        'https://digi-api.com',
      ]),
    )
    expect(connectSrc).not.toContain('*')
    expect(connectSrc).not.toContain('https:')
    expect(connectSrc).not.toContain('wss:')
  })

  it('omits frame-ancestors in the meta CSP while preserving all other production directives', () => {
    const headerDirectives = parseDirectives(
      (policy as any).buildContentSecurityPolicy({ mode: 'production', target: 'header' }),
    )
    const metaDirectives = parseDirectives(
      (policy as any).buildContentSecurityPolicy({ mode: 'production', target: 'meta' }),
    )

    expect(metaDirectives.has('frame-ancestors')).toBe(false)
    headerDirectives.delete('frame-ancestors')
    expect([...metaDirectives.entries()]).toEqual([...headerDirectives.entries()])
  })

  it('adds dev server and HMR allowances only in development mode', () => {
    const devCsp = (policy as any).buildContentSecurityPolicy({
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
    const updated = (policy as any).applyContentSecurityPolicyHeaders(
      {
        'content-type': ['text/html; charset=utf-8'],
        'content-security-policy': ["default-src * 'unsafe-eval'"],
      },
      { mode: 'production' },
    )

    expect(updated['content-type']).toEqual(['text/html; charset=utf-8'])
    expect(updated['content-security-policy']).toBeUndefined()
    expect(updated['Content-Security-Policy']).toEqual([
      (policy as any).buildContentSecurityPolicy({ mode: 'production', target: 'header' }),
    ])
  })

  it('injects the CSP meta tag into built HTML head without duplicating', () => {
    const sampleHtml = '<!doctype html><html><head><meta charset="UTF-8" /><title>Lira</title></head><body></body></html>'
    const injected = (policy as any).injectCspMetaTag(sampleHtml, "default-src 'self'; object-src 'none'")

    expect(injected).toContain(
      `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; object-src 'none'" />`,
    )
    expect(injected.indexOf('http-equiv="Content-Security-Policy"')).toBeLessThan(injected.indexOf('</head>'))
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
