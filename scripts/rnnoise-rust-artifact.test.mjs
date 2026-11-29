import assert from 'node:assert/strict'
import { cp, mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildRnnoiseRustWasm } from './build-rnnoise-rust.mjs'

test('packaged RNNoise Rust WASM matches the locked Cargo build', async () => {
  const packaged = await readFile(new URL('../src/media/rnnoise-rust.wasm.b64', import.meta.url), 'utf8')
  const rebuilt = await buildRnnoiseRustWasm()
  assert.ok(
    rebuilt.equals(Buffer.from(packaged.trim(), 'base64')),
    'The WASM differs from the Rust source. Regenerate it with node scripts/build-rnnoise-rust.mjs.'
  )
})

test('builds identical RNNoise WASM from a different checkout path', async () => {
  const source = fileURLToPath(new URL('../native/rnnoise-rust/', import.meta.url))
  const temp = await realpath(os.tmpdir())
  const copy = await mkdtemp(path.join(temp, 'lira rnnoise relocated-'))
  try {
    for (const entry of ['.cargo', 'Cargo.lock', 'Cargo.toml', 'rust-toolchain.toml', 'src', 'assets']) {
      await cp(path.join(source, entry), path.join(copy, entry), { recursive: true })
    }
    const rebuilt = await buildRnnoiseRustWasm(copy)
    const relocated = await readFile(path.join(copy, 'target', 'wasm32-unknown-unknown', 'release', 'lira_rnnoise_rust.wasm'))
    const packaged = await readFile(new URL('../src/media/rnnoise-rust.wasm.b64', import.meta.url), 'utf8')
    assert.ok(relocated.equals(rebuilt))
    assert.ok(relocated.equals(Buffer.from(packaged.trim(), 'base64')), 'Checkout path changed the WASM bytes')
  } finally {
    const resolvedCopy = await realpath(copy)
    assert.equal(path.dirname(resolvedCopy), temp)
    await rm(resolvedCopy, { recursive: true, force: true })
  }
})
