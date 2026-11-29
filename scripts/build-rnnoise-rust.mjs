import fs from 'node:fs/promises'
import path from 'node:path'
import { spawn } from 'node:child_process'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

const scriptPath = fileURLToPath(import.meta.url)
const root = path.resolve(path.dirname(scriptPath), '..')
const crateDir = path.join(root, 'native', 'rnnoise-rust')
const outPath = path.join(root, 'src', 'media', 'rnnoise-rust.wasm.b64')

export async function buildRnnoiseRustWasm(sourceDir = crateDir) {
  const source = await fs.realpath(sourceDir)
  const targetDir = path.join(source, 'target')
  const target = 'wasm32-unknown-unknown'
  const wasmPath = path.join(targetDir, target, 'release', 'lira_rnnoise_rust.wasm')
  const sourcePrefixes = new Set([source, source.split(path.sep).join('/')])
  const remapPaths = [...sourcePrefixes].map(prefix => `--remap-path-prefix=${prefix}=rnnoise-rust`)
  const cargoHome = process.env.CARGO_HOME || path.join(os.homedir(), '.cargo')
  const cargoBin = path.join(cargoHome, 'bin')
  const envPath = `${cargoBin}${path.delimiter}${process.env.PATH || ''}`
  await new Promise((resolve, reject) => {
    const child = spawn(
      'cargo',
      ['rustc', '--locked', '--release', '--target', target, '--target-dir', targetDir, '--', ...remapPaths],
      {
        cwd: source,
        stdio: 'inherit',
        windowsHide: true,
        env: { ...process.env, PATH: envPath },
      }
    )
    child.once('error', reject)
    child.once('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`cargo build failed (${code})`))
    )
  })

  const bytes = await fs.readFile(wasmPath)
  const module = await WebAssembly.compile(bytes)
  const imports = WebAssembly.Module.imports(module)
  if (imports.length > 0) {
    throw new Error(`Expected zero WASM imports, got ${JSON.stringify(imports)}`)
  }
  const exportMap = new Map(WebAssembly.Module.exports(module).map((e) => [e.name, e.kind]))
  for (const [name, kind] of [
    ['memory', 'memory'],
    ['rnnoise_frame_size', 'function'],
    ['rnnoise_processing_delay', 'function'],
    ['rnnoise_create', 'function'],
    ['rnnoise_destroy', 'function'],
    ['rnnoise_reset', 'function'],
    ['rnnoise_process_frame', 'function'],
    ['rnnoise_alloc_frame', 'function'],
    ['rnnoise_free_frame', 'function'],
  ]) {
    if (exportMap.get(name) !== kind) {
      throw new Error(`Missing or invalid WASM export ${name} (${kind}), got ${exportMap.get(name)}`)
    }
  }
  return bytes
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  const bytes = await buildRnnoiseRustWasm()
  await fs.writeFile(outPath, bytes.toString('base64'), 'utf8')
  console.log(`Built RNNoise Rust WASM (${bytes.length} bytes) -> ${path.relative(root, outPath)}`)
}
