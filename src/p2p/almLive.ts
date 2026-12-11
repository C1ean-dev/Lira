import { AlmTree } from './almTree'
import { AlmAssembler, AlmFrameQueue, packetizeFrame, type AlmAssembly, type AlmFrame } from './almPackets'
import { AlmVideoSink, AlmVideoSource, supportsAlmEncoding, supportsAlmPlayback, type AlmVideoConfig } from '../media/almVideo'
import { AlmNativeVideoSource, isAlmH264Codec } from '../media/almNativeVideo'
import type { GStreamerEncodedCapture } from '../media/gstreamerEncodedVideo'
import { AlmAudioSource, AlmAudioSink, parseAlmAudioConfig } from '../media/almAudio'
import { AlmCaptureClock, AlmPlayoutClock } from '../media/almClock'
import { markAlmStream } from '../media/almStreams'
import { AlmCapacity } from './almCapacity'
import { AlmSendQueue } from './almSendQueue'
import { AlmSourceAdapter, nativeSourceBitrate } from './almSourceAdaptation'
import type { AlmTransmissionCounters } from '../media/liveTransmissionStats'
import { randomBytes, utf8Bytes } from '../crypto/primitives'
import { decryptRawMediaPayload, encryptRawMediaPayload } from '../crypto/sframe'

export interface AlmLiveE2EE {
  signSignal?: (to: string, root: string, epoch: string, edgeId: string, sdp: string) => Promise<string | null>
  verifySignal?: (from: string, root: string, epoch: string, edgeId: string, sdp: string, sig?: string) => Promise<boolean>
  distributeLiveKey?: (
    viewerId: string,
    root: string,
    epoch: string,
    keyRaw: Uint8Array,
    salt: Uint8Array,
    generation: number
  ) => Promise<boolean>
  getLiveKey?: (root: string, epoch: string, generation: number) => { keyRaw: Uint8Array; salt: Uint8Array } | null
}

export interface AlmEdge { id: string; parent: string; child: string; maxLayer?: number }
export type AlmLiveCapture = { track: MediaStreamTrack; audio?: MediaStreamTrack } & (
  { kind: 'chromium'; bitrate: number; fps: number; hardware: boolean } |
  { kind: 'gstreamer'; encoded?: GStreamerEncodedCapture; hardware?: boolean }
)
type LiveVideoSource = Pick<AlmVideoSource, 'requestKey' | 'close'> &
  Partial<Pick<AlmVideoSource, 'updateBitrate' | 'svcObserved'>>
interface Link {
  edge: AlmEdge
  pc: RTCPeerConnection
  channel?: RTCDataChannel
  audioChannel?: RTCDataChannel
  candidates: RTCIceCandidateInit[]
  assembler: AlmAssembler
  sendQueue: AlmSendQueue
  seen: Set<string>
  openedAt: number
  blocked: number
  sent: number
  received: number
  videoBytes: number
  videoFramesSent: number
  reportedBytes: number
  deliveredBps: number | null
  rttMs: number | null
  statsPending: boolean
  receiptAt: number
  lastReceiptSentAt: number
  fallbackRequested: boolean
}
interface Session {
  root: string
  epoch: string
  config: AlmVideoConfig
  audioConfig?: AudioDecoderConfig
  audioSource?: AlmAudioSource
  audioSink?: AlmAudioSink
  clock: AlmPlayoutClock
  localLayer: number
  videoTimestamp?: number
  videoFramesReceived: number
  renderedFrames: number
  e2eeMissingKeys: number
  viewHeights: Map<string, number | null>
  capacity: AlmCapacity
  measured?: ReturnType<AlmCapacity['observe']>
  lastSample: number
  createdAt: number
  audioFrames: number
  revision: number
  edges: AlmEdge[]
  links: Map<string, Link>
  sink?: AlmVideoSink
  queue?: AlmFrameQueue
  input?: string
  lastRenderedAt: number
  nativeVideo?: boolean
  videoWatchdog?: ReturnType<typeof setTimeout>
  lastKeyRequest: number
  lastRenew: number
  tree?: AlmTree
  viewers: Map<string, number>
  playing: Set<string>
  rtpOnly: Set<string>
  retired: Map<string, { edge: AlmEdge; until: number }>
  source?: LiveVideoSource
  adapter?: AlmSourceAdapter
  capture?: AlmLiveCapture
  lastShed: number
  confirmedInput?: string
  confirmedAt?: number
  inputTimestamp?: number
  liveKey?: { keyRaw: Uint8Array; salt: Uint8Array; generation: number }
  distributedViewers?: Set<string>
  encryptChain?: Promise<void>
  encryptAudioChain?: Promise<void>
  decryptAudioChain?: Promise<void>
  decryptVideoChain?: Promise<void>
}

export interface AlmLiveDeps {
  id: () => string | null
  peers: () => string[]
  eligible: (peerId: string, root: string) => boolean
  watching: (root: string) => boolean
  send: (to: string, payload: Record<string, unknown>) => void
  ice: () => Promise<RTCConfiguration>
  stream: (root: string, stream: MediaStream | null) => void
  rtp: (viewer: string, almPlaying: boolean) => void
  log: (event: string, data: Record<string, unknown>) => void
  e2ee?: AlmLiveE2EE
}

const ALM_E2EE_FRAME_MAGIC = 0x41
const NATIVE_VIDEO_STALL_MS = 3000
const AUDIO_START_TIMEOUT_MS = 12_000
const AUDIO_STALL_MS = 3_000
const RECEIPT_MIN_OPEN_MS = 1_000
const FALLBACK_COOLDOWN_MS = [30_000, 120_000] as const
const FALLBACK_RESET_STABLE_MS = 30_000
// Version 3 separates the audio and video nonce spaces. Mixed versions keep RTP.
export const ALM_CONTROL_VERSION = 3

function almFrameSalt(salt: Uint8Array, media?: AlmFrame['media']): Uint8Array {
  if (media !== 'audio') return salt
  // The counter occupies the last four bytes of the IV. Give audio its own
  // nonce space because its sequence is independent of the video encoder.
  const audioSalt = new Uint8Array(salt)
  audioSalt[0] ^= 0x80
  return audioSalt
}

function buildAlmFrameAad(
  root: string,
  epoch: string,
  generation: number,
  frame: Pick<AlmFrame, 'media' | 'sequence' | 'timestamp' | 'key' | 'temporalLayer'>
): Uint8Array {
  return utf8Bytes(
    `lira-alm-v2|${root}|${epoch}|${generation}|${frame.media ?? 'video'}|${frame.sequence}|${frame.timestamp}|${frame.key ? 1 : 0}|${frame.temporalLayer ?? 0}`
  )
}

/** One presenter coordinates each live; all media edges are native DataChannels. */
export class AlmLive {
  private sessions = new Map<string, Session>()
  private timer: ReturnType<typeof setInterval> | null = null
  private generation = 0
  private pendingSource?: LiveVideoSource
  private pendingAudioSource?: AlmAudioSource
  private configuring = new Map<string, symbol>()
  private pendingSignals: Array<{ from: string; message: any; at: number }> = []
  private wantedHeights = new Map<string, number | null>()
  private fallbackBackoff = new Map<string, { epoch: string; count: number; until: number }>()

  constructor(private deps: AlmLiveDeps) {}

  private send(to: string, session: Session, message: Record<string, unknown>): void {
    this.deps.send(to, { ...message, root: session.root, epoch: session.epoch, v: ALM_CONTROL_VERSION })
  }

  private arm(): void {
    if (!this.timer) this.timer = setInterval(() => this.tick(), 2000)
  }

  async start(capture: AlmLiveCapture, adaptedCap?: number): Promise<void> {
    this.stopSource()
    const generation = ++this.generation
    const root = this.deps.id()
    if (!root) { this.deps.log('unsupported', { source: capture.kind, reason: 'presenter-unavailable' }); return }
    if (capture.kind === 'chromium' && !supportsAlmEncoding()) {
      this.deps.log('unsupported', { source: capture.kind, reason: 'video-encoder-unavailable' }); return
    }
    const { track, audio } = capture
    const captureClock = new AlmCaptureClock()
    const onFailure = (error: unknown) => {
      if (generation !== this.generation) return
      this.deps.log('source-failed', { error: String(error) })
      this.stopSource()
    }
    let source: LiveVideoSource | undefined
    const onVideo = (frame: AlmFrame) => {
      const session = this.sessions.get(root)
      if (source && session?.source === source) this.forwardSourceFrame(session, frame)
    }
    const audioSource = audio ? new AlmAudioSource(captureClock, frame => {
      const session = this.sessions.get(root)
      if (session && session.audioSource === audioSource) this.forwardSourceFrame(session, frame)
    }, onFailure) : undefined
    try {
      let config: AlmVideoConfig
      if (capture.kind === 'gstreamer') {
        if (!capture.encoded) {
          this.deps.log('unsupported', { source: capture.kind, reason: 'encoded-preview-unavailable' })
          return
        }
        const publisher = new AlmNativeVideoSource(capture.encoded, onVideo, onFailure, captureClock)
        source = this.pendingSource = publisher
        config = await publisher.start(track)
      } else {
        const fps = Math.min(capture.fps, track.getSettings().frameRate || capture.fps)
        capture = { ...capture, fps }
        const publisher = new AlmVideoSource(onVideo, onFailure, captureClock)
        source = this.pendingSource = publisher
        config = await publisher.start(track, capture.bitrate, fps, capture.hardware)
      }
      if (generation !== this.generation) { source.close(); return }
      if (!this.validConfig(config)) throw new Error('Invalid ALM video configuration')
      let audioConfig: AudioDecoderConfig | undefined
      if (audio && audioSource) {
        this.pendingAudioSource = audioSource
        audioConfig = await audioSource.start(audio)
      }
      if (generation !== this.generation) { source.close(); audioSource?.close(); return }
      const session = this.makeSession(root, crypto.randomUUID(), config)
      // Native CBR cannot slow down in runtime; the adapter watches edge
      // receipts and, under sustained starvation, restarts this session on
      // the adaptive Chromium encoder instead of freezing once per GOP.
      session.adapter = capture.kind === 'chromium'
        ? new AlmSourceAdapter(adaptedCap ?? capture.bitrate, capture.bitrate, true)
        : new AlmSourceAdapter(
            nativeSourceBitrate(config.codedHeight ?? 1080, Math.round(track.getSettings().frameRate || 60)),
            nativeSourceBitrate(config.codedHeight ?? 1080, Math.round(track.getSettings().frameRate || 60)),
            false)
      session.source = source
      session.audioSource = audioSource
      session.audioConfig = audioConfig
      session.capture = capture
      session.tree = new AlmTree(root)
      if (this.deps.e2ee?.distributeLiveKey) {
        session.liveKey = {
          keyRaw: randomBytes(32),
          salt: randomBytes(12),
          generation: 1,
        }
        session.distributedViewers = new Set()
      }
      this.sessions.set(root, session)
      this.arm()
      for (const peer of this.deps.peers()) if (this.deps.eligible(peer, root)) this.send(peer, session, { kind: 'available' })
      this.deps.log('source-started', { codec: config.codec, fanout: 3, native: capture.kind === 'gstreamer',
        ...(capture.kind === 'chromium' ? { bitrate: capture.bitrate } : {}) })
    } catch (error) {
      source?.close()
      audioSource?.close()
      if (generation === this.generation) this.deps.log('source-unavailable', { error: String(error) })
    } finally {
      if (this.pendingSource === source) this.pendingSource = undefined
      if (this.pendingAudioSource === audioSource) this.pendingAudioSource = undefined
    }
  }

  /** Called with the existing watch renewals, also providing legacy fallback. */
  watch(root: string, watch: boolean, height: number | null = null): void {
    const session = this.sessions.get(root)
    if (!watch) {
      this.wantedHeights.delete(root)
      this.configuring.delete(root)
      this.fallbackBackoff.delete(root)
      if (session && !session.tree) { this.send(root, session, { kind: 'leave' }); this.dispose(session) }
      return
    }
    this.wantedHeights.set(root, height)
    if (session) {
      const level = this.layerFor(height, session.config)
      if (level !== session.localLayer) { session.localLayer = level; session.queue?.reset(); this.requestKey(session) }
    }
    if (!supportsAlmPlayback()) return
    const backoff = this.fallbackBackoff.get(root)
    if (!session && backoff && Date.now() < backoff.until) return
    this.deps.send(root, { kind: 'join', root, h: height, v: ALM_CONTROL_VERSION })
    this.arm()
  }

  async receive(from: string, message: any): Promise<void> {
    const me = this.deps.id()
    if (!me || !message || message.v !== ALM_CONTROL_VERSION || typeof message.root !== 'string' ||
      !this.deps.eligible(from, message.root)) return
    const root = message.root
    let session = this.sessions.get(root)
    if (message.kind === 'available') {
      if (from === root && this.deps.watching(root)) {
        const backoff = this.fallbackBackoff.get(root)
        if (backoff && typeof message.epoch === 'string' && backoff.epoch !== message.epoch) this.fallbackBackoff.delete(root)
        this.watch(root, true, this.wantedHeights.get(root) ?? null)
      }
      return
    }
    if (message.kind === 'join') {
      if (root === me && session?.tree && from !== me && !session.rtpOnly.has(from)) {
        const height = this.validHeight(message.h)
        if (session.tree.parents.has(from) && session.viewHeights.get(from) !== height) {
          session.viewHeights.set(from, height); this.publish(session)
        } else session.viewHeights.set(from, height)
        if (session.liveKey && !session.distributedViewers?.has(from)) {
          void this.distributeLiveKeyToViewer(session, from)
        }
        this.send(from, session, {
          kind: 'config', config: session.config, audio: session.audioConfig, nativeVideo: session.capture?.kind === 'gstreamer' || undefined,
        })
      }
      return
    }
    if (message.kind === 'config') {
      if (from !== root || root === me || !this.deps.watching(root) || !supportsAlmPlayback() ||
        typeof message.epoch !== 'string' || message.epoch.length > 80 || !this.validConfig(message.config)) return
      const backoff = this.fallbackBackoff.get(root)
      if (backoff) {
        if (backoff.epoch === message.epoch && Date.now() < backoff.until) return
        if (backoff.epoch !== message.epoch) this.fallbackBackoff.delete(root)
      }
      if (session && session.epoch === message.epoch) { this.send(root, session, { kind: 'ready' }); return }
      if (this.configuring.has(root)) return
      const token = Symbol()
      this.configuring.set(root, token)
      const config: AlmVideoConfig = {
        codec: message.config.codec, codedWidth: message.config.codedWidth,
        codedHeight: message.config.codedHeight, optimizeForLatency: true,
        temporalLayers: message.config.temporalLayers ?? 1,
      }
      let audioSink: AlmAudioSink | undefined
      let installed: Session | undefined
      try {
        if (!(await VideoDecoder.isConfigSupported(config)).supported || !this.deps.watching(root) || this.configuring.get(root) !== token) return
        const audioConfig = message.audio ? parseAlmAudioConfig(message.audio) : undefined
        if (message.audio && !audioConfig) return
        const viewer = this.makeSession(root, message.epoch, config)
        viewer.audioConfig = audioConfig
        viewer.nativeVideo = message.nativeVideo === true
        if (audioConfig) {
          audioSink = await AlmAudioSink.create(audioConfig, viewer.clock, () => this.notifyPlaying(viewer),
            error => this.fallback(viewer, error))
          if (this.configuring.get(root) !== token || !this.deps.watching(root)) return
        }
        if (session) this.dispose(session)
        this.sessions.set(root, viewer)
        installed = viewer
        viewer.audioSink = audioSink
        audioSink = undefined
        this.prepareSink(viewer)
        this.send(root, viewer, { kind: 'ready' })
        this.arm()
      } catch (error) {
        this.deps.log('decoder-unavailable', { error: String(error) })
        if (installed) this.dispose(installed)
      } finally {
        audioSink?.close()
        if (this.configuring.get(root) === token) this.configuring.delete(root)
      }
      return
    }
    if (!session || message.epoch !== session.epoch) return
    if (message.kind === 'stop' && from === root) { this.dispose(session); return }
    if (session.tree) {
      if (message.kind === 'ready') {
        if (session.rtpOnly.has(from)) return
        session.viewers.set(from, Date.now())
        if (session.liveKey && !session.distributedViewers?.has(from)) {
          void this.distributeLiveKeyToViewer(session, from)
        }
        // Do not fill a slot still occupied by a retiring edge during handoff.
        if (!session.retired.size && session.tree.add(from)) this.publish(session)
        else if (session.tree.parents.has(from)) this.send(from, session, this.topology(session))
        return
      }
      if (message.kind === 'leave') { this.removeViewer(session, from); return }
      if (!session.tree.parents.has(from)) return
      if (message.kind === 'playing') {
        const edge = session.edges.find(edge => edge.id === message.edge && edge.child === from)
        if (!edge) return
        session.playing.add(from)
        this.deps.rtp(from, true)
        const retired = [...session.retired].filter(([, old]) => old.edge.child === from)
        for (const [id] of retired) session.retired.delete(id)
        if (retired.length) this.publish(session)
        return
      }
      if (message.kind === 'fallback') {
        session.playing.delete(from)
        this.deps.rtp(from, false)
        this.removeViewer(session, from)
        return
      }
      if (message.kind === 'edge-fallback') {
        const edge = session.edges.find(edge => edge.id === message.edge && edge.parent === from)
        if (edge) this.rejectRecovery(session, edge)
        return
      }
      if (message.kind === 'key') {
        if (Date.now() - session.lastKeyRequest > 500) { session.source?.requestKey(); session.lastKeyRequest = Date.now() }
        return
      }
      if (message.kind === 'capacity' &&
        Number.isInteger(message.children) && message.children >= 0 && message.children <= 3) {
        const deliveredBps = Number.isFinite(message.deliveredBps) ? Math.max(0, Math.min(1e10, message.deliveredBps)) : 0
        const rttMs = Number.isFinite(message.rttMs) ? Math.max(0, Math.min(30_000, message.rttMs)) : null
        session.tree.report(from, message.children, deliveredBps, rttMs)
        if (!session.retired.size && Date.now() - session.lastShed > 10_000 && session.tree.shed(from, message.children)) {
          session.lastShed = Date.now()
          this.deps.log('partial-shedding', { node: from, children: message.children })
          this.publish(session)
        }
        return
      }
    }
    if (message.kind === 'receipt') {
      const link = session.links.get(message.edge)
      if (!link || link.edge.child !== from || link.edge.parent !== me || link.channel?.readyState !== 'open' ||
        !Number.isSafeInteger(message.bytes) || message.bytes < 0 ||
        !Number.isFinite(message.interval) || message.interval < 200 || message.interval > 10_000) return
      if (message.bytes >= link.reportedBytes) {
        // Ignore empty receipts before video starts flowing so a brand-new edge keeps its startup budget.
        if (message.bytes === 0 && link.videoFramesSent === 0) return
        link.deliveredBps = (message.bytes - link.reportedBytes) * 8000 / message.interval
        link.reportedBytes = message.bytes
        link.receiptAt = Date.now()
      }
      return
    }
    if (message.kind === 'topology' && from === root && !session.tree) {
      if (!this.validTopology(message, root) || message.revision <= session.revision) return
      session.revision = message.revision
      session.edges = message.edges
      this.syncLinks(session)
      this.flushSignals(session)
      return
    }
    if (message.kind === 'signal') await this.signal(session, from, message)
  }

  private validConfig(config: any): boolean {
    return config && (isAlmH264Codec(config.codec) || config.codec === 'vp8') &&
      Number.isInteger(config.codedWidth) && Number.isInteger(config.codedHeight) &&
      config.codedWidth >= 2 && config.codedWidth <= 7680 && config.codedHeight >= 2 && config.codedHeight <= 4320 &&
      (config.temporalLayers === undefined || [1, 2, 3].includes(config.temporalLayers))
  }

  private validTopology(message: any, root: string): boolean {
    if (!Number.isSafeInteger(message.revision) || !Array.isArray(message.edges) || message.edges.length > 512) return false
    const ids = new Set<string>()
    return message.edges.every((edge: any) => {
      if (!edge || typeof edge.id !== 'string' || edge.id.length > 160 || ids.has(edge.id) ||
        typeof edge.parent !== 'string' || typeof edge.child !== 'string' || edge.parent === edge.child ||
        edge.child === root || !Number.isInteger(edge.maxLayer) || edge.maxLayer < 0 || edge.maxLayer > 2 ||
        !this.deps.eligible(edge.parent, root) || !this.deps.eligible(edge.child, root)) return false
      ids.add(edge.id)
      return true
    })
  }

  private makeSession(root: string, epoch: string, config: AlmVideoConfig): Session {
    return { root, epoch, config, revision: 0, edges: [], links: new Map(), lastRenderedAt: Date.now(),
      lastKeyRequest: 0, lastRenew: Date.now(), viewers: new Map(), playing: new Set(), rtpOnly: new Set(), retired: new Map(), lastShed: 0,
      clock: new AlmPlayoutClock(), localLayer: this.layerFor(this.wantedHeights.get(root) ?? null, config),
      viewHeights: new Map(), capacity: new AlmCapacity(), lastSample: performance.now(), createdAt: Date.now(),
      audioFrames: 0, videoFramesReceived: 0, renderedFrames: 0, e2eeMissingKeys: 0 }
  }

  private validHeight(height: unknown): number | null {
    return typeof height === 'number' && Number.isFinite(height) && height >= 0 ? Math.min(4320, height) : null
  }

  private layerFor(height: number | null, config: AlmVideoConfig): number {
    return height !== null && height <= 360 ? 0 : (config.temporalLayers ?? 1) - 1
  }

  private notifyPlaying(session: Session): void {
    if (this.sessions.get(session.root) !== session) return
    const timestamp = session.videoTimestamp
    if (timestamp === undefined || (session.audioSink && !session.audioSink.played)) return
    this.deps.stream(session.root, session.sink!.stream)
    if (session.confirmedInput !== session.input && timestamp >= (session.inputTimestamp ?? Infinity)) {
      session.confirmedInput = session.input
      session.confirmedAt ??= Date.now()
      this.send(session.root, session, { kind: 'playing', edge: session.input })
      if (session.nativeVideo && session.videoWatchdog === undefined) this.watchNativeVideo(session)
    }
  }

  private prepareSink(session: Session): void {
    session.sink?.close()
    session.sink = new AlmVideoSink(session.config, timestamp => {
      session.videoTimestamp = timestamp
      session.lastRenderedAt = Date.now()
      session.renderedFrames++
      this.notifyPlaying(session)
    },
      error => this.fallback(session, error), session.clock)
    // Keep the raw canvas video out of the browser's separate live-audio buffer.
    // RemoteAudio controls this same scheduled audio graph directly.
    markAlmStream(session.sink.stream, session.audioSink)
    session.queue = new AlmFrameQueue(frame => {
      try { return session.sink?.decode(frame) } catch (error) { this.fallback(session, error) }
    }, () => this.requestKey(session))
  }

  private watchNativeVideo(session: Session): void {
    const remaining = NATIVE_VIDEO_STALL_MS - (Date.now() - session.lastRenderedAt)
    if (remaining <= 0) this.fallback(session, new Error('Native ALM video stalled'))
    else session.videoWatchdog = setTimeout(() => this.watchNativeVideo(session), remaining)
  }

  private topology(session: Session): Record<string, unknown> {
    return { kind: 'topology', revision: session.revision, edges: [...session.edges, ...[...session.retired.values()].map(old => old.edge)] }
  }

  private publish(session: Session, departed?: string): void {
    const before = session.edges
    const needs = new Map<string, number>()
    const need = (node: string): number => {
      if (needs.has(node)) return needs.get(node)!
      const level = Math.max(this.layerFor(session.viewHeights.get(node) ?? null, session.config), ...session.tree!.children(node).map(need))
      needs.set(node, level); return level
    }
    session.edges = [...session.tree!.parents].map(([child, parent]) => ({
      ...(before.find(edge => edge.child === child && edge.parent === parent) ?? { id: crypto.randomUUID(), parent, child }), maxLayer: need(child),
    }))
    for (const old of before) {
      if (old.parent !== departed && !session.edges.some(edge => edge.id === old.id) && session.tree!.parents.has(old.child)) {
        session.retired.set(old.id, { edge: old, until: Date.now() + 12_000 })
      }
    }
    session.revision++
    const topology = this.topology(session)
    for (const child of session.tree!.parents.keys()) this.send(child, session, topology)
    this.syncLinks(session)
    session.source?.requestKey()
    this.deps.log('topology', { root: session.root, revision: session.revision, edges: session.edges })
  }

  private syncLinks(session: Session): void {
    const me = this.deps.id()
    const edges = session.tree ? [...session.edges, ...[...session.retired.values()].map(old => old.edge)] : session.edges
    const mine = edges.filter(edge => edge.parent === me || edge.child === me)
    for (const [id, link] of session.links) {
      if (!mine.some(edge => edge.id === id)) { session.links.delete(id); link.pc.close() }
      else link.edge = mine.find(edge => edge.id === id)!
    }
    for (const edge of mine) {
      if (edge.parent === me && !session.links.has(edge.id)) void this.createLink(session, edge, true).catch(error => this.linkFailed(session, edge, error))
    }
  }

  private async createLink(session: Session, edge: AlmEdge, offer: boolean): Promise<Link | null> {
    // Register synchronously so duplicate signals cannot create parallel links.
    if (session.links.has(edge.id)) return session.links.get(edge.id)!
    const pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle', iceCandidatePoolSize: 0 })
    const link: Link = { edge, pc, candidates: [], assembler: new AlmAssembler(), sendQueue: new AlmSendQueue(() => this.requestKey(session)),
      seen: new Set(), openedAt: Date.now(), blocked: 0, sent: 0,
      received: 0, videoBytes: 0, videoFramesSent: 0, reportedBytes: 0, deliveredBps: null, rttMs: null, statsPending: false,
      receiptAt: 0, lastReceiptSentAt: 0, fallbackRequested: false }
    session.links.set(edge.id, link)
    const other = offer ? edge.child : edge.parent
    pc.onicecandidate = event => {
      if (event.candidate) this.send(other, session, { kind: 'signal', edge: edge.id, candidate: event.candidate.toJSON() })
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') this.linkFailed(session, edge, new Error('ICE failed'))
    }
    pc.ondatachannel = event => {
      const audio = event.channel.label === 'lira-alm-audio-v1'
      if (offer || (!audio && event.channel.label !== 'lira-alm-v2') || event.channel.ordered ||
        event.channel.maxRetransmits !== 0 || (audio ? link.audioChannel : link.channel)) {
        event.channel.close(); return
      }
      this.attachChannel(session, link, event.channel, audio)
    }
    const ice = await this.deps.ice()
    if (this.sessions.get(session.root) !== session || session.links.get(edge.id) !== link) { pc.close(); return null }
    pc.setConfiguration({ ...pc.getConfiguration(), ...ice })
    if (offer) {
      this.attachChannel(session, link, pc.createDataChannel('lira-alm-v2', { ordered: false, maxRetransmits: 0 }))
      // Audio gets its own channel so Opus packets never queue behind a
      // video burst in the SCTP send buffer (that FIFO delay, not loss, is
      // what made the sound stall together with the picture). Older peers
      // close the unknown label and audio falls back to the main channel.
      this.attachChannel(session, link, pc.createDataChannel('lira-alm-audio-v1', { ordered: false, maxRetransmits: 0 }), true)
      await pc.setLocalDescription(await pc.createOffer())
      await this.sendSignedSignal(other, session, edge.id, pc.localDescription?.toJSON())
    }
    return link
  }

  private attachChannel(session: Session, link: Link, channel: RTCDataChannel, audio = false): void {
    if (audio) link.audioChannel = channel
    else link.channel = channel
    if (!audio && channel.readyState === 'open') link.lastReceiptSentAt = performance.now()
    channel.binaryType = 'arraybuffer'
    channel.onopen = () => {
      if (audio) return
      link.openedAt = Date.now(); link.lastReceiptSentAt = performance.now(); this.requestKey(session)
    }
    channel.onclose = () => {
      if (audio) {
        // Peer without the audio channel (or it died): audio rejoins video.
        if (link.audioChannel === channel) link.audioChannel = undefined
        return
      }
      if (session.links.get(link.edge.id) === link) this.linkFailed(session, link.edge, new Error('Channel closed'))
    }
    channel.onmessage = event => {
      if (link.edge.child !== this.deps.id() || !(event.data instanceof ArrayBuffer) ||
        this.sessions.get(session.root) !== session || !this.deps.watching(session.root)) return
      link.received += event.data.byteLength
      const assembly = link.assembler.pushPacket(event.data)
      if (!assembly) return
      const { frame, payloadBytes } = assembly
      const frameId = `${frame.media ?? 'video'}:${frame.sequence}`
      if (link.seen.has(frameId)) return
      link.seen.add(frameId)
      if (frame.media !== 'audio') link.videoBytes += payloadBytes
      if (link.seen.size > 256) link.seen.delete(link.seen.values().next().value!)
      if (session.input !== link.edge.id) {
        if (frame.media === 'audio') return
        // A keyframe is the only safe point to switch parents, without re-encoding.
        const desired = session.edges.find(edge => edge.child === this.deps.id())
        if (!frame.key || (session.input && desired?.id !== link.edge.id)) return
        session.input = link.edge.id
        session.inputTimestamp = frame.timestamp
        session.queue?.reset()
      }
      this.forward(session, frame, assembly)
      if (frame.media !== 'audio') session.videoFramesReceived++
      if (!this.deps.e2ee?.getLiveKey) {
        if (frame.media === 'audio') { session.audioFrames++; session.audioSink?.decode(frame) }
        else if ((frame.temporalLayer ?? 0) <= session.localLayer) {
          // Forwarding is finished. Remap only this local frame, keeping its data
          // getter lazy through reordering and drops until the decoder reads it.
          frame.sequence = frame.layerSequences?.[session.localLayer] ?? frame.sequence
          session.queue?.push(frame)
        }
        return
      }
      const getLiveKey = this.deps.e2ee.getLiveKey
      const wireSeq = frame.sequence
      const decryptAndPush = async () => {
        if (this.sessions.get(session.root) !== session) return
        const payload = frame.data
        if (payload.byteLength < 18 || payload[0] !== ALM_E2EE_FRAME_MAGIC) return
        const keyGen = payload[1]
        const key = getLiveKey(session.root, session.epoch, keyGen)
        if (!key) { session.e2eeMissingKeys++; return }
        const aad = buildAlmFrameAad(session.root, session.epoch, keyGen, {
          ...frame,
          sequence: wireSeq,
        })
        const plain = await decryptRawMediaPayload(
          key.keyRaw,
          almFrameSalt(key.salt, frame.media),
          wireSeq,
          aad,
          payload.subarray(2)
        )
        if (this.sessions.get(session.root) !== session) return
        const decryptedFrame: AlmFrame = {
          ...frame,
          sequence:
            frame.media === 'audio'
              ? wireSeq
              : (frame.layerSequences?.[session.localLayer] ?? wireSeq),
          data: plain,
        }
        if (frame.media === 'audio') {
          session.audioFrames++
          session.audioSink?.decode(decryptedFrame)
        } else {
          session.queue?.push(decryptedFrame)
        }
      }
      if (frame.media === 'audio') {
        session.decryptAudioChain = (session.decryptAudioChain ?? Promise.resolve())
          .then(decryptAndPush)
          .catch(() => {})
      } else if ((frame.temporalLayer ?? 0) <= session.localLayer) {
        session.decryptVideoChain = (session.decryptVideoChain ?? Promise.resolve())
          .then(decryptAndPush)
          .catch(() => {})
      }
    }
  }

  private forward(session: Session, frame: AlmFrame, received?: AlmAssembly): void {
    let packets = received?.packets
    // A rejected source edge can change the topology while handling this frame.
    for (const link of [...session.links.values()]) {
      if (session.links.get(link.edge.id) !== link) continue
      if (link.edge.parent !== this.deps.id() || link.channel?.readyState !== 'open') continue
      if (link.fallbackRequested && frame.media !== 'audio') continue
      if (frame.media !== 'audio' && (frame.temporalLayer ?? 0) > (link.edge.maxLayer ?? 2)) continue
      // The source packetizes once, only if there are children. Relays reuse
      // received buffers after complete-frame validation, before local sequence remapping.
      packets ??= packetizeFrame(frame)
      const deliveredBps = Date.now() - link.receiptAt < 6000 ? link.deliveredBps : null
      const channel = frame.media === 'audio' && link.audioChannel?.readyState === 'open'
        ? link.audioChannel : link.channel
      const result = link.sendQueue.send(frame, packets, channel, deliveredBps)
      if (result === 'sent') {
        link.sent += packets.reduce((sum, packet) => sum + packet.byteLength, 0)
        if (frame.media !== 'audio') {
          link.videoBytes += received?.payloadBytes ?? frame.data.byteLength
          link.videoFramesSent++
        }
      } else if (result === 'blocked') link.blocked++
      else if (result === 'oversized-key') {
        link.blocked++
        link.fallbackRequested = true
        if (session.tree) this.rejectRecovery(session, link.edge)
        else this.send(session.root, session, { kind: 'edge-fallback', edge: link.edge.id })
      }
    }
  }

  private rejectRecovery(session: Session, edge: AlmEdge): void {
    // Ignore retired handoff edges: the new parent may already be delivering.
    if (!session.tree || !session.edges.some(active => active.id === edge.id)) return
    // Watch renewals would otherwise immediately recreate the edge that rejected the recovery frame.
    session.rtpOnly.add(edge.child)
    this.deps.log('recovery-too-large', { edge: edge.id, parent: edge.parent, child: edge.child })
    this.send(edge.child, session, { kind: 'stop' })
    this.removeViewer(session, edge.child)
  }

  private async signal(session: Session, from: string, message: any): Promise<void> {
    if (typeof message.edge !== 'string') return
    const all = [...session.edges, ...[...session.retired.values()].map(old => old.edge)]
    const edge = all.find(edge => edge.id === message.edge &&
      ((edge.parent === from && edge.child === this.deps.id()) || (edge.child === from && edge.parent === this.deps.id())))
    if (!edge) {
      // Signaling can overtake the topology sent on a different reliable path.
      if (this.pendingSignals.length < 64) this.pendingSignals.push({ from, message, at: Date.now() })
      return
    }
    let link = session.links.get(edge.id)
    const isOffer = message.description?.type === 'offer'
    if (!link) {
      if (!isOffer || edge.parent !== from) {
        if (message.candidate && this.pendingSignals.length < 64) this.pendingSignals.push({ from, message, at: Date.now() })
        return
      }
      link = await this.createLink(session, edge, false) ?? undefined
    }
    if (!link || link.pc.signalingState === 'closed') return
    try {
      if (message.description) {
        const description = message.description
        if (typeof description.sdp !== 'string' || description.sdp.length > 100_000 ||
          !['offer', 'answer'].includes(description.type) || (isOffer !== (edge.parent === from))) return
        if (this.deps.e2ee?.verifySignal) {
          const validSig = await this.deps.e2ee.verifySignal(
            from,
            session.root,
            session.epoch,
            edge.id,
            description.sdp,
            typeof message.sig === 'string' ? message.sig : undefined
          )
          if (!validSig) {
            this.linkFailed(session, edge, new Error('Invalid ALM signal signature'))
            return
          }
          if (this.sessions.get(session.root) !== session || session.links.get(edge.id) !== link) return
        }
        await link.pc.setRemoteDescription(description)
        for (const candidate of link.candidates.splice(0)) await link.pc.addIceCandidate(candidate)
        if (isOffer) {
          await link.pc.setLocalDescription(await link.pc.createAnswer())
          await this.sendSignedSignal(from, session, edge.id, link.pc.localDescription?.toJSON())
        }
        this.flushSignals(session)
      } else if (message.candidate && typeof message.candidate.candidate === 'string' && message.candidate.candidate.length <= 4096) {
        if (link.pc.remoteDescription) await link.pc.addIceCandidate(message.candidate)
        else if (link.candidates.length < 64) link.candidates.push(message.candidate)
      }
    } catch (error) { this.linkFailed(session, edge, error) }
  }

  private flushSignals(session: Session): void {
    const pending = this.pendingSignals.splice(0)
    for (const entry of pending) {
      if (entry.message.root === session.root && entry.message.epoch === session.epoch && Date.now() - entry.at < 5000)
        void this.signal(session, entry.from, entry.message)
      else if (Date.now() - entry.at < 5000) this.pendingSignals.push(entry)
    }
  }

  private requestKey(session: Session): void {
    if (Date.now() - session.lastKeyRequest < 500) return
    session.lastKeyRequest = Date.now()
    if (session.tree) session.source?.requestKey()
    else this.send(session.root, session, { kind: 'key' })
  }

  private linkFailed(session: Session, edge: AlmEdge, error: unknown): void {
    if (this.sessions.get(session.root) !== session || !session.links.has(edge.id)) return
    const link = session.links.get(edge.id)!
    session.links.delete(edge.id)
    link.pc.close()
    this.deps.log('edge-failed', { edge: edge.id, error: String(error) })
    if (edge.child === this.deps.id()) this.fallback(session, error)
    // The child's watchdog reports failure to the coordinator. Other edges stay up.
  }

  private async distributeLiveKeyToViewer(session: Session, viewerId: string): Promise<void> {
    const lk = session.liveKey
    if (!lk || !this.deps.e2ee?.distributeLiveKey) return
    try {
      const ok = await this.deps.e2ee.distributeLiveKey(
        viewerId,
        session.root,
        session.epoch,
        lk.keyRaw,
        lk.salt,
        lk.generation
      )
      if (ok && session.liveKey === lk) {
        session.distributedViewers?.add(viewerId)
      }
    } catch {}
  }

  private forwardSourceFrame(session: Session, frame: AlmFrame): void {
    const me = this.deps.id()
    let hasOpenOutgoing = false
    for (const link of session.links.values()) {
      if (link.edge.parent === me && link.channel?.readyState === 'open') {
        hasOpenOutgoing = true
        break
      }
    }
    if (!hasOpenOutgoing) return
    const liveKey = session.liveKey
    if (!liveKey) {
      this.forward(session, frame)
      return
    }
    // Audio encrypts on its own chain: sharing the video chain made every
    // 20 ms audio packet wait behind encryption of large IDRs, adding jitter
    // the playout clock cannot absorb.
    const chain = frame.media === 'audio' ? 'encryptAudioChain' : 'encryptChain'
    session[chain] = (session[chain] ?? Promise.resolve())
      .then(async () => {
        if (this.sessions.get(session.root) !== session || session.liveKey !== liveKey) return
        if (!Number.isInteger(frame.sequence) || frame.sequence < 0 || frame.sequence > 0xffffffff) return
        const aad = buildAlmFrameAad(session.root, session.epoch, liveKey.generation, frame)
        const cipher = await encryptRawMediaPayload(
          liveKey.keyRaw,
          almFrameSalt(liveKey.salt, frame.media),
          frame.sequence,
          aad,
          frame.data
        )
        if (this.sessions.get(session.root) !== session || session.liveKey !== liveKey) return
        const wrapped = new Uint8Array(2 + cipher.byteLength)
        wrapped[0] = ALM_E2EE_FRAME_MAGIC
        wrapped[1] = liveKey.generation & 0xff
        wrapped.set(cipher, 2)
        this.forward(session, { ...frame, data: wrapped })
      })
      .catch(() => {})
  }

  private async sendSignedSignal(
    other: string,
    session: Session,
    edgeId: string,
    description: RTCSessionDescriptionInit | undefined
  ): Promise<void> {
    if (!description) return
    if (this.deps.e2ee?.signSignal && typeof description.sdp === 'string') {
      const sig = await this.deps.e2ee.signSignal(other, session.root, session.epoch, edgeId, description.sdp)
      if (this.sessions.get(session.root) !== session) return
      this.send(other, session, {
        kind: 'signal',
        edge: edgeId,
        description,
        ...(sig ? { sig } : {}),
      })
      return
    }
    this.send(other, session, { kind: 'signal', edge: edgeId, description })
  }

  private removeViewer(session: Session, id: string): void {
    if (!session.tree) return
    session.viewers.delete(id)
    session.playing.delete(id)
    this.deps.rtp(id, false)
    const detached = session.tree.remove(id)
    for (const child of detached) {
      session.playing.delete(child)
      this.deps.rtp(child, false)
      this.send(child, session, { kind: 'stop' })
    }
    for (const [key, old] of session.retired) if (old.edge.child === id || old.edge.parent === id) session.retired.delete(key)
    if (session.liveKey) {
      session.liveKey = {
        keyRaw: randomBytes(32),
        salt: randomBytes(12),
        generation: session.liveKey.generation + 1,
      }
      session.distributedViewers?.clear()
      for (const viewerId of session.viewers.keys()) {
        void this.distributeLiveKeyToViewer(session, viewerId)
      }
    }
    this.publish(session, id)
  }

  private fallback(session: Session, error: unknown): void {
    if (this.sessions.get(session.root) !== session) return
    const now = Date.now()
    const prev = this.fallbackBackoff.get(session.root)
    const count = prev && prev.epoch === session.epoch ? prev.count + 1 : 1
    const cooldown = count <= FALLBACK_COOLDOWN_MS.length ? FALLBACK_COOLDOWN_MS[count - 1] : Infinity
    this.fallbackBackoff.set(session.root, {
      epoch: session.epoch,
      count,
      until: Number.isFinite(cooldown) ? now + cooldown : Infinity,
    })
    const incoming = [...session.links.values()].find(link => link.edge.child === this.deps.id())
    this.deps.log('fallback', {
      root: session.root,
      error: String(error),
      audioFrames: session.audioFrames,
      audioRecovery: session.audioSink?.recoveryStats,
      audioPlayback: session.audioSink?.playbackDiagnostics,
      videoAgeMs: now - session.lastRenderedAt,
      videoFramesReceived: session.videoFramesReceived,
      renderedFrames: session.renderedFrames,
      hasInput: session.input !== undefined,
      confirmed: session.confirmedInput !== undefined,
      channelState: incoming?.channel?.readyState ?? null,
      clock: session.clock.describe(),
      videoStats: session.clock.videoStats(),
      e2eeMissingKeys: session.e2eeMissingKeys,
      fallbackCount: count,
      cooldownMs: Number.isFinite(cooldown) ? cooldown : null,
    })
    this.send(session.root, session, { kind: 'fallback' })
    this.dispose(session)
  }

  private tick(): void {
    const now = Date.now()
    let pendingSwitch: (() => void) | undefined
    for (const session of this.sessions.values()) {
      if (session.tree) {
        for (const [viewer, seen] of session.viewers) {
          if (!this.deps.eligible(viewer, session.root) || now - seen > 30_000) this.removeViewer(session, viewer)
        }
        for (const [id, old] of session.retired) {
          if (now > old.until) {
            session.retired.delete(id)
            // A failed handoff falls back only the affected viewer.
            this.send(old.edge.child, session, { kind: 'stop' })
            this.removeViewer(session, old.edge.child)
          }
        }
      } else {
        if (!this.deps.watching(session.root) || !this.deps.eligible(session.root, session.root)) {
          this.send(session.root, session, { kind: 'leave' }); this.dispose(session); continue
        }
        if (now - session.lastRenew >= 10_000) { this.send(session.root, session, { kind: 'ready' }); session.lastRenew = now }
        if (session.audioSink) {
          const lastAudio = session.audioSink.lastScheduledAt
          if (lastAudio === undefined && now - session.createdAt > AUDIO_START_TIMEOUT_MS) {
            this.fallback(session, new Error('Audio playback unavailable')); continue
          }
          if (session.confirmedInput !== undefined && lastAudio !== undefined && now - lastAudio >= AUDIO_STALL_MS) {
            this.fallback(session, new Error('ALM audio stalled')); continue
          }
        }
        if (session.confirmedAt !== undefined && now - session.confirmedAt >= FALLBACK_RESET_STABLE_MS) {
          this.fallbackBackoff.delete(session.root)
        }
        if (now - session.lastRenderedAt > 10_000) { this.fallback(session, new Error('No video played')); continue }
      }
      for (const link of session.links.values()) {
        if (link.channel?.readyState !== 'open' && now - link.openedAt > 12_000) this.linkFailed(session, link.edge, new Error('Channel timeout'))
      }
      const perfNow = performance.now()
      const elapsed = Math.max(1, perfNow - session.lastSample)
      session.lastSample = perfNow
      const outgoing = [...session.links.values()].filter(link => link.edge.parent === this.deps.id())
      const incoming = [...session.links.values()].filter(link => link.edge.child === this.deps.id())
      for (const link of incoming) {
        if (link.channel?.readyState !== 'open' || link.lastReceiptSentAt <= 0) continue
        const linkElapsed = perfNow - link.lastReceiptSentAt
        if (linkElapsed < RECEIPT_MIN_OPEN_MS) continue
        link.lastReceiptSentAt = perfNow
        this.send(link.edge.parent, session, { kind: 'receipt', edge: link.edge.id, bytes: link.received, interval: linkElapsed })
      }
      const rtts = outgoing.map(link => link.rttMs).filter((rtt): rtt is number => rtt !== null)
      const measured = session.capacity.observe({
        sentBps: outgoing.reduce((sum, link) => sum + link.sent, 0) * 8000 / elapsed,
        deliveredBps: outgoing.length && outgoing.every(link => link.deliveredBps !== null && now - link.receiptAt < 6000)
          ? outgoing.reduce((sum, link) => sum + link.deliveredBps!, 0) : null,
        bufferedBytes: outgoing.reduce((sum, link) => sum + (link.channel?.bufferedAmount ?? 0), 0),
        droppedFrames: outgoing.reduce((sum, link) => sum + link.blocked, 0),
        rttMs: rtts.length ? Math.max(...rtts) : null,
      }, outgoing.length)
      session.measured = measured
      if (session.tree && session.adapter && outgoing.some(link => link.channel?.readyState === 'open')) {
        const fresh = outgoing.filter(link => link.deliveredBps !== null && now - link.receiptAt < 6000)
        const delivered = fresh.length ? Math.min(...fresh.map(link => link.deliveredBps!)) : null
        const blocked = outgoing.reduce((sum, link) => sum + link.blocked, 0)
        const action = session.adapter.observe(delivered, blocked)
        if (action?.type === 'bitrate') {
          this.deps.log('source-bitrate', { bitrate: action.bitrate, deliveredBps: delivered, blocked })
          session.source?.updateBitrate?.(action.bitrate)
        } else if (action?.type === 'switch-to-adaptive' && session.capture?.kind === 'gstreamer') {
          const capture = session.capture
          this.deps.log('source-adapt-switch', { bitrate: action.bitrate, deliveredBps: delivered, blocked })
          pendingSwitch = () => void this.start({
            kind: 'chromium', track: capture.track, audio: capture.audio,
            bitrate: action.bitrate,
            fps: Math.round(capture.track.getSettings().frameRate || 60),
            hardware: capture.hardware ?? true,
          }, session.adapter!.cap)
        }
      }
      for (const link of outgoing) { link.blocked = 0; link.sent = 0 }
      for (const link of [...outgoing, ...incoming]) {
        if (!link.statsPending && typeof link.pc.getStats === 'function') {
          link.statsPending = true
          void link.pc.getStats().then(stats => {
            stats.forEach(report => {
              if (report.type === 'candidate-pair' && report.state === 'succeeded' && report.nominated && typeof report.currentRoundTripTime === 'number')
                link.rttMs = report.currentRoundTripTime * 1000
            })
          }).catch(() => {}).finally(() => { link.statsPending = false })
        }
      }
      if (session.tree) {
        session.tree.report(session.root, measured.children, measured.deliveredBps, measured.rttMs)
        if (!session.retired.size && now - session.lastShed > 10_000 && session.tree.shed(session.root, measured.children)) {
          session.lastShed = now; this.publish(session)
        }
      } else this.send(session.root, session, { kind: 'capacity', ...measured })
    }
    this.pendingSignals = this.pendingSignals.filter(entry => now - entry.at < 5000)
    if (!this.sessions.size && this.timer) { clearInterval(this.timer); this.timer = null }
    pendingSwitch?.()
  }

  peerLeft(peer: string): void {
    this.fallbackBackoff.delete(peer)
    for (const session of this.sessions.values()) {
      if (session.root === peer) this.dispose(session)
      else if (session.tree?.parents.has(peer)) this.removeViewer(session, peer)
    }
  }

  updateBitrate(bitrate: number): void {
    for (const session of this.sessions.values()) {
      const capture = session.capture
      if (capture?.kind !== 'chromium') continue
      const settings = capture.track.getSettings()
      const width = Math.max(2, Math.floor((settings.width || 1920) / 2) * 2)
      const height = Math.max(2, Math.floor((settings.height || 1080) / 2) * 2)
      const fps = settings.frameRate || capture.fps
      if (width !== session.config.codedWidth || height !== session.config.codedHeight || Math.abs(fps - capture.fps) >= 1) {
        void this.start({ ...capture, bitrate, fps })
        return
      }
      session.adapter?.setCap(bitrate)
      session.source?.updateBitrate?.(bitrate)
    }
  }

  describe(): Array<Record<string, unknown>> {
    return [...this.sessions.values()].map(session => ({
      root: session.root, codec: session.config.codec, role: session.tree ? 'source' : 'relay',
      revision: session.revision, edges: session.edges, input: session.input ?? null,
      temporalLayers: session.config.temporalLayers, svcObserved: session.source?.svcObserved,
      localTemporalLayer: session.localLayer, audio: !!session.audioConfig,
      sourceBitrate: session.adapter?.bitrate ?? null, sourceAdaptive: session.adapter?.isAdaptive ?? null,
      audioRecovery: session.audioSink?.recoveryStats, ...session.clock.describe(), capacity: session.measured ?? null,
      links: [...session.links.values()].map(link => ({
        ...link.edge, state: link.pc.connectionState, bufferedBytes: link.channel?.bufferedAmount ?? 0,
        deliveredBps: link.deliveredBps, rttMs: link.rttMs, queue: link.sendQueue.stats(),
        audioBufferedBytes: link.audioChannel?.bufferedAmount ?? null,
      })),
    }))
  }

  transmissionCounters(stream: MediaStream, local: boolean): AlmTransmissionCounters | undefined {
    for (const session of this.sessions.values()) {
      const track = session.capture?.track
      if (local ? !track || !stream.getVideoTracks().some(video => video.id === track.id) : session.sink?.stream !== stream) continue
      const links = [...session.links.values()].filter(link => link.videoBytes > 0 && (local
        ? link.edge.parent === session.root && session.playing.has(link.edge.child)
        : link.edge.id === session.confirmedInput))
      const playback = local ? undefined : session.clock.videoStats()
      return {
        peers: local ? session.playing : new Set([session.root]),
        rows: links.map(link => ({
          id: `alm:${session.epoch}:${link.edge.id}`, peerId: local ? link.edge.child : session.root,
          width: session.config.codedWidth ?? null, height: session.config.codedHeight ?? null,
          codec: session.config.codec.startsWith('avc1.') ? 'H.264' : session.config.codec.toUpperCase(),
          bytes: link.videoBytes, frames: local ? link.videoFramesSent : session.renderedFrames,
          rttMs: link.rttMs,
          ...playback,
        })),
      }
    }
  }

  stopSource(): void {
    this.generation++
    this.pendingSource?.close()
    this.pendingSource = undefined
    this.pendingAudioSource?.close()
    this.pendingAudioSource = undefined
    for (const session of this.sessions.values()) {
      if (!session.tree) continue
      for (const viewer of session.viewers.keys()) this.send(viewer, session, { kind: 'stop' })
      this.dispose(session)
    }
  }

  private dispose(session: Session): void {
    if (this.sessions.get(session.root) !== session) return
    this.sessions.delete(session.root)
    clearTimeout(session.videoWatchdog)
    session.source?.close()
    session.audioSource?.close()
    session.clock.close()
    session.queue?.reset()
    session.sink?.close()
    session.audioSink?.close()
    for (const link of session.links.values()) link.pc.close()
    session.links.clear()
    if (session.tree) for (const viewer of session.playing) this.deps.rtp(viewer, false)
    else this.deps.stream(session.root, null)
  }

  close(): void {
    this.configuring.clear()
    this.fallbackBackoff.clear()
    this.stopSource()
    for (const session of this.sessions.values()) this.dispose(session)
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.pendingSignals = []
  }
}
