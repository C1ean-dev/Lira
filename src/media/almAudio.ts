import type { AlmFrame } from '../p2p/almPackets'
import { AlmAudioCapture } from './almAudioCapture'
import { AlmCaptureClock, AlmPlayoutClock } from './almClock'
import {
  ALM_AUDIO_TIMESTAMP_TOLERANCE_US, ALM_OPUS_PACKET_US, ALM_OPUS_RATE,
  AlmOpusPlayout, createAlmOpusDecoder, createAlmOpusEncoder, isOpusSampleRate, samplesToUs,
  type OpusDecoderHandle, type OpusEncoderHandle,
} from './almOpus'
import type { AlmAudioOutput } from './almStreams'

/**
 * Plans one decoded buffer on the AudioContext timeline.
 *
 * Scheduling every 20 ms buffer from the wall-clock target alone leaves
 * sub-millisecond overlaps/gaps between neighbours; each boundary is a phase
 * discontinuity, heard as hiss/robotic distortion even with zero packet loss
 * (measured THD+N around -12 dB on a pure tone, vs -35 dB for the codec
 * alone). Snapping to the previous buffer's exact end keeps playback
 * sample-contiguous; only a real timeline jump (loss, reset, drift) re-anchors
 * to the target, and a buffer that is already mostly late is dropped instead
 * of being played on top of its successor.
 */
export function planAudioStart(
  when: number,
  scheduledEnd: number | null,
  currentTime: number,
  durationSec: number,
): { start: number; offset: number; end: number } | null {
  let start = when
  if (scheduledEnd !== null && Math.abs(when - scheduledEnd) <= 0.01) start = scheduledEnd
  let offset = 0
  if (start < currentTime) {
    const late = currentTime - start
    if (late >= durationSec / 2) return null
    offset = late
    start = currentTime
  }
  return { start, offset, end: start + durationSec - offset }
}

// Older senders may advertise their 44.1 kHz capture rate in the ALM config.
const LEGACY_ALM_AUDIO_SAMPLE_RATE = 44_100

export function parseAlmAudioConfig(config: Partial<AudioDecoderConfig>): AudioDecoderConfig | undefined {
  const { codec, sampleRate, numberOfChannels } = config
  if (codec !== 'opus' || sampleRate === undefined || (sampleRate !== LEGACY_ALM_AUDIO_SAMPLE_RATE && !isOpusSampleRate(sampleRate)) ||
    (numberOfChannels !== 1 && numberOfChannels !== 2)) return
  return { codec, sampleRate, numberOfChannels }
}

export class AlmAudioSource {
  private encoder?: OpusEncoderHandle
  private readonly capture: AlmAudioCapture
  private closed = false
  private sequence = 0

  constructor(private clock: AlmCaptureClock, private output: (frame: AlmFrame) => void, private failed: (error: unknown) => void) {
    this.capture = new AlmAudioCapture(failed)
  }

  async start(track: MediaStreamTrack): Promise<AudioDecoderConfig> {
    if (this.closed) throw new Error('ALM audio capture closed')
    try {
      const { sampleRate, channels, firstTimestampUs, firstDurationUs } = await this.capture.start(track)
      if (this.closed) throw new Error('ALM audio capture closed')
      // Anchor on the first captured PCM, before encoder initialization can delay it.
      this.clock.stamp('audio', firstTimestampUs, firstDurationUs)
      const encoder = await createAlmOpusEncoder(sampleRate, channels)
      if (this.closed) { encoder.free(); throw new Error('ALM audio capture closed') }
      this.encoder = encoder
      void this.pump(encoder)
      return { codec: 'opus', sampleRate, numberOfChannels: channels }
    } catch (error) {
      this.close()
      throw error
    }
  }

  private async pump(encoder: OpusEncoderHandle): Promise<void> {
    const { channels, frameSize, sampleRate } = encoder
    const pcm = new Float32Array(frameSize * channels)
    let timestamp: number | undefined
    let filled = 0
    let gapAfterPacketUs = 0
    try {
      while (!this.closed) {
        const { value: audio } = await this.capture.read()
        if (!audio) break
        try {
          if (this.closed) break
          if (audio.sampleRate !== sampleRate || audio.numberOfChannels > 2)
            throw new Error('Unsupported ALM audio capture format')
          const start = this.clock.stamp('audio', audio.timestamp, audio.duration)
          const bufferedDurationUs = samplesToUs(filled / channels, sampleRate)
          // Capture timestamps jitter under load and the processor can drop
          // samples. Discarding the partial packet and resetting the
          // encoder on every jitter turned that into unmarked timestamp
          // holes. Quantize real drops to whole packet slots instead: the
          // receiver conceals those slots, A/V sync stays wall-clock true,
          // and ordinary jitter rounds to no gap at all.
          if (timestamp === undefined) {
            timestamp = start
          } else {
            const deltaUs = start - timestamp - bufferedDurationUs
            if (Math.abs(deltaUs) > 250_000) {
              encoder.reset()
              timestamp = Math.max(timestamp, start)
              filled = 0
              gapAfterPacketUs = 0
            } else if (Math.abs(deltaUs) > ALM_AUDIO_TIMESTAMP_TOLERANCE_US) {
              const gapUs = Math.max(0, Math.round(deltaUs / ALM_OPUS_PACKET_US)) * ALM_OPUS_PACKET_US
              if (filled === 0) timestamp += gapUs
              else gapAfterPacketUs += gapUs
            }
          }
          const planes = Array.from({ length: audio.numberOfChannels }, (_, channel) => {
            const plane = new Float32Array(audio.numberOfFrames)
            audio.copyTo(plane, { planeIndex: channel, format: 'f32-planar' })
            return plane
          })
          for (let frame = 0; frame < audio.numberOfFrames; frame++) {
            for (let channel = 0; channel < channels; channel++) {
              pcm[filled++] = planes[Math.min(channel, planes.length - 1)][frame]
            }
            if (filled !== pcm.length) continue
            this.output({ sequence: this.sequence++, timestamp, duration: ALM_OPUS_PACKET_US, key: true, media: 'audio', data: encoder.encodeFloat(pcm) })
            timestamp += ALM_OPUS_PACKET_US + gapAfterPacketUs
            gapAfterPacketUs = 0
            filled = 0
          }
        } finally { audio.close() }
      }
      if (!this.closed) this.failed(new Error('Live audio capture ended'))
    } catch (error) { if (!this.closed) this.failed(error) }
    finally { this.close() }
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.capture.close()
    this.encoder?.free()
  }
}

export class AlmAudioSink implements AlmAudioOutput {
  private playout: AlmOpusPlayout
  private gain: GainNode
  private analyser: AnalyserNode
  private consumers = new Map<object, { muted: boolean; volume: number; sinkId?: string }>()
  private selectedSink = 'default'
  private pending = new Set<AudioBufferSourceNode>()
  private offReset: () => void
  private closed = false
  private lastScheduled?: number
  private lastDrop?: { reason: string; leadMs: number | null; outputLatencyMs: number }
  private consecutiveLateDrops = 0
  private scheduledEnd: number | null = null

  get lastScheduledAt(): number | undefined { return this.lastScheduled }
  get played(): boolean { return this.lastScheduled !== undefined }

  get recoveryStats() { return this.playout.stats }

  get playbackDiagnostics() {
    return { state: this.context.state, pending: this.pending.size, lastDrop: this.lastDrop }
  }

  static async create(config: AudioDecoderConfig, clock: AlmPlayoutClock, ready: () => void, failed: (error: unknown) => void): Promise<AlmAudioSink> {
    if (typeof AudioContext === 'undefined') throw new Error('Synchronized ALM audio playback unavailable')
    const decoder = await createAlmOpusDecoder(config.numberOfChannels === 1 ? 1 : 2)
    let context: AudioContext | undefined
    try {
      context = new AudioContext({ sampleRate: decoder.sampleRate, latencyHint: 'interactive' })
      return new AlmAudioSink(context, decoder, clock, ready, failed)
    } catch (error) {
      decoder.free()
      void context?.close().catch(() => {})
      throw error
    }
  }

  private constructor(private context: AudioContext, decoder: OpusDecoderHandle, private clock: AlmPlayoutClock,
    private ready: () => void, private failed: (error: unknown) => void) {
    this.gain = this.context.createGain()
    this.gain.gain.value = 0
    this.analyser = this.context.createAnalyser()
    this.analyser.fftSize = 256
    this.gain.connect(this.analyser)
    this.analyser.connect(this.context.destination)
    this.offReset = clock.onReset(() => this.cancel())
    this.playout = new AlmOpusPlayout(decoder, timestamp => {
      const target = clock.project(timestamp)
      // The deadline is in wall-clock time. Subtracting the output latency
      // here (via the AudioContext timeline) ate most of the playout lead
      // and made concealment fire before packets that were merely jittered,
      // discarding the real packet when it arrived right after.
      return target === null ? 0 : target - performance.now() - 2
    }, (pcm, timestamp, received) => this.schedule(pcm, timestamp, received), this.failed)
  }

  decode(frame: AlmFrame): void {
    if (this.closed) return
    if (this.context.state === 'suspended') void this.context.resume().catch(error => { if (!this.closed) this.failed(error) })
    this.playout.push(frame)
  }

  private deviceTiming() {
    const output = this.context.getOutputTimestamp?.()
    const contextSec = output?.contextTime, performanceMs = output?.performanceTime
    if (typeof contextSec === 'number' && typeof performanceMs === 'number' && performanceMs > 0) {
      return { contextSec, performanceMs, latencySec: Math.max(0, this.context.currentTime - contextSec) }
    }
    const latencySec = (this.context.baseLatency || 0) + (this.context.outputLatency || 0)
    return { contextSec: this.context.currentTime - latencySec, performanceMs: performance.now(), latencySec }
  }

  private contextTime(targetMs: number, timing = this.deviceTiming()): number {
    return timing.contextSec + (targetMs - timing.performanceMs) / 1000
  }

  private schedule(pcm: Float32Array, timestamp: number, received: boolean): void {
    const timing = this.deviceTiming()
    if (received) this.clock.ensureLead(timing.latencySec * 1000 + 40)
    const target = received ? this.clock.target(timestamp) : this.clock.project(timestamp)
    if (target === null || this.pending.size >= 64) {
      if (received) {
        const projected = this.clock.project(timestamp)
        this.lastDrop = { reason: target === null ? 'clock' : 'queue',
          leadMs: projected === null ? null : Math.round(projected - performance.now()),
          outputLatencyMs: Math.round(timing.latencySec * 1000) }
      }
      return
    }
    const { sampleRate, channels } = this.playout
    const frames = pcm.length / channels
    let effectiveTarget = target
    let when = this.contextTime(effectiveTarget, timing)
    let plan = planAudioStart(when, this.scheduledEnd, this.context.currentTime, frames / sampleRate)
    if (!plan && received) {
      const shortfallMs = (this.context.currentTime - when) * 1000
      this.consecutiveLateDrops++
      // Audio can arrive behind the video anchor yet still inside AlmPlayoutClock's -80 ms
      // window, causing outputLatency to push `when` behind AudioContext.currentTime.
      // Raise the shared playout lead on startup (or sustained lateness) so audio and video
      // shift together instead of dropping every audio packet until timeout.
      if (shortfallMs > 0 && (!this.played || this.consecutiveLateDrops >= 3)) {
        const currentLead = this.clock.describe().playoutLeadMs
        this.clock.ensureLead(currentLead + shortfallMs + 40)
        const retried = this.clock.project(timestamp)
        if (retried !== null && retried <= performance.now() + 2000) {
          effectiveTarget = retried
          when = this.contextTime(effectiveTarget, timing)
          plan = planAudioStart(when, this.scheduledEnd, this.context.currentTime, frames / sampleRate)
        }
      }
    }
    if (!plan) {
      if (received) this.lastDrop = { reason: 'late', leadMs: Math.round((when - this.context.currentTime) * 1000),
        outputLatencyMs: Math.round(timing.latencySec * 1000) }
      return
    }
    if (received) this.consecutiveLateDrops = 0
    const buffer = this.context.createBuffer(channels, frames, sampleRate)
    for (let channel = 0; channel < channels; channel++) {
      const plane = buffer.getChannelData(channel)
      for (let frame = 0; frame < frames; frame++) plane[frame] = pcm[frame * channels + channel]
    }
    const source = this.context.createBufferSource()
    source.buffer = buffer
    source.connect(this.gain)
    this.pending.add(source)
    source.onended = () => { this.pending.delete(source); source.disconnect() }
    this.scheduledEnd = plan.end
    source.start(plan.start, plan.offset)
    this.clock.audio(timestamp, effectiveTarget, buffer.duration * 1000)
    if (received && this.context.state === 'running') {
      const first = !this.played
      this.lastScheduled = Date.now()
      if (first) this.ready()
    }
  }

  private cancel(): void { for (const source of this.pending) { try { source.stop() } catch {} }; this.pending.clear(); this.scheduledEnd = null }

  setConsumer(key: object, output: { muted: boolean; volume: number; sinkId?: string }): void {
    this.consumers.set(key, output)
    this.applyOutput()
  }

  removeConsumer(key: object): void { this.consumers.delete(key); this.applyOutput() }

  private applyOutput(): void {
    if (this.closed) return
    const active = [...this.consumers.values()].filter(out => !out.muted && out.volume > 0)
    this.gain.gain.value = Math.min(2, Math.max(0, ...active.map(out => out.volume)))
    const sink = active[active.length - 1]?.sinkId ?? 'default'
    if (sink !== this.selectedSink) {
      this.selectedSink = sink
      const context = this.context as AudioContext & { setSinkId?: (id: string) => Promise<void> }
      void context.setSinkId?.(sink === 'default' ? '' : sink).catch(() => {})
    }
    if (active.length && this.context.state === 'suspended') void this.context.resume().catch(() => {})
  }

  level(): number {
    const samples = new Float32Array(this.analyser.fftSize)
    this.analyser.getFloatTimeDomainData(samples)
    return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length)
  }

  close(): void {
    this.closed = true
    this.offReset()
    this.cancel()
    this.playout.close()
    this.consumers.clear()
    this.gain.disconnect(); this.analyser.disconnect()
    void this.context.close().catch(() => {})
  }
}
