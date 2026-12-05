import { X509Certificate } from 'node:crypto'
import { Agent } from 'node:https'
import { generate } from 'selfsigned'
import WebSocket from 'ws'
import { isLiraLanAddress } from '../src/p2p/directInvite'
import { LAN_CERTIFICATE, LAN_FINGERPRINT, RANDOM_HOST_PEER_ID, SIGNALING_PEER_ID, type LanRegistration, type LanSocketCommand } from '../src/p2p/lanProtocol'

export async function createLanTls() {
  const { cert, private: key } = await generate([{ name: 'commonName', value: 'Lira LAN' }], {
    keyType: 'ec', curve: 'P-256', algorithm: 'sha256',
    notAfterDate: new Date(Date.now() + 365 * 86400000),
  })
  return { ssl: { cert, key, minVersion: 'TLSv1.2' as const }, certificate: new X509Certificate(cert).raw.toString('base64url') }
}

export function connectLanSignaling(command: Extract<LanSocketCommand, { type: 'open' }>, registration: LanRegistration | null) {
  const { id, token, endpoint } = command
  if (typeof id !== 'string' || !SIGNALING_PEER_ID.test(id) || typeof token !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(token)) {
    throw new Error('Registro de sinalização inválido.')
  }
  if (endpoint && (!isLiraLanAddress(endpoint.host) || !Number.isInteger(endpoint.port) || endpoint.port < 9000 || endpoint.port > 9031
    || typeof endpoint.certificate !== 'string' || !LAN_CERTIFICATE.test(endpoint.certificate)
    || typeof endpoint.admissionKey !== 'string' || !LAN_FINGERPRINT.test(endpoint.admissionKey)
    || typeof endpoint.signalingPeerId !== 'string' || !RANDOM_HOST_PEER_ID.test(endpoint.signalingPeerId))) throw new Error('Destino LAN inválido.')
  const host = endpoint?.host ?? '127.0.0.1'
  const port = endpoint?.port ?? registration?.port
  const certificate = endpoint?.certificate ?? registration?.certificate
  const admissionKey = endpoint?.admissionKey ?? registration?.key
  if (!port || !admissionKey || typeof certificate !== 'string' || !LAN_CERTIFICATE.test(certificate)) throw new Error('Certificado LAN indisponível.')

  const pinned = new X509Certificate(Buffer.from(certificate, 'base64url'))
  const query = new URLSearchParams({ key: 'peerjs', id, token: `${admissionKey}.${token}` })
  if (endpoint) query.set('target', endpoint.signalingPeerId)
  const agent = new Agent({
    ca: pinned.toString(),
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true,
    // Invites pin the exact process certificate, including when the host's IP changes.
    checkServerIdentity: (_host, peer) => peer.raw?.equals(pinned.raw) ? undefined : new Error('O certificado LAN diverge do convite.'),
  })
  const socket = new WebSocket(`wss://${host}:${port}/peerjs?${query}`, {
    agent,
    handshakeTimeout: 4000,
    maxPayload: 128000,
  })
  socket.once('close', () => agent.destroy())
  return socket
}
