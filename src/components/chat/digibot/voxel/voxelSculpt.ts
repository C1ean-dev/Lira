import type { Object3D } from 'three'
import { VoxelGrid } from './voxelBuilder'

type Point = readonly [x: number, y: number, z: number]
type Color = string | number

export function ellipsoid(grid: VoxelGrid, [cx, cy, cz]: Point, [rx, ry, rz]: Point, color: Color): VoxelGrid {
  for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
      for (let z = Math.ceil(cz - rz); z <= cz + rz; z++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1) {
          grid.set(x, y, z, color)
        }
      }
    }
  }
  return grid
}

export function voxelLine(grid: VoxelGrid, from: Point, to: Point, color: Color, radius = 0): VoxelGrid {
  const [x0, y0, z0] = from
  const dx = to[0] - x0
  const dy = to[1] - y0
  const dz = to[2] - z0
  const steps = Math.max(1, Math.ceil(2 * Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz))))
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + dx * i / steps)
    const y = Math.round(y0 + dy * i / steps)
    const z = Math.round(z0 + dz * i / steps)
    if (radius > 0) ellipsoid(grid, [x, y, z], [radius, radius, radius], color)
    else grid.set(x, y, z, color)
  }
  return grid
}

export function voxelRing(grid: VoxelGrid, [x, y, z]: Point, [rx, ry]: readonly [number, number], color: Color): VoxelGrid {
  for (let i = 0; i < 64; i++) {
    const angle = i * Math.PI / 32
    grid.set(x + Math.cos(angle) * rx, y + Math.sin(angle) * ry, z, color)
  }
  return grid
}

export function named<T extends Object3D>(object: T, name: string): T {
  object.name = name
  return object
}

export function sweptWing(
  side: number,
  span: number,
  rise: number,
  depth: number,
  outer: Color,
  inner: Color,
  rib: Color,
  style: 'feather' | 'membrane'
): VoxelGrid {
  const grid = new VoxelGrid()
  for (let x = 0; x <= span; x++) {
    const ratio = x / span
    const top = Math.round(rise * Math.sin(ratio * Math.PI * 0.58))
    const chord = Math.round(depth * Math.sin((0.2 + 0.8 * ratio) * Math.PI))
    const rear = style === 'feather' ? x % 2 : Math.round(1.5 * Math.abs(Math.sin(ratio * 3 * Math.PI)))
    const z = -Math.floor(x * 0.37)
    const bottom = top - chord + rear
    grid.box(side * x, Math.min(top, bottom), z, side * x, top, z, inner)
    grid.box(side * x, top - 1, z - 1, side * x, top, z, outer)
    grid.set(side * x, top, z + 1, rib)
    if (style === 'feather' && x % 2 === 1 && chord >= 2) {
      voxelLine(grid, [side * x, top - 1, z - 1], [side * (x - 1), bottom - 2, z - 2], outer)
    }
    if (style === 'membrane' && x % 3 === 0) {
      voxelLine(grid, [side * x, top, z + 1], [side * (x - 1), bottom, z], outer)
    }
  }
  return grid
}
