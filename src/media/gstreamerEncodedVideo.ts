export interface GStreamerEncodedFrame {
  data: ArrayBuffer
  rtpTimestamp: number
  key: boolean
}

export interface GStreamerEncodedCapture {
  subscribe(listener: (frame: GStreamerEncodedFrame) => void, failed: (error: unknown) => void): () => void
  requestKey(): void
}

/** Tap the existing local WebRTC preview before decoding. Remote receivers never install this tap. */
export class GStreamerEncodedVideo implements GStreamerEncodedCapture {
  private worker?: Worker
  private listener?: (frame: GStreamerEncodedFrame) => void
  private failed?: (error: unknown) => void

  constructor(private receiver: RTCRtpReceiver) {
    const ScriptTransform = (globalThis as typeof globalThis & {
      RTCRtpScriptTransform?: new (worker: Worker) => unknown
    }).RTCRtpScriptTransform
    if (!ScriptTransform || typeof Worker !== 'function') return
    let worker: Worker | undefined
    try {
      worker = new Worker(new URL('./gstreamerEncodedVideo.worker.ts', import.meta.url), { type: 'module' })
      ;(receiver as unknown as { transform: unknown }).transform = new ScriptTransform(worker)
      this.worker = worker
      worker.onmessage = ({ data }: MessageEvent<GStreamerEncodedFrame>) => {
        try { this.listener?.(data) }
        finally { this.worker?.postMessage('consumed') }
      }
      worker.onerror = event => {
        this.failed?.(new Error(event.message || 'Encoded GStreamer preview unavailable'))
        this.close()
      }
    } catch {
      worker?.terminate()
    }
  }

  get available(): boolean { return !!this.worker }

  subscribe(listener: (frame: GStreamerEncodedFrame) => void, failed: (error: unknown) => void): () => void {
    if (!this.worker || this.listener) throw new Error('Encoded GStreamer preview unavailable')
    this.listener = listener
    this.failed = failed
    this.worker.postMessage('start')
    return () => {
      if (this.listener !== listener) return
      this.listener = undefined
      this.failed = undefined
      this.worker?.postMessage('stop')
    }
  }

  requestKey(): void { this.worker?.postMessage('key') }

  close(): void {
    this.listener = undefined
    this.failed = undefined
    if (this.worker) {
      try { (this.receiver as unknown as { transform: unknown }).transform = null } catch {}
    }
    this.worker?.terminate()
    this.worker = undefined
  }
}
