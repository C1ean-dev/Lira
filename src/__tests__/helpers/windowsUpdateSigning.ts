import { generateKeyPairSync } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { vi } from 'vitest'
import {
  createWindowsUpdateMetadata,
  signWindowsUpdateMetadata,
} from '../../../scripts/windows-update-signing.mjs'
import { WINDOWS_UPDATE_SIGNATURE_NAME } from '../../../electron/windowsUpdateSignature'

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
export const testWindowsUpdatePublicKey = publicKey.export({ format: 'der', type: 'spki' }).toString('base64')
const testPrivateKey = privateKey.export({ format: 'pem', type: 'pkcs8' })

export function trustTestWindowsUpdateKey() {
  vi.stubGlobal('__LIRA_WINDOWS_UPDATE_PUBLIC_KEYS__', testWindowsUpdatePublicKey)
}

export async function writeTestWindowsUpdateSignature(directory: string, version: string) {
  await writeFile(path.join(directory, `Lira.Setup.${version}.exe`), 'synthetic installer')
  const metadata = await createWindowsUpdateMetadata(directory, version)
  const envelope = signWindowsUpdateMetadata(metadata, testPrivateKey, testWindowsUpdatePublicKey, version)
  await writeFile(path.join(directory, WINDOWS_UPDATE_SIGNATURE_NAME), envelope)
  return envelope
}
