/** Capture tracks may have different timestamp origins (canvas often starts at 0). */
export class AlmCaptureClock {
  private offsets = new Map<string, number>()
  constructor(private now = () => performance.now()) {}

  stamp(kind: 'audio' | 'video', timestamp: number, duration = 0): number {
    if (!this.offsets.has(kind)) this.offsets.set(kind, this.now() * 1000 - duration - timestamp)
    return Math.max(0, Math.round(timestamp + this.offsets.get(kind)!))
  }
}

/** Both decoded tracks use one receiver timeline, independent of network hops. */
export class AlmPlayoutClock {
  private anchor: { source: number; local: number } | null = null
  private latestAudio = -Infinity
  private latestVideo = -Infinity
  private pending = new Map<ReturnType<typeof setTimeout>, () => void>()
  private listeners = new Set<() => void>()
  private lastAudio: { source: number; local: number; duration: number } | null = null
  private lastVideo: { source: number; local: number } | null = null
  private frameIntervals: number[] = []
  private freezeCount = 0
  private freezeDurationMs = 0
  private droppedFrames = 0
  private resets = 0
  private minimumLead: number

  constructor(private now = () => performance.now(), readonly leadMs = 120) { this.minimumLead = leadMs }

  ensureLead(ms: number): void {
    const lead = Math.min(1500, Math.max(this.leadMs, Math.ceil(ms)))
    if (!Number.isFinite(lead) || lead <= this.minimumLead) return
    const delta = lead - this.minimumLead
    this.minimumLead = lead
    if (this.anchor) {
      this.cancel(); this.anchor.local += delta; this.resets++
      for (const listener of this.listeners) listener()
    }
  }

  project(timestamp: number): number | null {
    return this.anchor && this.anchor.local + (timestamp - this.anchor.source) / 1000
  }

  target(timestamp: number, media: 'audio' | 'video' = 'audio'): number | null {
    const now = this.now()
    const latest = media === 'video' ? this.latestVideo : this.latestAudio
    if (!this.anchor) this.anchor = { source: timestamp, local: now + this.minimumLead }
    let target = this.anchor.local + (timestamp - this.anchor.source) / 1000
    if (target < now - 80) {
      // Track monotonicity per media so faster-arriving audio cannot deadlock
      // monotonically advancing video frames when video pipeline latency exceeds lead.
      if (timestamp < latest) return null
      if (media === 'video' && this.latestAudio - timestamp > 1_500_000) return null
      this.cancel()
      this.anchor = { source: timestamp, local: now + this.minimumLead }
      this.resets++
      for (const listener of this.listeners) listener()
      target = now + this.minimumLead
    }
    if (media === 'video') this.latestVideo = Math.max(this.latestVideo, timestamp)
    else this.latestAudio = Math.max(this.latestAudio, timestamp)
    return target > now + 2000 ? null : target
  }

  schedule(timestamp: number, show: () => void, release: () => void): void {
    const target = this.target(timestamp, 'video')
    if (target === null || this.pending.size >= 32) {
      this.dropVideoFrame()
      release()
      return
    }
    const timer = setTimeout(() => {
      this.pending.delete(timer)
      const local = this.now()
      try {
        show()
        this.recordVideoFrame(timestamp, local)
      } finally { release() }
    }, Math.max(0, target - this.now()))
    this.pending.set(timer, release)
  }

  audio(timestamp: number, local: number, durationMs: number): void {
    this.lastAudio = { source: timestamp, local, duration: durationMs }
  }

  onReset(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener) }

  private recordVideoFrame(source: number, local: number): void {
    const previous = this.lastVideo
    this.lastVideo = { source, local }
    if (!previous) return
    const interval = local - previous.local
    if (interval <= 0) return
    if (this.frameIntervals.length) {
      const average = this.frameIntervals.reduce((sum, time) => sum + time, 0) / this.frameIntervals.length
      // Match the WebRTC freeze threshold against the prior playback cadence.
      if (interval >= Math.max(3 * average, average + 150)) {
        this.freezeCount++
        this.freezeDurationMs += interval
      }
    }
    this.frameIntervals.push(interval)
    if (this.frameIntervals.length > 30) this.frameIntervals.shift()
  }

  dropVideoFrame(): void { this.droppedFrames++ }

  videoStats() {
    return { freezeCount: this.freezeCount, freezeDurationSec: this.freezeDurationMs / 1000, droppedFrames: this.droppedFrames }
  }

  describe() {
    const audio = this.lastAudio, video = this.lastVideo
    const fresh = audio && video && this.now() - audio.local < 1000 && this.now() - video.local < 1000
    const audioAtVideo = fresh ? audio!.source + (video!.local - audio!.local) * 1000 : 0
    return { audioVideoSkewMs: fresh ? (video!.source - audioAtVideo) / 1000 : null, clockResets: this.resets, playoutLeadMs: this.minimumLead }
  }

  private cancel(): void {
    this.droppedFrames += this.pending.size
    for (const [timer, release] of this.pending) { clearTimeout(timer); release() }
    this.pending.clear()
  }

  close(): void { this.cancel(); this.listeners.clear() }
}
