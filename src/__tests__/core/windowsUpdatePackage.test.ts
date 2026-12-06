import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { createRequire } from 'node:module'
import { createPackage } from '@electron/asar'
import { afterEach, describe, expect, it } from 'vitest'
import {
  ASAR_RELATIVE_NAME,
  INCREMENTAL_FORMAT_VERSION,
  validateIncrementalManifest,
  type IncrementalManifest,
} from '../../../electron/incrementalUpdater'

const require = createRequire(import.meta.url)
const { writeUpdateManifest } = require('../../../scripts/windows-update-package.cjs')
const {
  buildIncrementalReleaseArtifacts,
  resolveCacheDir,
} = require('../../../scripts/windows-incremental-pack.cjs')

const tempRoots: string[] = []
afterEach(async () => {
  await Promise.all(
    tempRoots.splice(0).map(root => fsp.rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })),
  )
})

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempRoots.push(dir)
  return dir
}

function deterministicBytes(seed: string, size: number): Buffer {
  const out = Buffer.allocUnsafe(size)
  let offset = 0
  let counter = 0
  while (offset < size) {
    const chunk = crypto.createHash('sha256').update(`${seed}:${counter++}`).digest()
    const copyLen = Math.min(chunk.length, size - offset)
    chunk.copy(out, offset, 0, copyLen)
    offset += copyLen
  }
  return out
}

function sha256Upper(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex').toUpperCase()
}

function verifyPackPayloadBytes(packBytes: Buffer, manifest: IncrementalManifest): void {
  const decodeSlice = (packOffset: number, packLength: number, compression: 'gzip' | 'raw') => {
    const slice = packBytes.subarray(packOffset, packOffset + packLength)
    return compression === 'gzip' ? zlib.gunzipSync(slice) : slice
  }

  const headerRaw = decodeSlice(
    manifest.Asar.HeaderPackOffset,
    manifest.Asar.HeaderPackLength,
    manifest.Asar.HeaderCompression,
  )
  expect(headerRaw.length).toBe(manifest.Asar.HeaderRawLength)
  expect(sha256Upper(headerRaw)).toBe(manifest.Asar.HeaderHash)

  for (const block of manifest.Asar.Blocks) {
    const raw = decodeSlice(block.PackOffset, block.PackLength, block.Compression)
    expect(raw.length).toBe(block.Length)
    expect(sha256Upper(raw)).toBe(block.Hash)
  }

  for (const file of manifest.Files) {
    if (file.Chunks && file.Chunks.length > 0) {
      const wholeHash = crypto.createHash('sha256')
      let total = 0
      for (const chunk of file.Chunks) {
        const raw = decodeSlice(chunk.PackOffset, chunk.PackLength, chunk.Compression)
        expect(raw.length).toBe(chunk.Length)
        expect(sha256Upper(raw)).toBe(chunk.Hash)
        wholeHash.update(raw)
        total += raw.length
      }
      expect(total).toBe(file.Length)
      expect(wholeHash.digest('hex').toUpperCase()).toBe(file.Hash)
    } else {
      const raw = decodeSlice(file.PackOffset, file.PackLength, file.Compression)
      expect(raw.length).toBe(file.Length)
      expect(sha256Upper(raw)).toBe(file.Hash)
    }
  }
}

async function createSyntheticPackage(
  root: string,
  version: string,
  opts: { mainCode: string; exeVariantByte?: number },
) {
  const srcTree = path.join(root, `asar-src-${version}`)
  const appDir = path.join(root, `app-${version}`)
  await fsp.mkdir(path.join(srcTree, 'out'), { recursive: true })
  await fsp.mkdir(path.join(srcTree, 'dist/assets/library/sprites/hero'), { recursive: true })
  await fsp.mkdir(path.join(srcTree, 'dist/excalidraw-assets/fonts'), { recursive: true })
  await fsp.mkdir(path.join(appDir, 'resources/gstreamer/bin'), { recursive: true })
  await fsp.mkdir(path.join(appDir, 'resources/native'), { recursive: true })

  await fsp.writeFile(path.join(srcTree, 'package.json'), JSON.stringify({ name: 'lira', version }, null, 2) + '\n')
  await fsp.writeFile(path.join(srcTree, 'out/main.js'), opts.mainCode)
  await fsp.writeFile(path.join(srcTree, 'dist/index.html'), '<!doctype html><html><body>Lira</body></html>\n')
  await fsp.writeFile(path.join(srcTree, 'dist/assets/app-bundle.js'), `export const v = ${JSON.stringify(version)};\n` + 'x'.repeat(2048))
  await fsp.writeFile(path.join(srcTree, 'dist/assets/library/sprites/hero/idle.png'), deterministicBytes('hero-png', 32 * 1024))
  await fsp.writeFile(path.join(srcTree, 'dist/excalidraw-assets/fonts/font.woff2'), deterministicBytes('board-font', 32 * 1024))

  await createPackage(srcTree, path.join(appDir, ...ASAR_RELATIVE_NAME.split('\\')))

  const exeBytes = deterministicBytes('lira-exe', 320 * 1024)
  if (opts.exeVariantByte !== undefined) {
    exeBytes[exeBytes.length - 128] = opts.exeVariantByte
  }
  await fsp.writeFile(path.join(appDir, 'Lira.exe'), exeBytes)
  await fsp.writeFile(path.join(appDir, 'resources/gstreamer/bin/gst.dll'), deterministicBytes('gst-dll', 96 * 1024))
  await fsp.writeFile(path.join(appDir, 'resources/native/process-audio-capture.exe'), deterministicBytes('native-exe', 24 * 1024))
  await fsp.writeFile(path.join(appDir, 'resources/empty.txt'), '')

  const manifest = await writeUpdateManifest(appDir, version)
  return { appDir, manifest }
}

describe('Windows update package cache & FormatVersion 3 invariance', () => {
  it('hashes package files concurrently in deterministic sorted order', async () => {
    const root = makeTempDir('lira-manifest-parallel-')
    await fsp.mkdir(path.join(root, 'resources/sub'), { recursive: true })
    await fsp.writeFile(path.join(root, 'Lira.exe'), 'exe-bytes')
    await fsp.writeFile(path.join(root, 'resources/app.asar'), 'asar-bytes')
    await fsp.writeFile(path.join(root, 'resources/sub/b.txt'), 'b-bytes')
    await fsp.writeFile(path.join(root, 'resources/sub/a.txt'), 'a-bytes')

    const first = await writeUpdateManifest(root, '2.0.0')
    const second = await writeUpdateManifest(root, '2.0.0')
    expect(second).toEqual(first)
    expect(first.Files.map((f: any) => f.Name)).toEqual([
      'Lira.exe',
      'resources\\app.asar',
      'resources\\sub\\a.txt',
      'resources\\sub\\b.txt',
    ])
  })

  it('reuses content-addressed gzip cache across releases while preserving FormatVersion 3 & Tier 0 layout', async () => {
    const root = makeTempDir('lira-pack-cache-')
    const cacheDir = path.join(root, 'blob-cache')
    const out1 = path.join(root, 'release-1')
    const out2 = path.join(root, 'release-2')

    const pkg1 = await createSyntheticPackage(root, '1.0.0', { mainCode: 'console.log("v1");\n' })
    const pkg2 = await createSyntheticPackage(root, '1.0.1', { mainCode: 'console.log("v2");\n', exeVariantByte: 0x42 })

    const stats1 = await buildIncrementalReleaseArtifacts({
      appOutDir: pkg1.appDir,
      outputDir: out1,
      version: '1.0.0',
      manifest: pkg1.manifest,
      cacheDir,
      externalChunkThreshold: 128 * 1024,
      externalChunkSize: 64 * 1024,
    })
    expect(stats1.cacheHits).toBe(0)
    expect(stats1.cacheMisses).toBeGreaterThan(0)

    const stats2 = await buildIncrementalReleaseArtifacts({
      appOutDir: pkg2.appDir,
      outputDir: out2,
      version: '1.0.1',
      manifest: pkg2.manifest,
      cacheDir,
      externalChunkThreshold: 128 * 1024,
      externalChunkSize: 64 * 1024,
    })
    // Unchanged external chunks (4 of 5 chunks of Lira.exe + gst.dll + native exe) and unchanged ASAR blocks hit cache.
    expect(stats2.cacheHits).toBeGreaterThanOrEqual(6)
    expect(stats2.cacheMisses).toBeGreaterThan(0)

    const manifestRaw = zlib.gunzipSync(await fsp.readFile(stats2.manifestPath)).toString('utf8')
    const parsed = validateIncrementalManifest(JSON.parse(manifestRaw), '1.0.1')
    expect(parsed.FormatVersion).toBe(INCREMENTAL_FORMAT_VERSION)
    expect(parsed.FormatVersion).toBe(3)
    expect(parsed.Nonce).toMatch(/^[a-f0-9]{32}$/)
    expect(Date.parse(parsed.ExpiresAt) - Date.parse(parsed.IssuedAt)).toBe(7 * 24 * 60 * 60 * 1000)
    // ASAR header must start at offset 0 for single-Range Tier 0 incremental downloads.
    expect(parsed.Asar.HeaderPackOffset).toBe(0)
    expect(parsed.Asar.HeaderCompression).toBe('gzip')

    const packBytes = await fsp.readFile(stats2.packPath)
    expect(packBytes.length).toBe(parsed.PackSize)
    verifyPackPayloadBytes(packBytes, parsed)
  })

  it('recovers automatically from a corrupted cached gzip blob without poisoning the pack', async () => {
    const root = makeTempDir('lira-pack-corrupt-cache-')
    const cacheDir = path.join(root, 'blob-cache')
    const out1 = path.join(root, 'release-1')
    const out2 = path.join(root, 'release-2')

    const pkg = await createSyntheticPackage(root, '1.0.0', { mainCode: 'console.log("stable");\n' })
    await buildIncrementalReleaseArtifacts({
      appOutDir: pkg.appDir,
      outputDir: out1,
      version: '1.0.0',
      manifest: pkg.manifest,
      cacheDir,
      externalChunkThreshold: 128 * 1024,
      externalChunkSize: 64 * 1024,
    })

    // Corrupt every cached .gz blob on disk (mix of truncated and bad-payload bytes).
    let corruptedCount = 0
    for (const shard of await fsp.readdir(cacheDir)) {
      const shardDir = path.join(cacheDir, shard)
      for (const file of await fsp.readdir(shardDir)) {
        if (!file.endsWith('.gz')) continue
        const full = path.join(shardDir, file)
        await fsp.writeFile(full, corruptedCount % 2 === 0 ? Buffer.from([0x1f, 0x8b, 0x00, 0x00]) : Buffer.from('not-gzip'))
        corruptedCount++
      }
    }
    expect(corruptedCount).toBeGreaterThan(0)

    const stats2 = await buildIncrementalReleaseArtifacts({
      appOutDir: pkg.appDir,
      outputDir: out2,
      version: '1.0.0',
      manifest: pkg.manifest,
      cacheDir,
      externalChunkThreshold: 128 * 1024,
      externalChunkSize: 64 * 1024,
    })
    expect(stats2.cacheHits).toBe(0)
    expect(stats2.cacheMisses).toBe(corruptedCount)

    const manifestRaw = zlib.gunzipSync(await fsp.readFile(stats2.manifestPath)).toString('utf8')
    const parsed = validateIncrementalManifest(JSON.parse(manifestRaw), '1.0.0')
    verifyPackPayloadBytes(await fsp.readFile(stats2.packPath), parsed)
  })

  it('prunes stale unused blobs when cache exceeds max entries and honors env disable flag', async () => {
    const root = makeTempDir('lira-pack-prune-')
    const cacheDir = path.join(root, 'blob-cache')
    const staleShard = path.join(cacheDir, '00')
    await fsp.mkdir(staleShard, { recursive: true })
    const staleFiles: string[] = []
    for (let i = 0; i < 6; i++) {
      const hash = i.toString(16).padStart(64, '0').toUpperCase()
      const file = path.join(staleShard, `${hash}.gz`)
      await fsp.writeFile(file, zlib.gzipSync(Buffer.from(`stale-${i}`)))
      const past = new Date(Date.now() - (60_000 + i * 1000))
      await fsp.utimes(file, past, past)
      staleFiles.push(file)
    }

    const pkg = await createSyntheticPackage(root, '1.0.0', { mainCode: 'console.log("prune");\n' })
    await buildIncrementalReleaseArtifacts({
      appOutDir: pkg.appDir,
      outputDir: path.join(root, 'release'),
      version: '1.0.0',
      manifest: pkg.manifest,
      cacheDir,
      cacheMaxEntries: 4,
      cachePruneTo: 2,
      externalChunkThreshold: 128 * 1024,
      externalChunkSize: 64 * 1024,
    })

    const remainingStale = staleFiles.filter(file => fs.existsSync(file))
    expect(remainingStale.length).toBeLessThan(staleFiles.length)

    const prevEnv = process.env.LIRA_INCREMENTAL_PACK_CACHE_DIR
    try {
      process.env.LIRA_INCREMENTAL_PACK_CACHE_DIR = '0'
      expect(resolveCacheDir({ projectDir: root })).toBeNull()
    } finally {
      if (prevEnv === undefined) delete process.env.LIRA_INCREMENTAL_PACK_CACHE_DIR
      else process.env.LIRA_INCREMENTAL_PACK_CACHE_DIR = prevEnv
    }
  })
})
