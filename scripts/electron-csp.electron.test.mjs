import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

test('Electron enforces production CSP across file:// meta tag and webRequest.onHeadersReceived', { timeout: 60000 }, async () => {
  const { build } = await import('esbuild')
  const { _electron } = await import('playwright')
  const require = createRequire(import.meta.url)
  const root = process.cwd()
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'lira-csp-test-'))

  let electron
  let server
  try {
    const policyModule = path.join(temporary, 'securityPolicy.cjs')
    const bundlePath = path.join(temporary, 'bundle.js')
    const stylePath = path.join(temporary, 'test.css')
    const fileHtmlPath = path.join(temporary, 'index.html')
    const mainPath = path.join(temporary, 'main.cjs')

    await Promise.all([
      build({
        entryPoints: [path.join(root, 'electron/securityPolicy.ts')],
        outfile: policyModule,
        bundle: true,
        platform: 'node',
        format: 'cjs',
        logLevel: 'silent',
      }),
      build({
        stdin: {
          resolveDir: root,
          loader: 'ts',
          contents: `
            import 'pixi.js/unsafe-eval'
            import { Application, AbstractRenderer } from 'pixi.js'

            const violations: string[] = []
            document.addEventListener('securitypolicyviolation', (event) => {
              violations.push(event.violatedDirective)
            })

            let evalBlockedAtLoad = false
            try {
              new Function('return 1')()
            } catch {
              evalBlockedAtLoad = true
            }

            ;(window as any).__cspProbe = async () => {
              // 1. Verify inline script blocked and onload="this.media='all'" allowed
              const fontLink = document.getElementById('test-link') as HTMLLinkElement | null
              const linkMedia = fontLink?.media ?? null

              // 2. Verify WebAssembly.compile works under 'wasm-unsafe-eval'
              let wasmCompiled = false
              try {
                const minimalWasm = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00])
                const mod = await WebAssembly.compile(minimalWasm)
                wasmCompiled = mod instanceof WebAssembly.Module
              } catch {
                wasmCompiled = false
              }

              // 3. Verify blob: AudioWorklet module loading works
              let workletLoaded = false
              try {
                const ctx = new AudioContext()
                const blobUrl = URL.createObjectURL(
                  new Blob(['class P extends AudioWorkletProcessor { process() { return false } } registerProcessor("p-csp", P);'], {
                    type: 'application/javascript',
                  }),
                )
                await ctx.audioWorklet.addModule(blobUrl)
                URL.revokeObjectURL(blobUrl)
                await ctx.close()
                workletLoaded = true
              } catch {
                workletLoaded = false
              }

              // 4. Verify PixiJS v8 initializes without unsafe-eval error
              let pixiEvalSafe = false
              try {
                const app = new Application()
                const glCheck = (app.renderer as any)?._unsafeEvalCheck
                if (typeof glCheck === 'function') glCheck.call(app.renderer)
                AbstractRenderer.prototype._unsafeEvalCheck.call({})
                pixiEvalSafe = true
              } catch {
                pixiEvalSafe = false
              }

              // 5. Verify unauthorized external fetch is blocked by connect-src
              let evilFetchBlocked = false
              try {
                await fetch('https://evil.example.invalid/ping')
              } catch {
                evilFetchBlocked = true
              }

              await new Promise((r) => setTimeout(r, 50))
              return {
                inlineRan: Boolean((window as any).__inlineRan),
                linkMedia,
                evalBlocked: evalBlockedAtLoad,
                wasmCompiled,
                workletLoaded,
                pixiEvalSafe,
                evilFetchBlocked,
                violations,
              }
            }
          `,
        },
        outfile: bundlePath,
        bundle: true,
        platform: 'browser',
        format: 'esm',
        logLevel: 'silent',
      }),
      fs.writeFile(stylePath, 'body { color: #fff; }'),
    ])

    const policy = require(policyModule)
    const metaCsp = policy.buildContentSecurityPolicy({ mode: 'production', target: 'meta' })
    const rawHtml = `<!doctype html><html><head><meta charset="utf-8"><link id="test-link" rel="stylesheet" href="./test.css" media="print" onload="this.media='all'"></head><body><script>window.__inlineRan = true</script><script type="module" src="./bundle.js"></script></body></html>`
    await fs.writeFile(fileHtmlPath, policy.injectCspMetaTag(rawHtml, metaCsp))

    server = http.createServer((req, res) => {
      if (req.url === '/check.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' })
        res.end('try { new Function("return 1")(); window.__httpEvalBlocked = false; } catch { window.__httpEvalBlocked = true; }')
        return
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><meta charset="utf-8"></head><body><script>window.__httpInlineRan = true</script><script src="/check.js"></script></body></html>')
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const serverPort = server.address().port

    await fs.writeFile(
      mainPath,
      `
      const { app, BrowserWindow, session } = require('electron')
      const { applyContentSecurityPolicyHeaders } = require(${JSON.stringify(policyModule)})
      app.setPath('userData', ${JSON.stringify(path.join(temporary, 'profile'))})
      app.whenReady().then(() => {
        session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
          callback({ responseHeaders: applyContentSecurityPolicyHeaders(details.responseHeaders, { mode: 'production' }) })
        })
        const win = new BrowserWindow({
          show: false,
          webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true },
        })
        win.loadFile(${JSON.stringify(fileHtmlPath)})
      })
      app.on('window-all-closed', () => app.quit())
      `,
    )

    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    electron = await _electron.launch({ executablePath: require('electron'), args: ['--mute-audio', mainPath], env })
    const page = await electron.firstWindow()
    await page.waitForFunction(() => typeof window.__cspProbe === 'function')

    const fileResults = await page.evaluate(() => window.__cspProbe())
    assert.equal(fileResults.inlineRan, false, 'inline <script> must be blocked on file://')
    assert.equal(fileResults.linkMedia, 'all', 'onload="this.media=\'all\'" must execute via unsafe-hashes')
    assert.equal(fileResults.evalBlocked, true, 'new Function must be blocked without unsafe-eval')
    assert.equal(fileResults.wasmCompiled, true, 'WebAssembly.compile must work under wasm-unsafe-eval')
    assert.equal(fileResults.workletLoaded, true, 'blob: AudioWorklet must load cleanly')
    assert.equal(fileResults.pixiEvalSafe, true, 'pixi.js/unsafe-eval must satisfy PixiJS renderer check')
    assert.equal(fileResults.evilFetchBlocked, true, 'fetch to unlisted origin must be blocked')
    assert.ok(fileResults.violations.some((v) => v.includes('script-src')), 'inline script should trigger script-src violation')
    assert.ok(fileResults.violations.some((v) => v.includes('connect-src')), 'evil fetch should trigger connect-src violation')

    await page.goto(`http://127.0.0.1:${serverPort}/`)
    const httpResults = await page.evaluate(() => ({
      inlineRan: Boolean(window.__httpInlineRan),
      evalBlocked: Boolean(window.__httpEvalBlocked),
    }))
    assert.equal(httpResults.inlineRan, false, 'onHeadersReceived CSP must block inline <script> on HTTP responses')
    assert.equal(httpResults.evalBlocked, true, 'onHeadersReceived CSP must block new Function on HTTP responses')
  } finally {
    await electron?.close().catch(() => {})
    if (server) await new Promise((resolve) => server.close(resolve))
    await fs.rm(temporary, { recursive: true, force: true })
  }
})
