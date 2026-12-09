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
  onmessage: ((event: MessageEvent) => void) | null
  addEventListener(type: string, listener: (event: Event) => void): void
  postMessage(value: unknown, transfer: Transferable[]): void
}
const MAX_PENDING = 4
const MAX_FRAME_BYTES = 4 * 1024 * 1024
let transformer: PreviewTransform | undefined
let enabled = false
let waitingForKey = true
let pending = 0
let lastKeyRequest = -Infinity

function requestKey() {
  if (!enabled || !transformer || performance.now() - lastKeyRequest < 500) return
  lastKeyRequest = performance.now()
  void transformer.sendKeyFrameRequest?.().catch(() => {})
}

scope.onmessage = ({ data }) => {
  if (data === 'consumed') pending = Math.max(0, pending - 1)
  else if (data === 'start') {
    enabled = true
    waitingForKey = true
    requestKey()
  } else if (data === 'stop') enabled = false
  else if (data === 'key') requestKey()
}

scope.addEventListener('rtctransform', (event: Event) => {
  transformer = (event as Event & { transformer: PreviewTransform }).transformer
  requestKey()
  const tap = new TransformStream<EncodedVideo, EncodedVideo>({
    transform(frame, controller) {
      if (enabled) {
        const key = frame.type === 'key'
        const { rtpTimestamp, mimeType } = frame.getMetadata()
        if (pending >= MAX_PENDING || frame.data.byteLength > MAX_FRAME_BYTES || rtpTimestamp === undefined) {
          waitingForKey = true
          requestKey()
        } else if ((!mimeType || mimeType.toLowerCase() === 'video/h264') && (key || !waitingForKey)) {
          const data = frame.data.slice(0)
          scope.postMessage({ data, rtpTimestamp, key }, [data])
          pending++
          waitingForKey = false
        }
      }
      controller.enqueue(frame)
    },
  })
  void transformer.readable.pipeThrough(tap).pipeTo(transformer.writable).catch(() => {})
})

export {}
