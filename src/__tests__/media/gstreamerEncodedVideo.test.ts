import { afterEach, expect, it, vi } from 'vitest'
import { GStreamerEncodedVideo, type GStreamerEncodedVideoCommand, type GStreamerEncodedVideoMessage } from '../../media/gstreamerEncodedVideo'
import { diagLog } from '../../utils/diagnosticLogger'

vi.mock('../../utils/diagnosticLogger', () => ({ diagLog: vi.fn() }))

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

it('continues to pass preview frames when the side copy for ALM throws', async () => {
  let transform!: (event: unknown) => void
  const scope = {
    onmessage: null as ((event: { data: GStreamerEncodedVideoCommand }) => void) | null,
    addEventListener: (_type: string, listener: typeof transform) => { transform = listener },
    postMessage: vi.fn((message: GStreamerEncodedVideoMessage) => {
      if ('data' in message) throw new Error('copy failed')
    }),
  }
  vi.stubGlobal('self', scope)
  await import('../../media/gstreamerEncodedVideo.worker')
  scope.onmessage!({ data: 'start' })
  const frame = () => ({ data: new ArrayBuffer(4), type: 'key', getMetadata: () => ({ rtpTimestamp: 1 }) })
  const frames = [frame(), frame()]
  const received: ReturnType<typeof frame>[] = []
  await new Promise<void>((resolve, reject) => {
    transform({ transformer: {
      readable: new ReadableStream({ start(controller) { frames.forEach(item => controller.enqueue(item)); controller.close() } }),
      writable: new WritableStream({ write: item => { received.push(item) }, close: resolve, abort: reject }),
    } })
  })
  expect(received).toEqual(frames)
  expect(scope.postMessage).toHaveBeenCalledTimes(2)
  expect(scope.postMessage).toHaveBeenLastCalledWith({ error: 'Error: copy failed', previewFailed: false })
})

it('reports a failed preview transform installation and terminates the worker', () => {
  const terminate = vi.fn()
  vi.stubGlobal('Worker', class { terminate = terminate })
  vi.stubGlobal('RTCRtpScriptTransform', class {})
  const receiver = { set transform(_value: unknown) { throw new Error('installation failed') } }
  const encoded = new GStreamerEncodedVideo(receiver as unknown as RTCRtpReceiver)
  expect(encoded.available).toBe(false)
  expect(terminate).toHaveBeenCalledOnce()
  expect(diagLog).toHaveBeenCalledWith('screenshare', 'alm-native-preview-init-failed', { error: 'Error: installation failed' })
})

it('disables ALM while keeping the preview transform until capture closes', () => {
  let worker!: FakeWorker
  class FakeWorker {
    onmessage?: (event: { data: GStreamerEncodedVideoMessage }) => void
    postMessage = vi.fn()
    terminate = vi.fn()
    constructor() { worker = this }
  }
  vi.stubGlobal('Worker', FakeWorker)
  vi.stubGlobal('RTCRtpScriptTransform', class {})
  const receiver = { transform: null }
  const encoded = new GStreamerEncodedVideo(receiver as unknown as RTCRtpReceiver)
  const installed = receiver.transform
  const failed = vi.fn()
  encoded.subscribe(vi.fn(), failed)
  worker.onmessage!({ data: { error: 'copy failed', previewFailed: false } })
  expect(failed).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message: 'copy failed' }))
  expect(encoded.available).toBe(false)
  expect(receiver.transform).toBe(installed)
  expect(worker.terminate).not.toHaveBeenCalled()
  encoded.close()
  expect(receiver.transform).toBe(null)
  expect(worker.terminate).toHaveBeenCalledOnce()
})

it('copies encoded frame bytes before enqueuing the frame back into the WebRTC pipeline', async () => {
  let transform!: (event: unknown) => void
  const order: string[] = []
  const scope = {
    onmessage: null as ((event: { data: GStreamerEncodedVideoCommand }) => void) | null,
    addEventListener: (_type: string, listener: typeof transform) => { transform = listener },
    postMessage: vi.fn((message: GStreamerEncodedVideoMessage) => {
      if ('data' in message) order.push('postMessage')
    }),
  }
  vi.stubGlobal('self', scope)
  await import('../../media/gstreamerEncodedVideo.worker')
  scope.onmessage!({ data: 'start' })
  const frame = {
    data: new Uint8Array([1, 2, 3, 4]).buffer,
    type: 'key',
    getMetadata: () => ({ rtpTimestamp: 42 }),
  }
  await new Promise<void>((resolve, reject) => {
    transform({
      transformer: {
        readable: new ReadableStream({ start(controller) { controller.enqueue(frame); controller.close() } }),
        writable: new WritableStream({ write() { order.push('writable') }, close: resolve, abort: reject }),
      },
    })
  })
  expect(order).toEqual(['postMessage', 'writable'])
})
