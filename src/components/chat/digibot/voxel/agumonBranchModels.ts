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

export function createAndromonVoxelRig() {
  // Grade fina (voxel 0,038): ciborgue assimétrico do Reference Book —
  // capacete-caveira prateado com rosto humano exposto, peitoral de
  // placas com luzes vermelhas, abdômen de cabos/músculos à mostra,
  // antebraços-cilindro gigantes, mão-garra longa de um lado e
  // lançador do outro, perna exposta com pé de garras e bota preta.
  const size = 0.038
  const silver = '#C7CCD4'
  const light = '#E8ECF2'
  const steel = '#8E97A5'
  const darkSteel = '#565F6E'
  const coal = '#23272F'
  const skin = '#EFC39E'
  const skinShade = '#D29A6B'
  const muscle = '#B84A3C'
  const muscleDark = '#7E2A24'
  const cable = '#3A3F4A'
  const red = '#D9261C'
  const redGlow = '#FF4A3C'
  const yellow = '#F5C81E'
  const tooth = '#FFF6E8'

  // Fios/músculos expostos: feixe de linhas finas descendo com leve
  // torção, alternando músculo, pele e cabo preto.
  const exposed = (grid: VoxelGrid, cx: number, yTop: number, yBot: number,
    cz: number, spread: number) => {
    const tones = [muscle, skinShade, cable, muscleDark, skin, muscle]
    tones.forEach((tone, i) => {
      const a = i / tones.length * Math.PI * 2
      const x0 = cx + Math.cos(a) * spread
      const z0 = cz + Math.sin(a) * spread * 0.8
      voxelLine(grid, [x0, yTop, z0],
        [cx + Math.cos(a + 1.1) * spread * 0.8, yBot, cz + Math.sin(a + 1.1) * spread * 0.65],
        tone, 0.62)
    })
  }

  return createVoxelBipedRig((body, add) => {
    // Tronco: pelve blindada, abdômen estreito de cabos com costelas
    // prateadas e peitoral largo de placas.
    const torsoGrid = new VoxelGrid()
    ellipsoid(torsoGrid, [0, 0.8, 0], [7.6, 3.8, 5.6], silver)
    ellipsoid(torsoGrid, [0, 3.4, 1], [6.8, 3.6, 5], light)
    ellipsoid(torsoGrid, [0, 0.2, 3.4], [3.4, 3, 2.6], steel)
    for (const side of [-1, 1]) {
      ellipsoid(torsoGrid, [side * 6.4, 2.2, 0.6], [3, 4, 4.4], steel)
      torsoGrid.set(side * 6.8, 3.6, 4.2, coal)
    }
    // Abdômen exposto: núcleo escuro, feixes de músculo/cabo e
    // costelas horizontais prateadas por cima.
    ellipsoid(torsoGrid, [0, 9, -0.4], [5.4, 5.6, 4.2], coal)
    exposed(torsoGrid, -2.4, 13.4, 4.6, 2.9, 1.7)
    exposed(torsoGrid, 2.4, 13.4, 4.6, 2.9, 1.7)
    exposed(torsoGrid, 0, 13, 5, -3.4, 2.4)
    for (let i = 0; i < 4; i++) {
      const y = 6.2 + i * 2.1
      ellipsoid(torsoGrid, [0, y, 3.3], [5.2 - i * 0.3, 0.85, 2.4], i % 2 ? steel : silver)
    }
    // Botões vermelhos no centro do abdômen e cabos pendurados.
    torsoGrid.set(0, 10.6, 5.2, redGlow).set(0, 8.2, 5.4, red)
      .set(0, 12.8, 4.8, darkSteel)
    voxelLine(torsoGrid, [3.8, 13, 3.6], [5.2, 6.4, 4.2], cable, 0.55)
    voxelLine(torsoGrid, [5.2, 6.4, 4.2], [4.6, 2.8, 3.8], red, 0.5)
    voxelLine(torsoGrid, [-4.2, 12.6, 3.2], [-5.4, 7, 3.6], muscleDark, 0.55)

    // Peitoral de placas: dois peitorais redondos, esterno central,
    // luzes vermelhas retangulares e rebites.
    ellipsoid(torsoGrid, [0, 17.6, -0.6], [9.4, 5.6, 5.8], steel)
    ellipsoid(torsoGrid, [-4.6, 17.8, 2.2], [5.2, 4.8, 4.2], silver)
    ellipsoid(torsoGrid, [4.6, 17.8, 2.2], [5.2, 4.8, 4.2], silver)
    ellipsoid(torsoGrid, [-4.8, 19.4, 3.6], [3.8, 2.8, 2.6], light)
    ellipsoid(torsoGrid, [4.8, 19.4, 3.6], [3.8, 2.8, 2.6], light)
    ellipsoid(torsoGrid, [0, 16.4, 4.4], [2.2, 4.4, 2.2], darkSteel)
    torsoGrid.box(-6.6, 18.2, 6, -3.4, 19.4, 6.4, red)
      .box(3.4, 18.2, 6, 6.6, 19.4, 6.4, red)
      .box(-6.2, 18.6, 6.6, -3.8, 19, 6.8, redGlow)
      .box(3.8, 18.6, 6.6, 6.2, 19, 6.8, redGlow)
    for (const side of [-1, 1]) {
      torsoGrid.set(side * 8.2, 15.4, 4.6, coal)
        .set(side * 1.6, 20.8, 5.2, coal)
        .set(side * 7.6, 20.6, 3.4, darkSteel)
      // Costas: placa dorsal e cabos da coluna.
      ellipsoid(torsoGrid, [side * 4.4, 18, -4.4], [4, 4.4, 2], darkSteel)
    }
    voxelLine(torsoGrid, [0, 21, -5.6], [0, 5, -5], cable, 0.8)
    voxelLine(torsoGrid, [-1.8, 20, -5.4], [-2.6, 6, -4.6], muscle, 0.55)
    voxelLine(torsoGrid, [1.8, 20, -5.4], [2.6, 6, -4.6], muscleDark, 0.55)
    // Pescoço de cabos e gola.
    exposed(torsoGrid, 0, 23.4, 20.6, 0.4, 2.2)
    ellipsoid(torsoGrid, [0, 21.2, 0], [4.6, 1.6, 4], darkSteel)
    const torso = add(body, [0, 22, 0], torsoGrid)

    // Cabeça: capacete-caveira prateado com furos, viseira escura com
    // lente vermelha e metade inferior de rosto humano.
    const skull = new VoxelGrid()
    ellipsoid(skull, [0, 7.6, -0.4], [5.6, 5.2, 5.6], silver)
    ellipsoid(skull, [0, 9.6, 0.6], [4.8, 3.6, 4.8], light)
    ellipsoid(skull, [0, 5.2, 2.4], [4.9, 2.6, 3.8], silver)
    // Furos do capacete-caveira.
    for (const [x, y, z] of [
      [-3.4, 10.6, 3.4], [0, 11.8, 3.2], [3.4, 10.6, 3.4],
      [-4.6, 8.6, 2.6], [4.6, 8.6, 2.6], [-2, 12.2, 1.4], [2, 12.2, 1.4],
    ] as const) {
      ellipsoid(skull, [x, y, z], [0.85, 0.85, 0.85], coal)
    }
    // Viseira: faixa escura, olho esquerdo apagado e lente vermelha.
    ellipsoid(skull, [0, 6.8, 4.2], [4.6, 1.7, 2], coal)
    ellipsoid(skull, [-2.4, 6.8, 5.6], [1.05, 1.05, 0.8], '#1E2A38')
    ellipsoid(skull, [2.4, 6.8, 5.6], [1.15, 1.15, 0.85], red)
    skull.set(2.4, 7.1, 6.4, redGlow).set(-2.4, 7.1, 6.3, '#5E7A94')
    // Rosto humano exposto: bochechas, nariz e boca cerrada.
    ellipsoid(skull, [0, 2.8, 3], [4.2, 3, 3.2], skin)
    ellipsoid(skull, [-3.4, 3.4, 3.4], [1.7, 2.2, 2], skinShade)
    ellipsoid(skull, [3.4, 3.4, 3.4], [1.7, 2.2, 2], skinShade)
    ellipsoid(skull, [0, 3.8, 5.8], [0.95, 1.5, 1.1], skin)
    skull.set(0, 2.9, 6.6, skinShade)
    // Laterais mecânicas: orelhas-discos e cabos descendo ao pescoço.
    for (const side of [-1, 1]) {
      ellipsoid(skull, [side * 5.4, 6.4, 0], [1.4, 2.4, 2.4], darkSteel)
      ellipsoid(skull, [side * 6.2, 6.4, 0], [0.8, 1.5, 1.5], steel)
      skull.set(side * 6.9, 6.4, 0, coal)
      voxelLine(skull, [side * 5, 4.6, -1.4], [side * 3.6, -0.6, -2], cable, 0.55)
      voxelLine(skull, [side * 4.4, 4.2, 1.8], [side * 3.2, -0.4, 1], muscle, 0.5)
    }
    const head = add(torso, [0, 22.6, 0.4], skull)
    // Mandíbula humana: queixo de pele e dentes cerrados à mostra.
    const jaw = add(head, [0, 0.6, 1.2], (() => {
      const grid = new VoxelGrid()
      ellipsoid(grid, [0, -0.6, 2.2], [3.9, 2, 3], skin)
      ellipsoid(grid, [0, -1.6, 3], [3, 1.3, 2.4], skinShade)
      grid.box(-2, 1.1, 4.6, 2, 1.9, 5.1, tooth)
      for (const x of [-1, 0, 1]) {
        grid.set(x, 1.5, 5.3, skinShade)
      }
      grid.box(-2, 2, 4.8, 2, 2.2, 5.1, skinShade)
      return grid
    })())

    // Braços assimétricos: ombreiras-domos, um braço blindado e o
    // outro com músculos/cabos expostos; antebraços-cilindro enormes.
    const arm = (side: number) => {
      const grid = new VoxelGrid()
      ellipsoid(grid, [side * 1.6, 0.6, 0], [5.4, 4.6, 5.2], silver)
      ellipsoid(grid, [side * 2, 2.4, 0.8], [4.2, 2.8, 4.2], light)
      grid.set(side * 3.4, 3.4, 3.4, coal).set(side * 5.6, 0.8, 2.6, coal)
        .set(side * 1.2, 4.6, 2.2, darkSteel)
      if (side < 0) {
        // Braço do lançador: segmentos blindados até o cilindro.
        ellipsoid(grid, [side * 1.4, -5.4, 0], [3.6, 4.4, 3.6], steel)
        ellipsoid(grid, [side * 1.6, -9, 0], [3.2, 3.4, 3.2], darkSteel)
        grid.set(side * 1.6, -6.4, 3.6, red)
      } else {
        // Braço exposto: músculos e cabos entre ombreira e cilindro.
        ellipsoid(grid, [side * 1.6, -7, 0], [2.3, 4.6, 2.3], muscle)
        exposed(grid, side * 1.6, -2.6, -11.4, 0, 2.3)
        ellipsoid(grid, [side * 1.6, -3, 0], [3.1, 1.7, 3.1], darkSteel)
      }
      // Antebraço-cilindro gigante com faixas, rebites e plaqueta.
      ellipsoid(grid, [side * 1.8, -17.4, 0], [5.6, 7.6, 5.6], silver)
      ellipsoid(grid, [side * 1.8, -13.4, 0], [5, 2.6, 5], light)
      ellipsoid(grid, [side * 1.8, -21.8, 0], [4.9, 2.8, 4.9], steel)
      ellipsoid(grid, [side * 1.8, -17.4, 3.4], [4.2, 6, 2.8], light)
      for (const y of [-12.2, -22.8]) {
        ellipsoid(grid, [side * 1.8, y, 0], [5.5, 0.9, 5.5], darkSteel)
      }
      grid.set(side * 1.8, -15.6, 5.8, coal)
        .set(side * 4.6, -19.4, 4.2, coal)
        .box(side * 1.8 - 1, -20.2, 5.4, side * 1.8 + 1, -19, 5.8,
          side < 0 ? yellow : red)
      if (side < 0) {
        // Mão negra curta de garras sob o lançador.
        ellipsoid(grid, [side * 1.8, -25.6, 0.6], [3.4, 2.8, 3.4], coal)
        for (const dx of [-2.2, 0, 2.2]) {
          voxelLine(grid, [side * 1.8 + dx, -27.4, 1.6],
            [side * 1.8 + dx * 1.25, -31.4, 2.6], coal, 0.95)
          voxelLine(grid, [side * 1.8 + dx * 1.25, -31.4, 2.6],
            [side * 1.8 + dx * 1.1, -33.2, 3.6], darkSteel, 0.6)
        }
      } else {
        // Mão-garra longa: palma metálica e dedos finos compridos.
        ellipsoid(grid, [side * 1.8, -25.2, 0.4], [3.8, 2.6, 3.6], steel)
        for (const dx of [-2.7, -0.9, 0.9, 2.7]) {
          voxelLine(grid, [side * 1.8 + dx, -26.8, 1.2],
            [side * 1.8 + dx * 1.18, -32.6, 2], silver, 0.85)
          voxelLine(grid, [side * 1.8 + dx * 1.18, -32.6, 2],
            [side * 1.8 + dx * 1.05, -35.6, 3], steel, 0.55)
          grid.set(side * 1.8 + dx, -28.6, 2.4, coal)
        }
        voxelLine(grid, [side * 5.2, -25.4, 1.4], [side * 6.6, -30, 2.6], silver, 0.8)
      }
      return grid
    }

    // Pernas assimétricas: coxas blindadas; uma canela exposta com
    // pé de garras longas, a outra blindada com bota preta enorme.
    const leg = (side: number) => {
      const grid = new VoxelGrid()
      ellipsoid(grid, [0, -4.6, 0], [4.9, 6.4, 5], silver)
      ellipsoid(grid, [side * 1.2, -3, 2.6], [3.8, 4.6, 3], light)
      ellipsoid(grid, [0, -9.6, 0.4], [4.2, 3.4, 4.2], steel)
      ellipsoid(grid, [0, -11.4, 3.2], [2.6, 2.4, 1.8], darkSteel)
      grid.set(0, -11.4, 5.2, coal)
        .box(side * 3.4 - 0.8, -6.4, 4.2, side * 3.4 + 0.8, -4.6, 4.6, yellow)
      if (side < 0) {
        // Canela exposta: músculos/cabos e placa parcial atrás.
        exposed(grid, 0, -12.6, -20.6, 0.4, 2.5)
        ellipsoid(grid, [0, -16.4, -2.8], [3.4, 5, 2.2], steel)
        ellipsoid(grid, [0, -20.8, 0.4], [3.2, 2.2, 3.4], darkSteel)
        // Pé orgânico-metálico com garras longas pretas/vermelhas.
        ellipsoid(grid, [0, -22.8, 2.6], [3.8, 2, 5], skinShade)
        ellipsoid(grid, [0, -22.2, 5], [3.2, 1.7, 3.4], muscle)
        for (const dx of [-2.6, 0, 2.6]) {
          voxelLine(grid, [dx, -23, 7.4], [dx * 1.3, -23.8, 12.6], coal, 1)
          voxelLine(grid, [dx * 1.3, -23.8, 12.6], [dx * 1.45, -24.2, 15.4], red, 0.62)
        }
        grid.set(-2.8, -21.4, 4.6, coal).set(2.8, -21.4, 4.6, coal)
      } else {
        // Canela blindada com faixa de cabos no tornozelo.
        ellipsoid(grid, [0, -16.2, 0.2], [4.4, 5.6, 4.6], silver)
        ellipsoid(grid, [0, -15, 3], [3.4, 4.2, 2.6], light)
        voxelLine(grid, [2.8, -13.4, 3.4], [3.6, -19.4, 2.6], muscle, 0.55)
        exposed(grid, 0, -20.4, -22.2, 0.2, 2.6)
        // Bota preta enorme com biqueira, luzes amarelas e símbolos.
        ellipsoid(grid, [0, -22.6, 2.2], [4.8, 2.8, 6.4], coal)
        ellipsoid(grid, [0, -23.4, 6.4], [4.2, 2.2, 3.6], '#343A46')
        ellipsoid(grid, [0, -24, 9], [3.4, 1.7, 2.4], darkSteel)
        grid.set(-2.6, -23.2, 9.6, yellow).set(2.6, -23.2, 9.6, yellow)
          .set(0, -21.8, 8.2, light).set(-1.6, -22.6, 8.6, light)
          .set(1.6, -22.6, 8.6, light).set(0, -20.6, 6.8, red)
        ellipsoid(grid, [0, -24.6, 1], [4.9, 1, 6.6], '#15181F')
      }
      return grid
    }
    return {
      torso, head, jaw,
      arms: [add(torso, [10.6, 19.4, 0], arm(1)), add(torso, [-10.6, 19.4, 0], arm(-1))],
      legs: [add(body, [5.6, 25.6, 0], leg(1)), add(body, [-5.6, 25.6, 0], leg(-1))],
    }
  }, {
    voxelSize: size, propScale: 2, mouth: [0, 45.6, 7.4], chest: [0, 39.6, 8],
    grip: [0, 15, 9],
    special: createVoxelBipedProjectile({
      // Míssil do Gatling Missile: corpo prateado, ponta vermelha,
      // aletas e rastro de cabos.
      grid: (() => {
        const grid = new VoxelGrid()
        ellipsoid(grid, [0, 0, 0], [2.6, 2.6, 6.4], silver)
        ellipsoid(grid, [0, 0, 6.4], [2, 2, 3], red)
        grid.set(0, 0, 9.6, redGlow)
        ellipsoid(grid, [0, 0, -5.4], [2.9, 2.9, 1.6], darkSteel)
        for (const [dx, dy] of [[0, 3.4], [0, -3.4], [3.4, 0], [-3.4, 0]] as const) {
          voxelLine(grid, [dx * 0.5, dy * 0.5, -4.6], [dx, dy, -7.6], steel, 0.8)
        }
        grid.set(0, 2.8, 1.4, coal).set(2.8, 0, -1, yellow)
        return grid
      })(),
      size: 0.05, colors: ['#FFF3DC', '#FF8A5C', '#D9261C'], joint: 'hand',
      origins: [[0, -0.62, 0.26]], range: 1.08, spin: 0.4,
    }),
  })
}
export function createMeramonVoxelRig() {
  // Grade fina (voxel 0,038): humanoide de chamas do Reference Book —
  // corpo musculoso amarelo com labaredas vermelhas/laranja e pontas
  // carbonizadas, olhos azuis, sorriso costurado de dentes afiados,
  // cabelo de chamas varrido para cima, braços longos com mãos-garra
  // de três dedos e pés grandes de três dedos.
  const size = 0.038
  const pale = '#FFE27A'
  const yellow = '#FFC93C'
  const amber = '#F9A81C'
  const orange = '#F07D16'
  const redOrange = '#E64A12'
  const deepRed = '#C1270F'
  const char = '#3A1408'
  const mouthDark = '#4A0E04'
  const tooth = '#FFF6E8'
  const eyeBlue = '#2E9DE0'
  const eyeDeep = '#123A6E'

  // Pinta a superfície com labaredas verticais: núcleo amarelo-claro,
  // faixas laranja/vermelhas e fagulhas carbonizadas esparsas.
  const palette = [pale, yellow, amber, orange, redOrange, deepRed]
  const paintFlames = (grid: VoxelGrid, seed: number) => {
    const cells = grid.toCells()
    const occupied = new Set(cells.map((c) => `${c.x},${c.y},${c.z}`))
    for (const cell of cells) {
      const surface = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
        .some(([dx, dy, dz]) => !occupied.has(`${cell.x + dx},${cell.y + dy},${cell.z + dz}`))
      if (!surface) continue
      const hash = Math.abs(Math.sin(cell.x * 12.9898 + cell.y * 78.233 +
        cell.z * 37.719 + seed) * 43758.5453) % 1
      const streak = Math.sin(cell.x * 1.05 + cell.z * 0.75 - cell.y * 0.3 + seed)
      const front = Math.max(0, cell.z) * 0.014
      const v = 0.46 + streak * 0.36 + (hash - 0.5) * 0.2 - front
      if (hash > 0.97 && v > 0.78) {
        grid.set(cell.x, cell.y, cell.z, char)
      } else {
        const idx = Math.max(0, Math.min(palette.length - 1,
          Math.floor(v * palette.length)))
        grid.set(cell.x, cell.y, cell.z, palette[idx])
      }
    }
  }

  // Labareda afunilando da base à ponta, com degradê amarelo→vermelho.
  const flameSpike = (grid: VoxelGrid, from: readonly [number, number, number],
    to: readonly [number, number, number], radius: number) => {
    const steps = 7
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const r = Math.max(0.45, radius * (1 - t * 0.82))
      const color = t < 0.35 ? amber : t < 0.65 ? orange : t < 0.88 ? redOrange : deepRed
      ellipsoid(grid, [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t,
      ], [r, r * 1.25, r], color)
    }
  }

  return createVoxelBipedRig((body, add) => {
    // Tronco musculoso: pelve, abdômen definido e peitoral largo,
    // com labaredas saindo dos ombros e das costas.
    const torsoGrid = new VoxelGrid()
    ellipsoid(torsoGrid, [0, 1.2, 0], [7.4, 4.6, 5.2], amber)
    ellipsoid(torsoGrid, [0, 7.6, 0.4], [6.3, 5.4, 4.7], amber)
    ellipsoid(torsoGrid, [0, 11.4, 0.2], [7.2, 4.2, 5], amber)
    ellipsoid(torsoGrid, [0, 16, -0.4], [9.3, 5.8, 5.7], amber)
    ellipsoid(torsoGrid, [-4.5, 16.4, 2.4], [5, 4.6, 4], amber)
    ellipsoid(torsoGrid, [4.5, 16.4, 2.4], [5, 4.6, 4], amber)
    ellipsoid(torsoGrid, [0, 20.4, -0.6], [6.4, 3.4, 4.6], amber)
    ellipsoid(torsoGrid, [0, 22.2, 0.2], [3.4, 2.8, 3.2], amber)
    paintFlames(torsoGrid, 3.1)
    // Sulcos do abdômen/peitoral em vermelho escuro sobre a chama.
    for (const y of [6.2, 9.6]) {
      voxelLine(torsoGrid, [-3.2, y, 4.95], [-0.7, y, 5.15], redOrange, 0.38)
      voxelLine(torsoGrid, [0.7, y, 5.15], [3.2, y, 4.95], redOrange, 0.38)
    }
    voxelLine(torsoGrid, [0, 5.2, 5.15], [0, 12.6, 5.35], redOrange, 0.38)
    voxelLine(torsoGrid, [0, 14.6, 6.2], [0, 19.2, 5.6], redOrange, 0.42)
    for (const side of [-1, 1]) {
      // Labaredas dos ombros e das escápulas.
      flameSpike(torsoGrid, [side * 8.6, 19.4, -0.6], [side * 11.6, 26.4, -2.2], 2.5)
      flameSpike(torsoGrid, [side * 6.8, 18.6, -4.2], [side * 8.8, 24.6, -6.4], 2.1)
      flameSpike(torsoGrid, [side * 3.4, 20.2, -4.6], [side * 4.2, 26, -6.8], 1.8)
      flameSpike(torsoGrid, [side * 7.8, 8, -3.6], [side * 10.2, 13.4, -5.4], 1.7)
    }
    flameSpike(torsoGrid, [0, 21, -4.8], [0, 27.4, -7], 2)
    const torso = add(body, [0, 24, 0], torsoGrid)

    // Cabeça: crânio de chama, sobrancelha angular, olhos azuis e
    // sorriso largo costurado com dentes afiados; cabelo de labaredas.
    const skull = new VoxelGrid()
    ellipsoid(skull, [0, 5.6, -0.2], [4.9, 5.8, 4.9], amber)
    ellipsoid(skull, [0, 3.2, 2.2], [4.3, 3.4, 3.4], amber)
    ellipsoid(skull, [0, 8.6, 0.6], [4.4, 3.6, 4.4], amber)
    paintFlames(skull, 7.7)
    // Sobrancelha angular em V e olhos azuis brilhantes.
    for (const side of [-1, 1]) {
      voxelLine(skull, [side * 4.2, 8.8, 3.6], [side * 0.8, 7.4, 5], deepRed, 0.85)
      ellipsoid(skull, [side * 2.3, 6.4, 4.7], [1.15, 1.3, 0.85], eyeDeep)
      ellipsoid(skull, [side * 2.3, 6.5, 5.3], [0.8, 0.95, 0.6], eyeBlue)
      skull.set(side * 2.1, 7, 5.9, '#DFF4FF')
      // Bochecha e têmpora carbonizadas esparsas.
      skull.set(side * 4.6, 4.4, 2.6, char).set(side * 4.4, 9.6, 1.8, char)
    }
    // Sorriso costurado: linha escura curvada, pontos verticais de
    // costura e dentes afiados alternando para cima e para baixo.
    for (let x = -3.6; x <= 3.6; x += 0.9) {
      const y = 2.5 + Math.abs(x) * 0.34
      const z = 5.55 - Math.abs(x) * 0.32
      skull.set(x, y, z, mouthDark)
      if (Math.round((x + 3.6) / 0.9) % 2 === 0) {
        skull.set(x, y + 0.85, z - 0.15, mouthDark)
        skull.set(x, y - 0.85, z - 0.05, tooth)
      } else {
        skull.set(x, y + 0.8, z - 0.1, tooth)
      }
    }
    skull.set(-4.3, 3.9, 3.9, mouthDark).set(4.3, 3.9, 3.9, mouthDark)
    // Cabelo de labaredas varrido para cima e para trás.
    const hair: Array<readonly [number, number, number, number, number, number, number]> = [
      [0, 10.6, -0.4, 0.6, 18.6, -2.6, 2.6],
      [-2.6, 10.2, 0.4, -4.6, 17.4, -1.6, 2.2],
      [2.6, 10.2, 0.4, 4.8, 17.8, -1.8, 2.2],
      [-4.2, 8.8, -0.6, -7, 15.2, -2.6, 1.9],
      [4.2, 8.8, -0.6, 7.2, 15.6, -2.8, 1.9],
      [-1.4, 11, 1.8, -2.2, 16.8, 0.6, 1.8],
      [1.6, 11, 1.6, 2.6, 17.2, 0.4, 1.8],
      [0, 10.4, -3.4, 0, 16.4, -6.6, 2.1],
      [-3.6, 9.4, -3, -5.8, 14.6, -5.8, 1.7],
      [3.6, 9.4, -3, 6, 15, -6, 1.7],
      [-4.8, 6.8, -1.6, -7.6, 11.6, -3.4, 1.5],
      [4.8, 6.8, -1.6, 7.8, 12, -3.6, 1.5],
    ]
    for (const [x0, y0, z0, x1, y1, z1, r] of hair) {
      flameSpike(skull, [x0, y0, z0], [x1, y1, z1], r)
    }
    const head = add(torso, [0, 21.6, 0.4], skull)
    // Mandíbula: queixo de chama com dentes inferiores.
    const jaw = add(head, [0, 0.7, 1.1], (() => {
      const grid = new VoxelGrid()
      ellipsoid(grid, [0, -0.6, 1.8], [3.7, 2.1, 3.1], amber)
      ellipsoid(grid, [0, -1.8, 2.6], [2.7, 1.5, 2.3], amber)
      paintFlames(grid, 5.3)
      flameSpike(grid, [0, -2.4, 1.6], [0, -5.4, 0.2], 1.3)
      return grid
    })())

    // Braços longos e musculosos terminando em mãos-garra grandes de
    // três dedos, com labaredas no antebraço e no cotovelo.
    const arm = (side: number) => {
      const grid = new VoxelGrid()
      ellipsoid(grid, [side * 0.8, -1.6, 0], [4.6, 4.8, 4.6], amber)
      ellipsoid(grid, [side * 1.8, -7.4, 0.2], [3.9, 5.8, 3.9], amber)
      ellipsoid(grid, [side * 2.8, -13.2, 0.6], [3.4, 4.4, 3.4], amber)
      ellipsoid(grid, [side * 3.4, -18.6, 1], [4.3, 5.6, 4.3], amber)
      ellipsoid(grid, [side * 3.9, -24.6, 1.6], [4.1, 3.5, 3.7], amber)
      paintFlames(grid, side > 0 ? 11.3 : 13.9)
      flameSpike(grid, [side * 5.8, -15.4, -1.6], [side * 9, -9.6, -3.4], 1.9)
      flameSpike(grid, [side * 6.4, -20.6, -1.2], [side * 9.6, -15.4, -2.8], 1.7)
      flameSpike(grid, [side * 4.6, -10.8, -2.8], [side * 6.8, -5.6, -4.6], 1.5)
      // Três dedos longos de garra e polegar interno.
      for (const dx of [-2.7, 0, 2.7]) {
        voxelLine(grid, [side * 3.9 + dx, -27.2, 2.2],
          [side * 3.9 + dx * 1.22, -31.8, 3.2], orange, 1.3)
        voxelLine(grid, [side * 3.9 + dx * 1.22, -31.8, 3.2],
          [side * 3.9 + dx * 1.1, -34.6, 4.2], redOrange, 0.85)
        grid.set(side * 3.9 + dx * 1.1, -35.3, 4.5, deepRed)
      }
      voxelLine(grid, [side * 0.6, -25.4, 2.6], [side * -1.2, -30.2, 4], orange, 1)
      grid.set(side * -1.5, -31.2, 4.3, deepRed)
      return grid
    }

    // Pernas longas e musculosas, pés grandes de três dedos e
    // labaredas subindo pela panturrilha e pela coxa externa.
    const leg = (side: number) => {
      const grid = new VoxelGrid()
      ellipsoid(grid, [0, -5.4, 0], [4.9, 7, 4.7], amber)
      ellipsoid(grid, [side * 0.8, -11.6, 0.6], [4.1, 4.6, 4.1], amber)
      ellipsoid(grid, [0, -17.4, -0.2], [3.9, 6.2, 3.9], amber)
      ellipsoid(grid, [0, -22.8, 0.4], [3.3, 3.6, 3.4], amber)
      ellipsoid(grid, [0, -25.2, 3.2], [4.5, 2.3, 6.2], amber)
      paintFlames(grid, side > 0 ? 17.1 : 19.7)
      flameSpike(grid, [side * 4.4, -8.6, -2.2], [side * 7.4, -2.8, -4], 1.9)
      flameSpike(grid, [side * 3.8, -19.6, -2.4], [side * 6.6, -13.8, -4.2], 1.8)
      flameSpike(grid, [0, -21.4, -3.6], [side * 1.2, -15.8, -5.8], 1.6)
      // Três dedos do pé com pontas vermelhas.
      for (const dx of [-3.3, 0, 3.3]) {
        ellipsoid(grid, [dx, -25.8, 8.8], [1.35, 1.5, 2.7], orange)
        grid.set(dx, -25.6, 11.2, deepRed)
      }
      return grid
    }

    return {
      torso, head, jaw,
      arms: [add(torso, [10.4, 18.8, 0], arm(1)), add(torso, [-10.4, 18.8, 0], arm(-1))],
      legs: [add(body, [5.6, 27.5, 0], leg(1)), add(body, [-5.6, 27.5, 0], leg(-1))],
    }
  }, {
    voxelSize: size, propScale: 2, mouth: [0, 47.4, 6.4], chest: [0, 40, 7.4],
    grip: [0, 14, 9],
    special: createVoxelBipedProjectile({
      // Bola de fogo do Burning Fist: núcleo amarelo-claro, coroa de
      // labaredas vermelhas e rastro de chamas atrás.
      grid: (() => {
        const grid = new VoxelGrid()
        ellipsoid(grid, [0, 0, 0], [3.6, 3.6, 3.6], orange)
        ellipsoid(grid, [0, 0, 1.6], [2.7, 2.7, 2.7], amber)
        ellipsoid(grid, [0, 0, 3.2], [1.8, 1.8, 1.8], yellow)
        grid.set(0, 0, 5, pale)
        for (const [dx, dy] of [[3.4, 1.4], [-3.4, 1.4], [2.2, 3.4], [-2.2, 3.4],
          [3.2, -2.2], [-3.2, -2.2], [0, -4]] as const) {
          voxelLine(grid, [dx * 0.7, dy * 0.7, -0.6], [dx, dy, -3.4], redOrange, 0.85)
          grid.set(dx, dy, -4.4, deepRed)
        }
        voxelLine(grid, [0, 0, -3], [0, 0.8, -8.6], orange, 1.5)
        voxelLine(grid, [0, 0.8, -8.6], [0.6, 1.8, -12.4], deepRed, 0.8)
        return grid
      })(),
      size: 0.05, colors: ['#FFE27A', '#F07D16', '#C1270F'], joint: 'hand',
      origins: [[0, -0.62, 0.26]], range: 1.08, spin: 0.52,
    }),
  })
}
