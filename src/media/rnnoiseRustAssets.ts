import type { NeuralWorkletModule } from './RnnoiseProcessor'
import rnnoiseRustWasmB64 from './rnnoise-rust.wasm.b64?raw'
import workletSrc from './rnnoiseRustWorkletSrc.js?raw'

let cachedWasmBytes: Uint8Array | null = null

export function getRnnoiseRustWasmBytes(): Uint8Array {
  if (cachedWasmBytes) return cachedWasmBytes
  const cleanB64 = rnnoiseRustWasmB64.trim()
  if (!cleanB64) {
    throw new Error('RNNoise Rust WASM binary is empty')
  }
  const bin = atob(cleanB64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  cachedWasmBytes = bytes
  return bytes
}

export function buildRnnoiseRustWorkletSource(procName: string): string[] {
  const namespacedSrc = workletSrc.replace(
    `registerProcessor('rnnoise-rust-worklet'`,
    `registerProcessor('${procName}'`
  )
  return [namespacedSrc]
}

export async function buildRnnoiseRustModule(procName: string): Promise<NeuralWorkletModule> {
  const parts = buildRnnoiseRustWorkletSource(procName)
  const [namespacedSrc] = parts
  const blob = new Blob(parts, { type: 'application/javascript' })
  const wasmBytes = getRnnoiseRustWasmBytes()
  const debug =
    `blob wasm=${wasmBytes.length} worklet=${namespacedSrc.length} ` +
    `registered=${namespacedSrc.includes(`registerProcessor('${procName}'`) ? 'yes' : 'NO'}`
  return {
    blobUrl: URL.createObjectURL(blob),
    procName,
    debug,
    processorOptions: { wasmBytes },
  }
}
