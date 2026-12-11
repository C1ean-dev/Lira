import type { AlmFrame } from '../p2p/almPackets'
import type { AlmCaptureClock } from './almClock'
import type { AlmVideoConfig } from './almVideo'
import type { GStreamerEncodedCapture, GStreamerEncodedFrame } from './gstreamerEncodedVideo'

const START_TIMEOUT_MS = 4000

/** WebCodecs expects SPS, PPS and an IDR together in an Annex B key chunk. */
function keyCodec(bytes: Uint8Array): string | undefined {
  let codec: string | undefined
  let pps = false
  let idr = false
  for (let i = 2; i + 1 < bytes.length; i++) {
    if (bytes[i] !== 1 || bytes[i - 1] !== 0 || bytes[i - 2] !== 0) continue
    const nal = i + 1
    const type = bytes[nal] & 31
    if (type === 7 && nal + 3 < bytes.length) {
      codec = 'avc1.' + Array.from(bytes.subarray(nal + 1, nal + 4), byte => byte.toString(16).padStart(2, '0')).join('')
    } else if (type === 8) pps = true
    else if (type === 5) idr = true
  }
  return pps && idr ? codec : undefined
}

/** Returns true when an Annex B access unit carries at least one VCL video slice (NAL types 1..5). */
function hasVclSlice(bytes: Uint8Array): boolean {
  for (let i = 2; i + 1 < bytes.length; i++) {
    if (bytes[i] !== 1 || bytes[i - 1] !== 0 || bytes[i - 2] !== 0) continue
    const type = bytes[i + 1] & 31
    if (type >= 1 && type <= 5) return true
  }
  return false
}

export const isAlmH264Codec = (codec: unknown): codec is string =>
  typeof codec === 'string' && /^avc1\.(?:42|4d|64)[0-9a-f]{4}$/i.test(codec)

/** Supplies GStreamer's original video access units to the ALM publisher. */
export class AlmNativeVideoSource {
  private unsubscribe?: () => void
  private ready?: (config?: AlmVideoConfig) => void
  private timer?: ReturnType<typeof setTimeout>
  private config?: AlmVideoConfig
  private lastRtp?: number
  private elapsedTicks = 0
  private sequence = 0
  private waitingForKey = true

  constructor(
    private capture: GStreamerEncodedCapture,
    private output: (frame: AlmFrame) => void,
    private failed: (error: unknown) => void,
    private clock: AlmCaptureClock
  ) {}

  async start(track: MediaStreamTrack): Promise<AlmVideoConfig> {
    const { width, height } = track.getSettings()
    if (!width || !height) throw new Error('Native ALM preview dimensions unavailable')
    const config = await new Promise<AlmVideoConfig | undefined>(resolve => {
      this.ready = resolve
      this.timer = setTimeout(() => this.close(), START_TIMEOUT_MS)
      this.unsubscribe = this.capture.subscribe(frame => this.receive(frame, width, height), error => {
        if (this.config) this.failed(error)
        else this.close()
      })
    })
    if (!config) throw new Error('Native ALM did not receive a compatible H.264 keyframe')
    return config
  }

  private receive(frame: GStreamerEncodedFrame, width: number, height: number) {
    if (!Number.isInteger(frame.rtpTimestamp) || frame.rtpTimestamp < 0 || frame.rtpTimestamp > 0xffffffff) return
    const data = new Uint8Array(frame.data)
    if (frame.key) {
      const codec = keyCodec(data)
      if (!isAlmH264Codec(codec)) {
        this.waitingForKey = true
        this.requestKey()
        return
      }
      if (this.config && this.config.codec !== codec) {
        this.failed(new Error('Native ALM video profile changed'))
        return
      }
      if (!this.config) {
        this.config = { codec, codedWidth: width, codedHeight: height, optimizeForLatency: true, temporalLayers: 1 }
        clearTimeout(this.timer)
        this.ready?.(this.config)
        this.ready = undefined
      }
    } else if (this.waitingForKey || !hasVclSlice(data)) return

    // RTP video timestamps count at 90 kHz and wrap at 32 bits.
    if (this.lastRtp !== undefined) {
      const ticks = (frame.rtpTimestamp - this.lastRtp) | 0
      if (ticks <= 0) return
      this.elapsedTicks += ticks
    }
    this.lastRtp = frame.rtpTimestamp
    this.waitingForKey = false
    this.output({
      sequence: this.sequence++, timestamp: this.clock.stamp('video', this.elapsedTicks * (1000 / 90)),
      key: frame.key, data,
    })
  }

  requestKey(): void { this.capture.requestKey() }

  close(): void {
    clearTimeout(this.timer)
    this.unsubscribe?.()
    this.unsubscribe = undefined
    this.ready?.()
    this.ready = undefined
  }
}
