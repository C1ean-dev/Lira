import crypto from 'node:crypto'
import https, { type Server } from 'node:https'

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

export interface TestTlsChain {
  caPem: string
  caPin: string
  leafPem: string
  leafPin: string
  leafKeyPem: string
}

/** Generate a self-signed test CA and leaf certificate pair with SPKI pins for local TLS tests. */
export function makeTestTlsChain(subject = '127.0.0.1', sanIP = '127.0.0.1', sanDNS = 'localhost'): TestTlsChain {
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

export async function startTestHttpsServer(
  chain: TestTlsChain,
  servers: Server[],
  handler: Parameters<typeof https.createServer>[1],
) {
  const server = https.createServer({ key: chain.leafKeyPem, cert: chain.leafPem + chain.caPem }, handler)
  servers.push(server)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as { port: number }).port
  return { baseUrl: `https://127.0.0.1:${port}`, port }
}
