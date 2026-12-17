import { describe, expect, it } from 'vitest'
import { createEphemeralIdentityForTests } from '../../crypto/identityStore'
import * as announcements from '../../services/publicRoomMetadata'

describe('public room signatures', () => {
  it('binds the publisher to the room, metadata and operation', async () => {
    const publisher = await createEphemeralIdentityForTests()
    const room = { id: 'room-TEST', code: 'TEST', hostId: 'lira-TEST-host', hostName: 'Owner',
      name: 'Sala', playerCount: 1, maxPlayers: 12, color: '#000000', createdAt: 100, lastHeartbeat: 100 }
    const event = { type: 'ANNOUNCE_ROOM' as const, timestamp: 100, roomInfo: room }
    const signature = await announcements.signRoomAnnouncement(event, publisher)
    expect(await announcements.verifyRoomAnnouncement({ ...event, signature })).toBe(publisher.fingerprint)
    expect(await announcements.verifyRoomAnnouncement({ ...event,
      roomInfo: { ...room, hostName: 'Other' }, signature })).toBeNull()
    expect(await announcements.verifyRoomAnnouncement({ type: 'UNREGISTER_ROOM',
      roomId: room.code, timestamp: 100, signature })).toBeNull()
  })

  it('authenticates the photo independently, preserving compatibility with older announcements', async () => {
    const publisher = await createEphemeralIdentityForTests()
    const room = { id: 'room-TEST', code: 'TEST', hostId: 'host', hostName: 'Owner', name: 'Sala', playerCount: 1, maxPlayers: 12, color: '#000000', createdAt: 100, lastHeartbeat: 100 }
    const picture = 'data:image/webp;base64,YWJj'
    const event = { type: 'ANNOUNCE_ROOM', timestamp: 100, roomInfo: { ...room, picture } }
    const signature = await announcements.signRoomAnnouncement(event, publisher)
    expect(await announcements.verifyRoomAnnouncement({ ...event, signature })).toBe(publisher.fingerprint)
    expect(await announcements.verifyRoomAnnouncement({ ...event, signature, roomInfo: { ...room, picture: null } })).toBeNull()
    expect(await announcements.verifyRoomAnnouncement({ ...event, signature, roomInfo: room })).toBe(publisher.fingerprint)
  })
})
