/**
 * Source bitrate adaptation for the ALM tree.
 *
 * The native GStreamer source is CBR (8 Mbps at 1080p60) and cannot change
 * bitrate in runtime. When an edge delivers far less than that, admission
 * control drops a P frame and — with a single temporal layer — the rest of
 * the GOP is suppressed until the next IDR, so the receiver freezes once per
 * second while the delivered sample parks near the admission budget instead
 * of the link capacity (field test on v1.1.299: 26.9 FPS / 1.66 Mbps with
 * video and audio stalls, #345/#347). No queue tuning fixes a source that
 * simply does not fit the link: the encoder itself has to slow down.
 *
 * This state machine consumes the per-edge delivered-throughput receipts
 * (one observation per 2 s tick) and decides:
 * - native mode: after sustained starvation, switch the ALM source to the
 *   adaptive Chromium encoder at a bitrate the link demonstrably carries;
 * - adaptive mode: back off when frames block, probe upward slowly when
 *   delivery keeps up, never above the original source cap.
 *
 * Delivered throughput measures admitted traffic, so it is only treated as
 * a capacity signal together with blocked frames: a quiet desktop or a
 * source already below the link must not ratchet the bitrate down.
 */
export type AlmSourceAction =
  | { type: 'switch-to-adaptive'; bitrate: number }
  | { type: 'bitrate'; bitrate: number }

const MIN_BITRATE = 400_000
// Observations arrive every 2 s; three starved samples ≈ 6 s of evidence
// before abandoning the native encoder (a transient stall must not switch).
const STARVED_SAMPLES_TO_SWITCH = 3
const HEALTHY_SAMPLES_TO_PROBE = 2

export class AlmSourceAdapter {
  private starved = 0
  private healthy = 0
  // Last bitrate that delivered without blocking, and the probe ceiling it
  // implies. A probe that overshoots kills the rest of a GOP, so the
  // delivered sample during that window understates the link by half;
  // backing off to the sample alone spirals downward. Remembering the
  // healthy rate keeps the encoder near it instead.
  private lastHealthyBps = 0
  private ceilingBps: number
  private ceilingAge = 0

  constructor(
    private capBps: number,
    private currentBps: number,
    private adaptive: boolean,
  ) { this.ceilingBps = capBps }

  get bitrate(): number { return this.currentBps }
  get cap(): number { return this.capBps }
  get isAdaptive(): boolean { return this.adaptive }

  /** The user changed quality: new ceiling, and the encoder already moved. */
  setCap(capBps: number, currentBps = capBps): void {
    this.capBps = capBps
    this.currentBps = currentBps
    this.starved = 0
    this.healthy = 0
    this.lastHealthyBps = 0
    this.ceilingBps = capBps
    this.ceilingAge = 0
  }

  observe(deliveredBps: number | null, blockedFrames: number): AlmSourceAction | null {
    if (deliveredBps === null || !Number.isFinite(deliveredBps) || deliveredBps <= 0) return null
    if (!this.adaptive) {
      if (blockedFrames > 0 && deliveredBps < this.capBps * 0.6) {
        if (++this.starved >= STARVED_SAMPLES_TO_SWITCH) {
          this.adaptive = true
          this.starved = 0
          this.currentBps = Math.max(MIN_BITRATE, Math.round(deliveredBps * 0.9))
          return { type: 'switch-to-adaptive', bitrate: this.currentBps }
        }
      } else this.starved = 0
      return null
    }
    if (blockedFrames > 0 && deliveredBps < this.currentBps * 0.8) {
      this.healthy = 0
      if (this.lastHealthyBps) this.ceilingBps = Math.min(this.ceilingBps, this.lastHealthyBps)
      this.ceilingAge = 0
      const target = this.lastHealthyBps
        ? Math.max(deliveredBps * 0.92, this.lastHealthyBps * 0.95)
        : deliveredBps * 0.92
      const next = Math.max(MIN_BITRATE, Math.round(target))
      if (next >= this.currentBps) return null
      this.currentBps = next
      return { type: 'bitrate', bitrate: next }
    }
    if (blockedFrames === 0 && deliveredBps >= this.currentBps * 0.85) {
      this.lastHealthyBps = this.currentBps
      // A learned ceiling expires slowly so a link that improves is found.
      if (++this.ceilingAge >= 15) this.ceilingBps = this.capBps
      const limit = Math.min(this.capBps, this.ceilingBps)
      if (this.currentBps < limit && ++this.healthy >= HEALTHY_SAMPLES_TO_PROBE) {
        this.healthy = 0
        this.currentBps = Math.min(limit, Math.round(this.currentBps * 1.3))
        return { type: 'bitrate', bitrate: this.currentBps }
      }
    } else this.healthy = 0
    return null
  }
}

/** Native pipeline bitrate table, mirroring electron/gstreamerLive.ts. */
export function nativeSourceBitrate(height: number, fps: number): number {
  return (height === 480 ? 2500 : height === 720 ? (fps === 60 ? 5000 : 3500) : (fps === 60 ? 8000 : 5000)) * 1000
}
