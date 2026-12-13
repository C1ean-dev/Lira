import type { ChannelCount, OpusDecoderHandle, SampleRate } from 'libopus-wasm'
import type { AlmFrame } from '../p2p/almPackets'

export type { OpusDecoderHandle, OpusEncoderHandle } from 'libopus-wasm'

export const ALM_OPUS_PACKET_US = 20_000
export const ALM_OPUS_RATE = 48_000
const MAX_CONCEALED_PACKETS = 3
export const ALM_AUDIO_TIMESTAMP_TOLERANCE_US = 5_000

const MICROSECONDS_PER_SECOND = 1_000_000

const OPUS_SAMPLE_RATES: readonly number[] = [8000, 12000, 16000, 24000, ALM_OPUS_RATE]

export function isOpusSampleRate(rate: number): rate is SampleRate {
  return OPUS_SAMPLE_RATES.includes(rate)
}

function almOpusPacketSamples(sampleRate: number): number {
  return sampleRate * ALM_OPUS_PACKET_US / MICROSECONDS_PER_SECOND
}

export function samplesToUs(samplesPerChannel: number, sampleRate: number): number {
  return samplesPerChannel * MICROSECONDS_PER_SECOND / sampleRate
}

export async function createAlmOpusEncoder(sampleRate: SampleRate, channels: ChannelCount) {
  const { createEncoder } = await import('libopus-wasm')
  return createEncoder({
    sampleRate, channels, frameSize: almOpusPacketSamples(sampleRate), bitrate: 96_000, fec: true,
    // Above 5% libopus keeps LBRR active even in silence, raising the
    // noise floor to about -106 dBFS; at 5% FEC still recovers losses
    // and silence stays clean.
    packetLossPercent: 5,
  })
}

export async function createAlmOpusDecoder(channels: ChannelCount) {
  const { createDecoder } = await import('libopus-wasm')
  // Decode at 48 kHz even when an older sender advertises 44.1 kHz.
  return createDecoder({ sampleRate: ALM_OPUS_RATE, channels })
}

type Cursor = { sequence: number; timestamp: number; samples: number }

/** Decode in sequence, using the existing A/V playout deadline as the reorder window. */
export class AlmOpusPlayout {
  private frames = new Map<number, AlmFrame>()
  private cursor?: Cursor
  private timer?: ReturnType<typeof setTimeout>
  private consecutiveLosses = 0
  private resetBeforeDecode = false
  private closed = false
  private recovery = { fecAttempts: 0, plcFrames: 0 }

  constructor(
    private decoder: OpusDecoderHandle,
    private timeUntilDeadline: (timestamp: number) => number,
    private output: (pcm: Float32Array, timestamp: number, received: boolean) => void,
    private failed: (error: unknown) => void,
  ) {}

  get sampleRate() { return this.decoder.sampleRate }
  get channels() { return this.decoder.channels }
  get stats() { return { ...this.recovery } }

  push(frame: AlmFrame): void {
    if (this.closed || frame.sequence < (this.cursor?.sequence ?? 0) || this.frames.has(frame.sequence)) return
    if (this.frames.size >= 32 && frame.sequence !== this.cursor?.sequence) return
    this.frames.set(frame.sequence, frame)
    this.cursor ??= { sequence: frame.sequence, timestamp: frame.timestamp, samples: almOpusPacketSamples(this.sampleRate) }
    this.drain()
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    clearTimeout(this.timer)
    this.frames.clear()
    this.decoder.free()
  }

  private drain(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    try {
      while (!this.closed && this.cursor) {
        const { sequence, timestamp, samples } = this.cursor
        const frame = this.frames.get(sequence)
        // The sender can drop captured samples without dropping a sequence
        // number: the next packet then arrives with a timestamp jump.
        // Conceal those timeline slots too, instead of leaving a silent gap
        // that the scheduler cannot fill.
        const timestampGap = frame !== undefined &&
          frame.timestamp - timestamp > ALM_AUDIO_TIMESTAMP_TOLERANCE_US
        if (frame && !timestampGap) {
          this.frames.delete(sequence)
          if (this.resetBeforeDecode) this.decoder.reset()
          this.resetBeforeDecode = false
          const pcm = this.decoder.decodeFloat(frame.data)
          this.consecutiveLosses = 0
          this.advance(sequence, frame.timestamp, pcm, true)
          continue
        }

        const concealmentExhausted = this.consecutiveLosses >= MAX_CONCEALED_PACKETS
        if (concealmentExhausted && this.frames.size === 0) return

        const remaining = timestampGap ? 0 : this.timeUntilDeadline(timestamp)
        if (remaining > 0) {
          this.timer = setTimeout(() => this.drain(), Math.ceil(remaining))
          return
        }

        const durationUs = samplesToUs(samples, this.sampleRate)
        if (concealmentExhausted && timestampGap) {
          // Long capture outage: jump the timeline to the queued packet.
          this.resetBeforeDecode = true
          this.cursor = { sequence, timestamp: frame.timestamp, samples }
          continue
        }
        if (concealmentExhausted) {
          const resume = this.frames.get(Math.min(...this.frames.keys()))!
          const missing = resume.sequence - sequence
          // Skip only expired slots. The oldest queued packet may have
          // overtaken an earlier packet whose deadline is still ahead.
          const skip = Math.min(missing, 1 + Math.floor(-remaining * 1000 / durationUs))
          this.resetBeforeDecode = true
          this.cursor = {
            sequence: sequence + skip,
            timestamp: skip === missing ? resume.timestamp : timestamp + skip * durationUs,
            samples,
          }
          continue
        }

        const next = timestampGap ? frame : this.frames.get(sequence + 1)
        // FEC in the queued packet describes the previous sent packet, not a
        // capture slot that was never encoded, so timestamp gaps use PLC.
        const canTryFec = !timestampGap && next && Math.abs(next.timestamp - timestamp - durationUs) <= ALM_AUDIO_TIMESTAMP_TOLERANCE_US
        let pcm: Float32Array
        if (canTryFec) {
          // libopus uses its own PLC when this packet has no in-band redundancy.
          pcm = this.decoder.decodeFloat(next.data, { decodeFec: true, frameSize: samples })
          this.recovery.fecAttempts++
        } else {
          pcm = this.decoder.decodePacketLossFloat(samples)
          this.recovery.plcFrames++
        }
        this.consecutiveLosses++
        // A timestamp-gap slot sits before the queued packet, so concealing
        // it must not consume that packet's sequence number.
        this.advance(timestampGap ? sequence - 1 : sequence, timestamp, pcm, false)
      }
    } catch (error) {
      this.close()
      this.failed(error)
    }
  }

  private advance(sequence: number, timestamp: number, pcm: Float32Array, received: boolean): void {
    const samples = pcm.length / this.channels
    this.cursor = { sequence: sequence + 1, timestamp: timestamp + samplesToUs(samples, this.sampleRate), samples }
    this.output(pcm, timestamp, received)
  }
}
