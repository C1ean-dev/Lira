import { ALL_INVITE_PREFIX, decodeAllInvite, decodeDirectInvite, decodeLanInvite } from '../p2p/directInvite'
import { sanitizeRoomCode } from './roomCode'

export const SPACE_INVITE_SCHEME = 'lira'
export const SPACE_INVITE_WEB_URL = 'https://p01--lira--tj9yvq5j5cgs.code.run/join'
// Leave room for the executable path within Windows' command-line limit.
export const MAX_SPACE_INVITE_LINK_LENGTH = 30000
const invalid = () => new Error('Link de convite inválido. Peça um novo convite ao anfitrião.')

/** Preserve the case-sensitive payload; only ordinary room codes are uppercased. */
export function normalizeSpaceInvite(input: string): string {
  const value = input.trim()
  if (/^lira:/i.test(value)) return readSpaceInviteLink(value)
  if (isSpaceInviteWebLink(value)) return readSpaceInviteWebLink(value)
  if (value.startsWith(ALL_INVITE_PREFIX)) decodeAllInvite(value)
  else if (value.startsWith('LIRA-LAN:')) decodeLanInvite(value)
  else if (value.startsWith('LIRA-DIRECT:')) {
    if (decodeDirectInvite(value).kind !== 'offer') throw invalid()
  } else {
    const room = sanitizeRoomCode(value)
    if (!/^[A-Z0-9][A-Z0-9_-]{0,99}$/.test(room)) throw invalid()
    return room
  }
  return value
}

export function readSpaceInviteLink(link: string): string {
  if (link.length > MAX_SPACE_INVITE_LINK_LENGTH) throw invalid()
  try {
    const url = new URL(link)
    if (url.protocol !== `${SPACE_INVITE_SCHEME}:` || url.hostname !== 'join'
      || !['', '/'].includes(url.pathname) || url.username || url.password || url.port || url.hash
      || [...url.searchParams.keys()].some(key => key !== 'invite')
      || url.searchParams.getAll('invite').length !== 1) throw invalid()
    const invite = url.searchParams.get('invite')!
    // Nested links have no meaning and could otherwise recurse indefinitely.
    if (/^(lira|https?):/i.test(invite)) throw invalid()
    return normalizeSpaceInvite(invite)
  } catch { throw invalid() }
}

export function createNativeSpaceInviteLink(invite: string): string {
  const link = `${SPACE_INVITE_SCHEME}://join?invite=${encodeURIComponent(normalizeSpaceInvite(invite))}`
  if (link.length > MAX_SPACE_INVITE_LINK_LENGTH) {
    throw new Error('Este convite é grande demais para um link. Use Copiar convite completo.')
  }
  return link
}

/** The fragment keeps the complete invitation out of HTTP requests and referrers. */
export function createSpaceInviteLink(invite: string): string {
  const value = normalizeSpaceInvite(invite)
  createNativeSpaceInviteLink(value)
  return `${SPACE_INVITE_WEB_URL}#invite=${encodeURIComponent(value)}`
}

export function isSpaceInviteWebLink(value: string): boolean {
  try {
    const url = new URL(value)
    return url.origin === 'https://p01--lira--tj9yvq5j5cgs.code.run' && /^\/join\/?$/.test(url.pathname)
  } catch { return false }
}

export function readSpaceInviteWebLink(link: string): string {
  if (!isSpaceInviteWebLink(link) || link.length > MAX_SPACE_INVITE_LINK_LENGTH + SPACE_INVITE_WEB_URL.length) throw invalid()
  const url = new URL(link)
  const params = new URLSearchParams(url.hash.slice(1))
  const invite = params.get('invite')
  if (url.username || url.password || url.search || !invite || params.getAll('invite').length !== 1
    || [...params.keys()].some(key => key !== 'invite') || /^(lira|https?):/i.test(invite)) throw invalid()
  return normalizeSpaceInvite(invite)
}

export function spaceInviteRoom(invite: string): string {
  const value = normalizeSpaceInvite(invite)
  if (value.startsWith(ALL_INVITE_PREFIX)) return decodeAllInvite(value).room
  if (value.startsWith('LIRA-LAN:')) return decodeLanInvite(value).room
  if (value.startsWith('LIRA-DIRECT:')) return decodeDirectInvite(value).room
  return value
}

/** Short public-room links: the server maps the short code back to the room
 * code while the room is announced in the Hub; guests then join through the
 * signed Hub announcement, so no secret travels in the link. */
export const SPACE_INVITE_WEB_ORIGIN = new URL(SPACE_INVITE_WEB_URL).origin
export const SHORT_ROOM_LINK_BASE = `${SPACE_INVITE_WEB_ORIGIN}/r/`
const SHORT_ROOM_CODE_PATTERN = /^[A-Za-z0-9_-]{10}$/

export async function shortRoomCode(roomCode: string): Promise<string> {
  const code = roomCode.trim().toUpperCase()
  if (!/^[A-Z0-9][A-Z0-9_-]{0,99}$/.test(code)) throw invalid()
  const subtle = globalThis.crypto?.subtle
  if (!subtle) throw new Error('Não foi possível gerar o link curto neste dispositivo.')
  const digest = new Uint8Array(await subtle.digest(
    'SHA-256', new TextEncoder().encode(`lira:room-short-link:v1:${code}`)))
  let binary = ''
  for (const byte of digest) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 10)
}

export async function createShortRoomLink(roomCode: string): Promise<string> {
  return `${SHORT_ROOM_LINK_BASE}${await shortRoomCode(roomCode)}`
}

export function isShortRoomLink(value: string): boolean {
  try {
    const url = new URL(value.trim())
    const short = /^\/r\/([^/]+)\/?$/.exec(url.pathname)?.[1]
    return url.origin === SPACE_INVITE_WEB_ORIGIN
      && !!short && SHORT_ROOM_CODE_PATTERN.test(short)
      && !url.username && !url.password && !url.search && !url.hash
  } catch { return false }
}

export async function resolveShortRoomLink(
  value: string,
  fetchFn: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<string> {
  if (!isShortRoomLink(value)) throw new Error('Link curto inválido. Confira o link e tente novamente.')
  const short = new URL(value.trim()).pathname.split('/')[2]
  let response: Response
  try {
    response = await fetchFn(`${SHORT_ROOM_LINK_BASE}${short}?format=json`, {
      headers: { accept: 'application/json' },
      signal,
    })
  } catch {
    throw new Error('Não foi possível resolver o link curto. Confira sua conexão e tente novamente.')
  }
  if (response.status === 404) {
    throw new Error('Esta sala pública não está mais ativa. Peça um novo link ao anfitrião.')
  }
  if (!response.ok) {
    throw new Error('Não foi possível resolver o link curto. Tente novamente em instantes.')
  }
  const data = await response.json().catch(() => null) as { code?: unknown } | null
  const code = typeof data?.code === 'string' ? sanitizeRoomCode(data.code) : ''
  if (!/^[A-Z0-9][A-Z0-9_-]{0,99}$/.test(code)) {
    throw new Error('Link curto inválido. Confira o link e tente novamente.')
  }
  return code
}
