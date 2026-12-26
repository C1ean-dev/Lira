import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import type { Server } from 'node:https'
import os from 'node:os'
import path from 'node:path'
import tls from 'node:tls'
import zlib from 'node:zlib'
import { DOMParser, onWarningStopParsing } from '@xmldom/xmldom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkCachedUpdate } from '../../services/updateCheck'
import { downloadUpdateFile, updateDownloadErrorMessage } from '../../../electron/updateFileDownload'
import { fetchWindowsUpdateMetadata, INCREMENTAL_MANIFEST_NAME } from '../../../electron/incrementalUpdater'
import { allowIncrementalReleaseUrl, allowWindowsReleaseUrl } from '../../../electron/securityPolicy'
import {
  createPinnedUpdateFetch,
  isTlsPinningError,
  spkiPinFromCert,
  UPDATE_TLS_PINS,
  verifyPinnedServerIdentity,
} from '../../../electron/updateTlsPinning'
import { makeTestTlsChain, startTestHttpsServer } from '../helpers/testTlsCerts'
import { trustTestWindowsUpdateKey, writeTestWindowsUpdateSignature } from '../helpers/windowsUpdateSigning'

const servers: Array<{ closeAllConnections?: () => void; close: (cb: () => void) => void }> = []
const tempDirs: string[] = []

afterEach(async () => {
  vi.unstubAllGlobals()
  await Promise.all(servers.splice(0).map(s => new Promise<void>(resolve => {
    s.closeAllConnections?.()
    s.close(() => resolve())
  })))
  await Promise.all(tempDirs.splice(0).map(dir => fsp.rm(dir, { recursive: true, force: true })))
})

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

    // GitHub rotates github.com and api.github.com between Sectigo and Let's Encrypt (ISRG).
    for (const host of ['api.github.com', 'github.com']) {
      expect(UPDATE_TLS_PINS[host]).toEqual(expect.arrayContaining([
        'sLVjNUaFYfW7n6EtgBeEpjOlcnBdNPMrZDRF36iwBdE=', // Sectigo Root E46
        'Douxi77vs4G+Ib/BogbTFymEYq0QSFXwSgVCaZcI09Q=', // Sectigo Root R46
        'fk6IOKit1ild5647BH06ujSIq5XbCgqlbYl6ANhhi88=', // Let's Encrypt Root YR
        'sCkq5UWXjg+7mKu9lMhhYF5bGLsy7VI/UNW3tccdR7w=', // Let's Encrypt Root YE
        'diGVwiVYbubAI3RW4hB9xU8e/CH2GnkuvVFZE8zmgzI=', // ISRG Root X2
        'C5+lpZ7tcVwmwQIMcRtPbsQtWLABXhQzejna0wHFr8M=', // ISRG Root X1
      ]))
    }

    // Keep Electron UPDATE_TLS_PINS strictly aligned with Android network_security_config.xml.
    const xml = fs.readFileSync(path.resolve('android/app/src/main/res/xml/network_security_config.xml'), 'utf8')
    const doc = new DOMParser({ onError: onWarningStopParsing }).parseFromString(xml, 'application/xml')
    const androidPins: Record<string, string[]> = {}
    for (const group of Array.from(doc.getElementsByTagName('domain-config'))) {
      const domains = Array.from(group.getElementsByTagName('domain')).map(el => el.textContent?.trim() || '')
      const pins = Array.from(group.getElementsByTagName('pin')).map(el => el.textContent?.trim() || '')
      for (const domain of domains) {
        androidPins[domain] = pins
      }
    }
    expect(Object.keys(androidPins).sort()).toEqual(Object.keys(UPDATE_TLS_PINS).sort())
    for (const [host, pins] of Object.entries(UPDATE_TLS_PINS)) {
      expect(new Set(androidPins[host]), host).toEqual(new Set(pins))
    }
  })

  it('computes SPKI pins and validates certificate chains, hostnames, and pin sets', () => {
    const trusted = makeTestTlsChain()
    const rogue = makeTestTlsChain()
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
    const trusted = makeTestTlsChain()
    const rogue = makeTestTlsChain()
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
    const { baseUrl } = await startTestHttpsServer(trusted, servers as Server[], (_req, res) => {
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
    const rogueServer = await startTestHttpsServer(rogue, servers as Server[], (_req, res) => {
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

    // When the update cache server has a valid pinned cert, privileged Windows checks succeed without hitting GitHub.
    const cachedReleasePayload = {
      ...releasePayload,
      stale: false,
      assets: [{
        ...releasePayload.assets[0],
        browser_download_url: 'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/assets/42',
      }],
    }
    const cacheServer = await startTestHttpsServer(trusted, servers as Server[], (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(cachedReleasePayload))
    })
    const seenUrls: string[] = []
    const cacheFirstCheck = await checkCachedUpdate('1.0.0', 'windows', async (url, init) => {
      const target = String(url)
      seenUrls.push(target)
      const dest = target.includes('code.run')
        ? `${cacheServer.baseUrl}/updates/lira/latest`
        : `${rogueServer.baseUrl}/repos/C1ean-dev/Lira/releases/latest`
      return await okFetch(dest, init)
    }, { verifiedGitHubAsset: true })
    expect(seenUrls).toEqual(['https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest'])
    expect(cacheFirstCheck).toMatchObject({
      hasUpdate: true,
      latestVersion: 'v2.0.0',
      downloadUrl: 'https://github.com/C1ean-dev/Lira/releases/download/v2.0.0/Lira.Setup.2.0.0.exe',
      assetDigest: 'a'.repeat(64),
    })

    // When the update cache server presents a rogue CA, pinning rejects it and checkCachedUpdate falls back to pinned GitHub.
    const fallbackSeenUrls: string[] = []
    const fallbackCheck = await checkCachedUpdate('1.0.0', 'windows', async (url, init) => {
      const target = String(url)
      fallbackSeenUrls.push(target)
      const dest = target.includes('code.run')
        ? `${rogueServer.baseUrl}/updates/lira/latest`
        : `${baseUrl}/repos/C1ean-dev/Lira/releases/latest`
      return await okFetch(dest, init)
    }, { verifiedGitHubAsset: true })
    expect(fallbackSeenUrls).toEqual([
      'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest',
      'https://api.github.com/repos/C1ean-dev/Lira/releases/latest',
    ])
    expect(fallbackCheck).toMatchObject({
      hasUpdate: true,
      latestVersion: 'v2.0.0',
      downloadUrl: 'https://github.com/C1ean-dev/Lira/releases/download/v2.0.0/Lira.Setup.2.0.0.exe',
      assetDigest: 'a'.repeat(64),
    })
  })

  it('completes HTTP 205 null-body responses normally and rejects Response construction errors', async () => {
    const trusted = makeTestTlsChain()
    const { baseUrl } = await startTestHttpsServer(trusted, servers as Server[], (_req, res) => {
      res.writeHead(205)
      res.end()
    })

    const pinnedFetch = createPinnedUpdateFetch({
      ca: trusted.caPem,
      pinsByHost: { '127.0.0.1': [trusted.caPin] },
    })

    const res205 = await pinnedFetch(`${baseUrl}/repos/C1ean-dev/Lira/releases/latest`, { redirect: 'error' })
    expect(res205.status).toBe(205)
    expect(res205.ok).toBe(true)
    expect(await res205.text()).toBe('')

    const check = await checkCachedUpdate('1.0.0', 'windows', async (_url, init) => {
      return await pinnedFetch(`${baseUrl}/repos/C1ean-dev/Lira/releases/latest`, init)
    }, { verifiedGitHubAsset: true })
    expect(check).toMatchObject({ hasUpdate: false, checkFailed: true, downloadUrl: null })

    // An out-of-range HTTP status (e.g. 600) throws inside new Response(...) and must reject instead of hanging.
    const rawTlsServer = tls.createServer({ key: trusted.leafKeyPem, cert: trusted.leafPem + trusted.caPem }, socket => {
      let reqBuf = ''
      socket.on('data', chunk => {
        reqBuf += chunk.toString('latin1')
        if (reqBuf.includes('\r\n\r\n')) {
          socket.end('HTTP/1.1 600 InvalidStatus\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
        }
      })
    })
    servers.push(rawTlsServer)
    await new Promise<void>(resolve => rawTlsServer.listen(0, '127.0.0.1', resolve))
    const rawPort = (rawTlsServer.address() as { port: number }).port

    await expect(
      pinnedFetch(`https://127.0.0.1:${rawPort}/repos/C1ean-dev/Lira/releases/latest`, { redirect: 'error' }),
    ).rejects.toThrow(/200 to 599|status/i)
  })

  it('enforces TLS pinning in downloadUpdateFile without retrying pin mismatches', async () => {
    const trusted = makeTestTlsChain()
    const rogue = makeTestTlsChain()
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'lira-tls-dl-'))
    tempDirs.push(dir)
    const outFile = path.join(dir, 'setup.exe')

    let okHits = 0
    const okServer = await startTestHttpsServer(trusted, servers as Server[], (_req, res) => {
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

    const rogueServer = await startTestHttpsServer(rogue, servers as Server[], (_req, res) => {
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

  it('enforces TLS pinning when fetching signed Windows update metadata across platforms', async () => {
    trustTestWindowsUpdateKey()
    const trusted = makeTestTlsChain()
    const rogue = makeTestTlsChain()
    const releaseDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'lira-tls-meta-'))
    tempDirs.push(releaseDir)

    const issuedAtMs = Date.now()
    await fsp.writeFile(
      path.join(releaseDir, INCREMENTAL_MANIFEST_NAME),
      zlib.gzipSync(
        JSON.stringify({
          stub: true,
          Version: '1.0.1',
          IssuedAt: new Date(issuedAtMs).toISOString(),
          ExpiresAt: new Date(issuedAtMs + 7 * 24 * 60 * 60 * 1000).toISOString(),
          Nonce: '0123456789abcdef0123456789abcdef',
        }),
      ),
    )
    await writeTestWindowsUpdateSignature(releaseDir, '1.0.1')

    const serveRelease = async (req: any, res: any) => {
      const cleanPath = path.basename((req.url || '/').split('?')[0])
      try {
        const bytes = await fsp.readFile(path.join(releaseDir, cleanPath))
        res.writeHead(200, { 'Content-Length': String(bytes.length) })
        res.end(bytes)
      } catch {
        res.writeHead(404)
        res.end()
      }
    }

    const okServer = await startTestHttpsServer(trusted, servers as Server[], serveRelease)
    const rogueServer = await startTestHttpsServer(rogue, servers as Server[], serveRelease)
    const tlsPinning = { ca: [trusted.caPem, rogue.caPem], pinsByHost: { '127.0.0.1': [trusted.caPin] } }

    await expect(
      fetchWindowsUpdateMetadata({
        targetVersion: '1.0.1',
        releaseBaseUrl: rogueServer.baseUrl,
        attempts: 1,
        tlsPinning,
      }),
    ).rejects.toMatchObject({ code: 'UPDATE_TLS_PIN_MISMATCH' })

    const signed = await fetchWindowsUpdateMetadata({
      targetVersion: '1.0.1',
      releaseBaseUrl: okServer.baseUrl,
      attempts: 1,
      tlsPinning,
    })
    expect(signed.metadata.Version).toBe('1.0.1')
    expect(signed.metadata.Installer.Name).toBe('Lira.Setup.1.0.1.exe')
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
