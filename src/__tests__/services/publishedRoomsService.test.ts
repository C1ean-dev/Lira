import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEphemeralIdentityForTests, type LocalIdentity } from '../../crypto/identityStore'
import { importIdentityPublicKey, verifySignature, utf8Bytes, sha256, toHex } from '../../crypto/primitives'
import { mqttMock, FakeRoomSocket, roomSockets } from '../helpers/mockMqtt'
import { createEmptyWorkspace } from '../../editor/templates'
import { PublishedRoomsService } from '../../services/publishedRoomsService'
import { PublicRoomsService } from '../../services/publicRoomsService'

vi.mock('mqtt', async () => ({ default: { connect: (await import('../helpers/mockMqtt')).mqttMock.connect } }))

let testIdentity: LocalIdentity
vi.mock('../../crypto/identityStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../crypto/identityStore')>()
  return {
    ...actual,
    getLocalIdentity: async () => testIdentity,
  }
})

describe('PublishedRoomsService', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    vi.useFakeTimers()
    testIdentity = await createEphemeralIdentityForTests()
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    PublishedRoomsService.resetForTests()
  })

  afterEach(() => {
    PublishedRoomsService.resetForTests()
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('signs and publishes a room with compressed mapData to lira-signaling', async () => {
    const map = createEmptyWorkspace()
    map.name = 'Escritório Central'
    fetchMock.mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        room: {
          id: 'room-ROOM-AAA',
          code: 'ROOM-AAA',
          name: 'Escritório Central',
          description: 'Sala fixa',
          color: '#4c6ef5',
          maxPlayers: 25,
          zonesCount: map.zones.length,
          furnitureCount: map.furniture.length,
          ownerKeyFp: testIdentity.fingerprint,
          ownerName: 'Lucas',
          hostId: '',
          hostName: 'Lucas',
          hostKeyFp: testIdentity.fingerprint,
          playerCount: 0,
          createdAt: 1000,
          updatedAt: 1000,
          lastHeartbeat: 1000,
          revision: 1,
          isServerPublished: true,
        },
      }),
    })

    const svc = PublishedRoomsService.getInstance()
    const published = await svc.publishRoom({
      code: 'room-aaa',
      name: 'Escritório Central',
      description: 'Sala fixa',
      color: '#4c6ef5',
      maxPlayers: 25,
      ownerName: 'Lucas',
      ownerColor: '#20c997',
      mapData: map,
    })

    expect(published.code).toBe('ROOM-AAA')
    expect(published.isServerPublished).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/published-rooms$/)
    expect(init.method).toBe('POST')

    const body = JSON.parse(init.body)
    expect(body.code).toBe('ROOM-AAA')
    expect(body.auth.publicKey).toBe(testIdentity.publicKeyB64)
    const mapHash = toHex(await sha256(utf8Bytes(JSON.stringify(body.mapData))))
    const canonical = JSON.stringify([
      'lira:published-room:v1',
      'publish',
      'ROOM-AAA',
      body.auth.timestamp,
      mapHash,
      'Escritório Central',
      'Sala fixa',
      '#4c6ef5',
      25,
    ])
    const pubKey = await importIdentityPublicKey(body.auth.publicKey)
    expect(await verifySignature(pubKey, body.auth.signature, utf8Bytes(canonical))).toBe(true)
  })

  it('claims a session with a valid P-256 signature and returns role + mapData', async () => {
    const map = createEmptyWorkspace()
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        role: 'host',
        hostId: 'lira-ROOM-1-host-xyz',
        hostKeyFp: testIdentity.fingerprint,
        room: {
          id: 'room-ROOM-1',
          code: 'ROOM-1',
          name: 'Sala Fixa',
          color: '#4c6ef5',
          maxPlayers: 25,
          ownerKeyFp: testIdentity.fingerprint,
          hostId: 'lira-ROOM-1-host-xyz',
          hostName: 'Ana',
          hostKeyFp: testIdentity.fingerprint,
          playerCount: 1,
          createdAt: 1000,
          lastHeartbeat: 1000,
          isServerPublished: true,
        },
        mapData: map,
      }),
    })

    const svc = PublishedRoomsService.getInstance()
    const result = await svc.enterPublishedRoom('room-1', {
      hostId: 'lira-ROOM-1-host-xyz',
      hostName: 'Ana',
      hostColor: '#ff0000',
      playerCount: 1,
    })

    expect(result.role).toBe('host')
    expect(result.mapData).toBeTruthy()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/published-rooms\/ROOM-1\/session$/)
    expect(init.method).toBe('POST')
    const body = JSON.parse(init.body)
    const canonical = JSON.stringify([
      'lira:published-room:v1',
      'session-claim',
      'ROOM-1',
      body.auth.timestamp,
      'lira-ROOM-1-host-xyz',
      'Ana',
      1,
    ])
    const pubKey = await importIdentityPublicKey(body.auth.publicKey)
    expect(await verifySignature(pubKey, body.auth.signature, utf8Bytes(canonical))).toBe(true)
  })

  it('debounces and flushes map updates to PUT /published-rooms/:code/map', async () => {
    const map = createEmptyWorkspace()
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        room: {
          id: 'room-MAP-1',
          code: 'MAP-1',
          name: 'Mapa Editável',
          color: '#4c6ef5',
          maxPlayers: 25,
          ownerKeyFp: testIdentity.fingerprint,
          hostId: 'h1',
          hostName: 'Ana',
          hostKeyFp: testIdentity.fingerprint,
          playerCount: 1,
          createdAt: 1000,
          lastHeartbeat: 1000,
          revision: 2,
          isServerPublished: true,
        },
      }),
    })

    const svc = PublishedRoomsService.getInstance()
    svc.scheduleMapSave('MAP-1', map, { name: 'Mapa Editável' })
    svc.scheduleMapSave('MAP-1', { ...map, name: 'Mapa Editável v2' }, { name: 'Mapa Editável v2' })
    expect(fetchMock).not.toHaveBeenCalled()

    await svc.flushPendingMapSaves()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/published-rooms\/MAP-1\/map$/)
    expect(init.method).toBe('PUT')
    const body = JSON.parse(init.body)
    expect(body.name).toBe('Mapa Editável v2')
  })

  it('signs the space picture on map updates and reads it from the public server list', async () => {
    const map = createEmptyWorkspace()
    const picture = 'data:image/webp;base64,YWJj'
    const room = { code: 'PHOTO-1', name: 'Photo', picture }
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ room }) })
    const svc = PublishedRoomsService.getInstance()
    expect((await svc.savePublishedMap('PHOTO-1', map, { picture }))?.picture).toBe(picture)
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.picture).toBe(picture)
    const mapHash = toHex(await sha256(utf8Bytes(JSON.stringify(body.mapData))))
    const signed = JSON.stringify(['lira:published-room:v1', 'update-map', 'PHOTO-1', body.auth.timestamp, mapHash, null, picture])
    expect(await verifySignature(await importIdentityPublicKey(body.auth.publicKey), body.auth.signature, utf8Bytes(signed))).toBe(true)
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ rooms: [room] }) })
    expect((await svc.listPublishedRooms())[0].picture).toBe(picture)
  })

  it('unpublishes a room via signed DELETE /published-rooms/:code', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, code: 'DEL-1' }),
    })

    const svc = PublishedRoomsService.getInstance()
    await svc.unpublishRoom('del-1')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/published-rooms\/DEL-1$/)
    expect(init.method).toBe('DELETE')
    const body = JSON.parse(init.body)
    const canonical = JSON.stringify(['lira:published-room:v1', 'unpublish', 'DEL-1', body.auth.timestamp])
    const pubKey = await importIdentityPublicKey(body.auth.publicKey)
    expect(await verifySignature(pubKey, body.auth.signature, utf8Bytes(canonical))).toBe(true)
  })
})

describe('PublicRoomsService merged with server-published rooms', () => {
  const listeners = new Map<string, () => void>()

  beforeEach(async () => {
    vi.useFakeTimers()
    mqttMock.reset()
    roomSockets.length = 0
    listeners.clear()
    testIdentity = await createEphemeralIdentityForTests()
    vi.stubGlobal('WebSocket', FakeRoomSocket)
    vi.stubGlobal('window', {
      WebSocket: FakeRoomSocket,
      addEventListener: (event: string, fn: () => void) => listeners.set(event, fn),
    })
    PublishedRoomsService.resetForTests()
    ;(PublicRoomsService as any).instance = null
  })

  afterEach(() => {
    listeners.get('offline')?.()
    PublishedRoomsService.resetForTests()
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    ;(PublicRoomsService as any).instance = null
  })

  it('lists persistent server-published rooms even with 0 online alongside MQTT fallback rooms', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        rooms: [
          {
            id: 'room-SERVER-1',
            code: 'SERVER-1',
            name: 'Vila Oficial',
            description: 'Sempre disponível',
            color: '#4c6ef5',
            maxPlayers: 25,
            ownerKeyFp: testIdentity.fingerprint,
            ownerName: 'Lucas',
            hostId: '',
            hostName: 'Lucas',
            hostKeyFp: testIdentity.fingerprint,
            playerCount: 0,
            createdAt: 1000,
            updatedAt: 1000,
            lastHeartbeat: 1000,
            revision: 3,
            isServerPublished: true,
          },
        ],
      }),
    }))

    const service = PublicRoomsService.getInstance()
    await service.syncServerPublishedRooms()

    // Even after stale threshold passes, server-published room remains listed.
    await vi.advanceTimersByTimeAsync(60_000)
    expect(service.getRooms()).toMatchObject([
      { code: 'SERVER-1', name: 'Vila Oficial', playerCount: 0, isServerPublished: true },
    ])

    // MQTT fallback rooms still appear in parallel.
    mqttMock.clients[0].emit('connect')
    mqttMock.clients[0].receive({
      type: 'ANNOUNCE_ROOM',
      roomInfo: {
        id: 'room-MQTT-1',
        code: 'MQTT-1',
        name: 'Sala MQTT',
        hostId: 'peer-mqtt',
        hostName: 'Carla',
        playerCount: 2,
        maxPlayers: 10,
        color: '#20c997',
      },
    })

    const rooms = service.getRooms()
    expect(rooms.map((r) => r.code)).toEqual(['MQTT-1', 'SERVER-1'])
  })
})
