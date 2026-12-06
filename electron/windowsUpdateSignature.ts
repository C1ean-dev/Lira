import { createHash, createPublicKey, verify } from 'node:crypto'

declare const __LIRA_WINDOWS_UPDATE_PUBLIC_KEYS__: string

export const WINDOWS_UPDATE_SIGNATURE_NAME = 'lira-win-x64-release.json'
export const MAX_WINDOWS_UPDATE_SIGNATURE_BYTES = 8 * 1024

export interface WindowsUpdateMetadata {
  FormatVersion: 1
  Version: string
  Installer: { Name: string; Length: number; Sha256: string }
  IncrementalManifestSha256: string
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

export function verifyWindowsUpdateSignature(envelope: Buffer, expectedVersion: string): WindowsUpdateMetadata {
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
  return metadata
}
