import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'

export function createElecmonVoxelRig() {
  const red = '#EF4444'
  const pink = '#F472B6'
  const cream = '#FEF3C7'
  const violet = '#7E22CE'
  const gold = '#FACC15'

  const hips = new VoxelGrid()
    .box(-3, -2, -3, 3, 3, 7, red)
    .box(-2, -3, -2, 2, -2, 6, cream)
    .box(-2, 1, 5, 2, 4, 8, pink)
    .set(-3, 2, 2, violet)
    .set(3, 2, 2, violet)

  const head = new VoxelGrid()
    .box(-3, -1, -2, 3, 4, 2, red)
    .box(-2, 0, 2, 2, 3, 4, pink)
    .set(0, 2, 5, '#0F172A')
    .box(-1, 4, 0, 1, 6, 2, gold)
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A').set(side * 2, 3, 3, '#22C55E').set(side * 2, 2, 3, '#FFFFFF')
    head.box(side * 3, 3, -1, side * 4, 7, 0, red).set(side * 4, 7, 0, violet)
  }

  const paw = () => new VoxelGrid().box(-1, -4, -1, 1, 1, 1, red).box(-1, -6, -1, 1, -4, 2, pink)

  const fanTail = new VoxelGrid()
  for (const x of [-3, -1, 0, 1, 3]) {
    fanTail.box(x, 0, -5, x, 3, 0, red).box(x, 3, -7, x, 5, -5, gold).set(x, 6, -7, '#FFFFFF')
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
        tail: add(hGrid, [0, 1.8, -3.5], fanTail),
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
  const size = 0.079
  const gold = '#F59E0B'
  const fur = '#FBBF24'
  const mane = '#EA580C'
  const pants = '#1E293B'
  const steel = '#CBD5E1'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 8, 2, fur)
    .box(-4, 5, -2, 4, 8, 2, mane)
    .box(-2, 2, 2, 2, 6, 3, '#FEF3C7')
    .box(-3, 0, -2, 3, 2, 2, pants)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 2, fur)
    .box(-4, 3, -3, 4, 7, 1, mane)
    .box(-2, 1, 2, 2, 3, 4, '#FEF3C7')
    .set(0, 2, 4, '#0F172A')
  for (const side of [-1, 1]) {
    head.box(side * 2, 3, 2, side * 3, 4, 3, '#0F172A').set(side * 2, 4, 3, '#38BDF8')
  }

  const arm = (side: number) => {
    const g = new VoxelGrid().box(-1, -5, -1, 1, 1, 1, fur).box(-1, -6, 0, 1, -4, 2, '#92400E')
    if (side === 1) {
      g.box(0, -6, 2, 0, -5, 8, steel).set(0, -6, 9, '#FFFFFF')
    }
    return g
  }

  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, pants).box(-1, -8, -1, 1, -5, 2, gold)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.4], head)
      const jaw = add(h, [0, 0.4, 1.0], new VoxelGrid().box(-1, 0, 0, 1, 0, 3, '#FEF3C7'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.2, 7.6, 0.2], arm(1)), add(t, [-4.2, 7.6, 0.2], arm(-1))],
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
  const gold = '#F59E0B'
  const mane = '#EA580C'
  const cream = '#FEF3C7'

  const hips = new VoxelGrid()
    .box(-3, -2, -4, 3, 3, 8, gold)
    .box(-4, 0, 3, 4, 5, 9, mane)
    .box(-2, -3, -3, 2, -2, 7, cream)

  const head = new VoxelGrid()
    .box(-3, -1, -3, 3, 4, 2, gold)
    .box(-2, 0, 2, 2, 3, 6, cream)
    .box(-3, 4, -3, 3, 6, 2, mane)
  for (const side of [-1, 1]) {
    head.box(side * 3, 2, 2, side * 3, 3, 3, '#0F172A').set(side * 3, 3, 3, '#EF4444')
    // Long white saber fangs
    head.box(side * 2, -3, 5, side * 2, 0, 6, '#FFFFFF')
  }

  const paw = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, gold)
      .box(-2, -7, -1, 2, -4, 2, mane)
      .set(-1, -7, 3, '#FFFFFF')
      .set(1, -7, 3, '#FFFFFF')

  return createVoxelWolfRig(
    0.078,
    ['#FFFFFF', '#FDE047', '#EA580C'],
    (body, add) => {
      const hGrid = add(body, [0, 7.5, -4.6], hips)
      const headGroup = add(hGrid, [0, 5.2, 10.6], head)
      const jaw = add(headGroup, [0, -0.6, 1.3], new VoxelGrid().box(-2, -1, 0, 2, 0, 5, cream))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -5.0, 3.8],
        front: [add(hGrid, [3.0, 0, 8.2], paw()), add(hGrid, [-3.0, 0, 8.2], paw())],
        rear: [add(hGrid, [2.7, 0, -2.8], paw()), add(hGrid, [-2.7, 0, -2.8], paw())],
        tail: add(hGrid, [0, 1.5, -4.0], new VoxelGrid().box(0, 0, -6, 0, 1, 0, gold).set(0, 1, -7, mane)),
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
  const green = '#22C55E'
  const yellow = '#FDE047'
  const fin = '#DC2626'

  const hips = new VoxelGrid()
    .box(-3, -2, -3, 3, 3, 7, green)
    .box(-2, -3, -2, 2, -2, 6, yellow)
    // Tall crimson dorsal fin running down the back
    .box(0, 3, -3, 0, 7, 4, fin)

  const head = new VoxelGrid()
    .box(-3, -1, -2, 3, 3, 2, green)
    .box(-2, 0, 2, 2, 2, 5, green)
    .box(-1, 2, 2, 1, 4, 4, '#F97316')
  for (const side of [-1, 1]) {
    head.box(side * 2, 1, 2, side * 3, 2, 3, '#0F172A').set(side * 2, 2, 3, '#FACC15')
  }

  const foot = () => new VoxelGrid().box(-1, -4, -1, 1, 1, 1, green).box(-1, -5, -1, 1, -4, 2, yellow)

  return createVoxelWolfRig(
    0.088,
    ['#FFFFFF', '#FEF08A', '#38BDF8'],
    (body, add) => {
      const hGrid = add(body, [0, 5.5, -4.0], hips)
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

function createSeaSerpentRig(tier: 'champion' | 'ultimate' | 'mega') {
  const main = tier === 'champion' ? '#2563EB' : tier === 'ultimate' ? '#DC2626' : '#F59E0B'
  const belly = tier === 'champion' ? '#FDE047' : tier === 'ultimate' ? '#F8FAFC' : '#334155'
  const helmet = tier === 'champion' ? '#FACC15' : tier === 'ultimate' ? '#E2E8F0' : '#FDE047'
  const fin = tier === 'mega' ? '#DC2626' : '#F97316'
  const energy: readonly [string, string, string] =
    tier === 'champion'
      ? ['#FFFFFF', '#BAE6FD', '#38BDF8']
      : tier === 'ultimate'
        ? ['#FFFFFF', '#FDE047', '#2563EB']
        : ['#FFFFFF', '#67E8F9', '#F59E0B']

  const hips = new VoxelGrid()
    .box(-3, -2, -4, 3, 3, 8, main)
    .box(-2, -3, -3, 2, -2, 7, belly)
    .box(0, 3, -3, 0, 6, 5, fin)

  const head = new VoxelGrid()
    .box(-3, -1, -3, 3, 4, 3, helmet)
    .box(-2, 0, 3, 2, 3, 7, main)
    .box(0, 3, 4, 0, 6, 8, tier === 'ultimate' ? '#94A3B8' : helmet)
  for (const side of [-1, 1]) {
    head.box(side * 3, 2, 2, side * 3, 3, 4, '#0F172A').set(side * 3, 3, 4, tier === 'mega' ? '#EF4444' : '#38BDF8')
    head.box(side * 3, 1, -2, side * 4, 4, 0, fin)
  }

  const flipper = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, main)
      .box(-2, -7, -1, 2, -4, 2, helmet)

  return createVoxelWolfRig(
    0.079,
    energy,
    (body, add) => {
      const hGrid = add(body, [0, 7.5, -4.6], hips)
      const headGroup = add(hGrid, [0, 5.4, 10.6], head)
      const jaw = add(headGroup, [0, -0.6, 1.4], new VoxelGrid().box(-2, -1, 0, 2, 0, 5, belly))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -5.0, 3.8],
        front: [add(hGrid, [3.0, 0, 8.0], flipper()), add(hGrid, [-3.0, 0, 8.0], flipper())],
        rear: [add(hGrid, [2.7, 0, -2.8], flipper()), add(hGrid, [-2.7, 0, -2.8], flipper())],
        tail: add(hGrid, [0, 1.4, -4.0], new VoxelGrid().box(-1, 0, -7, 1, 2, 0, main).box(-2, 1, -9, 2, 3, -7, fin)),
      }
    },
    {
      grid: new VoxelGrid().box(-1, -1, -3, 1, 1, 4, energy[1]).box(0, 0, 2, 0, 0, 7, energy[0]),
      anchor: [0, 6.4, 18.2],
      travel: 0.65,
    }
  )
}

export const createSeadramonVoxelRig = () => createSeaSerpentRig('champion')
export const createMegaSeadramonVoxelRig = () => createSeaSerpentRig('ultimate')
export const createMetalSeadramonVoxelRig = () => createSeaSerpentRig('mega')

export function createWhamonVoxelRig() {
  const blue = '#1D4ED8'
  const belly = '#EFF6FF'
  const dark = '#1E3A8A'

  const hips = new VoxelGrid()
    .box(-4, -2, -4, 4, 4, 8, blue)
    .box(-3, -3, -3, 3, -2, 7, belly)

  const head = new VoxelGrid()
    .box(-3, -1, -3, 3, 4, 4, blue)
    .box(-2, 0, 4, 2, 3, 6, blue)
    .set(0, 5, 1, '#BAE6FD')
  for (const side of [-1, 1]) {
    head.box(side * 3, 2, 2, side * 3, 3, 3, '#0F172A').set(side * 3, 3, 3, '#FFFFFF')
  }

  const flipper = () => new VoxelGrid().box(-2, -4, -1, 2, 1, 2, dark).box(-2, -7, -1, 2, -4, 2, blue)

  return createVoxelWolfRig(
    0.078,
    ['#FFFFFF', '#7DD3FC', '#0284C7'],
    (body, add) => {
      const hGrid = add(body, [0, 7.5, -4.6], hips)
      const headGroup = add(hGrid, [0, 4.6, 10.2], head)
      const jaw = add(headGroup, [0, -0.6, 1.3], new VoxelGrid().box(-2, -1, 0, 2, 0, 5, belly))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -5.0, 3.8],
        front: [add(hGrid, [3.2, 0, 7.6], flipper()), add(hGrid, [-3.2, 0, 7.6], flipper())],
        rear: [add(hGrid, [2.8, 0, -2.8], flipper()), add(hGrid, [-2.8, 0, -2.8], flipper())],
        tail: add(hGrid, [0, 1.2, -4.0], new VoxelGrid().box(-3, 0, -6, 3, 1, 0, dark)),
      }
    },
    {
      grid: new VoxelGrid().box(-2, -1, -2, 2, 2, 2, '#7DD3FC').box(-1, 0, 2, 1, 2, 4, '#FFFFFF'),
      anchor: [0, 7.0, 17.0],
      travel: 0.62,
    }
  )
}

export function createShellmonVoxelRig() {
  const pink = '#F472B6'
  const shell = '#0D9488'
  const shellTrim = '#F9A8D4'

  const hips = new VoxelGrid()
    .box(-3, -2, -3, 3, 3, 7, pink)
    // Large spiral sea shell mounted on back
    .box(-4, 2, -5, 4, 8, 3, shell)
    .box(-3, 4, -6, 3, 7, -4, shellTrim)

  const head = new VoxelGrid()
    .box(-3, -1, -2, 3, 4, 3, pink)
    .box(-2, 0, 3, 2, 2, 5, '#FBCFE8')
    .box(0, 4, 1, 0, 6, 3, shellTrim)
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A').set(side * 2, 3, 3, '#FACC15')
  }

  const leg = () => new VoxelGrid().box(-1, -4, -1, 1, 1, 1, pink).box(-2, -6, -1, 2, -4, 2, '#DB2777')

  return createVoxelWolfRig(
    0.083,
    ['#FFFFFF', '#5EEAD4', '#0284C7'],
    (body, add) => {
      const hGrid = add(body, [0, 6.5, -4.2], hips)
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
