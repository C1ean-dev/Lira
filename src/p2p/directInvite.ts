import type { LocalIdentity } from '../crypto/identityStore'
import { computeKeyFingerprint, importIdentityPublicKey, signData, utf8Bytes, verifySignature } from '../crypto/primitives'
import { LAN_CERTIFICATE, LAN_FINGERPRINT, RANDOM_HOST_PEER_ID, type LanTransport } from './lanProtocol'

export interface DirectInvite {
  version: 1
  kind: 'offer' | 'answer'
  session: string
  room: string
  host: string
  guest: string
  expiresAt: number
  description: RTCSessionDescriptionInit
  hostKeyFp?: string
  ownerKeyFp?: string
}
type LanProof = Omit<LanTransport, 'host'> & { identityKey: string; signature: string }
export interface LanInvite extends LanProof { room: string; host: string; ownerKeyFp?: string }
export interface AllInvite {
  version: 1
  room: string
  signaling?: 'render' | 'public'
  hostPeerId?: string
  ipv6?: LanProof & { addresses: string[] }
  direct?: DirectInvite
  hostKeyFp?: string
  ownerKeyFp?: string
}
export const ALL_INVITE_PREFIX = 'LIRA-ALL:'
const MAX_LENGTH = 160000
const ROOM = /^[A-Z0-9][A-Z0-9_-]{0,99}$/
const HOST_KEY_FP = LAN_FINGERPRINT
const validKeyFingerprint = (value: unknown): value is string | undefined =>
  value === undefined || (typeof value === 'string' && HOST_KEY_FP.test(value))
const error = () => new Error('Convite inválido ou expirado. Peça um novo convite ao anfitrião.')

function encode(prefix: string, data: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(data))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return prefix + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function decode(prefix: string, text: string): any {
  if (typeof text !== 'string' || text.length > MAX_LENGTH || !text.trim().startsWith(prefix)) throw error()
  try {
    const encoded = text.trim().slice(prefix.length)
    if (!/^[A-Za-z0-9_-]+$/.test(encoded)) throw error()
    const bytes = Uint8Array.from(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch { throw error() }
}
export const encodeDirectInvite = (invite: DirectInvite) => encode('LIRA-DIRECT:', invite)
function validateDirectInvite(value: any): DirectInvite {
  if (value?.version !== 1 || !['offer', 'answer'].includes(value.kind) || typeof value.room !== 'string' || !ROOM.test(value.room)
    || typeof value.session !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(value.session)
    || !validHostId(value.host, value.room) || typeof value.guest !== 'string'
    || !value.guest.startsWith(`lira-${value.room}-peer-`) || !/^[a-zA-Z0-9_-]{1,160}$/.test(value.guest)
    || !Number.isFinite(value.expiresAt) || value.expiresAt <= Date.now() || value.expiresAt > Date.now() + 15 * 60000
    || value.description?.type !== value.kind || typeof value.description.sdp !== 'string'
    || !value.description.sdp.startsWith('v=0') || value.description.sdp.length > 100000
    || !validKeyFingerprint(value.hostKeyFp) || !validKeyFingerprint(value.ownerKeyFp)) throw error()
  return value
}
export const decodeDirectInvite = (text: string) => validateDirectInvite(decode('LIRA-DIRECT:', text))
export const encodeLanInvite = (invite: LanInvite) => encode('LIRA-LAN:', invite)
export function isLiraLanAddress(host: unknown): host is string {
  if (typeof host !== 'string') return false
  if (/^(?:0|[1-9][0-9]{0,2})(?:\.(?:0|[1-9][0-9]{0,2})){3}$/.test(host)) {
    const octets = host.split('.').map(Number)
    if (octets.some(value => value > 255)) return false
    const [first, second] = octets
    return first === 10 || (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) || (first === 100 && second >= 64 && second <= 127)
  }
  if (!/^\[[a-fA-F0-9:]+\]$/.test(host)) return false
  try { return /^\[(?:[23][a-f0-9]{3}|f[cd][a-f0-9]{2}):/i.test(new URL(`http://${host}/`).hostname) }
  catch { return false }
}

function validLanPort(port: unknown): port is number {
  return typeof port === 'number' && Number.isInteger(port) && port >= 9000 && port <= 9031
}

function validHostId(id: unknown, room: string): boolean {
  return typeof id === 'string' && (id === `lira-${room}-host` || RANDOM_HOST_PEER_ID.exec(id)?.[1] === room)
}

function readLanProof(value: any, room: string): LanProof {
  const { port, certificate, admissionKey, hostPeerId, signalingPeerId, identityKey, signature } = value ?? {}
  if (!validLanPort(port) || typeof certificate !== 'string' || !LAN_CERTIFICATE.test(certificate)
    || typeof admissionKey !== 'string' || !LAN_FINGERPRINT.test(admissionKey) || !validHostId(hostPeerId, room)
    || typeof signalingPeerId !== 'string' || RANDOM_HOST_PEER_ID.exec(signalingPeerId)?.[1] !== room
    || typeof identityKey !== 'string' || !/^[A-Za-z0-9_-]{87}$/.test(identityKey)
    || typeof signature !== 'string' || !/^[A-Za-z0-9_-]{86}$/.test(signature)) throw error()
  return { port, certificate, admissionKey, hostPeerId, signalingPeerId, identityKey, signature }
}

function lanProofBytes(room: string, proof: Omit<LanProof, 'signature' | 'identityKey'>) {
  return utf8Bytes(JSON.stringify(['lira-lan-v2', room, proof.port, proof.certificate, proof.admissionKey,
    proof.hostPeerId, proof.signalingPeerId]))
}

export async function signLanInvitation(room: string, proof: Omit<LanProof, 'signature' | 'identityKey'>, identity: LocalIdentity): Promise<LanProof> {
  return { ...proof, identityKey: identity.publicKeyB64, signature: await signData(identity.privateKey, lanProofBytes(room, proof)) }
}

export async function verifyLanInvitation(invite: LanInvite): Promise<string> {
  try {
    const key = await importIdentityPublicKey(invite.identityKey)
    if (await verifySignature(key, invite.signature, lanProofBytes(invite.room, invite))) {
      return await computeKeyFingerprint(invite.identityKey)
    }
  } catch { /* Invalid identity key. */ }
  throw error()
}
export function decodeLanInvite(text: string): LanInvite {
  const value = decode('LIRA-LAN:', text)
  if (typeof value?.room !== 'string' || !ROOM.test(value.room) || !isLiraLanAddress(value.host)
    || !validKeyFingerprint(value.ownerKeyFp)) throw error()
  return {
    room: value.room,
    host: value.host,
    ...readLanProof(value, value.room),
    ...(value.ownerKeyFp ? { ownerKeyFp: value.ownerKeyFp } : {}),
  }
}

export function isGlobalIpv6InviteAddress(host: unknown): host is string {
  return typeof host === 'string' && /^\[[23][a-f0-9]{3}:/i.test(host) && isLiraLanAddress(host)
}

export function encodeAllInvite(invite: AllInvite): string {
  const text = encode(ALL_INVITE_PREFIX, invite)
  if (text.length > MAX_LENGTH) throw error()
  return text
}

export function decodeAllInvite(text: string): AllInvite {
  const value = decode(ALL_INVITE_PREFIX, text)
  if (value?.version !== 1 || typeof value.room !== 'string' || !ROOM.test(value.room)) throw error()
  const { room, signaling, hostPeerId, ipv6, direct, hostKeyFp, ownerKeyFp } = value
  if (!validKeyFingerprint(hostKeyFp) || !validKeyFingerprint(ownerKeyFp)) throw error()
  if (signaling !== undefined && signaling !== 'render' && signaling !== 'public') throw error()
  if (hostPeerId !== undefined && (!signaling || !hostKeyFp || typeof hostPeerId !== 'string' || RANDOM_HOST_PEER_ID.exec(hostPeerId)?.[1] !== room)) throw error()
  if (ipv6 !== undefined && (!Array.isArray(ipv6?.addresses) || ipv6.addresses.length < 1 || ipv6.addresses.length > 4
    || !ipv6.addresses.every(isGlobalIpv6InviteAddress) || !validLanPort(ipv6.port))) throw error()
  // Old complete invitations can still carry a usable online or direct route.
  const secureIpv6 = ipv6?.certificate === undefined ? undefined : {
    ...readLanProof(ipv6, room), addresses: [...new Set<string>(ipv6.addresses)],
  }
  // An expired direct offer must not invalidate routes that are still usable.
  let offer: DirectInvite | undefined
  if (direct !== undefined) {
    if (direct?.kind !== 'offer' || direct.room !== room || !Number.isFinite(direct.expiresAt)) throw error()
    if (direct.expiresAt > Date.now()) offer = validateDirectInvite(direct)
  }
  if (ownerKeyFp && offer?.ownerKeyFp && ownerKeyFp !== offer.ownerKeyFp) throw error()
  if (!signaling && !secureIpv6 && !offer) throw error()
  return {
    version: 1,
    room,
    signaling,
    ipv6: secureIpv6,
    direct: offer,
    ...(hostPeerId ? { hostPeerId } : {}),
    ...(hostKeyFp ? { hostKeyFp } : {}),
    ...(ownerKeyFp ? { ownerKeyFp } : {}),
  }
}
