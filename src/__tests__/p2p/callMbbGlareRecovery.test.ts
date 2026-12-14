import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import { MediaCallHandler, MBB_SWITCH_TIMEOUT_MS } from '../../p2p/mediaCalls'
import { PeerManager } from '../../p2p/PeerManager'
import { DynamicBufferManager } from '../../services/DynamicBufferManager'
import { installRtcTransportPriority } from '../../p2p/rtcTransportPriority'
import { useGameStore } from '../../store/useGameStore'
import { useMediaStore } from '../../store/useMediaStore'
import { useNetworkQualityStore } from '../../store/useNetworkQualityStore'
import { useSecurityStore } from '../../store/useSecurityStore'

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
  statsReports: Array<[string, any]> | null = null
  setConfiguration = vi.fn()
  getConfiguration = () => ({ iceServers: stun, iceTransportPolicy: 'all' })
  createOffer = vi.fn(async () => ({ type: 'offer', sdp: 'restart-offer' }))
  createAnswer = vi.fn(async () => ({ type: 'answer', sdp: 'restart-answer' }))
  setLocalDescription = vi.fn(async (sdp) => { this.localDescription = sdp })
  setRemoteDescription = vi.fn(async (sdp) => { this.remoteDescription = sdp })
  getSenders = () => this.senders
  getReceivers = () => this.receivers
  getTransceivers = () => []
  getStats?: () => Promise<Map<string, any>>

  enableStats(reports: Array<[string, any]>) {
    this.statsReports = reports
    this.getStats = vi.fn(async () => new Map(this.statsReports ?? []))
  }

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

describe('Call MBB promotion, glare recovery, and per-peer buffer isolation (#371)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    ;(globalThis as any).MediaStream = MockMediaStream
    useSecurityStore.getState().reset()
    useNetworkQualityStore.getState().clearAll()
    DynamicBufferManager.getInstance().stopMonitoring()
    DynamicBufferManager.getInstance().resetForNewCall()
    useGameStore.setState({
      ...originalGame,
      localPlayer: { ...originalGame.localPlayer, id: 'peer-a', name: 'Local', currentZoneId: 'zone-1' },
      remotePlayers: {
        'peer-b': { ...originalGame.localPlayer, id: 'peer-b', name: 'Akatrione', currentZoneId: 'zone-1' },
        'peer-c': { ...originalGame.localPlayer, id: 'peer-c', name: 'Clean', currentZoneId: 'zone-1' },
      },
      callStates: { 'peer-b': 'connected', 'peer-c': 'connected' },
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
    MediaCallHandler.callRetryCounts.clear()
    MediaCallHandler.callRetryTimers.forEach((t) => clearTimeout(t))
    MediaCallHandler.callRetryTimers.clear()
    resetPeerManagerInternals(PeerManager.getInstance())
    DynamicBufferManager.getInstance().resetForNewCall()
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.restoreAllMocks()
    useGameStore.setState(originalGame)
    useMediaStore.setState(originalMedia)
    useNetworkQualityStore.getState().clearAll()
    useSecurityStore.getState().reset()
  })

  it('preserves incoming MBB standby call when previousCall closes first on the receiver', async () => {
    const mediaCalls = new Map<string, any>()
    const endMediaCallWithPeer = vi.fn((pid: string) => MediaCallHandler.endMediaCall(mediaCalls, pid))
    const attemptRedial = vi.fn()

    const previousCall = new MockMediaConnection('peer-b', 'mc_prev')
    ;(previousCall as any).__dir = 'in'
    mediaCalls.set('peer-b', previousCall)
    MediaCallHandler.setupCallLifecycle({
      call: previousCall as any,
      peerId: 'peer-b',
      direction: 'in',
      remotePlayerName: 'Akatrione',
      mediaCalls,
      endMediaCallWithPeer,
      attemptRedialIfEligible: attemptRedial,
    })
    const prevStream = previousCall.emitReady(new MockMediaStream([new MockTrack('audio', 'prev-audio')]))
    await vi.advanceTimersByTimeAsync(0)
    expect(useMediaStore.getState().peerStreams['peer-b']).toBe(prevStream)

    const onPromoted = vi.fn()
    const onFailed = vi.fn()
    const incomingMbb = new MockMediaConnection(
      'peer-b',
      'mc_mbb_turn',
      { kind: 'main', liraTransportSwitch: 'turn', replacesConnectionId: 'mc_prev', switchSource: 'auto' },
      true
    )

    MediaCallHandler.handleIncomingCall({
      call: incomingMbb as any,
      myId: 'peer-a',
      mediaCalls,
      endMediaCallWithPeer,
      attemptRedialIfEligible: attemptRedial,
      enforceAuthorization: true,
      onIncomingStandbyPromoted: onPromoted,
      onIncomingStandbyFailed: onFailed,
    })

    expect(MediaCallHandler.hasStandbyCall('peer-b')).toBe(true)

    // Caller promotes MBB first and closes previousCall 75ms before receiver's standby finishes readiness
    previousCall.close()
    await vi.advanceTimersByTimeAsync(0)

    // Receiver MUST NOT cancel its incoming MBB standby call or trigger destructive redial
    expect(MediaCallHandler.hasStandbyCall('peer-b')).toBe(true)
    expect(incomingMbb.close).not.toHaveBeenCalled()
    expect(onFailed).not.toHaveBeenCalled()
    expect(endMediaCallWithPeer).not.toHaveBeenCalled()

    // Receiver's MBB standby completes moments later and promotes cleanly
    const turnStream = incomingMbb.emitReady(new MockMediaStream([new MockTrack('audio', 'turn-audio')]))
    await vi.advanceTimersByTimeAsync(0)

    expect(onPromoted).toHaveBeenCalledTimes(1)
    expect(mediaCalls.get('peer-b')).toBe(incomingMbb)
    expect(useMediaStore.getState().peerStreams['peer-b']).toBe(turnStream)
    expect(useGameStore.getState().callStates['peer-b']).toBe('connected')
    expect(attemptRedial).not.toHaveBeenCalled()
  })

  it('recovers cleanly via redial if previousCall closed during MBB and the standby call also fails', async () => {
    const mediaCalls = new Map<string, any>()
    const endMediaCallWithPeer = vi.fn((pid: string) => MediaCallHandler.endMediaCall(mediaCalls, pid))
    const attemptRedial = vi.fn()

    const previousCall = new MockMediaConnection('peer-b', 'mc_prev')
    ;(previousCall as any).__dir = 'in'
    mediaCalls.set('peer-b', previousCall)
    MediaCallHandler.setupCallLifecycle({
      call: previousCall as any,
      peerId: 'peer-b',
      direction: 'in',
      remotePlayerName: 'Akatrione',
      mediaCalls,
      endMediaCallWithPeer,
      attemptRedialIfEligible: attemptRedial,
    })
    previousCall.emitReady(new MockMediaStream([new MockTrack('audio', 'prev-audio')]))
    await vi.advanceTimersByTimeAsync(0)

    const onFailed = vi.fn()
    const incomingMbb = new MockMediaConnection(
      'peer-b',
      'mc_mbb_turn',
      { kind: 'main', liraTransportSwitch: 'turn', replacesConnectionId: 'mc_prev', switchSource: 'auto' },
      true
    )
    MediaCallHandler.handleIncomingCall({
      call: incomingMbb as any,
      myId: 'peer-a',
      mediaCalls,
      endMediaCallWithPeer,
      attemptRedialIfEligible: attemptRedial,
      enforceAuthorization: true,
      onIncomingStandbyFailed: onFailed,
    })

    previousCall.close()
    await vi.advanceTimersByTimeAsync(0)
    expect(MediaCallHandler.hasStandbyCall('peer-b')).toBe(true)

    // Now the standby MBB call also fails
    incomingMbb.peerConnection.setIceState('failed')
    await vi.advanceTimersByTimeAsync(0)

    expect(onFailed).toHaveBeenCalledWith('switch_failed')
    expect(mediaCalls.has('peer-b')).toBe(false)
    expect(useMediaStore.getState().peerStreams['peer-b']).toBeUndefined()

    // Auto-recovery redial must be scheduled so the peer is never stranded
    await vi.advanceTimersByTimeAsync(1100)
    expect(attemptRedial).toHaveBeenCalledTimes(1)
  })

  it('waits for bidirectional audio RTP before promoting MBB standby and closing previousCall', async () => {
    const mediaCalls = new Map<string, any>()
    const previousCall = new MockMediaConnection('peer-b', 'mc_prev')
    ;(previousCall as any).__dir = 'out'
    mediaCalls.set('peer-b', previousCall)

    const standbyCall = new MockMediaConnection(
      'peer-b',
      'mc_mbb_out',
      { kind: 'main', liraTransportSwitch: 'turn', replacesConnectionId: 'mc_prev', switchSource: 'auto' },
      false
    )
    // Outbound audio exists, but inbound audio RTP from remote has NOT arrived yet
    standbyCall.peerConnection.enableStats([
      ['out', { type: 'outbound-rtp', kind: 'audio', bytesSent: 300, packetsSent: 5 }],
    ])

    const onPromoted = vi.fn()
    MediaCallHandler.setupStandbyLifecycle({
      call: standbyCall as any,
      peerId: 'peer-b',
      direction: 'out',
      source: 'auto',
      remotePlayerName: 'Akatrione',
      mediaCalls,
      endMediaCallWithPeer: (pid) => MediaCallHandler.endMediaCall(mediaCalls, pid),
      onPromoted,
    })

    standbyCall.emitReady(new MockMediaStream([new MockTrack('audio', 'turn-audio')]))
    await vi.advanceTimersByTimeAsync(400)

    // Must NOT promote prematurely with outbound-only audio while remote isn't sending RTP yet
    expect(onPromoted).not.toHaveBeenCalled()
    expect(previousCall.close).not.toHaveBeenCalled()
    expect(mediaCalls.get('peer-b')).toBe(previousCall)

    // Once inbound audio RTP also arrives, MBB promotes immediately
    standbyCall.peerConnection.enableStats([
      ['out', { type: 'outbound-rtp', kind: 'audio', bytesSent: 600, packetsSent: 10 }],
      ['in', { type: 'inbound-rtp', kind: 'audio', bytesReceived: 400, packetsReceived: 8 }],
    ])
    await vi.advanceTimersByTimeAsync(250)

    expect(onPromoted).toHaveBeenCalledTimes(1)
    expect(mediaCalls.get('peer-b')).toBe(standbyCall)
    expect(previousCall.close).toHaveBeenCalledTimes(1)
  })

  it('falls back to promoting MBB standby after bidirectional grace window when remote sends no inbound RTP stats', async () => {
    const mediaCalls = new Map<string, any>()
    const previousCall = new MockMediaConnection('peer-b', 'mc_prev')
    ;(previousCall as any).__dir = 'out'
    mediaCalls.set('peer-b', previousCall)

    const standbyCall = new MockMediaConnection(
      'peer-b',
      'mc_mbb_out_oneway',
      { kind: 'main', liraTransportSwitch: 'turn', replacesConnectionId: 'mc_prev', switchSource: 'auto' },
      false
    )
    standbyCall.peerConnection.enableStats([
      ['out', { type: 'outbound-rtp', kind: 'audio', bytesSent: 300, packetsSent: 5 }],
    ])

    const onPromoted = vi.fn()
    MediaCallHandler.setupStandbyLifecycle({
      call: standbyCall as any,
      peerId: 'peer-b',
      direction: 'out',
      source: 'auto',
      remotePlayerName: 'Akatrione',
      mediaCalls,
      endMediaCallWithPeer: (pid) => MediaCallHandler.endMediaCall(mediaCalls, pid),
      onPromoted,
    })

    standbyCall.emitReady(new MockMediaStream([new MockTrack('audio', 'turn-audio')]))
    await vi.advanceTimersByTimeAsync(1000)
    expect(onPromoted).not.toHaveBeenCalled()

    // After the bidirectional grace window (~2.5s), MBB still promotes instead of timing out at 12s
    await vi.advanceTimersByTimeAsync(2000)
    expect(onPromoted).toHaveBeenCalledTimes(1)
    expect(mediaCalls.get('peer-b')).toBe(standbyCall)
    expect(previousCall.close).toHaveBeenCalledTimes(1)
  })

  it('replaces an established outgoing call when remote redials instead of glare-dropping for 24s, while still resolving simultaneous initial glare', async () => {
    const mediaCalls = new Map<string, any>()
    const endMediaCallWithPeer = vi.fn((pid: string) => MediaCallHandler.endMediaCall(mediaCalls, pid))

    // 1) Genuine simultaneous glare: peer-a (< peer-b) just dialed and is still negotiating
    const freshOutCall = new MockMediaConnection('peer-b', 'mc_fresh_out')
    ;(freshOutCall as any).__dir = 'out'
    mediaCalls.set('peer-b', freshOutCall)
    MediaCallHandler.setupCallLifecycle({
      call: freshOutCall as any,
      peerId: 'peer-b',
      direction: 'out',
      remotePlayerName: 'Akatrione',
      mediaCalls,
      endMediaCallWithPeer,
    })

    const simultaneousIncoming = new MockMediaConnection('peer-b', 'mc_glare_in', {}, true)
    MediaCallHandler.handleIncomingCall({
      call: simultaneousIncoming as any,
      myId: 'peer-a',
      mediaCalls,
      endMediaCallWithPeer,
    })

    expect(simultaneousIncoming.close).toHaveBeenCalledTimes(1)
    expect(simultaneousIncoming.answer).not.toHaveBeenCalled()
    expect(mediaCalls.get('peer-b')).toBe(freshOutCall)

    // 2) Outgoing call becomes established (or MBB-promoted) and ages past the initial glare window
    freshOutCall.emitReady(new MockMediaStream([new MockTrack('audio', 'out-audio')]))
    await vi.advanceTimersByTimeAsync(2500)

    // Remote lost its side and redials peer-a (even though peer-a < peer-b)
    const recoveryRedial = new MockMediaConnection('peer-b', 'mc_recovery_in', {}, true)
    MediaCallHandler.handleIncomingCall({
      call: recoveryRedial as any,
      myId: 'peer-a',
      mediaCalls,
      endMediaCallWithPeer,
    })

    expect(freshOutCall.close).toHaveBeenCalledTimes(1)
    expect(recoveryRedial.answer).toHaveBeenCalledTimes(1)
    expect(mediaCalls.get('peer-b')).toBe(recoveryRedial)
  })

  it('allows automatic TURN upgrade again after a promoted call fails or after leaving and re-entering a zone', async () => {
    const issuedCalls: MockMediaConnection[] = []
    const baseConfig = { iceServers: stun, iceTransportPolicy: 'all' }
    const peer: any = Object.assign(new EventEmitter(), {
      id: 'peer-a',
      destroyed: false,
      options: { config: baseConfig },
      socket: { send: vi.fn() },
      getConnection: (pid: string, cid?: string) => issuedCalls.find((c) => c.peer === pid && (!cid || c.connectionId === cid)),
      _handleMessage: vi.fn(),
      _addConnection: vi.fn(),
      call: vi.fn((remoteId: string, _stream: any, callOptions?: any) => {
        const mc = new MockMediaConnection(remoteId, `mc_${issuedCalls.length + 1}`, callOptions?.metadata || {})
        issuedCalls.push(mc)
        peer._addConnection(remoteId, mc)
        return mc
      }),
    })
    installRtcTransportPriority(peer, { cloudflare: async () => cloudflare, metered, discovery: stun })

    const pm = PeerManager.getInstance() as any
    pm.peer = peer
    vi.spyOn(pm, 'attachCallSecurity').mockReturnValue(true)

    const initialCall = new MockMediaConnection('peer-b', 'mc_initial')
    pm.mediaCalls.set('peer-b', initialCall)

    // First auto-TURN upgrade fails via timeout
    const firstAttempt = pm.requestAutomaticTurnUpgrade('peer-b', initialCall.peerConnection, 'sustained_packet_loss_or_jitter')
    await vi.advanceTimersByTimeAsync(MBB_SWITCH_TIMEOUT_MS + 10)
    expect(await firstAttempt).toBe(false)

    // Within 45s cooldown, blocked
    expect(await pm.requestAutomaticTurnUpgrade('peer-b', initialCall.peerConnection, 'sustained_packet_loss_or_jitter')).toBe(false)

    // After 45s cooldown, must NOT be permanently locked out by count >= 1
    await vi.advanceTimersByTimeAsync(46_000)
    const secondAttempt = pm.requestAutomaticTurnUpgrade('peer-b', initialCall.peerConnection, 'sustained_packet_loss_or_jitter')
    await vi.advanceTimersByTimeAsync(0)
    expect(issuedCalls).toHaveLength(2)
    issuedCalls[1].emitReady()
    await vi.advanceTimersByTimeAsync(0)
    expect(await secondAttempt).toBe(true)

    // Leaving the zone resets auto-TURN state immediately so re-entering allows auto-TURN again
    pm.endAllZoneMediaCalls()
    const freshCall = new MockMediaConnection('peer-b', 'mc_reenter')
    pm.mediaCalls.set('peer-b', freshCall)

    const thirdAttempt = pm.requestAutomaticTurnUpgrade('peer-b', freshCall.peerConnection, 'sustained_packet_loss_or_jitter')
    await vi.advanceTimersByTimeAsync(0)
    expect(issuedCalls).toHaveLength(3)
    issuedCalls[2].emitReady()
    await vi.advanceTimersByTimeAsync(0)
    expect(await thirdAttempt).toBe(true)
  })

  it('scopes DynamicBufferManager reset to the joining peer without wiping existing peers in the call', () => {
    const dbm = DynamicBufferManager.getInstance()
    const mediaCalls = new Map<string, any>()

    const existingCall = new MockMediaConnection('peer-c', 'mc_clean')
    mediaCalls.set('peer-c', existingCall)
    dbm.setPeerManualTransport('peer-c', 'turn')
    useNetworkQualityStore.getState().setPeerQuality('peer-c', {
      pingMs: 24,
      lossPct: 0,
      jitterMs: 1,
      route: 'turn',
      transportPreference: 'turn',
      isSwitchingTransport: false,
    })

    // A second peer joins the ongoing zone call
    const joiningCall = new MockMediaConnection('peer-b', 'mc_akatrione')
    mediaCalls.set('peer-b', joiningCall)
    MediaCallHandler.setupCallLifecycle({
      call: joiningCall as any,
      peerId: 'peer-b',
      direction: 'out',
      remotePlayerName: 'Akatrione',
      mediaCalls,
      endMediaCallWithPeer: (pid) => MediaCallHandler.endMediaCall(mediaCalls, pid),
    })

    // Existing peer-c routing state, manual transport, and network quality must remain intact
    expect(dbm.getPeerManualTransport('peer-c')).toBe('turn')
    expect(dbm.getPeerRoutingTier('peer-c')).toBe(3)
    expect(useNetworkQualityStore.getState().peerQualities['peer-c']?.pingMs).toBe(24)
    expect(useNetworkQualityStore.getState().peerQualities['peer-c']?.route).toBe('turn')
  })
})
