import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import {
  installRtcTransportPriority,
  preparePeerTransport,
  snapshotPeerTransport,
  restorePeerTransport,
  setPeerVoiceRelayUpgradeHandler,
  getConnectionTransportInfo,
  observeVoiceRoute,
  TURN_ICE_RESTART_TIMEOUT_MS,
} from '../../p2p/rtcTransportPriority'
import { MediaCallHandler, MBB_SWITCH_TIMEOUT_MS } from '../../p2p/mediaCalls'
import { PeerManager } from '../../p2p/PeerManager'
import { useGameStore } from '../../store/useGameStore'
import { useMediaStore } from '../../store/useMediaStore'
import { useNetworkQualityStore } from '../../store/useNetworkQualityStore'
import { useSecurityStore } from '../../store/useSecurityStore'
import { createEphemeralIdentityForTests } from '../../crypto/identityStore'
import { signCallDtlsSignal } from '../../crypto/mediaE2ee'
import { E2EESessionManager } from '../../crypto/sessionManager'

const stun = [{ urls: 'stun:discovery.example:3478' }]
const cloudflare = [{ urls: 'turn:turn.cloudflare.com:3478?transport=udp', username: 'cf', credential: 'cred' }]
const metered = [{ urls: 'turn:global.relay.metered.ca:80', username: 'mt', credential: 'cred' }]

class MockTrack {
  kind: 'audio' | 'video'
  readyState = 'live'
  enabled = true
  muted = false
  id: string
  constructor(kind: 'audio' | 'video' = 'audio', id = `${kind}-${Math.random().toString(36).slice(2, 6)}`) {
    this.kind = kind
    this.id = id
  }
  stop() {
    this.readyState = 'ended'
  }
}

class MockMediaStream {
  tracks: MockTrack[]
  constructor(tracks: MockTrack[] = [new MockTrack('audio')]) {
    this.tracks = tracks
  }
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

class MockPeerConnection extends EventTarget {
  connectionState = 'new'
  iceConnectionState = 'new'
  signalingState = 'stable'
  localDescription: any = null
  remoteDescription: any = { type: 'answer', sdp: 'initial' }
  senders: any[] = [{ track: new MockTrack('audio'), getParameters: () => ({}), setParameters: async () => {} }]
  receivers: any[] = []
  setConfiguration = vi.fn()
  getConfiguration = () => ({ iceServers: stun, iceTransportPolicy: 'all' })
  createOffer = vi.fn(async () => ({ type: 'offer', sdp: 'restart-offer' }))
  createAnswer = vi.fn(async () => ({ type: 'answer', sdp: 'restart-answer' }))
  setLocalDescription = vi.fn(async (sdp) => { this.localDescription = sdp })
  setRemoteDescription = vi.fn(async (sdp) => { this.remoteDescription = sdp })
  getSenders = () => this.senders
  getReceivers = () => this.receivers
  getTransceivers = () => []
  setIceState(state: string) {
    this.iceConnectionState = state
    this.connectionState = state === 'connected' || state === 'completed' ? 'connected' : state
    this.dispatchEvent(new Event('iceconnectionstatechange'))
    this.dispatchEvent(new Event('connectionstatechange'))
  }
}

class MockMediaConnection extends EventEmitter {
  peer: string
  connectionId: string
  type = 'media'
  metadata: any
  options: any
  peerConnection: MockPeerConnection
  open = true
  closed = false
  answer = vi.fn()
  close = vi.fn(() => {
    if (this.closed) return
    this.closed = true
    this.open = false
    this.emit('close')
  })
  constructor(peer: string, connectionId: string, metadata: any = {}, incoming = false) {
    super()
    this.peer = peer
    this.connectionId = connectionId
    this.metadata = metadata
    this.options = incoming ? { _payload: { liraIcePriorityVersion: 1 } } : {}
    this.peerConnection = new MockPeerConnection()
  }
  emitReady(stream = new MockMediaStream()) {
    this.peerConnection.receivers = [{ track: stream.getAudioTracks()[0] }]
    this.peerConnection.setIceState('connected')
    this.emit('stream', stream)
    return stream
  }
}

const originalGame = useGameStore.getState()
const originalMedia = useMediaStore.getState()

function resetPeerManagerInternals(pm: PeerManager) {
  const anyPm = pm as any
  anyPm.peer = null
  anyPm.mediaCalls = new Map()
  anyPm.liveVoiceCalls = new Map()
  anyPm.incomingLiveVoiceCalls = new Map()
  anyPm.connections = new Map()
  anyPm.isIntentionalDisconnect = false
  anyPm.autoTurnUpgradeState?.clear?.()
  anyPm.protectedCallIds?.clear?.()
  anyPm.verifiedDtlsCallIds?.clear?.()
  anyPm.pendingCallDtlsSigs?.clear?.()
  anyPm.sentCallDtlsSigs?.clear?.()
  anyPm.e2eeSessions = null
  anyPm.mediaE2EE = null
  anyPm.localIdentity = null
}

describe('Make-Before-Break unified transport switching', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    ;(globalThis as any).MediaStream = MockMediaStream
    useSecurityStore.getState().reset()
    useNetworkQualityStore.getState().clearAll()
    useGameStore.setState({
      ...originalGame,
      localPlayer: { ...originalGame.localPlayer, id: 'local-peer', name: 'Local', currentZoneId: 'zone-1' },
      remotePlayers: {
        'remote-peer': { ...originalGame.localPlayer, id: 'remote-peer', name: 'Remote', currentZoneId: 'zone-1' },
      },
      callStates: { 'remote-peer': 'connected' },
    })
    useMediaStore.setState({
      ...originalMedia,
      localStream: new MockMediaStream([new MockTrack('audio', 'local-mic')]) as any,
      isMuted: false,
      isScreenSharing: false,
      peerStreams: {},
    })
    resetPeerManagerInternals(PeerManager.getInstance())
  })

  afterEach(() => {
    MediaCallHandler.cancelAllStandbyCalls?.('test-cleanup')
    resetPeerManagerInternals(PeerManager.getInstance())
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.restoreAllMocks()
    useGameStore.setState(originalGame)
    useMediaStore.setState(originalMedia)
    useNetworkQualityStore.getState().clearAll()
    useSecurityStore.getState().reset()
  })

  function createMockPeer() {
    const issuedCalls: MockMediaConnection[] = []
    const configsObserved: any[] = []
    const baseConfig = { iceServers: stun, iceTransportPolicy: 'all' }
    const send = vi.fn()
    const peer: any = Object.assign(new EventEmitter(), {
      id: 'local-peer',
      destroyed: false,
      options: { config: baseConfig },
      socket: { send },
      getConnection: (pid: string, cid?: string) => issuedCalls.find((c) => c.peer === pid && (!cid || c.connectionId === cid)),
      _handleMessage: vi.fn(),
      _addConnection: vi.fn(),
      call: vi.fn((remoteId: string, _stream: any, callOptions?: any) => {
        configsObserved.push(peer.options.config)
        const mc = new MockMediaConnection(remoteId, `mc_${issuedCalls.length + 1}`, callOptions?.metadata || {})
        issuedCalls.push(mc)
        peer._addConnection(remoteId, mc)
        return mc
      }),
    })
    const load = vi.fn(async () => cloudflare)
    installRtcTransportPriority(peer, { cloudflare: load, metered, discovery: stun })
    return { peer, issuedCalls, configsObserved, baseConfig, load, send }
  }

  it('keeps active P2P call open until standby TURN call is ready, then swaps atomically and closes old call', async () => {
    const { peer, issuedCalls, configsObserved } = createMockPeer()
    const pm = PeerManager.getInstance() as any
    pm.peer = peer
    vi.spyOn(pm, 'attachCallSecurity').mockReturnValue(true)
    vi.spyOn(pm, 'canStartProtectedCall').mockReturnValue(true)

    const oldCall = new MockMediaConnection('remote-peer', 'mc_old')
    const oldStream = new MockMediaStream([new MockTrack('audio', 'old-audio')])
    pm.mediaCalls.set('remote-peer', oldCall)
    useMediaStore.getState().setPeerStream('remote-peer', oldStream as any)
    useNetworkQualityStore.getState().setPeerQuality('remote-peer', {
      route: 'direct',
      transportPreference: 'auto',
      isSwitchingTransport: false,
    })

    const switchPromise = pm.switchPeerConnectionTransport('remote-peer', 'turn')
    await vi.advanceTimersByTimeAsync(0)

    expect(issuedCalls).toHaveLength(1)
    const standbyCall = issuedCalls[0]
    expect(standbyCall.metadata).toEqual(
      expect.objectContaining({
        kind: 'main',
        liraTransportSwitch: 'turn',
        replacesConnectionId: 'mc_old',
        switchSource: 'manual',
      })
    )
    expect(configsObserved[0]).toEqual(
      expect.objectContaining({ iceServers: cloudflare, iceTransportPolicy: 'relay' })
    )

    // While negotiating, old call is STILL active and unclosed
    expect(oldCall.close).not.toHaveBeenCalled()
    expect(pm.mediaCalls.get('remote-peer')).toBe(oldCall)
    expect(useMediaStore.getState().peerStreams['remote-peer']).toBe(oldStream)
    expect(useNetworkQualityStore.getState().peerQualities['remote-peer']?.isSwitchingTransport).toBe(true)

    // Standby call finishes ICE + remote stream
    const newStream = standbyCall.emitReady(new MockMediaStream([new MockTrack('audio', 'turn-audio')]))
    await vi.advanceTimersByTimeAsync(0)

    const result = await switchPromise
    expect(result).toEqual({ ok: true, route: 'turn', turnProvider: 'cloudflare' })
    expect(pm.mediaCalls.get('remote-peer')).toBe(standbyCall)
    expect(useMediaStore.getState().peerStreams['remote-peer']).toBe(newStream)
    expect(oldCall.close).toHaveBeenCalledTimes(1)
    expect(standbyCall.close).not.toHaveBeenCalled()
    expect(useNetworkQualityStore.getState().peerQualities['remote-peer']).toEqual(
      expect.objectContaining({
        route: 'turn',
        turnProvider: 'cloudflare',
        transportPreference: 'turn',
        isSwitchingTransport: false,
      })
    )

    standbyCall.peerConnection.setIceState('disconnected')
    await vi.advanceTimersByTimeAsync(TURN_ICE_RESTART_TIMEOUT_MS + 150 + 16)
    expect(issuedCalls).toHaveLength(2)
    expect(pm.mediaCalls.get('remote-peer')).toBe(issuedCalls[1])
    expect(configsObserved[1]).toEqual(
      expect.objectContaining({ iceServers: cloudflare, iceTransportPolicy: 'relay' })
    )
    expect(getConnectionTransportInfo(issuedCalls[1])?.manualOverride).toBe('turn')
  })

  it('rolls back cleanly on standby failure or timeout without ever dropping the active P2P call', async () => {
    const { peer, issuedCalls } = createMockPeer()
    const pm = PeerManager.getInstance() as any
    pm.peer = peer
    vi.spyOn(pm, 'attachCallSecurity').mockReturnValue(true)

    const oldCall = new MockMediaConnection('remote-peer', 'mc_old')
    const oldStream = new MockMediaStream([new MockTrack('audio', 'old-audio')])
    pm.mediaCalls.set('remote-peer', oldCall)
    useMediaStore.getState().setPeerStream('remote-peer', oldStream as any)
    useNetworkQualityStore.getState().setPeerQuality('remote-peer', {
      route: 'direct',
      transportPreference: 'auto',
      isSwitchingTransport: false,
    })

    // Case 1: ICE fails on standby TURN call (Cloudflare fails -> Metered fallback fails -> MBB aborts)
    const failPromise = pm.switchPeerConnectionTransport('remote-peer', 'turn')
    await vi.advanceTimersByTimeAsync(0)
    const failedStandby = issuedCalls[0]
    failedStandby.peerConnection.setIceState('failed')
    await vi.advanceTimersByTimeAsync(0)
    failedStandby.peerConnection.setIceState('failed')
    await vi.advanceTimersByTimeAsync(0)

    expect(await failPromise).toEqual({ ok: false, reason: 'switch_failed' })
    expect(failedStandby.close).toHaveBeenCalledTimes(1)
    expect(oldCall.close).not.toHaveBeenCalled()
    expect(pm.mediaCalls.get('remote-peer')).toBe(oldCall)
    expect(useMediaStore.getState().peerStreams['remote-peer']).toBe(oldStream)
    expect(useNetworkQualityStore.getState().peerQualities['remote-peer']).toEqual(
      expect.objectContaining({
        route: 'direct',
        transportPreference: 'auto',
        isSwitchingTransport: false,
      })
    )

    // Snapshot restored: subsequent regular call is NOT pinned to TURN
    const afterFailureCall = peer.call('remote-peer', {} as any)
    expect(getConnectionTransportInfo(afterFailureCall)?.manualOverride).toBeUndefined()

    // Case 2: Timeout on standby TURN call
    const timeoutPromise = pm.switchPeerConnectionTransport('remote-peer', 'turn')
    await vi.advanceTimersByTimeAsync(0)
    const timedOutStandby = issuedCalls[2]
    await vi.advanceTimersByTimeAsync(MBB_SWITCH_TIMEOUT_MS + 10)

    expect(await timeoutPromise).toEqual({ ok: false, reason: 'switch_timeout' })
    expect(timedOutStandby.close).toHaveBeenCalledTimes(1)
    expect(oldCall.close).not.toHaveBeenCalled()
    expect(pm.mediaCalls.get('remote-peer')).toBe(oldCall)
    expect(useNetworkQualityStore.getState().peerQualities['remote-peer']?.transportPreference).toBe('auto')
    expect(useNetworkQualityStore.getState().peerQualities['remote-peer']?.isSwitchingTransport).toBe(false)
  })

  it('rolls back TURN -> P2P failure while keeping active TURN call and TURN config intact', async () => {
    const { peer, issuedCalls, configsObserved, load } = createMockPeer()
    const pm = PeerManager.getInstance() as any
    pm.peer = peer
    vi.spyOn(pm, 'attachCallSecurity').mockReturnValue(true)

    await preparePeerTransport(peer, 'remote-peer', 'turn', true)
    const activeTurnCall = peer.call('remote-peer', {} as any)
    activeTurnCall.peerConnection.setIceState('connected')
    pm.mediaCalls.set('remote-peer', activeTurnCall)
    const turnStream = new MockMediaStream([new MockTrack('audio', 'turn-audio')])
    useMediaStore.getState().setPeerStream('remote-peer', turnStream as any)
    useNetworkQualityStore.getState().setPeerQuality('remote-peer', {
      route: 'turn',
      turnProvider: 'cloudflare',
      transportPreference: 'turn',
      isSwitchingTransport: false,
    })
    load.mockClear()

    const switchPromise = pm.switchPeerConnectionTransport('remote-peer', 'direct')
    await vi.advanceTimersByTimeAsync(0)

    const standbyDirect = issuedCalls[1]
    expect(standbyDirect.metadata.liraTransportSwitch).toBe('direct')
    standbyDirect.peerConnection.setIceState('failed')
    await vi.advanceTimersByTimeAsync(0)

    expect(await switchPromise).toEqual({ ok: false, reason: 'switch_failed' })
    expect(activeTurnCall.close).not.toHaveBeenCalled()
    expect(pm.mediaCalls.get('remote-peer')).toBe(activeTurnCall)
    expect(useMediaStore.getState().peerStreams['remote-peer']).toBe(turnStream)
    expect(useNetworkQualityStore.getState().peerQualities['remote-peer']).toEqual(
      expect.objectContaining({
        route: 'turn',
        turnProvider: 'cloudflare',
        transportPreference: 'turn',
        isSwitchingTransport: false,
      })
    )

    // Snapshot restored to TURN
    const nextCall = peer.call('remote-peer', {} as any)
    expect(configsObserved[configsObserved.length - 1]).toEqual(
      expect.objectContaining({ iceServers: cloudflare, iceTransportPolicy: 'relay' })
    )
    expect(getConnectionTransportInfo(nextCall)?.manualOverride).toBe('turn')
  })

  it('handles incoming MBB calls on receiver without glare-dropping or closing active call prematurely', async () => {
    const mediaCalls = new Map<string, any>()
    const existingCall = new MockMediaConnection('alpha-peer', 'mc_existing')
    ;(existingCall as any).__dir = 'out'
    mediaCalls.set('alpha-peer', existingCall)
    const oldStream = new MockMediaStream([new MockTrack('audio', 'old-in')])
    useMediaStore.getState().setPeerStream('alpha-peer', oldStream as any)

    useGameStore.setState({
      localPlayer: { ...originalGame.localPlayer, id: 'zzz-receiver', name: 'Receiver', currentZoneId: 'zone-1' },
      remotePlayers: {
        'alpha-peer': { ...originalGame.localPlayer, id: 'alpha-peer', name: 'Alpha', currentZoneId: 'zone-1' },
      },
    })

    const onPromoted = vi.fn()
    const onFailed = vi.fn()

    // Even with myId > call.peer (normal glare would drop), MBB incoming call is accepted in standby
    const incomingMbb = new MockMediaConnection(
      'alpha-peer',
      'mc_mbb_in',
      { kind: 'main', liraTransportSwitch: 'turn', replacesConnectionId: 'mc_existing', switchSource: 'manual' },
      true
    )

    MediaCallHandler.handleIncomingCall({
      call: incomingMbb as any,
      myId: 'zzz-receiver',
      mediaCalls,
      endMediaCallWithPeer: (pid) => MediaCallHandler.endMediaCall(mediaCalls, pid),
      enforceAuthorization: true,
      onIncomingStandbyPromoted: onPromoted,
      onIncomingStandbyFailed: onFailed,
    })

    expect(incomingMbb.answer).toHaveBeenCalledTimes(1)
    expect(existingCall.close).not.toHaveBeenCalled()
    expect(mediaCalls.get('alpha-peer')).toBe(existingCall)
    expect(MediaCallHandler.hasStandbyCall('alpha-peer')).toBe(true)

    // When incoming standby becomes ready, it atomically promotes and closes existingCall
    const newStream = incomingMbb.emitReady(new MockMediaStream([new MockTrack('audio', 'new-in')]))
    await vi.advanceTimersByTimeAsync(0)

    expect(onPromoted).toHaveBeenCalledTimes(1)
    expect(onFailed).not.toHaveBeenCalled()
    expect(mediaCalls.get('alpha-peer')).toBe(incomingMbb)
    expect(useMediaStore.getState().peerStreams['alpha-peer']).toBe(newStream)
    expect(existingCall.close).toHaveBeenCalledTimes(1)

    // Second incoming MBB that fails keeps the now-active incomingMbb call intact and fires onFailed
    const failingMbb = new MockMediaConnection(
      'alpha-peer',
      'mc_mbb_fail',
      { kind: 'main', liraTransportSwitch: 'direct', replacesConnectionId: 'mc_mbb_in', switchSource: 'manual' },
      true
    )
    MediaCallHandler.handleIncomingCall({
      call: failingMbb as any,
      myId: 'zzz-receiver',
      mediaCalls,
      endMediaCallWithPeer: (pid) => MediaCallHandler.endMediaCall(mediaCalls, pid),
      enforceAuthorization: true,
      onIncomingStandbyPromoted: onPromoted,
      onIncomingStandbyFailed: onFailed,
    })
    failingMbb.peerConnection.setIceState('failed')
    await vi.advanceTimersByTimeAsync(0)

    expect(onFailed).toHaveBeenCalledWith('switch_failed')
    expect(failingMbb.close).toHaveBeenCalledTimes(1)
    expect(incomingMbb.close).not.toHaveBeenCalled()
    expect(mediaCalls.get('alpha-peer')).toBe(incomingMbb)
  })

  it('runs automatic TURN upgrade via MBB without setting manualOverride and handles voice relay handler for both originator and callee', async () => {
    const { peer, issuedCalls } = createMockPeer()
    const pm = PeerManager.getInstance() as any
    pm.peer = peer
    vi.spyOn(pm, 'attachCallSecurity').mockReturnValue(true)

    const p2pCall = new MockMediaConnection('remote-peer', 'mc_p2p')
    pm.mediaCalls.set('remote-peer', p2pCall)
    useNetworkQualityStore.getState().setPeerQuality('remote-peer', {
      route: 'direct',
      transportPreference: 'auto',
      isSwitchingTransport: false,
    })

    // Register voice relay handler on peer
    const upgradeHandler = vi.fn(async (pid: string, reason: string) =>
      pm.requestAutomaticTurnUpgrade(pid, p2pCall.peerConnection, reason)
    )
    setPeerVoiceRelayUpgradeHandler(peer, upgradeHandler)

    // Callee connection (!originator) with sustained packet loss invokes MBB handler instead of conn.close()
    const calleeConn = new MockMediaConnection('remote-peer', 'mc_callee', {}, true)
    peer._addConnection('remote-peer', calleeConn)
    calleeConn.peerConnection.setIceState('connected')

    for (let i = 0; i <= 3; i++) {
      if (i > 0) await vi.advanceTimersByTimeAsync(10_000)
      observeVoiceRoute(calleeConn as any, {
        pairId: 'direct',
        relayed: false,
        rttMs: 25,
        inbound: { id: 'audio', timestamp: Date.now(), packets: 500 * i, lost: 85 * i },
      })
      await vi.advanceTimersByTimeAsync(0)
    }

    expect(upgradeHandler).toHaveBeenCalledWith('remote-peer', 'sustained_voice_loss')
    expect(calleeConn.close).not.toHaveBeenCalled()
    expect(issuedCalls).toHaveLength(1)
    const autoTurnCall = issuedCalls[0]
    expect(autoTurnCall.metadata.switchSource).toBe('auto')
    // Non-manual upgrade does NOT set manualOverride
    expect(getConnectionTransportInfo(autoTurnCall)?.manualOverride).toBeUndefined()

    autoTurnCall.emitReady()
    await vi.advanceTimersByTimeAsync(0)

    expect(pm.mediaCalls.get('remote-peer')).toBe(autoTurnCall)
    expect(useNetworkQualityStore.getState().peerQualities['remote-peer']).toEqual(
      expect.objectContaining({
        route: 'turn',
        turnProvider: 'cloudflare',
        transportPreference: 'auto',
        isSwitchingTransport: false,
      })
    )
  })

  it('cancels in-flight standby calls when leaving the zone or ending the call', async () => {
    const { peer, issuedCalls } = createMockPeer()
    const pm = PeerManager.getInstance() as any
    pm.peer = peer
    vi.spyOn(pm, 'attachCallSecurity').mockReturnValue(true)

    const oldCall = new MockMediaConnection('remote-peer', 'mc_old')
    pm.mediaCalls.set('remote-peer', oldCall)

    const switchPromise = pm.switchPeerConnectionTransport('remote-peer', 'turn')
    await vi.advanceTimersByTimeAsync(0)
    const standbyCall = issuedCalls[0]
    expect(MediaCallHandler.hasStandbyCall('remote-peer')).toBe(true)

    MediaCallHandler.endMediaCall(pm.mediaCalls, 'remote-peer')
    await vi.advanceTimersByTimeAsync(0)

    expect(MediaCallHandler.hasStandbyCall('remote-peer')).toBe(false)
    expect(standbyCall.close).toHaveBeenCalled()
    expect(oldCall.close).toHaveBeenCalled()
    expect(await switchPromise).toEqual({ ok: false, reason: 'call-ended' })
  })

  it('preserves E2EE security flags on standby promotion and does not clear active E2EE flags when standby fails', async () => {
    const { peer, issuedCalls } = createMockPeer()
    const pm = PeerManager.getInstance() as any
    pm.peer = peer
    pm.e2eeSessions = { getSession: () => ({ remoteIdentityPub: 'pub' }) }
    pm.mediaE2EE = {
      hasPeerKeys: () => true,
      attachPeerConnection: (_pc: any, _pid: string, _onFail: any, onProtected: any) => {
        onProtected?.()
        return true
      },
    }

    const oldCall = new MockMediaConnection('remote-peer', 'mc_old')
    pm.mediaCalls.set('remote-peer', oldCall)
    pm.attachCallSecurity('remote-peer', oldCall, 'main', oldCall.peerConnection)
    useSecurityStore.getState().setPeerSecurity('remote-peer', {
      status: 'encrypted',
      mediaEncrypted: true,
      callDtlsVerified: true,
    })

    // Case 1: standby fails -> active security state must remain intact
    const failPromise = pm.switchPeerConnectionTransport('remote-peer', 'turn')
    await vi.advanceTimersByTimeAsync(0)
    issuedCalls[0].peerConnection.setIceState('failed')
    await vi.advanceTimersByTimeAsync(0)
    issuedCalls[0].peerConnection.setIceState('failed')
    await vi.advanceTimersByTimeAsync(0)
    await failPromise

    expect(useSecurityStore.getState().peers['remote-peer']?.mediaEncrypted).toBe(true)
    expect(useSecurityStore.getState().peers['remote-peer']?.callDtlsVerified).toBe(true)

    // Case 2: standby succeeds -> old call closing must NOT wipe mediaEncrypted
    const okPromise = pm.switchPeerConnectionTransport('remote-peer', 'turn')
    await vi.advanceTimersByTimeAsync(0)
    const standbyCall = issuedCalls[1]
    standbyCall.emitReady()
    await vi.advanceTimersByTimeAsync(0)
    await okPromise

    expect(useSecurityStore.getState().peers['remote-peer']?.mediaEncrypted).toBe(true)
  })

  it('snapshotPeerTransport and restorePeerTransport preserve and restore pre-switch transport state', async () => {
    const { peer } = createMockPeer()
    await preparePeerTransport(peer, 'remote-peer', 'turn', true)
    const snap = snapshotPeerTransport(peer, 'remote-peer')

    await preparePeerTransport(peer, 'remote-peer', 'direct', true)
    restorePeerTransport(peer, 'remote-peer', snap)

    const call = peer.call('remote-peer', {} as any)
    expect(getConnectionTransportInfo(call)?.manualOverride).toBe('turn')
  })

  function createIncomingPeerJsCall(
    peer: any,
    peerId: string,
    connectionId: string,
    metadata: any,
    configsObserved?: any[]
  ) {
    const answerSpy = vi.fn(() => {
      configsObserved?.push(peer.options.config)
      conn.peerConnection = new MockPeerConnection()
      conn.open = true
    })
    const conn: any = Object.assign(new EventEmitter(), {
      peer: peerId,
      connectionId,
      type: 'media',
      metadata,
      options: { _payload: { liraIcePriorityVersion: 1 } },
      provider: peer,
      peerConnection: null as MockPeerConnection | null,
      open: false,
      closed: false,
      answerSpy,
      answer: answerSpy,
      close: vi.fn(() => {
        conn.provider = null
        if (!conn.open) return
        conn.open = false
        conn.closed = true
        conn.emit('close')
      }),
      emitReady(stream = new MockMediaStream()) {
        conn.peerConnection!.receivers = [{ track: stream.getAudioTracks()[0] }]
        conn.peerConnection!.setIceState('connected')
        conn.emit('stream', stream)
        return stream
      },
    })
    return conn
  }

  it('answers incoming PeerJS MBB TURN call through PeerManager.setupPeerListeners when open is initially false', async () => {
    const { peer, configsObserved } = createMockPeer()
    const pm = PeerManager.getInstance() as any
    pm.peer = peer
    vi.spyOn(pm, 'canStartProtectedCall').mockReturnValue(true)
    vi.spyOn(pm, 'attachCallSecurity').mockReturnValue(true)
    pm.setupPeerListeners()

    const oldCall = new MockMediaConnection('remote-peer', 'mc_old')
    const oldStream = new MockMediaStream([new MockTrack('audio', 'old-audio')])
    pm.mediaCalls.set('remote-peer', oldCall)
    useMediaStore.getState().setPeerStream('remote-peer', oldStream as any)
    useNetworkQualityStore.getState().setPeerQuality('remote-peer', {
      route: 'direct',
      transportPreference: 'auto',
      isSwitchingTransport: false,
    })

    const incomingMbb = createIncomingPeerJsCall(
      peer,
      'remote-peer',
      'mc_mbb_turn_in',
      { kind: 'main', liraTransportSwitch: 'turn', replacesConnectionId: 'mc_old', switchSource: 'manual' },
      configsObserved
    )
    peer._addConnection('remote-peer', incomingMbb)
    peer.emit('call', incomingMbb)
    await vi.advanceTimersByTimeAsync(0)

    expect(incomingMbb.answerSpy).toHaveBeenCalledTimes(1)
    expect(configsObserved[0]).toEqual(
      expect.objectContaining({ iceServers: cloudflare, iceTransportPolicy: 'relay' })
    )
    expect(oldCall.close).not.toHaveBeenCalled()
    expect(MediaCallHandler.hasStandbyCall('remote-peer')).toBe(true)

    const turnStream = incomingMbb.emitReady(new MockMediaStream([new MockTrack('audio', 'turn-audio')]))
    await vi.advanceTimersByTimeAsync(0)

    expect(pm.mediaCalls.get('remote-peer')).toBe(incomingMbb)
    expect(oldCall.close).toHaveBeenCalledTimes(1)
    expect(useMediaStore.getState().peerStreams['remote-peer']).toBe(turnStream)
    expect(useNetworkQualityStore.getState().peerQualities['remote-peer']).toEqual(
      expect.objectContaining({
        route: 'turn',
        turnProvider: 'cloudflare',
        transportPreference: 'turn',
        isSwitchingTransport: false,
      })
    )
  })

  it('does not answer incoming MBB call if closed in PeerJS before preparePeerTransport finishes', async () => {
    const { peer, load } = createMockPeer()
    let resolveLoad!: (servers: any[]) => void
    load.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLoad = resolve
        })
    )

    const pm = PeerManager.getInstance() as any
    pm.peer = peer
    vi.spyOn(pm, 'canStartProtectedCall').mockReturnValue(true)
    vi.spyOn(pm, 'attachCallSecurity').mockReturnValue(true)
    pm.setupPeerListeners()

    const oldCall = new MockMediaConnection('remote-peer', 'mc_old')
    pm.mediaCalls.set('remote-peer', oldCall)
    await preparePeerTransport(peer, 'remote-peer', 'direct', true)

    const incomingMbb = createIncomingPeerJsCall(peer, 'remote-peer', 'mc_mbb_closed', {
      kind: 'main',
      liraTransportSwitch: 'turn',
      replacesConnectionId: 'mc_old',
      switchSource: 'manual',
    })
    peer._addConnection('remote-peer', incomingMbb)
    peer.emit('call', incomingMbb)

    // Real PeerJS close() on an unanswered call clears provider without emitting 'close'
    incomingMbb.close()
    expect(incomingMbb.provider).toBeNull()

    resolveLoad(cloudflare)
    await vi.advanceTimersByTimeAsync(0)

    expect(incomingMbb.answerSpy).not.toHaveBeenCalled()
    expect(MediaCallHandler.hasStandbyCall('remote-peer')).toBe(false)
    // Prior snapshot (manual direct) restored
    const nextCall = peer.call('remote-peer', {} as any)
    expect(getConnectionTransportInfo(nextCall)?.manualOverride).toBe('direct')
  })

  it('still answers incoming MBB TURN call without direct pin when receiver has no TURN servers, and restores direct pin if standby fails', async () => {
    const issuedCalls: MockMediaConnection[] = []
    const configsObserved: any[] = []
    const baseConfig = { iceServers: stun, iceTransportPolicy: 'all' }
    const peer: any = Object.assign(new EventEmitter(), {
      id: 'local-peer',
      destroyed: false,
      options: { config: baseConfig },
      socket: { send: vi.fn() },
      getConnection: (pid: string, cid?: string) => issuedCalls.find((c) => c.peer === pid && (!cid || c.connectionId === cid)),
      _handleMessage: vi.fn(),
      _addConnection: vi.fn(),
      call: vi.fn((remoteId: string, _stream: any, callOptions?: any) => {
        configsObserved.push(peer.options.config)
        const mc = new MockMediaConnection(remoteId, `mc_${issuedCalls.length + 1}`, callOptions?.metadata || {})
        issuedCalls.push(mc)
        peer._addConnection(remoteId, mc)
        return mc
      }),
    })
    installRtcTransportPriority(peer, { cloudflare: async () => [], metered: [], discovery: stun })

    const pm = PeerManager.getInstance() as any
    pm.peer = peer
    vi.spyOn(pm, 'canStartProtectedCall').mockReturnValue(true)
    vi.spyOn(pm, 'attachCallSecurity').mockReturnValue(true)
    pm.setupPeerListeners()

    await preparePeerTransport(peer, 'remote-peer', 'direct', true)
    const oldCall = new MockMediaConnection('remote-peer', 'mc_old')
    pm.mediaCalls.set('remote-peer', oldCall)
    useNetworkQualityStore.getState().setPeerQuality('remote-peer', {
      route: 'direct',
      transportPreference: 'direct',
      isSwitchingTransport: false,
    })

    const incomingMbb = createIncomingPeerJsCall(
      peer,
      'remote-peer',
      'mc_mbb_no_turn',
      { kind: 'main', liraTransportSwitch: 'turn', replacesConnectionId: 'mc_old', switchSource: 'manual' },
      configsObserved
    )
    peer._addConnection('remote-peer', incomingMbb)
    peer.emit('call', incomingMbb)
    await vi.advanceTimersByTimeAsync(0)

    expect(incomingMbb.answerSpy).toHaveBeenCalledTimes(1)
    expect(getConnectionTransportInfo(incomingMbb)?.manualOverride).toBeUndefined()

    // Standby call fails -> prior manual 'direct' pin is restored
    incomingMbb.peerConnection.setIceState('failed')
    await vi.advanceTimersByTimeAsync(0)

    const nextCall = peer.call('remote-peer', {} as any)
    expect(getConnectionTransportInfo(nextCall)?.manualOverride).toBe('direct')
  })

  it('verifies incoming E2EE_CALL_SIGNAL on standby MBB call and preserves callDtlsVerified after promotion', async () => {
    const { peer, issuedCalls } = createMockPeer()
    const localIdentity = await createEphemeralIdentityForTests()
    const remoteIdentity = await createEphemeralIdentityForTests()
    const localE2ee = new E2EESessionManager(async () => localIdentity)
    const remoteE2ee = new E2EESessionManager(async () => remoteIdentity)

    const remoteInit = await remoteE2ee.startHandshake('local-peer', 'remote-peer')
    const localAck = await localE2ee.handleHandshake(remoteInit, {
      localId: 'local-peer',
      remotePeerId: 'remote-peer',
    })
    expect(localAck.ok).toBe(true)

    const pm = PeerManager.getInstance() as any
    pm.peer = peer
    pm.localIdentity = localIdentity
    pm.e2eeSessions = localE2ee
    pm.mediaE2EE = {
      isAvailable: () => true,
      hasPeerKeys: () => true,
      attachPeerConnection: (_pc: any, _pid: string, _onFail: any, onProtected: any) => {
        onProtected?.()
        return true
      },
    }
    pm.connections.set('remote-peer', { peer: 'remote-peer', open: true, send: vi.fn(), close: vi.fn() })

    const fpLocal = 'sha-256:aa:bb:cc:11'
    const fpRemote = 'sha-256:dd:ee:ff:22'
    const oldCall = new MockMediaConnection('remote-peer', 'mc_old')
    oldCall.peerConnection.localDescription = { sdp: 'v=0\r\na=fingerprint:sha-256 AA:BB:CC:11\r\n' }
    oldCall.peerConnection.remoteDescription = { sdp: 'v=0\r\na=fingerprint:sha-256 DD:EE:FF:22\r\n' }
    pm.mediaCalls.set('remote-peer', oldCall)
    pm.attachCallSecurity('remote-peer', oldCall, 'main', oldCall.peerConnection)
    const oldSig = await signCallDtlsSignal(remoteIdentity, 'remote-peer', 'local-peer', 'mc_old', fpRemote, 'main')
    await pm.handleIncomingCallSignal('remote-peer', oldSig)
    expect(useSecurityStore.getState().peers['remote-peer']?.callDtlsVerified).toBe(true)

    const switchPromise = pm.switchPeerConnectionTransport('remote-peer', 'turn')
    await vi.advanceTimersByTimeAsync(0)

    const standbyCall = issuedCalls[0]
    expect((MediaCallHandler as any).getStandbyCall?.('remote-peer')).toBe(standbyCall)
    standbyCall.peerConnection.localDescription = { sdp: 'v=0\r\na=fingerprint:sha-256 AA:BB:CC:11\r\n' }
    standbyCall.peerConnection.remoteDescription = { sdp: 'v=0\r\na=fingerprint:sha-256 DD:EE:FF:22\r\n' }

    const standbySig = await signCallDtlsSignal(
      remoteIdentity,
      'remote-peer',
      'local-peer',
      standbyCall.connectionId,
      fpRemote,
      'main'
    )
    await pm.handleIncomingCallSignal('remote-peer', standbySig)

    standbyCall.emitReady()
    await vi.advanceTimersByTimeAsync(0)
    expect(await switchPromise).toEqual({ ok: true, route: 'turn', turnProvider: 'cloudflare' })

    expect((MediaCallHandler as any).getStandbyCall?.('remote-peer')).toBeUndefined()
    expect(useSecurityStore.getState().peers['remote-peer']?.callDtlsVerified).toBe(true)
    expect(useSecurityStore.getState().peers['remote-peer']?.mediaEncrypted).toBe(true)
  })
})
