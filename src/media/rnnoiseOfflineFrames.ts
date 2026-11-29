export const RNNOISE_FRAME_SIZE = 480

const PCM_SCALE = 32768
const PCM_MIN = -32768
const PCM_MAX = 32767

interface RnnoiseFrameProcessor {
  getHeap(): Float32Array
  processFrame(): number
  inputBase: number
  outputBase: number
  delaySamples: number
}

export function processRnnoiseOfflineFrames(input: Float32Array, processor: RnnoiseFrameProcessor) {
  const output = new Float32Array(input.length)
  const frameCount = Math.ceil(input.length / RNNOISE_FRAME_SIZE)
  const frameVads = new Float32Array(frameCount)
  const delayFrames = processor.delaySamples / RNNOISE_FRAME_SIZE
  if (!Number.isInteger(delayFrames) || delayFrames < 0) {
    throw new Error('RNNoise offline delay must be a whole number of frames')
  }

  // Feed silence past the last frame to drain the analysis and synthesis delay.
  for (let frame = 0; frame < frameCount + delayFrames; frame++) {
    const inputOffset = frame * RNNOISE_FRAME_SIZE
    const inputCount = Math.max(0, Math.min(RNNOISE_FRAME_SIZE, input.length - inputOffset))
    const inputHeap = processor.getHeap()
    for (let i = 0; i < RNNOISE_FRAME_SIZE; i++) {
      const sample = i < inputCount ? input[inputOffset + i] : 0
      const pcm = Number.isFinite(sample) ? sample * PCM_SCALE : 0
      inputHeap[processor.inputBase + i] = Math.max(PCM_MIN, Math.min(PCM_MAX, pcm))
    }

    const vad = processor.processFrame()
    if (frame < frameCount) {
      frameVads[frame] = Number.isFinite(vad) ? Math.max(0, Math.min(1, vad)) : 0
    }
    if (frame < delayFrames) continue

    const outputOffset = (frame - delayFrames) * RNNOISE_FRAME_SIZE
    const outputCount = Math.min(RNNOISE_FRAME_SIZE, input.length - outputOffset)
    const outputHeap = processor.getHeap()
    for (let i = 0; i < outputCount; i++) {
      const sample = outputHeap[processor.outputBase + i] / PCM_SCALE
      if (!Number.isFinite(sample)) throw new Error('RNNoise offline produced non-finite audio')
      output[outputOffset + i] = Math.max(-1, Math.min(1, sample))
    }
  }
  return { output, frameVads }
}
