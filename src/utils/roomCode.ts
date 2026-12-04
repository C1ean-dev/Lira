import { generateUUID } from './uuid'

export function generateRoomCode(): string {
  return `ROOM-${generateUUID()}`
}

export function isGeneratedRoomCode(code: string): boolean {
  return /^ROOM-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(code)
}

export function sanitizeRoomCode(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return ''
  let cleaned = raw.trim()

  if (cleaned.includes('room=')) {
    const match = cleaned.match(/[?&]room=([^&#\s]+)/i)
    if (match?.[1]) {
      cleaned = decodeURIComponent(match[1])
    }
  } else if (cleaned.includes('/room/')) {
    const match = cleaned.match(/\/room\/([^/?#\s]+)/i)
    if (match?.[1]) {
      cleaned = decodeURIComponent(match[1])
    }
  }

  if (cleaned.startsWith('lira-') || cleaned.startsWith('lira-v2-')) {
    cleaned = cleaned.replace(/^lira(-v2)?-/i, '').replace(/-(host|peer-[a-z0-9]+)$/i, '')
  }

  cleaned = cleaned.replace(/^#\/?/, '').replace(/\/+$/, '').trim()

  cleaned = cleaned.replace(/\s+/g, '')

  return cleaned.toUpperCase()
}
