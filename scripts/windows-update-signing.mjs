import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

async function fileDigest(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

export function parseTrustedKeys(config) {
  const keys = (config || '').split(',').map(key => key.trim())
  for (const encoded of keys) {
    try {
      const key = createPublicKey({ key: Buffer.from(encoded, 'base64'), format: 'der', type: 'spki' })
      if (key.asymmetricKeyType === 'ed25519' && key.export({ format: 'der', type: 'spki' }).toString('base64') === encoded) continue
    } catch {}
    throw new Error('Configure LIRA_WINDOWS_UPDATE_PUBLIC_KEYS with Ed25519 SPKI DER keys in base64')
  }
  return keys
}

function validateVersion(version) {
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid Windows update version')
}

export async function createWindowsUpdateMetadata(directory, version) {
  validateVersion(version)
  const installers = (await readdir(directory)).filter(name => name.endsWith('.exe'))
  if (installers.length !== 1 || !/^[A-Za-z0-9._ -]+\.exe$/.test(installers[0])) {
    throw new Error('Expected exactly one Windows installer with a valid asset name')
  }
  const installerName = installers[0]
  const installer = path.join(directory, installerName)
  const stat = await lstat(installer)
  if (!stat.isFile() || stat.size <= 0) throw new Error('Missing Windows installer')
  return {
    FormatVersion: 1,
    Version: version,
    Installer: { Name: installerName, Length: stat.size, Sha256: await fileDigest(installer) },
    IncrementalManifestSha256: await fileDigest(path.join(directory, 'lira-win-x64-incremental.json.gz')),
  }
}

export function signWindowsUpdateMetadata(metadata, privateKeyInput, trustedKeys, version) {
  validateVersion(version)
  const digest = /^[a-f0-9]{64}$/
  if (metadata?.FormatVersion !== 1 || metadata.Version !== version ||
      typeof metadata.Installer?.Name !== 'string' || !/^[A-Za-z0-9._ -]+\.exe$/.test(metadata.Installer.Name) ||
      !Number.isSafeInteger(metadata.Installer.Length) || metadata.Installer.Length <= 0 ||
      typeof metadata.Installer.Sha256 !== 'string' || !digest.test(metadata.Installer.Sha256) ||
      typeof metadata.IncrementalManifestSha256 !== 'string' || !digest.test(metadata.IncrementalManifestSha256)) {
    throw new Error('Invalid Windows update metadata for this release')
  }
  const key = createPrivateKey(privateKeyInput)
  const spki = createPublicKey(key).export({ format: 'der', type: 'spki' }).toString('base64')
  if (key.asymmetricKeyType !== 'ed25519' || !parseTrustedKeys(trustedKeys).includes(spki)) {
    throw new Error('Windows update signing key is not trusted by the packaged client')
  }
  const payload = Buffer.from(JSON.stringify(metadata))
  return Buffer.from(JSON.stringify({ Payload: payload.toString('base64'), Signature: sign(null, payload, key).toString('base64') }))
}

async function main() {
  const [command, version, input, output, keyFile] = process.argv.slice(2)
  if (command === 'check-keys') {
    console.log(parseTrustedKeys(process.env.LIRA_WINDOWS_UPDATE_PUBLIC_KEYS).join(','))
    return
  }
  if (command === 'prepare') {
    const metadata = await createWindowsUpdateMetadata(input, version)
    await writeFile(output, JSON.stringify(metadata) + '\n')
    return
  }
  if (command === 'sign') {
    const metadata = JSON.parse(await readFile(input, 'utf8'))
    const privateKey = keyFile
      ? await readFile(keyFile)
      : Buffer.from(process.env.LIRA_WINDOWS_UPDATE_PRIVATE_KEY || '', 'base64')
    if (!privateKey.length) throw new Error('Missing Windows update signing key')
    await writeFile(output, signWindowsUpdateMetadata(metadata, privateKey, process.env.LIRA_WINDOWS_UPDATE_PUBLIC_KEYS, version))
    return
  }
  throw new Error('Expected check-keys, prepare VERSION RELEASE_DIR METADATA, or sign VERSION METADATA OUTPUT [PEM_KEY]')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
