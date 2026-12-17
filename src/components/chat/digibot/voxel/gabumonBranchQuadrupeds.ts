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
    voxelLine(cannon, [dx - 3.7, -14.8 + dy, 18.5], [dx * 1.12 - 4.3, -15.3 + dy * 1.12, 22.5], silver, 0.8)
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
  voxelLine(clawArm, [4.2, -21.5, 0.5], [6.4, -26, 1.5], silver, 0.8)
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
  // Grade fina (voxel 0,038, propScale 2): cão infernal de três cabeças da
  // referência composta — cabeça central maior e duas cabeças sentientes nos
  // ombros, juba cinza espetada, cabos segmentados ligando as cabeças,
  // pingentes roxos sob as bochechas, casca viva blindada e segmentada,
  // tendões vermelhos expostos nas pernas, garras foice prateadas enormes
  // nas patas dianteiras e cauda longa segmentada enrolando para cima.
  const size = 0.038
  const coat = '#2B2E3A'
  const coatLight = '#3D4254'
  const coatDeep = '#23252F'
  const shell = '#3E4456'
  const shellLight = '#565E70'
  const mane = '#7E8594'
  const maneLight = '#A8AEBB'
  const silver = '#C7CCD4'
  const silverLight = '#EEF1F5'
  const steel = '#7E8896'
  const red = '#B3232A'
  const redDeep = '#7E161E'
  const mouthRed = '#C22E35'
  const eyeYellow = '#F2C230'
  const purple = '#7A5FB5'
  const purpleDeep = '#4E3A80'
  const ivory = '#F4EFE0'

  // Cabeça de cão infernal: crânio, focinho longo afunilado, orelhas
  // pontudas altas, olhos amarelos sob sobrancelha, presas superiores.
  // `scale` diferencia a cabeça central (1) das dos ombros (~0,78).
  const houndHead = (s: number, openMouth: boolean) => {
    const grid = new VoxelGrid()
    const E = (c: [number, number, number], r: [number, number, number], color: string) =>
      ellipsoid(grid, [c[0] * s, c[1] * s, c[2] * s], [r[0] * s, r[1] * s, r[2] * s], color)
    const L = (a: [number, number, number], b: [number, number, number], color: string, radius: number) =>
      voxelLine(grid, [a[0] * s, a[1] * s, a[2] * s], [b[0] * s, b[1] * s, b[2] * s], color, radius * s)
    E([0, 1, -1], [6.2, 6, 6.4], coat)
    E([0, 3.4, 1.5], [5.4, 4.2, 5], coatLight)
    E([0, -2.4, 1], [5.2, 3.6, 5.2], coatDeep)
    // Focinho longo que afunila até o nariz.
    E([0, 0.4, 5.5], [4.4, 3.8, 4.6], coat)
    E([0, -0.2, 9.5], [3.4, 3, 3.8], coatLight)
    E([0, -0.7, 13], [2.4, 2.2, 2.8], coat)
    E([0, -0.4, 15.4], [1.7, 1.5, 1.6], coatDeep)
    grid.set(0, 0.6 * s, 16.6 * s, steel)
    for (const side of [-1, 1]) {
      grid.set(side * 1.1 * s, -0.5 * s, 16.4 * s, '#0E0F14')
      // Bochecha e mandíbula lateral.
      E([side * 4.6, -1.6, 3.5], [2.4, 3.4, 4.4], coat)
      // Orelha pontuda alta, levemente inclinada para trás, interior cinza.
      L([side * 3.6, 5.5, -1.5], [side * 4.6, 11, -3], coat, 2.1)
      L([side * 4.6, 10.5, -3], [side * 5.1, 13, -4], coatLight, 1.05)
      L([side * 3.9, 6.5, 0.2], [side * 4.9, 11.5, -1.6], mane, 0.8)
      // Sobrancelha saltada e olho amarelo com pupila.
      L([side * 2.2, 4.6, 5.6], [side * 5.2, 3.8, 4.6], coatDeep, 1.05)
      E([side * 4.35, 2.6, 5.3], [1.05, 1.25, 0.95], eyeYellow)
      grid.set(side * 5.1 * s, 2.6 * s, 5.9 * s, '#14100A')
      grid.set(side * 4.9 * s, 3.5 * s, 6.1 * s, silverLight)
      // Dentes superiores: serrilhado limpo de pontas de um voxel só,
      // alinhadas na linha da boca com espaçamento uniforme ao longo do
      // focinho; só a presa frontal desce um voxel a mais. Nada de
      // colunas altas virando blocos brancos bagunçados.
      for (const z of [12.5, 9.8, 7.1, 4.4]) {
        const x = side * (2 + (12.5 - z) * 0.23)
        grid.set(x * s, -3.2 * s, z * s, ivory)
      }
      grid.set(side * 2 * s, -4.2 * s, 12.5 * s, ivory)
      // Pingente roxo sob a bochecha: faixas e ponta prateada.
      if (s > 0.9) {
        L([side * 5.4, -3.6, 2.4], [side * 5.7, -7.6, 2.2], purple, 1.05)
        for (const y of [-4.6, -6, -7.4]) {
          E([side * 5.6, y, 2.3], [1.25, 0.62, 1.25], purpleDeep)
        }
        L([side * 5.7, -7.8, 2.2], [side * 5.8, -11.4, 2.1], silver, 0.78)
        grid.set(side * 5.8, -12.2, 2.1, silverLight)
      }
    }
    // Interior vermelho da boca entre as fileiras de presas.
    if (openMouth) {
      E([0, -3.1, 8.5], [2.9, 1.5, 5.6], mouthRed)
      E([0, -3.5, 13], [1.9, 1.1, 2.6], redDeep)
    }
    // Crista de pelos espetados no topo, entre as orelhas.
    for (const [x, y, z] of [[0, 8.6, -1], [-2.2, 8, -2.4], [2.2, 8, -2.4], [0, 7.6, -4.4]] as const) {
      L([x, y - 2.4, z + 1], [x * 1.25, y + 1.6, z - 1.6], mane, 0.95)
    }
    return grid
  }

  // Mandíbula central articulada, com dentes inferiores e língua.
  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -1.4, 3], [4.4, 2.2, 5.4], coatDeep)
  ellipsoid(jawGrid, [0, -1.8, 9], [3.2, 1.8, 4.6], coat)
  ellipsoid(jawGrid, [0, -1.6, 13.6], [2.2, 1.4, 2.4], coatLight)
  ellipsoid(jawGrid, [0, -0.2, 8.5], [2.5, 1, 5], mouthRed)
  for (const side of [-1, 1]) {
    // Dentes inferiores no mesmo padrão: pontas de um voxel alinhadas,
    // intercaladas meia casa em relação aos superiores.
    for (const z of [11.2, 8.5, 5.8, 3.1]) {
      const x = side * (1.85 + (11.2 - z) * 0.23)
      jawGrid.set(x, 0.6, z, ivory)
    }
  }

  // Corpo: torso musculoso sob a casca viva segmentada.
  const hips = new VoxelGrid()
  ellipsoid(hips, [0, 2, -3], [9, 8.2, 16.5], coat)
  ellipsoid(hips, [0, 3, 9], [9.6, 9, 9], coatLight)
  ellipsoid(hips, [0, 4, -16], [8.6, 8.2, 8], coat)
  ellipsoid(hips, [0, -4, -2], [7.6, 4.8, 13], coatDeep)
  ellipsoid(hips, [0, -3, 11], [7.8, 5.4, 7], coat)
  // Peito vermelho exposto entre as patas dianteiras.
  ellipsoid(hips, [0, -6.5, 12], [2.6, 2.8, 2.8], redDeep)
  ellipsoid(hips, [0, -7.5, 13.4], [1.8, 2, 1.8], red)
  for (const side of [-1, 1]) {
    ellipsoid(hips, [side * 7.4, 1, 9], [4, 7.6, 6.4], coat)
    ellipsoid(hips, [side * 7.2, 2, -16], [4.2, 8, 6.6], coat)
    // Placas da casca nos flancos, em fileiras sobrepostas.
    for (const [y, z] of [[7, 6], [7.5, -2], [7, -10], [2, 2], [2.5, -7], [2, -15]] as const) {
      ellipsoid(hips, [side * 8.7, y, z], [1.6, 2.7, 3.4], shell)
      ellipsoid(hips, [side * 9.3, y + 1.5, z + 0.7], [1, 1.3, 2.4], shellLight)
    }
    // Tendões vermelhos descendo do ombro e da garupa.
    voxelLine(hips, [side * 8.6, -1, 13], [side * 8.2, -7, 14.5], red, 0.8)
    voxelLine(hips, [side * 8.8, 0, -11], [side * 8.4, -6.5, -10], red, 0.8)
  }
  // Placas segmentadas ao longo do dorso, com crista central.
  for (const z of [10, 4.5, -1, -6.5, -12, -17.5]) {
    ellipsoid(hips, [0, 9.6, z], [6.4, 2.6, 3.6], shell)
    ellipsoid(hips, [0, 11.2, z + 0.6], [4.4, 1.7, 2.8], shellLight)
    voxelLine(hips, [0, 11.6, z + 1.8], [0, 13.6, z - 1.4], coatDeep, 0.95)
  }
  // Juba cinza espetada ao redor do pescoço, atrás da cabeça central.
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2
    const x = Math.cos(angle) * 8.6
    const y = 8 + Math.sin(angle) * 8.2
    if (y < -1) continue
    voxelLine(hips, [x * 0.72, y, 13.5], [x * 1.14, y + (y > 8 ? 2.2 : -1.4), 10.6], i % 2 ? mane : maneLight, 0.92)
  }
  // Cabos segmentados prateados da cabeça central até as dos ombros.
  for (const side of [-1, 1]) {
    const curve: Array<[number, number, number]> = [
      [side * 5.6, 9.5, 17.5], [side * 9.5, 7.5, 16.5], [side * 12.4, 4.5, 15.5],
      [side * 13.2, 1.5, 14.5], [side * 12.6, -1.5, 15.5],
    ]
    curve.forEach(([x, y, z], index) => {
      ellipsoid(hips, [x, y, z], [1.55, 1.55, 1.55], index % 2 ? steel : silver)
    })
    for (let i = 0; i < curve.length - 1; i++) {
      voxelLine(hips, curve[i], curve[i + 1], i % 2 ? silver : steel, 1.05)
    }
  }

  // Pata dianteira enorme: ombro e antebraço musculosos, tendão vermelho,
  // pata larga e quatro garras foice prateadas longas curvando ao chão.
  const frontLeg = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -4, 0], [4.6, 7, 5.2], coat)
    ellipsoid(grid, [side * 2.8, -5, 1.5], [2.4, 5.6, 4], coatLight)
    ellipsoid(grid, [0, -12.5, 1], [3.9, 6, 4.4], coat)
    ellipsoid(grid, [0, -19, 2.4], [4.1, 4.4, 4.6], coatLight)
    // Placas da casca no ombro e no antebraço.
    ellipsoid(grid, [side * 4.1, -3.5, 0.5], [1.5, 3.6, 3.4], shell)
    ellipsoid(grid, [side * 3.7, -12, 1.5], [1.3, 3.1, 2.9], shell)
    ellipsoid(grid, [0, -16.5, 5.4], [2.6, 2.1, 1.4], shellLight)
    // Tendão vermelho na face interna/frontal.
    voxelLine(grid, [-side * 3.2, -6, 3.4], [-side * 2.9, -15, 4.6], red, 0.78)
    voxelLine(grid, [-side * 2.9, -15, 4.6], [-side * 2.4, -21, 5.4], redDeep, 0.72)
    // Pata larga com dedos marcados.
    ellipsoid(grid, [0, -22.6, 4.6], [4.7, 2.9, 5.4], coatDeep)
    ellipsoid(grid, [0, -21.4, 7.6], [4.4, 2.2, 3.2], coat)
    for (const dx of [-3.4, -1.15, 1.15, 3.4]) {
      ellipsoid(grid, [dx, -22.8, 8.6], [1.35, 2, 2.4], coatLight)
      // Garra foice longa: sai da pata, curva e afina até a ponta no chão.
      voxelLine(grid, [dx, -22.4, 9.4], [dx * 1.08, -23.6, 13.2], silver, 0.8)
      voxelLine(grid, [dx * 1.08, -23.6, 13.2], [dx * 1.14, -24.7, 16.4], silverLight, 0.54)
      voxelLine(grid, [dx * 1.14, -24.7, 16.4], [dx * 1.18, -25.2, 18.6], silverLight, 0.4)
    }
    return grid
  }

  // Pata traseira: coxa enorme, jarrete, tendão vermelho e três garras.
  const rearLeg = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -5, -1], [5, 8, 6.4], coat)
    ellipsoid(grid, [side * 3, -6, 0.5], [2.6, 6.4, 5], coatLight)
    ellipsoid(grid, [0, -13.5, -3.4], [3.7, 5.6, 4.2], coat)
    voxelLine(grid, [0, -16.5, -3.6], [0, -21, -0.6], coatLight, 2.7)
    ellipsoid(grid, [side * 4.4, -4.5, -1], [1.6, 4, 4], shell)
    ellipsoid(grid, [side * 3.4, -13, -3.2], [1.3, 3.1, 2.9], shell)
    voxelLine(grid, [-side * 3.4, -7, 2.6], [-side * 3, -16, -0.4], red, 0.78)
    voxelLine(grid, [side * 3.8, -10, 2.8], [side * 3.2, -18, 1.2], redDeep, 0.72)
    ellipsoid(grid, [0, -23, 2.2], [4.2, 2.7, 5.2], coatDeep)
    ellipsoid(grid, [0, -21.9, 5.2], [3.9, 2.1, 3], coat)
    for (const dx of [-2.7, 0, 2.7]) {
      ellipsoid(grid, [dx, -23.1, 6.4], [1.45, 2, 2.4], coatLight)
      voxelLine(grid, [dx, -22.8, 7.4], [dx * 1.1, -24.2, 11.6], silver, 0.8)
      voxelLine(grid, [dx * 1.1, -24.2, 11.6], [dx * 1.16, -25.1, 14.6], silverLight, 0.55)
    }
    return grid
  }

  // Cauda longa segmentada subindo da garupa e enrolando para a frente.
  const tail = new VoxelGrid()
  const tailCurve: Array<[number, number, number, number]> = [
    [0, 0, -1, 3.4], [-0.8, 4.5, -4.5, 3.2], [-2, 9.5, -6.5, 3],
    [-3.4, 14.5, -6.8, 2.7], [-5, 19, -5.4, 2.4], [-6.6, 22.6, -2.6, 2.1],
    [-7.8, 24.8, 1.2, 1.8], [-8.4, 25.4, 5, 1.45],
  ]
  tailCurve.forEach(([x, y, z, r], index) => {
    ellipsoid(tail, [x, y, z], [r, r, r + 1.6], index % 2 ? coatLight : coat)
    ellipsoid(tail, [x, y + r * 0.55, z - r * 0.4], [r * 0.82, r * 0.55, r * 0.9], shell)
  })
  voxelLine(tail, [-8.4, 25.4, 5], [-8.8, 25, 9.6], coatDeep, 0.85)
  tail.set(-8.8, 24.9, 10.6, silver)

  // Hellfire: chama esmeralda com línguas verdes e núcleo claro.
  const hellfire = new VoxelGrid()
  ellipsoid(hellfire, [0, 0, 1], [3.4, 3.4, 4.6], '#2FA36B')
  ellipsoid(hellfire, [0, 0, 4.4], [2.4, 2.4, 3.4], '#53BD89')
  ellipsoid(hellfire, [0, 0, 7.4], [1.4, 1.4, 2.6], '#94EDB2')
  ellipsoid(hellfire, [0, 0, 3.4], [1.5, 1.5, 3], '#DBFFD3')
  for (const [x, y] of [[0, 4.6], [4.2, 2.2], [-4.2, 2.2], [3.4, -3.2], [-3.4, -3.2], [0, -4.8]] as const) {
    voxelLine(hellfire, [x * 0.4, y * 0.4, -1.5], [x, y, -4.6], '#53BD89', 0.95)
    voxelLine(hellfire, [x, y, -4.6], [x * 1.16, y * 1.1, -7.4], '#2FA36B', 0.6)
  }

  return createVoxelWolfRig(
    size,
    ['#DBFFD3', '#53BD89', '#2FA36B'],
    (body, add) => {
      const hGrid = add(body, [0, 27.5, -2], hips)
      const head = add(hGrid, [0, 11.5, 16], houndHead(0.94, true))
      named(head, 'head-central')
      const jaw = add(head, [0, -4.6, 0.8], jawGrid)
      named(add(hGrid, [13, 5, 13], houndHead(0.72, false)), 'shoulder-head-left')
      named(add(hGrid, [-13, 5, 13], houndHead(0.72, false)), 'shoulder-head-right')
      return {
        hips: hGrid,
        head,
        jaw,
        frontGrip: [0, -24, 15],
        mouth: [0, -3, 16],
        guard: [0, 30, 30],
        front: [add(hGrid, [7.9, -2, 10], frontLeg(1)), add(hGrid, [-7.9, -2, 10], frontLeg(-1))],
        rear: [add(hGrid, [8.1, -2, -15.5], rearLeg(1)), add(hGrid, [-8.1, -2, -15.5], rearLeg(-1))],
        tail: add(hGrid, [0, 6, -21], tail),
      }
    },
    { grid: hellfire, anchor: [0, 7.5, 33], travel: 0.64 },
    { propScale: 2 }
  )
}
