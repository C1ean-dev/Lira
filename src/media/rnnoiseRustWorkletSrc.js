const FRAME_SIZE = 480
const PCM_SCALE = 32768
const PCM_MIN = -32768
const PCM_MAX = 32767
const BYPASS_RAMP_SAMPLES = 240
const FIFO_DELAY_SAMPLES = 448
const VAD_REPORT_FRAMES = 5
const METRICS_REPORT_FRAMES = 500
const MAX_FAILED_QUANTA = 50
const RENDER_WARMUP_FRAMES = 20
const RENDER_WINDOW_FRAMES = 100
const MAX_SLOW_FRAMES = 20

class RnnoiseRustWorkletProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super()
    const wasmBytes =
      options && options.processorOptions && options.processorOptions.wasmBytes
    this.wasmBytes = wasmBytes || null
    this.destroyed = false
    this.exports = null
    this.statePtr = 0
    this.inputPtr = 0
    this.outputPtr = 0
    this.bypass = false
    this.bypassMix = 1
    this.primed = false
    this.engineDelay = 0
    this.warmupSamples = 0
    this.inBuf = new Float32Array(FRAME_SIZE * 2)
    this.frameIn = this.inBuf.subarray(0, FRAME_SIZE)
    this.inLen = 0
    this.outBuf = new Float32Array(FRAME_SIZE * 2)
    this.outLen = 0
    this.frameTmp = new Float32Array(FRAME_SIZE)
    this.vadAccum = 0
    this.vadFrames = 0
    this.sampleRateWarned = false
    this.failedQuanta = 0
    this.failed = false
    this.processedFrames = 0
    this.inputEnergy = 0
    this.outputEnergy = 0
    this.metricFrames = 0
    this.renderFrames = 0
    this.slowFrames = 0

    this.port.onmessage = (e) => {
      const data = e.data
      if (!data) return
      if (data.type === 'bypass') {
        this.bypass = !!data.enabled
      } else if (data.type === 'destroy') {
        this._destroy()
      }
    }

    this._init()
  }

  _destroy() {
    this.destroyed = true
    this.wasmBytes = null
    this._releaseWasm()
  }

  _releaseWasm() {
    const exports = this.exports
    if (exports) {
      for (const [ptr, release] of [
        [this.statePtr, exports.rnnoise_destroy],
        [this.inputPtr, exports.rnnoise_free_frame],
        [this.outputPtr, exports.rnnoise_free_frame],
      ]) {
        if (!ptr) continue
        try {
          release(ptr)
        } catch (err) {
          console.warn('[rnnoise-rust-worklet] destroy failed:', err)
        }
      }
    }
    this.statePtr = 0
    this.inputPtr = 0
    this.outputPtr = 0
    this.exports = null
    this._resetFifos()
  }

  async _init() {
    try {
      if (!this.wasmBytes) {
        throw new Error('WASM bytes were not provided via processorOptions')
      }
      const instantiated = await WebAssembly.instantiate(this.wasmBytes, {})
      if (this.destroyed) return
      const exports = (instantiated && instantiated.instance ? instantiated.instance : instantiated).exports
      if (
        !exports ||
        !exports.memory ||
        typeof exports.rnnoise_create !== 'function' ||
        typeof exports.rnnoise_destroy !== 'function' ||
        typeof exports.rnnoise_reset !== 'function' ||
        typeof exports.rnnoise_processing_delay !== 'function' ||
        typeof exports.rnnoise_process_frame !== 'function' ||
        typeof exports.rnnoise_alloc_frame !== 'function' ||
        typeof exports.rnnoise_free_frame !== 'function'
      ) {
        throw new Error('RNNoise Rust WASM exports missing')
      }
      this.engineDelay = exports.rnnoise_processing_delay()
      this.warmupSamples = this.engineDelay
      this.exports = exports
      this.statePtr = exports.rnnoise_create()
      if (!this.statePtr) throw new Error('rnnoise_create returned 0')
      this.inputPtr = exports.rnnoise_alloc_frame()
      this.outputPtr = exports.rnnoise_alloc_frame()
      if (!this.inputPtr || !this.outputPtr) throw new Error('WASM frame allocation failed')
      this.port.postMessage({ type: 'ready' })
    } catch (err) {
      if (this.destroyed) return
      this._releaseWasm()
      this.port.postMessage({
        type: 'error',
        message: (err && err.message) || String(err),
      })
    } finally {
      this.wasmBytes = null
    }
  }

  _emitMetrics() {
    if (this.metricFrames < METRICS_REPORT_FRAMES) return
    const inputRms = Math.sqrt(this.inputEnergy / (this.metricFrames * FRAME_SIZE))
    const outputRms = Math.sqrt(this.outputEnergy / (this.metricFrames * FRAME_SIZE))
    this.port.postMessage({
      type: 'metrics',
      processedFrames: this.processedFrames,
      inputRms,
      outputRms,
      attenuationDb:
        outputRms > 0 && inputRms > 0
          ? 20 * Math.log10(outputRms / inputRms)
          : 0,
    })
    this.inputEnergy = 0
    this.outputEnergy = 0
    this.metricFrames = 0
  }

  _processFrame(inputFrame, outputFrame, quantumMs) {
    const startedAt = Date.now()
    let heap = new Float32Array(this.exports.memory.buffer)
    const inBase = this.inputPtr >>> 2
    let inputEnergy = 0
    for (let i = 0; i < FRAME_SIZE; i++) {
      const value = inputFrame[i]
      const sample = Number.isFinite(value) ? value : 0
      heap[inBase + i] = Math.max(PCM_MIN, Math.min(PCM_MAX, sample * PCM_SCALE))
      inputEnergy += sample * sample
    }
    const vadBits = this.exports.rnnoise_process_frame(
      this.statePtr,
      this.outputPtr,
      this.inputPtr
    )
    heap = new Float32Array(this.exports.memory.buffer)
    const outBase = this.outputPtr >>> 2
    let outputEnergy = 0
    for (let i = 0; i < FRAME_SIZE; i++) {
      const normalized = heap[outBase + i] / PCM_SCALE
      if (!Number.isFinite(normalized)) {
        this._fail('RNNoise Rust produced non-finite audio')
        return false
      }
      const sample = Math.max(-1, Math.min(1, normalized))
      outputFrame[i] = sample
      outputEnergy += sample * sample
    }
    const probability = Number(vadBits)
    this.vadAccum += Math.max(0, Math.min(1, Number.isFinite(probability) ? probability : 0))
    this.vadFrames++
    this.processedFrames++
    this.inputEnergy += inputEnergy
    this.outputEnergy += outputEnergy
    this.metricFrames++
    this._emitMetrics()
    if (this.vadFrames >= VAD_REPORT_FRAMES) {
      this.port.postMessage({
        type: 'vad',
        probability: this.vadAccum / this.vadFrames,
      })
      this.vadAccum = 0
      this.vadFrames = 0
    }

    if (this.processedFrames > RENDER_WARMUP_FRAMES) {
      this.renderFrames++
      if (Date.now() - startedAt > quantumMs * 1.5) this.slowFrames++
      if (this.renderFrames >= RENDER_WINDOW_FRAMES) {
        if (this.slowFrames >= MAX_SLOW_FRAMES) {
          this._fail('RNNoise Rust exceeded the real-time audio processing budget')
        }
        this.renderFrames = 0
        this.slowFrames = 0
      }
    }
    return !this.failed
  }

  _recordFailure(err) {
    this.failedQuanta++
    if (this.failedQuanta >= MAX_FAILED_QUANTA) {
      this._fail('processing keeps failing: ' + ((err && err.message) || String(err)))
    }
  }

  _fail(message) {
    if (this.failed) return
    this.failed = true
    this.port.postMessage({ type: 'error', fatal: true, message })
  }

  _resetFifos() {
    this.inLen = 0
    this.outLen = 0
    this.primed = false
    this.warmupSamples = this.engineDelay
  }

  _copyDry(input, output) {
    for (let i = 0; i < input.length; i++) {
      const sample = input[i]
      output[i] = Number.isFinite(sample) ? sample : 0
    }
  }

  process(inputs, outputs) {
    const input = inputs[0] && inputs[0][0]
    const output = outputs[0] && outputs[0][0]
    if (!input || !output) return true

    if (!this.exports || !this.statePtr || this.failed) {
      this._copyDry(input, output)
      return true
    }

    if (sampleRate !== 48000) {
      if (!this.sampleRateWarned) {
        console.warn(
          '[rnnoise-rust-worklet] expected 48kHz, got',
          sampleRate,
          '— passing through'
        )
        this.sampleRateWarned = true
      }
      this._copyDry(input, output)
      return true
    }

    if (this.bypass && this.bypassMix === 1) {
      if (this.inLen || this.outLen || this.primed) {
        this._resetFifos()
        this.exports.rnnoise_reset(this.statePtr)
        this.vadAccum = 0
        this.vadFrames = 0
        this.port.postMessage({ type: 'vad', probability: 0 })
      }
      this._copyDry(input, output)
      return true
    }

    try {
      if (this.inLen + input.length > this.inBuf.length) {
        const drop = this.inLen + input.length - this.inBuf.length
        this.inBuf.copyWithin(0, drop, this.inLen)
        this.inLen -= drop
      }
      this.inBuf.set(input, this.inLen)
      this.inLen += input.length

      while (this.inLen >= FRAME_SIZE) {
        if (this.outLen + FRAME_SIZE > this.outBuf.length) break
        if (!this._processFrame(this.frameIn, this.frameTmp, (input.length * 1000) / sampleRate)) {
          this._copyDry(input, output)
          return true
        }
        this.outBuf.set(this.frameTmp, this.outLen)
        this.outLen += FRAME_SIZE
        this.inBuf.copyWithin(0, FRAME_SIZE, this.inLen)
        this.inLen -= FRAME_SIZE
      }
    } catch (err) {
      this._recordFailure(err)
      this._copyDry(input, output)
      return true
    }
    this.failedQuanta = 0

    if (!this.primed) {
      const surplus = this.inLen + this.outLen - (FIFO_DELAY_SAMPLES + input.length)
      if (surplus >= 0) {
        const drop = Math.min(surplus, this.outLen)
        this.outBuf.copyWithin(0, drop, this.outLen)
        this.outLen -= drop
        this.warmupSamples = Math.max(0, this.warmupSamples - drop)
        this.primed = true
      }
    }
    const step = 1 / BYPASS_RAMP_SAMPLES
    let mix = this.bypassMix
    const wet = this.primed ? Math.min(this.outLen, input.length) : 0
    for (let i = 0; i < input.length; i++) {
      const mixTarget = this.bypass || i >= wet || i < this.warmupSamples ? 1 : 0
      if (mix < mixTarget) mix = Math.min(mixTarget, mix + step)
      else if (mix > mixTarget) mix = Math.max(mixTarget, mix - step)
      const raw = input[i]
      const dry = Number.isFinite(raw) ? raw : 0
      const wetSample = i < wet ? this.outBuf[i] : dry
      output[i] = dry * mix + wetSample * (1 - mix)
    }
    this.bypassMix = mix
    if (wet > 0) {
      this.warmupSamples = Math.max(0, this.warmupSamples - wet)
      this.outBuf.copyWithin(0, wet, this.outLen)
      this.outLen -= wet
    }

    return true
  }
}

try {
  registerProcessor('rnnoise-rust-worklet', RnnoiseRustWorkletProcessor)
} catch (regErr) {
  console.error('[rnnoise-rust-worklet] registerProcessor failed:', regErr)
  throw regErr
}
