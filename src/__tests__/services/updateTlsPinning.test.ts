import crypto from 'node:crypto'
import fsp from 'node:fs/promises'
import https, { type Server } from 'node:https'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { createPackage } from '@electron/asar'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkCachedUpdate } from '../../services/updateCheck'
import { downloadUpdateFile, updateDownloadErrorMessage } from '../../../electron/updateFileDownload'
import { ASAR_RELATIVE_NAME, fetchWindowsUpdateMetadata, prepareIncrementalUpdate } from '../../../electron/incrementalUpdater'
import { allowIncrementalReleaseUrl, allowWindowsReleaseUrl } from '../../../electron/securityPolicy'
import {
  createPinnedUpdateFetch,
  isTlsPinningError,
  spkiPinFromCert,
  UPDATE_TLS_PINS,
  verifyPinnedServerIdentity,
} from '../../../electron/updateTlsPinning'
import { trustTestWindowsUpdateKey, writeTestWindowsUpdateSignature } from '../helpers/windowsUpdateSigning'

const require = createRequire(import.meta.url)
const { writeUpdateManifest } = require('../../../scripts/windows-update-package.cjs')
const { buildIncrementalReleaseArtifacts } = require('../../../scripts/windows-incremental-pack.cjs')

function derLen(len: number): Buffer {
  if (len < 128) return Buffer.from([len])
  const bytes: number[] = []
  let n = len
  while (n > 0) {
    bytes.unshift(n & 0xff)
    n >>= 8
  }
  return Buffer.from([0x80 | bytes.length, ...bytes])
}

function der(tag: number, ...parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts)
  return Buffer.concat([Buffer.from([tag]), derLen(body.length), body])
}

function derInt(value: number | Buffer): Buffer {
  let b = Buffer.isBuffer(value) ? value : Buffer.from([value])
  if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0]), b])
  return der(0x02, b)
}

function derOid(bytes: number[]): Buffer {
  return der(0x06, Buffer.from(bytes))
}

function derName(cn: string): Buffer {
  return der(0x30, der(0x31, der(0x30, derOid([0x55, 0x04, 0x03]), der(0x0c, Buffer.from(cn, 'utf8')))))
}

function derUtcTime(date: Date): Buffer {
  return der(0x17, Buffer.from(date.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z', 'ascii'))
}

const ED25519_ALG = der(0x30, derOid([0x2b, 0x65, 0x70]))

function createTestCert(opts: {
  subjectCN: string
  issuerCN: string
  pubKey: crypto.KeyObject
  signKey: crypto.KeyObject
  isCA?: boolean
  sanIP?: string
  sanDNS?: string
}): string {
  const spki = opts.pubKey.export({ format: 'der', type: 'spki' })
  const now = new Date()
  const exts: Buffer[] = []
  if (opts.isCA) {
    exts.push(der(0x30, derOid([0x55, 0x1d, 0x13]), Buffer.from([0x01, 0x01, 0xff]), der(0x04, der(0x30, Buffer.from([0x01, 0x01, 0xff])))))
  }
  if (opts.sanIP || opts.sanDNS) {
    const names: Buffer[] = []
    if (opts.sanDNS) names.push(der(0x82, Buffer.from(opts.sanDNS, 'ascii')))
    if (opts.sanIP) names.push(der(0x87, Buffer.from(opts.sanIP.split('.').map(Number))))
    exts.push(der(0x30, derOid([0x55, 0x1d, 0x11]), der(0x04, der(0x30, ...names))))
  }
  const serial = crypto.randomBytes(8)
  serial[0] = (serial[0] & 0x7f) || 1
  const tbs = der(
    0x30,
    der(0xa0, derInt(2)),
    derInt(serial),
    ED25519_ALG,
    derName(opts.issuerCN),
    der(0x30, derUtcTime(new Date(now.getTime() - 60_000)), derUtcTime(new Date(now.getTime() + 86_400_000))),
    derName(opts.subjectCN),
    spki,
    der(0xa3, der(0x30, ...exts)),
  )
  const sig = crypto.sign(null, tbs, opts.signKey)
  const certDer = der(0x30, tbs, ED25519_ALG, der(0x03, Buffer.concat([Buffer.from([0]), sig])))
  const lines = certDer.toString('base64').match(/.{1,64}/g)?.join('\n') || ''
  return `-----BEGIN CERTIFICATE-----\n${lines}\n-----END CERTIFICATE-----\n`
}

function spkiHash(pubKey: crypto.KeyObject): string {
  return crypto.createHash('sha256').update(pubKey.export({ format: 'der', type: 'spki' })).digest('base64')
}

function makeChain(subject = '127.0.0.1', sanIP = '127.0.0.1', sanDNS = 'localhost') {
  const caKeys = crypto.generateKeyPairSync('ed25519')
  const leafKeys = crypto.generateKeyPairSync('ed25519')
  const issuerCN = `Lira Test CA ${Math.random().toString(36).slice(2, 8)}`
  const caPem = createTestCert({
    subjectCN: issuerCN,
    issuerCN,
    pubKey: caKeys.publicKey,
    signKey: caKeys.privateKey,
    isCA: true,
  })
  const leafPem = createTestCert({
    subjectCN: subject,
    issuerCN,
    pubKey: leafKeys.publicKey,
    signKey: caKeys.privateKey,
    sanIP,
    sanDNS,
  })
  return {
    caPem,
    caPin: spkiHash(caKeys.publicKey),
    leafPem,
    leafPin: spkiHash(leafKeys.publicKey),
    leafKeyPem: leafKeys.privateKey.export({ format: 'pem', type: 'pkcs8' }) as string,
  }
}

async function createMinimalInstall(root: string, version: string, mainCode: string) {
  const srcTree = path.join(root, `_src-${version}`)
  const appDir = path.join(root, `app-${version}`)
  await fsp.mkdir(srcTree, { recursive: true })
  await fsp.mkdir(path.join(appDir, 'resources'), { recursive: true })
  await fsp.writeFile(path.join(srcTree, 'package.json'), JSON.stringify({ name: 'lira', version }))
  await fsp.writeFile(path.join(srcTree, 'main.js'), mainCode)
  await createPackage(srcTree, path.join(appDir, ASAR_RELATIVE_NAME))
  await fsp.writeFile(path.join(appDir, 'Lira.exe'), `exe-${version}`)
  const manifest = await writeUpdateManifest(appDir, version)
  return { appDir, manifest }
}

const servers: Server[] = []
const tempDirs: string[] = []

afterEach(async () => {
  vi.unstubAllGlobals()
  await Promise.all(servers.splice(0).map(s => new Promise<void>(resolve => { s.closeAllConnections(); s.close(() => resolve()) })))
  await Promise.all(tempDirs.splice(0).map(dir => fsp.rm(dir, { recursive: true, force: true })))
})

async function startHttpsFixture(
  chain: ReturnType<typeof makeChain>,
  handler: Parameters<typeof https.createServer>[1],
) {
  const server = https.createServer({ key: chain.leafKeyPem, cert: chain.leafPem + chain.caPem }, handler)
  servers.push(server)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as { port: number }).port
  return { baseUrl: `https://127.0.0.1:${port}`, port }
}

describe('update TLS certificate pinning', () => {
  it('configures SPKI pins for GitHub API, release hosts, asset CDNs, and Render cache', () => {
    for (const host of [
      'api.github.com',
      'github.com',
      'release-assets.githubusercontent.com',
      'objects.githubusercontent.com',
      'p01--lira--tj9yvq5j5cgs.code.run',
    ]) {
      expect(UPDATE_TLS_PINS[host]?.length).toBeGreaterThanOrEqual(2)
      for (const pin of UPDATE_TLS_PINS[host]) {
        expect(Buffer.from(pin, 'base64')).toHaveLength(32)
      }
    }
  })

  it('computes SPKI pins and validates certificate chains, hostnames, and pin sets', () => {
    const trusted = makeChain()
    const rogue = makeChain()
    const x509Leaf = new crypto.X509Certificate(trusted.leafPem)
    const x509Ca = new crypto.X509Certificate(trusted.caPem)
    const detailedCert = {
      raw: x509Leaf.raw,
      fingerprint256: x509Leaf.fingerprint256,
      subject: { CN: '127.0.0.1' },
      subjectaltname: 'DNS:localhost, IP Address:127.0.0.1',
      issuerCertificate: {
        raw: x509Ca.raw,
        fingerprint256: x509Ca.fingerprint256,
        subject: { CN: 'Test CA' },
      },
    } as any

    expect(spkiPinFromCert(detailedCert)).toBe(trusted.leafPin)
    expect(verifyPinnedServerIdentity('127.0.0.1', detailedCert, { '127.0.0.1': [trusted.caPin] })).toBeUndefined()
    expect(verifyPinnedServerIdentity('127.0.0.1', detailedCert, { '127.0.0.1': [trusted.leafPin] })).toBeUndefined()

    const wrongPin = verifyPinnedServerIdentity('127.0.0.1', detailedCert, { '127.0.0.1': [rogue.caPin] })
    expect(isTlsPinningError(wrongPin)).toBe(true)
    expect((wrongPin as any)?.code).toBe('UPDATE_TLS_PIN_MISMATCH')

    const unpinnedHost = verifyPinnedServerIdentity('localhost', detailedCert, { '127.0.0.1': [trusted.caPin] })
    expect(isTlsPinningError(unpinnedHost)).toBe(true)
    expect((unpinnedHost as any)?.code).toBe('UPDATE_TLS_UNPINNED_HOST')

    const wrongHost = verifyPinnedServerIdentity('evil.example', detailedCert, { 'evil.example': [trusted.caPin] })
    expect(wrongHost).toBeInstanceOf(Error)
    expect(isTlsPinningError(wrongHost)).toBe(false)
  })

  it('pins checkCachedUpdate requests via createPinnedUpdateFetch and rejects rogue trusted CAs', async () => {
    const trusted = makeChain()
    const rogue = makeChain()
    const releasePayload = {
      tag_name: 'v2.0.0',
      name: 'Lira 2.0.0',
      body: 'Pinned release',
      assets: [{
        name: 'Lira.Setup.2.0.0.exe',
        browser_download_url: 'https://github.com/C1ean-dev/Lira/releases/download/v2.0.0/Lira.Setup.2.0.0.exe',
        size: 12345,
        digest: `sha256:${'a'.repeat(64)}`,
      }],
    }
    const { baseUrl } = await startHttpsFixture(trusted, (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(releasePayload))
    })

    const okFetch = createPinnedUpdateFetch({
      ca: [trusted.caPem, rogue.caPem],
      pinsByHost: { '127.0.0.1': [trusted.caPin] },
    })
    const okRes = await okFetch(`${baseUrl}/repos/C1ean-dev/Lira/releases/latest`, { redirect: 'error' })
    expect(okRes.ok).toBe(true)
    expect(await okRes.json()).toEqual(releasePayload)

    // Even when rogue.caPem is in the trust store (`ca`), pinning rejects the connection!
    const rogueServer = await startHttpsFixture(rogue, (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(releasePayload))
    })
    await expect(
      okFetch(`${rogueServer.baseUrl}/repos/C1ean-dev/Lira/releases/latest`, { redirect: 'error' }),
    ).rejects.toMatchObject({ code: 'UPDATE_TLS_PIN_MISMATCH' })

    // Verify checkCachedUpdate fails closed when its fetcher enforces a mismatched pin.
    const check = await checkCachedUpdate('1.0.0', 'windows', async (_url, init) => {
      return await okFetch(`${rogueServer.baseUrl}/repos/C1ean-dev/Lira/releases/latest`, init)
    }, { verifiedGitHubAsset: true })
    expect(check).toMatchObject({ hasUpdate: false, checkFailed: true, downloadUrl: null })
  })

  it('enforces TLS pinning in downloadUpdateFile without retrying pin mismatches', async () => {
    const trusted = makeChain()
    const rogue = makeChain()
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'lira-tls-dl-'))
    tempDirs.push(dir)
    const outFile = path.join(dir, 'setup.exe')

    let okHits = 0
    const okServer = await startHttpsFixture(trusted, (_req, res) => {
      okHits++
      res.writeHead(200, { 'Content-Length': '12' })
      res.end('installer-ok')
    })

    await downloadUpdateFile(`${okServer.baseUrl}/setup.exe`, outFile, vi.fn(), {
      expectedSize: 12,
      tlsPinning: { ca: [trusted.caPem, rogue.caPem], pinsByHost: { '127.0.0.1': [trusted.caPin] } },
    })
    expect(okHits).toBe(1)
    expect(await fsp.readFile(outFile, 'utf8')).toBe('installer-ok')

    const rogueServer = await startHttpsFixture(rogue, (_req, res) => {
      res.writeHead(200, { 'Content-Length': '12' })
      res.end('rogue-binary')
    })

    const delay = vi.fn(async () => {})
    await expect(
      downloadUpdateFile(`${rogueServer.baseUrl}/setup.exe`, path.join(dir, 'rogue.exe'), vi.fn(), {
        attempts: 3,
        delay,
        tlsPinning: { ca: [trusted.caPem, rogue.caPem], pinsByHost: { '127.0.0.1': [trusted.caPin] } },
      }),
    ).rejects.toMatchObject({ code: 'UPDATE_TLS_PIN_MISMATCH' })
    expect(delay).not.toHaveBeenCalled()
    expect(updateDownloadErrorMessage({ code: 'UPDATE_TLS_PIN_MISMATCH' })).toMatch(/certificado/i)
  })

  it('enforces TLS pinning on incremental metadata and pack downloads', async () => {
    trustTestWindowsUpdateKey()
    const trusted = makeChain()
    const rogue = makeChain()
    const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'lira-tls-inc-'))
    tempDirs.push(root)

    const liveInstall = path.join(root, 'live')
    const releaseDir = path.join(root, 'release')
    const v1 = await createMinimalInstall(root, '1.0.0', 'console.log("v1");\n')
    const v2 = await createMinimalInstall(root, '1.0.1', 'console.log("v2");\n')
    await fsp.cp(v1.appDir, liveInstall, { recursive: true })
    await buildIncrementalReleaseArtifacts({
      appOutDir: v2.appDir,
      outputDir: releaseDir,
      version: '1.0.1',
      manifest: v2.manifest,
    })
    await writeTestWindowsUpdateSignature(releaseDir, '1.0.1')

    const serveRelease = async (req: any, res: any) => {
      const cleanPath = (req.url || '/').split('?')[0].replace(/^\/+/, '')
      const fullPath = path.join(releaseDir, cleanPath)
      try {
        const bytes = await fsp.readFile(fullPath)
        const range = req.headers.range
        if (range) {
          const m = /^bytes=(\d+)-(\d+)$/.exec(range)
          if (m) {
            const start = Number(m[1])
            const end = Number(m[2])
            const slice = bytes.subarray(start, end + 1)
            res.writeHead(206, { 'Content-Length': String(slice.length) })
            res.end(slice)
            return
          }
        }
        res.writeHead(200, { 'Content-Length': String(bytes.length) })
        res.end(bytes)
      } catch {
        res.writeHead(404)
        res.end()
      }
    }

    const okServer = await startHttpsFixture(trusted, serveRelease)
    const rogueServer = await startHttpsFixture(rogue, serveRelease)
    const tlsPinning = { ca: [trusted.caPem, rogue.caPem], pinsByHost: { '127.0.0.1': [trusted.caPin] } }

    await expect(
      fetchWindowsUpdateMetadata({
        targetVersion: '1.0.1',
        releaseBaseUrl: rogueServer.baseUrl,
        attempts: 1,
        tlsPinning,
      }),
    ).rejects.toMatchObject({ code: 'UPDATE_TLS_PIN_MISMATCH' })

    const staged = await prepareIncrementalUpdate({
      installDir: liveInstall,
      stageDir: path.join(root, 'stage'),
      targetVersion: '1.0.1',
      releaseBaseUrl: okServer.baseUrl,
      tlsPinning,
    })
    expect(staged.ok).toBe(true)
  })

  it('validates Windows installer and incremental asset URLs and redirects strictly', () => {
    expect(allowWindowsReleaseUrl(new URL('https://github.com/C1ean-dev/Lira/releases/download/v1.0.0/Lira.Setup.1.0.0.exe'), false)).toBe(true)
    expect(allowWindowsReleaseUrl(new URL('https://objects.githubusercontent.com/github-production-release-asset-123/file'), true)).toBe(true)
    expect(allowWindowsReleaseUrl(new URL('https://evil.example/github-production-release-asset-123/file'), true)).toBe(false)

    expect(allowIncrementalReleaseUrl(new URL('https://github.com/C1ean-dev/Lira/releases/download/v1.0.0/lira-win-x64-incremental.json.gz'), false)).toBe(true)
    expect(allowIncrementalReleaseUrl(new URL('https://github.com/C1ean-dev/Lira/releases/download/v1.0.0/lira-win-x64-payload.pack'), false)).toBe(true)
    expect(allowIncrementalReleaseUrl(new URL('https://github.com/other/repo/releases/download/v1.0.0/lira-win-x64-release.json'), false)).toBe(false)
    expect(allowIncrementalReleaseUrl(new URL('http://github.com/C1ean-dev/Lira/releases/download/v1.0.0/lira-win-x64-release.json'), false)).toBe(false)
  })
})
