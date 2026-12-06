import crypto from 'node:crypto'
import https, { type RequestOptions } from 'node:https'
import tls from 'node:tls'

// Pin CA/root SPKI SHA-256 hashes (matching Android network_security_config.xml) so routine leaf renewals do not break updates.
export const UPDATE_TLS_PINS: Readonly<Record<string, readonly string[]>> = {
  'github.com': [
    // Sectigo Public Server Authentication Root E46 (ECDSA)
    'sLVjNUaFYfW7n6EtgBeEpjOlcnBdNPMrZDRF36iwBdE=',
    // Sectigo Public Server Authentication Root R46 (RSA)
    'Douxi77vs4G+Ib/BogbTFymEYq0QSFXwSgVCaZcI09Q=',
  ],
  'api.github.com': [
    // Sectigo Public Server Authentication Root E46 (ECDSA)
    'sLVjNUaFYfW7n6EtgBeEpjOlcnBdNPMrZDRF36iwBdE=',
    // Sectigo Public Server Authentication Root R46 (RSA)
    'Douxi77vs4G+Ib/BogbTFymEYq0QSFXwSgVCaZcI09Q=',
  ],
  'release-assets.githubusercontent.com': [
    // Let's Encrypt / ISRG Root YR (RSA), Root YE (ECDSA), and ISRG Root X1
    'fk6IOKit1ild5647BH06ujSIq5XbCgqlbYl6ANhhi88=',
    'sCkq5UWXjg+7mKu9lMhhYF5bGLsy7VI/UNW3tccdR7w=',
    'C5+lpZ7tcVwmwQIMcRtPbsQtWLABXhQzejna0wHFr8M=',
  ],
  'objects.githubusercontent.com': [
    // Let's Encrypt / ISRG Root YR (RSA), Root YE (ECDSA), and ISRG Root X1
    'fk6IOKit1ild5647BH06ujSIq5XbCgqlbYl6ANhhi88=',
    'sCkq5UWXjg+7mKu9lMhhYF5bGLsy7VI/UNW3tccdR7w=',
    'C5+lpZ7tcVwmwQIMcRtPbsQtWLABXhQzejna0wHFr8M=',
  ],
  'p01--lira--tj9yvq5j5cgs.code.run': [
    // Let's Encrypt / ISRG Root YR (RSA), Root YE (ECDSA), and ISRG Root X1
    'fk6IOKit1ild5647BH06ujSIq5XbCgqlbYl6ANhhi88=',
    'sCkq5UWXjg+7mKu9lMhhYF5bGLsy7VI/UNW3tccdR7w=',
    'C5+lpZ7tcVwmwQIMcRtPbsQtWLABXhQzejna0wHFr8M=',
  ],
}

export interface TlsPinningConfig {
  pinsByHost?: Readonly<Record<string, readonly string[]>>
  ca?: string | Buffer | Array<string | Buffer>
  keepAlive?: boolean
}

export type TlsPinningError = Error & { code?: string }

function makeTlsError(message: string, code: string): TlsPinningError {
  return Object.assign(new Error(message), { code })
}

export function spkiPinFromCert(cert: Pick<tls.PeerCertificate, 'raw'>): string | null {
  if (!cert?.raw || !Buffer.isBuffer(cert.raw) || cert.raw.length === 0) return null
  const x509 = new crypto.X509Certificate(cert.raw)
  const spkiDer = x509.publicKey.export({ format: 'der', type: 'spki' })
  return crypto.createHash('sha256').update(spkiDer).digest('base64')
}

export function verifyPinnedServerIdentity(
  hostname: string,
  cert: tls.PeerCertificate | tls.DetailedPeerCertificate,
  pinsByHost: Readonly<Record<string, readonly string[]>> = UPDATE_TLS_PINS,
): Error | undefined {
  const identityError = tls.checkServerIdentity(hostname, cert)
  if (identityError) return identityError

  const normalizedHost = hostname.trim().toLowerCase()
  const expectedPins = pinsByHost[normalizedHost]
  if (!expectedPins || expectedPins.length === 0) {
    return makeTlsError(`No TLS certificate pins configured for update host: ${normalizedHost}`, 'UPDATE_TLS_UNPINNED_HOST')
  }

  const seen = new Set<string>()
  let current: tls.PeerCertificate | tls.DetailedPeerCertificate | undefined = cert
  while (current && current.raw && Buffer.isBuffer(current.raw) && current.raw.length > 0) {
    const key = current.fingerprint256 || current.raw.toString('hex')
    if (seen.has(key)) break
    seen.add(key)

    try {
      const pin = spkiPinFromCert(current)
      if (pin && expectedPins.includes(pin)) {
        return undefined
      }
    } catch {
      return makeTlsError(`Failed to inspect TLS certificate public key for ${normalizedHost}`, 'UPDATE_TLS_PIN_MISMATCH')
    }

    current = 'issuerCertificate' in current ? current.issuerCertificate : undefined
  }

  return makeTlsError(`TLS certificate pin mismatch for ${normalizedHost}`, 'UPDATE_TLS_PIN_MISMATCH')
}

export function isTlsPinningError(error: unknown): boolean {
  const code = (error as TlsPinningError | undefined)?.code
  return code === 'UPDATE_TLS_PIN_MISMATCH' || code === 'UPDATE_TLS_UNPINNED_HOST'
}

export function createPinnedHttpsAgent(config: TlsPinningConfig = {}): https.Agent {
  const pinsByHost = config.pinsByHost ?? UPDATE_TLS_PINS
  return new https.Agent({
    keepAlive: config.keepAlive ?? true,
    maxSockets: 4,
    ...(config.ca !== undefined ? { ca: config.ca } : {}),
    checkServerIdentity: (hostname, cert) => verifyPinnedServerIdentity(hostname, cert, pinsByHost),
  })
}

const defaultPinnedAgent = createPinnedHttpsAgent()

export function getPinnedHttpsRequestOptions(config?: TlsPinningConfig): Pick<RequestOptions, 'agent' | 'checkServerIdentity'> {
  if (!config) {
    return {
      agent: defaultPinnedAgent,
      checkServerIdentity: (hostname, cert) => verifyPinnedServerIdentity(hostname, cert, UPDATE_TLS_PINS),
    }
  }
  const pinsByHost = config.pinsByHost ?? UPDATE_TLS_PINS
  return {
    agent: createPinnedHttpsAgent({ ...config, keepAlive: config.keepAlive ?? false }),
    checkServerIdentity: (hostname, cert) => verifyPinnedServerIdentity(hostname, cert, pinsByHost),
  }
}

const MAX_PINNED_FETCH_BYTES = 10 * 1024 * 1024
const NULL_BODY_STATUSES = new Set([204, 205, 304])

export function createPinnedUpdateFetch(config?: TlsPinningConfig): typeof fetch {
  const agent = config ? createPinnedHttpsAgent({ ...config, keepAlive: config.keepAlive ?? false }) : defaultPinnedAgent
  const pinsByHost = config?.pinsByHost ?? UPDATE_TLS_PINS

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const target = new URL(rawUrl)
    if (target.protocol !== 'https:') {
      throw makeTlsError('Update check requests must use HTTPS', 'UPDATE_URL')
    }

    const headers: Record<string, string> = { 'User-Agent': 'lira-updater' }
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => {
        headers[key] = value
      })
    }

    const signal = init?.signal
    if (signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError')
    }

    return await new Promise<Response>((resolve, reject) => {
      let settled = false
      let cleanupAbort: (() => void) | undefined
      const finishReject = (err: unknown) => {
        if (settled) return
        settled = true
        cleanupAbort?.()
        reject(err)
      }

      const req = https.request(
        target,
        {
          method: init?.method || 'GET',
          headers,
          agent,
          checkServerIdentity: (hostname, cert) => verifyPinnedServerIdentity(hostname, cert, pinsByHost),
        },
        res => {
          const status = res.statusCode || 0
          if (status >= 300 && status < 400) {
            res.resume()
            finishReject(new TypeError(`Unexpected redirect (${status}) during pinned update check`))
            return
          }

          const declared = Number(res.headers['content-length']) || 0
          if (declared > MAX_PINNED_FETCH_BYTES) {
            res.destroy()
            finishReject(makeTlsError('Update metadata response exceeds maximum size', 'UPDATE_TOO_LARGE'))
            return
          }

          const chunks: Buffer[] = []
          let totalBytes = 0
          res.on('data', (chunk: Buffer) => {
            totalBytes += chunk.length
            if (totalBytes > MAX_PINNED_FETCH_BYTES) {
              res.destroy()
              finishReject(makeTlsError('Update metadata response exceeds maximum size', 'UPDATE_TOO_LARGE'))
              return
            }
            chunks.push(chunk)
          })
          res.on('end', () => {
            if (settled) return
            try {
              const responseHeaders = new Headers()
              for (const [key, value] of Object.entries(res.headers)) {
                if (Array.isArray(value)) {
                  for (const item of value) responseHeaders.append(key, item)
                } else if (typeof value === 'string') {
                  responseHeaders.set(key, value)
                }
              }
              const body = NULL_BODY_STATUSES.has(status) ? null : Buffer.concat(chunks, totalBytes)
              const response = new Response(body, {
                status,
                statusText: res.statusMessage || '',
                headers: responseHeaders,
              })
              settled = true
              cleanupAbort?.()
              resolve(response)
            } catch (error) {
              finishReject(error)
            }
          })
          res.on('close', () => {
            if (!settled && !res.complete) {
              finishReject(makeTlsError('Update check response closed prematurely', 'UPDATE_INCOMPLETE'))
            }
          })
          res.on('error', finishReject)
        },
      )

      if (signal) {
        const onAbort = () => {
          req.destroy()
          finishReject(new DOMException('The operation was aborted.', 'AbortError'))
        }
        signal.addEventListener('abort', onAbort, { once: true })
        cleanupAbort = () => signal.removeEventListener('abort', onAbort)
      }

      req.on('error', finishReject)
      req.end()
    })
  }
}

export const pinnedUpdateFetch: typeof fetch = createPinnedUpdateFetch()
