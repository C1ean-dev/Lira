import { createServer as createHttpServer } from 'node:http'
import { createHash } from 'node:crypto'
import { WebSocketServer } from 'ws'
import { PeerServer } from 'peer'
import { createServer as createSocketServer } from 'node:net'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { electronSystem } from './electron-system.mjs'
import { startTurnServer } from './turn-server.mjs'

async function freePort() {
  const server = createSocketServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject); server.listen(0, '127.0.0.1', resolve)
  })
  const port = server.address().port
  await new Promise(resolve => server.close(resolve))
  return port
}

const E2E_SUITES = ['single', 'system', 'telas-single', 'telas-digibot', 'telas-duo']

export function resolveE2eOutput(suite = 'system', envOutput = process.env.LIRA_E2E_OUTPUT) {
  const safeSuite = E2E_SUITES.includes(suite) ? suite : 'system'
  const configured = typeof envOutput === 'string' ? envOutput.trim() : ''
  if (configured) return path.resolve(configured, safeSuite)
  // Suítes de telas gravam dentro das pastas que o workflow de CI já sobe
  // como artefato de diagnóstico (e2e-single / e2e-system); fora delas a
  // evidência de falha das suítes novas se perdia no runner.
  if (safeSuite === 'telas-single' || safeSuite === 'telas-digibot') return path.resolve('.scratch/e2e-single', safeSuite)
  if (safeSuite === 'telas-duo') return path.resolve('.scratch/e2e-system', safeSuite)
  return path.resolve(`.scratch/e2e-${safeSuite}`)
}

export async function localSystem({ suite = 'system' } = {}) {
  process.env.VITEST = '1'
  const { createServer } = await import('vite')
  const output = resolveE2eOutput(suite)
  await mkdir(output, { recursive: true })
  await Promise.all(['report.json', 'trace-0.zip', 'trace-1.zip', 'failure-0.png', 'failure-1.png', 'diagnostics-0.json', 'diagnostics-1.json']
    .map(name => rm(path.join(output, name), { force: true })))
  const microphone = path.join(output, 'microphone.wav')
  const rate = 48000, count = rate * 4, wave = Buffer.alloc(44 + count * 2)
  wave.write('RIFF'); wave.writeUInt32LE(wave.length - 8, 4); wave.write('WAVEfmt ', 8)
  wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22)
  wave.writeUInt32LE(rate, 24); wave.writeUInt32LE(rate * 2, 28); wave.writeUInt16LE(2, 32); wave.writeUInt16LE(16, 34)
  wave.write('data', 36); wave.writeUInt32LE(count * 2, 40)
  for (let i = 0; i < count; i++) wave.writeInt16LE(Math.round(32767 * (.18 * Math.sin(2 * Math.PI * 220 * i / rate) + .06 * Math.sin(2 * Math.PI * 440 * i / rate))), 44 + i * 2)
  await writeFile(microphone, wave)
  let signalServer
  PeerServer({ host: '127.0.0.1', port: 0, path: '/' }, server => { signalServer = server })
  const rooms = new Map(), relayMessages = []
  const publishedRooms = new Map()
  const publishedSessions = new Map()
  const keyFingerprintFromAuth = auth => {
    if (!auth || typeof auth.publicKey !== 'string') return ''
    return createHash('sha256').update(Buffer.from(auth.publicKey, 'base64url')).digest('hex')
  }
  const toPublishedSummary = record => {
    const now = Date.now()
    const session = publishedSessions.get(record.code)
    const active = session && now - session.lastHeartbeat <= 25000 ? session : null
    if (!active && session) publishedSessions.delete(record.code)
    return {
      id: `room-${record.code}`,
      code: record.code,
      name: record.name,
      description: record.description || '',
      color: record.color || '#4c6ef5',
      maxPlayers: record.maxPlayers || 25,
      zonesCount: Array.isArray(record.mapData?.zones) ? record.mapData.zones.length : 0,
      furnitureCount: Array.isArray(record.mapData?.furniture) ? record.mapData.furniture.length : 0,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      mapUpdatedAt: record.mapUpdatedAt,
      revision: record.revision,
      ownerKeyFp: record.ownerKeyFp,
      ownerName: record.ownerName,
      ownerColor: record.ownerColor,
      isServerPublished: true,
      hostId: active ? active.hostId : '',
      hostName: active ? active.hostName : record.ownerName,
      hostColor: active ? active.hostColor : record.ownerColor,
      hostKeyFp: active ? active.hostKeyFp : record.ownerKeyFp,
      playerCount: active ? active.playerCount : 0,
      lastHeartbeat: active ? active.lastHeartbeat : record.updatedAt,
    }
  }
  const readJsonBody = req => new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) } catch (err) { reject(err) }
    })
    req.on('error', reject)
  })
  const relayServer = createHttpServer(async (req, res) => {
    const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname
    if (pathname !== '/published-rooms' && !pathname.startsWith('/published-rooms/')) {
      res.statusCode = 404; res.end(); return
    }
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'content-type, accept')
    res.setHeader('Cache-Control', 'no-store')
    if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return }
    const send = (status, data) => {
      res.statusCode = status
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(data))
    }
    try {
      const parts = pathname.slice('/published-rooms'.length).split('/').filter(Boolean)
      if (parts.length === 0 && req.method === 'GET') {
        return send(200, { rooms: Array.from(publishedRooms.values(), toPublishedSummary) })
      }
      if (parts.length === 0 && req.method === 'POST') {
        const body = await readJsonBody(req)
        const code = String(body.code || '').trim().toUpperCase()
        if (!code) return send(400, { error: 'Invalid room code' })
        const fp = keyFingerprintFromAuth(body.auth)
        const existing = publishedRooms.get(code)
        const now = Date.now()
        const rec = {
          code,
          name: body.name || 'Sala',
          description: body.description || '',
          color: body.color || '#4c6ef5',
          maxPlayers: body.maxPlayers || 25,
          ownerKeyFp: existing?.ownerKeyFp || fp,
          ownerName: body.ownerName || 'Anfitrião',
          ownerColor: body.ownerColor || body.color || '#4c6ef5',
          mapData: body.mapData,
          createdAt: existing?.createdAt || now,
          updatedAt: now,
          mapUpdatedAt: now,
          revision: existing ? existing.revision + 1 : 1,
        }
        publishedRooms.set(code, rec)
        if (body.activeHost?.hostId) {
          publishedSessions.set(code, {
            hostId: body.activeHost.hostId,
            hostName: body.activeHost.hostName || rec.ownerName,
            hostColor: body.activeHost.hostColor || rec.ownerColor,
            hostKeyFp: fp,
            playerCount: Math.max(1, body.activeHost.playerCount || 1),
            lastHeartbeat: now,
          })
        }
        return send(existing ? 200 : 201, { room: toPublishedSummary(rec) })
      }
      const code = decodeURIComponent(parts[0] || '').trim().toUpperCase()
      const rec = publishedRooms.get(code)
      if (!rec) return send(404, { error: 'Published room not found' })
      if (parts.length === 1 && req.method === 'GET') {
        return send(200, { room: toPublishedSummary(rec), mapData: rec.mapData })
      }
      if (parts.length === 1 && req.method === 'DELETE') {
        publishedRooms.delete(code)
        publishedSessions.delete(code)
        return send(200, { ok: true, code })
      }
      if (parts.length === 2 && parts[1] === 'session' && req.method === 'POST') {
        const body = await readJsonBody(req)
        const fp = keyFingerprintFromAuth(body.auth)
        const now = Date.now()
        const existing = publishedSessions.get(code)
        const live = existing && now - existing.lastHeartbeat <= 25000 ? existing : null
        const includeMap = body.includeMap !== false
        if (!live || (live.hostKeyFp === fp && live.hostId === body.hostId) || body.takeover) {
          publishedSessions.set(code, {
            hostId: body.hostId,
            hostName: body.hostName || rec.ownerName,
            hostColor: body.hostColor || rec.ownerColor,
            hostKeyFp: fp,
            playerCount: Math.max(1, body.playerCount || 1),
            lastHeartbeat: now,
          })
          return send(200, {
            role: 'host',
            hostId: body.hostId,
            hostKeyFp: fp,
            room: toPublishedSummary(rec),
            ...(includeMap ? { mapData: rec.mapData } : {}),
          })
        }
        return send(200, {
          role: 'guest',
          hostId: live.hostId,
          hostKeyFp: live.hostKeyFp,
          hostName: live.hostName,
          room: toPublishedSummary(rec),
          ...(includeMap ? { mapData: rec.mapData } : {}),
        })
      }
      if (parts.length === 2 && parts[1] === 'session' && req.method === 'DELETE') {
        publishedSessions.delete(code)
        return send(200, { ok: true, room: toPublishedSummary(rec) })
      }
      if (parts.length === 2 && parts[1] === 'map' && req.method === 'PUT') {
        const body = await readJsonBody(req)
        const now = Date.now()
        rec.mapData = body.mapData
        if (body.name) rec.name = body.name
        if (typeof body.description === 'string') rec.description = body.description
        if (body.color) rec.color = body.color
        rec.updatedAt = now
        rec.mapUpdatedAt = now
        rec.revision += 1
        return send(200, { room: toPublishedSummary(rec) })
      }
      send(404, { error: 'Not found' })
    } catch {
      send(400, { error: 'Invalid request' })
    }
  })
  const sockets = new WebSocketServer({ server: relayServer })
  sockets.on('connection', (socket, request) => {
    if (request.url !== '/rooms') { socket.close(); return }
    socket.send(JSON.stringify({ type: 'READY', protocolVersion: 1 }))
    socket.on('message', bytes => {
      const message = JSON.parse(String(bytes))
      relayMessages.push(message)
      if (message.type === 'QUERY_ROOMS') {
        for (const roomInfo of rooms.values()) socket.send(JSON.stringify({ type: 'ANNOUNCE_ROOM', roomInfo, timestamp: Date.now() }))
        return
      }
      if (message.type === 'ANNOUNCE_ROOM') rooms.set(message.roomInfo.code, message.roomInfo)
      if (message.type === 'UNREGISTER_ROOM') rooms.delete(message.roomId)
      for (const client of sockets.clients) if (client.readyState === 1) client.send(String(bytes))
    })
  })
  await new Promise(resolve => relayServer.listen(0, '127.0.0.1', resolve))
  const turnServer = await startTurnServer()
  const vite = await createServer({
    // Per-suite cache: journeys run in parallel lanes under test:all and a
    // shared dep-optimizer cache would contend between Vite processes.
    cacheDir: `node_modules/.cache/system-e2e-vite-${E2E_SUITES.includes(suite) ? suite : 'system'}`,
    server: { host: '127.0.0.1', port: await freePort(), strictPort: true, open: false, hmr: false,
      watch: { ignored: ['**/.scratch/**', `${output.split(path.sep).join('/')}/**`] } },
    logLevel: 'error',
    plugins: [{ name: 'system-e2e-page', configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        if (request.url?.split('?')[0] !== '/__system-e2e.html') return next()
        try {
          const html = await server.transformIndexHtml(request.url,
            '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><script>window.__LIRA_MUTE_SOUND_EFFECTS__=true;</script></head><body><div id="root"></div><script type="module" src="/scripts/fixtures/system-e2e.ts"></script></body></html>')
          response.setHeader('Content-Type', 'text/html'); response.end(html)
        } catch (error) { next(error) }
      })
    } }],
  })
  let desktopSystem
  const users = []
  try {
    await vite.listen()
    const headed = process.env.LIRA_E2E_HEADED === '1'
    desktopSystem = await electronSystem({ output, microphone, visible: headed })
    const origin = `http://127.0.0.1:${vite.httpServer.address().port}`
    for (const [index, name] of ['Ana E2E', 'Bruno E2E'].entries()) {
      const { desktop, context, page, native } = await desktopSystem.open(index)
      await context.grantPermissions(['microphone', 'camera'])
      await context.tracing.start({ snapshots: true, sources: true })
      const user = { name, desktop, context, page, native, errors: [], logs: [], network: [] }
      users.push(user)
      // Journeys may share the machine under test:all's parallel lanes;
      // startup fills must not fail just because another journey is busy.
      page.setDefaultTimeout(30000)
      page.on('pageerror', error => user.errors.push(error.stack || error.message))
      page.on('console', message => { user.logs.push(message.text()); if (user.logs.length > 2000) user.logs.shift() })
      await context.route('**/*', async route => {
        const url = new URL(route.request().url())
        // Keep the development server's native-file writer away from user data.
        if (url.pathname.startsWith('/api/') && !['GET', 'HEAD'].includes(route.request().method())) return route.fulfill({ json: { success: true } })
        if (url.pathname === '/src/data/nativeSpaces.json') return route.fulfill({ contentType: 'text/javascript', body: 'export default []' })
        if (url.pathname === '/published-rooms' || url.pathname.startsWith('/published-rooms/')) {
          const req = route.request()
          const target = `http://127.0.0.1:${relayServer.address().port}${url.pathname}${url.search}`
          const method = req.method()
          const upstream = await fetch(target, {
            method,
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: ['GET', 'HEAD', 'OPTIONS'].includes(method) ? undefined : req.postDataBuffer() ?? undefined,
          })
          return route.fulfill({
            status: upstream.status,
            contentType: upstream.headers.get('content-type') || 'application/json',
            body: Buffer.from(await upstream.arrayBuffer()),
          })
        }
        if (url.hostname === '127.0.0.1' || url.protocol === 'data:') return route.continue()
        user.network.push(url.origin)
        return route.abort()
      })
      await context.addInitScript(({ signalingPort, relayPort, turnPort }) => {
        window.__LIRA_MUTE_SOUND_EFFECTS__ = true
        if (location.protocol === 'http:') {
          if (localStorage.getItem('lira_hw_acceleration_enabled') === null) {
            localStorage.setItem('lira_hw_acceleration_enabled', 'false')
          }
          localStorage.setItem('lira_sound_effects_enabled', 'false')
          localStorage.setItem('lira_sound_effects_volume', '0')
        }
        let copiedText = ''
        Object.defineProperties(navigator.clipboard, {
          readText: { value: async () => copiedText },
          writeText: { value: async text => { copiedText = text } },
          write: { value: async ([item]) => { copiedText = await (await item.getType('text/plain')).text() } },
        })
        // No external STUN/TURN requests: ICE/DTLS/RTP runs on loopback.
        // Host candidates alone depend on hairpin UDP to this machine's own
        // interface address, which sandboxes/VMs may reject outright (UDP
        // send EPERM) and runners may drop; ICE then sits in `checking`
        // until it fails and the join dies on its transport timeout. The
        // harness TURN server offers a relay candidate over TCP loopback
        // instead, so connectivity never depends on that UDP path. The
        // app's transport-priority layer also reconfigures ICE servers via
        // setConfiguration, so pin those calls to the same local relay.
        const localIceServers = [{ urls: `turn:127.0.0.1:${turnPort}?transport=tcp`, username: 'e2e', credential: 'e2e' }]
        const NativeRTCPeerConnection = window.RTCPeerConnection
        let pcSeq = 0
        window.RTCPeerConnection = new Proxy(NativeRTCPeerConnection, {
          construct(target, [configuration]) {
            const pc = new target({ ...configuration, iceServers: localIceServers })
            const nativeSetConfiguration = pc.setConfiguration.bind(pc)
            pc.setConfiguration = config => nativeSetConfiguration({ ...config, iceServers: localIceServers })
            const id = ++pcSeq
            const t0 = performance.now()
            const log = (event, extra = '') => console.log(`[e2e-ice] pc${id} +${Math.round(performance.now() - t0)}ms ${event} ice=${pc.iceConnectionState} conn=${pc.connectionState} sig=${pc.signalingState} gather=${pc.iceGatheringState} ${extra}`)
            pc.addEventListener('icecandidate', e => log('candidate', e.candidate ? e.candidate.candidate : '(end)'))
            pc.addEventListener('iceconnectionstatechange', () => log('ice-state'))
            pc.addEventListener('connectionstatechange', () => log('conn-state'))
            pc.addEventListener('icegatheringstatechange', () => log('gather-state'))
            pc.addEventListener('icecandidateerror', e => log('candidate-error', `${e.errorCode} ${e.errorText} ${e.url}`))
            return pc
          },
        })
        const NativeWebSocket = window.WebSocket
        window.WebSocket = class extends NativeWebSocket {
          constructor(value, protocols) {
            const url = new URL(String(value))
            if (!['127.0.0.1', 'localhost'].includes(url.hostname)) {
              const peer = url.pathname.includes('peerjs')
              const rooms = url.pathname === '/rooms'
              url.protocol = 'ws:'; url.hostname = '127.0.0.1'
              url.port = String(peer ? signalingPort : relayPort)
              if (!peer && !rooms) url.pathname = '/offline'
            }
            super(url.href, protocols)
          }
        }
        const nativeGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: async constraints => {
          if (!constraints?.video) return nativeGetUserMedia(constraints)
          const audioStream = constraints.audio ? await nativeGetUserMedia({ audio: constraints.audio }).catch(() => null) : null
          const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480
          const ctx = canvas.getContext('2d'); let frame = 0
          const draw = () => { ctx.fillStyle = `hsl(${frame++ % 360} 80% 50%)`; ctx.fillRect(0, 0, 640, 480) }
          draw()
          const stream = canvas.captureStream(30)
          const track = stream.getVideoTracks()[0]
          const timer = setInterval(() => {
            if (track.readyState === 'ended') clearInterval(timer)
            else draw()
          }, 33)
          track.addEventListener('ended', () => clearInterval(timer), { once: true })
          return new MediaStream([...(audioStream ? audioStream.getAudioTracks() : []), track])
        } })
        Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', { configurable: true, value: async () => {
          const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 360
          const ctx = canvas.getContext('2d'); let frame = 0
          const draw = () => { ctx.fillStyle = `hsl(${frame++ % 360} 80% 50%)`; ctx.fillRect(0, 0, 640, 360) }
          draw()
          const stream = canvas.captureStream(30)
          const track = stream.getVideoTracks()[0]
          const timer = setInterval(() => {
            if (track.readyState === 'ended') clearInterval(timer)
            else draw()
          }, 33)
          return stream
        } })
      }, { signalingPort: signalServer.address().port, relayPort: relayServer.address().port, turnPort: turnServer.port })
      await page.goto(`${origin}/__system-e2e.html`, { waitUntil: 'domcontentloaded', timeout: 90000 })
      await page.getByRole('tab', { name: 'Adicionar sala' }).click()
      await page.getByLabel('Seu Nickname').fill(name)
    }
    return { engine: 'electron', users, output, rooms, relayMessages, async close(failed = false) {
      for (const [index, user] of users.entries()) {
        if (failed) {
          await user.page.screenshot({ path: path.join(output, `failure-${index}.png`), fullPage: true }).catch(() => {})
          await writeFile(path.join(output, `diagnostics-${index}.json`), JSON.stringify({ errors: user.errors, logs: user.logs,
            body: await user.page.locator('body').innerText().catch(() => ''),
            snapshot: await user.page.evaluate(() => window.liraE2E?.snapshot()).catch(() => null),
            rtp: await user.page.evaluate(() => window.liraE2E?.rtp()).catch(() => null),
            playback: await user.page.evaluate(() => window.liraE2E?.playback()).catch(() => null) }, null, 2))
        }
        await user.context.tracing.stop({ path: path.join(output, `trace-${index}.zip`) }).catch(() => {})
      }
      await desktopSystem?.close(); await vite.close()
      for (const socket of sockets.clients) socket.terminate()
      await new Promise(resolve => sockets.close(resolve))
      await new Promise(resolve => relayServer.close(resolve))
      signalServer.closeAllConnections?.()
      await new Promise(resolve => signalServer.close(resolve))
      await turnServer.close()
    } }
  } catch (error) {
    await desktopSystem?.close(); await vite.close()
    for (const socket of sockets.clients) socket.terminate()
    sockets.close(); relayServer.close(); signalServer?.close()
    await turnServer.close().catch(() => {})
    throw error
  }
}
