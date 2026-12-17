import { getLocalIdentity } from '../crypto/identityStore'
import { sha256, signData, toHex, utf8Bytes } from '../crypto/primitives'
import type { RoomChannel } from '../types/chat'
import type { PublicRoomInfo } from '../types/game'
import type { MapData, StoredMapData } from '../types/map'
import { compressMapDataForStorage } from '../utils/mapSerialization'
import { sanitizeRoomCode } from '../utils/roomCode'
import { isSpacePicture } from '../utils/spacePicture'

export const DEFAULT_PUBLISHED_ROOMS_URL = 'https://p01--lira--tj9yvq5j5cgs.code.run/published-rooms'
const SESSION_HEARTBEAT_MS = 5000
const MAP_SYNC_DEBOUNCE_MS = 800

export interface PublishRoomInput {
  code: string
  name: string
  description?: string
  color?: string
  picture?: string | null
  maxPlayers?: number
  ownerName: string
  ownerColor?: string
  channels?: RoomChannel[]
  mapData: MapData | StoredMapData
  activeHost?: {
    hostId: string
    hostName: string
    hostColor?: string
    playerCount: number
  }
}

export interface EnterPublishedRoomInput {
  hostId: string
  hostName: string
  hostColor?: string
  playerCount?: number
  includeMap?: boolean
  takeover?: boolean
  previousHostId?: string
}

export interface EnterPublishedRoomResult {
  role: 'host' | 'guest'
  hostId: string
  hostKeyFp: string
  hostName?: string
  room: PublicRoomInfo
  mapData?: StoredMapData
}

export interface SavePublishedMapMetadata {
  name?: string
  description?: string
  color?: string
  picture?: string | null
  channels?: RoomChannel[]
  expectedRevision?: number
}

interface SignedAuth {
  publicKey: string
  timestamp: number
  signature: string
}

interface PendingMapSync {
  timer: ReturnType<typeof setTimeout>
  code: string
  mapData: StoredMapData
  metadata?: SavePublishedMapMetadata
}

interface ActiveSessionHeartbeat {
  code: string
  hostId: string
  getSnapshot: () => { hostName: string; hostColor?: string; playerCount: number }
  timer: ReturnType<typeof setInterval>
}

function resolvePublishedRoomsBaseUrl(): string {
  const configured = (import.meta as any)?.env?.VITE_PUBLISHED_ROOMS_URL as string | undefined
  const raw = configured?.trim() || DEFAULT_PUBLISHED_ROOMS_URL
  return raw.replace(/\/+$/, '')
}

function normalizeCode(raw: string): string {
  return sanitizeRoomCode(raw).trim().toUpperCase()
}

function ensureStoredMapData(mapData: MapData | StoredMapData): StoredMapData {
  if (!Array.isArray((mapData as Partial<MapData>).floors)) {
    return mapData as StoredMapData
  }
  return compressMapDataForStorage(mapData as MapData)
}

async function hashMapData(mapData: StoredMapData): Promise<string> {
  return toHex(await sha256(utf8Bytes(JSON.stringify(mapData))))
}

async function signPayload(canonical: unknown[]): Promise<SignedAuth> {
  const identity = await getLocalIdentity()
  const timestamp = Date.now()
  const payload = [...canonical]
  payload[3] = timestamp
  const signature = await signData(identity.privateKey, utf8Bytes(JSON.stringify(payload)))
  return {
    publicKey: identity.publicKeyB64,
    timestamp,
    signature,
  }
}

function toPublicRoomInfo(raw: any): PublicRoomInfo {
  return {
    id: raw.id || `room-${raw.code}`,
    code: String(raw.code || '').toUpperCase(),
    name: raw.name || 'Sala Publicada',
    description: raw.description || '',
    ...(raw.picture === null || isSpacePicture(raw.picture) ? { picture: raw.picture } : {}),
    hostId: raw.hostId || '',
    hostName: raw.hostName || raw.ownerName || 'Anfitrião',
    hostColor: raw.hostColor || raw.ownerColor || raw.color || '#4c6ef5',
    playerCount: Number.isFinite(raw.playerCount) ? raw.playerCount : 0,
    maxPlayers: Number.isFinite(raw.maxPlayers) ? raw.maxPlayers : 25,
    color: raw.color || '#4c6ef5',
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    lastHeartbeat: Number.isFinite(raw.lastHeartbeat) ? raw.lastHeartbeat : Date.now(),
    zonesCount: Number.isFinite(raw.zonesCount) ? raw.zonesCount : 0,
    furnitureCount: Number.isFinite(raw.furnitureCount) ? raw.furnitureCount : 0,
    hostKeyFp: raw.hostKeyFp || raw.ownerKeyFp,
    ownerKeyFp: raw.ownerKeyFp,
    ownerName: raw.ownerName,
    revision: Number.isFinite(raw.revision) ? raw.revision : 1,
    mapUpdatedAt: Number.isFinite(raw.mapUpdatedAt) ? raw.mapUpdatedAt : undefined,
    isServerPublished: true,
  }
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json()
    if (data && typeof data.error === 'string' && data.error.trim()) return data.error
  } catch {}
  return fallback
}

export class PublishedRoomsService {
  private static instance: PublishedRoomsService | null = null
  private baseUrl: string
  private pendingMapSaves = new Map<string, PendingMapSync>()
  private activeHeartbeat: ActiveSessionHeartbeat | null = null
  private inFlightSyncs = new Set<Promise<unknown>>()

  private constructor(baseUrl = resolvePublishedRoomsBaseUrl()) {
    this.baseUrl = baseUrl
  }

  public static getInstance(): PublishedRoomsService {
    if (!PublishedRoomsService.instance) {
      PublishedRoomsService.instance = new PublishedRoomsService()
    }
    return PublishedRoomsService.instance
  }

  public static resetForTests(baseUrl?: string) {
    if (PublishedRoomsService.instance) {
      PublishedRoomsService.instance.stopActiveSessionHeartbeat(false)
      for (const entry of PublishedRoomsService.instance.pendingMapSaves.values()) {
        clearTimeout(entry.timer)
      }
      PublishedRoomsService.instance.pendingMapSaves.clear()
    }
    PublishedRoomsService.instance = baseUrl ? new PublishedRoomsService(baseUrl) : null
  }

  public getBaseUrl(): string {
    return this.baseUrl
  }

  public async listPublishedRooms(): Promise<PublicRoomInfo[]> {
    if (typeof fetch !== 'function') return []
    const res = await fetch(this.baseUrl, {
      method: 'GET',
      headers: { accept: 'application/json' },
    })
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, `Não foi possível listar salas publicadas (${res.status}).`))
    }
    const data = await res.json()
    if (!data || !Array.isArray(data.rooms)) return []
    return data.rooms.map(toPublicRoomInfo)
  }

  public async getPublishedRoom(code: string): Promise<{ room: PublicRoomInfo; mapData: StoredMapData } | null> {
    const normalized = normalizeCode(code)
    if (!normalized || typeof fetch !== 'function') return null
    const res = await fetch(`${this.baseUrl}/${encodeURIComponent(normalized)}`, {
      method: 'GET',
      headers: { accept: 'application/json' },
    })
    if (res.status === 404) return null
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, `Não foi possível carregar a sala publicada (${res.status}).`))
    }
    const data = await res.json()
    return {
      room: toPublicRoomInfo(data.room),
      mapData: data.mapData as StoredMapData,
    }
  }

  public async publishRoom(input: PublishRoomInput): Promise<PublicRoomInfo> {
    const code = normalizeCode(input.code)
    const name = input.name.trim() || 'Sala Publicada'
    const description = (input.description ?? '').trim()
    const color = (input.color ?? '#4c6ef5').trim() || '#4c6ef5'
    const maxPlayers = input.maxPlayers ?? 25
    if (input.picture !== undefined && input.picture !== null && !isSpacePicture(input.picture)) throw new Error('Foto do espaço inválida.')
    const storedMap = ensureStoredMapData(input.mapData)
    const mapHash = await hashMapData(storedMap)
    const auth = await signPayload([
      'lira:published-room:v1',
      'publish',
      code,
      0,
      mapHash,
      name,
      description,
      color,
      maxPlayers,
      ...(input.picture !== undefined ? [input.picture] : []),
    ])

    const res = await fetch(this.baseUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        code,
        name,
        description,
        color,
        maxPlayers,
        ...(input.picture !== undefined ? { picture: input.picture } : {}),
        ownerName: input.ownerName.trim() || 'Anfitrião',
        ownerColor: input.ownerColor || color,
        ...(Array.isArray(input.channels) ? { channels: input.channels } : {}),
        mapData: storedMap,
        ...(input.activeHost ? { activeHost: input.activeHost } : {}),
        auth,
      }),
    })

    if (!res.ok) {
      if (res.status === 409) {
        throw new Error('Já existe outra sala publicada com esse código no servidor.')
      }
      throw new Error(await parseErrorMessage(res, `Não foi possível publicar a sala (${res.status}).`))
    }
    const data = await res.json()
    return toPublicRoomInfo(data.room)
  }

  public async unpublishRoom(code: string): Promise<void> {
    const normalized = normalizeCode(code)
    if (!normalized) throw new Error('Código de sala inválido.')
    const auth = await signPayload(['lira:published-room:v1', 'unpublish', normalized, 0])
    const res = await fetch(`${this.baseUrl}/${encodeURIComponent(normalized)}`, {
      method: 'DELETE',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ auth }),
    })
    if (res.status === 404) return
    if (!res.ok) {
      if (res.status === 403) {
        throw new Error('Apenas quem publicou esta sala pode removê-la do servidor.')
      }
      throw new Error(await parseErrorMessage(res, `Não foi possível despublicar a sala (${res.status}).`))
    }
  }

  public async enterPublishedRoom(code: string, input: EnterPublishedRoomInput): Promise<EnterPublishedRoomResult> {
    const normalized = normalizeCode(code)
    const hostId = input.hostId.trim()
    const hostName = input.hostName.trim() || 'Participante'
    const playerCount = Math.max(1, input.playerCount ?? 1)
    const auth = await signPayload([
      'lira:published-room:v1',
      'session-claim',
      normalized,
      0,
      hostId,
      hostName,
      playerCount,
    ])

    const res = await fetch(`${this.baseUrl}/${encodeURIComponent(normalized)}/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        hostId,
        hostName,
        hostColor: input.hostColor,
        playerCount,
        includeMap: input.includeMap !== false,
        ...(input.takeover ? { takeover: true } : {}),
        ...(input.previousHostId ? { previousHostId: input.previousHostId } : {}),
        auth,
      }),
    })

    if (!res.ok) {
      if (res.status === 404) {
        const err = new Error('Esta sala não está mais publicada no servidor.') as Error & { status?: number }
        err.status = 404
        throw err
      }
      throw new Error(await parseErrorMessage(res, `Não foi possível entrar na sala publicada (${res.status}).`))
    }

    const data = await res.json()
    return {
      role: data.role === 'host' ? 'host' : 'guest',
      hostId: data.hostId || '',
      hostKeyFp: data.hostKeyFp || '',
      hostName: data.hostName,
      room: toPublicRoomInfo(data.room),
      mapData: data.mapData as StoredMapData | undefined,
    }
  }

  public async releasePublishedSession(code: string, hostId: string): Promise<void> {
    const normalized = normalizeCode(code)
    if (!normalized || !hostId || typeof fetch !== 'function') return
    try {
      const auth = await signPayload(['lira:published-room:v1', 'session-release', normalized, 0, hostId])
      await fetch(`${this.baseUrl}/${encodeURIComponent(normalized)}/session`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ hostId, auth }),
        keepalive: true,
      })
    } catch {
      // Best-effort release; server TTL will expire the session automatically if offline.
    }
  }

  public async savePublishedMap(
    code: string,
    mapData: MapData | StoredMapData,
    metadata?: SavePublishedMapMetadata,
  ): Promise<PublicRoomInfo | null> {
    const normalized = normalizeCode(code)
    if (!normalized || typeof fetch !== 'function') return null
    const storedMap = ensureStoredMapData(mapData)
    const mapHash = await hashMapData(storedMap)
    const expectedRevision = metadata?.expectedRevision ?? null
    if (metadata?.picture !== undefined && metadata.picture !== null && !isSpacePicture(metadata.picture)) throw new Error('Foto do espaço inválida.')
    const auth = await signPayload([
      'lira:published-room:v1',
      'update-map',
      normalized,
      0,
      mapHash,
      expectedRevision,
      ...(metadata?.picture !== undefined ? [metadata.picture] : []),
    ])

    const res = await fetch(`${this.baseUrl}/${encodeURIComponent(normalized)}/map`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        mapData: storedMap,
        ...(metadata?.name !== undefined ? { name: metadata.name } : {}),
        ...(metadata?.description !== undefined ? { description: metadata.description } : {}),
        ...(metadata?.color !== undefined ? { color: metadata.color } : {}),
        ...(metadata?.picture !== undefined ? { picture: metadata.picture } : {}),
        ...(Array.isArray(metadata?.channels) ? { channels: metadata.channels } : {}),
        ...(expectedRevision !== null ? { expectedRevision } : {}),
        auth,
      }),
    })

    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, `Não foi possível salvar alterações da sala no servidor (${res.status}).`))
    }
    const data = await res.json()
    return data?.room ? toPublicRoomInfo(data.room) : null
  }

  public startActiveSessionHeartbeat(
    code: string,
    hostId: string,
    getSnapshot: () => { hostName: string; hostColor?: string; playerCount: number },
  ) {
    this.stopActiveSessionHeartbeat(false)
    const normalized = normalizeCode(code)
    if (!normalized || !hostId) return

    const sendHeartbeat = () => {
      const snapshot = getSnapshot()
      void this.enterPublishedRoom(normalized, {
        hostId,
        hostName: snapshot.hostName,
        hostColor: snapshot.hostColor,
        playerCount: Math.max(1, snapshot.playerCount),
        includeMap: false,
      }).catch(() => {})
    }

    const timer = setInterval(sendHeartbeat, SESSION_HEARTBEAT_MS)
    this.activeHeartbeat = { code: normalized, hostId, getSnapshot, timer }
  }

  public updateActiveSessionNow() {
    if (!this.activeHeartbeat) return
    const { code, hostId, getSnapshot } = this.activeHeartbeat
    const snapshot = getSnapshot()
    void this.enterPublishedRoom(code, {
      hostId,
      hostName: snapshot.hostName,
      hostColor: snapshot.hostColor,
      playerCount: Math.max(1, snapshot.playerCount),
      includeMap: false,
    }).catch(() => {})
  }

  public stopActiveSessionHeartbeat(release = true) {
    const active = this.activeHeartbeat
    if (!active) return
    clearInterval(active.timer)
    this.activeHeartbeat = null
    if (release) {
      void this.releasePublishedSession(active.code, active.hostId)
    }
  }

  public scheduleMapSave(code: string, mapData: MapData | StoredMapData, metadata?: SavePublishedMapMetadata) {
    const normalized = normalizeCode(code)
    if (!normalized) return
    const storedMap = ensureStoredMapData(mapData)
    const existing = this.pendingMapSaves.get(normalized)
    if (existing) {
      clearTimeout(existing.timer)
      this.pendingMapSaves.delete(normalized)
    }
    const entry: PendingMapSync = {
      code: normalized,
      mapData: storedMap,
      metadata,
      timer: setTimeout(() => {
        this.pendingMapSaves.delete(normalized)
        const job = this.savePublishedMap(normalized, entry.mapData, entry.metadata).catch((err) => {
          console.warn('[PublishedRoomsService] Failed to sync map update to server:', err)
        })
        this.inFlightSyncs.add(job)
        void job.finally(() => this.inFlightSyncs.delete(job))
      }, MAP_SYNC_DEBOUNCE_MS),
    }
    this.pendingMapSaves.set(normalized, entry)
  }

  public async flushPendingMapSaves(): Promise<void> {
    const jobs: Promise<unknown>[] = [...this.inFlightSyncs]
    for (const [code, entry] of this.pendingMapSaves.entries()) {
      clearTimeout(entry.timer)
      this.pendingMapSaves.delete(code)
      const job = this.savePublishedMap(code, entry.mapData, entry.metadata).catch((err) => {
        console.warn('[PublishedRoomsService] Failed to flush map update to server:', err)
      })
      this.inFlightSyncs.add(job)
      void job.finally(() => this.inFlightSyncs.delete(job))
      jobs.push(job)
    }
    await Promise.all(jobs)
  }
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('beforeunload', () => {
    void PublishedRoomsService.getInstance().flushPendingMapSaves()
    PublishedRoomsService.getInstance().stopActiveSessionHeartbeat(true)
  })
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        void PublishedRoomsService.getInstance().flushPendingMapSaves()
      }
    })
  }
}
