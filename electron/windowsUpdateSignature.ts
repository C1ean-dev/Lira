import { createHash, createPublicKey, verify } from 'node:crypto'
import { isNewerVersion, normalizeVersion } from '../src/utils/versionUtils'

declare const __LIRA_WINDOWS_UPDATE_PUBLIC_KEYS__: string

export const WINDOWS_UPDATE_SIGNATURE_NAME = 'lira-win-x64-release.json'
export const MAX_WINDOWS_UPDATE_SIGNATURE_BYTES = 8 * 1024
export const INCREMENTAL_MANIFEST_MAX_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const INCREMENTAL_MANIFEST_CLOCK_SKEW_MS = 5 * 60 * 1000
export const WINDOWS_UPDATE_NONCE_RE = /^[a-f0-9]{32,64}$/i
const UTC_ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/

export interface WindowsUpdateMetadata {
  FormatVersion: 1
  Version: string
  IssuedAt: string
  Nonce: string
  Installer: { Name: string; Length: number; Sha256: string }
  IncrementalManifestSha256: string
}

export interface VerifyWindowsUpdateOptions {
  installedVersion?: string
  nowMs?: number
  maxClockSkewMs?: number
}

export function parseUtcIsoTimestamp(value: unknown, label: string): number {
  if (typeof value !== 'string' || !UTC_ISO_TIMESTAMP_RE.test(value)) {
    throw new Error(`Invalid ${label} timestamp`)
  }
  const ms = Date.parse(value)
  if (!Number.isFinite(ms) || !new Date(ms).toISOString().startsWith(value.slice(0, 19))) {
    throw new Error(`Invalid ${label} timestamp`)
  }
  return ms
}

export function assertValidUpdateNonce(value: unknown, label = 'update nonce'): string {
  if (typeof value !== 'string' || !WINDOWS_UPDATE_NONCE_RE.test(value)) {
    throw new Error(`Invalid or missing ${label}`)
  }
  return value
}

export function assertNotFutureTimestamp(
  issuedAtMs: number,
  nowMs: number,
  maxClockSkewMs: number,
  label: string,
): void {
  if (issuedAtMs > nowMs + maxClockSkewMs) {
    throw new Error(`${label} IssuedAt is in the future`)
  }
}

export function assertNotDowngrade(targetVersion: string, installedVersion: string, label: string): void {
  const cleanInstalled = normalizeVersion(installedVersion)
  if (!cleanInstalled) {
    throw new Error(`Invalid installed version: ${installedVersion}`)
  }
  if (!isNewerVersion(targetVersion, cleanInstalled)) {
    throw new Error(`${label} version ${targetVersion} is not newer than installed version ${cleanInstalled}`)
  }
}

export function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

export function authenticateWindowsInstaller(
  installer: WindowsUpdateMetadata['Installer'],
  asset: { downloadUrl: string | null; assetDigest?: string; assetSize: number },
): string {
  if (asset.downloadUrl?.split('/').at(-1) !== encodeURIComponent(installer.Name) ||
      asset.assetDigest !== installer.Sha256 || asset.assetSize !== installer.Length) {
    throw new Error('GitHub asset does not match the signed Windows installer metadata')
  }
  return installer.Sha256
}

export function verifyWindowsUpdateSignature(
  envelope: Buffer,
  expectedVersion: string,
  options: VerifyWindowsUpdateOptions = {},
): WindowsUpdateMetadata {
  const configuredKeys = typeof __LIRA_WINDOWS_UPDATE_PUBLIC_KEYS__ === 'string'
    ? __LIRA_WINDOWS_UPDATE_PUBLIC_KEYS__.trim()
    : ''
  if (!configuredKeys) throw new Error('No trusted Windows update signing keys configured')
  if (envelope.length > MAX_WINDOWS_UPDATE_SIGNATURE_BYTES) throw new Error('Windows update signature is too large')

  const { Payload, Signature } = JSON.parse(envelope.toString('utf8'))
  if (typeof Payload !== 'string' || typeof Signature !== 'string') throw new Error('Invalid Windows update signature envelope')
  const payload = Buffer.from(Payload, 'base64')
  const signature = Buffer.from(Signature, 'base64')
  const valid = signature.length === 64 && configuredKeys.split(',').some(encoded => {
    const key = createPublicKey({ key: Buffer.from(encoded.trim(), 'base64'), type: 'spki', format: 'der' })
    return key.asymmetricKeyType === 'ed25519' && verify(null, payload, key, signature)
  })
  if (!valid) throw new Error('Invalid Windows update signature')

  const metadata = JSON.parse(payload.toString('utf8')) as WindowsUpdateMetadata
  const version = expectedVersion.trim().replace(/^v/i, '')
  const digest = /^[a-f0-9]{64}$/
  if (metadata?.FormatVersion !== 1 || !/^\d+\.\d+\.\d+$/.test(version) || metadata.Version !== version ||
      typeof metadata.Installer?.Name !== 'string' || !/^[A-Za-z0-9._ -]+\.exe$/.test(metadata.Installer.Name) ||
      !Number.isSafeInteger(metadata.Installer.Length) || metadata.Installer.Length <= 0 ||
      typeof metadata.Installer.Sha256 !== 'string' || !digest.test(metadata.Installer.Sha256) ||
      typeof metadata.IncrementalManifestSha256 !== 'string' || !digest.test(metadata.IncrementalManifestSha256)) {
    throw new Error('Invalid signed Windows update metadata or version mismatch')
  }
  const nowMs = options.nowMs ?? Date.now()
  const maxClockSkewMs = options.maxClockSkewMs ?? INCREMENTAL_MANIFEST_CLOCK_SKEW_MS
  const issuedAtMs = parseUtcIsoTimestamp(metadata.IssuedAt, 'Windows update metadata IssuedAt')
  assertNotFutureTimestamp(issuedAtMs, nowMs, maxClockSkewMs, 'Windows update metadata')
  assertValidUpdateNonce(metadata.Nonce, 'Windows update metadata nonce')
  if (options.installedVersion) {
    assertNotDowngrade(metadata.Version, options.installedVersion, 'Windows update metadata')
  }
  return metadata
}
