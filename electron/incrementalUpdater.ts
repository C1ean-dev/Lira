import http, { type IncomingMessage } from 'node:http'
import https from 'node:https'
import nodeFs from 'node:fs'
import { execFile } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import crypto from 'node:crypto'
import zlib from 'node:zlib'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import { GITHUB_REPO } from '../src/services/updateCheck'
import { allowIncrementalReleaseUrl } from './securityPolicy'
import type { UpdateDownloadGate } from './updateDownload'
import { getPinnedHttpsRequestOptions, isTlsPinningError, type TlsPinningConfig } from './updateTlsPinning'
import {
  assertNotDowngrade,
  assertNotFutureTimestamp,
  assertValidUpdateNonce,
  INCREMENTAL_MANIFEST_CLOCK_SKEW_MS,
  INCREMENTAL_MANIFEST_MAX_TTL_MS,
  MAX_WINDOWS_UPDATE_SIGNATURE_BYTES,
  parseUtcIsoTimestamp,
  sha256,
  verifyWindowsUpdateSignature,
  WINDOWS_UPDATE_SIGNATURE_NAME,
} from './windowsUpdateSignature'

const execFileAsync = promisify(execFile)
const gunzipAsync = promisify(zlib.gunzip)
const yieldToEventLoop = () => new Promise<void>(resolve => setImmediate(resolve))
const MAX_STAGE_METADATA_BYTES = 8 * 1024 * 1024
let cachedWindowsUserSid: string | null = null

async function cooperativeYield(pauseGate?: UpdateDownloadGate): Promise<void> {
  if (pauseGate?.paused) await pauseGate.waitIfPaused()
  await yieldToEventLoop()
}

// Electron monkey-patches node:fs so paths ending in ".asar" behave like virtual directories.
// Use Electron's unpatched "original-fs" whenever running under Electron so raw .asar files can
// be opened, stat'd, hashed, and staged without virtual-filesystem interception or DEP0180 warnings.
function loadRawFs(): typeof nodeFs {
  if (process.versions?.electron) {
    try {
      const req = createRequire(import.meta.url)
      const modName = 'original-fs'
      const original = req(modName) as typeof nodeFs
      if (original && typeof original.lstatSync === 'function' && original.promises) {
        return original
      }
    } catch {}
  }
  return nodeFs
}

export const rawFs: typeof nodeFs = loadRawFs()
const fs = rawFs
const fsp = rawFs.promises

// FormatVersion 3 forces broken pre-PR #231 clients (which accept <= 2) to fall back to the full NSIS installer once.
export const INCREMENTAL_FORMAT_VERSION = 3
export const INCREMENTAL_MANIFEST_NAME = 'lira-win-x64-incremental.json.gz'
export const INCREMENTAL_PACK_NAME = 'lira-win-x64-payload.pack'
export const ASAR_RELATIVE_NAME = 'resources\\app.asar'
export const UPDATE_MANIFEST_RELATIVE_NAME = 'resources\\update-manifest.json'
export const INCREMENTAL_STAGE_DIR_NAME = 'lira.update-stage'
export const INCREMENTAL_PLAN_FILE_NAME = 'incremental-plan.json'
export const INCREMENTAL_READY_FILE_NAME = 'staged-ready.json'

const MAX_COALESCE_GAP_BYTES = 64 * 1024
const MAX_COALESCE_WINDOW_BYTES = 12 * 1024 * 1024
const MAX_INCREMENTAL_RATIO = 0.75
const MAX_COMPRESSED_MANIFEST_BYTES = 4 * 1024 * 1024
const MAX_MANIFEST_BYTES = 32 * 1024 * 1024
const RESERVED_WIN_NAME = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i
const SHA256_RE = /^[A-F0-9]{64}$/

export interface UpdateManifestEntry {
  Name: string
  Length: number
  Hash: string
}

export interface UpdateManifest {
  FormatVersion: number
  Version: string
  Files: UpdateManifestEntry[]
}

export interface PackedFileChunk {
  Offset: number
  Length: number
  Hash: string
  PackOffset: number
  PackLength: number
  Compression: 'gzip' | 'raw'
}

export interface PackedFileDescriptor extends UpdateManifestEntry {
  PackOffset: number
  PackLength: number
  Compression: 'gzip' | 'raw'
  Chunks?: PackedFileChunk[]
}

export interface PackedAsarBlock {
  Offset: number
  Length: number
  Hash: string
  PackOffset: number
  PackLength: number
  Compression: 'gzip' | 'raw'
}

export interface IncrementalManifest {
  FormatVersion: number
  Version: string
  Platform: 'win32'
  Arch: 'x64'
  IssuedAt: string
  ExpiresAt: string
  Nonce: string
  PackFileName: string
  PackSize: number
  Manifest: UpdateManifest
  Files: PackedFileDescriptor[]
  Asar: {
    Name: string
    Length: number
    Hash: string
    DataOffset: number
    HeaderRawLength: number
    HeaderHash: string
    HeaderPackOffset: number
    HeaderPackLength: number
    HeaderCompression: 'gzip' | 'raw'
    Blocks: PackedAsarBlock[]
  }
}

export interface IncrementalStagePlan {
  FormatVersion: 1
  TargetVersion: string
  InstallDir: string
  ManifestNonce?: string
  ManifestIssuedAt?: string
  ManifestExpiresAt?: string
  StagedFiles: UpdateManifestEntry[]
  RemovedFiles: string[]
  Stats: {
    DownloadBytes: number
    AsarBlocksReused: number
    AsarBlocksDownloaded: number
    ExternalFilesKept: number
    ExternalFilesDownloaded: number
    ExternalChunksReused?: number
    ExternalChunksDownloaded?: number
  }
}

export interface LocalAsarBlockIndex {
  dataOffset: number
  fileLength: number
  byHash: Map<string, { fileOffset: number; length: number }>
}

export interface RangeSliceItem {
  key: string
  packOffset: number
  packLength: number
  rawLength: number
  hash: string
  compression: 'gzip' | 'raw'
  destinationPath: string
}

export interface ByteRangeWindow {
  start: number
  end: number // inclusive
  items: RangeSliceItem[]
}

export type IncrementalStageResult =
  | {
      ok: true
      stageDir: string
      plan: IncrementalStagePlan
      manifestHash?: string
    }
  | {
      ok: false
      fallbackToFull: boolean
      reason: string
    }

export interface IncrementalStageOptions {
  installDir: string
  targetVersion: string
  installedVersion?: string
  releaseBaseUrl?: string
  stageDir?: string
  fullInstallerSize?: number
  maxDownloadBytes?: number
  timeoutMs?: number
  attempts?: number
  onProgress?: (percent: number, downloaded: number, total: number) => void
  delay?: (ms: number) => Promise<void>
  pauseGate?: UpdateDownloadGate
  signedRelease?: Buffer
  nowMs?: number
  tlsPinning?: TlsPinningConfig
}

export interface ValidateIncrementalManifestOptions {
  installedVersion?: string
  expectedNonce?: string
  nowMs?: number
  maxClockSkewMs?: number
  maxTtlMs?: number
}

type RequestFailure = Error & { code?: string; status?: number }

function makeFailure(message: string, code: string, status?: number): RequestFailure {
  return Object.assign(new Error(message), { code, ...(status !== undefined ? { status } : {}) })
}

export function normalizeVersionTag(version: string): string {
  const clean = version.trim().replace(/^v/i, '')
  if (!/^\d+\.\d+\.\d+$/.test(clean)) throw new Error(`Invalid semantic version: ${version}`)
  return `v${clean}`
}

export function getIncrementalReleaseBaseUrl(targetVersion: string): string {
  const tag = normalizeVersionTag(targetVersion)
  return `https://github.com/${GITHUB_REPO}/releases/download/${encodeURIComponent(tag)}`
}

export function getIncrementalStageDir(installDir: string): string {
  return path.join(path.dirname(path.resolve(installDir)), INCREMENTAL_STAGE_DIR_NAME)
}

export function assertSafeRelativePath(name: string): void {
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.includes('/') ||
    /[<>:"|?*\x00-\x1f]/.test(name) ||
    path.win32.isAbsolute(name)
  ) {
    throw new Error(`Invalid update entry path: ${name}`)
  }
  for (const part of name.split('\\')) {
    if (!part || part === '.' || part === '..' || part.endsWith('.') || part.endsWith(' ') || RESERVED_WIN_NAME.test(part)) {
      throw new Error(`Invalid update entry segment: ${name}`)
    }
  }
}

export function validateIncrementalManifest(
  raw: unknown,
  expectedVersion?: string,
  options: ValidateIncrementalManifestOptions = {},
): IncrementalManifest {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid incremental manifest')
  const m = raw as IncrementalManifest
  if (m.FormatVersion !== 1 && m.FormatVersion !== 2 && m.FormatVersion !== INCREMENTAL_FORMAT_VERSION) {
    throw new Error('Unsupported incremental manifest format')
  }
  if (m.Platform !== 'win32' || m.Arch !== 'x64') throw new Error('Incompatible incremental manifest platform')
  if (typeof m.Version !== 'string' || !/^\d+\.\d+\.\d+$/.test(m.Version)) throw new Error('Invalid manifest version')
  if (expectedVersion) {
    const cleanExpected = expectedVersion.trim().replace(/^v/i, '')
    if (cleanExpected && m.Version !== cleanExpected) {
      throw new Error(`Incremental manifest version mismatch: expected ${cleanExpected}, got ${m.Version}`)
    }
  }
  if (options.installedVersion) {
    assertNotDowngrade(m.Version, options.installedVersion, 'Incremental manifest')
  }
  const nonce = assertValidUpdateNonce(m.Nonce, 'incremental manifest nonce')
  if (options.expectedNonce !== undefined && nonce !== options.expectedNonce) {
    throw new Error('Incremental manifest nonce mismatch')
  }
  const nowMs = options.nowMs ?? Date.now()
  const maxClockSkewMs = options.maxClockSkewMs ?? INCREMENTAL_MANIFEST_CLOCK_SKEW_MS
  const maxTtlMs = options.maxTtlMs ?? INCREMENTAL_MANIFEST_MAX_TTL_MS
  const issuedAtMs = parseUtcIsoTimestamp(m.IssuedAt, 'incremental manifest IssuedAt')
  assertNotFutureTimestamp(issuedAtMs, nowMs, maxClockSkewMs, 'Incremental manifest')
  const expiresAtMs = parseUtcIsoTimestamp(m.ExpiresAt, 'incremental manifest ExpiresAt')
  if (expiresAtMs <= issuedAtMs) {
    throw new Error('Incremental manifest ExpiresAt must be after IssuedAt')
  }
  if (expiresAtMs - issuedAtMs > maxTtlMs) {
    throw new Error('Incremental manifest validity window exceeds maximum allowed lifetime')
  }
  if (nowMs > expiresAtMs) {
    throw makeFailure('Incremental manifest has expired', 'MANIFEST_EXPIRED')
  }
  if (m.PackFileName !== INCREMENTAL_PACK_NAME || !Number.isSafeInteger(m.PackSize) || m.PackSize <= 0) {
    throw new Error('Invalid incremental pack metadata')
  }
  if (!m.Manifest || m.Manifest.FormatVersion !== 1 || m.Manifest.Version !== m.Version || !Array.isArray(m.Manifest.Files)) {
    throw new Error('Invalid embedded update-manifest')
  }
  const manifestFilesByLower = new Map<string, UpdateManifestEntry>()
  for (const file of m.Manifest.Files) {
    assertSafeRelativePath(file.Name)
    const lower = file.Name.toLowerCase()
    if (manifestFilesByLower.has(lower) || !Number.isSafeInteger(file.Length) || file.Length < 0 || !SHA256_RE.test(file.Hash)) {
      throw new Error(`Invalid manifest entry: ${file.Name}`)
    }
    manifestFilesByLower.set(lower, file)
  }
  for (const lower of manifestFilesByLower.keys()) {
    let parent = path.win32.dirname(lower)
    while (parent && parent !== '.') {
      if (manifestFilesByLower.has(parent)) throw new Error(`Overlapping manifest entries: ${lower}`)
      const next = path.win32.dirname(parent)
      if (next === parent) break
      parent = next
    }
  }
  if (!manifestFilesByLower.has('lira.exe') || !manifestFilesByLower.has(ASAR_RELATIVE_NAME.toLowerCase())) {
    throw new Error('Manifest missing required entry points')
  }
  if (!Array.isArray(m.Files)) throw new Error('Missing packed file descriptors')
  const seenPackedFiles = new Set<string>()
  for (const file of m.Files) {
    assertSafeRelativePath(file.Name)
    if (!Number.isSafeInteger(file.Length) || file.Length < 0 || !SHA256_RE.test(file.Hash)) {
      throw new Error(`Invalid packed file descriptor: ${file.Name}`)
    }
    if (file.Chunks !== undefined) {
      if (!Array.isArray(file.Chunks) || file.Chunks.length === 0) {
        throw new Error(`Invalid chunks array for ${file.Name}`)
      }
      let chunkCursor = 0
      for (const chunk of file.Chunks) {
        if (
          !Number.isSafeInteger(chunk.Offset) ||
          chunk.Offset !== chunkCursor ||
          !Number.isSafeInteger(chunk.Length) ||
          chunk.Length <= 0 ||
          !SHA256_RE.test(chunk.Hash)
        ) {
          throw new Error(`Invalid chunk descriptor for ${file.Name}`)
        }
        assertPackSliceBounds(chunk.PackOffset, chunk.PackLength, chunk.Compression, m.PackSize)
        chunkCursor += chunk.Length
      }
      if (chunkCursor !== file.Length) {
        throw new Error(`Chunk lengths do not sum to total length for ${file.Name}`)
      }
    } else {
      assertPackSliceBounds(file.PackOffset, file.PackLength, file.Compression, m.PackSize)
    }
    const lower = file.Name.toLowerCase()
    const expected = manifestFilesByLower.get(lower)
    if (!expected || lower === ASAR_RELATIVE_NAME.toLowerCase() || seenPackedFiles.has(lower)) {
      throw new Error(`Unexpected packed file descriptor: ${file.Name}`)
    }
    if (expected.Length !== file.Length || expected.Hash !== file.Hash) {
      throw new Error(`Packed file descriptor mismatch with manifest: ${file.Name}`)
    }
    seenPackedFiles.add(lower)
  }
  if (seenPackedFiles.size + 1 !== manifestFilesByLower.size) {
    throw new Error('Packed file list does not match embedded update-manifest')
  }
  const asar = m.Asar
  const manifestAsar = manifestFilesByLower.get(ASAR_RELATIVE_NAME.toLowerCase())!
  if (
    !asar ||
    asar.Name !== ASAR_RELATIVE_NAME ||
    !Number.isSafeInteger(asar.Length) ||
    asar.Length <= 16 ||
    asar.Length !== manifestAsar.Length ||
    !SHA256_RE.test(asar.Hash) ||
    asar.Hash !== manifestAsar.Hash ||
    !Number.isSafeInteger(asar.DataOffset) ||
    asar.DataOffset < 16 ||
    asar.DataOffset > asar.Length ||
    asar.HeaderRawLength !== asar.DataOffset ||
    !SHA256_RE.test(asar.HeaderHash) ||
    !Array.isArray(asar.Blocks)
  ) {
    throw new Error('Invalid ASAR section in incremental manifest')
  }
  assertPackSliceBounds(asar.HeaderPackOffset, asar.HeaderPackLength, asar.HeaderCompression, m.PackSize)
  let cursor = 0
  for (const block of asar.Blocks) {
    if (
      !Number.isSafeInteger(block.Offset) ||
      block.Offset !== cursor ||
      !Number.isSafeInteger(block.Length) ||
      block.Length <= 0 ||
      !SHA256_RE.test(block.Hash)
    ) {
      throw new Error('Non-contiguous or invalid ASAR block in incremental manifest')
    }
    assertPackSliceBounds(block.PackOffset, block.PackLength, block.Compression, m.PackSize)
    cursor += block.Length
  }
  if (asar.DataOffset + cursor !== asar.Length) {
    throw new Error('ASAR block lengths do not sum to total ASAR length')
  }
  return m
}

function assertPackSliceBounds(offset: number, length: number, compression: string, packSize: number): void {
  if (
    (compression !== 'gzip' && compression !== 'raw') ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(length) ||
    length < 0 ||
    offset + length > packSize
  ) {
    throw new Error('Pack slice out of bounds')
  }
}

export async function indexLocalAsar(asarPath: string): Promise<LocalAsarBlockIndex | null> {
  let stat: nodeFs.Stats
  try {
    stat = await fsp.stat(asarPath)
  } catch {
    return null
  }
  if (!stat.isFile() || stat.size < 16) return null
  const handle = await fsp.open(asarPath, 'r')
  try {
    const preamble = Buffer.allocUnsafe(16)
    const { bytesRead } = await handle.read(preamble, 0, 16, 0)
    if (bytesRead < 16) return null
    const headerSizeField = preamble.readUInt32LE(0)
    const headerPickleSize = preamble.readUInt32LE(4)
    const headerStringLength = preamble.readUInt32LE(12)
    const dataOffset = 8 + headerPickleSize
    if (headerSizeField !== 4 || dataOffset < 16 || dataOffset > stat.size || 16 + headerStringLength > dataOffset) {
      return null
    }
    const jsonBuf = Buffer.allocUnsafe(headerStringLength)
    let filled = 0
    while (filled < headerStringLength) {
      const readRes = await handle.read(jsonBuf, filled, headerStringLength - filled, 16 + filled)
      if (readRes.bytesRead === 0) return null
      filled += readRes.bytesRead
    }
    const header = JSON.parse(jsonBuf.toString('utf8'))
    const byHash = new Map<string, { fileOffset: number; length: number }>()
    function visit(node: any) {
      for (const entry of Object.values<any>(node?.files || {})) {
        if (entry?.files) {
          visit(entry)
          continue
        }
        if (entry?.unpacked) continue
        const size = Number(entry?.size) || 0
        const offset = Number(entry?.offset)
        const hash = typeof entry?.integrity?.hash === 'string' ? entry.integrity.hash.toUpperCase() : ''
        if (size > 0 && Number.isSafeInteger(offset) && offset >= 0 && SHA256_RE.test(hash)) {
          const fileOffset = dataOffset + offset
          if (fileOffset + size <= stat.size && !byHash.has(hash)) {
            byHash.set(hash, { fileOffset, length: size })
          }
        }
      }
    }
    visit(header)
    return { dataOffset, fileLength: stat.size, byHash }
  } catch {
    return null
  } finally {
    await handle.close()
  }
}

export function planByteRanges(
  items: RangeSliceItem[],
  maxGapBytes = MAX_COALESCE_GAP_BYTES,
  maxWindowBytes = MAX_COALESCE_WINDOW_BYTES,
): ByteRangeWindow[] {
  const nonEmpty = items
    .filter(item => item.packLength > 0)
    .sort((a, b) => a.packOffset - b.packOffset || a.packLength - b.packLength)
  const windows: ByteRangeWindow[] = []
  for (const item of nonEmpty) {
    const itemEnd = item.packOffset + item.packLength - 1
    const prev = windows[windows.length - 1]
    if (prev) {
      const nextEnd = Math.max(prev.end, itemEnd)
      const gap = item.packOffset - (prev.end + 1)
      const mergedSpan = nextEnd - prev.start + 1
      // Keep oversized single entries (> maxWindowBytes) in their own streaming window.
      const prevIsLarge = prev.end - prev.start + 1 > maxWindowBytes
      if (!prevIsLarge && gap <= maxGapBytes && mergedSpan <= maxWindowBytes) {
        prev.end = nextEnd
        prev.items.push(item)
        continue
      }
    }
    windows.push({ start: item.packOffset, end: itemEnd, items: [item] })
  }
  return windows
}

type IncrementalNetworkOptions = {
  allowUrl?: (url: URL, isRedirect: boolean) => boolean
  tlsPinning?: TlsPinningConfig
}

async function openHttpResponse(
  url: string,
  headers: Record<string, string>,
  timeoutMs: number,
  redirects = 0,
  pauseGate?: UpdateDownloadGate,
  netOptions?: IncrementalNetworkOptions,
): Promise<IncomingMessage> {
  if (redirects > 10) throw makeFailure('Too many redirects', 'UPDATE_REDIRECTS')
  const target = new URL(url)
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw makeFailure('Invalid update URL protocol', 'UPDATE_URL')
  }
  if (netOptions?.allowUrl && !netOptions.allowUrl(target, redirects > 0)) {
    throw makeFailure('Untrusted incremental update URL', 'UPDATE_URL')
  }
  let cleanupGate: (() => void) | undefined
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    let received: IncomingMessage | undefined
    let settled = false
    const client = target.protocol === 'https:' ? https : http
    const tlsOptions = target.protocol === 'https:' ? getPinnedHttpsRequestOptions(netOptions?.tlsPinning) : {}
    const req = client.get(
      target,
      { headers: { 'User-Agent': 'lira-incremental-updater', ...headers }, ...tlsOptions },
      res => {
        received = res
        settled = true
        const detach = () => {
          cleanupGate?.()
          cleanupGate = undefined
        }
        res.once('end', detach)
        res.once('close', detach)
        resolve(res)
      },
    )
    req.once('timeout', () => req.destroy(makeFailure('Incremental update request timeout', 'ETIMEDOUT')))
    const applyTimeout = (paused: boolean) => {
      if (!req.destroyed) req.setTimeout(paused ? 0 : timeoutMs)
    }
    cleanupGate = pauseGate?.subscribe(applyTimeout)
    applyTimeout(Boolean(pauseGate?.paused))
    req.on('error', err => {
      if (!settled) {
        cleanupGate?.()
        cleanupGate = undefined
      }
      received?.destroy(err)
      reject(err)
    })
  })
  const status = response.statusCode || 0
  if (status >= 300 && status < 400 && response.headers.location) {
    cleanupGate?.()
    cleanupGate = undefined
    response.resume()
    return openHttpResponse(
      new URL(response.headers.location, url).toString(),
      headers,
      timeoutMs,
      redirects + 1,
      pauseGate,
      netOptions,
    )
  }
  return response
}

function isTemporaryError(error: RequestFailure): boolean {
  if (isTlsPinningError(error)) return false
  return (
    [408, 429, 500, 502, 503, 504].includes(error.status || 0) ||
    [
      'ECONNRESET',
      'ECONNREFUSED',
      'ENOTFOUND',
      'EAI_AGAIN',
      'ETIMEDOUT',
      'EPIPE',
      'ERR_STREAM_PREMATURE_CLOSE',
      'UPDATE_INCOMPLETE',
    ].includes(error.code || '')
  )
}

async function withRetries<T>(
  work: () => Promise<T>,
  attempts: number,
  delay: (ms: number) => Promise<void>,
): Promise<T> {
  const maxAttempts = Math.max(1, Math.min(3, attempts))
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await work()
    } catch (error) {
      if (attempt + 1 >= maxAttempts || !isTemporaryError(error as RequestFailure)) throw error
      await delay(500 * (attempt + 1))
    }
  }
  throw new Error('Retry loop exhausted')
}

async function fetchBuffer(
  url: string,
  timeoutMs: number,
  attempts: number,
  delay: (ms: number) => Promise<void>,
  maxBytes: number,
  pauseGate?: UpdateDownloadGate,
  netOptions?: IncrementalNetworkOptions,
): Promise<Buffer> {
  return withRetries(async () => {
    await pauseGate?.waitIfPaused()
    const res = await openHttpResponse(url, { Accept: 'application/octet-stream' }, timeoutMs, 0, pauseGate, netOptions)
    const status = res.statusCode || 0
    if (status !== 200) {
      res.resume()
      throw makeFailure(`HTTP ${status} fetching ${url}`, status === 404 ? 'HTTP_404' : 'HTTP_ERROR', status)
    }
    const declared = Number(res.headers['content-length']) || 0
    if (declared > maxBytes) {
      res.destroy()
      throw new Error('Update metadata exceeds maximum size')
    }
    const chunks: Buffer[] = []
    let length = 0
    for await (const chunk of res) {
      length += chunk.length
      if (length > maxBytes) throw new Error('Update metadata exceeds maximum size')
      chunks.push(chunk)
    }
    if (!length || (declared > 0 && length !== declared)) {
      throw makeFailure('Incomplete manifest download', 'UPDATE_INCOMPLETE')
    }
    return Buffer.concat(chunks, length)
  }, attempts, delay)
}

export async function fetchWindowsUpdateMetadata(options: Pick<IncrementalStageOptions,
  'targetVersion' | 'installedVersion' | 'releaseBaseUrl' | 'timeoutMs' | 'attempts' | 'delay' | 'pauseGate' | 'nowMs' | 'tlsPinning'>) {
  const baseUrl = (options.releaseBaseUrl || getIncrementalReleaseBaseUrl(options.targetVersion)).replace(/\/+$/, '')
  const netOptions: IncrementalNetworkOptions = {
    allowUrl: options.releaseBaseUrl ? undefined : allowIncrementalReleaseUrl,
    tlsPinning: options.tlsPinning,
  }
  const envelope = await fetchBuffer(
    `${baseUrl}/${WINDOWS_UPDATE_SIGNATURE_NAME}`,
    options.timeoutMs || 45_000,
    options.attempts || 3,
    options.delay || (ms => new Promise(resolve => setTimeout(resolve, ms))),
    MAX_WINDOWS_UPDATE_SIGNATURE_BYTES,
    options.pauseGate,
    netOptions,
  )
  return {
    envelope,
    metadata: verifyWindowsUpdateSignature(envelope, options.targetVersion, {
      installedVersion: options.installedVersion,
      nowMs: options.nowMs,
    }),
  }
}

async function readAuthenticatedManifest(
  compressed: Buffer,
  expectedHash: string,
  version: string,
  options: ValidateIncrementalManifestOptions = {},
): Promise<IncrementalManifest> {
  if (compressed.length > MAX_COMPRESSED_MANIFEST_BYTES || sha256(compressed) !== expectedHash) {
    throw new Error('Incremental manifest does not match the signed SHA-256')
  }
  const jsonText = (await gunzipAsync(compressed, { maxOutputLength: MAX_MANIFEST_BYTES })).toString('utf8')
  return validateIncrementalManifest(JSON.parse(jsonText), version, options)
}

async function writeVerifiedBytes(targetPath: string, bytes: Buffer, expectedLength: number, expectedHash: string): Promise<void> {
  if (bytes.length !== expectedLength) {
    throw new Error(`Decompressed length mismatch for ${path.basename(targetPath)}: expected ${expectedLength}, got ${bytes.length}`)
  }
  const actualHash = crypto.createHash('sha256').update(bytes).digest('hex').toUpperCase()
  if (actualHash !== expectedHash) {
    throw new Error(`SHA-256 mismatch for ${path.basename(targetPath)}`)
  }
  await fsp.mkdir(path.dirname(targetPath), { recursive: true })
  const tempPath = `${targetPath}.tmp`
  await fsp.writeFile(tempPath, bytes)
  await fsp.rm(targetPath, { force: true })
  await fsp.rename(tempPath, targetPath)
}

async function downloadWindowRange(
  packUrl: string,
  window: ByteRangeWindow,
  timeoutMs: number,
  attempts: number,
  delay: (ms: number) => Promise<void>,
  onBytes: (delta: number) => void,
  pauseGate?: UpdateDownloadGate,
  netOptions?: IncrementalNetworkOptions,
): Promise<void> {
  const expectedWindowBytes = window.end - window.start + 1

  // Stream single large item directly to disk without buffering the whole payload in memory.
  if (window.items.length === 1 && expectedWindowBytes > MAX_COALESCE_WINDOW_BYTES) {
    const item = window.items[0]
    await withRetries(async () => {
      let attemptBytes = 0
      await pauseGate?.waitIfPaused()
      const res = await openHttpResponse(
        packUrl,
        { Accept: 'application/octet-stream', Range: `bytes=${window.start}-${window.end}` },
        timeoutMs,
        0,
        pauseGate,
        netOptions,
      )
      const status = res.statusCode || 0
      if (status !== 206) {
        res.resume()
        throw makeFailure(`Server returned HTTP ${status} for Range request`, 'RANGE_UNSUPPORTED', status)
      }
      await fsp.mkdir(path.dirname(item.destinationPath), { recursive: true })
      const tempPath = `${item.destinationPath}.tmp`
      let writtenRaw = 0
      const hash = crypto.createHash('sha256')
      const countDownload = new Transform({
        transform(chunk: Buffer, _enc, cb) {
          attemptBytes += chunk.length
          onBytes(chunk.length)
          if (pauseGate?.paused) {
            void pauseGate.waitIfPaused().then(() => {
              if (!countDownload.destroyed) cb(null, chunk)
            })
            return
          }
          cb(null, chunk)
        },
      })
      const hashAndCountRaw = new Transform({
        transform(chunk: Buffer, _enc, cb) {
          writtenRaw += chunk.length
          hash.update(chunk)
          cb(null, chunk)
        },
      })
      try {
        if (item.compression === 'gzip') {
          await pipeline(res, countDownload, zlib.createGunzip(), hashAndCountRaw, fs.createWriteStream(tempPath, { flags: 'w' }))
        } else {
          await pipeline(res, countDownload, hashAndCountRaw, fs.createWriteStream(tempPath, { flags: 'w' }))
        }
        if (attemptBytes !== expectedWindowBytes || writtenRaw !== item.rawLength) {
          throw makeFailure('Streamed range length mismatch', 'UPDATE_INCOMPLETE')
        }
        const actualHash = hash.digest('hex').toUpperCase()
        if (actualHash !== item.hash) {
          throw new Error(`SHA-256 mismatch for streamed item ${item.key}`)
        }
        await fsp.rm(item.destinationPath, { force: true })
        await fsp.rename(tempPath, item.destinationPath)
      } catch (err) {
        if (attemptBytes > 0) onBytes(-attemptBytes)
        await fsp.rm(tempPath, { force: true }).catch(() => {})
        throw err
      }
    }, attempts, delay)
    return
  }

  // Coalesced bounded window (<= 12 MB): read once, slice each item, verify SHA-256, persist to disk.
  const windowBuffer = await withRetries(async () => {
    let attemptBytes = 0
    await pauseGate?.waitIfPaused()
    const res = await openHttpResponse(
      packUrl,
      { Accept: 'application/octet-stream', Range: `bytes=${window.start}-${window.end}` },
      timeoutMs,
      0,
      pauseGate,
      netOptions,
    )
    const status = res.statusCode || 0
    if (status !== 206) {
      res.resume()
      throw makeFailure(`Server returned HTTP ${status} for Range request`, 'RANGE_UNSUPPORTED', status)
    }
    const chunks: Buffer[] = []
    try {
      for await (const chunk of res) {
        const buf = Buffer.from(chunk)
        attemptBytes += buf.length
        onBytes(buf.length)
        chunks.push(buf)
        if (pauseGate?.paused) await pauseGate.waitIfPaused()
      }
      if (attemptBytes !== expectedWindowBytes) {
        throw makeFailure('Range response truncated', 'UPDATE_INCOMPLETE')
      }
      return Buffer.concat(chunks, expectedWindowBytes)
    } catch (err) {
      if (attemptBytes > 0) onBytes(-attemptBytes)
      throw err
    }
  }, attempts, delay)

  for (const item of window.items) {
    await cooperativeYield(pauseGate)
    const relStart = item.packOffset - window.start
    const slice = windowBuffer.subarray(relStart, relStart + item.packLength)
    const raw = item.compression === 'gzip' ? await gunzipAsync(slice) : slice
    await writeVerifiedBytes(item.destinationPath, raw, item.rawLength, item.hash)
  }
}

async function writeChunkToStream(stream: nodeFs.WriteStream, chunk: Buffer): Promise<void> {
  if (!stream.write(chunk)) {
    await new Promise<void>((resolve, reject) => {
      const onDrain = () => {
        stream.removeListener('error', onError)
        resolve()
      }
      const onError = (err: Error) => {
        stream.removeListener('drain', onDrain)
        reject(err)
      }
      stream.once('drain', onDrain)
      stream.once('error', onError)
    })
  }
}

async function copySliceWithHash(
  sourceHandle: nodeFs.promises.FileHandle,
  sourceOffset: number,
  length: number,
  outputStream: nodeFs.WriteStream,
  wholeHash: crypto.Hash,
  pauseGate?: UpdateDownloadGate,
): Promise<string> {
  const blockHash = crypto.createHash('sha256')
  const buffer = Buffer.allocUnsafe(Math.min(1024 * 1024, Math.max(1, length)))
  let remaining = length
  let cursor = sourceOffset
  while (remaining > 0) {
    const toRead = Math.min(remaining, buffer.length)
    const { bytesRead } = await sourceHandle.read(buffer, 0, toRead, cursor)
    if (bytesRead === 0) throw new Error('Unexpected EOF reading local ASAR block')
    const view = bytesRead === buffer.length ? buffer : buffer.subarray(0, bytesRead)
    blockHash.update(view)
    wholeHash.update(view)
    await writeChunkToStream(outputStream, Buffer.from(view))
    cursor += bytesRead
    remaining -= bytesRead
    await cooperativeYield(pauseGate)
  }
  return blockHash.digest('hex').toUpperCase()
}

async function assembleAsar({
  localAsarPath,
  localIndex,
  asarMeta,
  headerBlobPath,
  blobsDir,
  targetAsarPath,
  pauseGate,
}: {
  localAsarPath: string
  localIndex: LocalAsarBlockIndex | null
  asarMeta: IncrementalManifest['Asar']
  headerBlobPath: string
  blobsDir: string
  targetAsarPath: string
  pauseGate?: UpdateDownloadGate
}): Promise<void> {
  await fsp.mkdir(path.dirname(targetAsarPath), { recursive: true })
  const tempAsarPath = `${targetAsarPath}.tmp`
  const wholeHash = crypto.createHash('sha256')
  let totalWritten = 0

  const headerBytes = await fsp.readFile(headerBlobPath)
  const actualHeaderHash = crypto.createHash('sha256').update(headerBytes).digest('hex').toUpperCase()
  if (headerBytes.length !== asarMeta.HeaderRawLength || actualHeaderHash !== asarMeta.HeaderHash) {
    throw new Error('Staged ASAR header integrity check failed')
  }

  const localHandle = localIndex ? await fsp.open(localAsarPath, 'r') : null
  const outStream = fs.createWriteStream(tempAsarPath, { flags: 'w' })
  try {
    wholeHash.update(headerBytes)
    await writeChunkToStream(outStream, headerBytes)
    totalWritten += headerBytes.length

    for (const block of asarMeta.Blocks) {
      const localBlock = localIndex?.byHash.get(block.Hash)
      if (localHandle && localBlock && localBlock.length === block.Length) {
        const copiedHash = await copySliceWithHash(localHandle, localBlock.fileOffset, block.Length, outStream, wholeHash, pauseGate)
        if (copiedHash !== block.Hash) {
          throw new Error(`Local ASAR block corrupted for hash ${block.Hash}`)
        }
        totalWritten += block.Length
      } else {
        const blobPath = path.join(blobsDir, `${block.Hash}.bin`)
        const blobHandle = await fsp.open(blobPath, 'r')
        try {
          const copiedHash = await copySliceWithHash(blobHandle, 0, block.Length, outStream, wholeHash, pauseGate)
          if (copiedHash !== block.Hash) {
            throw new Error(`Downloaded ASAR block integrity mismatch for hash ${block.Hash}`)
          }
          totalWritten += block.Length
        } finally {
          await blobHandle.close()
        }
      }
    }

    await new Promise<void>((resolve, reject) => {
      outStream.once('error', reject)
      outStream.end(resolve)
    })
  } catch (err) {
    outStream.destroy()
    await fsp.rm(tempAsarPath, { force: true }).catch(() => {})
    throw err
  } finally {
    await localHandle?.close()
  }

  const finalHash = wholeHash.digest('hex').toUpperCase()
  if (totalWritten !== asarMeta.Length || finalHash !== asarMeta.Hash) {
    await fsp.rm(tempAsarPath, { force: true }).catch(() => {})
    throw new Error(`Reconstructed ASAR verification failed (expected ${asarMeta.Hash}, got ${finalHash})`)
  }
  await fsp.rm(targetAsarPath, { force: true })
  await fsp.rename(tempAsarPath, targetAsarPath)
}

async function indexLocalFileChunks(
  filePath: string,
  chunkSize: number,
  pauseGate?: UpdateDownloadGate,
): Promise<Map<string, { fileOffset: number; length: number }> | null> {
  let stat: nodeFs.Stats
  try {
    stat = await fsp.lstat(filePath)
  } catch {
    return null
  }
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size === 0 || chunkSize <= 0) return null
  const handle = await fsp.open(filePath, 'r')
  const byHash = new Map<string, { fileOffset: number; length: number }>()
  try {
    const buffer = Buffer.allocUnsafe(chunkSize)
    let offset = 0
    while (offset < stat.size) {
      const toRead = Math.min(chunkSize, stat.size - offset)
      let filled = 0
      while (filled < toRead) {
        const { bytesRead } = await handle.read(buffer, filled, toRead - filled, offset + filled)
        if (bytesRead === 0) break
        filled += bytesRead
      }
      if (filled === 0) break
      const view = filled === buffer.length ? buffer : buffer.subarray(0, filled)
      const hash = crypto.createHash('sha256').update(view).digest('hex').toUpperCase()
      if (!byHash.has(hash)) {
        byHash.set(hash, { fileOffset: offset, length: filled })
      }
      offset += filled
      await cooperativeYield(pauseGate)
    }
    return byHash
  } catch {
    return null
  } finally {
    await handle.close()
  }
}

async function assembleChunkedFile({
  localFilePath,
  localChunks,
  fileMeta,
  blobsDir,
  targetPath,
  pauseGate,
}: {
  localFilePath: string
  localChunks: Map<string, { fileOffset: number; length: number }> | null
  fileMeta: PackedFileDescriptor
  blobsDir: string
  targetPath: string
  pauseGate?: UpdateDownloadGate
}): Promise<void> {
  const chunks = fileMeta.Chunks
  if (!chunks || chunks.length === 0) throw new Error(`Missing chunk list for ${fileMeta.Name}`)
  await fsp.mkdir(path.dirname(targetPath), { recursive: true })
  const tempPath = `${targetPath}.tmp`
  const wholeHash = crypto.createHash('sha256')
  let totalWritten = 0

  const localHandle = localChunks ? await fsp.open(localFilePath, 'r') : null
  const outStream = fs.createWriteStream(tempPath, { flags: 'w' })
  try {
    for (const chunk of chunks) {
      const localMatch = localChunks?.get(chunk.Hash)
      if (localHandle && localMatch && localMatch.length === chunk.Length) {
        const copiedHash = await copySliceWithHash(localHandle, localMatch.fileOffset, chunk.Length, outStream, wholeHash, pauseGate)
        if (copiedHash !== chunk.Hash) {
          throw new Error(`Local chunk corrupted for ${fileMeta.Name} at offset ${chunk.Offset}`)
        }
        totalWritten += chunk.Length
      } else {
        const blobPath = path.join(blobsDir, `${chunk.Hash}.bin`)
        const blobHandle = await fsp.open(blobPath, 'r')
        try {
          const copiedHash = await copySliceWithHash(blobHandle, 0, chunk.Length, outStream, wholeHash, pauseGate)
          if (copiedHash !== chunk.Hash) {
            throw new Error(`Downloaded chunk integrity mismatch for ${fileMeta.Name} at offset ${chunk.Offset}`)
          }
          totalWritten += chunk.Length
        } finally {
          await blobHandle.close()
        }
      }
    }

    await new Promise<void>((resolve, reject) => {
      outStream.once('error', reject)
      outStream.end(resolve)
    })
  } catch (err) {
    outStream.destroy()
    await fsp.rm(tempPath, { force: true }).catch(() => {})
    throw err
  } finally {
    await localHandle?.close()
  }

  const finalHash = wholeHash.digest('hex').toUpperCase()
  if (totalWritten !== fileMeta.Length || finalHash !== fileMeta.Hash) {
    await fsp.rm(tempPath, { force: true }).catch(() => {})
    throw new Error(`Reconstructed file verification failed for ${fileMeta.Name}`)
  }
  await fsp.rm(targetPath, { force: true })
  await fsp.rename(tempPath, targetPath)
}

async function readLocalUpdateManifest(installDir: string): Promise<UpdateManifest | null> {
  try {
    const raw = await fsp.readFile(path.join(installDir, UPDATE_MANIFEST_RELATIVE_NAME), 'utf8')
    const parsed = JSON.parse(raw) as UpdateManifest
    if (parsed?.FormatVersion !== 1 || !Array.isArray(parsed.Files)) return null
    return parsed
  } catch {
    return null
  }
}

async function isLocalEntryPresentAndSized(installDir: string, entry: UpdateManifestEntry): Promise<boolean> {
  try {
    const stat = await fsp.lstat(path.join(installDir, entry.Name))
    return stat.isFile() && !stat.isSymbolicLink() && stat.size === entry.Length
  } catch {
    return false
  }
}

async function getWindowsCurrentUserSid(): Promise<string> {
  if (cachedWindowsUserSid) return cachedWindowsUserSid
  const systemRoot = process.env.SystemRoot || 'C:\\Windows'
  const whoami = path.join(systemRoot, 'System32', 'whoami.exe')
  const { stdout } = await execFileAsync(whoami, ['/user', '/fo', 'csv', '/nh'], { windowsHide: true, timeout: 5_000 })
  const match = /"(S-\d+(?:-\d+)+)"\s*$/.exec(String(stdout || '').trim())
  if (!match) {
    throw new Error('Could not resolve current Windows user SID')
  }
  cachedWindowsUserSid = match[1]
  return cachedWindowsUserSid
}

export async function restrictDirectoryPermissions(dirPath: string): Promise<void> {
  const resolved = path.resolve(dirPath)
  const stat = await fsp.lstat(resolved)
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error(`Refusing to adjust permissions on non-regular directory: ${resolved}`)
  }
  if (process.platform !== 'win32') {
    await fsp.chmod(resolved, 0o700)
    return
  }
  const userSid = await getWindowsCurrentUserSid()
  const systemRoot = process.env.SystemRoot || 'C:\\Windows'
  const icacls = path.join(systemRoot, 'System32', 'icacls.exe')
  await execFileAsync(
    icacls,
    [resolved, '/inheritance:r', '/grant:r', `*${userSid}:(OI)(CI)F`, '*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F'],
    { windowsHide: true, timeout: 10_000 },
  )
}

async function readRegularFile(filePath: string, maxBytes: number): Promise<Buffer> {
  const lstat = await fsp.lstat(filePath)
  if (!lstat.isFile() || lstat.isSymbolicLink() || lstat.size > maxBytes) {
    throw new Error(`Invalid regular file: ${filePath}`)
  }
  const handle = await fsp.open(filePath, 'r')
  try {
    const fstat = await handle.stat()
    if (!fstat.isFile() || fstat.size > maxBytes) {
      throw new Error(`Invalid file size: ${filePath}`)
    }
    const targetLen = fstat.size
    const buffer = Buffer.allocUnsafe(targetLen)
    let offset = 0
    while (offset < targetLen) {
      const { bytesRead } = await handle.read(buffer, offset, targetLen - offset, offset)
      if (bytesRead === 0) throw new Error(`Unexpected EOF reading ${filePath}`)
      offset += bytesRead
    }
    const extra = Buffer.allocUnsafe(1)
    const { bytesRead: trailing } = await handle.read(extra, 0, 1, offset)
    if (trailing > 0) throw new Error(`File grew while reading: ${filePath}`)
    return buffer
  } finally {
    await handle.close()
  }
}

async function sha256File(filePath: string, expectedLength: number): Promise<string | null> {
  let handle: nodeFs.promises.FileHandle | undefined
  try {
    const lstat = await fsp.lstat(filePath)
    if (!lstat.isFile() || lstat.isSymbolicLink() || lstat.size !== expectedLength) return null
    handle = await fsp.open(filePath, 'r')
    const fstat = await handle.stat()
    if (!fstat.isFile() || fstat.size !== expectedLength) return null
    const hash = crypto.createHash('sha256')
    const buffer = Buffer.allocUnsafe(Math.min(1024 * 1024, Math.max(1, expectedLength)))
    let totalRead = 0
    while (totalRead < expectedLength) {
      const toRead = Math.min(buffer.length, expectedLength - totalRead)
      const { bytesRead } = await handle.read(buffer, 0, toRead, totalRead)
      if (bytesRead === 0) return null
      hash.update(bytesRead === buffer.length ? buffer : buffer.subarray(0, bytesRead))
      totalRead += bytesRead
    }
    const extra = Buffer.allocUnsafe(1)
    const { bytesRead: trailing } = await handle.read(extra, 0, 1, totalRead)
    if (trailing > 0) return null
    return hash.digest('hex').toUpperCase()
  } catch {
    return null
  } finally {
    await handle?.close().catch(() => {})
  }
}

async function collectRegularFiles(rootDir: string): Promise<Set<string> | null> {
  const rootStat = await fsp.lstat(rootDir)
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) return null
  const files = new Set<string>()
  const stack: Array<{ dir: string; prefix: string }> = [{ dir: rootDir, prefix: '' }]
  while (stack.length > 0) {
    const current = stack.pop()!
    const entries = await fsp.readdir(current.dir, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.isSymbolicLink()) return null
      const fullPath = path.join(current.dir, entry.name)
      const stat = await fsp.lstat(fullPath)
      if (stat.isSymbolicLink()) return null
      const rel = current.prefix ? `${current.prefix}\\${entry.name}` : entry.name
      if (stat.isDirectory()) {
        stack.push({ dir: fullPath, prefix: rel })
      } else if (stat.isFile()) {
        files.add(rel.toLowerCase())
      } else {
        return null
      }
    }
  }
  return files
}

export async function readStagedIncrementalPlan(
  stageDir: string,
  expectedVersion?: string,
  expectedManifestHash?: string,
  options: Pick<ValidateIncrementalManifestOptions, 'installedVersion' | 'nowMs'> = {},
): Promise<IncrementalStagePlan | null> {
  try {
    const stageStat = await fsp.lstat(stageDir)
    if (!stageStat.isDirectory() || stageStat.isSymbolicLink()) return null
    const readyRaw = (await readRegularFile(path.join(stageDir, INCREMENTAL_READY_FILE_NAME), MAX_STAGE_METADATA_BYTES)).toString('utf8')
    const ready = JSON.parse(readyRaw)
    const planRaw = (await readRegularFile(path.join(stageDir, INCREMENTAL_PLAN_FILE_NAME), MAX_STAGE_METADATA_BYTES)).toString('utf8')
    const plan = JSON.parse(planRaw) as IncrementalStagePlan
    if (
      plan?.FormatVersion !== 1 ||
      ready?.FormatVersion !== 1 ||
      ready?.TargetVersion !== plan.TargetVersion ||
      typeof plan.TargetVersion !== 'string' ||
      !/^\d+\.\d+\.\d+$/.test(plan.TargetVersion) ||
      typeof plan.InstallDir !== 'string' ||
      !path.isAbsolute(plan.InstallDir) ||
      !Array.isArray(plan.StagedFiles) ||
      plan.StagedFiles.length === 0 ||
      !Array.isArray(plan.RemovedFiles) ||
      !plan.Stats ||
      typeof plan.Stats !== 'object'
    ) {
      return null
    }
    const localManifest = options.installedVersion ? null : await readLocalUpdateManifest(plan.InstallDir)
    const installedVersion = options.installedVersion || localManifest?.Version
    const envelope = await readRegularFile(path.join(stageDir, WINDOWS_UPDATE_SIGNATURE_NAME), MAX_WINDOWS_UPDATE_SIGNATURE_BYTES)
    const metadata = verifyWindowsUpdateSignature(envelope, expectedVersion ?? plan.TargetVersion, {
      installedVersion,
      nowMs: options.nowMs,
    })
    if (metadata.Version !== plan.TargetVersion ||
        (expectedManifestHash && metadata.IncrementalManifestSha256 !== expectedManifestHash)) return null
    const compressed = await readRegularFile(path.join(stageDir, INCREMENTAL_MANIFEST_NAME), MAX_COMPRESSED_MANIFEST_BYTES)
    const manifest = await readAuthenticatedManifest(compressed, metadata.IncrementalManifestSha256, metadata.Version, {
      installedVersion,
      expectedNonce: metadata.Nonce,
      nowMs: options.nowMs,
    })
    if (typeof plan.ManifestNonce !== 'string' || plan.ManifestNonce !== manifest.Nonce) return null
    if (typeof ready.ManifestNonce !== 'string' || ready.ManifestNonce !== manifest.Nonce) return null
    const payloadDir = path.join(stageDir, 'payload')
    const actualPayloadFiles = await collectRegularFiles(payloadDir)
    if (!actualPayloadFiles) return null
    const manifestBytes = Buffer.from(JSON.stringify(manifest.Manifest, null, 2) + '\n')
    const received = await readRegularFile(path.join(payloadDir, UPDATE_MANIFEST_RELATIVE_NAME), MAX_MANIFEST_BYTES)
    if (!received.equals(manifestBytes)) return null
    const manifestName = UPDATE_MANIFEST_RELATIVE_NAME.toLowerCase()
    const expected = new Map(manifest.Manifest.Files.map(file => [file.Name.toLowerCase(), file]))
    expected.set(manifestName, {
      Name: UPDATE_MANIFEST_RELATIVE_NAME,
      Length: manifestBytes.length,
      Hash: sha256(manifestBytes).toUpperCase(),
    })
    const seenRemoved = new Set<string>()
    for (const removed of plan.RemovedFiles) {
      assertSafeRelativePath(removed)
      const lower = removed.toLowerCase()
      if (seenRemoved.has(lower) || expected.has(lower)) return null
      seenRemoved.add(lower)
    }
    const seen = new Set<string>()
    for (const file of plan.StagedFiles) {
      assertSafeRelativePath(file.Name)
      const name = file.Name.toLowerCase()
      const entry = expected.get(name)
      if (!entry || seen.has(name) || file.Name !== entry.Name || file.Length !== entry.Length || file.Hash !== entry.Hash) return null
      seen.add(name)
      const actualHash = await sha256File(path.join(payloadDir, file.Name), file.Length)
      if (!actualHash || actualHash !== entry.Hash) return null
    }
    if (!seen.has(manifestName) || seen.size !== actualPayloadFiles.size) return null
    return plan
  } catch {
    return null
  }
}

export async function prepareIncrementalUpdate(options: IncrementalStageOptions): Promise<IncrementalStageResult> {
  const installDir = path.resolve(options.installDir)
  const stageDir = path.resolve(options.stageDir || getIncrementalStageDir(installDir))
  const timeoutMs = options.timeoutMs || 45_000
  const attempts = options.attempts || 3
  const delay = options.delay || (ms => new Promise(resolve => setTimeout(resolve, ms)))
  const onProgress = options.onProgress || (() => {})
  const pauseGate = options.pauseGate

  const localManifest = await readLocalUpdateManifest(installDir)
  if (!localManifest) {
    return { ok: false, fallbackToFull: true, reason: 'Local installation has no update-manifest.json yet' }
  }
  const installedVersion = options.installedVersion || localManifest.Version

  const baseUrl = (options.releaseBaseUrl || getIncrementalReleaseBaseUrl(options.targetVersion)).replace(/\/+$/, '')
  const manifestUrl = `${baseUrl}/${INCREMENTAL_MANIFEST_NAME}`
  const netOptions: IncrementalNetworkOptions = {
    allowUrl: options.releaseBaseUrl ? undefined : allowIncrementalReleaseUrl,
    tlsPinning: options.tlsPinning,
  }

  let manifest: IncrementalManifest
  let envelope: Buffer
  let compressed: Buffer
  let manifestHash: string
  let releaseAuthenticated = false
  try {
    onProgress(0, 0, 0)
    const signed = options.signedRelease
      ? {
          envelope: options.signedRelease,
          metadata: verifyWindowsUpdateSignature(options.signedRelease, options.targetVersion, {
            installedVersion,
            nowMs: options.nowMs,
          }),
        }
      : await fetchWindowsUpdateMetadata({ ...options, installedVersion })
    releaseAuthenticated = true
    envelope = signed.envelope
    manifestHash = signed.metadata.IncrementalManifestSha256
    compressed = await fetchBuffer(manifestUrl, timeoutMs, attempts, delay, MAX_COMPRESSED_MANIFEST_BYTES, pauseGate, netOptions)
    manifest = await readAuthenticatedManifest(compressed, manifestHash, options.targetVersion, {
      installedVersion,
      expectedNonce: signed.metadata.Nonce,
      nowMs: options.nowMs,
    })
  } catch (error) {
    const err = error as RequestFailure
    const fallbackToFull = releaseAuthenticated && (
      err.code === 'MANIFEST_EXPIRED' ||
      err.code === 'HTTP_404' ||
      err.code === 'HTTP_ERROR' ||
      isTemporaryError(err)
    )
    return { ok: false, fallbackToFull, reason: `Incremental manifest unavailable: ${err.message}` }
  }

  const localByName = new Map<string, UpdateManifestEntry>()
  for (const file of localManifest.Files) {
    localByName.set(file.Name.toLowerCase(), file)
  }

  const payloadDir = path.join(stageDir, 'payload')
  const blobsDir = path.join(stageDir, 'blobs')

  // 1. Diff non-ASAR external files against local manifest (plus check on-disk presence & size).
  const externalToDownload: PackedFileDescriptor[] = []
  let externalFilesKept = 0
  for (let i = 0; i < manifest.Files.length; i++) {
    if (pauseGate?.paused || (i > 0 && i % 32 === 0)) {
      await cooperativeYield(pauseGate)
    }
    const file = manifest.Files[i]
    const prev = localByName.get(file.Name.toLowerCase())
    if (
      prev &&
      prev.Hash === file.Hash &&
      prev.Length === file.Length &&
      (await isLocalEntryPresentAndSized(installDir, file))
    ) {
      externalFilesKept++
    } else {
      externalToDownload.push(file)
    }
  }

  // 2. Check whether app.asar changed; if so, diff individual ASAR blocks via local ASAR header.
  const localAsarPath = path.join(installDir, ASAR_RELATIVE_NAME)
  const localAsarManifestEntry = localByName.get(ASAR_RELATIVE_NAME.toLowerCase())
  const asarUnchanged = Boolean(
    localAsarManifestEntry &&
      localAsarManifestEntry.Hash === manifest.Asar.Hash &&
      localAsarManifestEntry.Length === manifest.Asar.Length &&
      (await isLocalEntryPresentAndSized(installDir, {
        Name: ASAR_RELATIVE_NAME,
        Length: manifest.Asar.Length,
        Hash: manifest.Asar.Hash,
      })),
  )

  // If this exact target version is already staged and verified, reuse it immediately.
  const alreadyStaged = await readStagedIncrementalPlan(stageDir, manifest.Version, manifestHash, {
    installedVersion,
    nowMs: options.nowMs,
  })
  if (alreadyStaged && path.resolve(alreadyStaged.InstallDir).toLowerCase() === installDir.toLowerCase()) {
    const stagedSet = new Set(alreadyStaged.StagedFiles.map(f => f.Name.toLowerCase()))
    const hasAllNeeded =
      externalToDownload.every(f => stagedSet.has(f.Name.toLowerCase())) &&
      (asarUnchanged || stagedSet.has(ASAR_RELATIVE_NAME.toLowerCase()))
    if (hasAllNeeded) {
      await restrictDirectoryPermissions(stageDir)
      onProgress(100, alreadyStaged.Stats.DownloadBytes || 1, alreadyStaged.Stats.DownloadBytes || 1)
      return { ok: true, stageDir, plan: alreadyStaged, manifestHash }
    }
  }

  const localAsarIndex = asarUnchanged ? null : await indexLocalAsar(localAsarPath)
  const missingAsarBlobs = new Map<string, RangeSliceItem>()
  let asarBlocksReused = 0
  let asarBlocksDownloaded = 0

  if (!asarUnchanged) {
    for (const block of manifest.Asar.Blocks) {
      const localBlock = localAsarIndex?.byHash.get(block.Hash)
      if (localBlock && localBlock.length === block.Length) {
        asarBlocksReused++
      } else {
        asarBlocksDownloaded++
        if (!missingAsarBlobs.has(block.Hash)) {
          missingAsarBlobs.set(block.Hash, {
            key: `asar-block:${block.Hash}`,
            packOffset: block.PackOffset,
            packLength: block.PackLength,
            rawLength: block.Length,
            hash: block.Hash,
            compression: block.Compression,
            destinationPath: path.join(blobsDir, `${block.Hash}.bin`),
          })
        }
      }
    }
  }

  const headerBlobPath = path.join(blobsDir, 'asar-header.bin')
  const itemsToFetch: RangeSliceItem[] = []
  if (!asarUnchanged) {
    itemsToFetch.push({
      key: 'asar-header',
      packOffset: manifest.Asar.HeaderPackOffset,
      packLength: manifest.Asar.HeaderPackLength,
      rawLength: manifest.Asar.HeaderRawLength,
      hash: manifest.Asar.HeaderHash,
      compression: manifest.Asar.HeaderCompression,
      destinationPath: headerBlobPath,
    })
    itemsToFetch.push(...missingAsarBlobs.values())
  }

  const zeroByteExternalFiles: PackedFileDescriptor[] = []
  const chunkedExternalPlans: Array<{
    file: PackedFileDescriptor
    localPath: string
    localChunks: Map<string, { fileOffset: number; length: number }> | null
  }> = []
  const missingBlobs = new Map<string, RangeSliceItem>(missingAsarBlobs)
  let externalChunksReused = 0
  let externalChunksDownloaded = 0

  for (const file of externalToDownload) {
    if (file.Length === 0) {
      zeroByteExternalFiles.push(file)
      continue
    }
    if (file.Chunks && file.Chunks.length > 0) {
      const localPath = path.join(installDir, file.Name)
      const chunkSize = file.Chunks[0].Length
      const localChunks = await indexLocalFileChunks(localPath, chunkSize, pauseGate)
      for (const chunk of file.Chunks) {
        const localMatch = localChunks?.get(chunk.Hash)
        if (localMatch && localMatch.length === chunk.Length) {
          externalChunksReused++
        } else {
          externalChunksDownloaded++
          if (!missingBlobs.has(chunk.Hash)) {
            missingBlobs.set(chunk.Hash, {
              key: `chunk:${chunk.Hash}`,
              packOffset: chunk.PackOffset,
              packLength: chunk.PackLength,
              rawLength: chunk.Length,
              hash: chunk.Hash,
              compression: chunk.Compression,
              destinationPath: path.join(blobsDir, `${chunk.Hash}.bin`),
            })
          }
        }
      }
      chunkedExternalPlans.push({ file, localPath, localChunks })
      continue
    }
    itemsToFetch.push({
      key: `file:${file.Name}`,
      packOffset: file.PackOffset,
      packLength: file.PackLength,
      rawLength: file.Length,
      hash: file.Hash,
      compression: file.Compression,
      destinationPath: path.join(payloadDir, file.Name),
    })
  }
  for (const [hash, item] of missingBlobs) {
    if (!missingAsarBlobs.has(hash)) {
      itemsToFetch.push(item)
    }
  }

  const windows = planByteRanges(itemsToFetch)
  const totalDownloadBytes = windows.reduce((sum, w) => sum + (w.end - w.start + 1), 0)

  if (options.maxDownloadBytes && totalDownloadBytes > options.maxDownloadBytes) {
    return {
      ok: false,
      fallbackToFull: true,
      reason: `Incremental delta (${totalDownloadBytes} bytes) exceeds configured limit (${options.maxDownloadBytes} bytes)`,
    }
  }
  if (
    options.fullInstallerSize &&
    options.fullInstallerSize > 0 &&
    totalDownloadBytes > options.fullInstallerSize * MAX_INCREMENTAL_RATIO
  ) {
    return {
      ok: false,
      fallbackToFull: true,
      reason: `Incremental delta (${totalDownloadBytes} bytes) is close to full installer size (${options.fullInstallerSize} bytes)`,
    }
  }

  // Reject symlinks/junctions before clearing staging directory
  try {
    const existingStage = await fsp.lstat(stageDir)
    if (existingStage.isSymbolicLink()) {
      return { ok: false, fallbackToFull: true, reason: 'Staging directory is a symbolic link' }
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      return { ok: false, fallbackToFull: true, reason: 'Unable to inspect staging directory' }
    }
  }
  // Prepare clean staging directory with restricted permissions before writing payload files
  try {
    await fsp.mkdir(path.dirname(stageDir), { recursive: true, mode: 0o700 })
    await fsp.rm(stageDir, { recursive: true, force: true })
    await fsp.mkdir(stageDir, { mode: 0o700 })
    await restrictDirectoryPermissions(stageDir)
    await fsp.mkdir(payloadDir, { recursive: true, mode: 0o700 })
    await fsp.mkdir(blobsDir, { recursive: true, mode: 0o700 })
  } catch (err) {
    await fsp.rm(stageDir, { recursive: true, force: true }).catch(() => {})
    return { ok: false, fallbackToFull: true, reason: `Unable to initialize secure staging directory: ${(err as Error).message}` }
  }

  const packUrl = `${baseUrl}/${manifest.PackFileName}`
  let downloadedBytes = 0
  const emitDownloadProgress = () => {
    const pct = totalDownloadBytes > 0 ? Math.min(90, Math.floor((downloadedBytes / totalDownloadBytes) * 90)) : 90
    onProgress(pct, Math.max(0, downloadedBytes), totalDownloadBytes)
  }

  try {
    emitDownloadProgress()
    for (const window of windows) {
      await cooperativeYield(pauseGate)
      await downloadWindowRange(packUrl, window, timeoutMs, attempts, delay, delta => {
        downloadedBytes += delta
        emitDownloadProgress()
      }, pauseGate, netOptions)
    }

    for (const emptyFile of zeroByteExternalFiles) {
      await writeVerifiedBytes(path.join(payloadDir, emptyFile.Name), Buffer.alloc(0), 0, emptyFile.Hash)
    }

    if (chunkedExternalPlans.length > 0) {
      onProgress(91, totalDownloadBytes, totalDownloadBytes)
      for (const chunkPlan of chunkedExternalPlans) {
        await assembleChunkedFile({
          localFilePath: chunkPlan.localPath,
          localChunks: chunkPlan.localChunks,
          fileMeta: chunkPlan.file,
          blobsDir,
          targetPath: path.join(payloadDir, chunkPlan.file.Name),
          pauseGate,
        })
      }
    }

    if (!asarUnchanged) {
      onProgress(94, totalDownloadBytes, totalDownloadBytes)
      await assembleAsar({
        localAsarPath,
        localIndex: localAsarIndex,
        asarMeta: manifest.Asar,
        headerBlobPath,
        blobsDir,
        targetAsarPath: path.join(payloadDir, ASAR_RELATIVE_NAME),
        pauseGate,
      })
    }

    // Write the new resources/update-manifest.json into staging payload
    const manifestJsonText = JSON.stringify(manifest.Manifest, null, 2) + '\n'
    const manifestBuf = Buffer.from(manifestJsonText, 'utf8')
    const installedManifestHash = sha256(manifestBuf).toUpperCase()
    const stagedManifestPath = path.join(payloadDir, UPDATE_MANIFEST_RELATIVE_NAME)
    await fsp.mkdir(path.dirname(stagedManifestPath), { recursive: true })
    await fsp.writeFile(stagedManifestPath, manifestBuf)

    // Remove temporary blobs dir now that app.asar is reconstructed & verified
    await fsp.rm(blobsDir, { recursive: true, force: true })

    const incomingNames = new Set(manifest.Manifest.Files.map(f => f.Name.toLowerCase()))
    const removedFiles = localManifest.Files
      .filter(f => !incomingNames.has(f.Name.toLowerCase()))
      .map(f => f.Name)

    const stagedFiles: UpdateManifestEntry[] = [
      ...externalToDownload.map(f => ({ Name: f.Name, Length: f.Length, Hash: f.Hash })),
      ...(!asarUnchanged ? [{ Name: ASAR_RELATIVE_NAME, Length: manifest.Asar.Length, Hash: manifest.Asar.Hash }] : []),
      { Name: UPDATE_MANIFEST_RELATIVE_NAME, Length: manifestBuf.length, Hash: installedManifestHash },
    ]

    const plan: IncrementalStagePlan = {
      FormatVersion: 1,
      TargetVersion: manifest.Version,
      InstallDir: installDir,
      ManifestNonce: manifest.Nonce,
      ManifestIssuedAt: manifest.IssuedAt,
      ManifestExpiresAt: manifest.ExpiresAt,
      StagedFiles: stagedFiles,
      RemovedFiles: removedFiles,
      Stats: {
        DownloadBytes: totalDownloadBytes,
        AsarBlocksReused: asarBlocksReused,
        AsarBlocksDownloaded: asarBlocksDownloaded,
        ExternalFilesKept: externalFilesKept,
        ExternalFilesDownloaded: externalToDownload.length,
        ExternalChunksReused: externalChunksReused,
        ExternalChunksDownloaded: externalChunksDownloaded,
      },
    }

    const planPath = path.join(stageDir, INCREMENTAL_PLAN_FILE_NAME)
    await fsp.writeFile(path.join(stageDir, WINDOWS_UPDATE_SIGNATURE_NAME), envelope)
    await fsp.writeFile(path.join(stageDir, INCREMENTAL_MANIFEST_NAME), compressed)
    await fsp.writeFile(planPath, JSON.stringify(plan, null, 2) + '\n', 'utf8')
    const readyTemp = path.join(stageDir, `${INCREMENTAL_READY_FILE_NAME}.tmp`)
    const readyPath = path.join(stageDir, INCREMENTAL_READY_FILE_NAME)
    await fsp.writeFile(
      readyTemp,
      JSON.stringify({
        FormatVersion: 1,
        TargetVersion: manifest.Version,
        ManifestNonce: manifest.Nonce,
        StagedAt: new Date().toISOString(),
      }, null, 2) + '\n',
      'utf8',
    )
    await fsp.rename(readyTemp, readyPath)

    onProgress(100, totalDownloadBytes || 1, totalDownloadBytes || 1)
    return { ok: true, stageDir, plan, manifestHash }
  } catch (error) {
    await fsp.rm(stageDir, { recursive: true, force: true }).catch(() => {})
    const err = error as RequestFailure
    return {
      ok: false,
      fallbackToFull: true,
      reason: `Incremental update staging failed: ${err.message}`,
    }
  }
}
