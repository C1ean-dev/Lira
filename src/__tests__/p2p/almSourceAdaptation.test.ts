import { describe, expect, it, vi } from 'vitest'
import { AlmSourceAdapter, nativeSourceBitrate } from '../../p2p/almSourceAdaptation'
import { AlmSendQueue } from '../../p2p/almSendQueue'
import type { AlmFrame } from '../../p2p/almPackets'

describe('ALM source bitrate adaptation', () => {
  it('mirrors the native pipeline bitrate table', () => {
    expect(nativeSourceBitrate(1080, 60)).toBe(8_000_000)
    expect(nativeSourceBitrate(1080, 30)).toBe(5_000_000)
    expect(nativeSourceBitrate(720, 60)).toBe(5_000_000)
    expect(nativeSourceBitrate(480, 30)).toBe(2_500_000)
  })

  it('switches the native CBR source to the adaptive encoder only under sustained starvation', () => {
    const adapter = new AlmSourceAdapter(8_000_000, 8_000_000, false)
    // Transient stall / quiet desktop: no switch.
    expect(adapter.observe(1_700_000, 4)).toBeNull()
    expect(adapter.observe(7_900_000, 0)).toBeNull()
    expect(adapter.observe(300_000, 0)).toBeNull()
    // Sustained ~1.7 Mbps delivery with blocked frames (v1.1.299 field test).
    expect(adapter.observe(1_660_000, 6)).toBeNull()
    expect(adapter.observe(1_700_000, 5)).toBeNull()
    expect(adapter.observe(1_660_000, 6)).toEqual({ type: 'switch-to-adaptive', bitrate: 1_494_000 })
    expect(adapter.isAdaptive).toBe(true)
  })

  it('backs off when blocked and probes up slowly without exceeding the cap', () => {
    const adapter = new AlmSourceAdapter(8_000_000, 1_500_000, true)
    expect(adapter.observe(1_000_000, 3)).toEqual({ type: 'bitrate', bitrate: 920_000 })
    // Delivery keeping up: probe after two healthy samples, +30% steps.
    expect(adapter.observe(920_000, 0)).toBeNull()
    expect(adapter.observe(920_000, 0)).toEqual({ type: 'bitrate', bitrate: 1_196_000 })
    // A source below the link must not ratchet down on delivered alone.
    expect(adapter.observe(500_000, 0)).toBeNull()
    expect(adapter.bitrate).toBe(1_196_000)
  })

  // Regression (#345/#347, v1.1.299 field test): 1080p60 native CBR into a
  // ~2 Mbps edge parked at 26.9 FPS / 1.66 Mbps with a freeze per GOP,
  // because one blocked P frame suppresses the rest of the single-layer
  // GOP. With source adaptation the encoder fits the link and the frame
  // rate recovers instead of freezing once per second.
  it('recovers full frame rate on a slow link instead of freezing per GOP', () => {
    const simulate = (capacityBps: number, adapt: boolean, seconds = 40) => {
      const queue = new AlmSendQueue(vi.fn())
      const adapter = new AlmSourceAdapter(8_000_000, 8_000_000, false)
      let buffered = 0
      let deliveredBps: number | null = null
      let receivedWindow = 0, sentWindow = 0, blockedWindow = 0
      const windows: Array<{ fps: number; mbps: number }> = []
      const frame = (key: boolean): AlmFrame => ({
        sequence: 0, timestamp: 0, key, temporalLayer: 0, data: new Uint8Array(1),
      })
      for (let index = 0; index < seconds * 60; index++) {
        buffered = Math.max(0, buffered - capacityBps / 8 / 60)
        const bitrate = adapter.bitrate
        const idr = Math.round(bitrate / 8 * 0.14)
        const key = index % 60 === 0
        const bytes = key ? idr : Math.max(1000, Math.round((bitrate / 8 - idr) / 59))
        const result = queue.send(frame(key), [new ArrayBuffer(bytes)],
          { bufferedAmount: buffered, send: () => { buffered += bytes } }, deliveredBps)
        if (result === 'sent') { receivedWindow += bytes; sentWindow++ }
        else if (result === 'blocked') blockedWindow++
        if ((index + 1) % 120 === 0) {
          deliveredBps = receivedWindow * 8 / 2
          windows.push({ fps: sentWindow / 2, mbps: deliveredBps / 1e6 })
          if (adapt) adapter.observe(deliveredBps, blockedWindow)
          receivedWindow = 0; sentWindow = 0; blockedWindow = 0
        }
      }
      return windows
    }
    const stuck = simulate(2_000_000, false)
    expect(stuck[stuck.length - 1].fps).toBeLessThan(20)
    const adapted = simulate(2_000_000, true)
    expect(adapted[adapted.length - 1].fps).toBe(60)
    expect(adapted[adapted.length - 1].mbps).toBeGreaterThan(1)
    expect(adapted[adapted.length - 1].mbps).toBeLessThanOrEqual(2.1)
    // A fast link never leaves the native encoder.
    const fast = simulate(12_000_000, true)
    expect(fast[fast.length - 1].fps).toBe(60)
    expect(fast[fast.length - 1].mbps).toBeCloseTo(8, 1)
  })
})
