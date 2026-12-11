import { expect, it, vi } from 'vitest'
import { AlmAudioSink, AlmAudioSource, planAudioStart } from '../../media/almAudio'
import { AlmCaptureClock, AlmPlayoutClock } from '../../media/almClock'
import * as almOpus from '../../media/almOpus'

it('snaps neighbouring buffers to the exact end of the previous one', () => {
  // Wall-clock targets jitter by fractions of a millisecond; without the
  // snap each boundary overlaps or gaps, which is heard as hiss.
  const first = planAudioStart(10, null, 9.9, 0.02)!
  expect(first).toEqual({ start: 10, offset: 0, end: 10.02 })
  const early = planAudioStart(10.0198, first.end, 9.95, 0.02)!
  expect(early.start).toBe(first.end)
  const late = planAudioStart(10.0403, early.end, 9.97, 0.02)!
  expect(late.start).toBe(early.end)
  expect(late.end).toBeCloseTo(10.06, 10)
})

it('re-anchors after a real timeline jump instead of snapping', () => {
  const plan = planAudioStart(11, 10.02, 10.9, 0.02)!
  expect(plan.start).toBe(11)
})

it('trims a slightly late buffer and drops a mostly late one', () => {
  const trimmed = planAudioStart(10, null, 10.005, 0.02)!
  expect(trimmed.start).toBe(10.005)
  expect(trimmed.offset).toBeCloseTo(0.005, 10)
  expect(trimmed.end).toBeCloseTo(10.02, 10)
  expect(planAudioStart(10, null, 10.015, 0.02)).toBeNull()
})

it.each([44100, 48000])('anchors %s Hz capture before the encoder starts when the track omits sampleRate', async inputRate => {
  const rawTrack = { stop: vi.fn() }
  const resampledTrack = { stop: vi.fn() }
  const track = { getSettings: () => ({}), clone: () => rawTrack } as unknown as MediaStreamTrack
  const frame = (sampleRate: number, timestamp: number) => ({
    sampleRate, numberOfChannels: 2, numberOfFrames: sampleRate / 50, timestamp, duration: 20_000,
    close: vi.fn(), copyTo: (plane: Float32Array) => plane.fill(0.1),
  }) as unknown as AudioData
  const raw = frame(inputRate, 125_000)
  const resampled = frame(48000, 0)
  const needsResampling = inputRate !== 48000
  const stopRawReader = vi.fn()
  const graph = { connect: vi.fn(), close: vi.fn(async () => {}) }

  vi.stubGlobal('MediaStream', class {})
  vi.stubGlobal('MediaStreamTrackProcessor', class {
    readable: ReadableStream<AudioData>
    constructor({ track }: { track: unknown }) {
      this.readable = new ReadableStream({
        start: controller => controller.enqueue(track === rawTrack ? raw : resampled),
        cancel: track === rawTrack ? stopRawReader : undefined,
      })
    }
  })
  const makeContext = vi.fn(function () {
    return {
      createMediaStreamDestination: () => ({ stream: { getAudioTracks: () => [resampledTrack] } }),
      createMediaStreamSource: () => ({ connect: graph.connect }),
      resume: async () => {},
      close: graph.close,
    }
  })
  vi.stubGlobal('AudioContext', makeContext)
  const encoder = await almOpus.createAlmOpusEncoder(48000, 2)
  let nowMs = 1000
  const clock = new AlmCaptureClock(() => nowMs)
  const videoTimestamp = clock.stamp('video', 80_000)
  const createEncoder = vi.spyOn(almOpus, 'createAlmOpusEncoder').mockImplementation(async () => {
    nowMs += 80
    return encoder
  })
  const output = vi.fn()
  const failed = vi.fn()
  const source = new AlmAudioSource(clock, output, failed)
  try {
    await expect(source.start(track)).resolves.toEqual({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2 })
    if (needsResampling) {
      expect(makeContext).toHaveBeenCalledWith({ sampleRate: 48000 })
      expect(stopRawReader).toHaveBeenCalledOnce()
      expect(resampled.close).toHaveBeenCalledOnce()
    } else {
      expect(makeContext).not.toHaveBeenCalled()
    }
    expect(raw.close).toHaveBeenCalledOnce()
    expect(output).toHaveBeenCalledWith(expect.objectContaining({
      timestamp: videoTimestamp - 20_000, duration: 20_000, data: expect.any(Uint8Array),
    }))
    expect(failed).not.toHaveBeenCalled()
  } finally {
    source.close()
    createEncoder.mockRestore()
    vi.unstubAllGlobals()
  }
  expect(rawTrack.stop).toHaveBeenCalledOnce()
  expect(resampledTrack.stop).toHaveBeenCalledTimes(needsResampling ? 1 : 0)
  expect(graph.close).toHaveBeenCalledTimes(needsResampling ? 1 : 0)
})

it('cancels a pending first read when the source is stopped', async () => {
  const stop = vi.fn()
  const cancel = vi.fn()
  const track = { clone: () => ({ stop }) } as unknown as MediaStreamTrack
  vi.stubGlobal('MediaStreamTrackProcessor', class {
    readable = new ReadableStream({ cancel })
  })
  const failed = vi.fn()
  const source = new AlmAudioSource(new AlmCaptureClock(), vi.fn(), failed)
  try {
    const start = source.start(track)
    source.close()
    await expect(start).rejects.toThrow('Live audio capture ended')
    expect(cancel).toHaveBeenCalledOnce()
    expect(stop).toHaveBeenCalledOnce()
    expect(failed).not.toHaveBeenCalled()
  } finally {
    source.close()
    vi.unstubAllGlobals()
  }
})

it('releases the captured frame and encoder when stopped during encoder initialization', async () => {
  const encoder = await almOpus.createAlmOpusEncoder(48000, 2)
  const free = vi.spyOn(encoder, 'free')
  let finishEncoder!: (value: typeof encoder) => void
  const pendingEncoder = new Promise<typeof encoder>(resolve => { finishEncoder = resolve })
  const createEncoder = vi.spyOn(almOpus, 'createAlmOpusEncoder').mockReturnValue(pendingEncoder)
  const frame = { sampleRate: 48000, numberOfChannels: 2, close: vi.fn() }
  const captured = { stop: vi.fn() }
  const track = { clone: () => captured } as unknown as MediaStreamTrack
  vi.stubGlobal('MediaStreamTrackProcessor', class {
    readable = new ReadableStream({ start: controller => controller.enqueue(frame) })
  })
  const output = vi.fn()
  const failed = vi.fn()
  const source = new AlmAudioSource(new AlmCaptureClock(), output, failed)
  const starting = source.start(track)
  try {
    await vi.waitFor(() => expect(createEncoder).toHaveBeenCalledWith(48000, 2))
    source.close()
    expect(frame.close).toHaveBeenCalledOnce()
    expect(captured.stop).toHaveBeenCalledOnce()
    finishEncoder(encoder)
    await expect(starting).rejects.toThrow('ALM audio capture closed')
    expect(free).toHaveBeenCalledOnce()
    expect(output).not.toHaveBeenCalled()
    expect(failed).not.toHaveBeenCalled()
  } finally {
    source.close()
    finishEncoder(encoder)
    await starting.catch(() => {})
    if (free.mock.calls.length === 0) encoder.free()
    createEncoder.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('frees the Opus decoder when the playback context fails to initialize', async () => {
  const decoder = await almOpus.createAlmOpusDecoder(1)
  const free = vi.spyOn(decoder, 'free')
  const createDecoder = vi.spyOn(almOpus, 'createAlmOpusDecoder').mockResolvedValue(decoder)
  const error = new Error('AudioContext unavailable')
  vi.stubGlobal('AudioContext', class {
    constructor() { throw error }
  })
  const clock = new AlmPlayoutClock()
  try {
    const config = { codec: 'opus', sampleRate: 44100, numberOfChannels: 1 }
    await expect(AlmAudioSink.create(config, clock, vi.fn(), vi.fn())).rejects.toBe(error)
    expect(createDecoder).toHaveBeenCalledWith(1)
    expect(free).toHaveBeenCalledOnce()
  } finally {
    if (free.mock.calls.length === 0) decoder.free()
    createDecoder.mockRestore()
    vi.unstubAllGlobals()
    clock.close()
  }
})

it('raises the shared playout lead when output latency pushes startup audio behind currentTime', async () => {
  const started: Array<{ start: number; offset: number }> = []
  let nowMs = 1000
  const clock = new AlmPlayoutClock(() => nowMs, 120)
  // Video establishes the anchor 101 ms ahead of the first arriving audio packet.
  expect(clock.target(1_000_000, 'video')).toBe(1120)

  const perfSpy = vi.spyOn(performance, 'now').mockImplementation(() => nowMs)
  vi.stubGlobal('AudioContext', class {
    state = 'running'
    currentTime = 10
    baseLatency = 0.042
    outputLatency = 0
    createGain() { return { gain: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() } }
    createAnalyser() { return { fftSize: 256, connect: vi.fn(), disconnect: vi.fn() } }
    createBuffer(channels: number, length: number, sampleRate: number) {
      const planes = Array.from({ length: channels }, () => new Float32Array(length))
      return { duration: length / sampleRate, getChannelData: (i: number) => planes[i] }
    }
    createBufferSource() {
      return {
        buffer: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        stop: vi.fn(),
        start: (start: number, offset: number) => { started.push({ start, offset }) },
        onended: null as (() => void) | null,
      }
    }
    async close() {}
  })

  const ready = vi.fn()
  const failed = vi.fn()
  const encoder = await almOpus.createAlmOpusEncoder(48000, 2)
  const sink = await AlmAudioSink.create({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2 }, clock, ready, failed)
  try {
    // 101 ms behind video anchor -> target = now + 19 ms -> when = currentTime - 23 ms (late!)
    const opusPacket = encoder.encodeFloat(new Float32Array(960 * 2))
    sink.decode({ sequence: 0, timestamp: 899_000, duration: 20_000, key: true, media: 'audio', data: opusPacket })
    expect(ready).toHaveBeenCalledOnce()
    expect(sink.played).toBe(true)
    expect(started).toHaveLength(1)
    expect(started[0].start).toBeGreaterThanOrEqual(10)
    expect(clock.describe().playoutLeadMs).toBeGreaterThan(120)
    expect(failed).not.toHaveBeenCalled()
  } finally {
    sink.close()
    encoder.free()
    clock.close()
    perfSpy.mockRestore()
    vi.unstubAllGlobals()
  }
})
