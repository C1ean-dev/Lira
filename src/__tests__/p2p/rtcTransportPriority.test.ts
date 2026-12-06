import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  installRtcTransportPriority,
  observeVoiceRoute,
  DIRECT_ATTEMPT_MS,
  RELAY_ATTEMPT_MS,
  TURN_ICE_RESTART_TIMEOUT_MS,
  forceDegradedUpgrade,
  switchConnectionTransport,
  setConnectionTransportAuto,
  getConnectionTransportInfo,
  preparePeerManualTransport,
  notifyRemoteClearManualTransport,
} from '../../p2p/rtcTransportPriority'
import { MediaCallHandler } from '../../p2p/mediaCalls'
import { appTrail } from '../../utils/breadcrumbs'

const stun = [{ urls: 'stun:discovery.example:3478' }]
const cloudflare = [{ urls: 'turn:turn.cloudflare.com:3478?transport=udp', username: 'temporary', credential: 'credential' }]
const metered = [{ urls: 'turn:global.relay.metered.ca:80', username: 'metered', credential: 'credential' }]

class Connection extends EventTarget {
  connectionState = 'new'; iceConnectionState = 'new'; signalingState = 'stable'
  localDescription: any = null; remoteDescription: any = { type: 'answer', sdp: 'initial' }
  setConfiguration = vi.fn()
  getConfiguration = () => ({ iceServers: stun, iceTransportPolicy: 'all' })
  createOffer = vi.fn(async () => ({ type: 'offer', sdp: 'restart-offer' }))
  createAnswer = vi.fn(async () => ({ type: 'answer', sdp: 'restart-answer' }))
  setLocalDescription = vi.fn(async (sdp) => { this.localDescription = sdp })
  setRemoteDescription = vi.fn(async (sdp) => { this.remoteDescription = sdp })
  change(state: string) {
    this.iceConnectionState = state
    this.dispatchEvent(new Event('iceconnectionstatechange'))
  }
}

function fixture(incoming = false, relays = metered, type = 'data') {
  const pc = new Connection()
  const events = new Map<string, (() => void)[]>()
  const conn: any = { peer: 'remote', connectionId: 'dc_test', type, peerConnection: pc, close: vi.fn(),
    metadata: { existing: true }, options: incoming ? { _payload: { liraIcePriorityVersion: 1 } } : {},
    on: (name, fn) => { events.set(name, [...events.get(name) || [], fn]) },
  }
  const normalHandle = vi.fn()
  const send = vi.fn()
  const peer: any = { socket: { send }, getConnection: () => conn,
    _handleMessage: normalHandle, _addConnection: vi.fn(), on: vi.fn() }
  const load = vi.fn(async () => cloudflare)
  installRtcTransportPriority(peer, { cloudflare: load, metered: relays, discovery: stun })
  peer._addConnection('remote', conn)
  return { pc, conn, peer, load, send, normalHandle, close: () => events.get('close')?.forEach(fn => fn()) }
}

beforeEach(() => { vi.useFakeTimers(); appTrail.clear() })
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers() })
describe('P2P, Cloudflare, then Metered transport selection', () => {
  it('leaves direct ICE running when all relay services are unavailable', async () => {
    const f = fixture(false, [])
    f.load.mockResolvedValue([])
    // A deployment without a Metered credential must still exhaust direct ICE.
    f.conn.close = vi.fn()
    await vi.advanceTimersByTimeAsync(DIRECT_ATTEMPT_MS)
    expect(f.conn.close).not.toHaveBeenCalled()
    expect(f.pc.connectionState).toBe('new')
  })

  it('still tries Metered if loading Cloudflare credentials rejects', async () => {
    const f = fixture()
    f.load.mockRejectedValue(new Error('provider offline'))
    await vi.advanceTimersByTimeAsync(DIRECT_ATTEMPT_MS + 1)
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({ iceServers: [...stun, ...metered] }))
  })
  it('allows direct ICE first, then negotiates Cloudflare and Metered separately on the same connection', async () => {
    const f = fixture()
    expect(f.load).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(DIRECT_ATTEMPT_MS)
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({ iceServers: [...stun, ...cloudflare], iceTransportPolicy: 'all' }))
    expect(f.pc.createOffer).toHaveBeenCalledWith({ iceRestart: true })
    expect(f.send).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'OFFER', payload: expect.objectContaining({ connectionId: 'dc_test', liraIceRestart: 'cloudflare' }) }))
    await vi.advanceTimersByTimeAsync(RELAY_ATTEMPT_MS)
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({ iceServers: [...stun, ...metered] }))
    expect(f.pc.createOffer).toHaveBeenCalledTimes(2)
    const fallback = appTrail.list().filter(entry => entry.event === 'rtc.fallback-attempt')
    expect(fallback.map(entry => entry.data)).toEqual([
      expect.objectContaining({ connectionId: 'dc_test', tier: 'cloudflare', role: 'offerer' }),
      expect.objectContaining({ connectionId: 'dc_test', tier: 'metered', role: 'offerer' }),
    ])
    expect(JSON.stringify(fallback)).not.toContain('credential')
  })

  it('never allocates relay credentials when direct ICE succeeds', async () => {
    const f = fixture()
    f.pc.change('connected')
    await vi.advanceTimersByTimeAsync(30000)
    expect(f.load).not.toHaveBeenCalled()
    expect(f.pc.createOffer).not.toHaveBeenCalled()
  })

  it('keeps a working Cloudflare connection instead of trying Metered', async () => {
    const f = fixture()
    await vi.advanceTimersByTimeAsync(DIRECT_ATTEMPT_MS)
    f.pc.change('completed')
    await vi.advanceTimersByTimeAsync(30000)
    expect(f.pc.createOffer).toHaveBeenCalledTimes(1)
  })

  it('skips unavailable Cloudflare credentials and cancels work on close', async () => {
    const f = fixture()
    f.load.mockResolvedValue([])
    await vi.advanceTimersByTimeAsync(DIRECT_ATTEMPT_MS)
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({ iceServers: [...stun, ...metered] }))
    f.close()
    await vi.advanceTimersByTimeAsync(30000)
    expect(f.pc.createOffer).toHaveBeenCalledTimes(1)
  })

  it('answers a restart offer without letting PeerJS close and replace the existing connection', async () => {
    const f = fixture(true)
    await vi.advanceTimersByTimeAsync(10000)
    expect(f.pc.createOffer).not.toHaveBeenCalled()
    await f.peer._handleMessage({ type: 'OFFER', src: 'remote', payload: { connectionId: 'dc_test', liraIceRestart: 'cloudflare', sdp: { type: 'offer', sdp: 'remote-restart' } } })
    expect(f.pc.setRemoteDescription).toHaveBeenCalledWith({ type: 'offer', sdp: 'remote-restart' })
    expect(f.pc.setConfiguration).toHaveBeenCalledWith(expect.objectContaining({ iceServers: [...stun, ...cloudflare] }))
    expect(f.send).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'ANSWER', payload: expect.objectContaining({ connectionId: 'dc_test', sdp: { type: 'answer', sdp: 'restart-answer' } }) }))
  })

  it('suppresses terminal handlers while a fallback is being negotiated', async () => {
    const f = fixture()
    const terminal = vi.fn()
    f.pc.addEventListener('iceconnectionstatechange', terminal)
    f.pc.change('failed')
    await vi.advanceTimersByTimeAsync(0)
    expect(terminal).not.toHaveBeenCalled()
    expect(f.pc.createOffer).toHaveBeenCalledTimes(1)
    expect(appTrail.list()).toContainEqual(expect.objectContaining({
      event: 'rtc.fallback-trigger',
      data: expect.objectContaining({ connectionId: 'dc_test', iceState: 'failed', role: 'offerer' }),
    }))
  })

  it('does not revive closed connections when credentials arrive late', async () => {
    const f = fixture()
    let finish!: (servers: any) => void
    f.load.mockImplementation(() => new Promise(resolve => { finish = resolve }))
    await vi.advanceTimersByTimeAsync(DIRECT_ATTEMPT_MS)
    f.close()
    finish(cloudflare)
    await vi.advanceTimersByTimeAsync(0)
    expect(f.pc.createOffer).not.toHaveBeenCalled()
  })

  it('waits for the initial answer before restarting ICE', async () => {
    const f = fixture()
    f.pc.remoteDescription = null
    f.pc.signalingState = 'have-local-offer'
    await vi.advanceTimersByTimeAsync(DIRECT_ATTEMPT_MS + 500)
    expect(f.pc.createOffer).not.toHaveBeenCalled()
    f.pc.remoteDescription = { type: 'answer', sdp: 'initial-answer' }
    f.pc.signalingState = 'stable'
    f.pc.dispatchEvent(new Event('signalingstatechange'))
    await vi.advanceTimersByTimeAsync(250)
    expect(f.pc.createOffer).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(DIRECT_ATTEMPT_MS - 250)
    expect(f.pc.createOffer).toHaveBeenCalledTimes(1)
  })

  it('queues candidates while the responder loads credentials for the new ICE generation', async () => {
    const f = fixture(true)
    let finish!: (servers: any) => void
    f.load.mockImplementation(() => new Promise(resolve => { finish = resolve }))
    const answer = f.peer._handleMessage({ type: 'OFFER', src: 'remote', payload: { connectionId: 'dc_test', liraIceRestart: 'cloudflare', sdp: { type: 'offer', sdp: 'new-generation' } } })
    const candidate = { type: 'CANDIDATE', src: 'remote', payload: { connectionId: 'dc_test', candidate: { candidate: 'new-candidate' } } }
    f.peer._handleMessage(candidate)
    // The old candidate handler must not receive the candidate before the new SDP.
    expect(f.normalHandle).not.toHaveBeenCalled()
    expect(f.pc.setRemoteDescription).not.toHaveBeenCalled()
    finish(cloudflare)
    await answer
    expect(f.pc.setRemoteDescription).toHaveBeenCalledTimes(1)
    expect(f.normalHandle).toHaveBeenCalledWith(candidate)
  })

  it('lets terminal ICE failure propagate after the last configured provider', async () => {
    const f = fixture()
    await vi.advanceTimersByTimeAsync(DIRECT_ATTEMPT_MS + RELAY_ATTEMPT_MS)
    const terminal = vi.fn()
    f.pc.addEventListener('iceconnectionstatechange', terminal)
    f.pc.change('failed')
    expect(terminal).toHaveBeenCalledOnce()
  })

  it('forwards candidates arriving after the restart SDP was applied while the answer is being created', async () => {
    const f = fixture(true)
    let finish!: (sdp: any) => void
    f.pc.createAnswer.mockImplementation(() => new Promise(resolve => { finish = resolve }))
    const pending = f.peer._handleMessage({ type: 'OFFER', src: 'remote', payload: { connectionId: 'dc_test', liraIceRestart: 'cloudflare', sdp: { type: 'offer', sdp: 'new-generation' } } })
    await vi.advanceTimersByTimeAsync(0)
    const candidate = { type: 'CANDIDATE', src: 'remote', payload: { connectionId: 'dc_test', candidate: { candidate: 'late-candidate' } } }
    f.peer._handleMessage(candidate)
    expect(f.normalHandle).toHaveBeenCalledWith(candidate)
    finish({ type: 'answer', sdp: 'answer' })
    await pending
  })

  it('does not send custom restarts to an older peer that lacks restart support', async () => {
    const f = fixture()
    f.peer._handleMessage({ type: 'ANSWER', src: 'remote', payload: { connectionId: 'dc_test', sdp: { type: 'answer', sdp: 'legacy-answer' } } })
    await vi.advanceTimersByTimeAsync(10000)
    expect(f.pc.createOffer).not.toHaveBeenCalled()
  })

  it('advertises restart support in signaling without modifying call metadata', () => {
    const f = fixture()
    f.peer.socket.send({ type: 'OFFER', payload: { metadata: f.conn.metadata } })
    expect(f.send).toHaveBeenCalledWith({ type: 'OFFER', payload: { metadata: { existing: true }, liraIcePriorityVersion: 1 } })
    expect(f.conn.metadata).toEqual({ existing: true })
  })

  it('allows forced degraded upgrade to Cloudflare TURN with relay policy even when connected', async () => {
    const f = fixture()
    f.pc.change('connected')
    await vi.advanceTimersByTimeAsync(5000)
    expect(f.pc.createOffer).not.toHaveBeenCalled()

    const upgraded = await forceDegradedUpgrade(f.pc, 'sustained_packet_loss_or_jitter')
    expect(upgraded).toBe(true)
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({
      iceServers: cloudflare,
      iceTransportPolicy: 'relay',
    }))
    expect(f.pc.createOffer).toHaveBeenCalledWith({ iceRestart: true })
    expect(f.send).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'OFFER',
      payload: expect.objectContaining({
        connectionId: 'dc_test',
        liraIceRestart: 'cloudflare',
        liraIceForceRelay: 1,
      }),
    }))

    // Verifies cooldown & session limit
    const secondAttempt = await forceDegradedUpgrade(f.pc, 'immediate_second_attempt')
    expect(secondAttempt).toBe(false)
    expect(f.pc.createOffer).toHaveBeenCalledTimes(1)
  })

  it('signals the originator when forceDegradedUpgrade is called on incoming non-originator connection', async () => {
    const f = fixture(true)
    f.pc.change('connected')

    const upgraded = await forceDegradedUpgrade(f.pc, 'callee_degraded')
    expect(upgraded).toBe(true)
    expect(f.pc.createOffer).not.toHaveBeenCalled()
    expect(f.send).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'CANDIDATE',
      dst: 'remote',
      payload: expect.objectContaining({
        connectionId: 'dc_test',
        liraRestartRequest: true,
        reason: 'callee_degraded',
      }),
    }))
  })

  it('originator handles CANDIDATE with liraRestartRequest from remote callee by executing ice restart offer', async () => {
    const f = fixture(false)
    f.pc.change('connected')

    f.peer._handleMessage({
      type: 'CANDIDATE',
      src: 'remote',
      payload: { connectionId: 'dc_test', liraRestartRequest: true, reason: 'remote_callee_bad_link' },
    })

    await vi.advanceTimersByTimeAsync(0)

    expect(f.pc.createOffer).toHaveBeenCalledWith({ iceRestart: true })
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({
      iceTransportPolicy: 'relay',
    }))
    expect(f.send).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'OFFER',
      payload: expect.objectContaining({
        connectionId: 'dc_test',
        liraIceRestart: 'cloudflare',
        liraIceForceRelay: 1,
      }),
    }))
  })
})

describe('automatic relay for sustained voice packet loss', () => {
  async function sample(f: ReturnType<typeof fixture>, index: number, lost: number, options: {
    pairId?: string; relayed?: boolean; direction?: 'inbound' | 'outbound'; packets?: number; rttMs?: number; timestamp?: number
  } = {}) {
    if (index > 0) await vi.advanceTimersByTimeAsync(10_000)
    observeVoiceRoute(f.conn, {
      pairId: options.pairId ?? 'direct',
      relayed: options.relayed ?? false,
      rttMs: options.rttMs ?? 26,
      [options.direction ?? 'inbound']: {
        id: 'audio', timestamp: options.timestamp ?? Date.now(), packets: options.packets ?? 500 * index, lost,
      },
    })
    await vi.advanceTimersByTimeAsync(0)
  }

  it.each(['inbound', 'outbound'] as const)('forces TURN on the existing call after three bad %s windows', async (direction) => {
    const f = fixture(false, metered, 'media')
    f.pc.change('connected')
    await sample(f, 0, 0, { direction })
    await sample(f, 1, 85, { direction })
    await sample(f, 2, 170, { direction })
    expect(f.load).not.toHaveBeenCalled()

    await sample(f, 3, 255, { direction })
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith({ iceServers: cloudflare, iceTransportPolicy: 'relay' })
    expect(f.pc.createOffer).toHaveBeenCalledExactlyOnceWith({ iceRestart: true })
    expect(f.send).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'OFFER', payload: expect.objectContaining({ connectionId: 'dc_test', liraIceRestart: 'cloudflare' }),
    }))
    expect(f.conn.close).not.toHaveBeenCalled()
    f.pc.signalingState = 'have-local-offer'
    const answer = { type: 'ANSWER', src: 'remote', payload: {
      connectionId: 'dc_test', liraIceRestart: 'cloudflare', sdp: { type: 'answer', sdp: 'relay-answer' },
    } }
    f.peer._handleMessage(answer)
    expect(f.normalHandle).toHaveBeenCalledWith(answer)
    f.pc.signalingState = 'stable'

    await sample(f, 4, 255, { direction, pairId: 'new-pair', relayed: true, rttMs: 42 })
    await sample(f, 5, 260, { direction, pairId: 'new-pair', relayed: true, rttMs: 43 })
    expect(f.pc.createOffer).toHaveBeenCalledTimes(1)
    expect(appTrail.list()).toContainEqual(expect.objectContaining({
      event: 'rtc.voice-route-recovery',
      data: expect.objectContaining({ result: 'relay-selected' }),
    }))
    expect(appTrail.list()).toContainEqual(expect.objectContaining({
      event: 'rtc.voice-route-recovery',
      data: expect.objectContaining({
        result: 'relay-quality', direction, directLossPct: 17, directRttMs: 26, relayLossPct: 1, relayRttMs: 43,
      }),
    }))
  })

  it('resets the loss streak on healthy windows and when the selected pair changes', async () => {
    const f = fixture(false, metered, 'media')
    f.pc.change('connected')
    await sample(f, 0, 0)
    await sample(f, 1, 80)
    await sample(f, 2, 80)
    await sample(f, 3, 160)
    await sample(f, 4, 240)
    await sample(f, 5, 320, { pairId: 'other' })
    await sample(f, 6, 400, { pairId: 'other' })
    await sample(f, 7, 480, { pairId: 'other' })
    expect(f.pc.createOffer).not.toHaveBeenCalled()
    await sample(f, 8, 560, { pairId: 'other' })
    expect(f.pc.createOffer).toHaveBeenCalledOnce()
  })

  it('ignores a tiny sample, counters that restart, and loss on a route already using a relay', async () => {
    const f = fixture(false, metered, 'media')
    f.pc.change('connected')
    await sample(f, 0, 0)
    await sample(f, 1, 5, { packets: 10 })
    await sample(f, 2, 6, { packets: 20 })
    await sample(f, 3, 8, { packets: 30 })
    await sample(f, 4, 80)
    await sample(f, 5, 160)
    await sample(f, 6, 1, { packets: 50 })
    await sample(f, 7, 85, { relayed: true })
    await sample(f, 8, 170, { relayed: true })
    await sample(f, 9, 255, { relayed: true })
    expect(f.pc.createOffer).not.toHaveBeenCalled()
  })

  it('does not use a stale remote report as a fresh sample of sent audio', async () => {
    const f = fixture(false, metered, 'media')
    f.pc.change('connected')
    for (let index = 0; index <= 3; index++) {
      await sample(f, index, index * 85, { direction: 'outbound', timestamp: 1 })
    }
    expect(f.pc.createOffer).not.toHaveBeenCalled()
  })

  it.each(['data', 'legacy', 'closed'])('leaves %s sessions alone', async (kind) => {
    const f = fixture(false, metered, kind === 'data' ? 'data' : 'media')
    f.pc.change('connected')
    if (kind === 'legacy') f.peer._handleMessage({ type: 'ANSWER', src: 'remote', payload: { connectionId: 'dc_test' } })
    if (kind === 'closed') f.close()
    for (let index = 0; index <= 3; index++) await sample(f, index, index * 85)
    expect(f.load).not.toHaveBeenCalled()
    expect(f.pc.createOffer).not.toHaveBeenCalled()
  })

  it('tries Metered if Cloudflare has no TURN credentials', async () => {
    const f = fixture(false, metered, 'media')
    f.pc.change('connected')
    f.load.mockResolvedValue([])
    for (let index = 0; index <= 3; index++) await sample(f, index, index * 85)
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith({ iceServers: metered, iceTransportPolicy: 'relay' })
  })

  it('preserves the direct configuration if no relay is available', async () => {
    const f = fixture(false, [], 'media')
    f.pc.change('connected')
    f.load.mockResolvedValue([])
    for (let index = 0; index <= 5; index++) await sample(f, index, index * 85)
    expect(f.load).toHaveBeenCalledOnce()
    expect(f.pc.setConfiguration).not.toHaveBeenCalled()
    expect(f.conn.close).not.toHaveBeenCalled()
  })

  it('can use a relay that becomes available after the initial connection attempts', async () => {
    const f = fixture(false, [], 'media')
    f.load.mockResolvedValueOnce([])
    await vi.advanceTimersByTimeAsync(DIRECT_ATTEMPT_MS)
    expect(f.pc.createOffer).not.toHaveBeenCalled()
    f.pc.change('connected')
    for (let index = 0; index <= 3; index++) await sample(f, index, index * 85)
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith({ iceServers: cloudflare, iceTransportPolicy: 'relay' })
  })

  it('redials an incoming call over TURN after sustained direct loss without sending an incompatible restart offer', async () => {
    const f = fixture(true, metered, 'media')
    f.pc.change('connected')
    for (let index = 0; index <= 3; index++) await sample(f, index, index * 235)
    expect(f.conn.close).toHaveBeenCalledOnce()
    expect(f.pc.createOffer).not.toHaveBeenCalled()
    f.close()
    const nextPc = new Connection()
    const replacement = { ...f.conn, connectionId: 'relay-replacement', options: {}, peerConnection: nextPc }
    f.peer._addConnection('remote', replacement)
    expect(nextPc.setConfiguration).toHaveBeenLastCalledWith({ iceServers: cloudflare, iceTransportPolicy: 'relay' })
    expect(appTrail.list()).toContainEqual(expect.objectContaining({ event: 'rtc.voice-route-recovery',
      data: expect.objectContaining({ result: 'redial-relay', directLossPct: 47 }) }))
  })

  it('keeps an incoming call intact when there are no relay credentials', async () => {
    const f = fixture(true, [], 'media')
    f.load.mockResolvedValue([])
    f.pc.change('connected')
    for (let index = 0; index <= 3; index++) await sample(f, index, index * 235)
    expect(f.conn.close).not.toHaveBeenCalled()
    expect(f.pc.setConfiguration).not.toHaveBeenCalled()
  })

  it('releases a pinned relay after it fails so recovery can return to direct ICE', async () => {
    const f = fixture(true, metered, 'media')
    f.pc.change('connected')
    for (let index = 0; index <= 3; index++) await sample(f, index, index * 235)
    f.close()
    const relayPc = new Connection()
    f.peer._addConnection('remote', { ...f.conn, options: {}, peerConnection: relayPc })
    expect(relayPc.setConfiguration).toHaveBeenCalled()
    relayPc.change('failed')
    const retryPc = new Connection()
    f.peer._addConnection('remote', { ...f.conn, options: {}, peerConnection: retryPc })
    expect(retryPc.setConfiguration).not.toHaveBeenCalled()
  })

  it('releases a pinned relay when the replacement call closes after timing out in new ICE state, while preserving it across fast glare replacements', async () => {
    const f = fixture(true, metered, 'media')
    f.pc.change('connected')
    for (let index = 0; index <= 3; index++) await sample(f, index, index * 235)
    f.close()

    // Fast glare replacement (< RELAY_ATTEMPT_MS) keeps the pinned relay for the winning call
    const glarePc = new Connection()
    let closeGlare!: () => void
    const glareConn: any = {
      ...f.conn,
      connectionId: 'glare-out',
      options: {},
      peerConnection: glarePc,
      on: (name: string, fn: () => void) => { if (name === 'close') closeGlare = fn },
    }
    f.peer._addConnection('remote', glareConn)
    expect(glarePc.setConfiguration).toHaveBeenLastCalledWith({ iceServers: cloudflare, iceTransportPolicy: 'relay' })
    await vi.advanceTimersByTimeAsync(100)
    closeGlare()

    // Winning call still receives the pinned relay, then stalls in 'new' and times out
    const stalledPc = new Connection()
    let closeStalled!: () => void
    const stalledConn: any = {
      ...f.conn,
      connectionId: 'stalled-relay',
      options: {},
      peerConnection: stalledPc,
      on: (name: string, fn: () => void) => { if (name === 'close') closeStalled = fn },
    }
    f.peer._addConnection('remote', stalledConn)
    expect(stalledPc.setConfiguration).toHaveBeenLastCalledWith({ iceServers: cloudflare, iceTransportPolicy: 'relay' })
    await vi.advanceTimersByTimeAsync(12_000)
    closeStalled()

    // Next recovery dial must return to direct ICE instead of looping on relay for 120s
    const recoveryPc = new Connection()
    f.peer._addConnection('remote', { ...f.conn, connectionId: 'direct-recovery', options: {}, peerConnection: recoveryPc })
    expect(recoveryPc.setConfiguration).not.toHaveBeenCalled()
    expect(appTrail.list()).toContainEqual(expect.objectContaining({
      event: 'rtc.voice-route-recovery',
      data: expect.objectContaining({ connectionId: 'stalled-relay', result: 'redial-relay-failed' }),
    }))
  })

  it('does not force relay-only with empty iceServers on answer or report degraded upgrade success when no TURN is available', async () => {
    const out = fixture(false, [], 'media')
    out.load.mockResolvedValue([])
    out.pc.change('connected')
    expect(await forceDegradedUpgrade(out.pc, 'sustained_packet_loss_or_jitter')).toBe(false)
    expect(out.pc.setConfiguration).not.toHaveBeenCalled()
    expect(out.pc.createOffer).not.toHaveBeenCalled()

    const inc = fixture(true, [], 'media')
    inc.load.mockResolvedValue([])
    await inc.peer._handleMessage({
      type: 'OFFER',
      src: 'remote',
      payload: { connectionId: 'dc_test', liraIceRestart: 'cloudflare', liraIceForceRelay: 1, sdp: { type: 'offer', sdp: 'force-relay' } },
    })
    expect(inc.pc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({
      iceServers: stun,
      iceTransportPolicy: 'all',
    }))
  })

  it('restores the previous policy when the relay never becomes the selected route', async () => {
    const f = fixture(false, metered, 'media')
    f.pc.change('connected')
    f.pc.setLocalDescription.mockImplementation(async (sdp) => {
      f.pc.localDescription = sdp
      f.pc.signalingState = sdp.type === 'rollback' ? 'stable' : 'have-local-offer'
    })
    for (let index = 0; index <= 5; index++) await sample(f, index, index * 85)
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith({ iceServers: stun, iceTransportPolicy: 'all' })
    expect(f.pc.setLocalDescription).toHaveBeenLastCalledWith({ type: 'rollback' })
    expect(f.pc.createOffer).toHaveBeenCalledTimes(1)
    expect(f.conn.close).not.toHaveBeenCalled()

    f.peer._handleMessage({ type: 'ANSWER', src: 'remote', payload: {
      connectionId: 'dc_test', liraIceRestart: 'cloudflare', sdp: { type: 'answer', sdp: 'late-answer' },
    } })
    expect(f.normalHandle).not.toHaveBeenCalled()
  })

  it('keeps regular ICE recovery available while fetching credentials for the voice relay', async () => {
    const f = fixture(false, metered, 'media')
    f.pc.change('connected')
    let provideCredentials!: (servers: typeof cloudflare) => void
    const pending = new Promise<typeof cloudflare>(resolve => { provideCredentials = resolve })
    f.load.mockReturnValue(pending)
    for (let index = 0; index <= 3; index++) await sample(f, index, index * 85)
    f.pc.change('failed')
    provideCredentials(cloudflare)
    await vi.advanceTimersByTimeAsync(0)
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith({
      iceServers: [...stun, ...cloudflare], iceTransportPolicy: 'all',
    })
    expect(f.pc.createOffer).toHaveBeenCalledOnce()
  })

  it('does not immediately repeat the relay trial when the same peer is redialed', async () => {
    const f = fixture(false, metered, 'media')
    f.pc.change('connected')
    for (let index = 0; index <= 3; index++) await sample(f, index, index * 85)
    f.close()

    const pc = new Connection()
    const conn = { ...f.conn, connectionId: 'replacement', peerConnection: pc }
    f.peer._addConnection('remote', conn)
    pc.change('connected')
    for (let index = 0; index <= 3; index++) await sample({ ...f, pc, conn }, index, index * 85)
    expect(pc.createOffer).not.toHaveBeenCalled()

    for (let index = 4; index <= 12; index++) await sample({ ...f, pc, conn }, index, index * 85)
    expect(pc.createOffer).toHaveBeenCalledOnce()
  })

  it.each(['inbound', 'outbound'])('uses the periodic WebRTC %s voice counters for the selected pair', async (direction) => {
    const f = fixture(false, metered, 'media')
    f.pc.change('connected')
    let index = 0
    Object.assign(f.pc, { getStats: async () => new Map<string, object>([
      ['transport', { type: 'transport', selectedCandidatePairId: 'pair' }],
      ['pair', { type: 'candidate-pair', localCandidateId: 'local', remoteCandidateId: 'remote' }],
      ['local', { candidateType: 'srflx' }],
      ['remote', { candidateType: 'srflx' }],
      ['in', { id: 'in', type: 'inbound-rtp', kind: 'audio', timestamp: Date.now(),
        packetsReceived: index * (direction === 'inbound' ? 415 : 500), packetsLost: direction === 'inbound' ? 85 * index : 0 }],
      ['out', { id: 'out', type: 'outbound-rtp', kind: 'audio', packetsSent: 500 * index }],
      ['rtcp', { id: 'rtcp', type: 'remote-inbound-rtp', kind: 'audio', localId: 'out',
        timestamp: Date.now(), packetsLost: direction === 'outbound' ? 85 * index : 0 }],
      ['video', { id: 'video', type: 'inbound-rtp', kind: 'video', packetsReceived: 200, packetsLost: 0 }],
    ]) })
    for (; index <= 3; index++) {
      await vi.advanceTimersByTimeAsync(10_000)
      await MediaCallHandler.logReceiverSnapshot(f.conn, 'remote', 'periodic', () => true)
    }
    await vi.advanceTimersByTimeAsync(0)
    expect(f.pc.createOffer).toHaveBeenCalledOnce()
  })
})

describe('manual Direct / TURN transport switching', () => {
  it('negotiates an in-place Cloudflare restart when the answering side detects the outage first', async () => {
    const caller = fixture(false, [], 'media')
    const callee = fixture(true, [], 'media')
    await switchConnectionTransport(caller.conn, 'turn')
    await callee.peer._handleMessage({ ...caller.send.mock.lastCall![0], src: 'remote' })
    setConnectionTransportAuto(caller.conn)
    for (const side of [caller, callee]) {
      side.pc.connectionState = 'connected'
      side.pc.change('completed')
      side.pc.createOffer.mockClear()
      side.send.mockClear()
    }
    appTrail.clear()

    callee.pc.change('disconnected')
    expect(callee.send).toHaveBeenCalledTimes(1)
    caller.peer._handleMessage({ ...callee.send.mock.lastCall![0], src: 'remote' })
    await vi.advanceTimersByTimeAsync(0)
    expect(caller.pc.createOffer).toHaveBeenCalledExactlyOnceWith({ iceRestart: true })
    const offer = caller.send.mock.lastCall![0]
    expect(offer).toMatchObject({ type: 'OFFER', payload: {
      connectionId: 'dc_test', liraIceRestart: 'cloudflare', liraIceForceRelay: 1, liraTurnIceRecovery: 1,
    } })
    await callee.peer._handleMessage({ ...offer, src: 'remote' })
    expect(callee.pc.createOffer).not.toHaveBeenCalled()
    expect(callee.send.mock.lastCall![0]).toMatchObject({ type: 'ANSWER', payload: {
      connectionId: 'dc_test', liraIceRestart: 'cloudflare', liraIceForceRelay: 1,
    } })
    expect(callee.pc.setConfiguration).toHaveBeenLastCalledWith({
      iceServers: cloudflare, iceTransportPolicy: 'relay',
    })

    for (const side of [caller, callee]) side.pc.change('completed')
    await vi.advanceTimersByTimeAsync(TURN_ICE_RESTART_TIMEOUT_MS)
    for (const side of [caller, callee]) {
      expect(side.conn.close).not.toHaveBeenCalled()
      expect(getConnectionTransportInfo(side.conn)?.relayTier).toBe('cloudflare')
      expect(getConnectionTransportInfo(side.conn)?.iceRestartPending).toBeUndefined()
    }
    expect(getConnectionTransportInfo(caller.conn)?.manualOverride).toBeUndefined()
    expect(getConnectionTransportInfo(callee.conn)?.manualOverride).toBe('turn')
    expect(appTrail.list()).toContainEqual(expect.objectContaining({
      event: 'rtc.turn-ice-restart',
      data: expect.objectContaining({ trigger: 'ice=disconnected', phase: 'recovered' }),
    }))
    expect(JSON.stringify(appTrail.list())).not.toContain('cloudflare')
  })

  it('does not send a restart offer after the original TURN route recovers while credentials are pending', async () => {
    const f = fixture(false, metered, 'media')
    await switchConnectionTransport(f.conn, 'turn')
    f.pc.connectionState = 'connected'
    f.pc.change('completed')
    f.send.mockClear()
    let deliverServers!: (servers: typeof cloudflare) => void
    f.load.mockImplementationOnce(() => new Promise(resolve => { deliverServers = resolve }))

    f.pc.change('disconnected')
    f.pc.change('completed')
    deliverServers(cloudflare)
    await vi.advanceTimersByTimeAsync(TURN_ICE_RESTART_TIMEOUT_MS)
    expect(f.send).not.toHaveBeenCalled()
    expect(f.conn.close).not.toHaveBeenCalled()
  })

  it('switches repeatedly between Direct and TURN without cooldown limits and clears switching on ICE connect', async () => {
    const f = fixture(false, metered, 'media')
    f.pc.change('connected')

    const toTurn = await switchConnectionTransport(f.conn, 'turn')
    expect(toTurn).toEqual({ ok: true, relayTier: 'cloudflare' })
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({
      iceServers: cloudflare,
      iceTransportPolicy: 'relay',
    }))
    expect(f.send).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'OFFER',
      payload: expect.objectContaining({
        connectionId: 'dc_test',
        liraIceRestart: 'cloudflare',
        liraIceForceRelay: 1,
        liraManualTransport: 'turn',
      }),
    }))
    expect(getConnectionTransportInfo(f.conn)).toEqual({
      mode: 'turn',
      relayTier: 'cloudflare',
      manualOverride: 'turn',
      switching: true,
    })

    f.pc.change('connected')
    expect(getConnectionTransportInfo(f.conn)?.switching).toBe(false)

    const toDirect = await switchConnectionTransport(f.conn, 'direct')
    expect(toDirect).toEqual({ ok: true })
    expect(f.pc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({
      iceServers: stun,
      iceTransportPolicy: 'all',
    }))
    expect(f.send).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'OFFER',
      payload: expect.objectContaining({
        connectionId: 'dc_test',
        liraIceRestart: 'direct',
        liraManualTransport: 'direct',
      }),
    }))
    expect(getConnectionTransportInfo(f.conn)).toEqual({
      mode: 'direct',
      relayTier: undefined,
      manualOverride: 'direct',
      switching: true,
    })

    f.pc.change('connected')
    const backToTurn = await switchConnectionTransport(f.conn, 'turn')
    expect(backToTurn).toEqual({ ok: true, relayTier: 'cloudflare' })
    expect(f.pc.createOffer).toHaveBeenCalledTimes(3)
  })

  it('falls back to Metered TURN on manual TURN switch when Cloudflare returns no servers and errors if none exist', async () => {
    const f1 = fixture(false, metered, 'media')
    f1.pc.change('connected')
    f1.load.mockResolvedValue([])
    expect(await switchConnectionTransport(f1.conn, 'turn')).toEqual({ ok: true, relayTier: 'metered' })
    expect(f1.pc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({
      iceServers: metered,
      iceTransportPolicy: 'relay',
    }))

    const f2 = fixture(false, [], 'media')
    f2.pc.change('connected')
    f2.load.mockResolvedValue([])
    expect(await switchConnectionTransport(f2.conn, 'turn')).toEqual({ ok: false, reason: 'no_turn_servers' })
    expect(getConnectionTransportInfo(f2.conn)?.switching).toBe(false)
    expect(getConnectionTransportInfo(f2.conn)?.manualOverride).toBeUndefined()
  })

  it('routes callee manual switch requests to originator and answers direct restart offers in place', async () => {
    const callee = fixture(true, metered, 'media')
    callee.pc.change('connected')

    expect(await switchConnectionTransport(callee.conn, 'turn')).toEqual({ ok: true })
    expect(callee.send).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'CANDIDATE',
      dst: 'remote',
      payload: expect.objectContaining({
        connectionId: 'dc_test',
        liraRestartRequest: true,
        liraTargetTransport: 'turn',
      }),
    }))

    expect(await switchConnectionTransport(callee.conn, 'direct')).toEqual({ ok: true })
    expect(callee.send).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'CANDIDATE',
      dst: 'remote',
      payload: expect.objectContaining({
        connectionId: 'dc_test',
        liraTransportSwitchRequest: 'direct',
      }),
    }))

    await callee.peer._handleMessage({
      type: 'OFFER',
      src: 'remote',
      payload: {
        connectionId: 'dc_test',
        liraIceRestart: 'direct',
        liraManualTransport: 'direct',
        sdp: { type: 'offer', sdp: 'direct-restart-offer' },
      },
    })
    expect(callee.pc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({
      iceServers: stun,
      iceTransportPolicy: 'all',
    }))
    expect(callee.send).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'ANSWER',
      payload: expect.objectContaining({
        connectionId: 'dc_test',
        liraIceRestart: 'direct',
        liraManualTransport: 'direct',
      }),
    }))

    const originator = fixture(false, metered, 'media')
    originator.pc.change('connected')
    originator.peer._handleMessage({
      type: 'CANDIDATE',
      src: 'remote',
      payload: { connectionId: 'dc_test', liraTransportSwitchRequest: 'direct', reason: 'remote_manual_switch' },
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(originator.send).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'OFFER',
      payload: expect.objectContaining({
        connectionId: 'dc_test',
        liraIceRestart: 'direct',
        liraManualTransport: 'direct',
      }),
    }))
  })

  it('prevents automatic degradation fallback while pinned to manual direct until restored to auto', async () => {
    const f = fixture(false, metered, 'media')
    f.pc.change('connected')

    await switchConnectionTransport(f.conn, 'direct')
    f.pc.change('connected')
    expect(f.pc.createOffer).toHaveBeenCalledTimes(1)

    // Automatic forceDegradedUpgrade is blocked while manually pinned to direct
    expect(await forceDegradedUpgrade(f.pc, 'sustained_packet_loss_or_jitter')).toBe(false)
    expect(f.pc.createOffer).toHaveBeenCalledTimes(1)

    // Voice route observer loss windows also do not auto-escalate while manually pinned to direct
    for (let i = 0; i <= 3; i++) {
      if (i > 0) await vi.advanceTimersByTimeAsync(10_000)
      observeVoiceRoute(f.conn, {
        pairId: 'direct',
        relayed: false,
        rttMs: 25,
        inbound: { id: 'audio', timestamp: Date.now(), packets: 500 * i, lost: 85 * i },
      })
      await vi.advanceTimersByTimeAsync(0)
    }
    expect(f.pc.createOffer).toHaveBeenCalledTimes(1)

    // Returning to auto re-enables automatic fallback
    expect(setConnectionTransportAuto(f.conn)).toBe(true)
    expect(getConnectionTransportInfo(f.conn)?.manualOverride).toBeUndefined()
    expect(await forceDegradedUpgrade(f.pc, 'sustained_packet_loss_or_jitter')).toBe(true)
    expect(f.pc.createOffer).toHaveBeenCalledTimes(2)
  })

  it('constructs redialed calls with relay policy when preparePeerManualTransport pins TURN and clears on remote signal', async () => {
    const observedConfigs: any[] = []
    const baseConfig = { iceServers: stun, iceTransportPolicy: 'all' }
    const send = vi.fn()
    const peer: any = {
      options: { config: baseConfig },
      socket: { send },
      getConnection: () => undefined,
      _handleMessage: vi.fn(),
      _addConnection: vi.fn(),
      on: vi.fn(),
      call: vi.fn(() => {
        observedConfigs.push(peer.options.config)
        return { peer: 'remote', connectionId: 'mc_turn', type: 'media', peerConnection: new Connection(), on: vi.fn() }
      }),
    }
    const load = vi.fn(async () => cloudflare)
    installRtcTransportPriority(peer, { cloudflare: load, metered, discovery: stun })

    const prepTurn = await preparePeerManualTransport(peer, 'remote', 'turn')
    expect(prepTurn).toEqual({ ok: true, relayTier: 'cloudflare' })

    const turnCall = peer.call('remote', {} as any)
    peer._addConnection('remote', turnCall)
    expect(observedConfigs[0]).toEqual(expect.objectContaining({
      iceServers: cloudflare,
      iceTransportPolicy: 'relay',
    }))
    // Base peer config is restored immediately after peer.call returns
    expect(peer.options.config).toBe(baseConfig)
    expect(getConnectionTransportInfo(turnCall)).toEqual({
      mode: 'turn',
      relayTier: 'cloudflare',
      manualOverride: 'turn',
      switching: true,
    })
    turnCall.peerConnection.change('connected')
    expect(getConnectionTransportInfo(turnCall)?.switching).toBe(false)

    // Remote peer clearing manual transport removes the pinned TURN entry
    notifyRemoteClearManualTransport(peer, 'remote', 'mc_turn')
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'CANDIDATE',
      dst: 'remote',
      payload: { connectionId: 'mc_turn', liraClearManualTransport: 1 },
    }))
    peer._handleMessage({
      type: 'CANDIDATE',
      src: 'remote',
      payload: { connectionId: 'mc_turn', liraClearManualTransport: 1 },
    })

    const nextCall = peer.call('remote', {} as any)
    peer._addConnection('remote', nextCall)
    expect(observedConfigs[1]).toBe(baseConfig)
    expect(getConnectionTransportInfo(nextCall)?.manualOverride).toBeUndefined()
  })

  it('loads Metered credentials dynamically only when Cloudflare is unavailable and supports async legacy fallback', async () => {
    const loadCloudflare = vi.fn(async () => cloudflare)
    const loadMetered = vi.fn(async () => metered)
    const makePeer = () => {
      const pc = new Connection()
      const conn: any = { peer: 'remote', connectionId: 'dc_async', type: 'data', peerConnection: pc, close: vi.fn(), options: {}, on: vi.fn() }
      const peer: any = { socket: { send: vi.fn() }, getConnection: () => conn, _handleMessage: vi.fn(), _addConnection: vi.fn(), on: vi.fn() }
      installRtcTransportPriority(peer, { cloudflare: loadCloudflare, metered: loadMetered, discovery: stun })
      peer._addConnection('remote', conn)
      return { pc, conn, peer }
    }

    const working = makePeer()
    await vi.advanceTimersByTimeAsync(DIRECT_ATTEMPT_MS)
    expect(loadCloudflare).toHaveBeenCalledTimes(1)
    expect(loadMetered).not.toHaveBeenCalled()
    working.pc.change('connected')
    await vi.advanceTimersByTimeAsync(RELAY_ATTEMPT_MS)
    expect(loadMetered).not.toHaveBeenCalled()

    loadCloudflare.mockResolvedValueOnce([])
    const fallback = makePeer()
    await vi.advanceTimersByTimeAsync(DIRECT_ATTEMPT_MS)
    expect(loadMetered).toHaveBeenCalledTimes(1)
    expect(fallback.pc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({ iceServers: [...stun, ...metered] }))

    const legacyPc = new Connection()
    const legacyConn: any = { peer: 'legacy', connectionId: 'dc_legacy', type: 'data', peerConnection: legacyPc, close: vi.fn(), options: { _payload: {} }, on: vi.fn() }
    const legacyPeer: any = { socket: { send: vi.fn() }, getConnection: () => legacyConn, _handleMessage: vi.fn(), _addConnection: vi.fn(), on: vi.fn() }
    installRtcTransportPriority(legacyPeer, { cloudflare: loadCloudflare, metered: loadMetered, discovery: stun })
    legacyPeer._addConnection('legacy', legacyConn)
    await vi.advanceTimersByTimeAsync(0)
    expect(loadMetered).toHaveBeenCalledTimes(2)
    expect(legacyPc.setConfiguration).toHaveBeenLastCalledWith(expect.objectContaining({ iceServers: [...stun, ...metered] }))
  })

  it('defers incoming legacy PeerJS offers until delayed Metered credentials arrive so the first ICE gathering uses the relay', async () => {
    const createLegacyPeer = (loadMetered: () => Promise<RTCIceServer[]>) => {
      const baseConfig = { iceServers: stun, iceTransportPolicy: 'all' }
      const conns = new Map<string, any>()
      const createdIceConfigs: RTCIceServer[][] = []
      const deliveredCandidates: any[] = []
      const peer: any = {
        options: { config: baseConfig },
        socket: { send: vi.fn() },
        getConnection: (_src: string, cid: string) => conns.get(cid),
        _addConnection: vi.fn(),
        _handleMessage: vi.fn((message: any) => {
          if (message.type === 'CANDIDATE') {
            deliveredCandidates.push(message)
            return
          }
          if (message.type !== 'OFFER') return
          const payload = message.payload
          if (payload.type === 'data') {
            // PeerJS DataConnection reads provider.options.config when creating RTCPeerConnection
            // before starting setRemoteDescription/createAnswer/ICE gathering.
            createdIceConfigs.push([...peer.options.config.iceServers])
            const pc = new Connection()
            const conn: any = {
              peer: message.src,
              connectionId: payload.connectionId,
              type: 'data',
              peerConnection: pc,
              close: vi.fn(),
              options: { _payload: payload },
              on: vi.fn(),
            }
            conns.set(payload.connectionId, conn)
            peer._addConnection(message.src, conn)
            return
          }
          const mediaConn: any = {
            peer: message.src,
            connectionId: payload.connectionId,
            type: 'media',
            peerConnection: undefined as any,
            close: vi.fn(),
            options: { _payload: payload },
            on: vi.fn(),
            answer: () => {
              createdIceConfigs.push([...peer.options.config.iceServers])
              mediaConn.peerConnection = new Connection()
            },
          }
          conns.set(payload.connectionId, mediaConn)
          peer._addConnection(message.src, mediaConn)
          mediaConn.answer()
        }),
        on: vi.fn(),
      }
      installRtcTransportPriority(peer, { cloudflare: async () => cloudflare, metered: loadMetered, discovery: stun })
      return { peer, conns, createdIceConfigs, deliveredCandidates, baseConfig }
    }

    let resolveData!: (servers: RTCIceServer[]) => void
    const dataLoader = vi.fn(() => new Promise<RTCIceServer[]>(resolve => { resolveData = resolve }))
    const dataHarness = createLegacyPeer(dataLoader)

    dataHarness.peer._handleMessage({
      type: 'OFFER',
      src: 'legacy-peer',
      payload: { type: 'data', connectionId: 'dc_legacy_delayed', sdp: { type: 'offer', sdp: 'legacy-offer' } },
    })
    const earlyCandidate = {
      type: 'CANDIDATE',
      src: 'legacy-peer',
      payload: { connectionId: 'dc_legacy_delayed', candidate: { candidate: 'candidate:1' } },
    }
    dataHarness.peer._handleMessage(earlyCandidate)

    // First ICE negotiation must wait for Metered credentials instead of starting with STUN only.
    expect(dataHarness.createdIceConfigs).toHaveLength(0)
    expect(dataHarness.deliveredCandidates).toHaveLength(0)

    resolveData(metered)
    await vi.advanceTimersByTimeAsync(0)

    expect(dataHarness.createdIceConfigs).toEqual([[...stun, ...metered]])
    expect(dataHarness.deliveredCandidates).toEqual([earlyCandidate])
    expect(dataHarness.peer.options.config).toBe(dataHarness.baseConfig)

    let resolveMedia!: (servers: RTCIceServer[]) => void
    const mediaLoader = vi.fn(() => new Promise<RTCIceServer[]>(resolve => { resolveMedia = resolve }))
    const mediaHarness = createLegacyPeer(mediaLoader)

    mediaHarness.peer._handleMessage({
      type: 'OFFER',
      src: 'legacy-peer',
      payload: { type: 'media', connectionId: 'mc_legacy_delayed', sdp: { type: 'offer', sdp: 'legacy-media-offer' } },
    })
    expect(mediaHarness.createdIceConfigs).toHaveLength(0)

    resolveMedia(metered)
    await vi.advanceTimersByTimeAsync(0)

    expect(mediaHarness.createdIceConfigs).toEqual([[...stun, ...metered]])
    expect(mediaHarness.peer.options.config).toBe(mediaHarness.baseConfig)
  })
})
