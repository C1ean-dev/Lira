import type { HouseInteriorSpace } from '../../types/map'
import { houseInteriorToMapData, isPlayerOnHouseExit } from '../houseInterior'
import { checkCollision } from './collision'
import { findPath } from './pathfinding'

export function exitPlacement(interior: HouseInteriorSpace, tileX: number, tileY: number) {
  const map = houseInteriorToMapData(interior)
  const width = interior.exitDoor.width
  const x = Math.min(tileX, map.width - width - 1)
  const y = tileY
  const door = { x, y, width }
  const spawn = map.spawnPoint
  if (!Number.isInteger(tileX) || !Number.isInteger(y) || x < 1 || tileX >= map.width - 1 || y < 1 || y >= map.height - 1) {
    return { door, error: 'Escolha um ponto no piso interno.' }
  }
  if (isPlayerOnHouseExit(spawn.x, spawn.y, door)) {
    return { door, error: 'Deixe livre o ponto de entrada da casa.' }
  }
  for (let dx = 0; dx < width; dx++) {
    if (checkCollision(x + dx, y, map)) return { door, error: 'A saída precisa de espaço livre.' }
  }
  const path = findPath(spawn.x, spawn.y, x, y, map)
  const end = path[path.length - 1]
  if (!end || end.x !== x || end.y !== y) return { door, error: 'Não há caminho da entrada até esse ponto.' }
  return { door, error: null }
}
