import { describe, expect, it } from 'vitest'
import * as signaling from '../../../electron/lanSignaling'
import { EventEmitter } from 'node:events'
import { once } from 'node:events'
import { Agent } from 'node:https'
import { X509Certificate } from 'node:crypto'
import WebSocket from 'ws'
import { PeerServer } from 'peer'
import { vi } from 'vitest'
import { connectLanSignaling, createLanTls } from '../../../electron/lanTls'
import { createHostPeerId } from '../../p2p/lanProtocol'

const { getLanAddresses, startLocalSignalingServer } = signaling

it('pins TLS before the upgrade and scopes negotiation to the admitted destination', async () => {
  const { ssl, certificate } = await createLanTls()
  const unrelatedCertificate = (await createLanTls()).certificate
  const key = 'a'.repeat(64), registrationKey = 'f'.repeat(64)
  const id = createHostPeerId('ROOM')
  const guest = `lira-ROOM-peer-${crypto.randomUUID()}`
  const observed = vi.fn()
  let registry!: ReturnType<typeof startLocalSignalingServer>
  const port = await new Promise<number>((resolve, reject) => {
    registry = startLocalSignalingServer((options, listening) => {
      const server = (PeerServer as Parameters<typeof startLocalSignalingServer>[0])(options, listening)
      ;(server as unknown as EventEmitter).on('message', observed)
      return server
    }, { ssl, keyForTarget: () => key, registrationKey, onReady: ready => resolve(ready.port), onError: reject }, 9025)
  })
  try {
    const openHost = (pin: string) => connectLanSignaling({ type: 'open', id, token: 'host' }, { port, certificate: pin, key: registrationKey })
    await expect(once(openHost(unrelatedCertificate), 'open')).rejects.toThrow()
    const host = openHost(certificate)
    expect(JSON.parse((await once(host, 'message'))[0])).toEqual({ type: 'OPEN' })

    const agent = new Agent({
      ca: new X509Certificate(Buffer.from(certificate, 'base64url')).toString(),
      checkServerIdentity: () => undefined,
    })
    const openGuest = (token: string, peerId = guest) => new WebSocket(`wss://127.0.0.1:${port}/peerjs?` +
      new URLSearchParams({ key: 'peerjs', id: peerId, token, target: id }), { agent })
    const visitor = openGuest(`${key}.guest`)
    expect(JSON.parse((await once(visitor, 'message'))[0])).toEqual({ type: 'OPEN' })
    visitor.send(JSON.stringify({ type: 'CANDIDATE', dst: 'another-peer' }))
    visitor.send(JSON.stringify({ type: 'CANDIDATE', dst: id }))
    await vi.waitFor(() => expect(observed).toHaveBeenCalledTimes(1))
    expect(observed.mock.calls[0][1]).toMatchObject({ src: guest, dst: id })
    await expect(once(openGuest(`${key}.guest`, id), 'open')).rejects.toThrow('401')
    agent.destroy()
  } finally { registry.close() }
})

it('gives an untracked address a bounded attempt window when the IP table is full', () => {
  const limit = signaling.createAdmissionLimiter()
  for (let index = 0; index < 1024; index++) {
    expect(limit(`2001:db8::${index.toString(16)}`, 0)).toBe(0)
  }

  const newAddress = '192.0.2.10'
  for (let attempt = 0; attempt < 10; attempt++) expect(limit(newAddress, 30_000)).toBe(0)
  expect(limit(newAddress, 30_000)).toBe(60_000)
  expect(limit(newAddress, 60_000)).toBe(30_000)
  expect(limit(newAddress, 90_000)).toBe(0)
})

it('shares attempt windows across excess addresses instead of allocating a window per address', () => {
  const limit = signaling.createAdmissionLimiter()
  for (let index = 0; index < 1024; index++) limit(`2001:db8:1::${index.toString(16)}`, 0)

  const excessAddresses = Array.from({ length: 10 * 1024 + 1 }, (_, index) => `2001:db8:2::${index.toString(16)}`)
  expect(excessAddresses.some(address => limit(address, 0) === 60_000)).toBe(true)
})

describe('local signaling addresses', () => {
  it('offers reachable IPv4 adapters, excludes loopback and deduplicates interfaces', () => {
    const adapter = (address: string, internal = false, family = 'IPv4') => ({ address, internal, family }) as any
    expect(getLanAddresses({ Ethernet: [adapter('192.168.1.20'), adapter('fe80::1', false, 'IPv6')],
      Loopback: [adapter('127.0.0.1', true)], VPN: [adapter('10.0.0.4'), adapter('192.168.1.20')],
      Disconnected: [adapter('169.254.1.2')] })).toEqual(['192.168.1.20', '10.0.0.4'])
  })
  it('includes global and private IPv6, preserving brackets and excluding unusable scopes', () => {
    const adapter = (address: string) => ({ address, internal: false, family: 'IPv6' }) as any
    expect(getLanAddresses({ Ethernet: [adapter('2001:db8::20'), adapter('fd12:3456::4'), adapter('fe80::1'),
      adapter('fe90::1'), adapter('::'), adapter('::1'), adapter('ff02::1'), adapter('::ffff:192.168.1.2'),
      adapter('fe80::2%3'), adapter('2001:db8::20')] })).toEqual(['[2001:db8::20]', '[fd12:3456::4]'])
  })
  it('does not advertise IPv6 when the listener has fallen back to IPv4', () => {
    expect(getLanAddresses({ Ethernet: [{ address: '2001:db8::20', internal: false, family: 'IPv6' } as any] }, false)).toEqual([])
  })
})

describe('embedded dual stack signaling', () => {
  function fixture() {
    const attempts: any[] = [], ready = vi.fn(), error = vi.fn()
    const create = vi.fn((options, listening) => {
      const server = new EventEmitter()
      const close = vi.fn()
      attempts.push({ options, server, close, listening: () => listening({ close }) })
      return server
    })
    const controller = startLocalSignalingServer(create, { onReady: ready, onError: error,
      ssl: { cert: 'cert', key: 'key' }, keyForTarget: () => 'a'.repeat(64), registrationKey: 'b'.repeat(64) })
    return { attempts, ready, error, controller }
  }
  it('listens on IPv6 with IPv4 compatibility and only advertises readiness after listening', () => {
    const f = fixture()
    expect(f.attempts[0].options).toMatchObject({ host: '::', port: 9000, allow_discovery: false })
    expect(f.ready).not.toHaveBeenCalled()
    f.attempts[0].listening()
    expect(f.ready).toHaveBeenCalledWith({ port: 9000, ipv6: true })
    f.controller.close()
    expect(f.attempts[0].close).toHaveBeenCalledOnce()
  })
  it.each(['EAFNOSUPPORT', 'EADDRNOTAVAIL', 'EPROTONOSUPPORT'])('falls back on the same port when IPv6 is unavailable: %s', code => {
    const f = fixture()
    f.attempts[0].server.emit('error', { code })
    expect(f.attempts[1].options).toMatchObject({ host: '0.0.0.0', port: 9000 })
    f.attempts[1].listening()
    expect(f.ready).toHaveBeenCalledWith({ port: 9000, ipv6: false })
    f.controller.close()
  })
  it('retries an occupied port without losing IPv6 and ignores retired attempts', () => {
    const f = fixture()
    f.attempts[0].server.emit('error', { code: 'EADDRINUSE' })
    expect(f.attempts[1].options).toMatchObject({ host: '::', port: 9001 })
    f.attempts[0].server.emit('error', { code: 'EADDRINUSE' })
    expect(f.attempts).toHaveLength(2)
    f.controller.close()
    f.attempts[1].listening()
    expect(f.ready).not.toHaveBeenCalled()
    expect(f.attempts[1].close).toHaveBeenCalledOnce()
  })
})
