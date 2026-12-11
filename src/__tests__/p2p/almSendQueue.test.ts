import { describe, expect, it, vi } from 'vitest'
import { AlmSendQueue } from '../../p2p/almSendQueue'
import type { AlmFrame } from '../../p2p/almPackets'

const video = (temporalLayer = 0, key = false): AlmFrame => ({
  sequence: 0, timestamp: 0, key, temporalLayer, data: new Uint8Array(1),
})
const audio = (): AlmFrame => ({ ...video(), key: true, media: 'audio' })
const channel = (bufferedAmount = 0) => ({ bufferedAmount, send: vi.fn() })
const packets = (bytes: number) => [new ArrayBuffer(bytes)]

describe('ALM live send queue', () => {
  it('stops accumulating video at about 200 ms of observed delivery and reserves space for audio', () => {
    const queue = new AlmSendQueue(vi.fn())
    const output = channel(190_000)
    expect(queue.send(video(), packets(20_000), output, 8_000_000)).toBe('blocked')
    expect(output.send).not.toHaveBeenCalled()
    expect(queue.send(audio(), packets(500), output, 8_000_000)).toBe('sent')
    expect(output.send).toHaveBeenCalledOnce()
  })

  it('adapts to a slower connection instead of retaining the old two-megabyte backlog', () => {
    const slow = channel(60_000), fast = channel(60_000)
    expect(new AlmSendQueue(vi.fn()).send(video(), packets(10_000), slow, 2_000_000)).toBe('blocked')
    expect(new AlmSendQueue(vi.fn()).send(video(), packets(10_000), fast, 8_000_000)).toBe('sent')
  })

  it('uses the minimum burst budget when recent receipts report no delivery', () => {
    const output = channel(60_000)
    expect(new AlmSendQueue(vi.fn()).send(video(), packets(1000), output, 0)).toBe('blocked')
    expect(output.send).not.toHaveBeenCalled()
  })

  it('keeps bounded startup and idle budgets when throughput is unknown, zero or very low', () => {
    for (const bps of [null, 0, 1000, NaN, Infinity]) {
      const queue = new AlmSendQueue(vi.fn())
      expect(queue.send(video(), packets(1000), channel(), bps)).toBe('sent')
      expect(queue.send(audio(), packets(1000), channel(600_000), bps)).toBe('blocked')
    }
  })

  it('sheds enhancement layers first and keeps their dependents off until a successful keyframe', () => {
    const requestKey = vi.fn(), queue = new AlmSendQueue(requestKey)
    const output = channel(110_000)
    expect(queue.send(video(1), packets(1000), output, 8_000_000)).toBe('blocked')
    expect(queue.send(video(0), packets(1000), output, 8_000_000)).toBe('sent')
    output.bufferedAmount = 0
    expect(queue.send(video(2), packets(1000), output, 8_000_000)).toBe('waiting-key')
    expect(queue.send(video(1), packets(1000), output, 8_000_000)).toBe('waiting-key')
    expect(queue.send(video(0), packets(1000), output, 8_000_000)).toBe('sent')
    expect(requestKey).toHaveBeenCalledOnce()
    expect(queue.send(video(0, true), packets(1000), output, 8_000_000)).toBe('sent')
    expect(queue.send(video(2), packets(1000), output, 8_000_000)).toBe('sent')
  })

  it('does not send broken base-layer dependencies while still delivering audio', () => {
    const queue = new AlmSendQueue(vi.fn()), output = channel(250_000)
    expect(queue.send(video(), packets(1000), output, 8_000_000)).toBe('blocked')
    output.bufferedAmount = 0
    expect(queue.send(video(), packets(1000), output, 8_000_000)).toBe('waiting-key')
    expect(queue.send(audio(), packets(500), output, 8_000_000)).toBe('sent')
    expect(queue.send(video(0, true), packets(1000), output, 8_000_000)).toBe('sent')
    expect(queue.send(video(), packets(1000), output, 8_000_000)).toBe('sent')
  })

  it('allows one large recovery keyframe on a drained queue and probing video behind it', () => {
    const queue = new AlmSendQueue(vi.fn()), output = channel(1000)
    expect(queue.send(video(0, true), packets(350_000), output, 8_000_000)).toBe('sent')
    output.bufferedAmount = 351_000
    expect(queue.send(audio(), packets(500), output, 8_000_000)).toBe('sent')
    // P frames behind the IDR probe the link within the keyframe floor;
    // blocking them here is what collapsed the live to IDR-only (#345/#347).
    expect(queue.send(video(), packets(1000), output, 8_000_000)).toBe('sent')
    output.bufferedAmount = 500_000
    expect(queue.send(video(), packets(1000), output, 8_000_000)).toBe('blocked')
    expect(queue.send(video(0, true), packets(350_000), output, 8_000_000)).toBe('blocked')
    expect(queue.send(audio(), packets(10_000), channel(490_000), 8_000_000)).toBe('blocked')
  })

  it('preserves the full audio reserve with a maximum-sized recovery keyframe', () => {
    const queue = new AlmSendQueue(vi.fn()), output = channel(8 * 1024)
    output.send.mockImplementation(packet => { output.bufferedAmount += packet.byteLength })
    const keyframe = packets(512 * 1024)
    expect(queue.send(video(0, true), keyframe, output, 8_000_000)).toBe('blocked')
    expect(output.send).not.toHaveBeenCalled()

    output.bufferedAmount = 0
    expect(queue.send(video(0, true), keyframe, output, 8_000_000)).toBe('sent')
    expect(queue.send(audio(), packets(500), output, 8_000_000)).toBe('sent')
    expect(queue.send(audio(), packets(8 * 1024 - 500), output, 8_000_000)).toBe('sent')
    expect(queue.send(audio(), packets(1), output, 8_000_000)).toBe('blocked')
  })

  it('retains a hard byte bound even for oversized recovery frames and fast links', () => {
    const queue = new AlmSendQueue(vi.fn()), output = channel()
    expect(queue.send(video(0, true), packets(2 * 1024 * 1024), output, 100_000_000)).toBe('blocked')
    expect(output.send).not.toHaveBeenCalled()
    expect(queue.send(audio(), packets(500), channel(2 * 1024 * 1024), 100_000_000)).toBe('blocked')
  })

  it('admits a keyframe above the recent delivery budget after a quiet desktop', () => {
    const queue = new AlmSendQueue(vi.fn()), output = channel()
    expect(queue.send(video(0, true), packets(96 * 1024), output, 500_000)).toBe('sent')
    expect(output.send).toHaveBeenCalledOnce()
    output.bufferedAmount = 96 * 1024
    expect(queue.send(audio(), packets(500), output, 500_000)).toBe('sent')
    // The delivered sample predates this IDR, so it must not starve the
    // P frames behind it: the budget floor covers keyframe + headroom.
    expect(queue.send(video(), packets(1000), output, 500_000)).toBe('sent')
    output.bufferedAmount = 96 * 1024 + 128 * 1024
    expect(queue.send(video(), packets(1000), output, 500_000)).toBe('blocked')
  })

  it('requests fallback only after three oversized keyframes without recovery', () => {
    const output = channel(), requestKey = vi.fn(), queue = new AlmSendQueue(requestKey)
    const sendKey = (bytes: number) => queue.send(video(0, true), packets(bytes), output, 100_000_000)
    expect(sendKey(600_000)).toBe('blocked')
    expect(sendKey(600_000)).toBe('blocked')
    expect(requestKey).toHaveBeenCalledTimes(2)
    expect(queue.send(video(), packets(1000), output, 100_000_000)).toBe('waiting-key')
    expect(sendKey(96 * 1024)).toBe('sent')
    expect(sendKey(600_000)).toBe('blocked')
    expect(sendKey(600_000)).toBe('blocked')
    expect(sendKey(600_000)).toBe('oversized-key')
    expect(output.send).toHaveBeenCalledOnce()
  })

  it('handles a partial send failure without sending dependent video afterwards', () => {
    const requestKey = vi.fn(), queue = new AlmSendQueue(requestKey), output = channel()
    output.send.mockImplementationOnce(() => {}).mockImplementationOnce(() => { throw new Error('send failed') })
    expect(queue.send(video(), [new ArrayBuffer(50), new ArrayBuffer(50)], output, 8_000_000)).toBe('blocked')
    expect(queue.send(video(), packets(100), output, 8_000_000)).toBe('waiting-key')
    expect(requestKey).toHaveBeenCalledOnce()
  })

  it('does not let an audio send failure invalidate video dependencies', () => {
    const requestKey = vi.fn(), queue = new AlmSendQueue(requestKey), output = channel()
    output.send.mockImplementationOnce(() => { throw new Error('send failed') })
    expect(queue.send(audio(), packets(100), output, 8_000_000)).toBe('blocked')
    expect(queue.send(video(), packets(100), output, 8_000_000)).toBe('sent')
    expect(requestKey).not.toHaveBeenCalled()
  })

  // Regression (#345/#347, v1.1.298 field test): 1080p60 native source
  // (IDR ~140 KB every second, P ~16 KB) over a link slower than the 8 Mbps
  // source collapsed to exactly 1 FPS / 1.11 Mbps at the receiver and never
  // recovered, even after a transient stall on a fast link. The admission
  // budget was 200 ms of *delivered* throughput; once a frame blocked, the
  // rest of the GOP was suppressed, delivered throughput fell to IDR-only,
  // and the shrunken budget (32 KiB floor) then blocked every P frame behind
  // each recovery IDR forever — a self-fulfilling measurement.
  it('does not collapse to IDR-only when the link is slower than the source', () => {
    const simulate = (capacityBps: (second: number) => number, seconds = 12) => {
      const queue = new AlmSendQueue(vi.fn())
      const output = channel()
      output.send.mockImplementation(packet => { output.bufferedAmount += packet.byteLength })
      let deliveredBps: number | null = null
      let receivedWindow = 0
      const fpsPerWindow: number[] = []
      let sentWindow = 0
      for (let frame = 0; frame < seconds * 60; frame++) {
        const second = frame / 60
        output.bufferedAmount = Math.max(0, output.bufferedAmount - capacityBps(second) / 8 / 60)
        const key = frame % 60 === 0
        const bytes = key ? 140_000 : 16_000
        if (queue.send(video(0, key), packets(bytes), output, deliveredBps) === 'sent') {
          receivedWindow += bytes
          sentWindow++
        }
        if ((frame + 1) % 120 === 0) {
          deliveredBps = receivedWindow * 8 / 2
          receivedWindow = 0
          fpsPerWindow.push(sentWindow / 2)
          sentWindow = 0
        }
      }
      return fpsPerWindow
    }
    // Sustained 6 Mbps link, 8.67 Mbps source: degrade, do not collapse to 1.
    const slow = simulate(() => 6_000_000)
    expect(slow[slow.length - 1]).toBeGreaterThan(20)
    // Transient 1.5 s stall on a 20 Mbps link: recover to full frame rate.
    const transient = simulate(second => second >= 3 && second < 4.5 ? 0 : 20_000_000)
    expect(transient[transient.length - 1]).toBe(60)
  })

  it('scales keyframe headroom with delivered throughput so a slow edge does not queue over a second of video', () => {
    const queue = new AlmSendQueue(vi.fn()), output = channel()
    output.send.mockImplementation(packet => { output.bufferedAmount += packet.byteLength })
    // Establish a ~140 KB keyframe, then report ~1.7 Mbps delivery.
    expect(queue.send(video(0, true), packets(140_000), output, 8_000_000)).toBe('sent')
    output.bufferedAmount = 140_000
    // Probing P frames still fit (no IDR-only collapse)...
    expect(queue.send(video(), packets(16_000), output, 1_700_000)).toBe('sent')
    // ...but the budget no longer admits the old fixed 128 KiB headroom,
    // which was >1 s of queued video ahead of the audio on this edge.
    output.bufferedAmount = 140_000 + 64 * 1024
    expect(queue.send(video(), packets(16_000), output, 1_700_000)).toBe('blocked')
    // On a fast edge the full headroom is preserved.
    const fast = new AlmSendQueue(vi.fn()), fastOut = channel()
    fastOut.send.mockImplementation(packet => { fastOut.bufferedAmount += packet.byteLength })
    expect(fast.send(video(0, true), packets(140_000), fastOut, 8_000_000)).toBe('sent')
    fastOut.bufferedAmount = 140_000 + 64 * 1024
    expect(fast.send(video(), packets(16_000), fastOut, 8_000_000)).toBe('sent')
  })

  it('requests recovery if packetization rejects a video frame instead of sending its dependents', () => {
    const requestKey = vi.fn(), queue = new AlmSendQueue(requestKey), output = channel()
    expect(queue.send(video(), [], output, 8_000_000)).toBe('blocked')
    expect(queue.send(video(), packets(100), output, 8_000_000)).toBe('waiting-key')
    expect(requestKey).toHaveBeenCalledOnce()
  })
})
