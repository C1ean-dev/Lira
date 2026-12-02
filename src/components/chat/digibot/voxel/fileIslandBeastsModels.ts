import { Group } from 'three'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

export function createElecmonVoxelRig() {
  const red = '#BD2944'
  const pink = '#F26874'
  const cream = '#F0D5B5'
  const blue = '#3566AD'
  const gold = '#F1B34A'
  const hips = ellipsoid(new VoxelGrid(), [0, 0, 2.5], [4.3, 3.6, 6.6], red)
  ellipsoid(hips, [0, -1.9, 5.1], [3.3, 2.2, 4.7], cream)
  const head = ellipsoid(new VoxelGrid(), [0, 1, 0], [4.2, 4.15, 3.75], red)
  ellipsoid(head, [0, 0.1, 3.2], [3.2, 2.0, 2.55], pink)
  head.set(0, 1, 6, '#382938')
  for (const side of [-1, 1]) {
    head.box(side * 2, 1, 3, side * 3, 3, 4, '#40223C')
      .box(side * 2, 1, 4, side * 3, 2, 4, '#4CA4DB')
      .set(side * 2, 2, 4, '#F5F5EE')
    voxelLine(head, [side * 2, 3, -1], [side * 4, 8, -4], red, 1.35)
    voxelLine(head, [side * 3, 4, -1], [side * 4, 7, -3], blue)
    head.set(side * 3, 0, 5, cream)
  }
  const paw = () => {
    const grid = ellipsoid(new VoxelGrid(), [0, -3, 0], [1.65, 3.5, 1.75], red)
    ellipsoid(grid, [0, -5, 1.7], [1.6, 1.4, 2], pink)
    return grid.set(-1, -6, 3, cream).set(1, -6, 3, cream)
  }
  const fanTail = new VoxelGrid()
  for (let feather = -4; feather <= 4; feather++) {
    const spread = Math.abs(feather)
    const x = feather * 2.1
    const top = 10.5 - spread * 1.5
    const back = -7 - spread * 0.45
    voxelLine(fanTail, [0, 0, 0], [x * 0.52, top * 0.44, back * 0.69], red, 1)
    voxelLine(fanTail, [x * 0.52, top * 0.44, back * 0.69], [x, top, back], pink, 1)
    voxelLine(fanTail, [x * 0.72, top * 0.62, back * 0.8 + 1], [x * 0.91, top * 0.88, back + 1], blue)
    fanTail.set(x, top + 1, back, red)
  }

  return createVoxelWolfRig(
    0.086,
    ['#FFFFFF', '#FEF08A', '#F59E0B'],
    (body, add) => {
      const hGrid = add(body, [0, 6.5, -4.2], hips)
      const headGroup = add(hGrid, [0, 4.4, 9.2], head)
      const jaw = add(headGroup, [0, -0.5, 1.2], new VoxelGrid().box(-1, -1, 0, 1, 0, 3, cream))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -4.4, 3.4],
        front: [add(hGrid, [2.7, 0, 7.2], paw()), add(hGrid, [-2.7, 0, 7.2], paw())],
        rear: [add(hGrid, [2.5, 0, -2.5], paw()), add(hGrid, [-2.5, 0, -2.5], paw())],
        tail: named(add(hGrid, [0, 1.8, -3.5], fanTail), 'tail-fan'),
      }
    },
    {
      grid: new VoxelGrid().box(-2, 0, 0, 2, 0, 0, gold).box(0, -2, 0, 0, 2, 0, '#FFFFFF').box(-1, -1, 1, 1, 1, 3, '#FACC15'),
      anchor: [0, 5.4, 16.5],
      travel: 0.6,
    }
  )
}

export function createLeomonVoxelRig() {
  const size = 0.078
  const gold = '#D09839'
  const fur = '#E6B66A'
  const mane = '#DC783E'
  const pants = '#36445F'
  const ivory = '#F5DFBB'
  const leather = '#633832'
  const torso = ellipsoid(new VoxelGrid(), [0, 4.2, 0], [4.6, 4.7, 2.9], fur)
    .box(-3, 0, -2, 3, 1, 2, pants)
    .box(-2, 1, 2, 2, 1, 3, leather)
    .set(0, 1, 3, '#E1AB66')
  const head = ellipsoid(new VoxelGrid(), [0, 2, -0.7], [4.5, 5.1, 3.9], '#AB4938')
  ellipsoid(head, [0, 2, 1.75], [3.1, 3.75, 2.45], fur)
  ellipsoid(head, [0, 1, 4], [2.5, 1.6, 2], ivory)
  head.set(0, 2, 6, '#493241')
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 2, 6, 2], [2.05, 2.05, 1.35], '#F1C681')
    voxelLine(head, [side * 2, 6, 0], [side * 4, 7, -2], mane, 1)
    voxelLine(head, [side * 3, 5, 1], [side * 5, 1, -1], mane, 1.4)
    voxelLine(head, [side * 3, 2, 0], [side * 4, -2, -1], '#BB5740', 1)
    head.set(side * 2, 3, 4, '#25344E').set(side * 2, 3, 5, '#80D6EC')
      .set(side, 0, 5, ivory)
  }
  const arm = () => ellipsoid(new VoxelGrid(), [0, -2.5, 0], [2, 4.45, 2], fur)
    .box(-1, -5, -1, 1, -4, 1, leather)
    .box(-1, -7, 0, 1, -6, 2, gold)
    .set(0, -6, 2, ivory)
  const leg = () => ellipsoid(new VoxelGrid(), [0, -2.6, 0], [2, 3.4, 1.8], pants)
    .box(-1, -8, -1, 1, -5, 2, fur)
    .box(-1, -8, 2, 1, -8, 3, '#EACFA4')
  const sword = new VoxelGrid()
    .box(0, 2, 0, 0, 5, 0, leather)
    .box(-1, 2, 0, 1, 2, 0, gold)
  voxelLine(sword, [0, 2, 0], [-2, -6, 0], '#72829C', 1)
  voxelLine(sword, [1, 1, 0], [-2, -7, 0], '#E6EAF0')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.4], head)
      named(add(t, [-3.0, 1.7, 1.1], sword), 'beast-sword')
      const jaw = add(h, [0, 0.4, 1.0], new VoxelGrid().box(-1, 0, 0, 1, 0, 3, '#FEF3C7'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.2, 7.6, 0.2], arm()), add(t, [-4.2, 7.6, 0.2], arm())],
        legs: [add(body, [2.2, 8.5, 0], leg()), add(body, [-2.2, 8.5, 0], leg())],
        tail: add(t, [0, 1.2, -2.5], new VoxelGrid().box(0, 0, -5, 0, 1, 0, gold).set(0, 1, -6, mane)),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.2],
      chest: [0, 13.4, 9.8],
      grip: [0, 4.0, 9.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#F59E0B').box(-1, -1, 2, 1, 1, 4, '#FEF08A'),
        size,
        colors: ['#FFFFFF', '#FDE047', '#EA580C'],
        joint: 'hand',
        origins: [[0, -0.4, 0.48]],
        range: 0.96,
        spin: 3,
      }),
    }
  )
}

export function createSaberLeomonVoxelRig() {
  const gold = '#EAC035'
  const cream = '#F8E383'
  const flame = '#DF6334'
  const stripes = '#AE393E'
  const steel = '#4C535E'
  const glint = '#8D9CAE'
  const hips = ellipsoid(new VoxelGrid(), [0, 0.5, 1.0], [4.05, 4.2, 7.4], gold)
  ellipsoid(hips, [0, 1.8, 5], [4.7, 4.25, 4.6], gold)
  ellipsoid(hips, [0, -1.7, 2.1], [3.3, 2.0, 6.7], cream)
  const head = ellipsoid(new VoxelGrid(), [0, 1.5, 0.1], [3.85, 3.8, 4.0], gold)
  ellipsoid(head, [0, 0.6, 3.75], [3.2, 2.0, 3.05], cream)
  head.box(-1, 1, 6, 1, 2, 7, '#43414C').set(0, 2, 7, glint)
    .box(-2, -1, 5, 2, 0, 5, '#713940')
    .set(-1, 0, 6, '#F7EEE1').set(1, 0, 6, '#F7EEE1')
  const fangs = new VoxelGrid()
  for (const side of [-1, 1]) {
    for (const z of [-4, -1, 2]) {
      voxelLine(hips, [side * 4, 2, z], [side * 4, 0, z + 1], stripes, 1)
      voxelLine(hips, [side * 4, 0, z + 1], [side * 3, -2, z - 1], stripes)
    }
    voxelLine(head, [side * 2, 3, -0.5], [side * 4, 6, -2], gold, 1.3)
    voxelLine(head, [side * 3, 4, 0.2], [side * 4, 5, -1], '#F3BFA1')
    head.box(side * 2, 2, 3, side * 3, 3, 4, '#463047')
      .set(side * 3, 2, 4, '#3AA5E1').set(side * 2, 3, 4, '#CBF2FC')
    voxelLine(head, [side * 2, 4, 3], [side * 4, 3, 2], cream)
    voxelLine(head, [side * 3, 1, 3], [side * 4, 0, 2], stripes)
    voxelLine(fangs, [side * 2, 0, 5], [side * 2, -5, 6], steel, 1.22)
    voxelLine(fangs, [side * 2, -5, 6], [side * 3, -8, 5], steel)
    for (const y of [-1, -3, -5]) fangs.set(side * 2, y, 7, glint)
  }
  const paw = (front: boolean) => {
    const grid = ellipsoid(new VoxelGrid(), [0, -2.1, 0], [front ? 2.75 : 2.1, 3.5, 2.3], gold)
    voxelLine(grid, [-1, -2, 2], [1, -3, 2], stripes)
    ellipsoid(grid, [0, -6, 1.4], [2.75, 1.65, 2.85], steel)
    for (const x of [-2, 0, 2]) {
      grid.box(x, -7, 2, x, -6, 3, glint).set(x, -7, 4 + Number(front), steel)
    }
    return grid
  }
  const plumes = [
    { root: [2, 3, 0], bend: [5, 5, -2], tip: [9, 6, -4] },
    { root: [3, 2, 0], bend: [6, 2, -3], tip: [10, 4, -5] },
    { root: [3, 0, 0], bend: [6, -1, -2], tip: [9, -1, -6] },
    { root: [2, -2, 0], bend: [4, -4, -2], tip: [7, -6, -5] },
    { root: [1, -1, -1], bend: [2, -4, -2], tip: [3, -7, -3] },
  ] as const
  const tail = voxelLine(new VoxelGrid(), [0, 0, 0], [0, -1, -5], gold, 1)
  voxelLine(tail, [0, -1, -5], [1, 2, -9], gold, 1)
  voxelLine(tail, [1, 2, -9], [2, 5, -11], gold)
  voxelLine(tail, [2, 5, -11], [0, 6, -13], flame, 1.2)

  return createVoxelWolfRig(
    0.078,
    ['#FFFFFF', '#FDE047', '#EA580C'],
    (body, add) => {
      const hGrid = add(body, [0, 7.5, -4.6], hips)
      const headGroup = add(hGrid, [0, 5.2, 10.6], head)
      const mane = named(new Group(), 'mane-plumes')
      headGroup.add(mane)
      const occupied = new Set(head.toCells().map(({ x, y, z }) => `${x},${y},${z}`))
      for (const side of [-1, 1]) {
        for (const { root, bend, tip } of plumes) {
          const from = [side * root[0], root[1], root[2]] as const
          const mid = [side * bend[0], bend[1], bend[2]] as const
          const end = [side * tip[0], tip[1], tip[2]] as const
          const plume = voxelLine(new VoxelGrid(), from, mid, gold, 1.58)
          voxelLine(plume, mid, end, flame, 1)
          voxelLine(plume, from, [mid[0], mid[1] + 1, mid[2]], cream)
          plume.set(end[0] + side, end[1], end[2], stripes)
          for (const { x, y, z } of plume.toCells()) {
            const key = `${x},${y},${z}`
            if (occupied.has(key)) plume.clear(x, y, z)
            else occupied.add(key)
          }
          add(mane, [0, 0, 0], plume)
        }
      }
      named(add(headGroup, [0, -0.25, 0.3], fangs), 'saber-fangs')
      const jaw = add(headGroup, [0, -0.6, 1.3], new VoxelGrid().box(-2, -1, 0, 2, 0, 5, cream))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -5.0, 3.8],
        front: [add(hGrid, [3.35, 0, 8.2], paw(true)), add(hGrid, [-3.35, 0, 8.2], paw(true))],
        rear: [add(hGrid, [2.85, 0, -2.8], paw(false)), add(hGrid, [-2.85, 0, -2.8], paw(false))],
        tail: add(hGrid, [0, 1.5, -4.0], tail),
      }
    },
    {
      grid: new VoxelGrid().box(-2, -1, -2, 2, 1, 4, '#FACC15').box(-1, 0, 3, 1, 1, 5, '#FFFFFF'),
      anchor: [0, 6.2, 18.0],
      travel: 0.64,
    }
  )
}

export function createBetamonVoxelRig() {
  const green = '#52A544'
  const yellow = '#E5D186'
  const fin = '#D84536'
  const hips = ellipsoid(new VoxelGrid(), [0, -0.1, 1.65], [4.55, 3.7, 6.5], green)
  ellipsoid(hips, [0, -2, 2.5], [3.3, 1.55, 5.6], yellow)
  const crest = new VoxelGrid()
  for (let z = -6; z <= 6; z++) {
    const height = Math.floor(3 + 5 * Math.cos((z - 1) * 0.19))
    crest.box(0, 2, z, 0, height, z, fin)
    crest.set(0, height, z, z % 2 === 0 ? '#F8804B' : '#E9573D')
  }
  const head = ellipsoid(new VoxelGrid(), [0, 0.6, 0.5], [4.15, 3.65, 3.85], '#6ABD56')
  ellipsoid(head, [0, -0.3, 3.3], [3.6, 2.2, 3], green)
  for (const side of [-1, 1]) {
    const x = side * 3
    head.box(x, 1, 2, side * 4, 3, 4, '#526344')
      .box(x, 1, 4, side * 4, 2, 4, '#FFDB66')
      .set(x, 1, 4, '#263540').set(x, 2, 4, '#FFFFD6')
      .set(side, 0, 6, '#387151')
    voxelLine(hips, [side * 3, 2, -2], [side * 3, 2, 2], '#335C93')
  }
  const foot = () => ellipsoid(new VoxelGrid(), [0, -2.3, 0], [1.75, 3.1, 1.8], green)
    .box(-1, -5, 0, 1, -4, 2, '#8ABD61')
    .set(-1, -5, 3, yellow).set(0, -5, 4, yellow).set(1, -5, 3, yellow)

  return createVoxelWolfRig(
    0.088,
    ['#FFFFFF', '#FEF08A', '#38BDF8'],
    (body, add) => {
      const hGrid = add(body, [0, 5.5, -4.0], hips)
      named(add(hGrid, [0, 0, 0], crest), 'dorsal-crest')
      const headGroup = add(hGrid, [0, 3.8, 8.8], head)
      const jaw = add(headGroup, [0, -0.5, 1.2], new VoxelGrid().box(-1, -1, 0, 1, 0, 4, yellow))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -4.0, 3.2],
        front: [add(hGrid, [2.7, 0, 6.8], foot()), add(hGrid, [-2.7, 0, 6.8], foot())],
        rear: [add(hGrid, [2.5, 0, -2.5], foot()), add(hGrid, [-2.5, 0, -2.5], foot())],
        tail: add(hGrid, [0, 1.0, -3.5], new VoxelGrid().box(-1, 0, -4, 1, 1, 0, green).set(0, 2, -4, fin)),
      }
    },
    {
      grid: new VoxelGrid().box(-2, -1, -1, 2, 1, 2, '#38BDF8').box(-3, 0, 0, 3, 0, 0, '#FEF08A'),
      anchor: [0, 4.8, 15.8],
      travel: 0.6,
    }
  )
}

export function createShellmonVoxelRig() {
  const pink = '#D880A9'
  const shell = '#497A73'
  const lining = '#BAA774'
  const hips = ellipsoid(new VoxelGrid(), [0, -0.25, 1.25], [4.3, 3.45, 6.35], pink)
  const spiralShell = new VoxelGrid()
  for (let x = -5; x <= 5; x++) {
    for (let y = -2; y <= 11; y++) {
      for (let z = -7; z <= 4; z++) {
        const radius = (x / 5.9) ** 2 + ((y - 4) / 7.1) ** 2 + ((z + 0.8) / 6.1) ** 2
        if (radius > 1) continue
        const r = Math.hypot(y - 4, z + 0.8)
        const a = Math.atan2(y - 4, z + 0.8)
        const stripe = Math.cos(r * 1.32 - a) > 0.52
        spiralShell.set(x, y, z, stripe ? '#83AC82' : radius > 0.75 ? shell : '#376762')
      }
    }
  }
  ellipsoid(spiralShell, [0, 2, 4], [4.3, 2.5, 1.1], lining)
  const head = ellipsoid(new VoxelGrid(), [0, 0.5, 1.4], [3.9, 3.35, 4.1], pink)
  ellipsoid(head, [0, -0.1, 3.45], [3.15, 2.2, 3.3], '#F1AED0')
  voxelLine(head, [0, 2, 1], [0, 7, 0], '#EF9FC1', 1)
  for (const side of [-1, 1]) {
    const x = side * 3
    head.box(x, 1, 3, side * 4, 2, 4, '#7B4E66')
      .set(side * 4, 1, 4, '#F8D876').set(side * 4, 2, 4, '#FFEDCD')
  }
  const leg = () => ellipsoid(new VoxelGrid(), [0, -2.6, 0], [1.9, 3.55, 2.1], pink)
    .box(-1, -6, 0, 1, -5, 2, '#AE5A84')
    .set(-1, -6, 3, '#F5C1D7').set(1, -6, 3, '#F5C1D7')

  return createVoxelWolfRig(
    0.083,
    ['#FFFFFF', '#5EEAD4', '#0284C7'],
    (body, add) => {
      const hGrid = add(body, [0, 6.5, -4.2], hips)
      named(add(hGrid, [0, 2, -1.4], spiralShell), 'spiral-shell')
      const headGroup = add(hGrid, [0, 4.4, 9.2], head)
      const jaw = add(headGroup, [0, -0.5, 1.2], new VoxelGrid().box(-2, -1, 0, 2, 0, 4, '#FBCFE8'))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -4.4, 3.4],
        front: [add(hGrid, [2.7, 0, 7.0], leg()), add(hGrid, [-2.7, 0, 7.0], leg())],
        rear: [add(hGrid, [2.5, 0, -2.5], leg()), add(hGrid, [-2.5, 0, -2.5], leg())],
        tail: add(hGrid, [0, 1.0, -3.5], new VoxelGrid().box(-1, 0, -3, 1, 1, 0, pink)),
      }
    },
    {
      grid: new VoxelGrid().box(-2, -1, -2, 2, 1, 3, '#38BDF8').box(-1, 0, 2, 1, 1, 5, '#FFFFFF'),
      anchor: [0, 5.4, 16.5],
      travel: 0.62,
    }
  )
}
