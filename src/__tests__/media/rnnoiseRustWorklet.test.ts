import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import { buildRnnoiseRustWorkletSource, getRnnoiseRustWasmBytes } from '../../media/rnnoiseRustAssets'

const QUANTUM = 128
const FRAME = 480
const SAMPLE_RATE = 48000
const LATENCY = 448
const SETTLED = 1024

const g = globalThis as any
const clock = { time: 0 }
let ProcessorClass: any
let nextPort: any

type FrameFn = (input: Float32Array, output: Float32Array, frameIndex: number) => number

function fakeRustWasmModule(processFrame: FrameFn) {
  const memory = new WebAssembly.Memory({ initial: 2 })
  let nextPtr = 64
  const calls = { frames: 0, destroyed: [] as number[], freed: [] as number[] }
  const instance = {
    exports: {
      memory,
      rnnoise_frame_size: () => FRAME,
      rnnoise_create: () => 16,
      rnnoise_destroy: (ptr: number) => calls.destroyed.push(ptr),
      rnnoise_reset: () => {},
      rnnoise_processing_delay: () => 0,
      rnnoise_alloc_frame: () => {
        const ptr = nextPtr
        nextPtr += FRAME * 4
        return ptr
      },
      rnnoise_free_frame: (ptr: number) => calls.freed.push(ptr),
      rnnoise_process_frame: (_state: number, outPtr: number, inPtr: number) => {
        const heap = new Float32Array(memory.buffer)
        const input = heap.subarray(inPtr / 4, inPtr / 4 + FRAME)
        const output = heap.subarray(outPtr / 4, outPtr / 4 + FRAME)
        return processFrame(input, output, calls.frames++)
      },
    },
  }
  return { instance, calls }
}

const identity: FrameFn = (input, output) => {
  output.set(input)
  return 0.5
}
const silence: FrameFn = (_input, output) => {
  output.fill(0)
  return 0
}

async function createProcessor(wasmBytes: Uint8Array = getRnnoiseRustWasmBytes()) {
  const messages: any[] = []
  const port = { onmessage: null as any, postMessage: (m: any) => messages.push(m) }
  nextPort = port
  const proc = new ProcessorClass({ processorOptions: { wasmBytes } })
  return {
    proc,
    messages,
    send: (data: unknown) => port.onmessage({ data }),
    ofType: (type: string) => messages.filter((m) => m.type === type),
  }
}

async function createMockReadyProcessor(processFrame: FrameFn) {
  const { instance, calls } = fakeRustWasmModule(processFrame)
  const spy = vi.spyOn(WebAssembly, 'instantiate').mockResolvedValue({
    module: {} as WebAssembly.Module,
    instance: instance as unknown as WebAssembly.Instance,
  })
  try {
    const created = await createProcessor()
    await vi.waitFor(() => {
      if (!created.messages.some((m) => m.type === 'ready')) {
        throw new Error(`worklet not ready: ${JSON.stringify(created.messages)}`)
      }
    })
    return { ...created, calls }
  } finally {
    spy.mockRestore()
  }
}

async function createRealReadyProcessor() {
  const created = await createProcessor()
  await vi.waitFor(() => {
    if (!created.messages.some((m) => m.type === 'ready')) {
      throw new Error(`worklet not ready: ${JSON.stringify(created.messages)}`)
    }
  })
  return created
}

function render(proc: any, input: Float32Array): Float32Array {
  const out = new Float32Array(input.length)
  for (let offset = 0; offset < input.length; offset += QUANTUM) {
    const quantumOut = new Float32Array(QUANTUM)
    proc.process([[input.subarray(offset, offset + QUANTUM)]], [[quantumOut]])
    out.set(quantumOut, offset)
    clock.time += QUANTUM / SAMPLE_RATE
  }
  return out
}

const constant = (samples: number, value: number) => new Float32Array(samples).fill(value)

function pattern(samples: number): Float32Array {
  const x = new Float32Array(samples)
  for (let n = 0; n < samples; n++) x[n] = (((n * 7919) % 2001) - 1000) / 1024
  return x
}

function rms(samples: Float32Array): number {
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  return Math.sqrt(sum / samples.length)
}

function whiteNoise(samples: number, amplitude: number, seed = 1234): Float32Array {
  let state = seed >>> 0
  const out = new Float32Array(samples)
  for (let i = 0; i < samples; i++) {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    out[i] = ((((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1) * amplitude
  }
  return out
}

function fanNoise(samples: number, amplitude: number): Float32Array {
  const white = whiteNoise(samples, 1)
  const out = new Float32Array(samples)
  let lowPassed = 0
  for (let i = 0; i < samples; i++) {
    lowPassed = lowPassed * 0.995 + white[i] * 0.05
    out[i] = lowPassed * amplitude * 3
  }
  return out
}

beforeAll(() => {
  g.AudioWorkletProcessor = class {
    port: any
    constructor() {
      this.port = nextPort
    }
  }
  g.registerProcessor = (_name: string, cls: any) => {
    ProcessorClass = cls
  }
  g.sampleRate = SAMPLE_RATE
  Object.defineProperty(g, 'currentTime', { configurable: true, get: () => clock.time })
  new Function(buildRnnoiseRustWorkletSource('rnnoise-rust-worklet-under-test').join(''))()
})

afterAll(() => {
  for (const name of ['AudioWorkletProcessor', 'registerProcessor', 'sampleRate', 'currentTime']) {
    delete g[name]
  }
})

beforeEach(() => {
  clock.time = 0
  g.sampleRate = SAMPLE_RATE
})

describe('RNNoise Rust worklet', () => {
  it('registers the processor under the requested name', () => {
    const source = buildRnnoiseRustWorkletSource('rnnoise-rust-worklet-v42').join('')
    expect(source).toContain(`registerProcessor('rnnoise-rust-worklet-v42'`)
    expect(source).not.toContain(`registerProcessor('rnnoise-rust-worklet'`)
    expect(typeof ProcessorClass).toBe('function')
  })

  describe('framing 128-sample quanta into 480-sample frames', () => {
    it('delays the signal by a fixed 448 samples and never drops or repeats one', async () => {
      const { proc } = await createMockReadyProcessor(identity)
      const input = pattern(QUANTUM * 1000)

      const output = render(proc, input)

      let mismatches = 0
      for (let n = SETTLED; n < output.length; n++) {
        if (output[n] !== input[n - LATENCY]) mismatches++
      }
      expect(mismatches).toBe(0)
    })

    it('lets nothing raw through once the denoised path has taken over', async () => {
      const { proc } = await createMockReadyProcessor(silence)

      const output = render(proc, constant(QUANTUM * 400, 0.5))

      const leaked = output.subarray(SETTLED).filter((sample) => sample !== 0)
      expect(leaked.length).toBe(0)
    })

    it('feeds the network exact 480-sample frames, in order', async () => {
      const seen: number[] = []
      const { proc } = await createMockReadyProcessor((input, output) => {
        for (let i = 0; i < input.length; i++) seen.push(input[i])
        output.set(input)
        return 0
      })
      const input = pattern(QUANTUM * 150)

      render(proc, input)

      expect(seen.length).toBe(Math.floor((QUANTUM * 150) / FRAME) * FRAME)
      const expected = Array.from(input.subarray(0, seen.length), (v) => v * 32768)
      expect(seen).toEqual(expected)
    })
  })

  describe('sample scale and clamping', () => {
    it('hands the network 16-bit PCM scale and saturates instead of wrapping', async () => {
      const seen: number[] = []
      const { proc } = await createMockReadyProcessor((input, output) => {
        seen.push(input[0])
        output.fill(0)
        return 0
      })

      render(proc, constant(QUANTUM * 15, 0.5))
      expect(new Set(seen)).toEqual(new Set([16384]))

      seen.length = 0
      render(proc, constant(QUANTUM * 30, 1.5))
      expect(seen[seen.length - 1]).toBe(32767)

      seen.length = 0
      render(proc, constant(QUANTUM * 30, -1.5))
      expect(seen[seen.length - 1]).toBe(-32768)
    })

    it('brings the network output back to [-1, 1]', async () => {
      let level = 16384
      const { proc } = await createMockReadyProcessor((_input, output) => {
        output.fill(level)
        return 0
      })

      const half = render(proc, constant(QUANTUM * 30, 0.1))
      expect(half[half.length - 1]).toBe(0.5)

      level = 40000
      const loud = render(proc, constant(QUANTUM * 30, 0.1))
      expect(loud[loud.length - 1]).toBe(1)

      level = -40000
      const negative = render(proc, constant(QUANTUM * 30, 0.1))
      expect(negative[negative.length - 1]).toBe(-1)
    })
  })

  describe('voice activity and metrics reports', () => {
    it('averages VAD every 5 frames and emits metrics every 500 frames', async () => {
      const { proc, ofType } = await createMockReadyProcessor((input, output, frame) => {
        output.set(input)
        return frame % 10 < 5 ? 0.2 : 0.8
      })

      render(proc, pattern(FRAME * 1000))

      const reports = ofType('vad').map((m) => m.probability)
      expect(reports).toHaveLength(200)
      expect(reports[0]).toBeCloseTo(0.2, 6)
      expect(reports[1]).toBeCloseTo(0.8, 6)

      const metrics = ofType('metrics')
      expect(metrics.map((m) => m.processedFrames)).toEqual([500, 1000])
      expect(metrics[0].inputRms).toBeGreaterThan(0)
      expect(metrics[0].attenuationDb).toBeCloseTo(0, 6)
    })
  })

  describe('bypass crossfade and safe failures', () => {
    it('crossfades to raw over 240 samples and passes through in bypass', async () => {
      const { proc, send } = await createMockReadyProcessor(silence)
      render(proc, constant(QUANTUM * 40, 0.5))

      send({ type: 'bypass', enabled: true })
      const ramp = render(proc, constant(QUANTUM * 4, 0.5))
      for (let k = 0; k < 240; k++) {
        expect(ramp[k]).toBeCloseTo((0.5 * (k + 1)) / 240, 5)
      }

      const input = pattern(QUANTUM * 20)
      expect(Array.from(render(proc, input))).toEqual(Array.from(input))
    })

    it('reports sustained render overruns and passes audio through at non-48kHz', async () => {
      let elapsedMs = 0
      const now = vi.spyOn(Date, 'now').mockImplementation(() => elapsedMs)
      try {
        const { proc, ofType } = await createMockReadyProcessor((input, output) => {
          elapsedMs += 6
          output.set(input)
          return 0.9
        })
        render(proc, constant(QUANTUM * 1000, 0.1))
        expect(ofType('error')).toEqual([
          expect.objectContaining({
            fatal: true,
            message: expect.stringContaining('real-time'),
          }),
        ])
      } finally {
        now.mockRestore()
      }

      vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { proc } = await createMockReadyProcessor(silence)
      g.sampleRate = 44100
      const input = pattern(QUANTUM * 20)
      expect(Array.from(render(proc, input))).toEqual(Array.from(input))
      vi.restoreAllMocks()
    })

    it('frees Rust state and frame buffers on destroy', async () => {
      const { proc, send, calls } = await createMockReadyProcessor(silence)
      render(proc, constant(QUANTUM * 20, 0.5))

      send({ type: 'destroy' })

      expect(calls.destroyed).toEqual([16])
      expect(calls.freed).toHaveLength(2)
      const input = pattern(QUANTUM * 10)
      expect(Array.from(render(proc, input))).toEqual(Array.from(input))
    })

    it('cancels a pending WASM startup when destroyed', async () => {
      const { instance } = fakeRustWasmModule(identity)
      const createState = vi.spyOn(instance.exports, 'rnnoise_create')
      let complete!: (result: WebAssembly.WebAssemblyInstantiatedSource) => void
      const starting = new Promise<WebAssembly.WebAssemblyInstantiatedSource>((resolve) => {
        complete = resolve
      })
      const instantiate = vi.spyOn(WebAssembly, 'instantiate').mockReturnValue(starting)
      try {
        const { send, messages } = await createProcessor()
        send({ type: 'destroy' })
        complete({ module: {} as WebAssembly.Module, instance: instance as unknown as WebAssembly.Instance })
        await starting
        expect(createState).not.toHaveBeenCalled()
        expect(messages).toEqual([])
      } finally {
        instantiate.mockRestore()
      }
    })

    it('cleans up partial allocation before reporting startup failure', async () => {
      const { instance, calls } = fakeRustWasmModule(identity)
      vi.spyOn(instance.exports, 'rnnoise_alloc_frame').mockReturnValueOnce(64).mockReturnValueOnce(0)
      const instantiate = vi.spyOn(WebAssembly, 'instantiate').mockResolvedValue({
        module: {} as WebAssembly.Module,
        instance: instance as unknown as WebAssembly.Instance,
      })
      try {
        const { proc, ofType } = await createProcessor()
        await vi.waitFor(() => expect(ofType('error')).toHaveLength(1))
        expect(ofType('ready')).toEqual([])
        expect(calls.destroyed).toEqual([16])
        expect(calls.freed).toEqual([64])
        const input = pattern(QUANTUM * 8)
        expect(render(proc, input)).toEqual(input)
      } finally {
        instantiate.mockRestore()
      }
    })

    it('reports invalid WASM audio and falls back to finite input', async () => {
      const { proc, ofType } = await createMockReadyProcessor((_input, output) => {
        output.fill(NaN)
        return 0
      })
      const input = pattern(QUANTUM * 12)
      expect(render(proc, input)).toEqual(input)
      expect(ofType('error')).toEqual([expect.objectContaining({ fatal: true })])
    })
  })

  describe('shipped Rust WASM binary', () => {
    it('clears reallocated PCM frames before exposing them to callers', async () => {
      const { instance } = await WebAssembly.instantiate(getRnnoiseRustWasmBytes() as BufferSource)
      const wasm = instance.exports as unknown as {
        memory: WebAssembly.Memory
        rnnoise_alloc_frame(): number
        rnnoise_free_frame(ptr: number): void
      }
      const original = wasm.rnnoise_alloc_frame()
      expect(original).toBeGreaterThan(0)
      new Float32Array(wasm.memory.buffer, original, FRAME).fill(1234)
      wasm.rnnoise_free_frame(original)
      const reused = wasm.rnnoise_alloc_frame()
      try {
        expect(reused).toBeGreaterThan(0)
        expect(new Float32Array(wasm.memory.buffer, reused, FRAME).every((value) => value === 0)).toBe(true)
      } finally {
        wasm.rnnoise_free_frame(reused)
      }
    })

    it('has valid WASM magic, zero imports, and expected C-ABI exports', () => {
      const bytes = getRnnoiseRustWasmBytes()
      expect(Array.from(bytes.subarray(0, 4))).toEqual([0x00, 0x61, 0x73, 0x6d])

      const mod = new WebAssembly.Module(bytes as BufferSource)
      expect(WebAssembly.Module.imports(mod)).toEqual([])
      const exports = new Map(WebAssembly.Module.exports(mod).map((e) => [e.name, e.kind]))
      expect(exports.get('memory')).toBe('memory')
      expect(exports.get('rnnoise_frame_size')).toBe('function')
      expect(exports.get('rnnoise_create')).toBe('function')
      expect(exports.get('rnnoise_destroy')).toBe('function')
      expect(exports.get('rnnoise_reset')).toBe('function')
      expect(exports.get('rnnoise_processing_delay')).toBe('function')
      expect(exports.get('rnnoise_process_frame')).toBe('function')
      expect(exports.get('rnnoise_alloc_frame')).toBe('function')
      expect(exports.get('rnnoise_free_frame')).toBe('function')
    })

    it('delays a transient by 1408 samples through the real engine and worklet', async () => {
      const { proc } = await createRealReadyProcessor()
      const input = new Float32Array(QUANTUM * 120)
      const transient = FRAME * 20 + 173
      input[transient] = 0.8
      const output = render(proc, input)
      const peakIndex = output.reduce(
        (peak, sample, i) => Math.abs(sample) > Math.abs(output[peak]) ? i : peak,
        0
      )
      expect(peakIndex - transient).toBe(1408)
    })

    it('resumes into silence after bypassing an active real engine', async () => {
      const { proc, send } = await createRealReadyProcessor()
      const signal = Float32Array.from({ length: QUANTUM * 100 }, (_, i) => 0.3 * Math.sin(i * 0.036))
      render(proc, signal)
      send({ type: 'bypass', enabled: true })
      render(proc, signal.subarray(0, QUANTUM * 2))
      const gap = new Float32Array(QUANTUM * 20)
      expect(render(proc, gap).every((sample) => sample === 0)).toBe(true)
      send({ type: 'bypass', enabled: false })
      expect(render(proc, gap).every((sample) => sample === 0)).toBe(true)
    })

    it('replaces invalid input with silence in both wet and dry output', async () => {
      const { proc, send, ofType } = await createRealReadyProcessor()
      const input = pattern(QUANTUM * 60)
      input[0] = Infinity
      input[QUANTUM * 10] = NaN
      expect(render(proc, input).every(Number.isFinite)).toBe(true)
      expect(ofType('error')).toEqual([])
      send({ type: 'bypass', enabled: true })
      render(proc, new Float32Array(QUANTUM * 4))
      const dry = constant(QUANTUM, 0.25)
      dry[3] = -Infinity
      const expected = dry.slice()
      expected[3] = 0
      expect(render(proc, dry)).toEqual(expected)
    })

    it('loads with no fetch, attenuates steady fan noise, and passes through in bypass', async () => {
      const { proc, messages, ofType, send } = await createRealReadyProcessor()
      expect(messages).toEqual([{ type: 'ready' }])

      const input = fanNoise(SAMPLE_RATE * 3, 0.1)
      const output = render(proc, input)

      const tailIn = input.subarray(SAMPLE_RATE * 2)
      const tailOut = output.subarray(SAMPLE_RATE * 2)
      const attenuationDb = 20 * Math.log10(rms(tailOut) / rms(tailIn))
      expect(attenuationDb).toBeLessThan(-15)

      const vad = ofType('vad').map((m) => m.probability)
      const lateVad = vad.slice(Math.floor(vad.length / 2))
      const meanVad = lateVad.reduce((a, b) => a + b, 0) / lateVad.length
      expect(meanVad).toBeLessThan(0.2)

      send({ type: 'bypass', enabled: true })
      render(proc, whiteNoise(QUANTUM * 10, 0.1))
      const raw = whiteNoise(QUANTUM * 50, 0.1, 99)
      expect(Array.from(render(proc, raw))).toEqual(Array.from(raw))
    })

    it('attenuates flat white noise strongly (> 30 dB) like RNNoise 0.2', async () => {
      const { proc, ofType } = await createRealReadyProcessor()

      const input = whiteNoise(SAMPLE_RATE * 3, 0.08)
      const output = render(proc, input)

      const tailIn = input.subarray(SAMPLE_RATE * 2)
      const tailOut = output.subarray(SAMPLE_RATE * 2)
      const attenuationDb = 20 * Math.log10(rms(tailOut) / rms(tailIn))
      expect(attenuationDb).toBeLessThan(-30)

      const vad = ofType('vad').map((m) => m.probability)
      const lateVad = vad.slice(Math.floor(vad.length / 2))
      const meanVad = lateVad.reduce((a, b) => a + b, 0) / lateVad.length
      expect(meanVad).toBeLessThan(0.1)
    })
  })
})
