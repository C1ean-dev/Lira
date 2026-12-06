import { afterEach, describe, expect, it, vi } from 'vitest'
const { FakePeer } = vi.hoisted(() => {
  class FakePeer {
    static instances: FakePeer[] = []
    handlers: Record<string, Function[]> = {}
    connections: Record<string, object[]> = {}
    destroyed = false
    constructor(readonly id: string, readonly options: any) { FakePeer.instances.push(this) }
    on(name: string, fn: Function) { (this.handlers[name] ||= []).push(fn); return this }
    emit(name: string, ...args: any[]) { for (const fn of this.handlers[name] || []) fn(...args) }
    destroy() { this.destroyed = true }
    removeAllListeners() { this.handlers = {} }
  }
  return { FakePeer }
})
vi.mock('peerjs', () => ({ default: FakePeer }))
import { PeerManager, SIGNALING_TIERS } from '../../p2p/PeerManager'
import { decodeLanInvite, encodeDirectInvite, encodeLanInvite, signLanInvitation, type DirectInvite } from '../../p2p/directInvite'
import { createEphemeralIdentityForTests } from '../../crypto/identityStore'
import { E2EESessionManager } from '../../crypto/sessionManager'
import { EventEmitter } from 'node:events'
import { useGameStore } from '../../store/useGameStore'
import { lanProof, signedLanProof } from './lanFixture'

function mockDesktop(addresses = ['[2001:db8::20]']) {
  vi.stubGlobal('window', { electronAPI: {
    getSignalingConfig: async () => ({ ...lanProof, port: 9002, addresses }),
    localSignalingPort: 9002,
    openLanSignaling: vi.fn(),
  } })
}

let manager: PeerManager | undefined
const original = useGameStore.getState()
afterEach(() => {
  manager?.disconnect()
  manager = undefined
  FakePeer.instances = []
  useGameStore.setState(original)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
describe('LAN room entry', () => {
  it('skips online routes whose invitations do not contain a host identity', async () => {
    manager = new (PeerManager as any)()
    await expect(manager!.joinAllInvite({ version: 1, room: 'ROOM', signaling: 'render' }, original.localPlayer)).rejects.toThrow(/convite/)
    expect(FakePeer.instances).toHaveLength(0)
  })
  it('tries the advertised auxiliary server, then the IPv6 address, then returns the direct offer', async () => {
    const guest: PeerManager = new (PeerManager as any)()
    manager = guest
    mockDesktop()
    const direct: DirectInvite = { version: 1, kind: 'offer', session: 'session-123', room: 'ROOM',
      host: 'lira-ROOM-host', guest: 'lira-ROOM-peer-invited', expiresAt: Date.now() + 600000,
      description: { type: 'offer', sdp: 'v=0' } }
    const identity = await createEphemeralIdentityForTests()
    const { signature, identityKey, ...fields } = lanProof
    const proof = await signLanInvitation('ROOM', { ...fields, port: 9002 }, identity)
    const joining = guest.joinAllInvite({ version: 1, room: 'ROOM', signaling: 'render', hostKeyFp: identity.fingerprint,
      ipv6: { ...proof, addresses: ['[2001:db8::20]'] }, direct }, original.localPlayer)
    expect(FakePeer.instances[0].options).toMatchObject({ secure: true, port: 443 })
    FakePeer.instances[0].emit('error', { type: 'peer-unavailable' })
    await vi.waitFor(() => expect(FakePeer.instances[1]?.options).toMatchObject({ host: '[2001:db8::20]', port: 9002 }))
    FakePeer.instances[1].emit('error', { type: 'peer-unavailable' })
    await expect(joining).resolves.toBe(encodeDirectInvite({ ...direct, hostKeyFp: identity.fingerprint }))
    expect(FakePeer.instances).toHaveLength(2)
    expect(FakePeer.instances.every(peer => peer.destroyed)).toBe(true)
  })

  it('does not create a separate room on the visitor computer when a short ID reaches only its own local server', async () => {
    manager = new (PeerManager as any)()
    const create = vi.spyOn(manager!, 'createRoom')
    await expect(manager!.joinRoom('ROOM', useGameStore.getState().localPlayer, SIGNALING_TIERS.indexOf('local'))).rejects.toThrow(/convite/i)
    expect(create).not.toHaveBeenCalled()
    expect(FakePeer.instances).toHaveLength(0)
  })
  it.each(['192.168.1.20', '[2001:db8::20]'])('registers on the invited host %s and port, and does not elect an unrelated local host', async host => {
    manager = new (PeerManager as any)()
    mockDesktop()
    const create = vi.spyOn(manager!, 'createRoom')
    const pending = manager!.joinRoom(encodeLanInvite({ ...await signedLanProof(9002), room: 'ROOM', host }), useGameStore.getState().localPlayer)
    const result = pending.catch(error => error)
    await vi.waitFor(() => expect(FakePeer.instances[0]).toBeDefined())
    const peer = FakePeer.instances[0]
    expect(peer.options).toMatchObject({ host, port: 9002, secure: true })
    peer.emit('error', { type: 'peer-unavailable' })
    expect((await result).message).toMatch(/anfitrião/)
    expect(create).not.toHaveBeenCalled()
    expect(FakePeer.instances).toHaveLength(1)
  })

  it.each(['LAN', 'online'])('waits for the signed DTLS-bound challenge answer before completing %s entry', async route => {
    manager = new (PeerManager as any)()
    mockDesktop()
    const identity = await createEphemeralIdentityForTests()
    const { signature, identityKey, ...fields } = lanProof
    const hostPeerId = fields.signalingPeerId
    const proof = await signLanInvitation('ROOM', { ...fields, hostPeerId }, identity)
    const joining = route === 'LAN'
      ? manager!.joinRoom(encodeLanInvite({ ...proof, room: 'ROOM', host: '192.168.1.20' }), original.localPlayer)
      : manager!.joinAllInvite({ version: 1, room: 'ROOM', signaling: 'render', hostPeerId, hostKeyFp: identity.fingerprint }, original.localPlayer)
    const finished = vi.fn()
    void joining.then(finished, finished)
    await vi.waitFor(() => expect(FakePeer.instances[0]).toBeDefined())
    const guest = FakePeer.instances[0]
    const conn = Object.assign(new EventEmitter(), {
      peer: proof.hostPeerId, open: false, send: vi.fn(), close: vi.fn(),
      peerConnection: {
        addEventListener: vi.fn(),
        localDescription: { sdp: 'a=fingerprint:sha-256 11:11' },
        remoteDescription: { sdp: 'a=fingerprint:sha-256 22:22' },
      },
    })
    Object.assign(guest, { connect: vi.fn(() => conn) })
    guest.emit('open', guest.id)
    expect((guest as any).connect).toHaveBeenCalledWith(proof.hostPeerId, expect.any(Object))
    conn.open = true
    conn.emit('open')
    expect(useGameStore.getState().isConnected).toBe(false)
    const hostSessions = new E2EESessionManager(async () => identity)
    const dtls = { local: 'sha-256:22:22', remote: 'sha-256:11:11' }
    const hostInit = await hostSessions.startHandshake(guest.id, proof.hostPeerId, dtls)
    const receive = (payload: typeof hostInit) => conn.emit('data', {
      type: 'E2EE_HANDSHAKE', senderId: proof.hostPeerId, payload, timestamp: Date.now(),
    })
    await vi.waitFor(() => expect(conn.send).toHaveBeenCalled())
    const clientInit = conn.send.mock.calls.map(([message]) => message).find(message => message.type === 'E2EE_HANDSHAKE').payload
    receive(hostInit)
    await vi.waitFor(() => expect(manager!.getE2EESessionManager().getSession(proof.hostPeerId)).toBeDefined())
    expect(finished).not.toHaveBeenCalled()
    const accepted = await hostSessions.handleHandshake(clientInit, { localId: proof.hostPeerId, remotePeerId: guest.id, dtls })
    if (!accepted.ok || !accepted.reply) throw new Error('Expected a signed challenge response')
    receive(accepted.reply)
    await expect(joining).resolves.toBeUndefined()
    expect(useGameStore.getState().isConnected).toBe(true)
  })
})

describe('activating LAN inside the space', () => {
  async function openSpace() {
    mockDesktop()
    const host: PeerManager = new (PeerManager as any)()
    manager = host
    const room = host.createRoom('ROOM', original.localPlayer, { roomName: 'Escritório' })
    const originalPeer = FakePeer.instances[0]
    originalPeer.emit('open', originalPeer.id)
    await room
    return { host, originalPeer }
  }

  it('activates LAN after expiration and keeps the room ID and name', async () => {
    const { host, originalPeer } = await openSpace()
    const pendingInvite = { isLinked: () => false, close: vi.fn() }
    ;(host as any).manualConnections.add(pendingInvite)
    await expect(host.enableLanHosting()).rejects.toThrow(/expire os convites/i)
    expect(host.expirePendingDirectInvites()).toBe(1)
    expect(pendingInvite.close).toHaveBeenCalledOnce()
    const switching = host.enableLanHosting()
    await Promise.resolve()
    const localPeer = FakePeer.instances[1]
    expect(localPeer.options).toMatchObject({ host: '127.0.0.1', port: 9002 })
    expect(originalPeer.destroyed).toBe(false)
    localPeer.emit('open')
    expect((await switching).map(decodeLanInvite)).toEqual([
      expect.objectContaining({ room: 'ROOM', host: '[2001:db8::20]', port: 9002, hostPeerId: localPeer.id, signalingPeerId: localPeer.id }),
    ])
    expect(originalPeer.destroyed).toBe(true)
    expect(localPeer.id).toMatch(/^lira-ROOM-s-[a-f0-9]{32}-host$/)
    expect(useGameStore.getState()).toMatchObject({
      roomId: 'ROOM', roomName: 'Escritório', signalingTier: 'local',
      connectionHostId: localPeer.id, isHost: true, localPlayer: { id: localPeer.id, isHost: true },
    })
  })

  it('keeps the original session if local registration fails', async () => {
    const { host, originalPeer } = await openSpace()
    const switching = host.enableLanHosting()
    const rejected = expect(switching).rejects.toThrow(/ativar a rede local/i)
    await Promise.resolve()
    FakePeer.instances[1].emit('error')
    await rejected
    expect(FakePeer.instances[1].destroyed).toBe(true)
    expect(originalPeer.destroyed).toBe(false)
    expect(host.getSignalingTier()).toBe('render')
  })

  it('keeps the original session if a player starts joining during activation', async () => {
    const { host, originalPeer } = await openSpace()
    const switching = host.enableLanHosting()
    const rejected = expect(switching).rejects.toThrow(/quando estiver sozinho/i)
    await Promise.resolve()
    originalPeer.connections['lira-ROOM-peer-guest'] = [{}]
    FakePeer.instances[1].emit('open')
    await rejected
    expect(FakePeer.instances[1].destroyed).toBe(true)
    expect(originalPeer.destroyed).toBe(false)
  })
})
