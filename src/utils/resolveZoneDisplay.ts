import type { MapData } from '../types/map'

export interface ResolvedZoneDisplay {
  id: string
  name: string
  isHouse: boolean
  houseId?: string
}

const HOUSE_ZONE_PREFIX = 'house-zone-'

/**
 * Resolves display metadata for either a root map zone, a house interior base zone
 * (`house-zone-<houseId>`), or a sub-zone inside a house interior.
 */
export function resolveZoneDisplay(
  zoneId: string | null | undefined,
  mapData: Pick<MapData, 'zones' | 'houseInteriors'> | null | undefined,
  currentHouseId?: string | null
): ResolvedZoneDisplay | null {
  if (!zoneId) return null

  const rootZone = mapData?.zones?.find((z) => z.id === zoneId)
  if (rootZone) {
    return { id: rootZone.id, name: rootZone.name, isHouse: false }
  }

  const interiors = mapData?.houseInteriors
  if (interiors) {
    const orderedEntries = currentHouseId && interiors[currentHouseId]
      ? [[currentHouseId, interiors[currentHouseId]] as const, ...Object.entries(interiors).filter(([id]) => id !== currentHouseId)]
      : Object.entries(interiors)

    for (const [houseId, interior] of orderedEntries) {
      if (!interior) continue
      if (zoneId === `${HOUSE_ZONE_PREFIX}${houseId}`) {
        return { id: zoneId, name: interior.name || 'Casa', isHouse: true, houseId }
      }
      const subZone = interior.zones?.find((z) => z.id === zoneId)
      if (subZone) {
        const name = interior.name ? `${interior.name} · ${subZone.name}` : subZone.name
        return { id: subZone.id, name, isHouse: true, houseId }
      }
    }
  }

  if (zoneId.startsWith(HOUSE_ZONE_PREFIX)) {
    const houseId = zoneId.slice(HOUSE_ZONE_PREFIX.length)
    return { id: zoneId, name: 'Casa', isHouse: true, ...(houseId ? { houseId } : {}) }
  }

  return null
}
