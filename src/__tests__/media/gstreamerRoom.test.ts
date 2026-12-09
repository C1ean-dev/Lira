import { describe, expect, it, vi } from 'vitest'
import { GStreamerRoom } from '../../p2p/gstreamerRoom'
import type { GStreamerSignal } from '../../media/gstreamerProtocol'

const session = 'a87cdfd3-1d62-447c-a155-50348760fe30'

describe('GStreamer room routing', () => {
  it('limits capture sessions to authorized viewers and restores RTP on departure', async () => {
    const send = vi.fn()
    const rtp = vi.fn()
    const signal = vi.fn(async (_signal: GStreamerSignal) => true)
    const capture = { activate: vi.fn(), signal }
    const room = new GStreamerRoom({
      send, rtp, eligible: id => id === 'viewer', watching: () => false,
      stream: vi.fn(), rtc: {},
    })
    room.setCapture(capture)
    await room.receive('intruder', { kind: 'watch', session })
    expect(signal).not.toHaveBeenCalled()
    await room.receive('viewer', { kind: 'watch', session })
    await room.receive('intruder', { kind: 'ready', session })
    expect(signal).toHaveBeenCalledExactlyOnceWith({ kind: 'watch', session })
    expect(rtp).not.toHaveBeenCalled()
    await room.receive('viewer', { kind: 'ready', session })
    expect(rtp).toHaveBeenCalledWith('viewer', true)
    room.peerLeft('viewer')
    expect(signal).toHaveBeenLastCalledWith({ kind: 'end', session })
    expect(rtp).toHaveBeenLastCalledWith('viewer', false)
    room.close()
  })

  it('keeps the ordinary path available when native session startup fails', async () => {
    const send = vi.fn()
    const rtp = vi.fn()
    const room = new GStreamerRoom({ send, rtp, eligible: () => true, watching: () => false, stream: vi.fn(), rtc: {} })
    room.setCapture({ activate: vi.fn(), signal: vi.fn(async () => false) })
    await room.receive('viewer', { kind: 'watch', session })
    expect(send).toHaveBeenCalledWith('viewer', { kind: 'end', session })
    expect(rtp).not.toHaveBeenCalled()
    room.close()
  })

  it('closes native delivery only for a viewer on ALM and accepts a new direct request after fallback', async () => {
    const send = vi.fn()
    const rtp = vi.fn()
    const signal = vi.fn(async (_signal: GStreamerSignal) => true)
    const room = new GStreamerRoom({ send, rtp, eligible: () => true, watching: () => false, stream: vi.fn(), rtc: {} })
    room.setCapture({ activate: vi.fn(), signal })
    const other = 'b87cdfd3-1d62-447c-a155-50348760fe30'
    await room.receive('viewer', { kind: 'watch', session })
    await room.receive('viewer', { kind: 'ready', session })
    await room.receive('other', { kind: 'watch', session: other })
    await room.receive('other', { kind: 'ready', session: other })
    room.setAlmViewer('viewer', true)
    expect(signal).toHaveBeenLastCalledWith({ kind: 'end', session })
    expect(rtp).toHaveBeenLastCalledWith('viewer', false)
    await room.receive('viewer', { kind: 'watch', session })
    expect(signal).toHaveBeenCalledTimes(3)
    expect(room.isSendingVideo('other')).toBe(true)
    room.setAlmViewer('viewer', false)
    await room.receive('viewer', { kind: 'watch', session })
    expect(signal).toHaveBeenLastCalledWith({ kind: 'watch', session })
    room.close()
  })

  it('stops renewing native delivery once ALM plays and requests it again after fallback', () => {
    const send = vi.fn()
    const room = new GStreamerRoom({ send, rtp: vi.fn(), eligible: () => false, watching: () => true, stream: vi.fn(), rtc: {} })
    room.watch('presenter', true)
    const previous = send.mock.calls[0][1].session
    room.setAlmPlayback('presenter', true)
    expect(send).toHaveBeenLastCalledWith('presenter', { kind: 'end', session: previous })
    room.watch('presenter', true)
    expect(send).toHaveBeenCalledTimes(2)
    room.setAlmPlayback('presenter', false)
    expect(send.mock.calls[2][1].kind).toBe('watch')
    expect(send.mock.calls[2][1].session).not.toBe(previous)
    room.close()
  })

  it('retries the same fallback subscription when the first watch precedes the ALM signal', async () => {
    vi.useFakeTimers()
    const signal = vi.fn(async (_signal: GStreamerSignal) => true)
    const presenter = new GStreamerRoom({ send: vi.fn(), rtp: vi.fn(), eligible: () => true, watching: () => false, stream: vi.fn(), rtc: {} })
    const send = vi.fn((_peer: string, request: GStreamerSignal) => { void presenter.receive('viewer', request) })
    const viewer = new GStreamerRoom({ send, rtp: vi.fn(), eligible: () => false, watching: () => true, stream: vi.fn(), rtc: {} })
    try {
      presenter.setCapture({ activate: vi.fn(), signal })
      presenter.setAlmViewer('viewer', true)
      viewer.setAlmPlayback('presenter', true)
      viewer.setAlmPlayback('presenter', false)
      expect(signal).not.toHaveBeenCalled()
      presenter.setAlmViewer('viewer', false)
      await vi.advanceTimersByTimeAsync(1_000)
      expect(signal).toHaveBeenCalledExactlyOnceWith(send.mock.calls[0][1])
      expect(send.mock.calls[1][1]).toEqual(send.mock.calls[0][1])
    } finally {
      viewer.close()
      presenter.close()
      vi.useRealTimers()
    }
  })

  it('requests a fresh native session immediately when the presenter switches sources', async () => {
    const send = vi.fn()
    const viewer = new GStreamerRoom({ send, rtp: vi.fn(), eligible: () => false, watching: () => true, stream: vi.fn(), rtc: {} })
    viewer.watch('presenter', true)
    const previous = send.mock.calls[0][1].session
    const presenter = new GStreamerRoom({
      send: (_id, signal) => { void viewer.receive('presenter', signal) },
      rtp: vi.fn(), eligible: () => true, watching: () => false, stream: vi.fn(), rtc: {},
    })
    const first = { activate: vi.fn(), signal: vi.fn(async () => true) }
    const second = { activate: vi.fn(), signal: vi.fn(async () => true) }
    presenter.setCapture(first)
    await presenter.receive('viewer', { kind: 'watch', session: previous })
    presenter.setCapture(second)
    expect(first.signal).toHaveBeenLastCalledWith({ kind: 'end', session: previous })
    expect(send).toHaveBeenCalledTimes(2)
    const next = send.mock.calls[1][1]
    expect(next).toMatchObject({ kind: 'watch' })
    expect(next.session).not.toBe(previous)
    await presenter.receive('viewer', next)
    expect(second.signal).toHaveBeenCalledWith(next)
    presenter.close()
    viewer.close()
  })
})
