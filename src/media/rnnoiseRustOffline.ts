import { getRnnoiseRustWasmBytes } from './rnnoiseRustAssets'
import { processRnnoiseOfflineFrames } from './rnnoiseOfflineFrames'

interface RnnoiseRustExports {
  memory: WebAssembly.Memory
  rnnoise_create(): number
  rnnoise_destroy(state: number): void
  rnnoise_processing_delay(): number
  rnnoise_process_frame(state: number, output: number, input: number): number
  rnnoise_alloc_frame(): number
  rnnoise_free_frame(ptr: number): void
}

let modulePromise: Promise<WebAssembly.Module> | null = null

function loadCompiledModule(): Promise<WebAssembly.Module> {
  if (!modulePromise) {
    modulePromise = WebAssembly.compile(getRnnoiseRustWasmBytes() as BufferSource).catch((err) => {
      modulePromise = null
      throw err
    })
  }
  return modulePromise
}

export async function denoiseRustSamplesWithVad(
  input: Float32Array
): Promise<{ output: Float32Array; frameVads: Float32Array }> {
  if (input.length === 0) return { output: new Float32Array(0), frameVads: new Float32Array(0) }

  const compiled = await loadCompiledModule()
  const instance = await WebAssembly.instantiate(compiled, {})
  const exports = instance.exports as unknown as RnnoiseRustExports

  const state = exports.rnnoise_create()
  let inputPtr = 0
  let outputPtr = 0
  try {
    inputPtr = exports.rnnoise_alloc_frame()
    outputPtr = exports.rnnoise_alloc_frame()
    if (!state || !inputPtr || !outputPtr) {
      throw new Error('RNNoise Rust allocation failed')
    }
    return processRnnoiseOfflineFrames(input, {
      getHeap: () => new Float32Array(exports.memory.buffer),
      processFrame: () => exports.rnnoise_process_frame(state, outputPtr, inputPtr),
      inputBase: inputPtr >>> 2,
      outputBase: outputPtr >>> 2,
      delaySamples: exports.rnnoise_processing_delay(),
    })
  } finally {
    if (state) exports.rnnoise_destroy(state)
    if (inputPtr) exports.rnnoise_free_frame(inputPtr)
    if (outputPtr) exports.rnnoise_free_frame(outputPtr)
  }
}

export async function denoiseRustSamples(input: Float32Array): Promise<Float32Array> {
  return (await denoiseRustSamplesWithVad(input)).output
}
