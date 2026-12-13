export function getDjPeerIdPrefix(roomId: string, ownerId: string): string {
  const safeRoom = roomId.replace(/[^a-zA-Z0-9_-]/g, '')
  const safeOwner = ownerId.replace(/-host$/, '').replace(/[^a-zA-Z0-9_-]/g, '').slice(-8)
  return `dj-${safeRoom}-${safeOwner}-`
}
