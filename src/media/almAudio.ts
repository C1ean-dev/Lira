import type { ChannelCount, OpusDecoderHandle, OpusEncoderHandle, SampleRate } from 'libopus-wasm'
import type { AlmFrame } from '../p2p/almPackets'
import { AlmCaptureClock, AlmPlayoutClock } from './almClock'
import { ALM_OPUS_PACKET_US, ALM_OPUS_RATE, AlmOpusPlayout, createAlmOpusEncoder } from './almOpus'
import type { AlmAudioOutput } from './almStreams'

type AudioProcessor = { readable: ReadableStream<AudioData> }
type AudioScope = typeof globalThis & { MediaStreamTrackProcessor?: new (options: { track: MediaStreamTrack }) => AudioProcessor }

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

const OPUS_RATES: readonly number[] = [8000, 12000, 16000, 24000, 48000]

export async function createAlmAudioDecoder(config: AudioDecoderConfig): Promise<OpusDecoderHandle> {
  if (typeof AudioContext === 'undefined') throw new Error('Synchronized ALM audio playback unavailable')
  const { createDecoder } = await import('libopus-wasm')
  // Opus packets also decode at 48 kHz when an older sender advertises 44.1 kHz.
  return createDecoder({ sampleRate: ALM_OPUS_RATE, channels: config.numberOfChannels as ChannelCount })
}

export class AlmAudioSource {
  private encoder?: OpusEncoderHandle
  private reader?: ReadableStreamDefaultReader<AudioData>
  private resampler?: AudioContext
  private closed = false
  private sequence = 0

  constructor(private clock: AlmCaptureClock, private output: (frame: AlmFrame) => void, private failed: (error: unknown) => void) {}

  async start(track: MediaStreamTrack): Promise<AudioDecoderConfig> {
    const Processor = (globalThis as AudioScope).MediaStreamTrackProcessor
    if (!Processor) throw new Error('Synchronized ALM audio capture unavailable')
    const settings = track.getSettings()
    const channels: ChannelCount = settings.channelCount === 1 ? 1 : 2
    const captureRate = settings.sampleRate || ALM_OPUS_RATE
    const sampleRate = (OPUS_RATES.includes(captureRate) ? captureRate : ALM_OPUS_RATE) as SampleRate
    const encoder = await createAlmOpusEncoder(sampleRate, channels)
    if (this.closed) { encoder.free(); throw new Error('ALM audio capture closed') }
    this.encoder = encoder
    const capture = track.clone()
    try {
      if (sampleRate !== captureRate) {
        this.resampler = new AudioContext({ sampleRate })
        const output = this.resampler.createMediaStreamDestination()
        this.resampler.createMediaStreamSource(new MediaStream([capture])).connect(output)
        const readerTrack = output.stream.getAudioTracks()[0]
        this.reader = new Processor({ track: readerTrack }).readable.getReader()
        void this.resampler.resume().catch(error => { if (!this.closed) this.failed(error) })
        void this.pump(encoder, [capture, readerTrack])
      } else {
        this.reader = new Processor({ track: capture }).readable.getReader()
        void this.pump(encoder, [capture])
      }
    } catch (error) { capture.stop(); this.close(); throw error }
    return { codec: 'opus', sampleRate, numberOfChannels: channels }
  }

  private async pump(encoder: OpusEncoderHandle, tracks: MediaStreamTrack[]): Promise<void> {
    const { channels, frameSize, sampleRate } = encoder
    const pcm = new Float32Array(frameSize * channels)
    let timestamp: number | undefined
    let filled = 0
    try {
      while (!this.closed) {
        const { value: audio, done } = await this.reader!.read()
        if (done) break
        try {
          if (this.closed) break
          if (audio.sampleRate !== sampleRate || audio.numberOfChannels > 2)
            throw new Error('Unsupported ALM audio capture format')
          const start = this.clock.stamp('audio', audio.timestamp, audio.duration)
          const bufferedDuration = filled * 1_000_000 / (sampleRate * channels)
          if (timestamp === undefined || Math.abs(start - timestamp - bufferedDuration) > 5_000) {
            if (timestamp !== undefined) encoder.reset()
            timestamp = Math.max(timestamp ?? 0, start)
            filled = 0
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
            timestamp += ALM_OPUS_PACKET_US
            filled = 0
          }
        } finally { audio.close() }
      }
      if (!this.closed) this.failed(new Error('Live audio capture ended'))
    } catch (error) { if (!this.closed) this.failed(error) }
    finally {
      for (const track of tracks) track.stop()
      this.close()
    }
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    void this.reader?.cancel().catch(() => {})
    this.encoder?.free()
    void this.resampler?.close().catch(() => {})
  }
}

export class AlmAudioSink implements AlmAudioOutput {
  private context: AudioContext
  private playout: AlmOpusPlayout
  private gain: GainNode
  private analyser: AnalyserNode
  private consumers = new Map<object, { muted: boolean; volume: number; sinkId?: string }>()
  private selectedSink = 'default'
  private pending = new Set<AudioBufferSourceNode>()
  private offReset: () => void
  private closed = false
  private lastScheduled?: number
  private scheduledEnd: number | null = null

  get lastScheduledAt(): number | undefined { return this.lastScheduled }
  get played(): boolean { return this.lastScheduled !== undefined }

  get recoveryStats() { return this.playout.stats }

  constructor(decoder: OpusDecoderHandle, private clock: AlmPlayoutClock, private ready: () => void, failed: (error: unknown) => void) {
    this.context = new AudioContext({ sampleRate: decoder.sampleRate, latencyHint: 'interactive' })
    this.gain = this.context.createGain()
    this.gain.gain.value = 0
    this.analyser = this.context.createAnalyser()
    this.analyser.fftSize = 256
    this.gain.connect(this.analyser)
    this.analyser.connect(this.context.destination)
    this.offReset = clock.onReset(() => this.cancel())
    this.playout = new AlmOpusPlayout(decoder, timestamp => {
      const target = clock.project(timestamp)
      // Leave a small scheduling margin before the AudioContext needs samples.
      return target === null ? 0 : (this.contextTime(target) - this.context.currentTime) * 1000 - 12
    }, (pcm, timestamp, received) => this.schedule(pcm, timestamp, received, decoder.channels), failed)
    void this.context.resume().catch(error => { if (!this.closed) failed(error) })
  }

  decode(frame: AlmFrame): void {
    if (this.closed) return
    if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    this.playout.push(frame)
  }

  private deviceTiming() {
    const output = this.context.getOutputTimestamp?.()
    const deviceLatency = (this.context.baseLatency || 0) + (this.context.outputLatency || 0)
    const time = output?.contextTime, performanceTime = output?.performanceTime
    if (typeof time === 'number' && typeof performanceTime === 'number' && performanceTime > 0) {
      return { time, performance: performanceTime, latency: Math.max(0, this.context.currentTime - time) }
    }
    return { time: this.context.currentTime - deviceLatency, performance: performance.now(), latency: deviceLatency }
  }

  private contextTime(target: number, timing = this.deviceTiming()): number {
    return timing.time + (target - timing.performance) / 1000
  }

  private schedule(pcm: Float32Array, timestamp: number, received: boolean, channels: number): void {
    const timing = this.deviceTiming()
    if (received) this.clock.ensureLead(timing.latency * 1000 + 40)
    const target = received ? this.clock.target(timestamp) : this.clock.project(timestamp)
    if (target === null || this.pending.size >= 64) return
    const sampleRate = ALM_OPUS_RATE
    const frames = pcm.length / channels
    const plan = planAudioStart(this.contextTime(target, timing), this.scheduledEnd, this.context.currentTime, frames / sampleRate)
    if (!plan) return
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
    this.clock.audio(timestamp, target, buffer.duration * 1000)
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
