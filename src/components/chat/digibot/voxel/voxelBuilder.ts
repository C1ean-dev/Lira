import * as THREE from 'three'

export interface VoxelCell {
  x: number
  y: number
  z: number
  color: string | number
}

interface FaceDef {
  dir: readonly [number, number, number]
  shade: number
  corners: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
  ]
  /** Tangent offsets [du, dv] for vertex ambient occlusion on each corner. */
  aoAxes: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
  ]
  cornerSigns: readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ]
}

const FACES: readonly FaceDef[] = [
  {
    dir: [1, 0, 0],
    shade: 0.92,
    corners: [
      [0.5, -0.5, 0.5],
      [0.5, -0.5, -0.5],
      [0.5, 0.5, -0.5],
      [0.5, 0.5, 0.5],
    ],
    aoAxes: [
      [0, 1, 0],
      [0, 0, 1],
    ],
    cornerSigns: [
      [-1, 1],
      [-1, -1],
      [1, -1],
      [1, 1],
    ],
  },
  {
    dir: [-1, 0, 0],
    shade: 0.92,
    corners: [
      [-0.5, -0.5, -0.5],
      [-0.5, -0.5, 0.5],
      [-0.5, 0.5, 0.5],
      [-0.5, 0.5, -0.5],
    ],
    aoAxes: [
      [0, 1, 0],
      [0, 0, 1],
    ],
    cornerSigns: [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ],
  },
  {
    dir: [0, 1, 0],
    shade: 1.06,
    corners: [
      [-0.5, 0.5, 0.5],
      [0.5, 0.5, 0.5],
      [0.5, 0.5, -0.5],
      [-0.5, 0.5, -0.5],
    ],
    aoAxes: [
      [1, 0, 0],
      [0, 0, 1],
    ],
    cornerSigns: [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ],
  },
  {
    dir: [0, -1, 0],
    shade: 0.74,
    corners: [
      [-0.5, -0.5, -0.5],
      [0.5, -0.5, -0.5],
      [0.5, -0.5, 0.5],
      [-0.5, -0.5, 0.5],
    ],
    aoAxes: [
      [1, 0, 0],
      [0, 0, 1],
    ],
    cornerSigns: [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
  },
  {
    dir: [0, 0, 1],
    shade: 1.0,
    corners: [
      [-0.5, -0.5, 0.5],
      [0.5, -0.5, 0.5],
      [0.5, 0.5, 0.5],
      [-0.5, 0.5, 0.5],
    ],
    aoAxes: [
      [1, 0, 0],
      [0, 1, 0],
    ],
    cornerSigns: [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
  },
  {
    dir: [0, 0, -1],
    shade: 0.88,
    corners: [
      [0.5, -0.5, -0.5],
      [-0.5, -0.5, -0.5],
      [-0.5, 0.5, -0.5],
      [0.5, 0.5, -0.5],
    ],
    aoAxes: [
      [1, 0, 0],
      [0, 1, 0],
    ],
    cornerSigns: [
      [1, -1],
      [-1, -1],
      [-1, 1],
      [1, 1],
    ],
  },
]

function cellKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`
}

/** Mutable integer-coordinate voxel grid for sculpting articulated 3D models. */
export class VoxelGrid {
  private readonly cells = new Map<string, VoxelCell>()

  set(x: number, y: number, z: number, color: string | number): this {
    const ix = Math.round(x)
    const iy = Math.round(y)
    const iz = Math.round(z)
    this.cells.set(cellKey(ix, iy, iz), { x: ix, y: iy, z: iz, color })
    return this
  }

  clear(x: number, y: number, z: number): this {
    this.cells.delete(cellKey(Math.round(x), Math.round(y), Math.round(z)))
    return this
  }

  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    color: string | number
  ): this {
    const minX = Math.min(Math.round(x0), Math.round(x1))
    const maxX = Math.max(Math.round(x0), Math.round(x1))
    const minY = Math.min(Math.round(y0), Math.round(y1))
    const maxY = Math.max(Math.round(y0), Math.round(y1))
    const minZ = Math.min(Math.round(z0), Math.round(z1))
    const maxZ = Math.max(Math.round(z0), Math.round(z1))
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          this.set(x, y, z, color)
        }
      }
    }
    return this
  }

  toCells(): VoxelCell[] {
    return Array.from(this.cells.values())
  }
}

/**
 * Builds an optimized BufferGeometry from voxel cells by culling hidden internal
 * faces and baking subtle voxel ambient occlusion + face shading into vertex colors.
 */
export function buildVoxelGeometry(cells: readonly VoxelCell[], voxelSize = 1): THREE.BufferGeometry {
  const occupied = new Map<string, VoxelCell>()
  for (const cell of cells) {
    occupied.set(cellKey(cell.x, cell.y, cell.z), cell)
  }

  const positions: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const tmpColor = new THREE.Color()

  const hasVoxel = (x: number, y: number, z: number): number =>
    occupied.has(cellKey(x, y, z)) ? 1 : 0

  let vertexOffset = 0

  for (const cell of occupied.values()) {
    tmpColor.set(cell.color)

    for (const face of FACES) {
      const [dx, dy, dz] = face.dir
      const nx = cell.x + dx
      const ny = cell.y + dy
      const nz = cell.z + dz
      if (occupied.has(cellKey(nx, ny, nz))) continue

      const [uAxis, vAxis] = face.aoAxes
      const aoValues: number[] = []

      for (let c = 0; c < 4; c++) {
        const [cx, cy, cz] = face.corners[c]
        positions.push(
          (cell.x + cx) * voxelSize,
          (cell.y + cy) * voxelSize,
          (cell.z + cz) * voxelSize
        )
        normals.push(dx, dy, dz)

        const [su, sv] = face.cornerSigns[c]
        const side1 = hasVoxel(
          nx + uAxis[0] * su,
          ny + uAxis[1] * su,
          nz + uAxis[2] * su
        )
        const side2 = hasVoxel(
          nx + vAxis[0] * sv,
          ny + vAxis[1] * sv,
          nz + vAxis[2] * sv
        )
        const corner = hasVoxel(
          nx + uAxis[0] * su + vAxis[0] * sv,
          ny + uAxis[1] * su + vAxis[1] * sv,
          nz + uAxis[2] * su + vAxis[2] * sv
        )
        const ao = side1 && side2 ? 0.58 : 1 - (side1 + side2 + corner) * 0.13
        aoValues.push(ao)

        const factor = ao * face.shade
        colors.push(
          Math.min(1, tmpColor.r * factor),
          Math.min(1, tmpColor.g * factor),
          Math.min(1, tmpColor.b * factor)
        )
      }

      if (aoValues[0] + aoValues[2] < aoValues[1] + aoValues[3]) {
        indices.push(
          vertexOffset,
          vertexOffset + 1,
          vertexOffset + 3,
          vertexOffset + 1,
          vertexOffset + 2,
          vertexOffset + 3
        )
      } else {
        indices.push(
          vertexOffset,
          vertexOffset + 1,
          vertexOffset + 2,
          vertexOffset,
          vertexOffset + 2,
          vertexOffset + 3
        )
      }

      vertexOffset += 4
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  return geometry
}

export function createVoxelMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.58,
    metalness: 0.04,
  })
}

export function buildVoxelMesh(
  cells: readonly VoxelCell[],
  material: THREE.Material,
  voxelSize = 1
): THREE.Mesh {
  const geometry = buildVoxelGeometry(cells, voxelSize)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = false
  mesh.receiveShadow = false
  return mesh
}
