import { createDecoder, createEncoder } from 'libopus-wasm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ALM_OPUS_PACKET_US, ALM_OPUS_RATE, AlmOpusPlayout, createAlmOpusEncoder } from '../../media/almOpus'

const samples = ALM_OPUS_RATE / 50
const channels = 2

async function encodePackets(fec = true) {
  const encoder = fec ? await createAlmOpusEncoder(ALM_OPUS_RATE, channels) : await createEncoder({ channels, bitrate: 96_000 })
  try {
    return Array.from({ length: 12 }, (_, sequence) => {
      const pcm = Float32Array.from({ length: samples * channels }, (_, index) => {
        const time = (sequence * samples + (index >> 1)) / ALM_OPUS_RATE
        return 0.3 * Math.sin(2 * Math.PI * 220 * time) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 0.7 * time)) +
          0.07 * Math.sin(2 * Math.PI * (index % 2 ? 660 : 440) * time)
      })
      return { sequence, timestamp: sequence * ALM_OPUS_PACKET_US, key: true, data: encoder.encodeFloat(pcm) }
    })
  } finally { encoder.free() }
}

async function openPlayout() {
  const decoder = await createDecoder({ channels })
  const output = vi.fn()
  const failed = vi.fn()
  const playout = new AlmOpusPlayout(decoder, timestamp => 108 + timestamp / 1000 - Date.now(), output, failed)
  return { playout, output, failed }
}

describe('ALM Opus loss recovery', () => {
  afterEach(() => vi.useRealTimers())

  it('uses actual Opus FEC for an isolated loss, then decodes the next packet normally', async () => {
    const [first, second, , next] = await encodePackets()
    const reference = await createDecoder({ channels })
    const plc = await createDecoder({ channels })
    const { playout, output, failed } = await openPlayout()
    vi.useFakeTimers({ now: 0 })
    try {
      for (const p of [first, second]) {
        playout.push(p)
        reference.decodeFloat(p.data)
        plc.decodeFloat(p.data)
      }
      playout.push(next)
      expect(output).toHaveBeenCalledTimes(2)
      vi.advanceTimersByTime(148)
      const recovered = reference.decodeFloat(next.data, { decodeFec: true, frameSize: samples })
      expect(recovered).not.toEqual(plc.decodePacketLossFloat(samples))
      expect(output).toHaveBeenNthCalledWith(3, recovered, 40_000, false)
      expect(output).toHaveBeenNthCalledWith(4, reference.decodeFloat(next.data), 60_000, true)
      expect(playout.stats).toEqual({ fecAttempts: 1, plcFrames: 0 })
      expect(failed).not.toHaveBeenCalled()
    } finally { playout.close(); reference.free(); plc.free() }
  })

  it('conceals a sender timestamp gap even when sequences are contiguous', async () => {
    const [first, second, third] = await encodePackets()
    const { playout, output, failed } = await openPlayout()
    vi.useFakeTimers({ now: 0 })
    try {
      playout.push(first)
      playout.push(second)
      // Capture dropped 20 ms of samples: sequence stays contiguous, but
      // the timestamp jumps by two packet durations.
      playout.push({ ...third, timestamp: third.timestamp + ALM_OPUS_PACKET_US })
      expect(output.mock.calls.map(([, timestamp, received]) => [timestamp, received])).toEqual([
        [0, true], [20_000, true], [40_000, false], [60_000, true],
      ])
      expect(playout.stats).toEqual({ fecAttempts: 0, plcFrames: 1 })
      expect(failed).not.toHaveBeenCalled()
    } finally { playout.close() }
  })

  it('uses PLC before FEC in a burst and ignores packets arriving after concealment', async () => {
    const [first, second, missing, late, next] = await encodePackets()
    const { playout, output, failed } = await openPlayout()
    vi.useFakeTimers({ now: 0 })
    try {
      playout.push(first)
      playout.push(second)
      playout.push(next)
      vi.advanceTimersByTime(168)
      playout.push(missing)
      playout.push(late)
      expect(output.mock.calls.map(([, timestamp, received]) => [timestamp, received])).toEqual([
        [0, true], [20_000, true], [40_000, false], [60_000, false], [80_000, true],
      ])
      expect(playout.stats).toEqual({ fecAttempts: 1, plcFrames: 1 })
      expect(failed).not.toHaveBeenCalled()
    } finally { playout.close() }
  })

  it('reorders before the deadline and stops concealing an outage after three packets', async () => {
    const [first, second, third, , , , , resume] = await encodePackets()
    const { playout, output, failed } = await openPlayout()
    vi.useFakeTimers({ now: 0 })
    try {
      playout.push(first)
      playout.push(third)
      vi.advanceTimersByTime(100)
      playout.push(second)
      expect(playout.stats).toEqual({ fecAttempts: 0, plcFrames: 0 })
      vi.advanceTimersByTime(160)
      expect(output).toHaveBeenCalledTimes(6)
      expect(playout.stats).toEqual({ fecAttempts: 0, plcFrames: 3 })
      playout.push(resume)
      expect(output).toHaveBeenNthCalledWith(7, expect.any(Float32Array), resume.timestamp, true)
      expect(failed).not.toHaveBeenCalled()
      playout.close()
      vi.runAllTimers()
      expect(output).toHaveBeenCalledTimes(7)
    } finally { playout.close() }
  })

  it.each([true, false])('respects the next packet deadline after three PLC frames (arrives in time: %s)', async arrives => {
    const [first, , , , fourth, fifth] = await encodePackets()
    const { playout, output, failed } = await openPlayout()
    vi.useFakeTimers({ now: 0 })
    try {
      playout.push(first)
      vi.advanceTimersByTime(170)
      playout.push(fifth)
      expect(output).toHaveBeenCalledTimes(4)
      vi.advanceTimersByTime(arrives ? 17 : 19)
      playout.push(fourth)
      const received = output.mock.calls.filter(([, , real]) => real).map(([, timestamp]) => timestamp)
      expect(received).toEqual(arrives ? [0, 80_000, 100_000] : [0, 100_000])
      expect(playout.stats).toEqual({ fecAttempts: 0, plcFrames: 3 })
      expect(failed).not.toHaveBeenCalled()
    } finally { playout.close() }
  })

  it.each([true, false])('skips expired gaps without discarding a reordered packet that is still due (in time: %s)', async arrives => {
    const [first, , , , , fifth, sixth] = await encodePackets()
    const { playout, output, failed } = await openPlayout()
    vi.useFakeTimers({ now: 0 })
    try {
      playout.push(first)
      vi.advanceTimersByTime(190)
      playout.push(sixth)
      expect(output).toHaveBeenCalledTimes(4)
      vi.advanceTimersByTime(arrives ? 17 : 19)
      playout.push(fifth)
      const received = output.mock.calls.filter(([, , real]) => real).map(([, timestamp]) => timestamp)
      expect(received).toEqual(arrives ? [0, 100_000, 120_000] : [0, 120_000])
      expect(playout.stats).toEqual({ fecAttempts: 0, plcFrames: 3 })
      expect(failed).not.toHaveBeenCalled()
    } finally { playout.close() }
  })

  it('plays PLC when the following packet comes from a legacy encoder without FEC', async () => {
    const [first, , next] = await encodePackets(false)
    const plc = await createDecoder({ channels })
    const { playout, output, failed } = await openPlayout()
    vi.useFakeTimers({ now: 0 })
    try {
      plc.decodeFloat(first.data)
      playout.push(first)
      playout.push(next)
      vi.advanceTimersByTime(128)
      expect(output).toHaveBeenNthCalledWith(2, plc.decodePacketLossFloat(samples), 20_000, false)
      expect(failed).not.toHaveBeenCalled()
    } finally { playout.close(); plc.free() }
  })
})
