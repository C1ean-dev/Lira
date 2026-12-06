import { expect, it } from 'vitest'
import { createServer, get, type Server } from 'node:https'
import type { AddressInfo } from 'node:net'
import { once } from 'node:events'
import { startLocalSignalingServer } from '../../../electron/lanSignaling'
import { createLanTls } from '../../../electron/lanTls'

it('accepts IPv6 and IPv4 TLS clients on the dual stack listening path', async context => {
  const { ssl } = await createLanTls()
  let server!: Server
  let resolveReady!: (state: { port: number; ipv6: boolean }) => void
  let rejectReady!: (error: unknown) => void
  const ready = new Promise<{ port: number; ipv6: boolean }>((resolve, reject) => { resolveReady = resolve; rejectReady = reject })
  const controller = startLocalSignalingServer((options, listening) => {
    const attempt = createServer(options.ssl, (_request, response) => response.end('lira-direct'))
    server = attempt
    // A temporary OS-assigned port keeps this test separate from running apps.
    attempt.listen(0, options.host, () => listening(attempt))
    return attempt
  }, { ssl, keyForTarget: () => 'a'.repeat(64), registrationKey: 'b'.repeat(64), onReady: resolveReady, onError: rejectReady })
  try {
    const state = await ready
    if (!state.ipv6) { context.skip('IPv6 unavailable on this host; fallback is covered by unit tests'); return }
    const port = (server.address() as AddressInfo).port
    const read = (hostname: string) => new Promise<string>((resolve, reject) => {
      const request = get({ hostname, port, ca: ssl.cert, checkServerIdentity: () => undefined, agent: false }, response => {
        let text = ''
        response.setEncoding('utf8')
        response.on('data', chunk => { text += chunk })
        response.on('end', () => resolve(text))
      })
      request.setTimeout(2000, () => request.destroy(new Error('Loopback connection timed out')))
      request.on('error', reject)
    })
    expect(await Promise.all([read('::1'), read('127.0.0.1')])).toEqual(['lira-direct', 'lira-direct'])
  } finally {
    const closed = server.listening ? once(server, 'close') : Promise.resolve()
    controller.close()
    await closed
  }
}, 10000)
