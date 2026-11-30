import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createServer } from 'vite'
import { expect, it } from 'vitest'

it('serves the atlas parser as browser ESM when Vite discovery is disabled', async () => {
  const cacheDir = await mkdtemp(path.join(os.tmpdir(), 'lira-atlas-vite-'))
  let server: Awaited<ReturnType<typeof createServer>> | undefined
  try {
    server = await createServer({
      cacheDir,
      logLevel: 'silent',
      optimizeDeps: { noDiscovery: true, entries: [] },
      server: { middlewareMode: true, hmr: false, ws: false },
    })
    const atlas = await server.transformRequest('/src/assets/atlasXml.ts')
    const dependencyUrl = atlas?.code.match(/\bfrom\s+"([^"]*\/deps\/@xmldom_xmldom\.js[^"\s]*)"/)?.[1]
    expect(dependencyUrl, atlas?.code.split('\n')[0]).toBeDefined()
    const dependency = await server.transformRequest(dependencyUrl!)
    expect(dependency?.code).toContain('export default')
  } finally {
    await server?.close()
    await rm(cacheDir, { recursive: true, force: true })
  }
})
