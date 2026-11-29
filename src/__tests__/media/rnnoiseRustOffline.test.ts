import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { denoiseRustSamples, denoiseRustSamplesWithVad } from '../../media/rnnoiseRustOffline'
import { denoiseSamplesWithVad } from '../../media/rnnoiseOffline'
import { processAudioBufferOffline } from '../../media/audioBufferUtils'

const SAMPLE_RATE = 48000

function rms(samples: Float32Array): number {
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  return Math.sqrt(sum / samples.length)
}

const toDb = (ratio: number) => 20 * Math.log10(ratio)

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
  let lowPassed = 0
  const out = new Float32Array(samples)
  for (let i = 0; i < samples; i++) {
    lowPassed = lowPassed * 0.995 + white[i] * 0.05
    out[i] = lowPassed * amplitude * 3
  }
  return out
}

function voicedSpeechWithNoise(samples: number): Float32Array {
  const noise = fanNoise(samples, 0.04)
  const hiss = whiteNoise(samples, 0.015, 5678)
  const out = new Float32Array(samples)
  const f0 = 140
  for (let i = 0; i < samples; i++) {
    const t = i / SAMPLE_RATE
    const env = Math.max(0, Math.sin(2 * Math.PI * 3 * t)) * 0.16
    const voice =
      env *
      (0.45 * Math.sin(2 * Math.PI * f0 * t) +
        0.25 * Math.sin(2 * Math.PI * f0 * 2 * t) +
        0.15 * Math.sin(2 * Math.PI * f0 * 3 * t) +
        0.08 * Math.sin(2 * Math.PI * f0 * 4 * t) +
        0.04 * Math.sin(2 * Math.PI * f0 * 6 * t) +
        0.03 * Math.sin(2 * Math.PI * f0 * 8 * t))
    out[i] = Math.max(-1, Math.min(1, voice + noise[i] + hiss[i]))
  }
  return out
}

function pearsonCorrelation(a: Float32Array, b: Float32Array): number {
  let meanA = 0
  let meanB = 0
  const n = a.length
  for (let i = 0; i < n; i++) {
    meanA += a[i]
    meanB += b[i]
  }
  meanA /= n
  meanB /= n
  let num = 0
  let denA = 0
  let denB = 0
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA
    const db = b[i] - meanB
    num += da * db
    denA += da * da
    denB += db * db
  }
  return num / Math.sqrt(Math.max(1e-20, denA * denB))
}

function normalizedRmsDiff(ref: Float32Array, candidate: Float32Array): number {
  let diffSq = 0
  for (let i = 0; i < ref.length; i++) {
    const d = ref[i] - candidate[i]
    diffSq += d * d
  }
  const diffRms = Math.sqrt(diffSq / ref.length)
  return diffRms / Math.max(rms(ref), 1e-6)
}

describe('RNNoise Rust offline (calibration preview)', () => {
  describe('denoiseRustSamples', () => {
    it('runs a recording through the Rust network and attenuates steady noise', async () => {
      const input = fanNoise(SAMPLE_RATE * 3, 0.1)

      const { output, frameVads } = await denoiseRustSamplesWithVad(input)

      const tailIn = input.subarray(SAMPLE_RATE * 2)
      const tailOut = output.subarray(SAMPLE_RATE * 2)
      expect(toDb(rms(tailOut) / rms(tailIn))).toBeLessThan(-15)
      expect(frameVads.length).toBe(Math.ceil(input.length / 480))
      expect(frameVads.every((v) => v >= 0 && v <= 1)).toBe(true)
    })

    it('attenuates flat white hiss strongly like RNNoise 0.2 (> 30 dB)', async () => {
      const input = whiteNoise(SAMPLE_RATE * 3, 0.08)

      const { output, frameVads } = await denoiseRustSamplesWithVad(input)

      const tailIn = input.subarray(SAMPLE_RATE * 2)
      const tailOut = output.subarray(SAMPLE_RATE * 2)
      expect(toDb(rms(tailOut) / rms(tailIn))).toBeLessThan(-30)

      const tailFrameStart = Math.floor((SAMPLE_RATE * 2) / 480)
      const tailVads = frameVads.subarray(tailFrameStart)
      const meanTailVad = tailVads.reduce((a, b) => a + b, 0) / tailVads.length
      expect(meanTailVad).toBeLessThan(0.1)
    })

    it('matches @jitsi/rnnoise-wasm (RNNoise 0.2 C) numerically on fan noise and voiced speech', async () => {
      for (const signal of [voicedSpeechWithNoise(SAMPLE_RATE * 2), fanNoise(SAMPLE_RATE * 2, 0.1)]) {
        const cRes = await denoiseSamplesWithVad(signal)
        const rustRes = await denoiseRustSamplesWithVad(signal)

        expect(rustRes.output.length).toBe(cRes.output.length)
        expect(rustRes.frameVads.length).toBe(cRes.frameVads.length)

        const cTail = cRes.output.subarray(480)
        const rustTail = rustRes.output.subarray(480)
        expect(pearsonCorrelation(cTail, rustTail)).toBeGreaterThan(0.9995)
        expect(normalizedRmsDiff(cTail, rustTail)).toBeLessThan(0.01)

        let vadDiffSum = 0
        for (let i = 0; i < cRes.frameVads.length; i++) {
          vadDiffSum += Math.abs(cRes.frameVads[i] - rustRes.frameVads[i])
        }
        const meanVadDiff = vadDiffSum / cRes.frameVads.length
        expect(meanVadDiff).toBeLessThan(0.01)
      }
    })

    it('never compiles or instantiates the binary synchronously', async () => {
      vi.resetModules()
      const fresh = await import('../../media/rnnoiseRustOffline')
      const RealModule = WebAssembly.Module
      const RealInstance = WebAssembly.Instance
      let syncCompiles = 0
      let syncInstantiations = 0
      WebAssembly.Module = new Proxy(RealModule, {
        construct(target, args) {
          syncCompiles++
          return Reflect.construct(target, args)
        },
      })
      WebAssembly.Instance = new Proxy(RealInstance, {
        construct(target, args) {
          syncInstantiations++
          return Reflect.construct(target, args)
        },
      })
      try {
        const output = await fresh.denoiseRustSamples(fanNoise(SAMPLE_RATE, 0.1))
        expect(output.length).toBe(SAMPLE_RATE)
      } finally {
        WebAssembly.Module = RealModule
        WebAssembly.Instance = RealInstance
      }

      expect(syncCompiles).toBe(0)
      expect(syncInstantiations).toBe(0)
    })

    it('preserves length on non-frame boundaries without mutating input', async () => {
      const input = fanNoise(SAMPLE_RATE + 123, 0.1)
      const before = Float32Array.from(input)

      const output = await denoiseRustSamples(input)

      expect(output.length).toBe(input.length)
      expect(output).not.toBe(input)
      expect(Array.from(input)).toEqual(Array.from(before))
      expect(output.every((sample) => sample >= -1 && sample <= 1)).toBe(true)
    })

    it.each([480 * 30, 480 * 30 + 123, 355])(
      'keeps an aligned late transient in a preview of %i samples',
      async (length) => {
        const recording = new Float32Array(length)
        const transient = length - 171
        recording[transient] = 0.8
        for (const denoise of [denoiseRustSamplesWithVad, denoiseSamplesWithVad]) {
          const { output, frameVads } = await denoise(recording)
          const peak = output.reduce((iMax, value, i) => Math.abs(value) > Math.abs(output[iMax]) ? i : iMax, 0)
          expect(output.length).toBe(length)
          expect(frameVads.length).toBe(Math.ceil(length / 480))
          expect(peak).toBe(transient)
          expect(Math.abs(output[peak])).toBeGreaterThan(0.01)
        }
      }
    )

    it('treats non-finite samples as zeros', async () => {
      const input = voicedSpeechWithNoise(SAMPLE_RATE / 4)
      const clean = input.slice()
      clean.fill(0, 960, 963)
      input[960] = NaN
      input[961] = Infinity
      input[962] = -Infinity
      expect(await denoiseRustSamplesWithVad(input)).toEqual(await denoiseRustSamplesWithVad(clean))
    })

    it('returns empty output for empty input and is deterministic across runs', async () => {
      expect((await denoiseRustSamples(new Float32Array(0))).length).toBe(0)

      const input = fanNoise(SAMPLE_RATE, 0.1)
      const first = await denoiseRustSamples(input)
      const second = await denoiseRustSamples(input)
      expect(Array.from(second)).toEqual(Array.from(first))
    })
  })

  describe('processAudioBufferOffline with rnnoise-rust', () => {
    const param = () => ({ setValueAtTime: vi.fn() })
    const node = (extra: Record<string, unknown> = {}) => ({ connect: vi.fn(), ...extra })
    const fakeBuffer = (data: Float32Array, sampleRate: number) => ({
      sampleRate,
      length: data.length,
      numberOfChannels: 1,
      getChannelData: () => data,
    })

    class FakeOfflineAudioContext {
      destination = {}
      private source: any = null
      constructor(
        _channels: number,
        public length: number,
        public sampleRate: number
      ) {}
      createBufferSource() {
        this.source = node({ buffer: null, start: vi.fn() })
        return this.source
      }
      createBiquadFilter() {
        return node({ type: '', frequency: param(), Q: param(), gain: param() })
      }
      async startRendering() {
        return fakeBuffer(Float32Array.from(this.source.buffer.getChannelData(0)), this.sampleRate)
      }
    }

    beforeEach(() => {
      ;(globalThis as any).window = globalThis
      ;(globalThis as any).OfflineAudioContext = FakeOfflineAudioContext
    })

    afterEach(() => {
      delete (globalThis as any).OfflineAudioContext
      delete (globalThis as any).window
    })

    it('processes the recording with the real Rust network', async () => {
      const recording = fanNoise(SAMPLE_RATE * 3, 0.1)
      const raw = fakeBuffer(recording, SAMPLE_RATE) as unknown as AudioBuffer

      const processed = await processAudioBufferOffline(raw, 'rnnoise-rust', 0)
      const out = processed.getChannelData(0)
      const attenuation = toDb(
        rms(out.subarray(SAMPLE_RATE * 2)) / rms(recording.subarray(SAMPLE_RATE * 2))
      )
      expect(attenuation).toBeLessThan(-15)
    })
  })
})
