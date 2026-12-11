import { diagLog } from '../utils/diagnosticLogger'

export interface GStreamerEncodedFrame {
  data: ArrayBuffer
  rtpTimestamp: number
  key: boolean
}

export type GStreamerEncodedVideoMessage = GStreamerEncodedFrame | { error: string; previewFailed: boolean }
export type GStreamerEncodedVideoCommand = 'start' | 'stop' | 'key' | 'consumed'

export interface GStreamerEncodedCapture {
  subscribe(listener: (frame: GStreamerEncodedFrame) => void, failed: (error: unknown) => void): () => void
  requestKey(): void
}

/** Tap a dedicated local WebRTC receiver before decoding. Preview and remote viewers never install this tap. */
export class GStreamerEncodedVideo implements GStreamerEncodedCapture {
  private worker?: Worker
  private listener?: (frame: GStreamerEncodedFrame) => void
  private failed?: (error: unknown) => void
  private tapFailed = false

  static isSupported(): boolean {
    const ScriptTransform = (globalThis as typeof globalThis & {
      RTCRtpScriptTransform?: new (worker: Worker) => unknown
    }).RTCRtpScriptTransform
    return !!ScriptTransform && typeof Worker === 'function'
  }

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
      worker.onmessage = ({ data }: MessageEvent<GStreamerEncodedVideoMessage>) => {
        if ('error' in data) {
          this.fail(new Error(data.error), data.previewFailed)
          return
        }
        try { this.listener?.(data) }
        finally { this.send('consumed') }
      }
      worker.onerror = event => this.fail(new Error(event.message || 'Encoded GStreamer preview unavailable'), true)
    } catch (error) {
      worker?.terminate()
      diagLog('screenshare', 'alm-native-preview-init-failed', { error: String(error) })
    }
  }

  get available(): boolean { return !!this.worker && !this.tapFailed }

  subscribe(listener: (frame: GStreamerEncodedFrame) => void, failed: (error: unknown) => void): () => void {
    if (!this.worker || this.tapFailed || this.listener) throw new Error('Encoded GStreamer preview unavailable')
    this.listener = listener
    this.failed = failed
    this.send('start')
    return () => {
      if (this.listener !== listener) return
      this.listener = undefined
      this.failed = undefined
      this.send('stop')
    }
  }

  requestKey(): void { this.send('key') }

  private send(command: GStreamerEncodedVideoCommand): void { this.worker?.postMessage(command) }

  private fail(error: Error, previewFailed: boolean): void {
    this.tapFailed = true
    try { this.failed?.(error) }
    finally { if (previewFailed) this.close() }
  }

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
