import type { GStreamerEncodedVideoCommand, GStreamerEncodedVideoMessage } from './gstreamerEncodedVideo'

type EncodedVideo = {
  data: ArrayBuffer
  type: string
  getMetadata(): { rtpTimestamp?: number; mimeType?: string }
}
type PreviewTransform = {
  readable: ReadableStream<EncodedVideo>
  writable: WritableStream<EncodedVideo>
  sendKeyFrameRequest?: () => Promise<void>
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<GStreamerEncodedVideoCommand>) => void) | null
  addEventListener(type: string, listener: (event: Event) => void): void
  postMessage(value: GStreamerEncodedVideoMessage, transfer?: Transferable[]): void
}
const MAX_PENDING = 12
const MAX_FRAME_BYTES = 4 * 1024 * 1024
let transformer: PreviewTransform | undefined
let enabled = false
let tapFailed = false
let waitingForKey = true
let pending = 0
let lastKeyRequest = -Infinity

async function requestKey() {
  if (!enabled || !transformer || performance.now() - lastKeyRequest < 500) return
  lastKeyRequest = performance.now()
  try { await transformer.sendKeyFrameRequest?.() } catch { /* The encoder sends periodic keyframes. */ }
}

function reportFailure(error: unknown, previewFailed: boolean) {
  enabled = false
  tapFailed = true
  try { scope.postMessage({ error: String(error), previewFailed }) }
  catch { /* The preview can still receive frames if the message port is unavailable. */ }
}

scope.onmessage = ({ data }) => {
  if (data === 'consumed') pending = Math.max(0, pending - 1)
  else if (data === 'start' && !tapFailed) {
    enabled = true
    waitingForKey = true
    void requestKey()
  } else if (data === 'stop') enabled = false
  else if (data === 'key') void requestKey()
}

scope.addEventListener('rtctransform', (event: Event) => {
  transformer = (event as Event & { transformer: PreviewTransform }).transformer
  void requestKey()
  const tap = new TransformStream<EncodedVideo, EncodedVideo>({
    transform(frame, controller) {
      try {
        if (!enabled) return
        const key = frame.type === 'key'
        const { rtpTimestamp, mimeType } = frame.getMetadata()
        if (pending >= MAX_PENDING || frame.data.byteLength > MAX_FRAME_BYTES || rtpTimestamp === undefined) {
          waitingForKey = true
          void requestKey()
        } else if ((!mimeType || mimeType.toLowerCase() === 'video/h264') && (key || !waitingForKey)) {
          const data = frame.data.slice(0)
          scope.postMessage({ data, rtpTimestamp, key }, [data])
          pending++
          waitingForKey = false
        }
      } catch (error) { reportFailure(error, false) }
      finally { controller.enqueue(frame) }
    },
  })
  void transformer.readable.pipeThrough(tap).pipeTo(transformer.writable).catch(error => reportFailure(error, true))
})
