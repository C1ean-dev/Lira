import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PeerManager } from '../../p2p/PeerManager'
import { MediaCallHandler } from '../../p2p/mediaCalls'
import { E2EESessionManager } from '../../crypto/sessionManager'
import {
  createEphemeralIdentityForTests,
  resetLocalIdentityForTests,
} from '../../crypto/identityStore'
import { signCallDtlsSignal } from '../../crypto/mediaE2ee'
import { useGameStore } from '../../store/useGameStore'
import { useMediaStore } from '../../store/useMediaStore'
import { useSecurityStore } from '../../store/useSecurityStore'

vi.mock('../../data/nativeAssets.json', () => ({ default: { categories: [], assets: [] } }))
vi.mock('peerjs', () => ({ default: class {} }))
vi.mock('../../engine/physics/collision', () => ({
  checkCollision: () => false,
  checkZonePresence: () => {},
}))

const originalGame = useGameStore.getState()
const originalMedia = useMediaStore.getState()

function makeAudioStream() {
  const track = { kind: 'audio', id: 'mic-1', readyState: 'live', enabled: true }
  return {
    getTracks: () => [track],
    getAudioTracks: () => [track],
    getVideoTracks: () => [],
  } as any
}

function makeFakePeerCall(peerId: string, metadata?: Record<string, unknown>) {
  const handlers: Record<string, Array<(...args: any[]) => void>> = {}
  return {
    peer: peerId,
    connectionId: `mc_${peerId}_${Math.random().toString(36).slice(2, 7)}`,
    metadata,
    answer: vi.fn(),
    close: vi.fn(() => {
      handlers.close?.forEach((fn) => fn())
    }),
    on: vi.fn((event: string, cb: (...args: any[]) => void) => {
      handlers[event] ??= []
      handlers[event].push(cb)
    }),
    peerConnection: {
      connectionState: 'connected',
      iceConnectionState: 'connected',
      getSenders: () => [{ track: { kind: 'audio' } }],
      getReceivers: () => [{ track: { kind: 'audio' } }],
      getTransceivers: () => [],
      addEventListener: vi.fn(),
      close: vi.fn(),
    },
  } as any
}

describe('Warn-only low-integrity call participation', () => {
  let pm: any

  beforeEach(() => {
    vi.useFakeTimers()
    resetLocalIdentityForTests()
    useSecurityStore.getState().reset()
    vi.stubGlobal(
      'MediaStream',
      class {
        constructor(public tracks: any[] = []) {}
        getTracks() {
          return this.tracks
        }
        getAudioTracks() {
          return this.tracks.filter((t) => t.kind === 'audio')
        }
        getVideoTracks() {
          return this.tracks.filter((t) => t.kind === 'video')
        }
      }
    )

    pm = new (PeerManager as any)()
    pm.peer = {
      id: 'local-peer',
      destroyed: false,
      on: vi.fn(),
      call: vi.fn((targetId: string, _stream: any, opts: any) =>
        makeFakePeerCall(targetId, opts?.metadata)
      ),
    }
    pm.roomCode = 'ROOM1'
    pm.isHost = false

    const baseLocal = {
      ...originalGame.localPlayer,
      id: 'local-peer',
      name: 'LocalUser',
      currentZoneId: 'zone-1',
    }
    useGameStore.setState({
      localPlayer: baseLocal,
      remotePlayers: {
        'peer-bob': {
          ...baseLocal,
          id: 'peer-bob',
          gameId: 'u-bob',
          name: 'Bob',
          e2eeVersion: 2,
          currentZoneId: 'zone-1',
        },
      },
      callStates: {},
    })
    useMediaStore.setState({
      ...originalMedia,
      localStream: makeAudioStream(),
      isMuted: false,
      isScreenSharing: false,
    })
  })

  afterEach(() => {
    pm.disconnect?.()
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    resetLocalIdentityForTests()
    useSecurityStore.getState().reset()
    useGameStore.setState(originalGame)
    useMediaStore.setState(originalMedia)
  })

  it('keeps connection open on timestamp_skew handshake failure, deduplicates alerts, and allows unprotected call', async () => {
    const localId = await createEphemeralIdentityForTests()
    const bobId = await createEphemeralIdentityForTests()
    pm.localIdentity = localId
    pm.e2eeSessions = new E2EESessionManager(async () => localId)
    vi.spyOn(pm.mediaE2EE, 'isAvailable').mockReturnValue(true)

    const directConn = {
      peer: 'peer-bob',
      open: true,
      send: vi.fn(),
      close: vi.fn(),
    }
    pm.connections.set('peer-bob', directConn)

    const bobMgr = new E2EESessionManager(async () => bobId)
    const init = await bobMgr.startHandshake('local-peer', 'peer-bob')
    const skewedPayload = { ...init, timestamp: Date.now() - 600_000 }

    await pm.handleIncomingE2EEHandshake(skewedPayload, 'peer-bob')
    await pm.handleIncomingE2EEHandshake(skewedPayload, 'peer-bob')

    // Does NOT close the data connection or disconnect the room
    expect(directConn.close).not.toHaveBeenCalled()
    expect(pm.peer).not.toBeNull()

    // Deduplicated alert with clear warning
    const alerts = useSecurityStore.getState().alerts
    expect(alerts).toHaveLength(1)
    expect(alerts[0].reason).toBe('timestamp_skew')
    expect(alerts[0].message).toContain('Bob')
    expect(useSecurityStore.getState().peers['peer-bob']?.status).toBe('mitm_blocked')

    // Outgoing zone call proceeds immediately without SFrame (e2eeMedia: false)
    vi.advanceTimersByTime(16)
    expect(pm.peer.call).toHaveBeenCalledTimes(1)
    expect(pm.peer.call.mock.calls[0][2]?.metadata).toEqual({ e2eeMedia: false })
    expect(useSecurityStore.getState().peers['peer-bob']?.mediaEncrypted).toBe(false)
    expect(pm.mediaCalls.has('peer-bob')).toBe(true)

    // Explicit attachCallSecurity in unprotected mode returns true
    const extraCall = makeFakePeerCall('peer-bob', { e2eeMedia: false })
    expect(pm.attachCallSecurity('peer-bob', extraCall, 'main')).toBe(true)
  })

  it('blocks calls when a pinned contact changes key and disconnects from a host with the wrong key', async () => {
    const localId = await createEphemeralIdentityForTests()
    const realHostId = await createEphemeralIdentityForTests()
    const impostorHostId = await createEphemeralIdentityForTests()
    const pinnedBobOld = await createEphemeralIdentityForTests()
    const bobNew = await createEphemeralIdentityForTests()

    pm.localIdentity = localId
    pm.e2eeSessions = new E2EESessionManager(async () => localId)
    pm.expectedHostFingerprint = realHostId.fingerprint
    vi.spyOn(pm.mediaE2EE, 'isAvailable').mockReturnValue(true)

    const hostPeerId = 'lira-ROOM1-host'
    useGameStore.setState({
      connectionHostId: hostPeerId,
      remotePlayers: {
        ...useGameStore.getState().remotePlayers,
        [hostPeerId]: {
          ...originalGame.localPlayer,
          id: hostPeerId,
          name: 'HostReal',
          isHost: true,
          e2eeVersion: 2,
          currentZoneId: 'zone-1',
        },
      },
      friends: ['u-bob'],
      friendProfiles: {
        'u-bob': {
          id: 'u-bob',
          actualUserId: 'u-bob',
          name: 'Bob',
          identityKey: pinnedBobOld.publicKeyB64,
          identityKeyFingerprint: pinnedBobOld.fingerprint,
          identityKeyVerified: true,
        },
      },
    })

    const hostConn = { peer: hostPeerId, open: true, send: vi.fn(), close: vi.fn() }
    const bobConn = { peer: 'peer-bob', open: true, send: vi.fn(), close: vi.fn() }
    pm.connections.set(hostPeerId, hostConn)
    pm.connections.set('peer-bob', bobConn)
    const disconnectSpy = vi.spyOn(pm, 'disconnect')
    expect(pm.sendToPeer(hostConn, { type: 'PLAYER_JOIN', senderId: 'local-peer', timestamp: Date.now(),
      payload: { player: useGameStore.getState().localPlayer } })).toBe(false)
    expect(hostConn.send).not.toHaveBeenCalled()

    const bobNewMgr = new E2EESessionManager(async () => bobNew)
    const bobInit = await bobNewMgr.startHandshake('local-peer', 'peer-bob')
    await pm.handleIncomingE2EEHandshake(bobInit, 'peer-bob')

    expect(disconnectSpy).not.toHaveBeenCalled()
    expect(bobConn.close).not.toHaveBeenCalled()
    expect(useSecurityStore.getState().peers['peer-bob']?.status).toBe('key_changed')
    expect(pm.shouldDeferCallForE2EE('peer-bob')).toBe(true)
    vi.advanceTimersByTime(50)
    expect(pm.mediaCalls.has('peer-bob')).toBe(false)

    const impostorMgr = new E2EESessionManager(async () => impostorHostId)
    const hostInit = await impostorMgr.startHandshake('local-peer', hostPeerId)
    await pm.handleIncomingE2EEHandshake(hostInit, hostPeerId)
    expect(disconnectSpy).toHaveBeenCalledOnce()
    expect(hostConn.close).toHaveBeenCalled()
    expect(pm.mediaCalls.has(hostPeerId)).toBe(false)
    expect(useSecurityStore.getState().alerts.map((a) => a.reason)).toEqual(
      expect.arrayContaining(['host_key_mismatch', 'pinned_key_changed'])
    )
  })

  it('handles asymmetric fallback: accepts incoming unprotected call and redials unprotected when SFrame fails integrity', async () => {
    vi.spyOn(pm.mediaE2EE, 'isAvailable').mockReturnValue(true)
    const callHandlers: Record<string, (...args: any[]) => void> = {}
    pm.peer.on = vi.fn((evt: string, cb: (...args: any[]) => void) => {
      callHandlers[evt] = cb
    })
    pm.setupPeerListeners()

    // 1) Incoming call explicitly marked unprotected (e2eeMedia: false)
    const unprotectedIncoming = makeFakePeerCall('peer-bob', { e2eeMedia: false })
    callHandlers.call(unprotectedIncoming)

    expect(unprotectedIncoming.close).not.toHaveBeenCalled()
    expect(unprotectedIncoming.answer).toHaveBeenCalledTimes(1)
    expect(pm.mediaCalls.get('peer-bob')).toBe(unprotectedIncoming)
    expect(
      useSecurityStore.getState().alerts.some((a) => a.peerId === 'peer-bob')
    ).toBe(true)

    // 2) Reset and test incoming SFrame call (e2eeMedia: true) when peer failed integrity
    pm.mediaCalls.clear()
    useSecurityStore.getState().reset()
    pm.integrityFailedPeers.add('peer-bob')
    useSecurityStore.getState().setPeerSecurity('peer-bob', {
      status: 'mitm_blocked',
      reason: 'Timestamp do handshake E2EE fora da janela permitida.',
    })
    useSecurityStore.getState().recordAlert({
      peerId: 'peer-bob',
      reason: 'timestamp_skew',
      message: 'Bob: Timestamp fora da janela.',
    })

    const sframeIncoming = makeFakePeerCall('peer-bob', { e2eeMedia: true })
    callHandlers.call(sframeIncoming)

    // Closes SFrame-only call and dials back with e2eeMedia: false
    expect(sframeIncoming.close).toHaveBeenCalledTimes(1)
    expect(sframeIncoming.answer).not.toHaveBeenCalled()
    vi.advanceTimersByTime(16)
    expect(pm.peer.call).toHaveBeenCalledTimes(1)
    expect(pm.peer.call.mock.calls[0][2]?.metadata).toEqual({ e2eeMedia: false })
  })

  it('warns without closing the active call on invalid E2EE_CALL_SIGNAL', async () => {
    const localId = await createEphemeralIdentityForTests()
    const bobId = await createEphemeralIdentityForTests()
    const wrongId = await createEphemeralIdentityForTests()

    const localE2ee = new E2EESessionManager(async () => localId)
    const bobE2ee = new E2EESessionManager(async () => bobId)
    const bobInit = await bobE2ee.startHandshake('local-peer', 'peer-bob')
    await localE2ee.handleHandshake(bobInit, {
      localId: 'local-peer',
      remotePeerId: 'peer-bob',
    })

    pm.localIdentity = localId
    pm.e2eeSessions = localE2ee
    const activeCall = makeFakePeerCall('peer-bob')
    pm.mediaCalls.set('peer-bob', activeCall)

    const forgedSig = await signCallDtlsSignal(
      wrongId,
      'peer-bob',
      'local-peer',
      activeCall.connectionId,
      'sha-256:11:22:33',
      'main'
    )
    await pm.handleIncomingCallSignal('peer-bob', forgedSig)

    expect(activeCall.close).not.toHaveBeenCalled()
    expect(pm.mediaCalls.get('peer-bob')).toBe(activeCall)
    expect(useSecurityStore.getState().peers['peer-bob']?.status).toBe('mitm_blocked')
    expect(useSecurityStore.getState().peers['peer-bob']?.callDtlsVerified).toBe(false)
    expect(
      useSecurityStore.getState().alerts.some((a) => a.reason === 'invalid_signature')
    ).toBe(true)
  })

  it('warns and allows immediate unprotected call for legacy peer and unavailable local SFrame', () => {
    // 1) Legacy peer (e2eeVersion: 0)
    vi.spyOn(pm.mediaE2EE, 'isAvailable').mockReturnValue(true)
    useGameStore.setState({
      remotePlayers: {
        'peer-legacy': {
          ...originalGame.localPlayer,
          id: 'peer-legacy',
          name: 'LegacyBob',
          e2eeVersion: 0,
          currentZoneId: 'zone-1',
        },
      },
    })

    pm.checkZoneCallEligibility(useGameStore.getState().remotePlayers['peer-legacy'])
    vi.advanceTimersByTime(16)

    expect(pm.peer.call).toHaveBeenCalledTimes(1)
    expect(pm.peer.call.mock.calls[0][2]?.metadata).toEqual({ e2eeMedia: false })
    expect(useSecurityStore.getState().peers['peer-legacy']?.status).toBe('legacy')
    expect(
      useSecurityStore.getState().alerts.some((a) => a.reason === 'call_e2ee_legacy_peer')
    ).toBe(true)

    // 2) Unavailable local SFrame
    pm.mediaCalls.clear()
    useSecurityStore.getState().reset()
    vi.mocked(pm.mediaE2EE.isAvailable).mockReturnValue(false)
    useGameStore.setState({
      remotePlayers: {
        'peer-modern': {
          ...originalGame.localPlayer,
          id: 'peer-modern',
          name: 'ModernAlice',
          e2eeVersion: 2,
          currentZoneId: 'zone-1',
        },
      },
    })

    pm.checkZoneCallEligibility(useGameStore.getState().remotePlayers['peer-modern'])
    vi.advanceTimersByTime(16)

    expect(pm.peer.call).toHaveBeenCalledTimes(2)
    expect(pm.peer.call.mock.calls[1][2]?.metadata).toEqual({ e2eeMedia: false })
    expect(
      useSecurityStore.getState().alerts.some((a) => a.reason === 'call_e2ee_unavailable')
    ).toBe(true)
  })

  it('falls back to unprotected call and warns when a modern peer never completes E2EE handshake within grace timeout', () => {
    vi.spyOn(pm.mediaE2EE, 'isAvailable').mockReturnValue(true)
    const remote = useGameStore.getState().remotePlayers['peer-bob']

    pm.checkZoneCallEligibility(remote)
    vi.advanceTimersByTime(16)
    // Initially defers while waiting for handshake
    expect(pm.peer.call).not.toHaveBeenCalled()

    // After grace timeout (2500ms) + zone timer (16ms), dials unprotected and warns
    vi.advanceTimersByTime(2550)
    expect(pm.peer.call).toHaveBeenCalledTimes(1)
    expect(pm.peer.call.mock.calls[0][2]?.metadata).toEqual({ e2eeMedia: false })
    expect(
      useSecurityStore.getState().alerts.some((a) => a.peerId === 'peer-bob')
    ).toBe(true)
  })

  it('allows incoming unprotected fallback call to replace a pending protected outgoing call (glare resolution)', () => {
    const existingProtected = makeFakePeerCall('peer-bob', { e2eeMedia: true })
    ;(existingProtected as any).__dir = 'out'
    const mediaCalls = new Map<string, any>([['peer-bob', existingProtected]])

    const incomingUnprotected = makeFakePeerCall('peer-bob', { e2eeMedia: false })
    MediaCallHandler.handleIncomingCall({
      call: incomingUnprotected,
      myId: 'z-local-wins-glare',
      mediaCalls,
      endMediaCallWithPeer: vi.fn(),
    })

    expect(existingProtected.close).toHaveBeenCalledTimes(1)
    expect(incomingUnprotected.answer).toHaveBeenCalledTimes(1)
    expect(mediaCalls.get('peer-bob')).toBe(incomingUnprotected)
  })
})
