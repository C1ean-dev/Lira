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
  // Grade fina (voxel 0,038, propScale 2): molusco rosa emergindo da
  // concha espiral gigante azul-acinzentada da referência composta
  // (artbook Digital Monster + arte oficial + carta BT7-020) — voltas
  // empilhadas com sulcos, espinhos curvos enormes, cracas laranja,
  // cabelo de algas verde-amarelado em tentáculos, focinho longo com
  // olho azul grande, bocão de presas, manchas ciano e mãos/pés chatos
  // de três dedos.
  const size = 0.038
  const pink = '#E85D7E'
  const pinkLight = '#F2829B'
  const pinkDark = '#C24363'
  const shellBlue = '#6E93A8'
  const shellLight = '#93B4C4'
  const shellDark = '#4A6B80'
  const shellDeep = '#35505F'
  const barnacle = '#E8933C'
  const seaweed = '#A8B83E'
  const seaweedLight = '#C4D45E'
  const seaweedDark = '#7E8F2C'
  const cyan = '#2FB9C9'
  const mouthDark = '#6E1428'
  const tongue = '#C93A4E'
  const tooth = '#FFF6E8'
  const black = '#241820'

  // Espinho cônico: esferas decrescentes ao longo da direção.
  const spike = (
    grid: VoxelGrid,
    base: readonly [number, number, number],
    dir: readonly [number, number, number],
    length: number,
    radius: number,
    color: string,
    tipColor = color
  ) => {
    const steps = Math.max(2, Math.round(length * 1.6))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const r = Math.max(0.35, radius * (1 - t * 0.82))
      ellipsoid(
        grid,
        [base[0] + dir[0] * length * t, base[1] + dir[1] * length * t, base[2] + dir[2] * length * t],
        [r, r, r],
        t > 0.72 ? tipColor : color
      )
    }
  }
  // Sulco em anel ao redor de uma volta da concha.
  const groove = (grid: VoxelGrid, cy: number, cz: number, rx: number, rz: number, color: string) => {
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2
      grid.set(Math.cos(a) * rx, cy + Math.sin(a * 2) * 0.4, cz + Math.sin(a) * rz, color)
      grid.set(Math.cos(a) * rx, cy - 1 + Math.sin(a * 2) * 0.4, cz + Math.sin(a) * rz, color)
    }
  }
  const spot = (grid: VoxelGrid, x: number, y: number, z: number, r = 1.5) => {
    ellipsoid(grid, [x, y, z], [r * 0.6, r * 0.9, r * 0.9], cyan)
  }

  // Corpo rosa saindo da boca da concha: peito erguido e barriga mole.
  const hips = ellipsoid(new VoxelGrid(), [0, 0, 3], [8.6, 10, 13], pink)
  ellipsoid(hips, [0, 3.5, 12.5], [7.6, 8.6, 7], pinkLight)
  ellipsoid(hips, [0, -4, 10], [6.8, 6.4, 8], pink)
  for (const side of [-1, 1]) {
    ellipsoid(hips, [side * 7.6, -1, 6], [2.6, 7.5, 9], pinkDark)
    spot(hips, side * 8.4, 4, 11, 1.7)
    spot(hips, side * 8.8, -3, 5, 1.3)
    spot(hips, side * 7.8, 7.5, 14, 1.1)
  }
  // Dobras da pele no peito.
  voxelLine(hips, [-4.5, 6, 18.6], [0, 4.6, 19.4], pinkDark, 0.55)
  voxelLine(hips, [4.5, 6, 18.6], [0, 4.6, 19.4], pinkDark, 0.55)
  voxelLine(hips, [-4, 0.5, 18.8], [0, -0.8, 19.6], pinkDark, 0.55)
  voxelLine(hips, [4, 0.5, 18.8], [0, -0.8, 19.6], pinkDark, 0.55)

  // Concha espiral: voltas empilhadas subindo e recuando, com sulcos,
  // espinhos curvos, cracas laranja e abertura escura na frente.
  const shell = new VoxelGrid()
  ellipsoid(shell, [0, 7, -3], [15.5, 13, 12.5], shellBlue)
  ellipsoid(shell, [0, 17.5, -7], [13, 10.5, 10.2], shellBlue)
  ellipsoid(shell, [0, 26.5, -10], [9.6, 8.6, 7.6], shellLight)
  ellipsoid(shell, [0, 33, -12.5], [6.2, 6.4, 4.8], shellBlue)
  // Sombreamento inferior e dorso.
  ellipsoid(shell, [0, -1, -6], [12, 6.5, 11], shellDark)
  ellipsoid(shell, [0, 12, -13.5], [10.5, 11, 4.5], shellDark)
  ellipsoid(shell, [0, 24, -16], [7, 8, 3.6], shellDark)
  // Brilho nas voltas superiores.
  ellipsoid(shell, [-4, 30, -8], [4.5, 4, 4.5], shellLight)
  ellipsoid(shell, [-6, 20, -3], [5, 4.5, 5], shellLight)
  // Sulcos entre as voltas da espiral.
  groove(shell, 13.5, -5, 14.4, 11.6, shellDeep)
  groove(shell, 22.5, -8.5, 12, 9.4, shellDeep)
  groove(shell, 30, -11.5, 8.8, 6.8, shellDeep)
  groove(shell, 4, -2, 15.2, 12.2, shellDark)
  // Abertura da concha (borda escura de onde o corpo emerge).
  ellipsoid(shell, [0, 1, 7.5], [9.6, 9, 4.2], shellDeep)
  ellipsoid(shell, [0, 1, 9.5], [8.4, 7.8, 3.4], '#2A3F4C')
  // Espinhos enormes das voltas, apontando para fora/cima/trás.
  const spikes: ReadonlyArray<readonly [number, number, number, number, number, number, number, number]> = [
    // [x, y, z, dx, dy, dz, comprimento, raio]
    [0, 37, -13, 0.15, 1, -0.35, 9, 2.6],
    [-4, 34, -12, -0.55, 0.9, -0.3, 8, 2.3],
    [4, 34, -12, 0.55, 0.9, -0.3, 8, 2.3],
    [-7.5, 29, -10, -0.85, 0.62, -0.25, 8.5, 2.5],
    [7.5, 29, -10, 0.85, 0.62, -0.25, 8.5, 2.5],
    [0, 31, -16, 0, 0.75, -0.8, 8, 2.4],
    [-10, 21, -8, -1, 0.42, -0.3, 9.5, 2.9],
    [10, 21, -8, 1, 0.42, -0.3, 9.5, 2.9],
    [-8, 24, -14, -0.7, 0.5, -0.75, 8.5, 2.6],
    [8, 24, -14, 0.7, 0.5, -0.75, 8.5, 2.6],
    [0, 22, -17, 0, 0.55, -0.95, 9, 2.8],
    [-12.5, 11, -5, -1, 0.25, -0.35, 10, 3.2],
    [12.5, 11, -5, 1, 0.25, -0.35, 10, 3.2],
    [-11, 14, -12, -0.8, 0.35, -0.8, 9, 2.9],
    [11, 14, -12, 0.8, 0.35, -0.8, 9, 2.9],
    [0, 13, -15.5, 0, 0.4, -1, 10, 3.1],
    [-12, 2, -8, -0.95, -0.05, -0.55, 9, 3],
    [12, 2, -8, 0.95, -0.05, -0.55, 9, 3],
    [0, 3, -15, 0, 0.05, -1, 11, 3.4],
    [-7, -3, -12, -0.6, -0.35, -0.85, 8, 2.7],
    [7, -3, -12, 0.6, -0.35, -0.85, 8, 2.7],
    [-9, 17, 1.5, -0.9, 0.55, 0.35, 7, 2.2],
    [9, 17, 1.5, 0.9, 0.55, 0.35, 7, 2.2],
  ]
  for (const [x, y, z, dx, dy, dz, len, r] of spikes) {
    spike(shell, [x, y, z], [dx, dy, dz], len, r, shellBlue, shellLight)
  }
  // Cracas laranja nas laterais das voltas.
  for (const side of [-1, 1]) {
    for (const [y, z, x] of [[19, -1, 12.4], [9.5, 2.5, 14.4], [27.5, -6, 9.2]] as const) {
      ellipsoid(shell, [side * x, y, z], [1.1, 1.9, 1.9], barnacle)
      shell.set(side * (x + 1), y, z, '#9C5A1E')
    }
    // Rachaduras finas na concha.
    voxelLine(shell, [side * 14.6, 15, 3], [side * 15, 11, 5.5], shellDeep, 0.45)
    voxelLine(shell, [side * 12.6, 24, -2], [side * 13, 20.5, 0.5], shellDeep, 0.45)
  }

  // Cabeça: focinho longo, olho azul grande, bocão de presas e o
  // cabelo de algas em tentáculos verde-amarelados.
  const head = ellipsoid(new VoxelGrid(), [0, 3, 0], [6.8, 6.4, 7.2], pink)
  ellipsoid(head, [0, 1.2, 7.5], [5.3, 4.4, 7.2], pinkLight)
  ellipsoid(head, [0, 3.4, 11.5], [4.4, 3, 4], pink)
  ellipsoid(head, [0, 6.8, 3], [5.6, 3.2, 5.6], pink)
  for (const side of [-1, 1]) {
    // Narina no topo do focinho.
    head.set(side * 2.2, 6.2, 13.4, pinkDark).set(side * 2.2, 6.8, 12.6, pinkDark)
    // Olho azul enorme na lateral, com pupila e brilho.
    ellipsoid(head, [side * 6.1, 4.2, 4.6], [1.5, 3.4, 2.9], '#35B6E8')
    ellipsoid(head, [side * 7, 4.2, 5.2], [0.9, 2.1, 1.7], '#123A6E')
    head.set(side * 7.6, 5.6, 6.2, '#FFFFFF').set(side * 7.6, 5, 6.6, '#FFFFFF')
    // Sobrancelha rosa escura sobre o olho.
    voxelLine(head, [side * 6.4, 8, 2], [side * 6.6, 7.6, 7], pinkDark, 0.8)
    spot(head, side * 5.8, -1.5, 9.5, 1.1)
  }
  // Cavidade da boca e presas superiores pendendo sobre a mandíbula.
  ellipsoid(head, [0, -3.4, 7.5], [4.7, 3, 6.6], mouthDark)
  ellipsoid(head, [0, -4.6, 8.5], [3.1, 1.7, 4.6], tongue)
  for (const x of [-4.2, -2.4, -0.8, 0.8, 2.4, 4.2]) {
    const fang = Math.abs(x) > 3.5
    spike(head, [x, -2.6, 13.2 - Math.abs(x) * 0.55], [x * 0.04, -1, 0.12], fang ? 4.4 : 2.7, fang ? 0.85 : 0.62, tooth)
  }
  for (const side of [-1, 1]) {
    for (const z of [11, 8.5, 6]) {
      spike(head, [side * 4.9, -2.8, z], [side * 0.14, -1, 0], 3, 0.62, tooth)
    }
  }
  // Tentáculos de alga: fios curvos saindo do topo da cabeça.
  const strands: ReadonlyArray<readonly [number, number, number, number]> = [
    // [x inicial, z inicial, inclinação x, comprimento]
    [-4.5, 1, -5.5, 11], [-3.2, 3.5, -4, 13], [-1.6, 5, -2.2, 12],
    [0, 5.5, -0.4, 14], [1.6, 5, 1.8, 12.5], [3.2, 3.5, 4.2, 13],
    [4.5, 1, 5.8, 11], [-4, -2.5, -6.4, 10], [-2, -3.5, -3.4, 11.5],
    [0.4, -4, 0.6, 12], [2.4, -3.5, 3.8, 11], [4.2, -2, 6.6, 9.5],
    [-5.4, 4, -7.4, 8.5], [5.4, 4, 7.6, 8.5],
  ]
  strands.forEach(([x0, z0, lean, len], index) => {
    const color = index % 3 === 0 ? seaweedLight : index % 3 === 1 ? seaweed : seaweedDark
    const mid: [number, number, number] = [x0 + lean * 0.45, 8.6 + len * 0.52, z0 - 1.2]
    const tip: [number, number, number] = [x0 + lean, 8.6 + len * 0.86, z0 - 2.6]
    voxelLine(head, [x0, 8.4, z0], mid, color, 0.8)
    voxelLine(head, mid, tip, color, 0.6)
    voxelLine(head, tip, [tip[0] + lean * 0.3, tip[1] - 2.6, tip[2] - 0.8], color, 0.45)
  })

  // Mandíbula com dentes inferiores e língua (acompanha o comer).
  const jawGrid = ellipsoid(new VoxelGrid(), [0, -1.6, 6], [4.9, 2.7, 7.2], pinkDark)
  ellipsoid(jawGrid, [0, -2.6, 10.5], [4, 2, 3.6], pink)
  ellipsoid(jawGrid, [0, 0.2, 7], [3.1, 1.3, 4.8], tongue)
  for (const x of [-3.6, -1.8, 0, 1.8, 3.6]) {
    spike(jawGrid, [x, -0.4, 12.4 - Math.abs(x) * 0.5], [x * 0.03, 1, 0.1], 3, 0.75, tooth)
  }
  for (const side of [-1, 1]) {
    for (const z of [10, 7.5, 5]) {
      spike(jawGrid, [side * 4.4, -0.6, z], [side * 0.12, 1, 0], 2.8, 0.7, tooth)
    }
  }

  // Braços longos até o chão, mãos chatas de três dedos e manchas ciano.
  const frontLeg = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [0, -7.5, 0], [3.9, 9.5, 4.4], pink)
    ellipsoid(grid, [side * 1.2, -3, 2.6], [3, 6.5, 2.6], pinkLight)
    ellipsoid(grid, [0, -16.6, 4.2], [5.4, 2.1, 6.6], pink)
    for (const toe of [-3.7, 0, 3.7]) {
      ellipsoid(grid, [toe, -17.4, 10.6], [1.85, 1.5, 3.6], pinkLight)
      grid.set(toe, -16.4, 13.8, pinkDark)
    }
    spot(grid, side * 3.8, -6, 2.4, 1.6)
    spot(grid, side * 3.4, -12, 3.4, 1.25)
    spot(grid, side * 2.6, -15.4, 7.5, 1.05)
    return grid
  }
  // Pernas traseiras curtas sob a concha, pés de três dedos.
  const rearLeg = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [0, -5.5, 0], [4.6, 8, 5.8], pink)
    ellipsoid(grid, [0, -14.8, 3.2], [5.2, 2.1, 6.2], pink)
    for (const toe of [-3.6, 0, 3.6]) {
      ellipsoid(grid, [toe, -15.6, 9.2], [1.8, 1.5, 3.4], pinkLight)
    }
    spot(grid, side * 4.4, -7, 2.6, 1.4)
    spot(grid, side * 3.8, -12.5, 4.6, 1.1)
    return grid
  }
  // Rabinho mole sob a traseira da concha.
  const tail = ellipsoid(new VoxelGrid(), [0, -2, -3.5], [3.4, 3.2, 5], pinkDark)
  ellipsoid(tail, [0, -4.5, -7.5], [2.4, 2.2, 3.4], pink)

  // Hydro Pump: jato de água com núcleo branco e gotas ao redor.
  const hydroPump = new VoxelGrid()
  ellipsoid(hydroPump, [0, 0, 0], [4.2, 4.2, 5.2], '#1E9BD8')
  ellipsoid(hydroPump, [0, 0.4, 2.6], [2.9, 2.9, 3.4], '#6FD3F2')
  ellipsoid(hydroPump, [0, 0.6, 5.2], [1.7, 1.7, 2.2], '#EAFBFF')
  for (const [x, y] of [[-5, 2.5], [5, 2], [-4, -3.5], [4.4, -3], [0, 6], [-2.5, 5.4], [3, 5]] as const) {
    ellipsoid(hydroPump, [x, y, -1.5], [1.05, 1.05, 1.6], '#6FD3F2')
  }

  return createVoxelWolfRig(
    size,
    ['#FFFFFF', '#6FD3F2', '#1E9BD8'],
    (body, add) => {
      const hGrid = add(body, [0, 20, -2], hips)
      named(add(hGrid, [0, 1, -7], shell), 'spiral-shell')
      const headGroup = add(hGrid, [0, 11, 17], head)
      const jaw = add(headGroup, [0, -5.4, 1], jawGrid)
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -17, 16],
        mouth: [0, -6, 16],
        guard: [0, 34, 30],
        front: [add(hGrid, [7.6, -1, 12.5], frontLeg(1)), add(hGrid, [-7.6, -1, 12.5], frontLeg(-1))],
        rear: [add(hGrid, [8.6, -3, -9], rearLeg(1)), add(hGrid, [-8.6, -3, -9], rearLeg(-1))],
        tail: add(hGrid, [0, -6, -13], tail),
      }
    },
    { grid: hydroPump, anchor: [0, 34, 34], travel: 0.66 },
    { propScale: 2 }
  )
}
