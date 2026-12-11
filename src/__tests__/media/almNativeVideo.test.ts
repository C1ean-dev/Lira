import { describe, expect, it, vi } from 'vitest'
import { AlmCaptureClock } from '../../media/almClock'
import { AlmNativeVideoSource } from '../../media/almNativeVideo'
import type { GStreamerEncodedCapture, GStreamerEncodedFrame } from '../../media/gstreamerEncodedVideo'

const track = { getSettings: () => ({ width: 640, height: 480 }) } as MediaStreamTrack

function setup() {
  let receive: (frame: GStreamerEncodedFrame) => void = () => {}
  const unsubscribe = vi.fn()
  const capture: GStreamerEncodedCapture = {
    subscribe(listener) { receive = listener; return unsubscribe },
    requestKey: vi.fn(),
  }
  const output = vi.fn()
  const failed = vi.fn()
  const source = new AlmNativeVideoSource(capture, output, failed, new AlmCaptureClock(() => 10))
  return { source, capture, output, failed, unsubscribe, push: (frame: GStreamerEncodedFrame) => receive(frame) }
}

const annexBKey = (level = 31) => new Uint8Array([
  0, 0, 0, 1, 0x67, 0x42, 0xc0, level, 0x80,
  0, 0, 1, 0x68, 0x11,
  0, 0, 0, 1, 0x65, 0x80,
]).buffer
const delta = new Uint8Array([0, 0, 1, 0x41, 0x80]).buffer

describe('native H.264 ALM source', () => {
  it('advertises the actual profile, preserves the encoded bytes and unwraps RTP timestamps', async () => {
    const { source, capture, output, push, unsubscribe } = setup()
    const ready = source.start(track)
    push({ data: delta, key: false, rtpTimestamp: 0xfffff000 })
    push({ data: delta, key: true, rtpTimestamp: 0xfffff010 })
    expect(output).not.toHaveBeenCalled()
    expect(capture.requestKey).toHaveBeenCalledOnce()
    const data = annexBKey()
    push({ data, key: true, rtpTimestamp: 0xffffff00 })
    expect(await ready).toMatchObject({ codec: 'avc1.42c01f', codedWidth: 640, codedHeight: 480, temporalLayers: 1 })
    push({ data: delta, key: false, rtpTimestamp: 0x00000ab8 })
    push({ data: delta, key: false, rtpTimestamp: 0x00000000 })
    expect(output).toHaveBeenCalledTimes(2)
    expect(output.mock.calls[0][0]).toMatchObject({ sequence: 0, timestamp: 10_000, key: true })
    expect(output.mock.calls[0][0].data.buffer).toBe(data)
    expect(output.mock.calls[1][0]).toMatchObject({ sequence: 1, timestamp: 43_333, key: false })
    source.close()
    expect(unsubscribe).toHaveBeenCalledOnce()
  })

  it('aborts a pending start and signals profile changes to the ALM coordinator', async () => {
    const canceled = setup()
    const pending = canceled.source.start(track)
    canceled.source.close()
    await expect(pending).rejects.toThrow(/compatible H.264/)
    const live = setup()
    const ready = live.source.start(track)
    live.push({ data: annexBKey(), key: true, rtpTimestamp: 1 })
    await ready
    live.push({ data: annexBKey(32), key: true, rtpTimestamp: 3001 })
    expect(live.failed).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('profile changed') }))
    expect(live.output).toHaveBeenCalledOnce()
    live.source.close()
  })

  it('ignores non-VCL SPS/PPS delta packets so a following IDR with the same RTP timestamp is not dropped', async () => {
    const { source, output, push } = setup()
    const ready = source.start(track)
    push({ data: annexBKey(), key: true, rtpTimestamp: 1000 })
    await ready
    push({ data: delta, key: false, rtpTimestamp: 2500 })
    // GStreamer/rtph264pay can emit standalone SPS+PPS marked as delta with the same RTP timestamp as the IDR.
    const spsPpsOnly = new Uint8Array([0, 0, 0, 1, 0x67, 0x42, 0xc0, 31, 0x80, 0, 0, 1, 0x68, 0x11]).buffer
    push({ data: spsPpsOnly, key: false, rtpTimestamp: 4000 })
    push({ data: annexBKey(), key: true, rtpTimestamp: 4000 })
    expect(output).toHaveBeenCalledTimes(3)
    expect(output.mock.calls[2][0]).toMatchObject({ sequence: 2, key: true })
    source.close()
  })
})
