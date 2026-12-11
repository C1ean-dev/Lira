import type { AlmFrame } from './almPackets'

const QUEUE_MS = 200
const MIN_VIDEO_BYTES = 32 * 1024
const MAX_VIDEO_BYTES = 512 * 1024
const AUDIO_RESERVE_BYTES = 8 * 1024
const MAX_BUFFER_BYTES = MAX_VIDEO_BYTES + AUDIO_RESERVE_BYTES
const STARTUP_BPS = 8_000_000
const OVERSIZED_KEYS_BEFORE_FALLBACK = 3
// Headroom beyond one keyframe so the P frames behind a recovery IDR can
// probe the link. Without it the budget can shrink below a single GOP: the
// delivered-throughput sample then measures only the IDRs the queue itself
// admitted, the budget stays at the floor, and every P frame behind each
// recovery IDR blocks forever (field test: 1 FPS / 1.11 Mbps at the receiver
// on a link that had only stalled transiently, #345/#347).
// The headroom scales with delivered throughput, though: a fixed 128 KiB on
// a ~1.7 Mbps edge is over a second of queued video ahead of the audio that
// shares the channel, blowing the 120 ms playout lead on every GOP
// (v1.1.299 field test: 26.9 FPS with video and audio stalls). 200 ms of
// delivered throughput keeps probing while bounding queueing delay.
const MAX_KEYFRAME_HEADROOM_BYTES = 128 * 1024
const MIN_KEYFRAME_HEADROOM_BYTES = 16 * 1024

type Channel = Pick<RTCDataChannel, 'bufferedAmount' | 'send'>
export type AlmSendResult = 'sent' | 'blocked' | 'waiting-key' | 'oversized-key'

/** Per-edge admission control. Never retains media while a channel is busy. */
export class AlmSendQueue {
  private lostFromLayer: number | null = null
  private recoveryBurst = 0
  private oversizedKeys = 0
  private keyframeBytes = 0
  private budgetBytes = MIN_VIDEO_BYTES
  private blockedFrames = 0
  private waitingKeyFrames = 0

  constructor(private requestKey: () => void) {}

  /** Diagnostics for the live describe() snapshot; identifies a starved edge. */
  stats(): { blocked: number; waitingKey: number; budgetBytes: number; keyframeBytes: number } {
    return {
      blocked: this.blockedFrames,
      waitingKey: this.waitingKeyFrames,
      budgetBytes: this.budgetBytes,
      keyframeBytes: this.keyframeBytes,
    }
  }

  send(frame: AlmFrame, packets: readonly ArrayBuffer[], channel: Channel, deliveredBps: number | null): AlmSendResult {
    const bytes = packets.reduce((sum, packet) => sum + packet.byteLength, 0)
    if (!bytes) return this.block(frame)
    const audio = frame.media === 'audio'
    const layer = frame.temporalLayer ?? 0
    if (!audio && !frame.key && this.lostFromLayer !== null && layer >= this.lostFromLayer) {
      this.waitingKeyFrames++
      return 'waiting-key'
    }

    // Receipts describe delivered traffic, not maximum link capacity: a
    // sample taken while this queue was suppressing frames understates the
    // link, so the budget never falls below one observed keyframe plus
    // probing headroom. A floor also permits bursts from a quiet desktop;
    // unknown/stale samples use a bounded default.
    const bps = deliveredBps !== null && Number.isFinite(deliveredBps) && deliveredBps >= 0 ? deliveredBps : STARTUP_BPS
    const headroom = Math.max(MIN_KEYFRAME_HEADROOM_BYTES,
      Math.min(MAX_KEYFRAME_HEADROOM_BYTES, bps * QUEUE_MS / 8000))
    const floor = this.keyframeBytes
      ? Math.min(MAX_VIDEO_BYTES, Math.max(MIN_VIDEO_BYTES, this.keyframeBytes + headroom))
      : MIN_VIDEO_BYTES
    const videoBytes = Math.max(floor, Math.min(MAX_VIDEO_BYTES, bps * QUEUE_MS / 8000))
    this.budgetBytes = videoBytes
    if (!audio && frame.key && bytes > MAX_VIDEO_BYTES) {
      if (++this.oversizedKeys >= OVERSIZED_KEYS_BEFORE_FALLBACK) {
        this.lostFromLayer = 0
        return 'oversized-key'
      }
      return this.block(frame)
    }
    const buffered = channel.bufferedAmount
    if (buffered <= videoBytes) this.recoveryBurst = 0
    let limit = audio ? Math.max(videoBytes, this.recoveryBurst) + AUDIO_RESERVE_BYTES : videoBytes
    // Leave the lower temporal layers running when enhancement traffic backs up.
    if (!audio && !frame.key && layer > 0) limit /= 2
    // A quiet screen can deliver few bytes before a large IDR. Let one bounded
    // burst use a drained video queue regardless of the last receipt.
    const recovery = !audio && frame.key && bytes > videoBytes && buffered <= AUDIO_RESERVE_BYTES
    if (recovery) limit = MAX_VIDEO_BYTES
    if (buffered + bytes > Math.min(limit, MAX_BUFFER_BYTES)) return this.block(frame)

    try {
      for (const packet of packets) channel.send(packet)
    } catch { return this.block(frame) }
    if (recovery) this.recoveryBurst = buffered + bytes
    if (!audio && frame.key) {
      this.lostFromLayer = null
      this.oversizedKeys = 0
      this.keyframeBytes = bytes
    }
    return 'sent'
  }

  private block(frame: AlmFrame): AlmSendResult {
    if (frame.media !== 'audio') {
      this.blockedFrames++
      const layer = frame.key ? 0 : frame.temporalLayer ?? 0
      if (this.lostFromLayer === null || layer < this.lostFromLayer || frame.key) {
        this.lostFromLayer = Math.min(this.lostFromLayer ?? layer, layer)
        this.requestKey()
      }
    }
    return 'blocked'
  }
}
