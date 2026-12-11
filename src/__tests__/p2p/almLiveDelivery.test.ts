import { afterEach, describe, expect, it, vi } from 'vitest'
import { ALM_CONTROL_VERSION, AlmLive, type AlmEdge, type AlmLiveDeps } from '../../p2p/almLive'
import { AlmTree } from '../../p2p/almTree'
import { AlmAssembler, packetizeFrame, type AlmFrame } from '../../p2p/almPackets'
import { AlmSendQueue } from '../../p2p/almSendQueue'

class FakePeerConnection {
  connectionState = 'connected'
  getConfiguration() { return {} }
  setConfiguration = vi.fn()
  close = vi.fn()
  createDataChannel() { return { readyState: 'connecting', close: vi.fn() } }
  async createOffer() { return { type: 'offer', sdp: 'test' } }
  async setLocalDescription() {}
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })

async function harness() {
  vi.stubGlobal('RTCPeerConnection', FakePeerConnection)
  const deps: AlmLiveDeps = {
    id: () => 'relay', peers: () => [], eligible: () => true, watching: () => true,
    send: vi.fn(), ice: async () => ({}), stream: vi.fn(), rtp: vi.fn(), log: vi.fn(),
  }
  const live = new AlmLive(deps)
  // Exercise the native channel handlers without opening a browser or codecs.
  const internal = live as any
  const session = internal.makeSession('presenter', 'epoch', { codec: 'vp8', codedWidth: 1920, codedHeight: 1080, temporalLayers: 3 })
  internal.sessions.set(session.root, session)
  session.queue = { push: vi.fn(), reset: vi.fn() }
  async function link(edge: AlmEdge, bufferedAmount = 0) {
    session.edges.push(edge)
    const result = await internal.createLink(session, edge, false)
    const channel = {
      readyState: 'open', bufferedAmount, send: vi.fn(), close: vi.fn(),
      onmessage: null as ((event: { data: ArrayBuffer }) => void) | null,
    }
    internal.attachChannel(session, result, channel)
    return { link: result, channel }
  }
  const incoming = await link({ id: 'input', parent: 'presenter', child: 'relay', maxLayer: 2 })
  const child = await link({ id: 'child', parent: 'relay', child: 'viewer', maxLayer: 2 })
  return { live, deps, internal, session, incoming, child, link }
}

async function presenter() {
  const result = await harness()
  const { internal, session } = result
  internal.sessions.delete(session.root)
  session.root = 'relay'
  internal.sessions.set(session.root, session)
  session.edges = session.edges.filter((edge: AlmEdge) => edge.id !== 'input')
  session.links.delete('input')
  session.tree = new AlmTree('relay')
  session.tree.add('viewer')
  session.source = { requestKey: vi.fn(), close: vi.fn() }
  session.viewers.set('viewer', Date.now())
  session.playing.add('viewer')
  return result
}

const video = (sequence = 0, key = true, temporalLayer = 0): AlmFrame => ({
  sequence, timestamp: sequence * 33_333, key, temporalLayer,
  layerSequences: [sequence, sequence, sequence], data: new Uint8Array(25_000),
})
const oversizedVideo = (sequence: number): AlmFrame => ({ ...video(sequence), data: new Uint8Array(600_000) })

describe('ALM live delivery over native channel handlers', () => {
  it('forwards undisplayed layers without copying their payloads into a contiguous buffer', async () => {
    const { incoming, child, session } = await harness()
    for (const packet of packetizeFrame(video())) incoming.channel.onmessage!({ data: packet })
    session.localLayer = 0
    session.queue.push.mockClear()
    child.channel.send.mockClear()
    const packets = packetizeFrame(video(1, false, 2))
    const copy = vi.spyOn(Uint8Array.prototype, 'set')
    for (const packet of packets) incoming.channel.onmessage!({ data: packet })
    expect(copy.mock.calls.length).toBe(0)
    expect(session.queue.push).not.toHaveBeenCalled()
    expect(child.channel.send).toHaveBeenCalledTimes(packets.length)
    expect(child.channel.send.mock.calls[0][0]).toBe(packets[0])
  })

  it('defers copying through the playback queue and remaps its sequence without altering forwarded headers', async () => {
    const { incoming, child, session } = await harness()
    session.localLayer = 0
    const source = { ...video(9), layerSequences: [2, 5, 9] }, packets = packetizeFrame(source)
    const copy = vi.spyOn(Uint8Array.prototype, 'set')
    for (const packet of packets) incoming.channel.onmessage!({ data: packet })
    expect(copy.mock.calls.length).toBe(0)
    const queued = session.queue.push.mock.calls[0][0] as AlmFrame
    expect(queued.sequence).toBe(2)
    expect(new DataView(child.channel.send.mock.calls[0][0]).getUint32(4)).toBe(9)
    expect(queued.data).toEqual(source.data)
    expect(copy.mock.calls.length).toBe(packets.length)
  })

  it('forwards the original validated packet buffers to every child and still assembles for local playback', async () => {
    const { session, incoming, child, link } = await harness()
    const sibling = await link({ id: 'sibling', parent: 'relay', child: 'other', maxLayer: 2 })
    const frame = video(), packets = packetizeFrame(frame)
    incoming.channel.onmessage!({ data: packets[2] })
    incoming.channel.onmessage!({ data: packets[0] })
    expect(child.channel.send).not.toHaveBeenCalled()
    incoming.channel.onmessage!({ data: packets[1] })
    expect(session.queue.push).toHaveBeenCalledWith(frame)
    for (const output of [child.channel, sibling.channel]) {
      expect(output.send).toHaveBeenCalledTimes(packets.length)
      packets.forEach((packet, index) => expect(output.send.mock.calls[index][0]).toBe(packet))
    }
  })

  it('keeps a congested edge from blocking siblings or audio, and waits for a keyframe to repair it', async () => {
    const { internal, session, child, link, deps } = await harness()
    const sibling = await link({ id: 'sibling', parent: 'relay', child: 'other', maxLayer: 2 })
    child.channel.bufferedAmount = 195_000
    internal.forward(session, video(1, false))
    expect(child.channel.send).not.toHaveBeenCalled()
    expect(child.link.blocked).toBe(1)
    expect(sibling.channel.send).toHaveBeenCalledTimes(3)
    expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'key' }))
    const audio = { ...video(0), media: 'audio', data: new Uint8Array([1, 2]) }
    internal.forward(session, audio)
    expect(child.channel.send).toHaveBeenCalledOnce()
    child.channel.bufferedAmount = 0
    internal.forward(session, video(2, false))
    expect(child.channel.send).toHaveBeenCalledOnce()
    internal.forward(session, video(3, true))
    expect(child.channel.send).toHaveBeenCalledTimes(4)
    internal.forward(session, video(4, false))
    expect(child.channel.send).toHaveBeenCalledTimes(7)
  })

  it('preserves temporal filtering while forwarding the audio packets unchanged', async () => {
    const { incoming, child, session } = await harness()
    const decodeAudio = vi.fn()
    session.audioSink = { decode: decodeAudio, close: vi.fn() }
    child.link.edge.maxLayer = 0
    for (const packet of packetizeFrame(video())) incoming.channel.onmessage!({ data: packet })
    child.channel.send.mockClear()
    for (const packet of packetizeFrame(video(1, false, 2))) incoming.channel.onmessage!({ data: packet })
    expect(child.channel.send).not.toHaveBeenCalled()
    const audio: AlmFrame = { ...video(), media: 'audio', data: new Uint8Array([4, 5]) }
    const [packet] = packetizeFrame(audio)
    incoming.channel.onmessage!({ data: packet })
    expect(child.channel.send).toHaveBeenCalledOnce()
    expect(child.channel.send.mock.calls[0][0]).toBe(packet)
    expect(decodeAudio).toHaveBeenCalledExactlyOnceWith(audio)
  })

  it('coalesces recovery keyframe requests from multiple congested children at the source', async () => {
    const { internal, session, child, link } = await harness()
    session.tree = new AlmTree('relay')
    session.source = { requestKey: vi.fn() }
    child.channel.bufferedAmount = 195_000
    await link({ id: 'sibling', parent: 'relay', child: 'other', maxLayer: 2 }, 195_000)
    internal.forward(session, video(1, false))
    expect(session.source.requestKey).toHaveBeenCalledOnce()
  })

  it('sizes each edge from its own fresh receipt and ignores stale delivery samples', async () => {
    const { internal, session, child, link } = await harness()
    const sibling = await link({ id: 'sibling', parent: 'relay', child: 'other', maxLayer: 2 }, 60_000)
    child.channel.bufferedAmount = 60_000
    child.link.deliveredBps = sibling.link.deliveredBps = 2_000_000
    child.link.receiptAt = Date.now()
    sibling.link.receiptAt = Date.now() - 6001
    internal.forward(session, video(1, false))
    expect(child.channel.send).not.toHaveBeenCalled()
    expect(sibling.channel.send).toHaveBeenCalledTimes(3)
  })

  it('requests selective RTP fallback once after repeated oversized keyframes', async () => {
    const { internal, session, child, deps, link } = await harness()
    internal.forward(session, oversizedVideo(0))
    internal.forward(session, oversizedVideo(1))
    expect(deps.send).not.toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'edge-fallback' }))
    const sibling = await link({ id: 'sibling', parent: 'relay', child: 'other', maxLayer: 2 })
    internal.forward(session, oversizedVideo(2))
    internal.forward(session, video(3))
    expect(child.channel.send.mock.calls.length).toBe(0)
    expect(vi.mocked(deps.send).mock.calls.filter(([, msg]) => msg.kind === 'edge-fallback')).toHaveLength(1)
    expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'edge-fallback', edge: 'child' }))
    expect(sibling.channel.send).toHaveBeenCalledTimes(3)
  })

  it('restores RTP for the oversized edge at the source and retains the healthy sibling', async () => {
    const { internal, session, child, deps, link } = await presenter()
    internal.forward(session, oversizedVideo(0))
    internal.forward(session, oversizedVideo(1))
    const sibling = await link({ id: 'sibling', parent: 'relay', child: 'other', maxLayer: 2 })
    session.tree.add('other')
    internal.forward(session, oversizedVideo(2))
    internal.forward(session, video(3))
    expect(child.channel.send.mock.calls.length).toBe(0)
    expect(deps.rtp).toHaveBeenCalledWith('viewer', false)
    expect(deps.rtp).not.toHaveBeenCalledWith('other', false)
    expect(deps.send).toHaveBeenCalledWith('viewer', expect.objectContaining({ kind: 'stop' }))
    expect(session.tree.parents.has('viewer')).toBe(false)
    expect(session.tree.parents.get('other')).toBe('relay')
    expect(sibling.channel.send).toHaveBeenCalledTimes(3)
    expect(child.link.pc.close).toHaveBeenCalledOnce()
  })

  it('keeps the affected viewer on RTP through renewals and delayed ready messages after a recovery rejection', async () => {
    const { live, internal, session, deps } = await presenter()
    for (let i = 0; i < 3; i++) internal.forward(session, oversizedVideo(i))
    vi.mocked(deps.send).mockClear()
    vi.mocked(deps.rtp).mockClear()

    const envelope = { v: ALM_CONTROL_VERSION, root: 'relay', epoch: 'epoch' }
    for (let retry = 0; retry < 3; retry++) {
      await live.receive('viewer', { ...envelope, kind: 'join', h: 4320 })
      await live.receive('viewer', { ...envelope, kind: 'ready' })
    }
    await live.receive('viewer', { ...envelope, kind: 'playing', edge: 'child' })
    expect(session.tree.parents.has('viewer')).toBe(false)
    expect(deps.send).not.toHaveBeenCalledWith('viewer', expect.objectContaining({ kind: 'config' }))
    expect(deps.rtp).not.toHaveBeenCalledWith('viewer', true)

    await live.receive('legacy-viewer', { ...envelope, v: 2, kind: 'join', h: 4320 })
    expect(deps.send).not.toHaveBeenCalledWith('legacy-viewer', expect.objectContaining({ kind: 'config' }))
    await live.receive('new-viewer', { ...envelope, kind: 'join', h: 4320 })
    expect(deps.send).toHaveBeenCalledWith('new-viewer', expect.objectContaining({ kind: 'config' }))
  })

  it('exposes playback health on the counters of the ALM stream shown to the viewer', async () => {
    const { live, session, incoming } = await harness()
    const stream = {} as MediaStream
    session.sink = { stream }
    session.confirmedInput = incoming.link.edge.id
    incoming.link.videoBytes = 20_000
    expect(live.transmissionCounters(stream, false)?.rows[0]).toMatchObject({
      freezeCount: 0, freezeDurationSec: 0, droppedFrames: 0,
    })
  })

  it('lets a viewer join and accept synchronized audio with no encoding APIs', async () => {
    const { live, deps, internal } = await harness()
    vi.stubGlobal('VideoEncoder', undefined)
    vi.stubGlobal('AudioEncoder', undefined)
    vi.stubGlobal('MediaStreamTrackProcessor', undefined)
    vi.stubGlobal('VideoDecoder', class { static async isConfigSupported() { return { supported: true } } })
    vi.stubGlobal('AudioDecoder', undefined)
    vi.stubGlobal('AudioContext', class {
      createGain() { return { gain: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() } }
      createAnalyser() { return { connect: vi.fn(), disconnect: vi.fn() } }
      async close() {}
    })
    vi.stubGlobal('HTMLCanvasElement', class { captureStream() {} })
    vi.stubGlobal('document', {})
    const prepareSink = vi.spyOn(internal, 'prepareSink').mockImplementation(() => {})
    try {
      live.watch('presenter', true)
      expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'join' }))
      const audio = { codec: 'opus', sampleRate: 44100, numberOfChannels: 2 }
      await live.receive('presenter', { kind: 'config', root: 'presenter', epoch: 'new-epoch', v: ALM_CONTROL_VERSION,
        config: { codec: 'vp8', codedWidth: 640, codedHeight: 480 }, audio })
      expect(prepareSink).toHaveBeenCalledWith(expect.objectContaining({ audioConfig: audio, audioSink: expect.anything() }))
      expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'ready', epoch: 'new-epoch' }))
    } finally { live.close() }
  })

  it('reports why native ALM is unavailable when the encoded preview is missing', async () => {
    const { live, deps } = await harness()
    try {
      await live.start({ kind: 'gstreamer', track: {} as MediaStreamTrack })
      expect(deps.log).toHaveBeenCalledWith('unsupported', { source: 'gstreamer', reason: 'encoded-preview-unavailable' })
    } finally { live.close() }
  })

  it('falls back three seconds after confirmed native playback stops with an open channel', async () => {
    vi.useFakeTimers()
    const { live, internal, session, deps, incoming } = await harness()
    const track = { requestFrame: vi.fn(), stop: vi.fn() }
    const stream = { getVideoTracks: () => [track], getTracks: () => [track] }
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ drawImage: vi.fn() }), captureStream: () => stream }) })
    let render!: (frame: { timestamp: number; close: () => void }) => void
    vi.stubGlobal('VideoDecoder', class {
      constructor({ output }: { output: typeof render }) { render = output }
      configure() {}
      close() {}
    })
    session.clock.schedule = (_timestamp: number, play: () => void) => play()
    session.nativeVideo = true
    session.input = incoming.link.edge.id
    session.inputTimestamp = 0
    internal.prepareSink(session)
    try {
      render({ timestamp: 0, close: vi.fn() })
      expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'playing' }))
      vi.advanceTimersByTime(2000)
      render({ timestamp: 2_000_000, close: vi.fn() })
      vi.advanceTimersByTime(2999)
      expect(deps.stream).not.toHaveBeenCalledWith('presenter', null)
      expect(incoming.channel.readyState).toBe('open')
      vi.advanceTimersByTime(1)
      expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'fallback' }))
      expect(deps.stream).toHaveBeenLastCalledWith('presenter', null)
    } finally { live.close() }
  })

  it('restores RTP when scheduled audio stops even though video keeps rendering', async () => {
    vi.useFakeTimers()
    const { live, internal, session, deps, incoming } = await harness()
    const source = await presenter()
    vi.mocked(deps.send).mockImplementation((_peer, message) => {
      if (message.kind === 'fallback') void source.live.receive('viewer', { ...message, root: source.session.root })
    })
    session.audioSink = { lastScheduledAt: Date.now(), close: vi.fn() }
    internal.arm()
    try {
      vi.advanceTimersByTime(2000)
      session.audioSink.lastScheduledAt = Date.now()
      vi.advanceTimersByTime(2000)
      expect(deps.stream).not.toHaveBeenCalledWith('presenter', null)
      vi.advanceTimersByTime(2000)
      expect(deps.stream).not.toHaveBeenCalledWith('presenter', null)
      session.confirmedInput = incoming.link.edge.id
      session.audioSink.lastScheduledAt = Date.now()
      vi.advanceTimersByTime(2000)
      expect(deps.stream).not.toHaveBeenCalledWith('presenter', null)
      session.lastRenderedAt = Date.now()
      vi.advanceTimersByTime(2000)
      expect(incoming.channel.readyState).toBe('open')
      expect(deps.log).toHaveBeenCalledWith('fallback', expect.objectContaining({ error: 'Error: ALM audio stalled', videoAgeMs: 2000 }))
      expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'fallback' }))
      expect(deps.stream).toHaveBeenLastCalledWith('presenter', null)
      expect(source.deps.rtp).toHaveBeenCalledWith('viewer', false)
      expect(session.audioSink.close).toHaveBeenCalledOnce()
    } finally { live.close(); source.live.close() }
  })

  it('falls back when a large recovery keyframe cannot be assembled over a 1 Mbps link', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout'] })
    const { live, internal, session, deps, incoming } = await harness()
    const queue = new AlmSendQueue(vi.fn())
    const assembler = new AlmAssembler()
    const assembled = vi.fn()
    const bitrate = 1_000_000
    let deliveryMs = 0
    const link = {
      bufferedAmount: 0,
      send(packet: ArrayBuffer) {
        link.bufferedAmount += packet.byteLength
        deliveryMs += packet.byteLength * 8000 / bitrate
        setTimeout(() => {
          link.bufferedAmount -= packet.byteLength
          const frame = assembler.push(packet)
          if (frame) assembled(frame)
          incoming.channel.onmessage!({ data: packet })
        }, Math.ceil(deliveryMs))
      },
    }
    session.queue.push.mockImplementation(() => { session.lastRenderedAt = Date.now() })
    session.nativeVideo = true
    try {
      const first = { ...video(), data: new Uint8Array(16 * 1024) }
      expect(queue.send(first, packetizeFrame(first), link, bitrate)).toBe('sent')
      vi.advanceTimersByTime(Math.ceil(deliveryMs))
      expect(session.queue.push).toHaveBeenCalledOnce()
      session.confirmedInput = incoming.link.edge.id
      internal.watchNativeVideo(session)

      deliveryMs = 0
      const recovery = { ...video(1), data: new Uint8Array(500 * 1024) }
      expect(queue.send(recovery, packetizeFrame(recovery), link, bitrate)).toBe('sent')
      expect(deliveryMs).toBeGreaterThan(4000)
      vi.advanceTimersByTime(2999)
      expect(deps.stream).not.toHaveBeenCalledWith('presenter', null)
      vi.advanceTimersByTime(1)
      expect(incoming.channel.readyState).toBe('open')
      expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'fallback' }))
      expect(deps.stream).toHaveBeenLastCalledWith('presenter', null)
      vi.runOnlyPendingTimers()
      expect(link.bufferedAmount).toBe(0)
      expect(assembled).toHaveBeenCalledExactlyOnceWith(first)
    } finally { live.close() }
  })

  it('authenticates relay fallback reports against the current parent and reconnects its children', async () => {
    const { live, session, deps } = await presenter()
    session.tree.add('parent')
    session.tree.add('leaf')
    session.tree.parents.set('viewer', 'parent')
    session.tree.parents.set('leaf', 'viewer')
    session.edges = [
      { id: 'parent-viewer', parent: 'parent', child: 'viewer', maxLayer: 2 },
      { id: 'viewer-leaf', parent: 'viewer', child: 'leaf', maxLayer: 2 },
      { id: 'root-parent', parent: 'relay', child: 'parent', maxLayer: 2 },
    ]
    const report = { v: ALM_CONTROL_VERSION, root: 'relay', epoch: 'epoch', kind: 'edge-fallback', edge: 'parent-viewer' }
    await live.receive('leaf', report)
    await live.receive('parent', { ...report, epoch: 'old' })
    await live.receive('parent', { ...report, edge: 'retired-edge' })
    expect(deps.rtp).not.toHaveBeenCalled()
    await live.receive('parent', report)
    expect(deps.rtp).toHaveBeenCalledWith('viewer', false)
    expect(deps.rtp).not.toHaveBeenCalledWith('leaf', false)
    expect(session.tree.parents.has('viewer')).toBe(false)
    expect(session.tree.parents.has('leaf')).toBe(true)
    expect(session.tree.parents.get('leaf')).not.toBe('viewer')
  })

  it.each([
    { width: 1280, height: 720, frameRate: 60 },
    { width: 1920, height: 1080, frameRate: 30 },
  ])('still restarts capture on dimension/FPS changes with the same bitrate: %j', async settings => {
    const { internal, session } = await harness()
    const track = { getSettings: () => settings }
    session.capture = { kind: 'chromium', track, bitrate: 8_000_000, fps: 60, hardware: true }
    const start = vi.spyOn(internal, 'start').mockResolvedValue(undefined)
    internal.updateBitrate(8_000_000)
    expect(start).toHaveBeenCalledWith({ ...session.capture, fps: settings.frameRate })
  })

  it('applies progressive backoff after viewer fallbacks and resets on a new epoch or explicit unwatch', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('VideoDecoder', class { static async isConfigSupported() { return { supported: true } } })
    vi.stubGlobal('HTMLCanvasElement', class { captureStream() {} })
    vi.stubGlobal('document', {})
    const { live, internal, session, deps, incoming } = await harness()
    const triggerFallback = (epoch: string) => {
      const s = internal.makeSession('presenter', epoch, { codec: 'vp8', codedWidth: 640, codedHeight: 480, temporalLayers: 1 })
      internal.sessions.set('presenter', s)
      s.links.set(incoming.link.edge.id, incoming.link)
      internal.fallback(s, new Error('Native ALM video stalled'))
    }
    try {
      // 1st fallback: 30 s cooldown + enriched diagnostics.
      internal.fallback(session, new Error('Native ALM video stalled'))
      expect(deps.log).toHaveBeenLastCalledWith('fallback', expect.objectContaining({
        root: 'presenter',
        error: 'Error: Native ALM video stalled',
        videoFramesReceived: 0,
        renderedFrames: 0,
        hasInput: false,
        confirmed: false,
        channelState: 'open',
        e2eeMissingKeys: 0,
        fallbackCount: 1,
        cooldownMs: 30_000,
      }))
      vi.mocked(deps.send).mockClear()

      // 10 s renewals during cooldown must not re-join ALM.
      vi.advanceTimersByTime(10_000)
      live.watch('presenter', true, 1080)
      expect(deps.send).not.toHaveBeenCalled()

      // After 30 s cooldown expires, renewal can try ALM again.
      vi.advanceTimersByTime(20_000)
      live.watch('presenter', true, 1080)
      expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'join' }))

      // 2nd fallback in same epoch: 120 s cooldown.
      triggerFallback('epoch')
      expect(deps.log).toHaveBeenLastCalledWith('fallback', expect.objectContaining({ fallbackCount: 2, cooldownMs: 120_000 }))
      vi.mocked(deps.send).mockClear()
      vi.advanceTimersByTime(60_000)
      live.watch('presenter', true, 1080)
      expect(deps.send).not.toHaveBeenCalled()
      vi.advanceTimersByTime(60_000)
      live.watch('presenter', true, 1080)
      expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'join' }))

      // 3rd fallback in same epoch: stays on direct route for the rest of the epoch.
      triggerFallback('epoch')
      expect(deps.log).toHaveBeenLastCalledWith('fallback', expect.objectContaining({ fallbackCount: 3, cooldownMs: null }))
      vi.mocked(deps.send).mockClear()
      vi.advanceTimersByTime(600_000)
      live.watch('presenter', true, 1080)
      expect(deps.send).not.toHaveBeenCalled()

      // New live epoch announced via 'available' clears backoff and re-joins immediately.
      await live.receive('presenter', { v: ALM_CONTROL_VERSION, root: 'presenter', epoch: 'epoch-2', kind: 'available' })
      expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'join' }))

      // Explicit unwatch clears backoff too.
      triggerFallback('epoch-2')
      vi.mocked(deps.send).mockClear()
      live.watch('presenter', false)
      live.watch('presenter', true, 1080)
      expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'join' }))
    } finally { live.close() }
  })

  it('clears fallback backoff after 30 seconds of confirmed stable playback', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('VideoDecoder', class { static async isConfigSupported() { return { supported: true } } })
    vi.stubGlobal('HTMLCanvasElement', class { captureStream() {} })
    vi.stubGlobal('document', {})
    const { live, internal, session, deps } = await harness()
    try {
      internal.fallback(session, new Error('Native ALM video stalled'))
      vi.advanceTimersByTime(30_000)
      const recovered = internal.makeSession('presenter', 'epoch', { codec: 'vp8', codedWidth: 640, codedHeight: 480, temporalLayers: 1 })
      internal.sessions.set('presenter', recovered)
      recovered.confirmedInput = 'input'
      recovered.confirmedAt = Date.now()
      recovered.lastRenderedAt = Date.now()
      vi.advanceTimersByTime(30_000)
      recovered.lastRenderedAt = Date.now()
      internal.tick()
      // Backoff was cleared, so a future fallback starts back at count 1 (30 s) instead of 2 (120 s).
      internal.fallback(recovered, new Error('Native ALM video stalled'))
      expect(deps.log).toHaveBeenLastCalledWith('fallback', expect.objectContaining({ fallbackCount: 1, cooldownMs: 30_000 }))
    } finally { live.close() }
  })

  it('does not poison startup throughput with pre-open or zero-traffic receipts', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const { live, internal, session, incoming, deps } = await harness()
    const source = await presenter()
    try {
      // Unopened incoming channel must not send receipts on tick.
      incoming.channel.readyState = 'connecting'
      incoming.link.lastReceiptSentAt = 0
      vi.mocked(deps.send).mockClear()
      vi.advanceTimersByTime(2000)
      internal.tick()
      expect(deps.send).not.toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'receipt' }))

      // Newly opened channel waits at least 1 s before sending its first receipt.
      incoming.channel.readyState = 'open'
      incoming.channel.onopen!()
      vi.advanceTimersByTime(500)
      internal.tick()
      expect(deps.send).not.toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'receipt' }))
      vi.advanceTimersByTime(600)
      internal.tick()
      expect(deps.send).toHaveBeenCalledWith('presenter', expect.objectContaining({ kind: 'receipt', edge: 'input' }))

      // Parent ignores zero-byte receipts before sending any video frames so startup budget stays intact.
      expect(source.child.link.deliveredBps).toBeNull()
      await source.live.receive('viewer', {
        v: ALM_CONTROL_VERSION, root: source.session.root, epoch: source.session.epoch,
        kind: 'receipt', edge: 'child', bytes: 0, interval: 2000,
      })
      expect(source.child.link.deliveredBps).toBeNull()

      // Once traffic flows, receipts update deliveredBps normally.
      source.child.link.videoFramesSent = 1
      await source.live.receive('viewer', {
        v: ALM_CONTROL_VERSION, root: source.session.root, epoch: source.session.epoch,
        kind: 'receipt', edge: 'child', bytes: 1_000_000, interval: 2000,
      })
      expect(source.child.link.deliveredBps).toBe(4_000_000)
    } finally { live.close(); source.live.close() }
  })

  it('sends audio on its own channel so it never queues behind a video burst', async () => {
    const { internal, session, child } = await harness()
    const audioChannel = {
      readyState: 'open', bufferedAmount: 0, send: vi.fn(), close: vi.fn(),
      onmessage: null as ((event: { data: ArrayBuffer }) => void) | null,
    }
    internal.attachChannel(session, child.link, audioChannel, true)
    child.channel.bufferedAmount = 400_000
    const audio = { ...video(0), media: 'audio' as const, data: new Uint8Array([1, 2]) }
    internal.forward(session, audio)
    expect(audioChannel.send).toHaveBeenCalledOnce()
    expect(child.channel.send).not.toHaveBeenCalled()
    // Peer without the audio channel: closing it falls back to the main one.
    ;(audioChannel as any).onclose()
    expect(child.link.audioChannel).toBeUndefined()
    child.channel.bufferedAmount = 0
    internal.forward(session, { ...audio, sequence: 1 })
    expect(child.channel.send).toHaveBeenCalledOnce()
  })
})
