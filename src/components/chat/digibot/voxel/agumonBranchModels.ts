import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedRig } from './voxelBipedRig'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, voxelLine } from './voxelSculpt'

export function createNumemonVoxelRig() {
  // Grade fina (voxel 0,038): lesma verde-limão de saia ondulada, manchas
  // roxas nas costas, olhos enormes em hastes finas e bocão escancarado
  // com fileira de dentes e língua rosa pendurada (Reference Book/settei).
  const lime = '#8ED31F'
  const light = '#B7E63C'
  const pale = '#D2F06A'
  const shade = '#5FA813'
  const spot = '#6C4FA3'
  const spotBlue = '#4E6FB8'
  const mouthDark = '#4A0E1E'
  const gum = '#C22E5C'
  const tongue = '#F04E8C'
  const tongueLight = '#FF7FB0'
  const tongueDeep = '#C2185B'
  const tooth = '#FFFFFF'
  const eyeWhite = '#FFFDF4'
  const iris = '#D21F2E'
  const pupil = '#1A0508'

  const body = new VoxelGrid()
  // Saia/base de lesma larga e achatada, monte que afunila para o topo
  // e dorso inclinado terminando em ponta de cauda atrás.
  ellipsoid(body, [0, 4.5, -1], [19, 4.5, 15.5], lime)
  ellipsoid(body, [0, 10.5, -2], [16, 10.5, 13.5], lime)
  ellipsoid(body, [0, 18, -2], [14.5, 9, 12], lime)
  ellipsoid(body, [0, 24, -2], [11.5, 6.5, 9.5], light)
  ellipsoid(body, [0, 6, -12], [11.5, 6.5, 7.5], lime)
  ellipsoid(body, [0, 3.5, -17], [6.5, 3.5, 5.5], shade)
  // Lobos ondulados da barra da saia (gosma escorrendo).
  for (const [x, z, r] of [
    [-15, 7, 5], [-9, 11.5, 5.5], [-2, 13, 5], [5, 12.5, 5.5],
    [12, 10, 5], [16.5, 3, 4.5], [-17, 0, 4.5], [14, -8, 5], [-14, -8, 5],
  ] as const) {
    ellipsoid(body, [x, 2.6, z], [r, 2.6, r * 0.85], x % 2 ? lime : light)
  }
  // Brilho úmido no topo e sombra na base.
  ellipsoid(body, [-4, 26, 2], [5.5, 3.5, 5], pale)
  ellipsoid(body, [0, 1.7, -1], [18, 1.7, 14.5], shade)
  // Bracinhos quase retraídos nas laterais, como no settei.
  for (const side of [-1, 1]) {
    ellipsoid(body, [side * 15, 8, 1], [2.8, 4.2, 3.2], light)
    ellipsoid(body, [side * 16.5, 4.5, 2.5], [2.1, 2.4, 2.5], lime)
  }
  // Manchas roxas/azuis pintadas na superfície: topo entre as hastes,
  // flancos e costas (só células de superfície, sem virar caroço).
  const occupied = new Set(body.toCells().map((c) => `${c.x},${c.y},${c.z}`))
  const spots: Array<readonly [number, number, number, number, number, number, string]> = [
    [0, 28.5, -3, 3.8, 2.6, 4, spot],
    [-13.5, 12, -3, 3.5, 5, 6, spotBlue],
    [13.5, 9, -5, 3.5, 4.5, 5.5, spot],
    [-7, 19, -10.5, 4.5, 4, 3.5, spot],
    [7.5, 15, -11.5, 4, 4.5, 3.5, spotBlue],
    [0, 9, -16, 5, 4, 3.5, spot],
  ]
  for (const cell of body.toCells()) {
    const surface = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, -1]]
      .some(([dx, dy, dz]) => !occupied.has(`${cell.x + dx},${cell.y + dy},${cell.z + dz}`))
    if (!surface) continue
    for (const [cx, cy, cz, rx, ry, rz, color] of spots) {
      if (((cell.x - cx) / rx) ** 2 + ((cell.y - cy) / ry) ** 2 +
        ((cell.z - cz) / rz) ** 2 <= 1) {
        body.set(cell.x, cell.y, cell.z, color)
      }
    }
  }

  // Bocão escancarado: escava a frente do monte (cantos arredondados),
  // forra o interior de vermelho escuro, gengiva rosa e dentes grandes
  // separados em cima.
  for (let x = -9; x <= 9; x++) {
    for (let y = 7; y <= 19; y++) {
      if ((x / 9.5) ** 4 + ((y - 13) / 6.8) ** 4 > 1) continue
      for (let z = 3; z <= 15; z++) body.clear(x, y, z)
    }
  }
  body.box(-8, 8, 1, 8, 18, 3, mouthDark)
  body.box(-9, 8, 3, -9, 18, 8, mouthDark).box(9, 8, 3, 9, 18, 8, mouthDark)
  body.box(-8, 19, 3, 8, 19, 8, gum)
  body.box(-8, 7, 3, 8, 7, 9, shade)
  for (const cx of [-7.2, -4.3, -1.45, 1.45, 4.3, 7.2]) {
    const bottom = Math.abs(cx) < 5 ? 14.6 : 15.6
    ellipsoid(body, [cx, (19 + bottom) / 2, 8], [0.9, (19 - bottom) / 2 + 0.6, 1.9], tooth)
    body.box(cx - 0.4, bottom + 1, 7, cx + 0.4, 19, 9, tooth)
  }

  // Mandíbula: dentes de baixo menores e a língua enorme rosa pendurada
  // para fora e para o lado, com sulco central e ponta afunilando.
  const jaw = new VoxelGrid()
  ellipsoid(jaw, [0, -4, 2], [8.5, 2.6, 4.5], shade)
  for (const cx of [-6, -3, 0, 3, 6]) {
    if (cx === 0) continue
    ellipsoid(jaw, [cx, 1.2, 3], [0.9, 2.3, 1.8], tooth)
  }
  ellipsoid(jaw, [0, -0.5, 4], [5.6, 2.1, 4.2], tongueDeep)
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    ellipsoid(jaw, [t * 2.6, -1.2 - t * 4.6, 5.5 + t * 8],
      [5.3 - t * 2.2, 1.95 - t * 0.5, 3.6], t > 0.75 ? tongueLight : tongue)
  }
  ellipsoid(jaw, [3, -6.1, 15], [1.9, 1.1, 2.4], tongue)
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    jaw.set(0.8 + t * 2.2, -0.6 - t * 5.4, 6 + t * 8.6, tongueDeep)
  }
  ellipsoid(jaw, [-2.5, -1.4, 8], [1.8, 0.9, 2.6], tongueLight)

  // Hastes finas enrugadas com globos oculares enormes: branco com
  // veinhas, íris vermelha pequena e pupila negra.
  const stalkEye = (side: 1 | -1) => {
    const grid = new VoxelGrid()
    const bx = -side * 3.4
    ellipsoid(grid, [bx, -5, 1], [2.8, 3, 2.8], shade)
    for (let y = -6; y <= 13; y++) {
      const lean = Math.sin((y + 6) / 19 * Math.PI) * side * 0.8
      ellipsoid(grid, [bx + lean, y, 1], [1.25, 1.5, 1.25],
        y % 4 === 0 ? shade : lime)
    }
    const cy = 17.5
    ellipsoid(grid, [bx, cy, 1], [5.7, 5.7, 5.7], eyeWhite)
    ellipsoid(grid, [bx, cy + 2.2, 3.2], [4.2, 3.5, 3.6], '#FFFFFF')
    // Íris e pupila na frente do globo, olhar levemente para dentro.
    const ix = bx - side * 0.8
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      grid.set(ix + dx, cy + 0.6 + dy, Math.abs(dx) + Math.abs(dy) === 2 ? 6.4 : 7, iris)
    }
    grid.set(ix, cy + 0.6, 7.8, pupil)
    grid.set(ix - 1, cy + 1.6, 7.4, '#FFFFFF')
    // Veinhas rosadas na esclera.
    for (const [dx, dy] of [[-4.4, 2.2], [4.6, -2]] as const) {
      voxelLine(grid, [bx + dx, cy + dy, 4.2], [ix + dx * 0.45, cy + dy * 0.5, 5.9], '#EFC3C8', 0.18)
    }
    return grid
  }

  return createRoundVoxelRig({
    body,
    jaw,
    ears: stalkEye,
    earName: 'eye-stalk',
    voxelSize: 0.038,
    groundLift: -0.0435,
    bubbleColors: ['#FFD3E8', '#F27FB4', '#B04A7E'],
    bubbleTravel: 8,
  })
}

function heartGrid() {
  const grid = new VoxelGrid()
  // Coração do Lovely Attack: dois lóbulos redondos e ponta afunilando.
  ellipsoid(grid, [-3.2, 3, 0], [3.6, 3.4, 2.4], '#FF7FA8')
  ellipsoid(grid, [3.2, 3, 0], [3.6, 3.4, 2.4], '#FF7FA8')
  for (let y = 3; y >= -6; y--) {
    const width = 6.4 - (3 - y) * 0.72
    ellipsoid(grid, [0, y, 0], [width, 1.15, 2.4 - (3 - y) * 0.14],
      y < -2 ? '#F04E84' : '#FF8FB4')
  }
  ellipsoid(grid, [-3.4, 4.2, 1.8], [1.7, 1.3, 1], '#FFD9E6')
  grid.set(2.6, 4.6, 2.2, '#FFC2D6').set(0, -6.6, 0, '#D93A72')
  return grid
}

export function createMonzaemonVoxelRig() {
  const size = 0.038
  const fur = '#F5B81E'
  const light = '#FFCE3D'
  const shade = '#D98E0B'
  const deep = '#B96F06'
  const cream = '#FFF6E8'
  const creamShade = '#E9DCC2'
  const ink = '#2B2118'
  const red = '#D9261C'
  const pad = '#CFC8B8'
  const metal = '#C9CDD4'
  const voidBlue = '#123B7A'
  const voidDeep = '#0A2350'
  return createVoxelBipedRig((body, add) => {
    // Tronco de pelúcia: barrigão redondo, peito e quadril largos.
    const torsoGrid = new VoxelGrid()
    ellipsoid(torsoGrid, [0, 11, 0], [13, 13, 10], fur)
    ellipsoid(torsoGrid, [0, 20, 0], [11.5, 9.5, 9.5], fur)
    ellipsoid(torsoGrid, [0, 3, 0], [12, 7.5, 9.5], shade)
    ellipsoid(torsoGrid, [0, 24, 1], [9, 6, 8], light)
    // Barriga branca oval com costura tracejada em volta.
    ellipsoid(torsoGrid, [0, 11, 5.5], [8.5, 11, 6], cream)
    ellipsoid(torsoGrid, [0, 12.5, 7], [6.8, 9, 5], '#FFFBF2')
    for (let i = 0; i < 44; i++) {
      if (i % 2) continue
      const a = i / 44 * Math.PI * 2
      const x = Math.cos(a) * 8.7
      const y = 11 + Math.sin(a) * 11.2
      const z = 5.5 + 6 * Math.sqrt(Math.max(0,
        1 - (x / 8.5) ** 2 - ((y - 11) / 11) ** 2)) + 0.4
      torsoGrid.set(x, y, z, shade)
    }
    // Costas: zíper entreaberto em losango, vazio azul com olhos brilhando.
    ellipsoid(torsoGrid, [0, 16, -8], [4.6, 8.6, 3.2], voidDeep)
    ellipsoid(torsoGrid, [0, 16.5, -9.2], [3.4, 6.8, 2.4], voidBlue)
    for (const side of [-1, 1]) {
      voxelLine(torsoGrid, [0, 25, -8.6], [side * 5, 16, -9.6], metal, 0.72)
      voxelLine(torsoGrid, [side * 5, 16, -9.6], [0, 7.2, -9.4], metal, 0.72)
      // Olhos brilhantes de quem está dentro da fantasia.
      torsoGrid.set(side * 1.9, 17.6, -11.4, '#FFFFFF')
        .set(side * 1.9, 16.9, -11.4, '#BFE8FF')
        .set(side * 2.6, 17.2, -11.2, '#7FC4F0')
        .set(side * 1.2, 17.2, -11.2, '#7FC4F0')
    }
    // Zíper fechado abaixo do losango, com o puxador pendurado.
    voxelLine(torsoGrid, [0, 7.2, -9.6], [0, 0.5, -9.2], metal, 0.62)
    torsoGrid.box(-1, 3.4, -10.6, 1, 5.6, -10.2, metal)
      .set(0, 4.4, -10.9, '#8A8F99')
    const torso = add(body, [0, 12, 0], torsoGrid)

    // Cabeça redonda: focinho branco, nariz preto, boca caída, olhos
    // vermelhos fechados e orelhas redondas de miolo branco.
    const skull = new VoxelGrid()
    ellipsoid(skull, [0, 6, 0], [10.5, 9, 9], fur)
    ellipsoid(skull, [0, 9, 1.5], [9, 6.5, 8], light)
    ellipsoid(skull, [-6.5, 2.5, 4], [4.5, 4.5, 5], light)
    ellipsoid(skull, [6.5, 2.5, 4], [4.5, 4.5, 5], light)
    ellipsoid(skull, [0, 2.5, 7], [5.6, 4.1, 4.6], cream)
    ellipsoid(skull, [0, 3.4, 8.6], [4.2, 3, 3.2], '#FFFBF2')
    ellipsoid(skull, [0, 5.2, 10.6], [1.9, 1.4, 1.5], ink)
    skull.set(-0.9, 5.9, 11.9, '#6B5A4E')
    voxelLine(skull, [0, 3.8, 11.6], [0, 2.2, 11.7], ink, 0.34)
    for (const side of [-1, 1]) {
      // Boca caída (frown) saindo do centro do focinho.
      voxelLine(skull, [0, 2.2, 11.7], [side * 1.9, 1.2, 11.3], ink, 0.34)
      voxelLine(skull, [side * 1.9, 1.2, 11.3], [side * 3.2, 0.5, 10.5], ink, 0.34)
      // Olho vermelho fechado e inclinado, com linha escura por cima.
      voxelLine(skull, [side * 3, 10.4, 8.2], [side * 7.2, 9.2, 6.8], ink, 0.66)
      voxelLine(skull, [side * 3.1, 9.5, 8.5], [side * 7.1, 8.3, 7.1], red, 0.8)
      // Orelha redonda com miolo branco.
      ellipsoid(skull, [side * 8, 13.5, -1], [4.1, 4.1, 2.7], shade)
      ellipsoid(skull, [side * 8, 13.8, 0.4], [3.6, 3.6, 2.2], fur)
      ellipsoid(skull, [side * 8, 13.8, 1.9], [2.3, 2.3, 1.1], cream)
    }
    const head = add(torso, [0, 27, 1], skull)
    const jaw = add(head, [0, -1, 3], (() => {
      const grid = new VoxelGrid()
      ellipsoid(grid, [0, -1, 3.5], [4.6, 2.1, 4.2], creamShade)
      ellipsoid(grid, [0, -1.6, 5], [3.4, 1.5, 3], cream)
      return grid
    })())

    // Braços longos de pelúcia pendurados, com almofada cinza na pata.
    const arm = (side: number) => {
      const grid = new VoxelGrid()
      ellipsoid(grid, [side * 1, -6, 0], [4.8, 8, 4.8], fur)
      ellipsoid(grid, [side * 2.2, -14, 0.5], [4.6, 8, 4.6], fur)
      ellipsoid(grid, [side * 3, -20, 1], [4.9, 5.2, 4.9], light)
      ellipsoid(grid, [side * 3, -20.5, 5.2], [2.5, 2.9, 1.5], pad)
      for (let y = -3; y >= -17; y -= 2.4) {
        grid.set(side * (1.6 + (-y) * 0.09), y, 4.9, deep)
      }
      return grid
    }
    // Pernas curtas e grossas, pés grandes com sola cinza e costura.
    const leg = () => {
      const grid = new VoxelGrid()
      ellipsoid(grid, [0, -4, 0], [6.2, 7.5, 6.2], fur)
      ellipsoid(grid, [0, -9.5, 2.5], [6, 4.6, 7], fur)
      ellipsoid(grid, [0, -11, 4.5], [5.6, 3.1, 6], light)
      ellipsoid(grid, [0, -11.2, 9.6], [3.5, 2.3, 1.6], pad)
      for (const x of [-2.6, 2.6]) {
        voxelLine(grid, [x, -8.6, 9.4], [x, -12.8, 9.8], deep, 0.5)
      }
      return grid
    }
    const tailGrid = new VoxelGrid()
    ellipsoid(tailGrid, [0, 0, -2], [3, 3, 2.8], light)
    return {
      torso, head, jaw,
      arms: [add(torso, [12.5, 21, 0], arm(1)), add(torso, [-12.5, 21, 0], arm(-1))],
      legs: [add(body, [7, 14.5, 0], leg()), add(body, [-7, 14.5, 0], leg())],
      tail: add(torso, [0, 0.2, -9], tailGrid),
    }
  }, {
    voxelSize: size, propScale: 2, mouth: [0, 1, 11.5], chest: [0, 32, 11], grip: [0, 6, 13],
    special: createVoxelBipedProjectile({
      grid: heartGrid(), size: 0.055, colors: ['#FFF0F4', '#FF8DBC', '#CF4779'],
      joint: 'torso', origins: [[0, 0.55, 0.65]], range: 1.08, spin: 0.14,
    }),
  })
}

const steel = '#506073'
const silver = '#A6B9C5'
const nickel = '#DCE4DA'
const coal = '#273442'
const brown = '#765A4B'
const aqua = '#67DFD7'
const diode = '#F45C48'

export function createAndromonVoxelRig() {
  const size = 0.087
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 9.5, 0], new VoxelGrid()
      .box(-3, 0, -2, 3, 8, 2, coal)
      .box(-4, 5, -2, 4, 8, 2, steel)
      .box(-3, 4, 3, 3, 8, 3, silver)
      .box(-2, 7, 4, 2, 8, 4, nickel)
      .box(-1, 3, 3, 1, 6, 4, coal)
      .box(0, 4, 4, 0, 6, 4, aqua)
      .box(-3, 0, 3, 3, 1, 3, brown)
      .box(-1, 0, 4, 1, 1, 4, silver)
      .box(-1, 8, -1, 1, 10, 1, steel)
      .box(-2, 2, -3, 2, 7, -3, coal)
      .box(0, 2, -4, 0, 6, -4, brown)
      .set(0, 1, 4, diode))
    const head = add(torso, [0, 9.6, 0.3], new VoxelGrid()
      .box(-2, 0, -2, 2, 5, 2, silver)
      .box(-1, 5, -1, 1, 6, 2, nickel)
      .box(-2, 2, 3, 2, 4, 3, coal)
      .box(-2, 4, 4, 2, 4, 4, steel)
      .box(-1, 0, 3, 1, 1, 3, nickel)
      .box(-3, 1, -1, -3, 4, 1, steel)
      .box(3, 1, -1, 3, 3, 1, coal)
      .box(3, 2, 2, 3, 2, 3, brown)
      .set(-1, 3, 3, diode).set(1, 3, 3, diode).set(0, 5, 3, aqua))
    const jaw = add(head, [0, 0, 0.5], new VoxelGrid()
      .box(-1, -1, 0, 1, 0, 2, steel).box(-1, -1, 2, 1, -1, 3, nickel))
    const arm = (side: number) => new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, side === 1 ? steel : coal)
      .box(-2, -1, -2, 2, 1, 2, side === 1 ? silver : nickel)
      .box(-1, -7, -1, 1, -4, 2, steel)
      .box(-2, -7, 1, 2, -4, 2, side === 1 ? silver : brown)
      .box(-1, -8, 0, 1, -7, 2, coal)
      .box(-1, -7, 3, 1, -6, 3, nickel)
      .set(0, -5, 3, side === 1 ? aqua : diode)
    const leg = (side: number) => new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, side === 1 ? coal : steel)
      .box(side, -4, 1, side * 2, -2, 2, side === 1 ? brown : silver)
      .box(-2, -7, -1, 2, -5, 1, silver)
      .box(-2, -9, -1, 2, -7, 2, steel)
      .box(-2, -9, 2, 2, -8, 4, coal)
      .box(-1, -8, 4, 1, -8, 4, nickel)
      .set(side, -6, 2, aqua)
    return {
      torso, head, jaw,
      arms: [add(torso, [4.4, 7.8, 0], arm(1)), add(torso, [-4.4, 7.8, 0], arm(-1))],
      legs: [add(body, [2.7, 9.5, 0], leg(1)), add(body, [-2.7, 9.5, 0], leg(-1))],
    }
  }, {
    voxelSize: size, mouth: [0, 0.4, 6.2], chest: [0, 14.8, 9.2], grip: [0, 3.5, 9.4],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid()
        .box(-3, 0, -1, -2, 1, 1, aqua)
        .box(-1, 1, 0, 3, 2, 1, '#B7F9EC')
        .box(-2, 0, 0, 1, 1, 2, '#DBFFED')
        .box(2, 2, 1, 3, 2, 2, '#8FD2E2')
        .set(4, 2, 1, '#DBFFED').set(-4, -1, 0, '#2491AB'),
      size, colors: ['#F0FFF4', '#77F2DA', '#328EAB'], joint: 'hand',
      origins: [[0, -0.62, 0.26]], range: 1.05, spin: 3.7,
    }),
  })
}

const orange = '#EA6A26'
const fireShadow = '#A7312B'
const flame = '#F9AB3C'
const gold = '#FFD979'
const dark = '#592F35'

export function createMeramonVoxelRig() {
  const size = 0.082
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 8.5, 0], new VoxelGrid()
      .box(-2, 0, -2, 2, 6, 2, orange)
      .box(-3, 4, -2, 3, 8, 2, orange)
      .box(-2, 3, 3, 2, 8, 3, flame)
      .box(-1, 3, 4, 1, 7, 4, gold)
      .box(-1, 8, -1, 1, 10, 2, flame)
      .box(-3, 0, 2, 3, 1, 2, fireShadow)
      .box(-1, 5, -3, 1, 9, -3, fireShadow)
      .box(-2, 6, -3, -2, 9, -3, orange)
      .box(2, 6, -3, 2, 8, -3, orange)
      .set(-2, 10, -3, flame).set(2, 9, -3, flame)
      .set(0, 9, -4, orange))
    const skull = new VoxelGrid()
      .box(-2, 0, -2, 2, 6, 2, orange)
      .box(-1, 3, 3, 1, 6, 3, gold)
      .box(-2, 2, 3, 2, 2, 3, fireShadow)
      .box(-2, 4, 3, -1, 5, 3, dark)
      .box(1, 4, 3, 2, 5, 3, dark)
      .set(-1, 4, 3, '#FFFAE1').set(1, 4, 3, '#FFFAE1')
      .box(-2, 6, -2, 2, 7, 1, flame)
      .box(-1, 7, -2, 1, 9, 0, orange)
      .box(0, 9, -3, 1, 10, -2, flame)
      .set(1, 11, -3, gold)
      .box(2, 6, -1, 3, 8, 0, fireShadow)
      .set(3, 9, -1, flame)
      .box(-3, 6, -2, -2, 8, 0, orange)
      .set(-3, 9, 0, gold)
    const head = add(torso, [0, 9.1, 0.55], skull)
    const jaw = add(head, [0, 0.65, 0.6], new VoxelGrid()
      .box(-1, -1, 0, 1, 0, 2, fireShadow).box(-1, -1, 2, 1, -1, 3, flame))
    const arm = (side: number) => new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, orange)
      .box(0, -7, 0, side * 2, -4, 2, flame)
      .box(side, -7, 1, side * 2, -5, 3, gold)
      .box(side, -4, -1, side * 2, -2, 0, fireShadow)
      .box(side * 2, -2, -2, side * 2, 0, -1, orange)
      .set(side * 2, 1, -2, flame)
    const leg = (side: number) => new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 2, orange)
      .box(-1, -8, -1, 1, -5, 2, fireShadow)
      .box(-2, -8, 1, 2, -7, 3, flame)
      .box(-1, -8, 4, 1, -8, 4, gold)
      .box(side, -5, 2, side * 2, -3, 2, flame)
      .set(side * 2, -3, 1, gold)
    return {
      torso, head, jaw,
      arms: [add(torso, [3.7, 7.6, 0.4], arm(1)), add(torso, [-3.7, 7.6, 0.4], arm(-1))],
      legs: [add(body, [2.8, 8.5, 0], leg(1)), add(body, [-2.8, 8.5, 0], leg(-1))],
    }
  }, {
    voxelSize: size, mouth: [0, 0.9, 6.4], chest: [0, 13.4, 9.1], grip: [0, 3.5, 9.2],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid()
        .box(-2, -1, -2, 2, 1, 2, orange)
        .box(-1, -1, 2, 1, 1, 4, gold)
        .box(-1, 1, -2, 1, 3, 0, flame)
        .set(-1, 4, -1, gold).set(1, 3, -2, fireShadow)
        .box(-2, 0, -4, -1, 1, -2, fireShadow)
        .box(1, -1, -4, 2, 0, -2, orange),
      size: 0.086, colors: ['#FFEFBD', '#FFAC3D', '#E54B29'],
      joint: 'hand', origins: [[0.07, -0.57, 0.31]], range: 1.05, spin: 0.52,
    }),
  })
}
