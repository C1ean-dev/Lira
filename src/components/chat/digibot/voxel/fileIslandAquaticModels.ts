import { Group } from 'three'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine, voxelRing } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

type Serpent = 'sea' | 'mega' | 'metal' | 'air'

const serpents = {
  sea: { skin: '#0F7E94', light: '#35A9BC', dark: '#0A4F66', belly: '#F2F5F4', shell: '#F5C518', trim: '#FF9E1B', fin: '#0B5E73' },
  mega: { skin: '#D92332', light: '#F04A4A', dark: '#5B4B9E', belly: '#F4F7F7', shell: '#D9A83C', trim: '#D7DEE8', fin: '#C81E2E' },
  metal: { skin: '#D9A62E', light: '#F2CE62', dark: '#9A6E1C', belly: '#C3CCD6', shell: '#E3B33C', trim: '#D7DEE8', fin: '#D9A62E' },
  air: { skin: '#526FAF', light: '#8199D2', dark: '#49507E', belly: '#AAB5D0', shell: '#DDD4BB', trim: '#FFF6DA', fin: '#D55343' },
}

function serpentBody(kind: Serpent) {
  const p = serpents[kind]
  const grid = new VoxelGrid()
  for (let step = 0; step <= 64; step++) {
    const t = step / 64
    const angle = (-0.1 + t * 1.72) * Math.PI
    const x = Math.round(Math.cos(angle) * (5.8 + t))
    const y = Math.round(2.5 + 12 * t ** 3.5)
    const z = Math.round(Math.sin(angle) * 7.4)
    const radius = 1.55 + 1.7 * t
    const band = Math.floor(step / 4)
    const redBand = kind === 'sea' && [10, 11, 32, 33, 54, 55].includes(step)
    const purpleBand = kind === 'mega' && [14, 15, 34, 35, 52, 53].includes(step)
    const color = redBand ? '#D92B1F'
      : purpleBand ? p.dark
      : kind === 'sea' ? (step % 16 === 0 ? p.light : p.skin)
      : kind === 'mega' ? (step % 16 === 0 ? p.light : p.skin)
      : kind === 'metal' ? (step % 8 === 0 ? p.dark : band % 2 === 1 ? p.light : p.skin)
      : band % 3 === 1 ? p.light : p.skin
    ellipsoid(grid, [x, y, z], [radius, Math.min(y + 0.15, radius), radius], color)
    const bellyColor = kind === 'sea' && step % 4 === 0 ? '#C9D4D6'
      : kind === 'mega' && step % 4 === 0 ? '#D8E4E6'
      : kind === 'metal' && step % 4 === 0 ? '#8E99A6' : p.belly
    if (kind === 'mega') {
      // Official MegaSeadramon is mostly white in front, red along the back.
      ellipsoid(grid, [x, y - 0.7, z + 0.65], [radius * 0.78, radius * 0.88, radius * 0.92], bellyColor)
    } else if (kind === 'metal') {
      // Silver segmented underside inside the gold Chrome Digizoid coil.
      ellipsoid(grid, [x, y - 1.05, z + 0.45], [radius * 0.62, radius * 0.76, radius * 0.86], bellyColor)
    } else {
      ellipsoid(grid, [x, y - 1, z + 0.5], [radius * 0.69, radius * 0.8, radius * 0.91], bellyColor)
    }
    if (kind === 'sea' && step % 8 === 4 && step > 8 && step < 56) {
      grid.set(x, y + radius, z, p.dark)
      grid.set(x, y + radius + 1, z - 1, p.dark)
      grid.set(x, y + radius + 2, z - 2, p.dark)
    }
    if (kind === 'mega' && step % 6 === 0 && step > 5 && step < 62) {
      // Tall red dorsal blade fins, tallest near the neck.
      const height = step > 42 ? 3 : 2
      for (let h = 0; h <= height; h++) {
        grid.set(x, y + radius + h, z - Math.floor(h / 2), p.fin)
      }
    }
    if (kind === 'metal' && step % 8 === 4 && step > 8 && step < 60) {
      // Gold dorsal blade spikes with silver tips.
      const height = step > 40 ? 3 : 2
      for (let h = 0; h <= height; h++) {
        grid.set(x, y + radius + h, z - Math.floor(h / 2), h === height ? p.trim : p.fin)
      }
    }
    if (kind === 'air' && step % 4 === 0) {
      grid.set(x, y + radius, z, p.dark)
      grid.set(x, y + radius + 1, z - 1, p.fin)
    }
  }
  return grid
}

function serpentSkull(kind: Serpent) {
  const p = serpents[kind]
  if (kind === 'sea') {
    const skull = ellipsoid(new VoxelGrid(), [0, 1, 0], [3.8, 3.4, 4.2], p.shell)
    ellipsoid(skull, [0, 0.2, 4.5], [2.6, 2, 4.8], p.shell)
    ellipsoid(skull, [0, -0.3, 8.2], [1.7, 1.3, 2.2], p.trim)
    ellipsoid(skull, [0, 4, 0.5], [1.6, 1.2, 3.5], '#1A1A22')
    voxelLine(skull, [0, 4, -1], [0, 8, -4], p.shell, 1)
    voxelLine(skull, [0, 4, 1.5], [0, 7, -1.5], p.shell, 1)
    skull.set(-1, 0, 9.5, '#1A1A22').set(1, 0, 9.5, '#1A1A22')
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 4; i++) {
        skull.box(side * (3 + i), 0, -2, side * (3 + i), 4 - Math.abs(i - 1), -1, p.shell)
      }
      voxelLine(skull, [side * 3, 4, -2], [side * 7, 6, -3], p.shell, 1)
      skull.box(side * 3, 1, 3, side * 4, 3, 4, '#1A1A22')
        .set(side * 4, 2, 4, '#2E7FD9')
        .set(side * 4, 3, 4, '#BFE3FF')
        .set(side * 3, 2, 4, '#2E7FD9')
      for (let t = 0; t < 3; t++) skull.set(side * 2, -2, 5 + t * 2, '#FFFFFF')
    }
    return skull
  }
  if (kind === 'mega') {
    // Golden armored head: long beak-like snout, green hair, blue eyes.
    const gold = p.shell
    const goldDark = '#A97A24'
    const skull = ellipsoid(new VoxelGrid(), [0, 1.2, 0], [3.9, 3.4, 4.4], gold)
    ellipsoid(skull, [0, 0.6, 4.6], [2.7, 2, 4.6], gold)
    ellipsoid(skull, [0, 0.1, 8.4], [1.8, 1.4, 2.4], '#E8BE5A')
    ellipsoid(skull, [0, 3.6, 1], [2.2, 1.4, 3.6], goldDark)
    skull.box(-2, 3, 6, 2, 3, 7, goldDark)
    for (const side of [-1, 1]) {
      // Backward gold horns beside the green hair.
      voxelLine(skull, [side * 2, 4, -1], [side * 3, 5, -4], gold, 1)
      voxelLine(skull, [side * 3, 2, -2], [side * 5, 3, -6], goldDark, 1)
      // Green hair strands flowing back.
      for (let s = 0; s < 4; s++) {
        voxelLine(skull, [side * (2 + (s % 2)), 4 - s * 2, -3], [side * (4 + (s % 2)), 3 - s * 2, -9 - (s % 2)], s % 2 ? '#2E7D32' : '#43A047', 1)
      }
      // Eye: blue iris in a red-rimmed socket.
      skull.box(side * 3, 2, 3, side * 4, 3, 4, '#8E1420')
        .set(side * 4, 2, 4, '#2E7FD9')
        .set(side * 4, 3, 4, '#BFE3FF')
        .set(side * 3, 2, 4, '#2E7FD9')
      for (let t = 0; t < 4; t++) skull.set(side * 2, -2, 4 + t * 2, '#FFFFFF')
    }
    voxelLine(skull, [0, 4, -2], [0, 3, -9], '#2E7D32', 1)
    voxelLine(skull, [-1, 4, -2], [-2, 2, -9], '#43A047', 1)
    voxelLine(skull, [1, 4, -2], [2, 2, -9], '#43A047', 1)
    return skull
  }
  if (kind === 'metal') {
    // Angular gold Chrome Digizoid helmet, silver hair, cannon snout.
    const gold = p.shell
    const goldDark = '#A97A24'
    const silver = '#B9C2CC'
    const hair = '#8E93A8'
    const skull = new VoxelGrid()
    skull.box(-3, 0, -3, 3, 4, 2, gold)
    skull.box(-2, 5, -2, 2, 5, 1, gold)
    skull.box(-2, 0, 3, 2, 3, 6, gold)
    skull.box(-3, 0, 1, -3, 2, 4, goldDark).box(3, 0, 1, 3, 2, 4, goldDark)
    skull.box(-2, 4, 3, 2, 4, 5, goldDark)
    // Tall triangular blade fin on top, silver leading edge, rivet holes.
    for (let h = 0; h <= 5; h++) {
      const zBack = Math.round(-2 + h * 0.45)
      const zFront = Math.round(3 - h * 0.55)
      const half = h < 3 ? 1 : 0
      skull.box(-half, 6 + h, zBack, half, 6 + h, zFront, gold)
      skull.set(0, 6 + h, zFront, silver)
    }
    skull.set(1, 7, 0, '#3A3F4A').set(-1, 7, 0, '#3A3F4A').set(0, 9, 0, '#3A3F4A')
    for (const side of [-1, 1]) {
      // Side vents: three black slits on the helmet cheek.
      for (let v = 0; v < 3; v++) skull.box(side * 3, 3, -3 + v * 2, side * 3, 4, -3 + v * 2, '#22263E')
      // Red eye under an angular brow.
      skull.box(side * 3, 2, 4, side * 3, 3, 4, '#22263E')
        .set(side * 3, 2, 4, '#E5322D')
      skull.box(side * 3, 4, 3, side * 3, 4, 5, goldDark)
      // Long silver hair flowing back in strands.
      for (let strand = 0; strand < 5; strand++) {
        voxelLine(skull, [side * (2 + (strand % 2)), 4 - strand, -3],
          [side * (4 + (strand % 2)), 2 - strand, -11 - (strand % 3)], strand % 2 ? '#6E748C' : hair, 1)
      }
      for (let t = 0; t < 3; t++) skull.set(side * 2, -1, 3 + t * 2, '#FFFFFF')
    }
    voxelLine(skull, [0, 5, -3], [0, 3, -12], hair, 1)
    voxelLine(skull, [-1, 5, -3], [-2, 2, -11], '#6E748C', 1)
    voxelLine(skull, [1, 5, -3], [2, 2, -11], '#6E748C', 1)
    return skull
  }
  const skull = ellipsoid(new VoxelGrid(), [0, 1, 0], [4.6, 4, 4.5], p.shell)
  ellipsoid(skull, [0, 0.1, 4], [3.6, 2.6, 4.3], p.skin)
  ellipsoid(skull, [0, 2.3, 2.1], [3.7, 2.2, 4], p.shell)
  for (const side of [-1, 1]) {
    voxelLine(skull, [side * 2, 2, -1], [side * 4, 4, -3], p.trim, 1)
    voxelLine(skull, [side * 3, 0, 2], [side * 5, 2, -3], p.fin, 1)
    skull.box(side * 3, 1, 3, side * 4, 2, 4, '#22263E')
      .set(side * 4, 1, 4, '#EDC34C')
      .set(side * 4, 2, 4, '#FFF1C3')
  }
  return skull
}

function seaWing(side: number, kind: Serpent) {
  const p = serpents[kind]
  const wing = new VoxelGrid()
  const span = kind === 'air' ? 13 : kind === 'mega' || kind === 'metal' ? 7 : 5
  for (let x = 0; x <= span; x++) {
    const progress = x / span
    const top = Math.floor(x * 0.48)
    const depth = Math.round((kind === 'air' ? 8 : kind === 'mega' || kind === 'metal' ? 5 : 4) * Math.sin(progress * Math.PI * 0.92)) + 1
    const front = -Math.floor(x * 0.45)
    wing.box(side * x, top - 1, front - depth, side * x, top, front, p.fin)
      .set(side * x, top, front, kind === 'sea' ? p.dark : kind === 'mega' ? '#F4F7F7' : p.trim)
      .set(side * x, top, front - depth, p.dark)
    if (kind === 'air' && x % 2 === 0) {
      voxelLine(wing, [side * x, top, front - 1], [side * (x + 1), top - 2, front - depth - 2], p.light)
    }
  }
  return wing
}

function tailFin(side: number, color: string, trim: string) {
  const grid = new VoxelGrid()
  for (let x = 0; x <= 7; x++) {
    const sweep = -Math.floor(x * 0.75)
    const width = Math.max(0, 3 - Math.floor(x / 2))
    grid.box(side * x, 0, sweep - width, side * x, 0, sweep + width, color)
    grid.set(side * x, 1, sweep + width, trim)
  }
  return grid
}

function createSeaSerpentRig(kind: Serpent) {
  const p = serpents[kind]
  const size = kind === 'air' ? 0.079 : 0.077
  const colors: readonly [string, string, string] = kind === 'mega'
    ? ['#FFFFFF', '#F3D463', '#6C8FED'] : ['#FFFFFF', '#76D9F0', p.fin]
  const tailColor = kind === 'sea' ? '#D92B1F' : kind === 'mega' ? '#43A047' : kind === 'metal' ? '#D9A62E' : p.fin
  const tailTrim = kind === 'sea' ? '#8F1D14' : kind === 'mega' ? '#2E7D32' : kind === 'metal' ? '#D7DEE8' : p.trim
  const tail = tailFin(1, tailColor, tailTrim)
  for (const cell of tailFin(-1, tailColor, tailTrim).toCells()) tail.set(cell.x, cell.y, cell.z, cell.color)
  const javelin = new VoxelGrid()
  if (kind === 'mega') {
    // Flat wavy silver blade jutting forward from the forehead.
    let prevY = 3
    for (let z = 0; z <= 11; z++) {
      const wave = 3 + Math.round(Math.sin(z * 0.7) * 0.9)
      const color = z % 3 === 0 ? '#AEB9C6' : p.trim
      voxelLine(javelin, [0, prevY, Math.max(0, z - 1)], [0, wave, z], color)
      if (z < 7) voxelLine(javelin, [0, prevY - 1, Math.max(0, z - 1)], [0, wave - 1, z], color)
      prevY = wave
    }
    javelin.box(-1, 2, 0, 1, 3, 1, p.shell)
  } else {
    voxelLine(javelin, [0, 1, 1], [0, 5, 4], p.trim, 1)
    voxelLine(javelin, [0, 5, 4], [0, 4, 6], p.shell, 1)
    voxelLine(javelin, [0, 4, 6], [0, 8, 10], p.trim)
  }
  const muzzle = new VoxelGrid()
    .box(-2, -1, -1, 2, 2, 0, '#A97A24')
    .box(-1, 0, 1, 1, 1, 2, '#B9C2CC')
    .box(-1, 0, 3, 1, 1, 3, '#2A2F38')
    .set(0, 0, 3, '#E5322D').set(0, 1, 3, '#D7DEE8')
    .set(-1, 1, 3, '#D7DEE8').set(1, 0, 3, '#D7DEE8')

  return createVoxelWolfRig(size, colors, (body, add) => {
    const hips = named(add(body, [0, 0.5, 0], serpentBody(kind)), 'aquatic-body')
    if (kind === 'sea') hips.children[0].name = 'coiled-body'
    const head = named(add(hips, [2.35, 16, -5.5], serpentSkull(kind)), 'aquatic-head')
    if (kind === 'mega') named(add(head, [0, 0.4, 2.4], javelin), 'lightning-javelin')
    if (kind === 'metal') named(add(head, [0, 1.2, 6.3], muzzle), 'nose-cannon')
    const left = add(hips, [4.2, kind === 'air' ? 10.5 : 9.5, -5.6], seaWing(1, kind))
    const right = add(hips, [-0.7, kind === 'air' ? 10.5 : 9.5, -5.6], seaWing(-1, kind))
    if (kind === 'air') left.name = 'flight-wings'
    const barAnchor = new Group()
    barAnchor.position.set(0, 8, 6).multiplyScalar(size)
    hips.add(barAnchor)
    return {
      hips, head,
      jaw: add(head, [0, -1.6, 1.6], kind === 'sea'
        ? ellipsoid(new VoxelGrid(), [0, -0.4, 3.2], [2.4, 1.1, 5.2], p.belly)
            .box(-1, 1, 3, 1, 1, 7, '#6C3FA0')
            .set(-2, 1, 6, '#FFFFFF').set(2, 1, 6, '#FFFFFF')
            .set(-2, 1, 4, '#FFFFFF').set(2, 1, 4, '#FFFFFF')
        : kind === 'mega'
          ? ellipsoid(new VoxelGrid(), [0, -0.4, 3.4], [2.5, 1.1, 5.4], '#C81E2E')
              .box(-1, 1, 3, 1, 1, 8, '#8E44AD')
              .set(-2, 1, 7, '#FFFFFF').set(2, 1, 7, '#FFFFFF')
              .set(-2, 1, 5, '#FFFFFF').set(2, 1, 5, '#FFFFFF')
          : kind === 'metal'
            ? ellipsoid(new VoxelGrid(), [0, -0.3, 3], [2.4, 1.1, 4.8], '#B9C2CC')
                .box(-1, 1, 2, 1, 1, 7, '#C81E2E')
                .set(-2, 1, 6, '#FFFFFF').set(2, 1, 6, '#FFFFFF')
                .set(-2, 1, 4, '#FFFFFF').set(2, 1, 4, '#FFFFFF')
            : ellipsoid(new VoxelGrid(), [0, 0, 2.4], [3.4, 1.25, 4.6], p.belly)),
      front: [barAnchor, new Group()],
      frontGrip: [0, 0, 0],
      rear: [new Group(), new Group()],
      tail: add(hips, [5.4, 2.7, -2.8], tail),
      wings: [left, right],
      mouth: [0, -0.2, 7.5],
      guard: [0, 12.4, 8.5],
    }
  }, {
    grid: ellipsoid(new VoxelGrid(), [0, 0, 0], [1.4, 1.4, 4.5], colors[1]),
    anchor: [2.35, kind === 'mega' ? 22 : 16.5, 3.2],
    travel: 0.78,
  })
}

export const createSeadramonVoxelRig = () => createSeaSerpentRig('sea')
export const createMegaSeadramonVoxelRig = () => createSeaSerpentRig('mega')
export const createMetalSeadramonVoxelRig = () => createSeaSerpentRig('metal')
// Airdramon desenhado em grade fina (voxel 0,038, propScale 2), fiel à
// referência composta oficial: máscara óssea branca de focinho longo, olhos
// vermelhos, chifres brancos, juba de fogo, corpo serpentino azul segmentado,
// asas vermelhas enormes rasgadas e ponta da cauda em chama.
export function createAirdramonVoxelRig() {
  const size = 0.038
  const teal = '#1E9BB5'
  const tealLight = '#4FC3D9'
  const tealDark = '#146B8A'
  const indigo = '#3D4E8F'
  const indigoDark = '#2A3568'
  const indigoLight = '#5A6DB3'
  const bone = '#F4EFE2'
  const boneShade = '#D8CFB8'
  const boneDark = '#A99E84'
  const black = '#1C1A24'
  const red = '#D63A2E'
  const redDark = '#9E241F'
  const orange = '#F2762E'
  const amber = '#F5A623'
  const yellow = '#F7C948'
  const mouth = '#8E1F2F'
  const tongue = '#D94F5C'

  // Corpo serpentino: cauda enrolada na base, pescoço subindo em S.
  const body = new VoxelGrid()
  const spine: Array<[number, number, number, number]> = [
    [17, 9, -5, 2.2], [15, 5, -1, 3], [11, 3.4, 3, 3.8], [5, 3.2, 6, 4.4],
    [-3, 3.2, 6.5, 4.8], [-10, 3.6, 4, 5], [-14, 5.5, 0, 5], [-14, 9, -4, 4.8],
    [-10, 12.5, -5, 4.6], [-4, 14.5, -4, 4.6], [1, 17, -2.5, 4.7], [3, 21, -1, 4.7],
    [3.5, 26, 0, 4.6], [3, 31, 0.5, 4.4], [2.5, 35.5, 1, 4.2],
  ]
  const dense: Array<[number, number, number, number]> = []
  for (let i = 0; i < spine.length - 1; i++) {
    const [x0, y0, z0, r0] = spine[i]
    const [x1, y1, z1, r1] = spine[i + 1]
    const steps = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 1.6))
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      dense.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, r0 + (r1 - r0) * t])
    }
  }
  dense.push(spine[spine.length - 1])
  dense.forEach(([x, y, z, r], i) => {
    const band = Math.floor(i / 3)
    ellipsoid(body, [x, y, z], [r, Math.min(r, y - 0.4), r], band % 3 === 1 ? tealLight : teal)
    // Barriga índigo segmentada na frente/embaixo do tubo, sem furar o chão.
    const bellyY = y - r * 0.28
    ellipsoid(body, [x, bellyY, z + r * 0.5],
      [r * 0.72, Math.min(r * 0.7, Math.max(0.7, bellyY - 0.45)), r * 0.72],
      band % 2 ? indigo : indigoDark)
    const innerY = y - r * 0.5
    ellipsoid(body, [x, innerY, z + r * 0.7],
      [r * 0.5, Math.min(r * 0.42, Math.max(0.6, innerY - 0.45)), r * 0.5],
      band % 2 ? indigoLight : indigo)
    // Espinhos dorsais teal-escuros colados nas costas.
    if (i % 4 === 2 && y > 8) {
      body.set(x, y + r * 0.82, z - r * 0.42, tealDark)
      body.set(x, y + r * 0.82 + 1.1, z - r * 0.52, tealDark)
    }
  })
  // Anéis segmentados claros no pescoço.
  for (const y of [19, 23, 27, 31]) {
    voxelRing(body, [3.2, y, 0], [4.7, 4.7], tealLight)
  }

  // Cabeça: máscara óssea branca, focinho longo, juba de fogo.
  const skull = new VoxelGrid()
  ellipsoid(skull, [0, 2, -1], [5.6, 5, 6], bone)
  ellipsoid(skull, [0, 4.6, -1.5], [4.6, 3, 5], bone)
  ellipsoid(skull, [0, 0.8, 4.5], [3.9, 3.4, 6.4], bone)
  ellipsoid(skull, [0, 0.2, 10], [2.7, 2.5, 5], bone)
  ellipsoid(skull, [0, 0.4, 14], [1.9, 1.8, 2.8], boneShade)
  skull.box(-2.4, 4.2, 5, 2.4, 5.2, 11, boneShade) // crista do focinho
  skull.box(-1, 5.4, 6, 1, 6.2, 9, bone)
  skull.set(-1.3, 1.5, 16, black).set(1.3, 1.5, 16, black) // narinas
  skull.box(-2.1, -1.7, 8.5, 2.1, -1.1, 15.2, mouth) // interior da boca
  for (const side of [-1, 1]) {
    // Sobrancelha óssea angular e olho vermelho em órbita negra.
    voxelLine(skull, [side * 2, 5.6, 6.5], [side * 5.4, 4.6, 3.5], boneShade, 1.1)
    skull.box(side * 4.2, 1.8, 4.2, side * 5.8, 4.2, 6.4, black)
      .set(side * 5.6, 3, 5.6, '#E5322D').set(side * 5.6, 3.6, 6, '#FF8A7A')
      .set(side * 5.2, 2.4, 6.2, '#E5322D')
    // Bochecha/mandíbula lateral da máscara.
    ellipsoid(skull, [side * 4.4, -0.6, 1], [2.2, 3, 4.6], boneShade)
    // Chifres brancos longos varridos para cima e para trás.
    voxelLine(skull, [side * 2.6, 6.4, -2], [side * 4.4, 14, -7], bone, 1.4)
    voxelLine(skull, [side * 4.4, 14, -7], [side * 5.2, 18, -9.5], boneShade, 0.85)
    voxelLine(skull, [side * 4.6, 5.4, -3], [side * 7.8, 11.5, -8], bone, 1.1)
    voxelLine(skull, [side * 7.4, 10.5, -7.5], [side * 8.6, 13, -10], boneDark, 0.65)
    voxelLine(skull, [side * 1.2, 7, -3], [side * 1.8, 13, -8], boneShade, 0.9)
    // Dentes superiores ao longo do focinho.
    for (let t = 0; t < 5; t++) {
      const z = 7 + t * 1.9
      const len = t === 1 || t === 4 ? 2.6 : 1.7
      voxelLine(skull, [side * (3.4 - t * 0.32), -1.2, z], [side * (3.4 - t * 0.32), -1.2 - len, z], bone, 0.55)
    }
    // Juba de fogo: espinhos de chama radiando atrás da cabeça.
    const mane: Array<[number, number, number, number, string]> = [
      [6, 6, -5, 7, amber], [7.5, 3.4, -6, 8, orange], [8, 0.4, -6, 8.5, red],
      [7.6, -2.8, -5.5, 8, red], [6.4, -5.4, -4.5, 7, orange],
      [4.6, 8, -5.5, 4.5, orange], [5.4, -7.4, -3.5, 4.5, red],
    ]
    for (const [mx, my, mz, len, color] of mane) {
      voxelLine(skull, [side * (mx - 2.4), my, mz + 1.5],
        [side * (mx + len * 0.62), my + len * 0.34, mz - len * 0.5], color, 1.08)
      voxelLine(skull, [side * (mx + len * 0.3), my + len * 0.16, mz - len * 0.2],
        [side * (mx + len * 0.62), my + len * 0.34, mz - len * 0.5], yellow, 0.6)
    }
  }
  // Crista de fogo no topo, entre os chifres.
  for (const [x, y, len, color] of [[0, 8.4, 4.6, amber], [-2, 8, 4, orange], [2, 8, 4, orange]] as const) {
    voxelLine(skull, [x, y - 2, -4], [x * 1.4, y + len * 0.5, -4 - len], color, 1)
  }

  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -0.6, 4.5], [3.6, 1.9, 6.4], boneShade)
  ellipsoid(jawGrid, [0, -0.9, 10], [2.6, 1.6, 3.8], bone)
  jawGrid.box(-2, 0.6, 5, 2, 1.2, 12.4, tongue)
  jawGrid.box(-1, 1.2, 8, 1, 1.7, 13, '#E87A85')
  for (const side of [-1, 1]) {
    for (let t = 0; t < 5; t++) {
      const z = 6.4 + t * 1.9
      voxelLine(jawGrid, [side * (3 - t * 0.3), 0.4, z],
        [side * (3 - t * 0.3), 0.4 + (t === 2 ? 2.4 : 1.6), z], bone, 0.55)
    }
  }

  // Asa enorme de morcego: membrana vermelha rasgada, dedos escuros, furos.
  const wing = (side: number) => {
    const grid = new VoxelGrid()
    const span = 31
    const holes: Array<[number, number, number]> = [[13, 2, 2.2], [20, 6, 1.8], [25, 10, 1.5], [16, -4, 1.7]]
    for (let i = 0; i <= span; i++) {
      const top = Math.round(3 + i * 0.66 - 2.4 * Math.sin(Math.PI * i / span))
      const depth = Math.max(1, Math.round(20 * Math.sin(Math.PI * (i + 4) / 40)))
      const tatter = i % 5 === 3 ? 3 : i % 5 === 4 ? 1 : 0
      for (let y = top - depth + tatter; y <= top; y++) {
        if (holes.some(([hx, hy, hr]) => (i - hx) ** 2 + (y - hy) ** 2 < hr * hr)) continue
        const drop = top - y
        const z = -Math.round(i * 0.34) - Math.round(drop * 0.3)
        const color = drop <= 1 ? orange : drop < depth * 0.4 ? red : drop < depth * 0.75 ? '#C02E28' : redDark
        grid.set(side * i, y, z, color)
        if (drop === 0) grid.set(side * i, y + 0.6, z + 0.6, amber)
      }
    }
    // Dedos da asa radiando da base, escuros.
    for (const [tx, ty] of [[31, 23], [27, 10], [22, 0], [16, -7]] as const) {
      voxelLine(grid, [0, 2, 0], [side * tx, ty, -Math.round(tx * 0.34) - 2], '#5E1A1E', 0.8)
    }
    ellipsoid(grid, [0, 1, 0], [3.4, 4.4, 3.4], tealDark)
    return grid
  }

  // Ponta da cauda em chama: folhas de fogo laranja/amarelas.
  const tailGrid = new VoxelGrid()
  ellipsoid(tailGrid, [0, 0, 0], [2.4, 2.4, 2.4], teal)
  const flames: Array<[number, number, number, string]> = [
    [8, 4.5, -2, yellow], [9, 1, -3, orange], [8, -2.6, -2, amber],
    [6.5, 6.5, 0, orange], [6, -5, 0, red], [10, 2.6, 1, amber],
  ]
  for (const [fx, fy, fz, color] of flames) {
    voxelLine(tailGrid, [1, 0, 0], [fx, fy, fz], color, 1.15)
    voxelLine(tailGrid, [fx * 0.55, fy * 0.55, fz * 0.55], [fx, fy, fz], yellow, 0.6)
  }

  // Tornado do especial (God Tornado) em cone de vento.
  const tornado = new VoxelGrid()
  for (let y = 0; y <= 10; y++) {
    const r = 1 + y * 0.42
    voxelRing(tornado, [0, y, 0], [r, r], y % 2 ? tealLight : '#E8FBFF')
    if (y % 3 === 0) tornado.set(r, y, 0, teal)
  }

  return createVoxelWolfRig(size, ['#FFFFFF', '#7FE3F5', '#F2762E'], (root, add) => {
    const hips = named(add(root, [0, 0.5, 0], body), 'aquatic-body')
    const head = named(add(hips, [2.5, 39, 1.5], skull), 'aquatic-head')
    const jaw = add(head, [0, -4.1, 0.6], jawGrid)
    jaw.rotation.x = 0.3
    const left = named(add(hips, [4.5, 30, -3.5], wing(1)), 'flight-wings')
    const right = add(hips, [-0.5, 30, -3.5], wing(-1))
    left.rotation.z = 0.1
    right.rotation.z = -0.1
    const barAnchor = new Group()
    barAnchor.position.set(0, 16, 7).multiplyScalar(size)
    hips.add(barAnchor)
    return {
      hips, head, jaw,
      front: [barAnchor, new Group()],
      frontGrip: [0, 0, 0],
      rear: [new Group(), new Group()],
      tail: add(hips, [17.5, 9.5, -5], tailGrid),
      wings: [left, right],
      mouth: [0, -1.5, 13],
      guard: [0, 26, 12],
    }
  }, {
    grid: tornado,
    anchor: [2.5, 34, 16],
    travel: 0.8,
  }, { propScale: 2 })
}


export function createWhamonVoxelRig() {
  const navy = '#285E8E'
  const light = '#488CB3'
  const ivory = '#E7E0CB'
  const dark = '#29445E'
  const body = ellipsoid(new VoxelGrid(), [0, 6, 0], [6.1, 5.8, 9.3], navy)
  ellipsoid(body, [0, 3.7, 1.6], [5.25, 3.5, 8.4], ivory)
  ellipsoid(body, [0, 9, 0.4], [5.2, 3.1, 7.3], light)
  const head = ellipsoid(new VoxelGrid(), [0, 0, 0], [6.1, 4.7, 5.3], light)
  ellipsoid(head, [0, -1, 2.8], [5.2, 3, 4.5], navy)
  head.box(-2, 4, -1, 2, 4, 1, dark)
  voxelRing(head, [0, 2.4, 6.6], [2.6, 1.15], light)
  for (const side of [-1, 1]) {
    head.box(side * 5, -1, 1, side * 6, 0, 2, dark).set(side * 6, 0, 2, '#E5D194')
  }
  const tail = ellipsoid(new VoxelGrid(), [0, 1, -2.4], [2.8, 1.65, 4.7], navy)
  for (const side of [-1, 1]) {
    for (const cell of tailFin(side, navy, light).toCells()) tail.set(cell.x, cell.y + 2, cell.z - 5, cell.color)
  }
  const flipper = (side: number) => {
    const grid = new VoxelGrid()
    for (let x = 0; x <= 7; x++) {
      const y = -Math.floor(x * 0.4)
      const z = -Math.floor(x * 0.55)
      grid.box(side * x, y - 1, z - 3 + Math.floor(x / 3), side * x, y, z, navy)
      grid.set(side * x, y, z, light)
    }
    return grid
  }
  return createVoxelWolfRig(0.079, ['#FFFFFF', '#8DD7F5', '#2A81C9'], (root, add) => {
    const hips = named(add(root, [0, 0, -1.4], body), 'aquatic-body')
    const h = named(add(hips, [0, 7.3, 7.4], head), 'aquatic-head')
    return {
      hips, head: h,
      jaw: add(h, [0, -2.1, 1.5], ellipsoid(new VoxelGrid(), [0, -0.25, 2.7], [5.5, 1.8, 4.3], ivory)),
      front: [add(hips, [4, 4.5, 4.2], flipper(1)), add(hips, [-4, 4.5, 4.2], flipper(-1))],
      frontGrip: [0, 0, 2.5],
      rear: [new Group(), new Group()],
      tail: named(add(hips, [0, 5.4, -6.4], tail), 'tail-flukes'),
      mouth: [0, -1.1, 7.9],
      guard: [0, 6.2, 13.5],
    }
  }, {
    grid: ellipsoid(new VoxelGrid(), [0, 0, 0], [2.8, 3.1, 3.5], '#8DD7F5').set(0, 3, 1, '#FFFFFF'),
    anchor: [0, 12.9, 8.4],
    travel: 0.84,
  })
}
