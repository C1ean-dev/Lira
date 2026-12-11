import { acceptsGStreamerVideo, normalizeGStreamerOffer, type GStreamerSignal } from './gstreamerProtocol'
import { GStreamerEncodedVideo, type GStreamerEncodedCapture, type GStreamerEncodedFrame } from './gstreamerEncodedVideo'
import { diagLog } from '../utils/diagnosticLogger'

const WAIT_FOR_FRAMES_MS = 8_000
const POLL_MS = 500
const MAX_ICE = 100

export interface GStreamerStallInfo {
  delivered: boolean
  framesDecoded: number
  framesReceived: number
  packetsReceived: number
  stalledMs: number
}

export interface GStreamerReceiverOptions {
  monitorDecode?: boolean
  /** After initial delivery, keep local presenter preview alive while encoded frames keep arriving. */
  allowReceivedAfterDelivery?: boolean
  onStall?: (info: GStreamerStallInfo) => void
}

export class GStreamerReceiver {
  private readonly peer: RTCPeerConnection
  private readonly timer?: ReturnType<typeof setInterval>
  private readonly remoteIce: RTCIceCandidateInit[] = []
  private readonly localIce: RTCIceCandidateInit[] = []
  private queue = Promise.resolve()
  private offered = false
  private answered = false
  private closed = false
  private polling = false
  private stream?: MediaStream
  private delivered = false
  private frames = 0
  private received = 0
  private packets = 0
  private lastFrameAt = Date.now()
  private readonly allowReceivedAfterDelivery: boolean
  private readonly onStall?: (info: GStreamerStallInfo) => void

  constructor(
    readonly session: string, rtc: RTCConfiguration,
    private readonly send: (signal: GStreamerSignal) => void,
    private readonly onVideo: (stream: MediaStream) => void,
    private readonly onFailure: () => void,
    onVideoReceiver?: (receiver: RTCRtpReceiver) => void,
    options?: GStreamerReceiverOptions,
  ) {
    this.allowReceivedAfterDelivery = options?.allowReceivedAfterDelivery === true
    this.onStall = options?.onStall
    const peer = this.peer = new RTCPeerConnection(rtc)
    peer.onicecandidate = ({ candidate }) => {
      if (!candidate?.candidate || candidate.sdpMLineIndex === null || this.closed) return
      if (this.answered) this.sendIce(candidate)
      else if (this.localIce.length < MAX_ICE) this.localIce.push(candidate)
    }
    peer.ontrack = ({ track, receiver }) => {
      if (track.kind !== 'video' || this.closed || this.stream) return
      onVideoReceiver?.(receiver)
      this.stream = new MediaStream([track])
      track.addEventListener('ended', this.fail, { once: true })
    }
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'failed') this.fail()
    }
    if (options?.monitorDecode !== false) {
      this.timer = setInterval(() => { void this.checkVideo() }, POLL_MS)
    }
  }

  getStats(): Promise<RTCStatsReport> { return this.peer.getStats() }
  get peerConnection(): RTCPeerConnection { return this.peer }

  receive(signal: GStreamerSignal): void {
    if (signal.session !== this.session || this.closed) return
    if (signal.kind === 'end') { this.fail(); return }
    this.queue = this.queue.then(async () => {
      if (this.closed) return
      if (signal.kind === 'ice') {
        if (this.peer.remoteDescription) await this.peer.addIceCandidate(signal.candidate).catch(() => {})
        else if (this.remoteIce.length < MAX_ICE) this.remoteIce.push(signal.candidate)
      } else if (signal.kind === 'sdp' && signal.description.type === 'offer' && !this.offered) {
        this.offered = true
        await this.peer.setRemoteDescription({ type: 'offer', sdp: normalizeGStreamerOffer(signal.description.sdp) })
        if (this.closed) return
        for (const ice of this.remoteIce.splice(0)) await this.peer.addIceCandidate(ice).catch(() => {})
        const answer = await this.peer.createAnswer()
        if (!answer.sdp || !acceptsGStreamerVideo(answer.sdp)) throw new Error('H.264 indisponível')
        await this.peer.setLocalDescription(answer)
        const sdp = this.peer.localDescription?.sdp
        if (!sdp || this.closed) return
        this.send({ kind: 'sdp', session: this.session, description: { type: 'answer', sdp } })
        this.answered = true
        for (const ice of this.localIce.splice(0)) this.sendIce(ice)
      }
    }).catch(this.fail)
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    clearInterval(this.timer)
    this.peer.onconnectionstatechange = null
    this.peer.onicecandidate = null
    this.peer.ontrack = null
    this.stream?.getVideoTracks().forEach(track => {
      track.removeEventListener('ended', this.fail)
      track.stop()
    })
    this.peer.close()
  }

  private sendIce(ice: RTCIceCandidateInit) {
    if (ice.candidate && typeof ice.sdpMLineIndex === 'number')
      this.send({ kind: 'ice', session: this.session, candidate: { candidate: ice.candidate, sdpMLineIndex: ice.sdpMLineIndex } })
  }

  private fail = () => {
    if (this.closed) return
    this.close()
    this.onFailure()
  }

  private async checkVideo() {
    if (this.closed) return
    if (this.stream && !this.polling) {
      this.polling = true
      try {
        const stats = await this.getStats()
        if (this.closed) return
        let decoded = 0
        let received = 0
        let packets = 0
        stats.forEach(row => {
          if (row.type === 'inbound-rtp' && (row.kind ?? row.mediaType) === 'video') {
            decoded += row.framesDecoded ?? 0
            received += row.framesReceived ?? 0
            packets += row.packetsReceived ?? 0
          }
        })
        const decodedAdvanced = decoded > 0 && decoded !== this.frames
        const receivedAdvanced = received > 0 && received !== this.received
        this.frames = decoded
        this.received = received
        this.packets = packets
        if (decodedAdvanced || (this.delivered && this.allowReceivedAfterDelivery && receivedAdvanced)) {
          this.lastFrameAt = Date.now()
          if (!this.delivered && decodedAdvanced) {
            this.delivered = true
            this.onVideo(this.stream)
          }
        }
      } catch { /* The deadline also applies when statistics become unavailable. */ }
      finally { this.polling = false }
    }
    const stalledMs = Date.now() - this.lastFrameAt
    if (stalledMs >= WAIT_FOR_FRAMES_MS) {
      this.onStall?.({
        delivered: this.delivered,
        framesDecoded: this.frames,
        framesReceived: this.received,
        packetsReceived: this.packets,
        stalledMs,
      })
      this.fail()
    }
  }
}

/** Dedicated loopback WebRTC tap for ALM so RTCRtpScriptTransform never stalls the presenter's preview decoder. */
class GStreamerEncodedTap implements GStreamerEncodedCapture {
  private receiver?: GStreamerReceiver
  private tap?: GStreamerEncodedVideo
  private tapUnsubscribe?: () => void
  private activeSession?: string
  private failed?: (error: unknown) => void
  private pendingKey = false
  private closed = false

  constructor(private readonly send: (signal: GStreamerSignal) => Promise<boolean>) {}

  handles(session: string): boolean { return !this.closed && this.activeSession === session }

  receive(signal: GStreamerSignal): void {
    if (this.handles(signal.session)) this.receiver?.receive(signal)
  }

  subscribe(listener: (frame: GStreamerEncodedFrame) => void, failed: (error: unknown) => void): () => void {
    if (this.closed || this.activeSession || !GStreamerEncodedVideo.isSupported()) {
      throw new Error('Encoded GStreamer preview unavailable')
    }
    const session = crypto.randomUUID()
    this.activeSession = session
    this.failed = failed
    this.pendingKey = false
    const onError = (error: unknown) => {
      if (this.activeSession !== session) return
      const notify = this.failed
      this.teardown(true)
      notify?.(error)
    }
    const sendSignal = (signal: GStreamerSignal) => {
      void this.send(signal).then(ok => {
        if (!ok) onError(new Error('Encoded GStreamer tap signaling unavailable'))
      })
    }
    this.receiver = new GStreamerReceiver(
      session,
      { iceServers: [] },
      sendSignal,
      () => {},
      () => onError(new Error('Encoded GStreamer tap disconnected')),
      rtpReceiver => {
        if (this.activeSession !== session) return
        const tap = new GStreamerEncodedVideo(rtpReceiver)
        this.tap = tap
        if (!tap.available) {
          onError(new Error('Encoded GStreamer preview unavailable'))
          return
        }
        try {
          this.tapUnsubscribe = tap.subscribe(listener, onError)
          if (this.pendingKey) {
            this.pendingKey = false
            tap.requestKey()
          }
        } catch (error) {
          onError(error)
        }
      },
      { monitorDecode: false },
    )
    sendSignal({ kind: 'watch', session })
    return () => {
      if (this.activeSession === session) this.teardown(true)
    }
  }

  requestKey(): void {
    if (this.tap) this.tap.requestKey()
    else if (this.activeSession) this.pendingKey = true
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.teardown(false)
  }

  private teardown(notifyProducer: boolean): void {
    const session = this.activeSession
    this.activeSession = undefined
    this.failed = undefined
    this.pendingKey = false
    this.tapUnsubscribe?.()
    this.tapUnsubscribe = undefined
    this.tap?.close()
    this.tap = undefined
    this.receiver?.close()
    this.receiver = undefined
    if (notifyProducer && session) void this.send({ kind: 'end', session })
  }
}

export class NativeGStreamerCapture {
  private readonly id = crypto.randomUUID()
  private preview?: GStreamerReceiver
  private encodedTap?: GStreamerEncodedTap
  private unsubscribe: () => void
  private closed = false
  private resolve?: (stream: MediaStream | null) => void
  private route?: (signal: GStreamerSignal) => void
  private active = false

  constructor(
    private readonly api: import('./gstreamerProtocol').GStreamerCaptureAPI,
    private readonly onFailure: () => void,
  ) {
    this.unsubscribe = api.onGStreamerSignal((id, signal) => {
      if (id !== this.id || this.closed) return
      if (!signal) this.fail()
      else if (signal.session === this.preview?.session) this.preview.receive(signal)
      else if (this.encodedTap?.handles(signal.session)) this.encodedTap.receive(signal)
      else this.route?.(signal)
    })
  }

  async start(capture: import('./gstreamerProtocol').GStreamerCapture): Promise<MediaStream | null> {
    try {
      if (!await this.api.startGStreamerCapture(this.id, capture) || this.closed) return null
      const session = crypto.randomUUID()
      return await new Promise<MediaStream | null>(resolve => {
        this.resolve = resolve
        // Keep the presenter's local preview free of RTCRtpScriptTransform so Chromium's
        // H.264 decoder never stalls. ALM opens its own dedicated loopback tap session.
        this.preview = new GStreamerReceiver(session, { iceServers: [] }, this.send, stream => {
          this.resolve = undefined
          if (!this.closed && GStreamerEncodedVideo.isSupported()) {
            this.encodedTap = new GStreamerEncodedTap(sig => this.signal(sig))
          }
          resolve(stream)
        }, this.fail, undefined, {
          allowReceivedAfterDelivery: true,
          onStall: info => diagLog('screenshare', 'gstreamer-preview-stalled', { sourceId: capture.sourceId, ...info }),
        })
        this.send({ kind: 'watch', session })
      })
    } catch {
      return null
    }
  }

  activate(route: (signal: GStreamerSignal) => void): void {
    this.route = route
    this.active = true
  }

  get available(): boolean { return !this.closed }
  get encodedVideo(): GStreamerEncodedCapture | undefined { return !this.closed ? this.encodedTap : undefined }

  signal(signal: GStreamerSignal): Promise<boolean> {
    return this.closed ? Promise.resolve(false) : this.api.sendGStreamerSignal(this.id, signal).catch(() => false)
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.unsubscribe()
    this.preview?.close()
    this.encodedTap?.close()
    this.encodedTap = undefined
    this.resolve?.(null)
    this.resolve = undefined
    void this.api.stopGStreamerCapture(this.id).catch(() => {})
  }

  private send = (signal: GStreamerSignal) => {
    void this.signal(signal).then(ok => { if (!ok) this.fail() })
  }

  private fail = () => {
    if (this.closed) return
    this.close()
    if (this.active) this.onFailure()
  }
}
