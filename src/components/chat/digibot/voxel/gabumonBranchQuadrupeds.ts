import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine, voxelRing } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

const dark = '#252838'
const slate = '#434A61'
const steel = '#6A788B'
const silver = '#C5C9CC'
const ivory = '#F0E5CA'

export function createCentarumonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): centauro da referência composta —
  // pelagem laranja com placas musculares azuis/violeta saltadas, capacete
  // prateado de olho único vermelho e orelhas pontudas, braço direito fundido
  // ao canhão metálico, ombreira e mão de garra com corrente no esquerdo,
  // dutos de vapor nas costas e cauda de chama.
  const size = 0.038
  const fur = '#E08A2E'
  const furLight = '#F0A84E'
  const furDeep = '#B85E1E'
  const furShade = '#9A4E18'
  const plate = '#4636A6'
  const plateLight = '#6A5BD0'
  const plateDeep = '#2E2370'
  const silver = '#C7CCD4'
  const silverLight = '#E8ECF2'
  const steel = '#7E8896'
  const steelDeep = '#4A515C'
  const darkMetal = '#2E333B'
  const red = '#E02030'
  const flame = '#F26B1D'
  const flameLight = '#FFB02E'
  const flameCore = '#FFE27A'

  // Placa muscular azul saltada sobre a pelagem, com brilho no topo.
  const musclePlate = (
    grid: VoxelGrid,
    center: [number, number, number],
    radii: [number, number, number]
  ) => {
    ellipsoid(grid, center, radii, plate)
    ellipsoid(
      grid,
      [center[0], center[1] + radii[1] * 0.38, center[2] + radii[2] * 0.22],
      [radii[0] * 0.62, radii[1] * 0.5, radii[2] * 0.62],
      plateLight
    )
  }

  // Corpo de cavalo + tronco humanoide erguido na frente.
  const hips = new VoxelGrid()
  ellipsoid(hips, [0, 2, -6], [8.2, 7.6, 16], fur)
  ellipsoid(hips, [0, 2.5, 7], [7.8, 7.8, 7.5], furLight)
  ellipsoid(hips, [0, 3.5, -18], [8.4, 8.2, 7.5], fur)
  ellipsoid(hips, [0, -3.5, -6], [7.2, 4.6, 13], furShade)
  ellipsoid(hips, [0, 7, -8], [7, 4.2, 12], furLight)
  for (const side of [-1, 1]) {
    // Ombro/coxa do corpo equino e placas azuis nos flancos e na garupa.
    ellipsoid(hips, [side * 6.4, 0, 7], [3.6, 7, 5.5], fur)
    ellipsoid(hips, [side * 6.8, 1, -18], [3.8, 7.6, 6], fur)
    musclePlate(hips, [side * 7.9, 4, 2], [1.6, 3.6, 4.2])
    musclePlate(hips, [side * 8.1, 5, -9], [1.6, 3.9, 4.5])
    musclePlate(hips, [side * 7.9, 3, -20], [1.6, 4.1, 3.8])
    musclePlate(hips, [side * 7.6, -2, -13], [1.5, 3.4, 4])
    musclePlate(hips, [side * 7.4, -1, 9], [1.5, 3.6, 3.8])
    // Dutos de vapor prateados saindo das costas, inclinados para trás.
    voxelLine(hips, [side * 4.6, 8, 0], [side * 5.8, 16, -5], steel, 1.9)
    voxelLine(hips, [side * 5.8, 16, -5], [side * 6.2, 18.5, -7], silver, 2.1)
    ellipsoid(hips, [side * 6.2, 19, -7.5], [1.7, 1.7, 1.7], darkMetal)
    hips.set(side * 6.2, 20.2, -8.1, steelDeep)
  }
  // Placas azuis ao longo do dorso.
  for (const z of [-2, -8, -14, -20]) {
    musclePlate(hips, [0, 9.2, z], [3.6, 2, 3.4])
  }
  // Argola metálica sob o peito, entre as pernas dianteiras.
  voxelRing(hips, [0, -7.5, 8], [2.2, 2.6], silver)
  voxelLine(hips, [0, -4.5, 8], [0, -6, 8], steel, 0.8)

  // Tronco humanoide: cintura, abdômen e peito musculosos.
  ellipsoid(hips, [0, 9, 8], [6.2, 5.5, 5.2], fur)
  ellipsoid(hips, [0, 14.5, 8.8], [6.6, 6, 5.2], furLight)
  ellipsoid(hips, [0, 20.5, 9.2], [8.2, 6.2, 5.6], fur)
  ellipsoid(hips, [0, 25, 9.4], [6.8, 3.6, 5], furLight)
  ellipsoid(hips, [0, 27.5, 9.6], [3.6, 3, 3.6], fur)
  for (const side of [-1, 1]) {
    // Peitorais azuis enormes, oblíquos e deltoides.
    musclePlate(hips, [side * 4.1, 21.5, 13.4], [3.1, 3.5, 1.9])
    musclePlate(hips, [side * 5.9, 15, 11.8], [2.2, 4.2, 2.4])
    musclePlate(hips, [side * 7.6, 23.5, 9.5], [2, 3.3, 3.4])
    musclePlate(hips, [side * 4.6, 9.5, 11.6], [2.6, 3.2, 2])
    // Costas musculosas com placas.
    musclePlate(hips, [side * 4.2, 21, 4.6], [3.2, 4.4, 1.9])
    musclePlate(hips, [side * 3.6, 14.5, 4.8], [2.6, 3.8, 1.8])
  }
  // Fileiras de abdominais azuis e placa central do ventre.
  for (const y of [17.5, 14.8, 12.2]) {
    for (const side of [-1, 1]) {
      musclePlate(hips, [side * 2.2, y, 13.2], [1.6, 1.25, 1.15])
    }
  }
  musclePlate(hips, [0, 8.6, 12.4], [2.7, 2.9, 1.6])
  musclePlate(hips, [0, 25.6, 13.2], [2.6, 1.8, 1.5])

  // Cabeça sob o capacete prateado: cúpula, protetores de bochecha,
  // visor em T com olho único vermelho, focinheira pontuda e orelhas
  // longas varrendo para cima e para trás.
  const head = new VoxelGrid()
  ellipsoid(head, [0, 1, 0], [4.6, 5, 4.8], fur)
  ellipsoid(head, [0, -2.5, 2.5], [3.8, 3.4, 3.6], furLight)
  const helm = new VoxelGrid()
  ellipsoid(helm, [0, 3.2, -0.4], [5.6, 5.6, 5.8], silver)
  ellipsoid(helm, [0, 6.2, -1], [4.6, 3.4, 4.8], silverLight)
  ellipsoid(helm, [0, 1.2, 3.4], [5, 4.6, 3], silver)
  // Crista central e aba sobre o visor.
  voxelLine(helm, [0, 8.6, 3], [0, 9.6, -3.5], steel, 1.1)
  helm.box(-4.4, 4.6, 5.6, 4.4, 5.6, 6.4, steel)
  for (const side of [-1, 1]) {
    // Protetor lateral descendo pela bochecha, com rebite.
    ellipsoid(helm, [side * 5.2, 0.5, 1], [1.8, 4.8, 4.4], steel)
    ellipsoid(helm, [side * 5.6, 3.6, 3.4], [1.3, 2.6, 2.4], silverLight)
    helm.set(side * 6.8, -1.5, 3.6, darkMetal).set(side * 6.8, 2, 5, darkMetal)
    // Orelha pontuda longa, inclinada para fora e para trás.
    voxelLine(helm, [side * 3, 7, -1.5], [side * 4.8, 10.5, -4], silver, 2)
    voxelLine(helm, [side * 4.8, 10.5, -4], [side * 6.2, 13.5, -6], silverLight, 1.1)
    voxelLine(helm, [side * 3.8, 8, -0.6], [side * 5.6, 11.5, -3.4], steelDeep, 0.55)
    // Chifrinho curto na lateral da cúpula.
    voxelLine(helm, [side * 5, 5.5, -2.5], [side * 7.4, 8, -4], steel, 0.9)
  }
  // Visor em T negro com o olho único vermelho no centro.
  helm.box(-3.4, 2.2, 6.2, 3.4, 4.2, 6.8, darkMetal)
  helm.box(-1.1, -1.6, 6.2, 1.1, 2.4, 6.8, darkMetal)
  ellipsoid(helm, [0, 3.2, 6.9], [1.5, 1.5, 0.8], red)
  helm.set(0, 3.8, 7.8, '#FF8A8A')
  helm.set(-2.6, 3.2, 6.9, steelDeep).set(2.6, 3.2, 6.9, steelDeep)
  // Focinheira prateada pontuda com fendas de respiração.
  ellipsoid(helm, [0, -2.8, 4.6], [3.6, 2.8, 3.2], steel)
  voxelLine(helm, [0, -3.4, 6.5], [0, -5.2, 8], silver, 1.2)
  for (const x of [-2, -1, 0, 1, 2]) helm.set(x, -1.8, 7.4, darkMetal)
  // Mandíbula sob a focinheira, acompanha a animação de comer.
  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -1.2, 3], [3.2, 1.9, 3.6], furShade)
  ellipsoid(jawGrid, [0, -1.8, 6], [2.4, 1.4, 2], steelDeep)
  for (const x of [-1.6, 0, 1.6]) jawGrid.set(x, 0.2, 7.2, silverLight)

  // Braço direito fundido ao canhão: bíceps com placas, antebraço-canhão
  // metálico longo apontando para a frente, anéis, garras ao redor da
  // boca e núcleo de energia.
  const cannonArm = new VoxelGrid()
  ellipsoid(cannonArm, [0, -4, 0], [3.9, 6, 4.2], fur)
  musclePlate(cannonArm, [-3.4, -4.5, 1.6], [1.6, 3.8, 3])
  musclePlate(cannonArm, [0, -8.5, 3.4], [3, 3, 1.7])
  ellipsoid(cannonArm, [-0.6, -10.5, 1.5], [3.4, 3.4, 3.6], steel)
  const cannon = new VoxelGrid()
  // Cano principal em segmentos anelados.
  for (let z = 2; z <= 20; z++) {
    const ring = z % 4 === 2
    const r = ring ? 3.5 : 3
    ellipsoid(cannon, [-0.6 - (z - 2) * 0.22, -12.5 - (z - 2) * 0.14, z], [r, r, 1.15], ring ? steelDeep : steel)
  }
  ellipsoid(cannon, [-1.3, -12.9, 5], [3.8, 3.8, 2.2], silver)
  // Boca do canhão: aro prateado, interior negro e núcleo brilhante.
  ellipsoid(cannon, [-4.9, -15.2, 21.4], [3.7, 3.7, 1.6], silver)
  ellipsoid(cannon, [-5.1, -15.4, 22.4], [2.5, 2.5, 1.1], darkMetal)
  ellipsoid(cannon, [-5.2, -15.5, 22.9], [1.4, 1.4, 0.9], '#FFF3B0')
  cannon.set(-5.3, -15.6, 23.8, '#FFFFFF')
  // Garras metálicas curvando ao redor da boca.
  for (const [dx, dy] of [[-3.6, 1.8], [2.4, 2.6], [-3.8, -2.2], [2.6, -2.6], [-0.6, 4]] as const) {
    voxelLine(cannon, [dx - 3.7, -14.8 + dy, 18.5], [dx * 1.12 - 4.3, -15.3 + dy * 1.12, 22.5], silver, 0.95)
    voxelLine(cannon, [dx * 1.12 - 4.3, -15.3 + dy * 1.12, 22.5], [dx * 0.72 - 4.6, -15.6 + dy * 0.72, 25], silverLight, 0.6)
  }
  // Tubos e rebites ao longo do cano.
  voxelLine(cannon, [-3.6, -10, 3], [-7.5, -12.8, 18], darkMetal, 0.8)
  voxelLine(cannon, [2.6, -15, 3], [-0.9, -17.8, 18], darkMetal, 0.8)
  for (const z of [6, 11, 16]) {
    cannon.set(-4.2 - (z - 2) * 0.22, -12.5 - (z - 2) * 0.14, z, silverLight).set(3 - (z - 2) * 0.22, -12.5 - (z - 2) * 0.14, z, silverLight)
    cannon.set(-0.6 - (z - 2) * 0.22, -8.8 - (z - 2) * 0.14, z, red)
  }

  // Braço esquerdo: ombreira prateada enorme, braço com placas, mão
  // metálica de garras longas e corrente pendurada no pulso.
  const clawArm = new VoxelGrid()
  ellipsoid(clawArm, [0.8, -1.5, 0], [5.2, 4.6, 5.4], silver)
  ellipsoid(clawArm, [1.4, 0.8, 0.6], [4.2, 3, 4.4], silverLight)
  ellipsoid(clawArm, [3.4, -3.4, 0], [3, 2.6, 4.4], steel)
  clawArm.set(5.6, -1, 2.6, darkMetal).set(5.6, -1, -2.6, darkMetal)
  ellipsoid(clawArm, [0.6, -8, 0.4], [3.7, 5.6, 4], fur)
  musclePlate(clawArm, [3.6, -8.5, 1.4], [1.6, 3.8, 3])
  ellipsoid(clawArm, [0.8, -14.5, 1], [3.2, 4.6, 3.6], furLight)
  musclePlate(clawArm, [0.8, -14, 4.2], [2.7, 3.4, 1.6])
  // Punho metálico com argola e mão de garras.
  ellipsoid(clawArm, [0.8, -19, 1.4], [3.4, 2.2, 3.6], steelDeep)
  clawArm.box(-2.2, -20.2, -1.4, 3.8, -18.2, 4.2, steel)
  for (const x of [-1.6, 0.8, 3.2]) clawArm.set(x, -19.2, 4.6, silverLight)
  ellipsoid(clawArm, [0.8, -22, 1.8], [3.1, 2.4, 3.3], silver)
  for (const [dx, dz, len] of [[-3.4, 3.2, 7.5], [-1.1, 4.6, 9], [1.4, 4.6, 8.5], [3.8, 3, 7]] as const) {
    voxelLine(clawArm, [0.8 + dx, -23.5, 1.8 + dz * 0.4], [0.8 + dx * 1.3, -23.5 - len * 0.62, 2.6 + dz], silver, 0.82)
    voxelLine(clawArm, [0.8 + dx * 1.25, -23.5 - len * 0.62, 2.6 + dz], [0.8 + dx * 0.9, -23.5 - len, 3.4 + dz], silverLight, 0.62)
  }
  voxelLine(clawArm, [4.2, -21.5, 0.5], [6.4, -26, 1.5], silver, 0.95)
  voxelLine(clawArm, [6.4, -26, 1.5], [5.4, -29.5, 2.4], silverLight, 0.6)
  // Corrente pendurada do pulso, elos alternados.
  for (let i = 0; i < 7; i++) {
    const y = -21.5 - i * 2.1
    const chainX = 5.9
    if (i % 2 === 0) voxelRing(clawArm, [chainX, y, 1.2], [1.15, 1.5], i % 4 === 0 ? silver : steel)
    else {
      clawArm.box(chainX, y - 1.4, -0.1, chainX, y + 1.4, 2.5, steelDeep)
      clawArm.clear(chainX, y, 1.2)
    }
  }

  // Perna equina: coxa com placa azul, canela fina, boleto peludo e
  // casco prateado pontudo.
  const leg = (rear: boolean) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -4.5, rear ? -1 : 0], [4, 7, 4.8], fur)
    ellipsoid(grid, [0, -10, rear ? -1.8 : 0.2], [3.1, 5, 3.6], furLight)
    musclePlate(grid, [0, -6, rear ? 2.6 : 3.8], [2.7, 3.9, 1.6])
    musclePlate(grid, [3.6, -8, rear ? -1.4 : 0.4], [1.4, 3.6, 3])
    musclePlate(grid, [-3.6, -8, rear ? -1.4 : 0.4], [1.4, 3.6, 3])
    if (rear) {
      voxelLine(grid, [0, -11, -2.4], [0, -16, 0.4], fur, 2.5)
    } else {
      ellipsoid(grid, [0, -14.5, 0.3], [2.6, 4.4, 3], fur)
    }
    musclePlate(grid, [0, -13.5, 3], [2.2, 2.6, 1.4])
    ellipsoid(grid, [0, -18, 0.5], [2.8, 2.4, 3.1], furShade)
    // Casco metálico largo e pontudo, com rebites.
    ellipsoid(grid, [0, -20.4, 1], [3.3, 2.4, 4], steel)
    grid.box(-2.7, -21.8, -0.8, 2.7, -19.6, 4.4, steelDeep)
    voxelLine(grid, [0, -20.6, 4], [0, -21, 6.6], silver, 1.25)
    grid.box(-2.7, -19.8, 4.2, 2.7, -18.9, 4.9, silver)
    for (const x of [-1.8, 0, 1.8]) grid.set(x, -20.6, 5.2, silverLight)
    return grid
  }

  // Cauda de chama subindo da garupa, em línguas que afinam.
  const tail = new VoxelGrid()
  const tailCurve: Array<[number, number, number, number]> = [
    [0, 0, -1, 3.2], [0.8, 4.5, -3, 3], [1.8, 9, -4.2, 2.6],
    [3, 13.5, -4.8, 2.1], [4.6, 17.5, -5, 1.6],
  ]
  tailCurve.forEach(([x, y, z, r], index) => {
    ellipsoid(tail, [x, y, z], [r, r + 2.4, r], index % 2 ? flame : '#E8541A')
  })
  voxelLine(tail, [4.6, 17.5, -5], [7, 22, -5.4], flameLight, 0.95)
  voxelLine(tail, [1.8, 9, -5.6], [4.8, 15, -6.4], flameLight, 0.85)
  voxelLine(tail, [0.8, 4.5, -5], [-1.8, 11, -6], flame, 0.8)
  ellipsoid(tail, [1.2, 6, -2.6], [1.7, 3.4, 1.7], flameCore)
  voxelLine(tail, [0.8, 4.5, -6.2], [3, 13.5, -7], flameLight, 0.9)
  voxelLine(tail, [3, 13.5, -7], [6.4, 20.5, -7.2], flameCore, 0.65)

  // Hunting Cannon: esfera de energia amarela com arcos elétricos.
  const huntingCannon = new VoxelGrid()
  ellipsoid(huntingCannon, [0, 0, 0], [3.6, 3.6, 3.6], '#FFD23F')
  ellipsoid(huntingCannon, [0, 0, 1.6], [2.5, 2.5, 2.3], '#FFF3B0')
  ellipsoid(huntingCannon, [0, 0, 3.2], [1.4, 1.4, 1.4], '#FFFFFF')
  for (const [x, y] of [[0, 6.4], [0, -6.4], [6.4, 0], [-6.4, 0], [4.6, 4.6], [-4.6, -4.6]] as const) {
    voxelLine(huntingCannon, [x * 0.45, y * 0.45, -0.5], [x, y, -1.8], '#FFE27A', 0.75)
    voxelLine(huntingCannon, [x, y, -1.8], [x * 1.18, y * 0.82, -3], '#FFB02E', 0.5)
  }

  return createVoxelWolfRig(
    size,
    ['#FFFFFF', '#FFF3B0', '#FFD23F'],
    (body, add) => {
      const hGrid = add(body, [0, 22.5, -3], hips)
      const headGroup = add(hGrid, [0, 29.5, 9.8], head)
      named(add(headGroup, [0, 0, 0], helm), 'monoeye-helm')
      const jaw = add(headGroup, [0, -4.4, 2.8], jawGrid)
      const cannonGroup = add(hGrid, [-8.6, 23.5, 9.6], cannonArm)
      named(add(cannonGroup, [0, 0, 0], cannon), 'hunting-cannon')
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [-9.2, 10, 30],
        mouth: [0, -5.5, 10.5],
        guard: [0, 40, 30],
        front: [add(hGrid, [5.6, 0, 7.5], leg(false)), add(hGrid, [-5.6, 0, 7.5], leg(false))],
        rear: [add(hGrid, [6, 0, -17.5], leg(true)), add(hGrid, [-6, 0, -17.5], leg(true))],
        tail: add(hGrid, [0, 8, -23], tail),
        arms: [cannonGroup, add(hGrid, [8.6, 23.5, 9.6], clawArm)],
      }
    },
    { grid: huntingCannon, anchor: [-5.3, -15.6, 24.5], travel: 0.62, source: 'hand' },
    { propScale: 2 }
  )
}

export function createCerberumonVoxelRig() {
  const size = 0.085
  const coat = '#313749'
  const edge = '#5F697D'
  const green = '#8BC5A0'
  const eye = '#F56C62'
  const projectile = new VoxelGrid()
    .box(-2, -1, -2, 2, 1, 2, '#53BD89')
    .box(-1, -1, 2, 1, 1, 5, '#94EDB2')
    .box(0, 0, 5, 0, 0, 6, '#DBFFD3')
    .box(-1, 0, -4, 0, 1, -2, '#34775F')
    .box(0, -2, -1, 1, -1, 0, '#52AB80')
    .set(-1, 2, 0, '#A1F3BB').set(2, 1, -2, '#4D8C64')
  return createVoxelWolfRig(size, ['#ECFFD1', '#8CE2AD', '#438568'], (body, add) => {
    const chassis = new VoxelGrid()
      .box(-3, -2, -3, 3, 3, 8, coat)
      .box(-2, -3, -2, 2, -2, 8, dark)
      .box(-4, 1, 4, 4, 4, 8, edge)
      .box(-3, 0, 7, 3, 5, 11, coat)
      .box(-2, 2, 10, 2, 5, 12, steel)
      .box(-1, -2, 8, 1, 3, 11, edge)
      .box(0, 4, -1, 0, 5, 8, silver)
    for (const side of [-1, 1]) {
      chassis.box(side * 3, 2, -2, side * 3, 3, 3, steel)
      chassis.box(side * 4, 1, 4, side * 5, 4, 8, dark)
      // The shoulder masks make the three hound heads readable at a glance.
      chassis.box(side * 5, 1, 6, side * 6, 5, 9, steel)
      chassis.box(side * 5, 2, 10, side * 6, 4, 11, silver)
      chassis.box(side * 5, 1, 10, side * 6, 2, 10, dark)
      chassis.box(side * 5, 5, 6, side * 6, 6, 7, edge)
      chassis.set(side * 6, 6, 6, silver)
      chassis.set(side * 6, 3, 10, eye)
      chassis.set(side * 6, 4, 10, ivory)
      chassis.set(side * 5, 1, 11, ivory)
    }
    const hips = add(body, [0, 7.5, -4.1], chassis)
    const skull = new VoxelGrid()
      .box(-3, -1, -3, 3, 4, 3, coat)
      .box(-2, 4, -2, 2, 5, 3, steel)
      .box(-2, 1, 4, 2, 3, 6, edge)
      .box(-1, 1, 6, 1, 2, 7, dark)
      .box(-1, 2, 7, 1, 2, 7, silver)
      .box(-1, 0, 4, 1, 0, 6, '#63414C')
      .box(-1, 5, -3, 1, 6, -1, edge)
    for (const side of [-1, 1]) {
      skull.clear(side * 3, 4, -3)
      skull.box(side * 3, 2, 2, side * 3, 4, 4, dark)
      skull.set(side * 3, 3, 4, eye)
      skull.set(side * 3, 4, 4, ivory)
      skull.box(side * 3, 4, -3, side * 4, 6, -2, steel)
      skull.box(side * 4, 6, -3, side * 4, 7, -2, silver)
      skull.set(side * 4, 8, -3, silver)
      skull.set(side * 2, 0, 5, ivory)
    }
    const head = add(hips, [0, 5.25, 10.3], skull)
    const jaw = add(head, [0, -0.55, 1.2], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 4, dark)
      .box(-1, -1, 4, 1, 0, 6, steel)
      .box(-1, 0, 2, 1, 0, 4, '#854959')
      .set(-2, 0, 4, ivory).set(2, 0, 4, ivory))
    const paw = (side: number, rear: boolean) => new VoxelGrid()
      .box(-1, -4, rear ? -2 : -1, 1, 1, 1, coat)
      .box(-1, -6, -1, 1, -4, 1, dark)
      .box(-2, -7, -1, 2, -5, 2, edge)
      .box(-1, -2, 1, 1, -1, 2, silver)
      .set(side, -1, 2, green)
      .set(-2, -7, 3, ivory).set(0, -7, 3, ivory).set(2, -7, 3, ivory)
    return {
      hips, head, jaw,
      front: [add(hips, [3.25, 0, 8.2], paw(1, false)), add(hips, [-3.25, 0, 8.2], paw(-1, false))],
      rear: [add(hips, [2.8, 0, -2.5], paw(1, true)), add(hips, [-2.8, 0, -2.5], paw(-1, true))],
      tail: add(hips, [0, 1.55, -2.8], new VoxelGrid()
        .box(-1, -1, -4, 1, 1, 0, coat)
        .box(-1, 0, -7, 1, 1, -4, edge)
        .box(0, 1, -9, 0, 2, -7, slate)
        .set(0, 2, -10, silver)),
    }
  }, { grid: projectile, anchor: [0, 5.0, 18.0], travel: 0.64 })
}
