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
  // Grade fina fiel à referência composta (Reference Book + settei de
  // Adventure): leão humanoide musculoso de pelo laranja, juba e barba
  // amarelas espetadas fluindo para trás, orelhas de ponta preta (brinco
  // dourado na esquerda), colar de dentes vermelhos com gema azul, calça
  // preta com cinto, cintos pretos no antebraço esquerdo, Shishioumaru na
  // cintura (bainha índigo, cabo enrolado em vermelho), tornozeleiras de
  // pelo amarelo, pés enormes de garras pretas e cauda fina de tufo amarelo.
  const size = 0.078
  const fur = '#C97C3E'
  const furLight = '#E0A35C'
  const muzzle = '#EBC491'
  const mane = '#F0BE2E'
  const maneDark = '#D99A1F'
  const pants = '#33353F'
  const belt = '#17181D'
  const silver = '#B9C0CC'
  const red = '#BE2A30'
  const indigo = '#3D4196'
  const gold = '#D9A441'
  const black = '#1E1A20'

  // Torso: peitoral largo, abdômen estreito, cintura da calça com cinto.
  const torso = ellipsoid(new VoxelGrid(), [0, 5.8, 0], [5.0, 3.8, 3.0], fur)
  ellipsoid(torso, [0, 2.6, 0.2], [3.7, 3.0, 2.6], fur)
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 2.4, 6.6, 2.4], [2.5, 2.0, 1.6], furLight)
    ellipsoid(torso, [side * 4.6, 8.2, 0], [2.0, 1.9, 2.1], fur)
  }
  // Linha do abdômen e cicatriz no peito.
  voxelLine(torso, [0, 4.6, 3], [0, 2.2, 3], '#A8642F')
  voxelLine(torso, [-2, 3.6, 3], [2, 3.6, 3], '#A8642F')
  voxelLine(torso, [3, 7.6, 3], [4, 6.4, 3], '#9C5A2B')
  // Calça (cintura) + cinto preto com fivela prateada.
  torso.box(-4, -1, -2, 4, 0, 2, pants)
  ellipsoid(torso, [0, 0.2, 0], [4.3, 1.6, 2.8], pants)
  torso.box(-4, 1, -3, 4, 2, 3, belt)
  torso.box(-1, 1, 3, 1, 1, 3, silver)
  // Colar de dentes vermelhos com gema azul no centro do peito.
  for (const i of [-4, -3, -2, 2, 3, 4]) {
    const y = 6.4 + Math.abs(i) * 0.45
    torso.set(i, Math.round(y), 3, red)
    torso.set(i, Math.round(y) - 1, 3, red)
  }
  torso.set(0, 4.6, 4, red).set(0, 4.6, 5, '#35A7D9')

  // Cabeça: juba amarela atrás/ao redor, rosto laranja, focinho claro.
  const head = ellipsoid(new VoxelGrid(), [0, 3.2, -1.6], [5.0, 5.6, 3.6], mane)
  ellipsoid(head, [0, 0.5, -2.2], [4.8, 4.2, 3.0], maneDark)
  // Plumas da juba fluindo para trás e para os lados.
  const plumes: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [0, 8, -2, 0, 11, -6],
    [2, 8, -2, 4, 10, -6],
    [4, 7, -1, 7, 8, -5],
    [5, 5, -1, 7, 5, -4],
    [5, 3, -1, 7, 2, -4],
    [5, 1, -1, 7, -1, -4],
    [4, -1, -1, 6, -5, -3],
    [2, -2, -1, 3, -6, -3],
  ]
  for (const side of [-1, 1]) {
    for (const [x0, y0, z0, x1, y1, z1] of plumes) {
      voxelLine(head, [side * x0, y0, z0], [side * x1, y1, z1], mane, 1.15)
      voxelLine(head, [side * x0, y0 - 1, z0], [side * x1, y1 - 1, z1], maneDark)
    }
  }
  voxelLine(head, [0, 8, -2], [0, 11, -6], mane, 1.3)
  // Rosto e focinho.
  ellipsoid(head, [0, 3.0, 1.2], [3.1, 3.5, 2.7], fur)
  ellipsoid(head, [0, 1.4, 3.4], [2.3, 1.6, 1.9], muzzle)
  head.box(-1, 3, 5, 1, 3, 5, black).set(0, 2, 5, black)
  head.set(-2, 0, 4, '#FFF6E6').set(2, 0, 4, '#FFF6E6')
  // Olhos azuis sob sobrancelha preta inclinada (expressão severa).
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 1, 6, 4], [side * 3, 6, 3], black)
    head.set(side * 2, 5, 4, '#2E7FC4')
      .set(side * 2, 4, 4, '#1D5C96')
      .set(side * 3, 5, 4, '#DFF3FF')
      .set(side * 3, 4, 4, black)
      .set(side * 3, 5, 3, black)
    // Orelha laranja de ponta preta saindo da juba.
    voxelLine(head, [side * 3, 6, -1], [side * 4, 9, -2], fur, 0.85)
    head.set(side * 4, 9, -2, black).set(side * 4, 10, -2, black)
    head.set(side * 3, 7, 0, '#8A4E26')
  }
  // Brinco dourado na orelha esquerda (+x).
  head.set(5, 7, -1, gold).set(5, 6, -1, gold)
  // Barba amarela pontuda sobre o peito.
  ellipsoid(head, [0, -0.6, 2.4], [2.6, 2.2, 1.9], mane)
  voxelLine(head, [0, -2, 3], [0, -3.6, 3], mane, 1.1)
  voxelLine(head, [-2, -2, 2], [-3, -3.2, 2], maneDark)
  voxelLine(head, [2, -2, 2], [3, -3.2, 2], maneDark)

  // Braços musculosos; cintos pretos com tachas só no esquerdo (+x).
  const arm = (belted: boolean) => {
    const grid = ellipsoid(new VoxelGrid(), [0, -1.6, 0], [2.3, 3.2, 2.3], fur)
    ellipsoid(grid, [0, -4.6, 0.2], [2.2, 2.6, 2.2], fur)
    ellipsoid(grid, [0, -7.2, 0.6], [2.4, 2.0, 2.4], fur)
    // Sulcos dos dedos e garras pretas do punho.
    for (const x of [-1, 1]) voxelLine(grid, [x, -8, 3], [x, -6.5, 3], '#9C5A2B')
    for (const x of [-2, 0, 2]) grid.set(x, -8.6, 2, black)
    if (belted) {
      grid.box(-2, -3.6, -2, 2, -3, 2, belt)
      grid.box(-2, -5.6, -2, 2, -5, 2, belt)
      grid.set(0, -3, 3, silver).set(0, -5, 3, silver)
      grid.set(2, -3, 1, silver).set(2, -5, 1, silver)
      // Correia atravessada no dorso da mão.
      grid.box(-2, -7, 3, 2, -7, 3, belt)
      grid.set(0, -7, 3, silver)
    } else {
      voxelLine(grid, [2, -2, 2], [2, -4, 2], '#9C5A2B')
    }
    return grid
  }

  // Pernas: calça preta até abaixo do joelho, pelo amarelo no tornozelo
  // e pé enorme laranja de garras pretas.
  const leg = () => {
    const grid = ellipsoid(new VoxelGrid(), [0, -1.8, 0], [2.2, 3.0, 2.4], pants)
    ellipsoid(grid, [0, -4.4, 0], [2.1, 2.2, 2.0], pants)
    grid.box(-2, -6, -2, 2, -5, 2, belt)
    ellipsoid(grid, [0, -6.5, 0.4], [2.3, 1.6, 2.3], mane)
    for (const x of [-2, 0, 2]) grid.set(x, -7.6, 2, maneDark)
    ellipsoid(grid, [0, -7.5, 2.2], [2.1, 1.2, 3.8], fur)
    for (const x of [-2, 0, 2]) {
      grid.box(x, -8, 3, x, -8, 5, black)
    }
    return grid
  }

  // Shishioumaru na cintura, atrás: bainha índigo para um lado, cabo
  // enrolado em vermelho com guarda dourada e argola prateada para o outro.
  const sword = new VoxelGrid()
  sword.box(-9, 0, 0, 0, 1, 1, indigo)
  sword.box(-9, 0, 0, -9, 1, 1, belt)
  sword.box(-2, 0, 0, -2, 1, 1, belt).box(-5, 0, 0, -5, 1, 1, belt)
  sword.box(1, -1, 0, 1, 2, 1, gold)
  sword.box(2, 0, 0, 6, 1, 1, red)
  sword.set(3, 1, 1, '#7E1B20').set(4, 0, 1, '#7E1B20')
  sword.box(7, 0, 0, 7, 1, 1, silver)
  sword.set(8, 0, 0, silver).set(8, 1, 0, silver)

  // Cauda fina curvando para trás com tufo amarelo na ponta.
  const tail = new VoxelGrid()
  voxelLine(tail, [0, 0, 0], [1, -2.5, -4], fur)
  voxelLine(tail, [1, -2.5, -4], [2, -4.5, -6], fur)
  ellipsoid(tail, [2, -6.4, -6], [1.4, 2.2, 1.4], mane)
  voxelLine(tail, [2, -7.5, -6], [2, -8.6, -6], maneDark)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.4], head)
      named(add(t, [0, 1.6, -3.4], sword), 'beast-sword')
      const jaw = add(h, [0, 0.2, 1.2], new VoxelGrid().box(-2, -1, 0, 2, -1, 3, muzzle))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [6.3, 7.8, 0.6], arm(true)), add(t, [-6.3, 7.8, 0.6], arm(false))],
        legs: [add(body, [2.8, 8.5, 0], leg()), add(body, [-2.8, 8.5, 0], leg())],
        tail: add(t, [0, 0.6, -2.6], tail),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.2, 8.4],
      chest: [0, 13.6, 10.2],
      grip: [0, 4.0, 9.6],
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
  // Grade fina fiel à referência composta (arte oficial + settei colorido
  // de Adventure + lineart + modelo DMO): leão dente-de-sabre quadrúpede
  // amarelo vivo com listras-chama vermelho-laranja, juba em sol de lâminas
  // pontudas amarelas de ponta laranja ao redor da cabeça, quatro fitas
  // longas laranja listradas de marrom saindo da juba, presas enormes
  // cinza-escuras com padrão de circuito, espinhos pretos nos ombros e nas
  // patas traseiras, patas dianteiras blindadas enormes cinza-escuras de
  // garras segmentadas e cauda fina listrada com tufo em chama.
  const yellow = '#F2C41C'
  const yellowLight = '#F8D94E'
  const cream = '#F7E7B0'
  const flame = '#E4571E'
  const flameDark = '#B93A17'
  const brown = '#9A5A1E'
  const armor = '#33373F'
  const armorLight = '#565E6B'
  const fang = '#3E444E'
  const circuit = '#7E8896'
  const black = '#1E1A20'

  // Corpo: peito largo à frente, dorso musculoso, barriga creme.
  const hips = ellipsoid(new VoxelGrid(), [0, 0.8, 0.2], [4.2, 4.0, 7.8], yellow)
  ellipsoid(hips, [0, 1.7, 5.0], [4.8, 4.4, 4.3], yellow)
  ellipsoid(hips, [0, -1.8, 1.6], [3.3, 2.0, 6.6], cream)
  ellipsoid(hips, [0, 3.4, -3.5], [3.9, 2.4, 4.6], yellowLight)
  for (const side of [-1, 1]) {
    // Listras-chama vermelho-laranja nas laterais do tronco e das coxas.
    for (const z of [3, 0, -3]) {
      voxelLine(hips, [side * 4, 3, z], [side * 4, 0, z + 1], flame, 0.7)
      voxelLine(hips, [side * 4, 0, z + 1], [side * 3, -2, z - 1], flameDark)
    }
    voxelLine(hips, [side * 3, 4, 6], [side * 4, 1, 7], flame, 1)
    // Espinhos pretos dos ombros apontando para trás/baixo.
    voxelLine(hips, [side * 4, 2, 5], [side * 6, -1, 3], black, 1)
    voxelLine(hips, [side * 4, 0, 6], [side * 6, -3, 4], black, 0.8)
    // Espinhos pretos nas coxas traseiras.
    voxelLine(hips, [side * 4, 1, -5], [side * 6, -2, -7], black, 0.9)
    voxelLine(hips, [side * 4, -1, -4], [side * 6, -4, -6], black, 0.8)
  }

  // Cabeça pequena no centro da juba: focinho creme, nariz preto, olhos
  // azuis, listras vermelhas nas bochechas, orelhas pequenas pontudas.
  const head = ellipsoid(new VoxelGrid(), [0, 1.2, 0.2], [3.5, 3.5, 3.7], yellow)
  ellipsoid(head, [0, 0.2, 3.4], [2.9, 1.9, 2.6], cream)
  ellipsoid(head, [0, 2.6, 2.2], [2.6, 1.6, 2.2], yellowLight)
  head.box(0, 1, 5, 0, 1, 6, black).set(-1, 1, 5, '#3A3A44').set(1, 1, 5, '#3A3A44')
  head.box(-2, -1, 4, 2, 0, 5, '#7A2E2E')
  for (const x of [-2, -1, 1, 2]) head.set(x, 0, 6, '#FFFFFF')
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 3, side * 3, 3, 4, black)
      .set(side * 3, 2, 4, '#2E9BD6').set(side * 2, 3, 4, '#D8F4FF')
    voxelLine(head, [side * 3, 1, 3], [side * 4, 0, 2], flame, 0.8)
    voxelLine(head, [side * 3, -1, 3], [side * 4, -2, 1], flame)
    // Orelha pequena triangular com interior rosado.
    voxelLine(head, [side * 2, 4, 0], [side * 4, 6, -1], yellow, 1.1)
    head.set(side * 3, 5, 0, '#E8A0A0')
  }

  // Presas dente-de-sabre: longas, cinza-escuras, com circuito claro.
  const fangs = new VoxelGrid()
  for (const side of [-1, 1]) {
    voxelLine(fangs, [side * 2, 0, 5], [side * 2, -5, 6], fang, 1.15)
    voxelLine(fangs, [side * 2, -5, 6], [side * 2, -9, 6], fang, 0.85)
    fangs.set(side * 2, -10, 6, fang)
    for (const y of [-1, -3, -5, -7]) {
      fangs.set(side * 2, y, 7, circuit)
      fangs.set(side * 2 + side, y - 1, 6, circuit)
    }
    fangs.set(side * 2, -2, 7, circuit).set(side * 2, -6, 7, circuit)
  }

  // Patas: dianteiras blindadas enormes, traseiras menores; garras
  // segmentadas cinza-escuras com brilho entre os dedos.
  const paw = (front: boolean) => {
    const grid = ellipsoid(new VoxelGrid(), [0, -2.0, 0], [front ? 2.9 : 2.3, 3.6, 2.5], yellow)
    voxelLine(grid, [-2, -1, 2], [2, -2, 2], flame, 0.9)
    voxelLine(grid, [-2, -3, 2], [1, -4, 2], flameDark)
    ellipsoid(grid, [0, -6.1, 1.5], [front ? 3.1 : 2.6, 1.8, 3.2], armor)
    for (const x of [-2, 0, 2]) {
      grid.box(x, -7, 2, x, -6, 4, armorLight)
      grid.set(x, -7, 5, armor).set(x, -6, 5, armorLight)
      if (front) grid.set(x, -7, 6, black)
    }
    grid.box(-2, -5, 3, 2, -5, 3, armorLight)
    return grid
  }

  // Cauda fina listrada subindo em curva, tufo em chama na ponta.
  const tail = voxelLine(new VoxelGrid(), [0, 0, 0], [0, 1, -5], yellow, 0.8)
  voxelLine(tail, [0, 1, -5], [1, 4, -9], yellow, 0.8)
  voxelLine(tail, [1, 4, -9], [1, 8, -11], yellow, 0.7)
  for (const [x, y, z] of [[0, 1, -4], [1, 3, -7], [1, 6, -10]] as const) tail.set(x, y, z, flame)
  ellipsoid(tail, [1, 9.5, -11], [1.6, 2.4, 1.4], flame)
  voxelLine(tail, [1, 10, -11], [0, 13, -12], flameDark, 0.9)
  voxelLine(tail, [1, 10, -11], [3, 12, -11], flame, 0.8)

  return createVoxelWolfRig(
    0.075,
    ['#FFFFFF', '#FDE047', '#EA580C'],
    (body, add) => {
      const hGrid = add(body, [0, 7.6, -4.6], hips)
      const headGroup = add(hGrid, [0, 5.0, 10.4], head)
      const mane = named(new Group(), 'mane-plumes')
      headGroup.add(mane)
      // Juba em sol: lâminas pontudas radiando ao redor da cabeça,
      // amarelas com ponta laranja; as de baixo, mais longas no peito.
      const occupied = new Set(head.toCells().map(({ x, y, z }) => `${x},${y},${z}`))
      for (let i = 0; i < 14; i++) {
        const angle = (i / 14) * Math.PI * 2 + 0.18
        const dx = Math.cos(angle)
        const dy = Math.sin(angle)
        const lower = dy < -0.35
        const rootR = 3.3
        const midR = lower ? 6.8 : 6.3
        const tipR = (lower ? 10.0 : 9.2) + (i % 2 === 0 ? 0.9 : 0)
        const zRoot = -1.2
        const zTip = lower ? 0.6 : -2.6
        const plume = new VoxelGrid()
        const steps = 14
        for (let step = 0; step <= steps; step++) {
          const ratio = step / steps
          const r = rootR + (tipR - rootR) * ratio
          const cx = dx * r
          const cy = 1.2 + dy * r
          const cz = zRoot + (zTip - zRoot) * ratio
          const halfWidth = Math.max(0, Math.round(1.7 * (1 - ratio)))
          const color = ratio < 0.62 ? yellow : flame
          for (let w = -halfWidth; w <= halfWidth; w++) {
            plume.set(cx - dy * w, cy + dx * w, cz, color)
            if (ratio < 0.4) plume.set(cx - dy * w, cy + dx * w, cz - 1, color)
          }
        }
        plume.set(dx * (tipR + 1), 1.2 + dy * (tipR + 1), zTip, flameDark)
        for (const { x, y, z } of plume.toCells()) {
          const key = `${x},${y},${z}`
          if (occupied.has(key)) plume.clear(x, y, z)
          else occupied.add(key)
        }
        add(mane, [0, 0, 0], plume)
      }
      // Quatro fitas longas laranja listradas de marrom saindo do topo
      // da juba para cima e para trás, pontas afiadas.
      for (const side of [-1, 1]) {
        for (const lift of [0, 1]) {
          const ribbon = new VoxelGrid()
          const pts: ReadonlyArray<readonly [number, number, number]> = [
            [side * 2, 4, -2],
            [side * (5 + lift), 7 + lift * 2, -5],
            [side * (7 + lift * 2), 10 + lift * 2, -8],
            [side * (9 + lift * 2), 12 + lift * 3, -10],
          ]
          for (let seg = 0; seg < pts.length - 1; seg++) {
            const [ax, ay, az] = pts[seg]
            const [bx, by, bz] = pts[seg + 1]
            const steps = 14
            for (let t = 0; t <= steps; t++) {
              const band = Math.floor((seg * steps + t) / 3) % 2 === 0
              ellipsoid(
                ribbon,
                [ax + (bx - ax) * t / steps, ay + (by - ay) * t / steps, az + (bz - az) * t / steps],
                [0.85, 0.85, 0.85],
                band ? flame : brown
              )
            }
          }
          const tip = pts[pts.length - 1]
          ribbon.set(tip[0] + side, tip[1] + 1, tip[2] - 1, flameDark)
          add(mane, [0, 0, 0], ribbon)
        }
      }
      named(add(headGroup, [0, -0.25, 0.3], fangs), 'saber-fangs')
      const jaw = add(headGroup, [0, -0.7, 1.3], new VoxelGrid().box(-2, -1, 0, 2, 0, 5, cream))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -5.0, 3.8],
        front: [add(hGrid, [3.4, 0, 8.2], paw(true)), add(hGrid, [-3.4, 0, 8.2], paw(true))],
        rear: [add(hGrid, [2.9, 0, -2.8], paw(false)), add(hGrid, [-2.9, 0, -2.8], paw(false))],
        tail: add(hGrid, [0, 1.8, -4.2], tail),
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
  // Grade fina fiel à referência composta (arte oficial do Reference Book
  // + arte de Digimon Survive + artbook): anfíbio verde compacto de corpo
  // baixo, uma única crista dorsal laranja enorme em forma de vela com a
  // ponta afiada inclinada para a frente, listras azuis onduladas na
  // cabeça e no dorso, barriga e mandíbula brancas, olhos vermelhos,
  // boca larga com presinhas e uma única garra prateada gigante em cada
  // pata; nadadeira caudal verde pontuda atrás.
  const green = '#2FA84F'
  const greenDark = '#1E7F3E'
  const greenLight = '#5CC96B'
  const belly = '#EDF4EE'
  const blue = '#1D5FA8'
  const blueDark = '#14457E'
  const orange = '#F96A1B'
  const orangeLight = '#FF8F2E'
  const orangeDark = '#D64A10'
  const silver = '#E9EFF4'
  const silverDark = '#98A6B4'
  const black = '#1C2420'

  // Corpo baixo e largo, peito cheio à frente, barriga branca embaixo.
  const hips = ellipsoid(new VoxelGrid(), [0, 0, 0.6], [5.2, 4.2, 7.0], green)
  ellipsoid(hips, [0, 0.5, 5.0], [5.0, 4.4, 3.8], green)
  ellipsoid(hips, [0, 2.6, -2.6], [4.5, 2.6, 4.8], greenLight)
  ellipsoid(hips, [0, -2.7, 2.4], [4.1, 2.3, 5.8], belly)
  ellipsoid(hips, [0, -1.8, 6.2], [3.9, 2.6, 2.6], belly)
  for (const side of [-1, 1]) {
    // Listras azuis onduladas nas laterais do dorso.
    voxelLine(hips, [side * 4, 3, 3], [side * 5, 2, 0], blue)
    voxelLine(hips, [side * 5, 2, 0], [side * 4, 3, -3], blueDark)
    voxelLine(hips, [side * 4, 1, 2], [side * 5, 0, -1], blue)
    voxelLine(hips, [side * 5, 0, -1], [side * 4, 1, -4], blueDark)
    // Ombro/coxa marcados em verde escuro.
    ellipsoid(hips, [side * 4.4, -1.6, 4.6], [1.9, 2.8, 2.6], greenDark)
    ellipsoid(hips, [side * 4.5, -1.4, -3.6], [2.0, 3.0, 2.9], greenDark)
  }

  // Crista dorsal: vela única laranja, borda frontal íngreme subindo até
  // a ponta afiada e borda traseira descendo em curva até o dorso.
  const crest = new VoxelGrid()
  const crestTop: Record<number, number> = {
    6: 8, 5: 11, 4: 13, 3: 14, 2: 14, 1: 13, 0: 12, '-1': 11,
    '-2': 10, '-3': 9, '-4': 8, '-5': 6, '-6': 5, '-7': 4,
  }
  for (let z = -7; z <= 6; z++) {
    const top = crestTop[z]
    for (let y = 2; y <= top; y++) {
      const shade = y > top - 3 ? orangeLight : y < 5 ? orangeDark : orange
      crest.set(0, y, z, z === -7 || (z % 3 === 0 && y > top - 5) ? orangeDark : shade)
      if (y < top - 1) {
        crest.set(-1, y, z, orangeDark)
        crest.set(1, y, z, orangeDark)
      }
    }
  }
  crest.set(0, 15, 3, orangeLight)

  // Cabeça fundida ao corpo: focinho achatado, mandíbula branca, boca
  // larga com presinhas para baixo e olhos vermelhos grandes.
  const head = ellipsoid(new VoxelGrid(), [0, 0.7, 0], [4.9, 3.9, 4.2], green)
  ellipsoid(head, [0, 2.2, -0.6], [4.2, 2.4, 3.6], greenLight)
  ellipsoid(head, [0, -0.4, 3.4], [4.2, 2.5, 2.9], green)
  ellipsoid(head, [0, -2.3, 3.1], [3.9, 1.8, 3.1], belly)
  head.box(-3, -1, 6, 3, -1, 6, '#14532D')
  for (const x of [-2, 2]) head.set(x, -2, 6, '#C7D2D8')
  head.set(-1, 0, 6, greenDark).set(1, 0, 6, greenDark)
  for (const side of [-1, 1]) {
    // Olho vermelho com contorno preto, pupila e brilho.
    head.box(side * 5, 3, 2, side * 5, 3, 3, black)
      .box(side * 5, 1, 2, side * 5, 2, 3, '#D92B20')
      .set(side * 5, 2, 3, black)
    // Sobrancelha e listras azuis onduladas do topo da cabeça.
    voxelLine(head, [side * 2, 4, 4], [side * 4, 4, 3], greenDark)
    voxelLine(head, [side * 3, 4, 2], [side * 4, 4, -1], blue)
    voxelLine(head, [side * 4, 4, -1], [side * 3, 4, -3], blueDark)
    voxelLine(head, [side * 4, 3, 1], [side * 5, 2, -2], blue)
    // Bochecha marcada.
    voxelLine(head, [side * 5, 0, 3], [side * 5, -1, 1], greenDark)
  }

  // Patas curtas e abertas, cada uma com uma única garra prateada
  // gigante apontando para a frente.
  const foot = (rear: boolean) => {
    const grid = ellipsoid(new VoxelGrid(), [0, -2.4, 0], [rear ? 2.5 : 2.2, 3.3, 2.6], green)
    ellipsoid(grid, [0, -4.9, 1.3], [2.1, 1.5, 2.7], greenDark)
    grid.box(-1, -6, 3, 1, -5, 3, silver)
      .box(0, -6, 4, 0, -5, 5, silver)
      .set(0, -6, 6, silverDark)
      .set(0, -6, 7, silverDark)
      .set(0, -5, 3, '#FFFFFF')
    return grid
  }

  // Nadadeira caudal verde pontuda, erguida atrás do corpo.
  const tail = new VoxelGrid()
  for (let z = 0; z >= -3; z--) {
    const top = 1 + Math.round(3 * Math.sin(((-z + 1) / 5) * Math.PI * 0.62))
    tail.box(0, 0, z, 0, top, z, z < -2 ? greenDark : green)
    tail.set(0, top, z, greenLight)
  }
  voxelLine(tail, [0, 2, -1], [0, 4, -3], blue)

  return createVoxelWolfRig(
    0.08,
    ['#FFFFFF', '#FEF08A', '#38BDF8'],
    (body, add) => {
      const hGrid = add(body, [0, 6.5, -3.6], hips)
      named(add(hGrid, [0, 0, 0], crest), 'dorsal-crest')
      const headGroup = add(hGrid, [0, 2.3, 7.8], head)
      const jaw = add(headGroup, [0, -1.6, 1.4], new VoxelGrid().box(-2, -1, 0, 2, 0, 4, belly))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -4.2, 4.2],
        front: [add(hGrid, [4.3, 0, 5.4], foot(false)), add(hGrid, [-4.3, 0, 5.4], foot(false))],
        rear: [add(hGrid, [4.5, 0, -3.6], foot(true)), add(hGrid, [-4.5, 0, -3.6], foot(true))],
        tail: add(hGrid, [0, 0.8, -6.4], tail),
      }
    },
    {
      grid: new VoxelGrid().box(-2, -1, -1, 2, 1, 2, '#38BDF8').box(-3, 0, 0, 3, 0, 0, '#FEF08A'),
      anchor: [0, 5.6, 16.4],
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
