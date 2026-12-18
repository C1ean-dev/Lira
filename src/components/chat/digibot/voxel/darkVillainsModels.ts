import { Group } from 'three'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, sweptWing, voxelLine, voxelRing } from './voxelSculpt'

export function createDemiDevimonVoxelRig() {
  // Grade fina (voxel 0,045, propScale 2): morcego redondo azul-ardósia da
  // referência composta (Reference Book + New Century + modelos Masters/NC
  // + arte Toei): corpo esférico único, caveira branca na testa, olhos
  // amarelos, costura atravessando o rosto, focinho claro com sorriso de
  // presas, duas antenas onduladas, asas grandes recortadas com flap menor
  // embaixo, gola de pelo preto e pés claros com duas garras vermelhas.
  const size = 0.045
  const blue = '#41598C'
  const blueLight = '#5872A8'
  const blueDark = '#2C4069'
  const navy = '#1E2C4E'
  const wingMembrane = '#3D5A8F'
  const wingDark = '#22345C'
  const pale = '#A7B3C8'
  const paleLight = '#C2CBDC'
  const black = '#161A28'
  const yellow = '#F5C51E'
  const red = '#D63A35'
  const redDark = '#8E1F28'
  const white = '#F4F2EA'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  // Tubo afunilando por pontos de controle (antenas, pernas, garras, presas)
  const tube = (grid: VoxelGrid, points: Pt[], r0: number, r1: number, color: string | ((t: number) => string)) => {
    for (let s = 0; s < points.length - 1; s++) {
      const [x0, y0, z0] = points[s]
      const [x1, y1, z1] = points[s + 1]
      const steps = Math.max(2, Math.ceil(3.4 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))))
      for (let i = 0; i <= steps; i++) {
        const t = (s + i / steps) / (points.length - 1)
        const r = lerp(r0, r1, t)
        ellipsoid(
          grid,
          [lerp(x0, x1, i / steps), lerp(y0, y1, i / steps), lerp(z0, z1, i / steps)],
          [r, r, r],
          typeof color === 'function' ? color(t) : color
        )
      }
    }
    return grid
  }
  // Preenche um polígono no plano XY com espessura em z (membrana da asa)
  const membrane = (
    grid: VoxelGrid,
    side: number,
    polygon: Array<[number, number]>,
    zAt: (x: number) => number,
    colorAt: (x: number, y: number) => string
  ) => {
    const xs = polygon.map((p) => p[0])
    const ys = polygon.map((p) => p[1])
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.5) {
        let inside = false
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
          const [xi, yi] = polygon[i]
          const [xj, yj] = polygon[j]
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
        }
        if (!inside) continue
        const z = zAt(x)
        grid.set(side * x, y, z, colorAt(x, y)).set(side * x, y, z - 1, '#2E4470')
      }
    }
  }

  // Cabeça/corpo: esfera única azul-ardósia, mais clara no topo
  const head = new VoxelGrid()
  const headRx = 9
  const headRy = 8.2
  const headRz = 7.4
  for (let x = -9; x <= 9; x++) {
    for (let y = -8; y <= 8; y++) {
      for (let z = -7; z <= 7; z++) {
        if ((x / headRx) ** 2 + (y / headRy) ** 2 + (z / headRz) ** 2 > 1) continue
        let color = blue
        if (y > 4.5) color = blueLight
        if (y < -4.5 || z < -3.5 || Math.abs(x) > 7.6) color = blueDark
        if (z > 3 && y > 1 && Math.abs(x) < 5) color = blueLight
        head.set(x, y, z, color)
      }
    }
  }
  const faceZ = (x: number, y: number) =>
    headRz * Math.sqrt(Math.max(0.05, 1 - (x / headRx) ** 2 - (y / headRy) ** 2)) + 0.3
  // Focinho claro na metade inferior do rosto
  ellipsoid(head, [0, -4.3, 4.6], [5.7, 2.9, 3.2], pale)
  ellipsoid(head, [0, -4.7, 5.6], [4.4, 2.1, 2.2], paleLight)
  // Olhos amarelos grandes em padrão de grade inteira (sem aliasing):
  // contorno preto, íris amarela e pupila vertical
  const eyePattern = [' BBB ', 'BYYYB', 'BYPYB', 'BYPYB', 'BYYYB', ' BBB ']
  for (const side of [-1, 1]) {
    const ex = side * 4
    eyePattern.forEach((row, ry) => {
      const y = 3 - ry
      row.split('').forEach((ch, rx) => {
        if (ch === ' ') return
        const x = ex + rx - 2
        const color = ch === 'Y' ? (ry === 1 ? '#FFE066' : yellow) : black
        head.set(x, y, faceZ(x, y) + 0.55, color)
      })
    })
    // Antena ondulada escura saindo do topo, com a ponta curvando
    tube(
      head,
      [
        [side * 2.3, 7.2, -0.6],
        [side * 3.4, 10.2, -1],
        [side * 2.1, 12.8, -1.2],
        [side * 3.8, 15.2, -1.2],
        [side * 6.4, 15.9, -1],
        [side * 7.6, 14.6, -0.8],
      ],
      0.82,
      0.38,
      (t) => (t < 0.25 ? blueDark : navy)
    )
  }
  // Caveira branca na testa em padrão de grade inteira: crânio, órbitas,
  // nariz e dentes
  const skullPattern = [' WWW ', 'WWWWW', 'WBWBW', 'WWBWW', ' W W ']
  skullPattern.forEach((row, ry) => {
    const y = 7 - ry
    row.split('').forEach((ch, rx) => {
      if (ch === ' ') return
      const x = rx - 2
      head.set(x, y, faceZ(x, y) + 0.5, ch === 'W' ? white : black)
    })
  })
  // Costura atravessando o rosto entre os olhos, com pontos verticais
  for (let x = -7.4; x <= 7.4; x += 0.45) {
    const y = 3.65 - Math.abs(x) * 0.07
    if (Math.abs(x) < 2.6) continue
    head.set(x, y, faceZ(x, y) + 0.4, black)
  }
  for (let x = -7.2; x <= 7.2; x += 1.6) {
    if (Math.abs(x) < 2.8) continue
    const y = 3.65 - Math.abs(x) * 0.07
    for (let dy = -0.55; dy <= 0.55; dy += 0.45) {
      head.set(x, y + dy, faceZ(x, y + dy) + 0.42, black)
    }
  }
  // Sorriso largo e fino: boca escura, dentinhos e presas nos cantos
  for (let x = -4.3; x <= 4.3; x += 0.42) {
    const k = (Math.abs(x) / 4.3) ** 2
    const top = -2.7 + k * 0.95
    const bottom = -4.35 + k * 1.35
    for (let y = bottom; y <= top; y += 0.42) {
      head.set(x, y, faceZ(x, y - 1.2) + 1.15, '#2A1420')
    }
  }
  ellipsoid(head, [0, -4.15, faceZ(0, -5.4) + 1.2], [1.7, 0.55, 0.5], redDark)
  for (const x of [-1.3, 1.3]) {
    tube(head, [[x, -2.6, faceZ(x, -3.8) + 1.3], [x, -3.3, faceZ(x, -4.5) + 1.3]], 0.32, 0.14, white)
  }
  for (const side of [-1, 1]) {
    const x = side * 3.6
    tube(head, [[x, -1.85, faceZ(x, -3.1) + 1.35], [x, -3.7, faceZ(x, -4.9) + 1.35]], 0.48, 0.1, white)
    const lowerX = side * 1.8
    tube(head, [[lowerX, -4.55, faceZ(lowerX, -5.8) + 1.3], [lowerX, -3.85, faceZ(lowerX, -5.1) + 1.3]], 0.36, 0.1, white)
  }
  // Gola de pelo preto espetado na base da esfera
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * Math.PI * 2
    const rx = Math.cos(angle) * 6.9
    const rz = Math.sin(angle) * 5.5
    tube(head, [[rx * 0.82, -6.4, rz * 0.82], [rx, -8.6 - (i % 3) * 0.5, rz]], 0.72, 0.16, black)
  }

  // Tronco curto e escuro sob a esfera, quase todo escondido pela gola
  const torso = ellipsoid(new VoxelGrid(), [0, 0, -0.4], [6.2, 4.2, 5.2], blueDark)
  ellipsoid(torso, [0, -1.6, 2.6], [4.4, 2.8, 2.8], blue)

  // Asa de morcego grande e recortada, com flap menor embaixo
  const batWing = (side: number) => {
    const grid = new VoxelGrid()
    const zAt = (x: number) => -Math.floor(x * 0.16)
    membrane(
      grid,
      side,
      [
        [0, 4.5], [4.5, 8.4], [11, 10.8], [16.5, 11.6], [22.5, 9],
        [14.5, 3.8], [17.5, 0.2], [11, 1.8], [12, -4.4],
        [6.5, -1.2], [5.5, -7], [2.5, -2.6], [0, -1.5],
      ],
      zAt,
      (x, y) => (y > 7.6 - x * 0.08 ? blue : x < 4 ? blueDark : wingMembrane)
    )
    // Flap secundário menor sob a asa principal
    membrane(
      grid,
      side,
      [[0.5, -2.8], [5.5, -4.4], [9, -7.6], [4.6, -7.4], [5.6, -10.6], [1.6, -7.2], [0.2, -5]],
      zAt,
      () => wingDark
    )
    // Nervuras escuras do ombro até as pontas da membrana
    for (const [tx, ty] of [[20, 9.4], [17.2, 1], [12.2, -3.2], [6.2, -5.8]] as const) {
      tube(grid, [[side * 0.6, 3.6, 0.6], [side * tx * 0.55, (3.6 + ty) / 2 + 1.2, zAt(tx * 0.55) + 0.6], [side * tx, ty, zAt(tx) + 0.6]], 0.55, 0.3, navy)
    }
    tube(grid, [[side * 0.4, 4.6, 0.4], [side * 10, 10.2, zAt(10) + 0.4], [side * 20.2, 9.4, zAt(20) + 0.4]], 0.8, 0.4, blueDark)
    return grid
  }

  // Perna clara com pé de dois dedos e garras vermelhas grandes
  const clawFoot = (side: number) => {
    const grid = new VoxelGrid()
    tube(grid, [[0, 0.8, 0], [side * 0.6, -1.9, 0.6], [side * 0.8, -3.9, 1.3]], 1.9, 1.5, pale)
    ellipsoid(grid, [side * 0.8, -4.3, 2.1], [2.6, 1.35, 2.7], pale)
    for (const toe of [-1.3, 1.3]) {
      const tx = side * 0.8 + toe
      tube(grid, [[tx, -4.4, 3.4], [tx + toe * 0.22, -4.8, 5.7]], 1.1, 0.88, paleLight)
      tube(
        grid,
        [[tx + toe * 0.22, -4.8, 5.3], [tx + toe * 0.34, -5.6, 7.7], [tx + toe * 0.4, -6.7, 9]],
        0.95,
        0.14,
        (t) => (t > 0.82 ? redDark : red)
      )
    }
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 9.2, -0.4], torso)
      const h = add(t, [0, 5.2, 0.6], head)
      const jaw = add(h, [0, -6.1, 4.4], ellipsoid(new VoxelGrid(), [0, 0, 0], [3.9, 1.15, 2.3], pale))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [new Group(), new Group()],
        legs: [add(body, [4.3, 6.7, 1.2], clawFoot(1)), add(body, [-4.3, 6.7, 1.2], clawFoot(-1))],
        wings: [named(add(t, [5.2, 6.2, -3.2], batWing(1)), 'bat-wings'), add(t, [-5.2, 6.2, -3.2], batWing(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -3.4, 8.6],
      chest: [0, 12.2, 8.6],
      grip: [0, 0.5, 7.6],
      special: createVoxelBipedProjectile({
        // Seringa do Pico Darts: agulha, corpo claro com líquido vermelho
        grid: (() => {
          const syringe = new VoxelGrid()
          syringe.box(-1, -1, -2, 1, 1, 3, '#E8EDF4').box(0, 0, -1, 0, 0, 3, red)
            .box(-2, -2, -3, 2, 2, -3, '#9AA7BC').box(-1, -1, -5, 1, 1, -4, '#C7D0DE')
            .set(0, 0, 4, '#9AA7BC').set(0, 0, 5, '#C7D0DE').set(0, 0, 6, '#E8EDF4').set(0, 0, 7, '#FFFFFF')
          return syringe
        })(),
        size: size * 1.9,
        colors: ['#FFFFFF', '#D63A35', '#41598C'],
        joint: 'torso',
        origins: [[0, 0.45, 0.55]],
        range: 0.92,
        spin: 0,
      }),
    }
  )
}

export function createDevimonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): demônio alto e magro da
  // referência composta (arte oficial de corpo inteiro + New Century +
  // carta): roupa preto-azulada justa, marca do mal laranja/amarela no
  // peito, máscara preta com chifres longos horizontais, olhos vermelhos,
  // parte inferior do rosto pálida com sorriso de dentes, asas enormes
  // rasgadas e furadas com borda azul-petróleo, braços longuíssimos com
  // garras (antebraço direito enrolado em faixa marrom e uma garra
  // vermelha), caveiras no ombro e no joelho esquerdos, cintos com fivelas
  // prateadas e sapatos pontudos com chama laranja.
  const size = 0.038
  const suit = '#1B3049'
  const suitDark = '#101E30'
  const suitLight = '#2A4E73'
  const teal = '#1E6E8C'
  const wingDark = '#0D1A29'
  const skin = '#63788F'
  const skinLight = '#8496AC'
  const pale = '#D5DCE6'
  const black = '#0B1018'
  const red = '#D63A35'
  const redDark = '#8E1F28'
  const orange = '#F07B1D'
  const yellow = '#FFC93C'
  const brown = '#7A4A2B'
  const brownDark = '#57331D'
  const silver = '#B9C4D2'
  const white = '#EFF2F6'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  // Tubo afunilando por pontos de controle (membros, chifres, dedos, garras)
  const tube = (grid: VoxelGrid, points: Pt[], r0: number, r1: number, color: string | ((t: number) => string)) => {
    for (let s = 0; s < points.length - 1; s++) {
      const [x0, y0, z0] = points[s]
      const [x1, y1, z1] = points[s + 1]
      const steps = Math.max(2, Math.ceil(3.4 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))))
      for (let i = 0; i <= steps; i++) {
        const t = (s + i / steps) / (points.length - 1)
        const r = lerp(r0, r1, t)
        ellipsoid(
          grid,
          [lerp(x0, x1, i / steps), lerp(y0, y1, i / steps), lerp(z0, z1, i / steps)],
          [r, r, r],
          typeof color === 'function' ? color(t) : color
        )
      }
    }
    return grid
  }
  // Carimba um padrão de grade inteira num plano z constante
  const stamp = (grid: VoxelGrid, pattern: string[], cx: number, topY: number, z: number, palette: Record<string, string>) => {
    pattern.forEach((row, ry) => {
      row.split('').forEach((ch, rx) => {
        const color = palette[ch]
        if (!color) return
        grid.set(cx + rx - (row.length - 1) / 2, topY - ry, z, color)
      })
    })
  }
  // Caveira clara (ombro e joelho)
  const skull = (grid: VoxelGrid, cx: number, topY: number, z: number) =>
    stamp(
      grid,
      [' WWW ', 'WWWWW', 'WBWBW', 'WWBWW', ' W W '],
      cx,
      topY,
      z,
      { W: pale, B: black }
    )

  // Tronco magro e musculoso: cintura fina, peito largo, abdômen marcado
  const torso = new VoxelGrid()
  const torsoProfile: Array<[number, number, number]> = [
    // [y, raioX, raioZ]
    [-2, 3.9, 2.7], [1, 3.6, 2.6], [4, 3.9, 2.8], [7, 4.6, 3.1],
    [10, 5.3, 3.4], [13, 5.9, 3.4], [15.5, 5.4, 3.1],
  ]
  const profileAt = (y: number): [number, number] => {
    for (let i = 1; i < torsoProfile.length; i++) {
      if (y <= torsoProfile[i][0]) {
        const [y0, rx0, rz0] = torsoProfile[i - 1]
        const [y1, rx1, rz1] = torsoProfile[i]
        const t = (y - y0) / (y1 - y0)
        return [lerp(rx0, rx1, t), lerp(rz0, rz1, t)]
      }
    }
    const last = torsoProfile[torsoProfile.length - 1]
    return [last[1], last[2]]
  }
  for (let y = -2; y <= 15; y++) {
    const [rx, rz] = profileAt(y)
    for (let x = -6; x <= 6; x++) {
      for (let z = -4; z <= 4; z++) {
        if ((x / rx) ** 2 + (z / rz) ** 2 > 1) continue
        let color = suit
        if (z > 1.4 && Math.abs(x) < rx - 1.6) color = suitLight
        if (Math.abs(x) > rx - 1 || z < -1.6) color = suitDark
        // Sulcos do abdômen e linha central do peito
        if (z > rz - 1.1 && y >= 3 && y <= 8 && (x === 0 || y % 2 === 0)) color = suitDark
        torso.set(x, y, z, color)
      }
    }
  }
  // Peitorais salientes
  ellipsoid(torso, [2.6, 12.2, 2.2], [2.7, 2.3, 1.7], suitLight)
  ellipsoid(torso, [-2.6, 12.2, 2.2], [2.7, 2.3, 1.7], suitLight)
  // Marca do mal no peito: caveira-morcego laranja com núcleo amarelo
  stamp(
    torso,
    [
      'OO     OO',
      'OYOOOOOYO',
      ' OOYYYOO ',
      '   OYO   ',
      '    O    ',
    ],
    0,
    14.8,
    4.1,
    { O: orange, Y: yellow, B: redDark }
  )
  // Cinto largo preto com fivela prateada dupla
  for (let y = 0; y <= 2; y++) {
    const [rx, rz] = profileAt(y)
    for (let x = -6; x <= 6; x++) {
      for (let z = -4; z <= 4; z++) {
        const d = (x / (rx + 0.45)) ** 2 + (z / (rz + 0.45)) ** 2
        if (d > 1 || d < 0.55) continue
        torso.set(x, y, z, black)
      }
    }
  }
  stamp(torso, ['SSSS', 'S  S', 'SSSS'], 0, 2, 3.6, { S: silver })
  torso.set(0, 1, 3.7, silver)
  // Pescoço curto e gola alta
  ellipsoid(torso, [0, 16.4, 0], [2, 2.6, 1.9], suitDark)

  // Cabeça: máscara preta, chifres horizontais longos, rosto pálido embaixo
  const head = new VoxelGrid()
  const headRx = 4.3
  const headRy = 5.4
  const headRz = 3.9
  for (let x = -5; x <= 5; x++) {
    for (let y = -5; y <= 6; y++) {
      for (let z = -4; z <= 4; z++) {
        // Crânio alongado afinando no queixo pontudo
        const taper = y < -1 ? 1 - (-1 - y) * 0.16 : 1
        if ((x / (headRx * taper)) ** 2 + (y / headRy) ** 2 + (z / (headRz * taper)) ** 2 > 1) continue
        let color = suitDark
        if (y > 2.4 && z > 0) color = suit
        if (y < 0.2 && z > 0.2) color = pale
        if (y < -2.6 && z > 0) color = skinLight
        head.set(x, y, z, color)
      }
    }
  }
  const faceZ = (x: number, y: number) =>
    headRz * Math.sqrt(Math.max(0.05, 1 - (x / headRx) ** 2 - (y / headRy) ** 2)) + 0.35
  for (const side of [-1, 1]) {
    // Chifre longo saindo para o lado, levemente para cima e para trás
    tube(
      head,
      [
        [side * 3, 4.2, 0.6],
        [side * 7.5, 5, 0.2],
        [side * 12, 6, -0.4],
        [side * 15.4, 7.2, -0.8],
      ],
      1.45,
      0.2,
      (t) => (t < 0.6 ? suitLight : suit)
    )
    // Orelha pontuda sob o chifre
    tube(head, [[side * 3.1, 0.6, -0.4], [side * 5.2, 1.7, -1]], 0.95, 0.14, suitDark)
    // Olho vermelho inclinado sob a máscara
    stamp(head, ['RR', ' R'], side * 1.8, 1.5, faceZ(side * 1.8, 1.2) + 0.3, { R: red })
    head.set(side * 1.8, 1.3, faceZ(side * 1.8, 1.3) + 0.55, '#FF7A6B')
    // Sobrancelha angular da máscara
    tube(head, [[side * 0.7, 2.9, faceZ(side * 0.7, 2.9)], [side * 3.1, 2.2, faceZ(side * 3.1, 2.2)]], 0.5, 0.42, black)
  }
  // Sorriso largo de dentes na parte pálida
  for (let x = -2.5; x <= 2.5; x += 0.45) {
    const k = (Math.abs(x) / 2.5) ** 2
    const top = -1.5 + k * 0.8
    const bottom = -2.6 + k * 1.2
    for (let y = bottom; y <= top; y += 0.45) {
      head.set(x, y, faceZ(x, y) + 0.35, '#2A1420')
    }
  }
  // Faixa de dentes brancos atravessando o sorriso
  stamp(head, ['W W W W', ' WWWWW '], 0, -1.7, faceZ(0, -2.1) + 0.85, { W: white })
  for (const x of [-1.7, -0.6, 0.6, 1.7]) {
    tube(head, [[x, -1.35, faceZ(x, -1.7) + 0.55], [x, -2.45, faceZ(x, -2.6) + 0.55]], 0.4, 0.1, white)
  }
  for (const side of [-1, 1]) {
    const x = side * 2.45
    tube(head, [[x, -0.55, faceZ(x, -0.9) + 0.45], [x, -1.95, faceZ(x, -2.2) + 0.45]], 0.42, 0.08, white)
  }
  // Nariz pequeno e queixo pontudo
  ellipsoid(head, [0, -0.6, 3.5], [0.65, 0.8, 0.7], skinLight)
  tube(head, [[0, -3.6, 1.6], [0, -5.3, 1.1]], 1.05, 0.18, skinLight)

  // Braço longuíssimo e fino; o direito (side -1) tem o antebraço enrolado
  // em faixa marrom e uma garra vermelha, como na referência
  const longArm = (side: number) => {
    const grid = new VoxelGrid()
    const bandaged = side < 0
    // Ombro e braço superior justo
    ellipsoid(grid, [side * 0.8, -0.6, 0], [2.5, 2.9, 2.5], suit)
    tube(grid, [[side * 1.2, -1.5, 0], [side * 2.2, -8, 0.4], [side * 2.7, -14, 0.9]], 1.95, 1.45, suit)
    tube(grid, [[side * 1.2, -1.5, 1.6], [side * 2.2, -8, 2], [side * 2.7, -14, 2.4]], 0.55, 0.42, suitLight)
    if (side > 0) stamp(grid, [' WW ', 'WBWW', 'WWBW', ' W  '], side * 1.8, -1.2, 2.5, { W: pale, B: black })
    // Antebraço: faixa marrom enrolada ou roupa com tiras no pulso
    tube(
      grid,
      [[side * 2.7, -14, 0.9], [side * 3.2, -20, 1.5], [side * 3.5, -25.5, 2.1]],
      1.5,
      1.25,
      bandaged ? brown : suit
    )
    if (bandaged) {
      for (let i = 0; i < 6; i++) {
        const y = -15.2 - i * 1.75
        const x = side * (2.78 + i * 0.13)
        const z = 0.98 + i * 0.19
        for (let a = 0; a < 10; a++) {
          const angle = (a / 10) * Math.PI * 2
          grid.set(x + Math.cos(angle) * 1.62, y + Math.sin(angle) * 0.35, z + Math.sin(angle) * 1.62, i % 2 ? brownDark : brown)
        }
      }
    } else {
      for (const y of [-22.6, -24.4]) {
        for (let a = 0; a < 10; a++) {
          const angle = (a / 10) * Math.PI * 2
          grid.set(side * 3.42 + Math.cos(angle) * 1.55, y, 1.95 + Math.sin(angle) * 1.55, brown)
        }
      }
      grid.set(side * 3.42, -23.5, 3.6, silver)
    }
    // Mão grande cinza-azulada com dedos longos de garra
    ellipsoid(grid, [side * 3.6, -27.6, 2.4], [2.5, 2.9, 1.7], bandaged ? brownDark : skin)
    ellipsoid(grid, [side * 3.6, -28.6, 3.1], [2.2, 2.1, 1.3], skin)
    for (const [off, len] of [[-1.9, 6.4], [-0.65, 7.6], [0.65, 7.2], [1.9, 5.8]] as const) {
      const fx = side * 3.6 + off
      const isRedClaw = bandaged && off === 0.65
      tube(
        grid,
        [
          [fx, -29.6, 3.2],
          [fx + off * 0.34, -29.6 - len * 0.55, 3.9],
          [fx + off * 0.5, -29.6 - len, 3.4],
        ],
        0.72,
        0.13,
        (t) => (isRedClaw && t > 0.42 ? red : t > 0.72 ? suitDark : skin)
      )
    }
    // Polegar interno
    tube(
      grid,
      [
        [side * 1.6, -27.8, 3.2],
        [side * 0.4, -30.6, 4],
        [side * 0.9, -33.6, 3.7],
      ],
      0.7,
      0.14,
      (t) => (t > 0.72 ? suitDark : skin)
    )
    return grid
  }

  // Perna longa e fina com tiras marrons na canela e sapato pontudo
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    tube(grid, [[0, 0.5, 0], [side * 0.5, -7, 0.3], [side * 0.7, -13.5, 0.6]], 2.35, 1.75, suit)
    tube(grid, [[0, 0.5, 1.9], [side * 0.5, -7, 2.1], [side * 0.7, -13.5, 2.3]], 0.6, 0.45, suitLight)
    // Joelho com caveira na perna esquerda
    ellipsoid(grid, [side * 0.7, -14.2, 0.9], [1.95, 2.1, 1.95], suit)
    if (side > 0) skull(grid, side * 0.7, -12.4, 2.9)
    // Canela fina
    tube(grid, [[side * 0.7, -14.5, 0.6], [side * 0.8, -21, 0.7], [side * 0.8, -26.5, 0.9]], 1.55, 1.2, suit)
    // Tiras marrons com fivelas na canela e coxa
    for (const [y, cx, r] of [[-6.5, side * 0.45, 2.2], [-19.5, side * 0.78, 1.62], [-23.5, side * 0.8, 1.48]] as const) {
      for (let a = 0; a < 12; a++) {
        const angle = (a / 12) * Math.PI * 2
        grid.set(cx + Math.cos(angle) * r, y, 0.65 + Math.sin(angle) * r, brown)
        grid.set(cx + Math.cos(angle) * r, y - 0.9, 0.65 + Math.sin(angle) * r, brownDark)
      }
      grid.set(cx, y - 0.45, 0.65 + r + 0.25, silver)
    }
    // Sapato longo e pontudo com chama laranja no peito do pé
    ellipsoid(grid, [side * 0.8, -28.6, 2.6], [1.85, 1.55, 4.4], suitDark)
    tube(grid, [[side * 0.8, -29, 5.6], [side * 0.8, -29.7, 9.2]], 1.45, 0.35, suitDark)
    ellipsoid(grid, [side * 0.8, -27.9, 4.6], [1.5, 1.05, 2.3], suit)
    stamp(
      grid,
      [' O ', 'OYO', 'OYO', ' O '],
      side * 0.8,
      -26.9,
      6.1,
      { O: orange, Y: yellow }
    )
    for (const z of [1.6, 3.4]) {
      for (let x = -1.7; x <= 1.7; x += 0.55) {
        grid.set(side * 0.8 + x, -27.5 - Math.abs(x) * 0.22, z, silver)
      }
    }
    return grid
  }

  // Asa enorme rasgada: membrana escura furada, borda azul-petróleo e
  // pontas irregulares embaixo, como na referência
  const batWing = (side: number) => {
    const grid = new VoxelGrid()
    const polygon: Array<[number, number]> = [
      [0, 6], [5, 15], [11, 22.5], [17, 26.5], [21.5, 24], [20, 15],
      [23, 7], [19.5, 1], [22, -8], [17, -5], [18.5, -15], [13.5, -9.5],
      [13, -19], [8.5, -11], [7, -20.5], [3.5, -12], [1.5, -17], [0, -8],
    ]
    // Furos da membrana (centro x/y e raios)
    const holes: Array<[number, number, number, number]> = [
      [9, 13, 2.1, 4.6], [14.5, 17.5, 1.8, 3.8], [17.5, 8, 1.7, 3.4],
      [11, 2, 2, 4.2], [15, -6, 1.6, 3.2], [7.5, -6.5, 1.5, 3.4],
      [12.5, -13, 1.3, 2.6], [5.5, 5, 1.3, 2.8],
    ]
    const xs = polygon.map((p) => p[0])
    const ys = polygon.map((p) => p[1])
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.5) {
        let inside = false
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
          const [xi, yi] = polygon[i]
          const [xj, yj] = polygon[j]
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
        }
        if (!inside) continue
        if (holes.some(([hx, hy, hrx, hry]) => ((x - hx) / hrx) ** 2 + ((y - hy) / hry) ** 2 < 1)) continue
        const z = -Math.floor(x * 0.22)
        // Borda superior e veios em azul-petróleo, membrana quase preta
        const topEdge = y > 21 - Math.abs(x - 16) * 0.55
        const vein = Math.abs(y - (6 + x * 0.95)) < 1.1 || Math.abs(y - (2 + x * 0.35)) < 0.9
        const color = topEdge ? suit : vein ? suitDark : x < 4 ? suitDark : wingDark
        grid.set(side * x, y, z, color).set(side * x, y, z - 1, wingDark)
      }
    }
    // Braço da asa do ombro até a ponta superior
    tube(
      grid,
      [
        [0, 5.5, 0.6],
        [side * 8, 17.5, -1.2],
        [side * 16.5, 25.6, -3],
        [side * 20.8, 23.4, -3.8],
      ],
      1.35,
      0.55,
      (t) => (t > 0.7 ? teal : suitLight)
    )
    // Garra na articulação superior da asa
    tube(grid, [[side * 16.5, 25.8, -2.6], [side * 18.6, 28.6, -2.2]], 0.62, 0.12, suitDark)
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 30, 0], torso)
      const h = add(t, [0, 19.4, 0.4], head)
      const jaw = add(h, [0, -4.2, 1.2], ellipsoid(new VoxelGrid(), [0, 0, 0], [1.9, 0.8, 1.5], skinLight))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [named(add(t, [5.6, 14.2, 0.2], longArm(1)), 'death-claws'), add(t, [-5.6, 14.2, 0.2], longArm(-1))],
        legs: [add(body, [3.1, 30, 0], leg(1)), add(body, [-3.1, 30, 0], leg(-1))],
        wings: [add(t, [3.4, 13.5, -2.8], batWing(1)), add(t, [-3.4, 13.5, -2.8], batWing(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -1.6, 5.2],
      chest: [0, 42, 6.5],
      grip: [0, 6, 7.5],
      special: createVoxelBipedProjectile({
        // Garra de energia sombria do Death Claw
        grid: (() => {
          const claw = new VoxelGrid()
          ellipsoid(claw, [0, 0, 0], [2.6, 2.6, 2.2], '#3B1D5E')
          ellipsoid(claw, [0, 0, 1.4], [1.7, 1.7, 1.4], '#6D28A8')
          for (const off of [-1.7, 0, 1.7]) {
            tube(claw, [[off, 0.6, 1.8], [off * 1.25, 0.9, 5.2]], 0.62, 0.12, red)
          }
          return claw
        })(),
        size: size * 1.9,
        colors: ['#FFFFFF', '#A855F7', '#DC2626'],
        joint: 'hand',
        origins: [[0, -0.5, 0.5]],
        range: 0.96,
        spin: 4,
      }),
    }
  )
}

export function createMyotismonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): vampiro alto e esguio da
  // referência composta (Reference Book + settei oficial + New Century +
  // Encounters + modelo Adventure): uniforme militar azul com galões e
  // botões dourados, emblema de morcego vermelho nos ombros, broche
  // morcego dourado com caveirinhas na gola, lenço vermelho, máscara
  // magenta com olhos azuis, cabelo loiro repartido ao meio, orelhas
  // pontudas, capa enorme preta por fora e vermelha por dentro com barra
  // recortada de morcego, gola alta em duas pontas de asa atrás da cabeça,
  // punhos verdes com cravos dourados, mãos cinza de garras longas, cinto
  // preto de fivela dourada e botas altas pretas com caveira prateada.
  const size = 0.038
  const uniform = '#2B4A8F'
  const uniformDark = '#1C3368'
  const uniformLight = '#3D63B5'
  const capeBlack = '#17141F'
  const capeRed = '#C8102E'
  const capeRedDark = '#8E0C24'
  const maskRed = '#C21847'
  const maskPink = '#E04A72'
  const skin = '#C9D4E4'
  const skinShadow = '#9FB0C9'
  const blond = '#E8B93C'
  const blondDark = '#C08F1E'
  const gold = '#D9A62E'
  const goldLight = '#F2C94C'
  const green = '#5C8A2E'
  const greenDark = '#40631E'
  const grey = '#6E7683'
  const greyDark = '#454B57'
  const black = '#101016'
  const silver = '#C7CEDA'
  const white = '#F4F2EA'
  const eyeBlue = '#2E9BD6'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  // Tubo afunilando por pontos de controle (membros, dedos, garras, presas)
  const tube = (grid: VoxelGrid, points: Pt[], r0: number, r1: number, color: string | ((t: number) => string)) => {
    for (let s = 0; s < points.length - 1; s++) {
      const [x0, y0, z0] = points[s]
      const [x1, y1, z1] = points[s + 1]
      const steps = Math.max(2, Math.ceil(3.4 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))))
      for (let i = 0; i <= steps; i++) {
        const t = (s + i / steps) / (points.length - 1)
        const r = lerp(r0, r1, t)
        ellipsoid(
          grid,
          [lerp(x0, x1, i / steps), lerp(y0, y1, i / steps), lerp(z0, z1, i / steps)],
          [r, r, r],
          typeof color === 'function' ? color(t) : color
        )
      }
    }
    return grid
  }
  // Carimba um padrão de grade inteira num plano z constante
  const stamp = (grid: VoxelGrid, pattern: string[], cx: number, topY: number, z: number, palette: Record<string, string>) => {
    pattern.forEach((row, ry) => {
      row.split('').forEach((ch, rx) => {
        const color = palette[ch]
        if (!color) return
        grid.set(cx + rx - (row.length - 1) / 2, topY - ry, z, color)
      })
    })
  }
  // Caveirinha clara de olhos vermelhos (gola e bota)
  const skull = (grid: VoxelGrid, cx: number, topY: number, z: number, eye: string) =>
    stamp(grid, [' WWW ', 'WWWWW', 'WRWRW', 'WWBWW', ' W W '], cx, topY, z, { W: silver, R: eye, B: black })

  // Tronco esguio de uniforme: peito largo, cintura fina, saia do casaco
  const torso = new VoxelGrid()
  const torsoProfile: Array<[number, number, number]> = [
    // [y, raioX, raioZ]
    [-6, 5.2, 3.3], [-3, 4.6, 3], [0, 3.9, 2.7], [3, 4, 2.8], [6, 4.6, 3.1],
    [9, 5.4, 3.4], [12, 5.9, 3.4], [14.5, 5.5, 3.1], [16, 4.6, 2.7],
  ]
  const profileAt = (y: number): [number, number] => {
    for (let i = 1; i < torsoProfile.length; i++) {
      if (y <= torsoProfile[i][0]) {
        const [y0, rx0, rz0] = torsoProfile[i - 1]
        const [y1, rx1, rz1] = torsoProfile[i]
        const t = (y - y0) / (y1 - y0)
        return [lerp(rx0, rx1, t), lerp(rz0, rz1, t)]
      }
    }
    const last = torsoProfile[torsoProfile.length - 1]
    return [last[1], last[2]]
  }
  for (let y = -6; y <= 16; y++) {
    const [rx, rz] = profileAt(y)
    for (let x = -7; x <= 7; x++) {
      for (let z = -4; z <= 4; z++) {
        if ((x / rx) ** 2 + (z / rz) ** 2 > 1) continue
        let color = uniform
        if (z > 1.4 && Math.abs(x) < rx - 1.6) color = uniformLight
        if (Math.abs(x) > rx - 1 || z < -1.6) color = uniformDark
        torso.set(x, y, z, color)
      }
    }
  }
  // Galões dourados em V no peito descendo até a saia do casaco
  for (const side of [-1, 1]) {
    tube(torso, [[side * 4.6, 14.6, 2.6], [side * 3.9, 10, 3.5], [side * 3.2, 5, 3.3], [side * 2.4, 0.5, 3]], 0.52, 0.52, gold)
    tube(torso, [[side * 2.4, -1.5, 3.1], [side * 2.9, -5.6, 3.2]], 0.52, 0.52, gold)
    // Botões dourados em duas fileiras
    for (const by of [12.4, 9.4, 6.4]) {
      ellipsoid(torso, [side * 2.2, by, 3.6], [0.88, 0.88, 0.55], goldLight)
    }
    ellipsoid(torso, [side * 1.7, -3.4, 3.35], [0.65, 0.65, 0.45], goldLight)
  }
  // Lenço vermelho no pescoço
  ellipsoid(torso, [0, 16.6, 1.6], [1.9, 2.2, 1.6], capeRed)
  tube(torso, [[0, 15.6, 2.9], [0, 13.4, 3.6]], 0.95, 0.4, maskRed)
  // Broche morcego dourado de asas largas no peito
  for (const side of [-1, 1]) {
    tube(torso, [[side * 0.8, 15.4, 4], [side * 6, 16.6, 3.7], [side * 11.5, 18.2, 3]], 1.25, 0.16, (t) => (t < 0.5 ? goldLight : gold))
    tube(torso, [[side * 2.2, 14.6, 3.6], [side * 5.8, 14.2, 3]], 0.55, 0.2, gold)
    // Caveirinha branca na gola, ao lado do broche
    stamp(torso, ['WWW', 'WRW', ' W '], side * 4.4, 17.8, 2.9, { W: silver, R: capeRed })
    // Garras do broche penduradas
    tube(torso, [[side * 1.1, 13.9, 3.8], [side * 1.7, 12.7, 3.8]], 0.34, 0.1, gold)
  }
  ellipsoid(torso, [0, 15.1, 3.9], [1.55, 1.45, 0.9], goldLight)
  stamp(torso, ['R R', ' B '], 0, 15.6, 4.9, { R: capeRed, B: black })
  // Cinto preto largo com fivela dourada dupla
  for (let y = 0; y <= 2; y++) {
    const [rx, rz] = profileAt(y)
    for (let x = -6; x <= 6; x++) {
      for (let z = -4; z <= 4; z++) {
        const d = (x / (rx + 0.5)) ** 2 + (z / (rz + 0.5)) ** 2
        if (d > 1 || d < 0.5) continue
        torso.set(x, y, z, black)
      }
    }
  }
  stamp(torso, ['GGGG', 'G  G', 'GGGG', 'G  G', 'GGGG'], 0, 2.6, 3.65, { G: gold })
  for (const side of [-1, 1]) torso.set(side * 3.4, 1, 2.9, gold)
  // Fivelas douradas penduradas na saia do casaco
  for (const side of [-1, 1]) {
    tube(torso, [[side * 4.7, -0.5, 2.2], [side * 5.3, -3.4, 2]], 0.7, 0.7, black)
    stamp(torso, ['GG', 'GG'], side * 5.1, -1.6, 2.95, { G: goldLight })
  }
  // Pescoço pálido
  ellipsoid(torso, [0, 17.2, 0.2], [1.8, 2.4, 1.7], skin)

  // Capa enorme: preta por fora, vermelha por dentro, barra recortada em
  // pontas de morcego, abrindo para os lados atrás do corpo
  const cape = new VoxelGrid()
  const capeHalfWidth = (y: number) => {
    // y de 18 (ombros) até -46 (barra perto do chão)
    const t = (18 - y) / 47
    return 8 + t * 17
  }
  const capeBottom = (x: number) => {
    // Barra em pontas triangulares de asa de morcego
    const wave = Math.abs(((Math.abs(x) / 7.5) % 2) - 1)
    return -29 + wave * 7 - Math.abs(x) * 0.1
  }
  for (let y = -29; y <= 18; y++) {
    const half = capeHalfWidth(y)
    for (let x = -24; x <= 24; x++) {
      if (Math.abs(x) > half) continue
      if (y < capeBottom(x)) continue
      // A capa curva para a frente nas bordas laterais
      const edge = Math.abs(x) / half
      const z = -3.4 - (1 - edge * edge) * 2.2 + edge * edge * 5.5 - Math.max(0, 4 - y) * 0.045
      const fold = Math.sin(x * 0.85) > 0.55
      cape.set(x, y, z, fold ? capeRedDark : capeRed)
      cape.set(x, y, z - 1.1, capeBlack)
    }
  }
  // Gola alta em duas pontas de asa atrás da cabeça: preta por fora,
  // vermelha por dentro, com recorte em V no topo
  for (const side of [-1, 1]) {
    const polygon: Array<[number, number]> = [
      [1.5, 15], [5, 23], [8.5, 30], [11.5, 36], [13, 39.5], [12, 32],
      [14.5, 29], [12.5, 24.5], [14, 19], [9.5, 16], [5, 14.5],
    ]
    const xs = polygon.map((p) => p[0])
    const ys = polygon.map((p) => p[1])
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.5) {
        let inside = false
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
          const [xi, yi] = polygon[i]
          const [xj, yj] = polygon[j]
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
        }
        if (!inside) continue
        const z = -3.2 - x * 0.16
        const inner = x < 8.5
        cape.set(side * x, y, z, inner ? capeRedDark : capeBlack)
        cape.set(side * x, y, z - 1.1, capeBlack)
        if (inner) cape.set(side * x, y, z + 0.9, capeRed)
      }
    }
    // Nervura da gola
    tube(cape, [[side * 3, 17, -3.4], [side * 8, 28, -4.4], [side * 12.4, 38.5, -5]], 0.6, 0.25, capeBlack)
  }

  // Cabeça pálida: máscara magenta, olhos azuis, cabelo loiro repartido
  const head = new VoxelGrid()
  const headRx = 4.1
  const headRy = 5.2
  const headRz = 3.8
  for (let x = -5; x <= 5; x++) {
    for (let y = -5; y <= 6; y++) {
      for (let z = -4; z <= 4; z++) {
        const taper = y < -1 ? 1 - (-1 - y) * 0.15 : 1
        if ((x / (headRx * taper)) ** 2 + (y / headRy) ** 2 + (z / (headRz * taper)) ** 2 > 1) continue
        let color = skin
        if (z < -1.4 || Math.abs(x) > 3.4) color = skinShadow
        if (y < -3 && z > 0) color = skinShadow
        head.set(x, y, z, color)
      }
    }
  }
  const faceZ = (x: number, y: number) =>
    headRz * Math.sqrt(Math.max(0.05, 1 - (x / headRx) ** 2 - (y / headRy) ** 2)) + 0.35
  // Máscara magenta cobrindo os olhos, descendo em ponta no nariz
  for (let x = -3.6; x <= 3.6; x += 0.5) {
    for (let y = -0.6; y <= 3.4; y += 0.5) {
      const top = 3.3 - Math.abs(x) * 0.22
      const bottom = 0.4 - (1 - Math.abs(x) / 3.6) * 1.1
      if (y > top || y < bottom) continue
      head.set(x, y, faceZ(x, y) + 0.3, Math.abs(x) < 1.4 ? maskPink : maskRed)
    }
  }
  for (const side of [-1, 1]) {
    // Ponta lateral da máscara subindo para a têmpora
    tube(head, [[side * 3.3, 2.6, faceZ(side * 3.3, 2.6)], [side * 4.4, 4.6, 1.6]], 0.62, 0.14, maskRed)
    // Olho azul inclinado sobre a máscara
    stamp(head, ['EE', 'E '], side * 1.9, 2.2, faceZ(side * 1.9, 1.9) + 0.75, { E: eyeBlue })
    head.set(side * 1.9, 2, faceZ(side * 1.9, 2) + 1.05, white)
    // Orelha pontuda pálida
    tube(head, [[side * 3.6, 0.8, -0.2], [side * 6.1, 2.1, -0.7]], 1.05, 0.14, skin)
    tube(head, [[side * 4, 0.9, 0.5], [side * 5.6, 1.9, 0.2]], 0.5, 0.12, maskPink)
  }
  // Cabelo loiro penteado para trás, repartido ao meio, com mechas na testa
  for (let x = -4.4; x <= 4.4; x++) {
    for (let y = 2.8; y <= 7; y++) {
      for (let z = -4.4; z <= 4; z++) {
        if ((x / 4.45) ** 2 + ((y - 3.4) / 3.6) ** 2 + ((z + 0.5) / 4.1) ** 2 > 1) continue
        if (z > 1.6 && y < 4.6 && Math.abs(x) > 0.8) continue
        const strand = Math.abs(((x + 4.4) % 1.6) - 0.8) < 0.34
        head.set(x, y, z, strand ? blondDark : blond)
      }
    }
  }
  for (const side of [-1, 1]) {
    // Mecha loira caindo ao lado do rosto e costeletas
    tube(head, [[side * 0.7, 5.4, 3.4], [side * 2.6, 4.2, 3.3], [side * 3.7, 1.8, 2.6], [side * 3.9, -0.6, 2.2]], 0.78, 0.3, blond)
    tube(head, [[side * 3.9, 2.4, 1.2], [side * 4.2, -1.8, 0.9]], 0.85, 0.4, blondDark)
    // Cabelo longo atrás dos ombros
    tube(head, [[side * 2.8, 3.6, -3.2], [side * 3.6, -1, -3.8], [side * 3.4, -5.5, -3.6]], 1.25, 0.55, blondDark)
  }
  // Sorriso de vampiro com presas
  for (let x = -1.9; x <= 1.9; x += 0.45) {
    const k = (Math.abs(x) / 1.9) ** 2
    const top = -2.35 + k * 0.65
    const bottom = -3.05 + k * 1.05
    for (let y = bottom; y <= top; y += 0.45) {
      head.set(x, y, faceZ(x, y) + 0.3, '#4A1030')
    }
  }
  stamp(head, ['W   W'], 0, -2.35, faceZ(0, -2.35) + 0.7, { W: white })
  for (const side of [-1, 1]) {
    const x = side * 1.55
    tube(head, [[x, -1.9, faceZ(x, -2.2) + 0.5], [x, -3.5, faceZ(x, -3.2) + 0.45]], 0.42, 0.08, white)
  }
  // Nariz afilado e queixo pontudo
  ellipsoid(head, [0, -1.3, 3.6], [0.6, 0.85, 0.7], skinShadow)
  tube(head, [[0, -3.8, 1.7], [0, -5.4, 1.2]], 1, 0.18, skin)

  // Braço de uniforme com emblema de morcego vermelho no ombro, punho
  // verde largo com cravos dourados e mão cinza de garras longas
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [side * 0.9, -0.8, 0], [2.9, 3.3, 2.9], uniform)
    // Emblema de morcego vermelho no ombro
    stamp(
      grid,
      ['R   R', 'RR RR', ' RRR ', ' R R '],
      side * 1.1,
      0.6,
      2.95,
      { R: maskRed }
    )
    tube(grid, [[side * 1.4, -2, 0], [side * 2.4, -9, 0.4], [side * 3, -15.5, 0.9]], 2.15, 1.7, uniform)
    tube(grid, [[side * 1.4, -2, 1.9], [side * 2.4, -9, 2.3], [side * 3, -15.5, 2.7]], 0.55, 0.45, uniformLight)
    // Antebraço
    tube(grid, [[side * 3, -15.5, 0.9], [side * 3.5, -21, 1.5]], 1.7, 1.55, uniform)
    // Punho verde largo com cravos dourados
    tube(grid, [[side * 3.5, -20.6, 1.5], [side * 3.9, -25.6, 2]], 2.15, 2.3, green)
    for (const [dy, r] of [[-21.4, 2.32], [-24.8, 2.48]] as const) {
      for (let a = 0; a < 12; a++) {
        const angle = (a / 12) * Math.PI * 2
        grid.set(side * 3.7 + Math.cos(angle) * r, dy, 1.75 + Math.sin(angle) * r, greenDark)
      }
    }
    for (const off of [-1.7, 0, 1.7]) {
      ellipsoid(grid, [side * 3.85 + off, -23.1, 3.9], [0.52, 0.52, 0.42], goldLight)
    }
    // Mão cinza com dedos longos de garra preta
    ellipsoid(grid, [side * 4, -27.4, 2.3], [2.3, 2.7, 1.6], grey)
    ellipsoid(grid, [side * 4, -28.3, 3], [2, 1.9, 1.2], greyDark)
    for (const [off, len] of [[-1.8, 6.8], [-0.6, 8], [0.6, 7.6], [1.8, 6.2]] as const) {
      const fx = side * 4 + off
      tube(
        grid,
        [
          [fx, -29.4, 3.1],
          [fx + off * 0.34, -29.4 - len * 0.55, 3.8],
          [fx + off * 0.52, -29.4 - len, 3.3],
        ],
        0.7,
        0.12,
        (t) => (t > 0.66 ? black : grey)
      )
    }
    tube(
      grid,
      [
        [side * 2.1, -27.6, 3.1],
        [side * 0.9, -30.4, 3.9],
        [side * 1.4, -33.4, 3.6],
      ],
      0.68,
      0.13,
      (t) => (t > 0.66 ? black : grey)
    )
    return grid
  }

  // Perna de calça azul com bota alta preta e caveira prateada no peito do pé
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    tube(grid, [[0, 0.5, 0], [side * 0.5, -7, 0.3], [side * 0.7, -13, 0.6]], 2.5, 1.95, uniform)
    tube(grid, [[0, 0.5, 2.1], [side * 0.5, -7, 2.3], [side * 0.7, -13, 2.5]], 0.55, 0.45, uniformLight)
    ellipsoid(grid, [side * 0.7, -13.8, 0.7], [2, 2.1, 2], uniform)
    // Cano alto da bota preta
    tube(grid, [[side * 0.7, -14, 0.6], [side * 0.8, -20, 0.7], [side * 0.8, -25.5, 0.9]], 2.25, 2.05, black)
    for (let a = 0; a < 14; a++) {
      const angle = (a / 14) * Math.PI * 2
      grid.set(side * 0.72 + Math.cos(angle) * 2.42, -14.6, 0.62 + Math.sin(angle) * 2.42, greyDark)
    }
    // Pé da bota com caveira prateada
    ellipsoid(grid, [side * 0.8, -27.8, 2.4], [2.15, 1.9, 4.6], black)
    tube(grid, [[side * 0.8, -28.4, 5.8], [side * 0.8, -29.2, 8.6]], 1.7, 0.6, black)
    ellipsoid(grid, [side * 0.8, -26.9, 4.2], [1.8, 1.2, 2.6], greyDark)
    stamp(grid, [' WWW ', 'WBWBW', 'WWBWW', ' W W '], side * 0.8, -26.2, 6.2, { W: silver, B: black })
    return grid
  }

  // Morcego pequeno do especial (Grisly Wing): corpo preto, asas abertas,
  // olhos vermelhos e presas
  const bat = () => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, 0, 0], [1.7, 2.1, 1.5], capeBlack)
    ellipsoid(grid, [0, 1.9, 0.3], [1.45, 1.3, 1.3], greyDark)
    for (const side of [-1, 1]) {
      tube(grid, [[side * 0.8, 2.9, 0], [side * 1.3, 4.6, -0.2]], 0.55, 0.12, capeBlack)
      grid.set(side * 0.7, 2, 1.55, capeRed)
      // Asa recortada
      const polygon: Array<[number, number]> = [
        [1, 1.6], [4.5, 3.4], [8.5, 3.8], [7, 0.8], [9.5, -1.6], [5.5, -1],
        [6, -4], [3, -1.8], [1.2, -3.2],
      ]
      const xs = polygon.map((p) => p[0])
      const ys = polygon.map((p) => p[1])
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) {
        for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.5) {
          let inside = false
          for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const [xi, yi] = polygon[i]
            const [xj, yj] = polygon[j]
            if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
          }
          if (!inside) continue
          grid.set(side * x, y, -0.4 - x * 0.12, x < 3 ? greyDark : capeBlack)
        }
      }
      tube(grid, [[side * 0.6, -2.6, 0.8], [side * 0.9, -4, 0.9]], 0.34, 0.1, white)
    }
    stamp(grid, ['W W'], 0, 0.9, 1.75, { W: white })
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 30, 0], torso)
      named(add(t, [0, 0, 0], cape), 'vampire-cape')
      const h = add(t, [0, 22.6, 0.4], head)
      const jaw = add(h, [0, -4.4, 1.2], ellipsoid(new VoxelGrid(), [0, 0, 0], [1.8, 0.75, 1.4], skin))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [6.2, 14.2, 0.2], arm(1)), add(t, [-6.2, 14.2, 0.2], arm(-1))],
        legs: [add(body, [3.2, 30, 0], leg(1)), add(body, [-3.2, 30, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -2.4, 5.4],
      chest: [0, 44, 7],
      grip: [0, 6, 8],
      special: createVoxelBipedProjectile({
        // Enxame de morcegos do Grisly Wing
        grid: bat(),
        size: size * 1.9,
        colors: ['#FFFFFF', '#E04A72', '#C8102E'],
        joint: 'torso',
        origins: [[0, 0.55, 0.55]],
        range: 0.96,
        spin: 5,
      }),
    }
  )
}

export function createVenomMyotismonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): monstro gigante da referência
  // composta oficial (Reference Book + New Century + Crusader + carta):
  // tronco superior vermelho musculoso, cabelo loiro dividido ao meio, máscara
  // vermelha, chifres ramificados, asas enormes de morcego com membrana
  // negra furada e estrutura vermelha, braços longuíssimos terminando em
  // mãos gigantes de garras (dorso preto com morcego amarelo numa delas),
  // abdômen peludo escuro com a face da fera (olhos laranja, marca de
  // morcego vermelha e boca dentada), pernas peludas com marcas roxas,
  // pés lilases enormes de garras roxas e cauda fina segmentada cinza.
  const size = 0.038
  const red = '#C1272D'
  const redLight = '#E0443A'
  const redDark = '#7E1622'
  const crimson = '#9E1B30'
  const fur = '#26222F'
  const furLight = '#3B3549'
  const furDark = '#17141F'
  const purple = '#6C4FA1'
  const purpleLight = '#8B7BC7'
  const paleFoot = '#C9CBE8'
  const paleFootShade = '#A6A9D4'
  const skin = '#D8DEEA'
  const skinShadow = '#A9B4CC'
  const blond = '#E8B93C'
  const blondDark = '#C08F1E'
  const membrane = '#211C2B'
  const membraneLight = '#37304A'
  const black = '#100E16'
  const white = '#F4F2EA'
  const yellow = '#F5C51E'
  const orange = '#F59F00'
  const grey = '#9AA3B5'
  const greyDark = '#5C6474'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  // Tubo afunilando por pontos de controle (membros, dedos, chifres, cauda)
  const tube = (grid: VoxelGrid, points: Pt[], r0: number, r1: number, color: string | ((t: number) => string)) => {
    for (let s = 0; s < points.length - 1; s++) {
      const [x0, y0, z0] = points[s]
      const [x1, y1, z1] = points[s + 1]
      const steps = Math.max(2, Math.ceil(3.4 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))))
      for (let i = 0; i <= steps; i++) {
        const t = (s + i / steps) / (points.length - 1)
        const r = lerp(r0, r1, t)
        ellipsoid(
          grid,
          [lerp(x0, x1, i / steps), lerp(y0, y1, i / steps), lerp(z0, z1, i / steps)],
          [r, r, r],
          typeof color === 'function' ? color(t) : color
        )
      }
    }
    return grid
  }
  // Carimba um padrão de grade inteira num plano z constante
  const stamp = (grid: VoxelGrid, pattern: string[], cx: number, topY: number, z: number, palette: Record<string, string>) => {
    pattern.forEach((row, ry) => {
      row.split('').forEach((ch, rx) => {
        const color = palette[ch]
        if (!color) return
        grid.set(cx + rx - (row.length - 1) / 2, topY - ry, z, color)
      })
    })
  }
  // Marca de morcego (abdômen e dorso da mão)
  const batMark = (grid: VoxelGrid, cx: number, topY: number, z: number, color: string, wide = false) =>
    stamp(
      grid,
      wide
        ? ['RR     RR', ' RRR RRR ', '  RRRRR  ', ' R R R R ', '    R    ']
        : ['R     R', 'RR   RR', ' RRRRR ', '  R R  '],
      cx,
      topY,
      z,
      { R: color }
    )

  // Tronco: peito vermelho musculoso sobre abdômen/quadril peludo escuro
  const torso = new VoxelGrid()
  const torsoProfile: Array<[number, number, number]> = [
    // [y, raioX, raioZ]
    [-8, 7.6, 4.6], [-5, 8.2, 5], [-2, 7.8, 4.9], [1, 7, 4.5], [4, 6.6, 4.3],
    [7, 7.2, 4.5], [10, 8.4, 4.9], [13, 8.9, 5], [15.5, 8.2, 4.6], [17.5, 6.2, 3.8],
  ]
  const profileAt = (y: number): [number, number] => {
    for (let i = 1; i < torsoProfile.length; i++) {
      if (y <= torsoProfile[i][0]) {
        const [y0, rx0, rz0] = torsoProfile[i - 1]
        const [y1, rx1, rz1] = torsoProfile[i]
        const t = (y - y0) / (y1 - y0)
        return [lerp(rx0, rx1, t), lerp(rz0, rz1, t)]
      }
    }
    const last = torsoProfile[torsoProfile.length - 1]
    return [last[1], last[2]]
  }
  for (let y = -8; y <= 17; y++) {
    const [rx, rz] = profileAt(y)
    for (let x = -9; x <= 9; x++) {
      for (let z = -5; z <= 5; z++) {
        if ((x / rx) ** 2 + (z / rz) ** 2 > 1) continue
        let color: string
        if (y >= 7) {
          color = red
          if (z > 1.8 && Math.abs(x) < rx - 2) color = redLight
          if (Math.abs(x) > rx - 1.1 || z < -2) color = redDark
        } else {
          color = fur
          if (z > 1.8 && Math.abs(x) < rx - 2.2) color = furLight
          if (Math.abs(x) > rx - 1.1 || z < -2) color = furDark
        }
        torso.set(x, y, z, color)
      }
    }
  }
  // Peitorais, sulco central e abdômen definido
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 3.9, 13.2, 3.9], [3.9, 2.9, 1.9], redLight)
    ellipsoid(torso, [side * 4.1, 10.2, 4], [3.4, 2.2, 1.7], red)
    tube(torso, [[side * 1.2, 15.8, 4.2], [side * 4.6, 15.2, 4.1], [side * 7.4, 14, 3.2]], 0.5, 0.4, redDark)
    tube(torso, [[side * 6.8, 11.5, 3.4], [side * 5.4, 8.2, 4.2]], 0.55, 0.45, redDark)
    // Espinhos vermelhos nos ombros
    tube(torso, [[side * 7.6, 15.8, 0.4], [side * 10.6, 18.6, -0.2]], 1.5, 0.18, red)
    tube(torso, [[side * 8, 14.6, -1.6], [side * 11.2, 15.8, -2.4]], 1.15, 0.15, crimson)
    tube(torso, [[side * 7.2, 16.6, 2.2], [side * 9.4, 19.4, 2.4]], 1.05, 0.14, redLight)
  }
  tube(torso, [[0, 15.6, 4.9], [0, 9, 5.2]], 0.55, 0.5, redDark)
  for (const ay of [8.6, 6.9]) {
    tube(torso, [[-2.6, ay, 4.7], [2.6, ay, 4.7]], 0.42, 0.42, redDark)
  }
  // Franja de pelo escuro subindo pelo peito (transição da fera)
  for (let x = -6; x <= 6; x += 1.5) {
    const spike = 7.6 + ((Math.abs(x * 7) % 3) * 0.9)
    tube(torso, [[x, 5.6, 4.3 - Math.abs(x) * 0.16], [x * 0.92, spike, 4.5 - Math.abs(x) * 0.16]], 0.85, 0.16, fur)
  }
  // Pescoço grosso vermelho
  tube(torso, [[0, 16.4, 0.4], [0, 19.6, 0.6]], 2.9, 2.5, redDark)
  tube(torso, [[0, 17, 2.6], [0, 19.4, 2.7]], 0.7, 0.55, red)

  // Face da fera no abdômen: placa peluda, marca de morcego vermelha,
  // olhos laranja e boca larga dentada
  const maw = new VoxelGrid()
  ellipsoid(maw, [0, 0, 0], [5.7, 6.4, 2.3], fur)
  ellipsoid(maw, [0, 0.6, 1.2], [4.7, 5.3, 1.7], furLight)
  batMark(maw, 0, 5.9, 2.6, redLight, true)
  for (const side of [-1, 1]) {
    // Olho laranja inclinado sob sobrancelha peluda
    ellipsoid(maw, [side * 2.7, 1.25, 2.9], [1.55, 0.75, 0.7], orange)
    maw.set(side * 2.7, 1.3, 3.5, black)
    tube(maw, [[side * 1.2, 2.5, 2.9], [side * 4.3, 1.8, 2.6]], 0.66, 0.42, furDark)
    // Presas grandes nos cantos da boca
    tube(maw, [[side * 3.9, -1.2, 2.7], [side * 4.25, -3.6, 2.9]], 0.58, 0.12, white)
    tube(maw, [[side * 3, -4.2, 2.7], [side * 3.3, -2.4, 2.9]], 0.48, 0.11, white)
  }
  // Boca escura larga com dentinhos e língua
  for (let x = -4.1; x <= 4.1; x += 0.5) {
    const k = (Math.abs(x) / 4.1) ** 2
    const top = -1.1 + k * 0.8
    const bottom = -4.3 + k * 1.7
    for (let y = bottom; y <= top; y += 0.5) {
      maw.set(x, y, 2.55 - k * 0.5, '#2A0E18')
    }
  }
  ellipsoid(maw, [0, -3.7, 2.6], [2.3, 0.9, 0.6], crimson)
  for (let x = -3; x <= 3; x += 1.2) {
    tube(maw, [[x, -1.3, 2.95], [x, -2.15, 3]], 0.4, 0.1, white)
    tube(maw, [[x + 0.6, -4.15, 2.9], [x + 0.6, -3.35, 2.95]], 0.36, 0.1, white)
  }
  // Mechas de pelo caindo ao redor da face
  for (let x = -5.4; x <= 5.4; x += 1.35) {
    if (Math.abs(x) < 4.4) continue
    tube(maw, [[x, 2.6, 1.6], [x * 1.06, -3.8, 1.9]], 0.95, 0.18, furDark)
  }
  for (let x = -4.2; x <= 4.2; x += 1.4) {
    tube(maw, [[x, -4.9, 1.9], [x * 0.94, -7.4, 2.1]], 0.9, 0.16, fur)
  }

  // Cabeça (ajuste Clean): rosto fino/estreito pálido, máscara
  // vermelha sobre testa/olhos, olhos amendoados sob a máscara e
  // cabelo loiro dividido ao meio caindo dos lados (sem espetar)
  const head = new VoxelGrid()
  // Crânio/rosto estreitos e alongados, queixo pontudo
  ellipsoid(head, [0, 1.2, 0], [2.75, 4.5, 3.1], skin)
  ellipsoid(head, [0, -1.7, 1.1], [1.95, 2.4, 2], skin)
  tube(head, [[0, -2.9, 1.5], [0, -4.3, 1.9]], 1.15, 0.22, skin)
  for (const side of [-1, 1]) {
    // Bochecha/mandíbula fina sombreada
    tube(head, [[side * 2.15, 0.2, 1.7], [side * 1.45, -2.6, 2]], 0.62, 0.34, skinShadow)
  }
  // Máscara vermelha: cobre testa e olhos, bordas laterais pontudas
  // e ponta central descendo entre os olhos até o nariz
  ellipsoid(head, [0, 3.1, 1.95], [2.95, 2.4, 2.2], crimson)
  ellipsoid(head, [0, 3.7, 2.45], [2.1, 1.4, 1.5], red)
  tube(head, [[0, 2.7, 3.15], [0, 0.95, 3.55]], 0.72, 0.3, crimson)
  for (const side of [-1, 1]) {
    tube(head, [[side * 2.45, 3.5, 1.5], [side * 3.55, 4.35, 0.7]], 0.72, 0.16, crimson)
    tube(head, [[side * 2.3, 1.75, 2.3], [side * 3.15, 0.95, 1.6]], 0.58, 0.14, redDark)
    // Órbita escura da máscara + olho amendoado inclinado bem visível:
    // branco amarelado, íris amarela e pupila vertical preta
    // Olho desenhado voxel a voxel na grade inteira: sobrancelha
    // preta inclinada, íris amarela de 2 voxels e pupila preta interna
    head.set(side * 1, 3, 4, black)
    head.set(side * 2, 3, 4, black)
    head.set(side * 2, 4, 4, black)
    head.set(side * 1, 2, 4, black)
    head.set(side * 2, 2, 4, yellow)
    head.set(side * 3, 2, 3, yellow)
    // Sobrancelha/borda superior da máscara inclinada (expressão má)
    tube(head, [[side * 0.55, 3.05, 3.55], [side * 2.25, 3.45, 3]], 0.42, 0.3, redDark)
    // Orelha pontuda saindo sob o cabelo
    tube(head, [[side * 2.45, 0.9, -0.2], [side * 4.9, 2, -0.7]], 0.82, 0.13, skinShadow)
    tube(head, [[side * 2.65, 0.8, 0.3], [side * 4.45, 1.7, -0.1]], 0.38, 0.09, crimson)
    // Chifre ramificado vermelho (galhada) — mantido
    tube(head, [[side * 2.2, 4.7, -0.7], [side * 5.2, 6.6, -1.1], [side * 8.8, 10.6, -1.4]], 0.92, 0.3, red)
    tube(head, [[side * 4.6, 6, -1], [side * 6.2, 10.2, -1.2]], 0.58, 0.13, crimson)
    tube(head, [[side * 6.2, 7.7, -1.25], [side * 10, 9.8, -1.5]], 0.5, 0.12, redLight)
    tube(head, [[side * 3.4, 5.6, -0.9], [side * 3.1, 7.8, -1.1]], 0.52, 0.12, crimson)
  }
  // Cabelo loiro dividido ao meio: topo liso com sulco central,
  // duas cortinas caindo rente às laterais do rosto até os ombros
  // e massa lisa atrás — nada espetado para cima
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 1.55, 5.15, -0.7], [1.75, 1.55, 2.75], blond)
    // Cortina frontal: nasce da risca central e desce ao lado do rosto
    tube(head, [[side * 0.45, 5.7, 1.55], [side * 2.15, 4.65, 2.15], [side * 3.2, 2.6, 1.55], [side * 3.45, -0.6, 1.1], [side * 3.45, -4.4, 0.9]], 1.02, 0.3, blond)
    tube(head, [[side * 1.15, 5.85, 0.9], [side * 2.75, 4.4, 1.15], [side * 3.5, 1.6, 0.75], [side * 3.85, -2.2, 0.4], [side * 4, -5.6, 0.1]], 1.12, 0.28, blondDark)
    // Massa lateral/traseira lisa até abaixo dos ombros
    tube(head, [[side * 2.1, 5, -1.9], [side * 3.35, 1.8, -2.5], [side * 3.65, -2.4, -2.3], [side * 3.8, -6.2, -2]], 1.42, 0.34, blond)
    tube(head, [[side * 0.95, 5.4, -2.6], [side * 2.15, 1.6, -3.35], [side * 2.05, -2.8, -3.2], [side * 2.15, -6.6, -2.9]], 1.3, 0.3, blondDark)
  }
  for (const side of [-1, 1]) {
    tube(head, [[side * 2.55, 4.2, 2.55], [side * 3.15, 1.2, 2.2], [side * 3.45, -2.6, 1.7]], 0.34, 0.2, blondDark)
    tube(head, [[side * 1.7, 5.3, 2.2], [side * 2.7, 3.4, 2.6], [side * 3.05, 0.4, 2.25]], 0.3, 0.18, '#F6D365')
  }
  // Sulco da risca central (linha escura fina no topo)
  tube(head, [[0, 6.35, 1.75], [0, 6.55, -0.4], [0, 6.1, -2.7]], 0.3, 0.3, blondDark)
  // Nariz afilado, sorriso fino de presas (rosto estreito)
  tube(head, [[0, 0.75, 3.25], [0, -0.25, 3.7]], 0.46, 0.24, skinShadow)
  // Sorriso fino desenhado na grade: linha escura, presas brancas
  for (const mx of [-2, -1, 0, 1, 2]) head.set(mx, mx === 0 ? -2 : -1, 3, '#3A1220')
  head.set(-1, -2, 3, white)
  head.set(1, -2, 3, white)
  head.set(0, -3, 3, crimson)

  // Detalhe final do rosto por cima de máscara/cabelo (grade inteira):
  // olhos amarelos com pupila sob a máscara vermelha e sorriso de presas
  for (const side of [-1, 1]) {
    head.set(side * 1, 3, 4, crimson)
    head.set(side * 2, 3, 4, black)
    head.set(side * 1, 2, 4, yellow)
    head.set(side * 2, 2, 4, black)
    head.set(side * 1, 1, 4, yellow)
  }
  head.set(0, 4, 4, red)
  head.set(0, 3, 4, crimson)
  head.set(0, 2, 4, crimson)
  head.set(0, 1, 4, skinShadow)
  head.set(0, 0, 4, skinShadow)
  for (const mx of [-2, -1, 0, 1, 2]) head.set(mx, mx === 0 ? -2 : -1, 4, '#3A1220')
  head.set(-1, -2, 4, white)
  head.set(1, -2, 4, white)

  // Braço longuíssimo vermelho com faixas pretas no antebraço e mão
  // gigante de dedos-garra; numa das mãos o dorso é preto com morcego
  // amarelo, como na referência
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [side * 0.8, -0.6, 0], [3.5, 3.7, 3.4], red)
    ellipsoid(grid, [side * 1.2, 0.6, 1.6], [2.8, 2.7, 2.2], redLight)
    tube(grid, [[side * 1.6, -2.5, 0.2], [side * 3.2, -10.5, 0.7], [side * 3.9, -17.5, 1.2]], 2.55, 2, red)
    tube(grid, [[side * 1.6, -2.5, 2.3], [side * 3.2, -10.5, 2.8], [side * 3.9, -17.5, 3.2]], 0.65, 0.5, redLight)
    // Cotovelo e antebraço
    ellipsoid(grid, [side * 4, -18.2, 1.2], [2.15, 2.3, 2.1], crimson)
    tube(grid, [[side * 4, -18, 1.2], [side * 4.7, -25.5, 1.9]], 1.95, 1.8, red)
    // Faixas pretas enroladas no antebraço/punho
    for (const [by, br] of [[-21.2, 2.18], [-23.4, 2.14], [-25.6, 2.1]] as const) {
      for (let a = 0; a < 14; a++) {
        const angle = (a / 14) * Math.PI * 2
        grid.set(side * 4.45 + Math.cos(angle) * br, by, 1.6 + Math.sin(angle) * br, black)
        grid.set(side * 4.45 + Math.cos(angle) * br, by - 0.85, 1.6 + Math.sin(angle) * br, furDark)
      }
    }
    // Mão gigante
    const palmX = side * 5
    ellipsoid(grid, [palmX, -29.6, 2.4], [3.9, 4.4, 2.3], red)
    ellipsoid(grid, [palmX, -30.6, 3.6], [3.3, 3.5, 1.6], redLight)
    if (side === 1) {
      // Dorso preto com morcego amarelo
      ellipsoid(grid, [palmX, -29.2, 4.35], [3.35, 3.7, 1.15], black)
      batMark(grid, palmX, -26.9, 5.45, yellow, true)
    }
    // Quatro dedos longos e grossos curvando para dentro
    for (const [off, len] of [[-2.9, 8.6], [-1, 10], [1, 9.6], [2.9, 8]] as const) {
      const fx = palmX + off
      tube(
        grid,
        [
          [fx, -33.2, 3.2],
          [fx + off * 0.3, -33.2 - len * 0.55, 4.4],
          [fx + off * 0.42, -33.2 - len, 3.7],
        ],
        1.38,
        0.24,
        (t) => (t > 0.78 ? redDark : red)
      )
    }
    // Polegar interno
    tube(
      grid,
      [
        [palmX - side * 3.6, -29.8, 3.4],
        [palmX - side * 5.4, -34.2, 4.4],
        [palmX - side * 4.9, -38.6, 3.9],
      ],
      1.15,
      0.2,
      red
    )
    return grid
  }

  // Perna peluda grossa com marcas roxas e pé lilás enorme de garras
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    tube(grid, [[0, 1, 0], [side * 0.8, -8, 0.4], [side * 1.2, -15.5, 0.8]], 5, 4.1, fur)
    tube(grid, [[side * 1.2, -15.5, 0.8], [side * 1.5, -23, 1.2], [side * 1.6, -28.5, 1.6]], 4.1, 3.5, fur)
    tube(grid, [[0, 0, 4.3], [side * 0.9, -9, 4.6], [side * 1.3, -17, 4.7]], 0.8, 0.65, furLight)
    // Marcas roxas em zigue-zague na coxa e na canela
    for (const [my, mz] of [[-6.5, 4.55], [-12.5, 4.5], [-20.5, 4.35], [-25.5, 4.15]] as const) {
      tube(
        grid,
        [
          [side * 1.1 - 2.2, my, mz],
          [side * 1.1 - 0.4, my - 1.7, mz + 0.25],
          [side * 1.1 + 1.1, my - 0.4, mz + 0.2],
          [side * 1.1 + 2.5, my - 2.1, mz - 0.2],
        ],
        0.62,
        0.5,
        purple
      )
    }
    // Espinhos de pelo na barra da perna
    for (let a = 0; a < 10; a++) {
      const angle = (a / 10) * Math.PI * 2
      const hx = side * 1.6 + Math.cos(angle) * 3.5
      const hz = 1.6 + Math.sin(angle) * 3.5
      tube(grid, [[hx, -27.6, hz], [hx * 1.04, -30.6, hz * 1.05]], 0.8, 0.16, furDark)
    }
    // Pé lilás enorme
    ellipsoid(grid, [side * 1.7, -31.6, 3.6], [4.7, 2.9, 6.4], paleFoot)
    ellipsoid(grid, [side * 1.7, -30.2, 2.2], [4.1, 2.2, 4.6], paleFootShade)
    // Três garras roxas grossas para a frente
    for (const off of [-3.1, 0, 3.1]) {
      tube(
        grid,
        [
          [side * 1.7 + off, -32.4, 8.6],
          [side * 1.7 + off * 1.12, -33.4, 12],
          [side * 1.7 + off * 1.18, -34.2, 14.6],
        ],
        1.55,
        0.28,
        (t) => (t < 0.35 ? purpleLight : purple)
      )
    }
    return grid
  }

  // Asa enorme de morcego: membrana negra furada com borda recortada e
  // estrutura/veios vermelhos
  const wing = (side: number) => {
    const grid = new VoxelGrid()
    const polygon: Array<[number, number]> = [
      [0, 5], [6, 12.5], [14, 16.5], [22, 16], [28.5, 11], [31, 2], [29.5, -9],
      [26, -21], [22.5, -10.5], [18.5, -25], [14.5, -12], [10, -23], [6, -11],
      [2.5, -17], [0.5, -6],
    ]
    const holes: Array<[number, number, number, number]> = [
      [24, -3, 1.7, 3.2], [16.5, -6, 1.4, 2.6], [27.5, 5.5, 1.2, 2.2], [11, 1, 1.1, 2],
    ]
    const xs = polygon.map((p) => p[0])
    const ys = polygon.map((p) => p[1])
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.5) {
        let inside = false
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
          const [xi, yi] = polygon[i]
          const [xj, yj] = polygon[j]
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
        }
        if (!inside) continue
        if (holes.some(([hx, hy, hrx, hry]) => ((x - hx) / hrx) ** 2 + ((y - hy) / hry) ** 2 < 1)) continue
        const z = -x * 0.2
        grid.set(side * x, y, z, x < 7 ? membraneLight : membrane)
        grid.set(side * x, y, z - 1, furDark)
      }
    }
    // Borda superior grossa vermelha com garra no ápice
    tube(
      grid,
      [
        [0, 5, 0.6], [side * 6, 12.5, -0.6], [side * 14, 16.5, -2.2],
        [side * 22, 16, -3.8], [side * 28.5, 11, -5.1], [side * 31, 2, -5.6],
      ],
      1.55,
      0.85,
      red
    )
    tube(grid, [[side * 14, 16.8, -2.2], [side * 15.5, 20.4, -2.6]], 0.95, 0.16, crimson)
    // Veios vermelhos do ombro/ápice até as pontas recortadas
    for (const [tx, ty] of [[29.5, -9], [26, -21], [18.5, -25], [10, -23], [2.5, -17]] as const) {
      tube(
        grid,
        [
          [side * 13.5, 15.8, -1.9],
          [side * ((13.5 + tx) / 2), (15.8 + ty) / 2 + 1.5, -((13.5 + tx) / 2) * 0.2 + 0.7],
          [side * tx, ty, -tx * 0.2 + 0.6],
        ],
        0.78,
        0.34,
        crimson
      )
    }
    tube(grid, [[0, 4.5, 0.7], [side * 7, 11, -0.8], [side * 13.5, 15.8, -1.9]], 1.35, 1, redDark)
    return grid
  }

  // Cauda fina segmentada cinza enrolando pela lateral
  const tail = new VoxelGrid()
  tube(
    tail,
    [
      [0, 0, 0], [1.5, -6, -4.5], [4, -13, -6], [7, -20, -3.5],
      [11, -25, 2], [10, -28.5, 7],
    ],
    1.25,
    0.55,
    (t) => (Math.floor(t * 14) % 2 === 0 ? grey : greyDark)
  )
  tube(tail, [[10, -28.5, 7], [8.4, -30.2, 10]], 0.55, 0.1, black)

  // Esfera de energia do especial (Venom Infusion): núcleo roxo com
  // espinhos vermelhos
  const venomBall = () => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, 0, 0], [3.1, 3.1, 3.1], crimson)
    ellipsoid(grid, [0, 0, 1.6], [2.2, 2.2, 1.9], purple)
    ellipsoid(grid, [0, 0.4, 3], [1.2, 1.2, 1], '#E879F9')
    for (let a = 0; a < 8; a++) {
      const angle = (a / 8) * Math.PI * 2
      tube(
        grid,
        [
          [Math.cos(angle) * 2.6, Math.sin(angle) * 2.6, -0.6],
          [Math.cos(angle) * 5, Math.sin(angle) * 5, -1.6],
        ],
        0.75,
        0.14,
        red
      )
    }
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 34, 0], torso)
      named(add(t, [0, 0.2, 4.1], maw), 'abdomen-maw')
      const h = add(t, [0, 22.6, 0.5], head)
      const jaw = add(h, [0, -3.1, 1.6], ellipsoid(new VoxelGrid(), [0, 0, 0], [1.45, 0.8, 1.75], skin))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [9.4, 14.8, 0.2], arm(1)), add(t, [-9.4, 14.8, 0.2], arm(-1))],
        legs: [add(body, [4.9, 34, 0], leg(1)), add(body, [-4.9, 34, 0], leg(-1))],
        wings: [add(t, [4.5, 15.5, -3.6], wing(1)), add(t, [-4.5, 15.5, -3.6], wing(-1))],
        tail: add(t, [0, -5, -3.8], tail),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -1.8, 5.2],
      chest: [0, 47, 7.5],
      grip: [0, 8, 9],
      special: createVoxelBipedProjectile({
        grid: venomBall(),
        size: size * 1.9,
        colors: ['#FFFFFF', '#E879F9', '#C1272D'],
        joint: 'torso',
        origins: [[0, 0.5, 0.62]],
        range: 0.98,
        spin: 4,
      }),
    }
  )
}

export function createPiedmonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): palhaço demoníaco da referência
  // composta oficial (Reference Book + New Century + modelo next 0rder +
  // carta BT2-080): máscara metade preta/metade branca com coração vermelho
  // na testa, olhos amarelos, sorriso vermelho, cabelo alto em chamas
  // amarelo-laranja, gola branca plissada enorme, casaco vermelho de ombros
  // bufantes com emblema de caveira, laço vermelho no peito, fitas azuis
  // longas nas costas, quatro Trump Swords de cabo dourado, luvas brancas
  // de dedos-garra, calça verde bufante com losangos dourados e botas
  // amarelas altas de ponta enrolada.
  const size = 0.038
  const red = '#C1272D'
  const redBright = '#E2483D'
  const redDark = '#8E1B26'
  const orange = '#F0761F'
  const flame = '#FF9E1B'
  const yellow = '#FFC61A'
  const yellowLight = '#FFE45C'
  const gold = '#D9A62E'
  const goldLight = '#F2C94C'
  const green = '#69B72B'
  const greenLight = '#8ED13F'
  const greenDark = '#3F7D1E'
  const blue = '#2E7FC2'
  const blueLight = '#5FB2E8'
  const blueDark = '#1B4E86'
  const purple = '#5B2A86'
  const purpleDark = '#3A1B5E'
  const white = '#F6F3EC'
  const ruffShadow = '#C9D2E4'
  const maskBlack = '#23202E'
  const skin = '#D8D2E8'
  const skinShadow = '#A79FC4'
  const silver = '#D7DEE8'
  const silverDark = '#93A2B5'
  const grey = '#8B93A1'
  const black = '#14121C'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  // Tubo afunilando por pontos de controle (membros, chamas, dedos, lâminas)
  const tube = (grid: VoxelGrid, points: Pt[], r0: number, r1: number, color: string | ((t: number) => string)) => {
    for (let s = 0; s < points.length - 1; s++) {
      const [x0, y0, z0] = points[s]
      const [x1, y1, z1] = points[s + 1]
      const steps = Math.max(2, Math.ceil(3.4 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))))
      for (let i = 0; i <= steps; i++) {
        const t = (s + i / steps) / (points.length - 1)
        const r = lerp(r0, r1, t)
        ellipsoid(
          grid,
          [lerp(x0, x1, i / steps), lerp(y0, y1, i / steps), lerp(z0, z1, i / steps)],
          [r, r, r],
          typeof color === 'function' ? color(t) : color
        )
      }
    }
    return grid
  }
  // Carimba um padrão de grade inteira num plano z constante
  const stamp = (grid: VoxelGrid, pattern: string[], cx: number, topY: number, z: number, palette: Record<string, string>) => {
    pattern.forEach((row, ry) => {
      row.split('').forEach((ch, rx) => {
        const color = palette[ch]
        if (!color) return
        grid.set(cx + rx - (row.length - 1) / 2, topY - ry, z, color)
      })
    })
  }
  // Preenche um polígono no plano XY (fitas, abas do casaco) com espessura
  const panel = (
    grid: VoxelGrid,
    side: number,
    polygon: Array<[number, number]>,
    zAt: (x: number, y: number) => number,
    front: string | ((x: number, y: number) => string),
    back: string
  ) => {
    const xs = polygon.map((p) => p[0])
    const ys = polygon.map((p) => p[1])
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.5) {
        let inside = false
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
          const [xi, yi] = polygon[i]
          const [xj, yj] = polygon[j]
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
        }
        if (!inside) continue
        const z = zAt(x, y)
        grid.set(side * x, y, z, typeof front === 'function' ? front(x, y) : front)
        grid.set(side * x, y, z - 1, back)
      }
    }
  }

  // Tronco de casaco vermelho: peito, cintura fina e saia curta
  const torso = new VoxelGrid()
  const torsoProfile: Array<[number, number, number]> = [
    [-7, 5.4, 3.3], [-4, 4.7, 3], [0, 4, 2.8], [4, 4.4, 3], [8, 5.2, 3.3],
    [12, 5.8, 3.4], [14.5, 5.4, 3.1], [16, 4.4, 2.7],
  ]
  const profileAt = (y: number): [number, number] => {
    for (let i = 1; i < torsoProfile.length; i++) {
      if (y <= torsoProfile[i][0]) {
        const [y0, rx0, rz0] = torsoProfile[i - 1]
        const [y1, rx1, rz1] = torsoProfile[i]
        const t = (y - y0) / (y1 - y0)
        return [lerp(rx0, rx1, t), lerp(rz0, rz1, t)]
      }
    }
    const last = torsoProfile[torsoProfile.length - 1]
    return [last[1], last[2]]
  }
  for (let y = -7; y <= 16; y++) {
    const [rx, rz] = profileAt(y)
    for (let x = -7; x <= 7; x++) {
      for (let z = -4; z <= 4; z++) {
        if ((x / rx) ** 2 + (z / rz) ** 2 > 1) continue
        let color = red
        if (z > 1.4 && Math.abs(x) < rx - 1.6) color = redBright
        if (Math.abs(x) > rx - 1 || z < -1.6) color = redDark
        torso.set(x, y, z, color)
      }
    }
  }
  // Debrum dourado em V e botões dourados do casaco
  for (const side of [-1, 1]) {
    tube(torso, [[side * 4.4, 14.4, 2.7], [side * 3.4, 8, 3.5], [side * 2.5, 2, 3.2]], 0.5, 0.5, gold)
    for (const by of [12.6, 5.2, 1.8]) {
      ellipsoid(torso, [side * 2.1, by, 3.55], [0.85, 0.85, 0.5], goldLight)
    }
  }
  // Laço vermelho grande no peito, com centro e pontas dourados
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 3.7, 10.6, 4.05], [3.7, 2.65, 1.05], redDark)
    ellipsoid(torso, [side * 3.6, 10.7, 4.55], [3.35, 2.3, 1.1], redBright)
    ellipsoid(torso, [side * 5.5, 11.8, 4.35], [1.85, 1.6, 0.95], orange)
    tube(torso, [[side * 1, 7.8, 4], [side * 2.6, 4.6, 3.8], [side * 2.1, 2.6, 3.6]], 1.05, 0.45, redDark)
    torso.set(side * 5.9, 9.4, 4.1, gold)
  }
  ellipsoid(torso, [0, 10.5, 5.1], [1.5, 1.5, 1], goldLight)
  torso.set(0, 10.5, 6.1, redDark)
  // Cinto escuro com fivela dourada sobre a saia do casaco
  for (let y = -2; y <= -1; y++) {
    const [rx, rz] = profileAt(y)
    for (let x = -6; x <= 6; x++) {
      for (let z = -4; z <= 4; z++) {
        const d = (x / (rx + 0.45)) ** 2 + (z / (rz + 0.45)) ** 2
        if (d > 1 || d < 0.52) continue
        torso.set(x, y, z, purpleDark)
      }
    }
  }
  stamp(torso, ['GGG', 'G G', 'GGG'], 0, -0.6, 3.55, { G: gold })
  // Abas longas do casaco atrás, vermelhas por fora e roxas por dentro
  for (const side of [-1, 1]) {
    panel(
      torso,
      side,
      [[1.5, -3], [6.5, -3.5], [8, -10], [7, -19], [4.5, -23], [3.4, -15], [2, -8]],
      (x) => -3.2 - x * 0.22,
      (x, y) => (y < -18 ? purple : redDark),
      purpleDark
    )
    tube(torso, [[side * 6.8, -4, -4.4], [side * 7.6, -12, -4.9], [side * 4.8, -22.4, -4.2]], 0.42, 0.2, gold)
  }
  // Pescoço pálido sob a gola
  ellipsoid(torso, [0, 17, 0.2], [1.8, 2.3, 1.7], skin)

  // Gola branca plissada enorme: pétalas ao redor do pescoço, mais altas
  // atrás e nas laterais, baixas na frente para não cobrir o queixo
  const collar = new VoxelGrid()
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * Math.PI * 2
    const cx = Math.cos(angle) * 7.6
    const cz = Math.sin(angle) * 5.2
    const backness = (1 - Math.sin(angle)) / 2 // 1 atrás, 0 na frente
    const cy = 13.1 + backness * 5.3 + (i % 2) * 0.6
    ellipsoid(collar, [cx, cy, cz - 0.4], [1.7, 2.25, 1.05], i % 2 ? ruffShadow : white)
    ellipsoid(collar, [cx * 1.14, cy - 1.5, cz * 1.14 - 0.4], [1.4, 1.85, 0.9], i % 2 ? white : ruffShadow)
  }
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2
    const cx = Math.cos(angle) * 5.4
    const cz = Math.sin(angle) * 3.9
    const backness = (1 - Math.sin(angle)) / 2
    ellipsoid(collar, [cx, 14.1 + backness * 4.6, cz - 0.3], [1.4, 1.9, 0.95], i % 2 ? white : ruffShadow)
  }

  // Fitas azuis longas e onduladas saindo das costas
  const ribbons = new VoxelGrid()
  for (const side of [-1, 1]) {
    panel(
      ribbons,
      side,
      [
        [3.5, 17], [8.5, 19], [11.5, 14], [9.5, 5], [12, -5], [9, -16],
        [11, -27], [7.5, -34], [6, -26], [7.5, -15], [5, -4], [7, 6],
        [4.5, 12],
      ],
      (x, y) => -6.9 - Math.sin(y * 0.32) * 1.1 - x * 0.08,
      (x, y) => (Math.sin(y * 0.55 + x) > 0.45 ? blueLight : blue),
      blue
    )
    tube(
      ribbons,
      [
        [side * 9, 18.4, -7.7],
        [side * 11.4, 13, -8.3],
        [side * 11.9, -5, -8.1],
        [side * 10.9, -26.6, -7.9],
        [side * 7.7, -33.6, -7.5],
      ],
      0.45,
      0.22,
      blueLight
    )
  }

  // Quatro Trump Swords cruzadas nas costas: lâminas prateadas, guardas e
  // pomos dourados; as duas longas sobem acima dos ombros
  const swords = new VoxelGrid()
  const sword = (tip: Pt, guardAt: Pt, pommel: Pt) => {
    tube(swords, [guardAt, tip], 1.18, 0.55, (t) => (t > 0.72 ? silver : silverDark))
    const px = Math.sign(tip[0] - guardAt[0]) * 0.85
    const py = -Math.sign(tip[1] - guardAt[1]) * 0.5
    tube(
      swords,
      [
        [guardAt[0] + px, guardAt[1] + py, guardAt[2]],
        [tip[0] - px * 0.4, tip[1] - py * 0.4, tip[2]],
      ],
      0.72,
      0.42,
      silver
    )
    tube(swords, [guardAt, [(guardAt[0] + tip[0]) / 2, (guardAt[1] + tip[1]) / 2, guardAt[2] + 0.9]], 0.42, 0.3, white)
    ellipsoid(swords, guardAt, [2.1, 0.72, 0.72], gold)
    tube(swords, [guardAt, pommel], 0.55, 0.45, purpleDark)
    ellipsoid(swords, pommel, [0.95, 0.95, 0.95], goldLight)
  }
  for (const side of [-1, 1]) {
    sword([side * 18, 26.5, -0.4], [side * 2.2, 2, -0.2], [side * 0.6, -2.6, 0])
    sword([side * 13.5, -14, -1.2], [side * 3.4, 3.5, -0.6], [side * 5.8, 8, -0.4])
  }

  // Cabeça: máscara metade preta/metade branca, queixo fino, cabelo-chama
  const head = new VoxelGrid()
  const headRx = 4.3
  const headRy = 5.8
  const headRz = 3.9
  for (let x = -5; x <= 5; x++) {
    for (let y = -6; y <= 7; y++) {
      for (let z = -4; z <= 4; z++) {
        const taper = y < -1 ? 1 - (-1 - y) * 0.16 : 1
        if ((x / (headRx * taper)) ** 2 + (y / headRy) ** 2 + (z / (headRz * taper)) ** 2 > 1) continue
        let color = x < 0 ? maskBlack : white
        if (y < -2.1) color = z > 0 ? skin : skinShadow
        if (z < -1.8 && y >= -2.1) color = x < 0 ? black : ruffShadow
        head.set(x, y, z, color)
      }
    }
  }
  const faceZ = (x: number, y: number) =>
    headRz * Math.sqrt(Math.max(0.05, 1 - (x / headRx) ** 2 - (y / headRy) ** 2)) + 0.35
  for (const side of [-1, 1]) {
    // Olho amarelo inclinado com pupila vermelha, desenhado na grade
    stamp(
      head,
      side < 0 ? [' YY', 'YR '] : ['YY ', ' RY'],
      side * 2.15,
      1.6,
      faceZ(side * 2.15, 1.1) + 0.65,
      { Y: yellow, R: red }
    )
    // Sobrancelha angular sobre o olho
    tube(
      head,
      [
        [side * 0.7, 2.5, faceZ(side * 0.7, 2.5) + 0.5],
        [side * 2.9, 2.1, faceZ(side * 2.9, 2.1) + 0.5],
      ],
      0.34,
      0.2,
      side < 0 ? white : maskBlack
    )
    // Orelha pontuda pálida
    tube(head, [[side * 3.9, 0.6, -0.3], [side * 6.6, 2.1, -0.8]], 1.05, 0.3, skin)
    tube(head, [[side * 4.3, 0.7, 0.4], [side * 6.1, 1.9, 0.1]], 0.48, 0.28, skinShadow)
  }
  // Coração vermelho na testa, sobre a metade branca da máscara
  stamp(head, ['R R', 'RRR', ' R '], 2.2, 5, faceZ(2.2, 4.3) + 0.6, { R: redBright })
  // Nariz fino e sorriso vermelho largo de palhaço
  ellipsoid(head, [0, -1.5, 3.45], [0.55, 0.8, 0.65], skinShadow)
  for (let x = -1.9; x <= 1.9; x += 0.45) {
    const k = (Math.abs(x) / 1.9) ** 2
    const top = -2.9 + k * 0.75
    const bottom = -3.55 + k * 1.05
    for (let y = bottom; y <= top; y += 0.45) {
      head.set(x, y, faceZ(x, y) + 0.35, red)
    }
  }
  stamp(head, ['W   W'], 0, -3, faceZ(0, -3) + 0.75, { W: white })
  tube(head, [[0, -4.2, 1.6], [0, -5.7, 1.1]], 0.95, 0.16, skin)
  // Cabelo alto em chamas: base amarela, pontas laranja/vermelhas
  ellipsoid(head, [0, 7.6, -2.2], [3.2, 1.7, 1.8], yellow)
  const flames: Array<[number, number, number]> = [
    // [x, altura da ponta, desvio lateral]
    [-3.8, 14.6, -2.2], [-2.6, 17.8, -1.2], [-1.3, 15.8, -0.5], [0, 19.2, 0.1],
    [1.3, 16.6, 0.7], [2.6, 18.2, 1.3], [3.8, 15, 2.3],
  ]
  for (const [fx, top, lean] of flames) {
    tube(
      head,
      [
        [fx, 6.6, -1.5],
        [fx * 1.05, (6.6 + top) / 2, -1.6],
        [fx + lean, top, -1.8],
      ],
      1.22,
      0.42,
      (t) => (t < 0.3 ? yellowLight : t < 0.55 ? yellow : t < 0.8 ? flame : orange)
    )
  }
  for (const side of [-1, 1]) {
    tube(head, [[side * 3.7, 7, -2], [side * 5, 10.4, -2.4], [side * 4.4, 13.2, -2.6]], 0.9, 0.42, orange)
  }
  // Sulcos laranja entre as mechas da chama, na frente do cabelo
  for (const gx of [-2.9, -1.9, -0.65, 0.65, 1.9, 2.9]) {
    tube(head, [[gx, 7.2, -0.15], [gx * 1.08, 11.5, -0.55]], 0.34, 0.3, orange)
  }

  // Braço de casaco vermelho: ombro bufante com emblema de caveira cinza,
  // punho branco plissado e luva branca de dedos-garra longos
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [side * 1.1, -0.6, 0], [4.1, 4.3, 3.7], redBright)
    ellipsoid(grid, [side * 1.1, 1.4, 1.2], [3.4, 2.6, 2.7], orange)
    stamp(
      grid,
      [' GGG ', 'GGGGG', 'GRGRG', 'GGGGG', ' G G '],
      side * 1.1,
      1.6,
      3.85,
      { G: grey, R: redDark }
    )
    tube(grid, [[side * 1.6, -3.4, 0], [side * 2.5, -10, 0.4], [side * 3, -16.5, 0.9]], 2.2, 1.75, redDark)
    tube(grid, [[side * 1.6, -3.4, 2], [side * 2.5, -10, 2.4], [side * 3, -16.5, 2.8]], 0.55, 0.45, redBright)
    for (const by of [-6.5, -11.5]) {
      ellipsoid(grid, [side * 2.9, by, 2.65], [0.72, 0.72, 0.45], goldLight)
    }
    // Punho branco plissado
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2
      ellipsoid(
        grid,
        [side * 3.15 + Math.cos(angle) * 2.45, -18.4 + (i % 2) * 0.8, 1.1 + Math.sin(angle) * 2.45],
        [1.25, 1.9, 1.25],
        i % 2 ? ruffShadow : white
      )
    }
    // Luva branca com dedos longos terminando em garra
    ellipsoid(grid, [side * 3.3, -21.4, 1.7], [2.35, 2.8, 1.7], white)
    ellipsoid(grid, [side * 3.3, -22.4, 2.5], [2.05, 2, 1.25], ruffShadow)
    for (const [off, len] of [[-1.85, 7], [-0.62, 8.4], [0.62, 8], [1.85, 6.6]] as const) {
      const fx = side * 3.3 + off
      tube(
        grid,
        [
          [fx, -23.6, 2.7],
          [fx + off * 0.36, -23.6 - len * 0.55, 3.5],
          [fx + off * 0.55, -23.6 - len, 3],
        ],
        0.72,
        0.46,
        (t) => (t > 0.7 ? grey : white)
      )
    }
    tube(
      grid,
      [
        [side * 1.4, -21.8, 2.8],
        [side * 0.1, -24.8, 3.6],
        [side * 0.7, -28.2, 3.3],
      ],
      0.7,
      0.46,
      (t) => (t > 0.7 ? grey : white)
    )
    return grid
  }

  // Perna de calça verde bufante com losangos dourados e bota amarela
  // alta de boca roxa e ponta enrolada para fora
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    // Coxa bufante afunilando até a barra da calça
    ellipsoid(grid, [side * 0.3, -4.5, 0], [3.55, 5.4, 3.2], green)
    ellipsoid(grid, [side * 0.4, -9.5, 0.3], [3.2, 4.6, 2.95], greenLight)
    tube(grid, [[side * 0.4, -11, 0.4], [side * 0.6, -16.5, 0.6]], 2.7, 2.05, green)
    tube(grid, [[side * 0.4, -4, 3], [side * 0.55, -10, 3.1], [side * 0.65, -15.5, 2.6]], 0.5, 0.42, greenDark)
    // Losangos dourados na frente e na lateral da calça
    for (const [dy, dz] of [[-5.5, 3.35], [-10.5, 3.2]] as const) {
      stamp(grid, [' G ', 'G G', ' G '], side * 0.45, dy + 1, dz, { G: goldLight })
    }
    stamp(grid, [' G ', 'G G', ' G '], side * 3.55, -6.5, 0.6, { G: gold })
    // Barra escura da calça sobre a boca da bota
    tube(grid, [[side * 0.6, -16.8, 0.6], [side * 0.65, -18.6, 0.65]], 2.3, 2.45, purpleDark)
    // Boca larga roxa e cano amarelo da bota
    ellipsoid(grid, [side * 0.65, -19.3, 0.65], [3.05, 1.5, 2.95], purple)
    ellipsoid(grid, [side * 0.65, -18.7, 0.65], [2.5, 0.9, 2.4], purpleDark)
    tube(grid, [[side * 0.65, -19.6, 0.65], [side * 0.7, -24.5, 0.8], [side * 0.7, -27.6, 1]], 2.75, 2.05, yellow)
    tube(grid, [[side * 0.65, -20.4, 3.2], [side * 0.7, -25, 3.2]], 0.55, 0.45, yellowLight)
    tube(grid, [[side * 0.7, -25.8, 0.9], [side * 0.7, -27.4, 1]], 2.25, 2.1, flame)
    // Pé longo com ponta enrolada para cima e para fora
    ellipsoid(grid, [side * 0.7, -28.6, 2.8], [2.2, 1.85, 4.4], yellow)
    tube(
      grid,
      [
        [side * 0.7, -28.9, 6.2],
        [side * 1.1, -29.3, 8.8],
        [side * 2.1, -28.6, 10.4],
        [side * 3.1, -26.9, 10.9],
      ],
      1.55,
      0.42,
      (t) => (t > 0.78 ? flame : yellow)
    )
    ellipsoid(grid, [side * 0.7, -27.6, 4], [1.85, 1.15, 2.7], yellowLight)
    return grid
  }

  // Trump Sword do especial: lâmina prateada longa, guarda dourada
  const trumpSword = () => {
    const grid = new VoxelGrid()
    tube(grid, [[0, 1.5, 0], [0, 13.5, 0]], 0.95, 0.12, (t) => (t > 0.7 ? silver : silverDark))
    tube(grid, [[0, 1.5, 0.85], [0, 10, 0.6]], 0.34, 0.14, white)
    ellipsoid(grid, [0, 1.2, 0], [2.4, 0.75, 0.75], gold)
    tube(grid, [[0, 0.8, 0], [0, -3.2, 0]], 0.58, 0.48, purpleDark)
    ellipsoid(grid, [0, -3.9, 0], [1, 1, 1], goldLight)
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 30, 0], torso)
      named(add(t, [0, 0, -2.7], swords), 'trump-swords')
      named(add(t, [0, 0, 0], ribbons), 'blue-ribbons')
      named(add(t, [0, 0, 0], collar), 'ruff-collar')
      const h = add(t, [0, 21.5, 0.4], head)
      const jaw = add(h, [0, -4.5, 1.2], ellipsoid(new VoxelGrid(), [0, 0, 0], [1.7, 0.72, 1.35], skin))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [7.1, 14.2, 0.2], arm(1)), add(t, [-7.1, 14.2, 0.2], arm(-1))],
        legs: [add(body, [3.4, 30, 0], leg(1)), add(body, [-3.4, 30, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -2.6, 5.2],
      chest: [0, 40, 7],
      grip: [0, 4, 8],
      special: createVoxelBipedProjectile({
        grid: trumpSword(),
        size: size * 1.9,
        colors: ['#FFFFFF', '#F2C94C', '#C1272D'],
        joint: 'hand',
        origins: [[0, -0.4, 0.48]],
        range: 0.96,
        spin: 9,
      }),
    }
  )
}

export function createEtemonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): macaco cantor da referência
  // composta oficial (settei de Adventure + modelo New Century + carta
  // BT3-070 + artbook 20th): pelo laranja musculoso, topete pontudo
  // varrido para trás, óculos escuros retangulares pretos, focinho claro
  // sem boca desenhada, peito/barriga brancos, cicatrizes
  // costuradas, brinco de argola dourado, pelúcia amarela do Monzaemon
  // pendurada na cintura, microfone na mão, mãos e pés enormes com
  // garras brancas e cauda fina longa de ponta branca.
  const size = 0.038
  const fur = '#E87E2E'
  const furLight = '#F59A45'
  const furDark = '#C25E1C'
  const furDeep = '#9A4513'
  const cream = '#F7E8CF'
  const creamShadow = '#E3C9A2'
  const white = '#FBF7EE'
  const black = '#191722'
  const lens = '#23202E'
  const lensShine = '#8E9BB5'
  const gold = '#E8B93C'
  const goldLight = '#FFD95E'
  const yellow = '#F5C51E'
  const yellowLight = '#FFDF6B'
  const teddyDark = '#D99A16'
  const blue = '#2E6FB7'
  const red = '#C1272D'
  const grey = '#6E7686'
  const silver = '#C9D2DE'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  const tube = (grid: VoxelGrid, points: Pt[], r0: number, r1: number, color: string | ((t: number) => string)) => {
    for (let s = 0; s < points.length - 1; s++) {
      const [x0, y0, z0] = points[s]
      const [x1, y1, z1] = points[s + 1]
      const steps = Math.max(2, Math.ceil(3.4 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))))
      for (let i = 0; i <= steps; i++) {
        const t = (s + i / steps) / (points.length - 1)
        const r = lerp(r0, r1, t)
        ellipsoid(
          grid,
          [lerp(x0, x1, i / steps), lerp(y0, y1, i / steps), lerp(z0, z1, i / steps)],
          [r, r, r],
          typeof color === 'function' ? color(t) : color
        )
      }
    }
    return grid
  }
  const stamp = (grid: VoxelGrid, pattern: string[], cx: number, topY: number, z: number, palette: Record<string, string>) => {
    pattern.forEach((row, ry) => {
      row.split('').forEach((ch, rx) => {
        const color = palette[ch]
        if (!color) return
        grid.set(cx + rx - (row.length - 1) / 2, topY - ry, z, color)
      })
    })
  }
  // Cicatriz costurada: linha escura com pontos transversais
  const stitches = (grid: VoxelGrid, from: Pt, to: Pt) => {
    tube(grid, [from, to], 0.32, 0.32, furDeep)
    for (let i = 1; i <= 3; i++) {
      const t = i / 4
      const cx = lerp(from[0], to[0], t)
      const cy = lerp(from[1], to[1], t)
      const cz = lerp(from[2], to[2], t)
      tube(grid, [[cx - 0.85, cy + 0.85, cz], [cx + 0.85, cy - 0.85, cz]], 0.3, 0.3, creamShadow)
    }
  }

  // Tronco musculoso: peito largo, cintura mais fina, quadril forte
  const torso = new VoxelGrid()
  const torsoProfile: Array<[number, number, number]> = [
    [-9, 7.2, 4.4], [-5, 6.5, 4.2], [0, 6.8, 4.5], [5, 7.9, 4.9],
    [9, 8.8, 5.1], [12, 8.2, 4.8], [14, 6.2, 4],
  ]
  const profileAt = (y: number): [number, number] => {
    for (let i = 1; i < torsoProfile.length; i++) {
      if (y <= torsoProfile[i][0]) {
        const [y0, rx0, rz0] = torsoProfile[i - 1]
        const [y1, rx1, rz1] = torsoProfile[i]
        const t = (y - y0) / (y1 - y0)
        return [lerp(rx0, rx1, t), lerp(rz0, rz1, t)]
      }
    }
    const last = torsoProfile[torsoProfile.length - 1]
    return [last[1], last[2]]
  }
  for (let y = -9; y <= 14; y++) {
    const [rx, rz] = profileAt(y)
    for (let x = -9; x <= 9; x++) {
      for (let z = -6; z <= 6; z++) {
        if ((x / rx) ** 2 + (z / rz) ** 2 > 1) continue
        let color = fur
        if (z > 1.8 && Math.abs(x) < rx - 1.8) color = furLight
        if (Math.abs(x) > rx - 1.1 || z < -2) color = furDark
        torso.set(x, y, z, color)
      }
    }
  }
  // Peitorais definidos e sulco central
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 3.4, 9.6, 3.6], [3.3, 2.9, 1.7], furLight)
    tube(torso, [[side * 5.6, 7.4, 4.2], [side * 3.2, 6.6, 4.9], [side * 0.8, 7, 4.9]], 0.42, 0.42, furDark)
  }
  // Mancha branca do peito/barriga, larga em cima e afunilando embaixo
  ellipsoid(torso, [0, 5.2, 4.2], [4.4, 5.8, 2], white)
  ellipsoid(torso, [0, -1.5, 4], [3.5, 4.8, 1.9], cream)
  ellipsoid(torso, [0, -6.4, 3.3], [2, 2.8, 1.6], cream)
  ellipsoid(torso, [0, 10.2, 4.6], [3.8, 2.3, 1.6], white)
  // Sulcos de abdômen sobre a mancha branca
  for (const ay of [1.8, -1.6, -4.8]) {
    tube(torso, [[-1.9, ay, 5.35], [1.9, ay, 5.35]], 0.34, 0.34, creamShadow)
  }
  tube(torso, [[0, 3.4, 5.5], [0, -6.2, 4.9]], 0.34, 0.3, creamShadow)
  // Cicatrizes costuradas no ombro e na lateral do peito
  stitches(torso, [-6.4, 12.2, 3.1], [-4.2, 10.4, 4.3])
  stitches(torso, [6.7, 4.6, 2.9], [5.6, 1.8, 3.9])
  // Pescoço curto e forte
  ellipsoid(torso, [0, 14.6, 0.2], [2.9, 2.4, 2.6], furDark)

  // Pelúcia do Monzaemon pendurada na cintura: ursinho amarelo de
  // orelhas redondas, focinho claro, barriga com X azul e patinhas
  const charm = new VoxelGrid()
  ellipsoid(charm, [0, -1.6, 0], [2.5, 2.9, 1.7], yellow)
  ellipsoid(charm, [0, -2.1, 1.15], [1.65, 2.05, 1], yellowLight)
  stamp(charm, ['B B', ' B ', 'B B'], 0, -1.1, 2.25, { B: blue })
  ellipsoid(charm, [0, 2.3, 0.2], [2.45, 2.3, 1.85], yellow)
  for (const side of [-1, 1]) {
    ellipsoid(charm, [side * 2.15, 4.25, 0], [1.15, 1.15, 0.85], yellow)
    ellipsoid(charm, [side * 2.15, 4.25, 0.65], [0.62, 0.62, 0.5], teddyDark)
    ellipsoid(charm, [side * 2.85, -0.6, 0.5], [1.05, 1.9, 1.05], yellow)
    ellipsoid(charm, [side * 1.75, -4.7, 0.7], [1.25, 1.05, 1.35], yellow)
    ellipsoid(charm, [side * 1.75, -4.9, 1.75], [0.8, 0.68, 0.6], teddyDark)
    charm.set(side * 1.05, 2.9, 1.95, black)
  }
  ellipsoid(charm, [0, 1.55, 1.55], [1.35, 0.95, 0.8], cream)
  charm.set(0, 2.05, 2.35, black)
  tube(charm, [[-0.85, 1.15, 2.25], [0, 0.85, 2.4], [0.85, 1.15, 2.25]], 0.3, 0.3, teddyDark)
  // Cordão que prende a pelúcia na cintura
  tube(charm, [[0, 4.6, -0.4], [0.4, 6.6, -1.2]], 0.34, 0.3, furDeep)

  // Cabeça: crânio laranja, focinho claro largo, óculos escuros
  const head = new VoxelGrid()
  const headRx = 6
  const headRy = 6
  const headRz = 5
  for (let x = -7; x <= 7; x++) {
    for (let y = -7; y <= 7; y++) {
      for (let z = -6; z <= 6; z++) {
        const taper = y < -2 ? 1 - (-2 - y) * 0.1 : 1
        if ((x / (headRx * taper)) ** 2 + (y / headRy) ** 2 + (z / (headRz * taper)) ** 2 > 1) continue
        let color = fur
        if (y > 3) color = furLight
        if (z < -2.4 || Math.abs(x) > 5) color = furDark
        head.set(x, y, z, color)
      }
    }
  }
  // Bochechas e focinho claro projetado
  ellipsoid(head, [0, -3.1, 3.6], [4.5, 2.7, 2.4], cream)
  ellipsoid(head, [0, -2.4, 4.8], [3.5, 1.9, 1.6], cream)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 4.6, -1.8, 2.6], [1.9, 2.4, 2.1], cream)
    // Orelha redonda com interior claro
    ellipsoid(head, [side * 6.2, 1, -0.4], [1.6, 2.5, 2.3], furDark)
    ellipsoid(head, [side * 6.9, 1, 0.1], [1, 1.8, 1.65], cream)
    ellipsoid(head, [side * 7.2, 1, 0.35], [0.6, 1.15, 1.05], creamShadow)
  }
  // Brinco de argola dourado na orelha esquerda
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2
    head.set(7.1, -2.4 + Math.sin(angle) * 1.25, 0.5 + Math.cos(angle) * 1.25, i % 3 ? gold : goldLight)
  }
  // Nariz pequeno escuro sobre o focinho
  ellipsoid(head, [0, -1, 6.1], [0.95, 0.68, 0.6], black)
  // Óculos escuros retangulares: lentes, ponte, hastes e brilho
  for (const side of [-1, 1]) {
    for (let x = 0.7; x <= 5.4; x += 0.5) {
      for (let y = 0.1; y <= 3.1; y += 0.5) {
        const corner = (x > 4.9 && (y > 2.6 || y < 0.6)) || (x < 1.1 && y > 2.6)
        if (corner) continue
        head.set(side * x, y, 5.25 - (x - 0.7) * 0.17, lens)
      }
    }
    stamp(head, ['S  ', ' S ', '  S'], side * 3.6, 2.85, 4.95, { S: lensShine })
    tube(head, [[side * 5.4, 2.5, 4.4], [side * 6.4, 2.4, 0.6], [side * 6.5, 2.2, -0.9]], 0.45, 0.38, black)
    tube(head, [[side * 0.7, 3.3, 5.3], [side * 5.4, 3.3, 4.5]], 0.43, 0.43, black)
  }
  tube(head, [[-0.9, 2.7, 5.4], [0.9, 2.7, 5.4]], 0.45, 0.45, black)
  // Topete pontudo varrido para trás, em mechas
  const crest: Array<[number, number, number]> = [
    // [x da base, altura da ponta, recuo]
    [-2.6, 10.6, -3.4], [-1.3, 12.6, -4.2], [0, 13.8, -4.8],
    [1.3, 12.2, -4.2], [2.6, 10.2, -3.4],
  ]
  for (const [cx, top, back] of crest) {
    tube(
      head,
      [
        [cx, 4.6, -0.6],
        [cx * 0.82, (4.6 + top) / 2, back * 0.45],
        [cx * 0.55, top, back],
      ],
      1.55,
      0.34,
      (t) => (t < 0.35 ? furLight : t < 0.75 ? fur : furDark)
    )
  }
  for (const side of [-1, 1]) {
    tube(head, [[side * 3.6, 4.2, -1.2], [side * 4.6, 7.4, -2.6], [side * 4.1, 9.6, -3.6]], 1.05, 0.36, fur)
    tube(head, [[side * 4.4, 2.8, -1.8], [side * 5.6, 4.6, -2.8]], 0.85, 0.36, furDark)
  }
  // Cicatriz costurada na testa, acima dos óculos
  stitches(head, [-3.9, 4.8, 3.8], [-1.6, 5.4, 4.3])

  // Microfone de palco: cabo escuro, anel prateado e cápsula de grade
  const microphone = () => {
    const grid = new VoxelGrid()
    tube(grid, [[0, -4.6, 0], [0, 1.6, 0]], 0.95, 1.1, black)
    tube(grid, [[0, -4.6, 0.85], [0, 1.2, 0.95]], 0.34, 0.34, grey)
    ellipsoid(grid, [0, 2.1, 0], [1.55, 0.85, 1.55], silver)
    ellipsoid(grid, [0, 4.3, 0], [2.35, 2.5, 2.35], silver)
    ellipsoid(grid, [0, 5.1, 0.9], [1.8, 1.7, 1.5], white)
    for (const gy of [3.3, 4.5, 5.7]) {
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2
        const r = gy === 4.5 ? 2.35 : 2.05
        grid.set(Math.cos(angle) * r, gy, Math.sin(angle) * r, grey)
      }
    }
    grid.set(0, 6.75, 0, silver)
    return grid
  }

  // Braço longo e musculoso, mão enorme de dedos com garras brancas;
  // o braço direito (lado -1) segura o microfone
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [side * 1.2, -1, 0], [3.9, 4.4, 3.6], fur)
    ellipsoid(grid, [side * 1.5, 0.6, 1.4], [3.2, 2.9, 2.6], furLight)
    tube(grid, [[side * 1.8, -3.6, 0], [side * 2.9, -10.5, 0.5]], 3.05, 2.45, fur)
    tube(grid, [[side * 1.8, -3.6, 2.5], [side * 2.9, -10.5, 3]], 0.6, 0.5, furLight)
    ellipsoid(grid, [side * 3.1, -12.6, 0.8], [2.9, 3.4, 2.7], fur)
    tube(grid, [[side * 3.2, -14.5, 0.9], [side * 3.7, -19.5, 1.4]], 2.55, 2.05, furDark)
    stitches(grid, [side * 3.4, -6.2, 2.9], [side * 4.3, -9.4, 2.6])
    // Mão grande com palma clara
    ellipsoid(grid, [side * 3.9, -22.2, 1.9], [2.9, 3.2, 2], fur)
    ellipsoid(grid, [side * 3.9, -22.6, 3.2], [2.35, 2.5, 1.25], cream)
    if (side < 0) {
      // Microfone inclinado na mão, cápsula para cima e para a frente
      const mic = microphone()
      mic.toCells().forEach((cell) => {
        grid.set(cell.x * 1.05 + side * 3.9, cell.y * 1.05 - 18.2, cell.z * 1.05 + 5.2 - cell.y * 0.22, cell.color)
      })
      // Dedos enrolados no cabo do microfone
      for (const fy of [-21.2, -22.8, -24.4]) {
        tube(grid, [[side * 3.9 - 2.3, fy, 6.2], [side * 3.9, fy - 0.4, 7], [side * 3.9 + 2.3, fy, 6.2]], 0.82, 0.65, fur)
      }
      tube(grid, [[side * 1.6, -21.2, 4.6], [side * 2.4, -23.2, 6.6]], 0.9, 0.62, fur)
    } else {
      for (const [off, len] of [[-2.2, 5.6], [-0.75, 6.8], [0.75, 6.4], [2.2, 5.2]] as const) {
        const fx = side * 3.9 + off
        tube(
          grid,
          [
            [fx, -24.6, 2.6],
            [fx + off * 0.3, -24.6 - len * 0.55, 3.4],
            [fx + off * 0.45, -24.6 - len, 3.1],
          ],
          0.88,
          0.58,
          fur
        )
        tube(
          grid,
          [
            [fx + off * 0.45, -24.6 - len, 3.1],
            [fx + off * 0.55, -25.6 - len, 3.9],
          ],
          0.52,
          0.16,
          white
        )
      }
      tube(grid, [[side * 1.5, -22.4, 3], [side * 0.2, -25.6, 3.9], [side * 0.9, -28.4, 3.7]], 0.9, 0.55, fur)
      tube(grid, [[side * 0.9, -28.4, 3.7], [side * 1.4, -29.6, 4.4]], 0.48, 0.16, white)
    }
    return grid
  }

  // Perna forte de coxa grossa e pé enorme com dedos e unhas brancas
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [side * 0.4, -5, 0], [4.7, 6.2, 4.1], fur)
    ellipsoid(grid, [side * 0.5, -3.4, 2], [3.4, 4.2, 2.4], furLight)
    tube(grid, [[side * 0.5, -9.5, 0.3], [side * 0.7, -15.5, 0.6]], 3.7, 2.9, fur)
    ellipsoid(grid, [side * 0.75, -17.4, 0.8], [2.85, 3.1, 2.7], furDark)
    tube(grid, [[side * 0.8, -19.5, 0.9], [side * 0.9, -23.5, 1.2]], 2.45, 2.05, fur)
    stitches(grid, [side * 2.9, -7.6, 2.7], [side * 3.6, -11.2, 2.2])
    // Pé longo e largo
    ellipsoid(grid, [side * 0.9, -25.2, 3.4], [4, 2.2, 5.6], fur)
    ellipsoid(grid, [side * 0.9, -24.3, 3.8], [3, 1.5, 4.2], furLight)
    for (const [off, len] of [[-2.55, 3.4], [-0.9, 4.3], [0.9, 4.1], [2.55, 3.2]] as const) {
      const fx = side * 0.9 + off
      tube(grid, [[fx, -25.6, 7.6], [fx + off * 0.14, -25.9, 7.6 + len]], 1.02, 0.82, fur)
      tube(grid, [[fx + off * 0.14, -25.5, 7.6 + len], [fx + off * 0.18, -24.9, 8.7 + len]], 0.62, 0.2, white)
    }
    return grid
  }

  // Cauda fina e longa enrolando pela lateral, de ponta branca
  const tail = new VoxelGrid()
  tube(
    tail,
    [
      [0, 0, 0], [-4.5, -4, -5], [-10.5, -8, -6.5], [-16, -7.5, -5],
      [-19, -3, -3], [-18.5, 3.5, -2],
    ],
    1.45,
    0.85,
    (t) => (t > 0.82 ? white : t > 0.45 ? fur : furDark)
  )

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 26, 0], torso)
      named(add(t, [-1.9, -8.2, 5.2], charm), 'monzaemon-charm')
      const h = add(t, [0, 19.2, 0.4], head)
      const jaw = add(h, [0, -4.9, 2.2], ellipsoid(new VoxelGrid(), [0, 0, 0], [2.6, 0.95, 2.1], cream))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [8.8, 11.6, 0.2], arm(1)), add(t, [-8.8, 11.6, 0.2], arm(-1))],
        legs: [add(body, [4.4, 26, 0], leg(1)), add(body, [-4.4, 26, 0], leg(-1))],
        tail: add(t, [0, -6.5, -3.6], tail),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -3.4, 6.2],
      chest: [0, 34, 7.4],
      grip: [0, 3, 8.6],
      special: createVoxelBipedProjectile({
        grid: microphone(),
        size: size * 1.7,
        colors: ['#FFFFFF', '#C084FC', '#1E1B4B'],
        joint: 'hand',
        origins: [[0, -0.42, 0.5]],
        range: 0.94,
        spin: 7,
      }),
    }
  )
}

export function createMetalEtemonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): macaco de Chrome Digizoid da
  // referência composta oficial (modelo next 0rder + arte oficial +
  // Digimon Analyzer + estátua Adventure): corpo prateado musculoso,
  // cabeça em cúpula pontuda, viseira/óculos escuros, sorriso de dentes
  // amarelos, kanji vermelho "mais forte" no peito, corrente dourada com
  // plaqueta, faixa preta no pulso, pelúcia preta do Monzaemon na
  // cintura, rebites nos ombros, banana do especial e cauda fina enrolada.
  const size = 0.038
  const chrome = '#B7C3D2'
  const chromeLight = '#E9EFF6'
  const chromeMid = '#93A6BB'
  const chromeDark = '#63788F'
  const chromeDeep = '#3F5268'
  const white = '#FFFFFF'
  const black = '#17151F'
  const lens = '#211E2C'
  const lensShine = '#9FB2C8'
  const red = '#D92323'
  const redDark = '#9E1518'
  const gold = '#E8B93C'
  const goldLight = '#FFD95E'
  const yellow = '#F2C230'
  const bananaDark = '#C98F12'
  const cream = '#F3E7CF'
  const brown = '#6B4A2A'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  const tube = (grid: VoxelGrid, points: Pt[], r0: number, r1: number, color: string | ((t: number) => string)) => {
    for (let s = 0; s < points.length - 1; s++) {
      const [x0, y0, z0] = points[s]
      const [x1, y1, z1] = points[s + 1]
      const steps = Math.max(2, Math.ceil(3.4 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))))
      for (let i = 0; i <= steps; i++) {
        const t = (s + i / steps) / (points.length - 1)
        const r = lerp(r0, r1, t)
        ellipsoid(
          grid,
          [lerp(x0, x1, i / steps), lerp(y0, y1, i / steps), lerp(z0, z1, i / steps)],
          [r, r, r],
          typeof color === 'function' ? color(t) : color
        )
      }
    }
    return grid
  }
  const stamp = (grid: VoxelGrid, pattern: string[], cx: number, topY: number, z: number, palette: Record<string, string>) => {
    pattern.forEach((row, ry) => {
      row.split('').forEach((ch, rx) => {
        const color = palette[ch]
        if (!color) return
        grid.set(cx + rx - (row.length - 1) / 2, topY - ry, z, color)
      })
    })
  }

  // Tronco cromado musculoso: ombros/peito largos, cintura fina
  const torso = new VoxelGrid()
  const torsoProfile: Array<[number, number, number]> = [
    [-9, 7, 4.3], [-5, 6.2, 4.1], [0, 6.6, 4.4], [5, 7.8, 4.9],
    [9, 8.9, 5.1], [12, 8.4, 4.8], [14, 6.1, 3.9],
  ]
  const profileAt = (y: number): [number, number] => {
    for (let i = 1; i < torsoProfile.length; i++) {
      if (y <= torsoProfile[i][0]) {
        const [y0, rx0, rz0] = torsoProfile[i - 1]
        const [y1, rx1, rz1] = torsoProfile[i]
        const t = (y - y0) / (y1 - y0)
        return [lerp(rx0, rx1, t), lerp(rz0, rz1, t)]
      }
    }
    const last = torsoProfile[torsoProfile.length - 1]
    return [last[1], last[2]]
  }
  for (let y = -9; y <= 14; y++) {
    const [rx, rz] = profileAt(y)
    for (let x = -9; x <= 9; x++) {
      for (let z = -6; z <= 6; z++) {
        if ((x / rx) ** 2 + (z / rz) ** 2 > 1) continue
        let color = chrome
        if (z > 2 && Math.abs(x) < rx - 2) color = chromeLight
        if (Math.abs(x) > rx - 1.2 || z < -2) color = chromeDark
        if (z < -3.6) color = chromeDeep
        torso.set(x, y, z, color)
      }
    }
  }
  // Peitorais, sulco central e abdômen definido
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 3.5, 9.7, 3.7], [3.4, 2.9, 1.7], chromeLight)
    tube(torso, [[side * 5.8, 7.3, 4.2], [side * 3.2, 6.5, 5], [side * 0.8, 6.9, 5]], 0.42, 0.42, chromeDark)
    ellipsoid(torso, [side * 2.1, 1.6, 4.3], [1.9, 2.2, 1.25], chromeLight)
    ellipsoid(torso, [side * 2, -2.6, 4.15], [1.8, 2, 1.2], chrome)
    ellipsoid(torso, [side * 1.8, -6.2, 3.8], [1.6, 1.8, 1.1], chromeMid)
  }
  for (const ay of [3.9, -0.5, -4.5]) {
    tube(torso, [[-2.8, ay, 5.15], [2.8, ay, 5.15]], 0.36, 0.36, chromeDark)
  }
  tube(torso, [[0, 6.2, 5.45], [0, -7.4, 4.7]], 0.36, 0.32, chromeDark)
  // Brilho especular do cromo e costuras de placas nas laterais
  tube(torso, [[-5.9, 12.4, 3.4], [-6.8, 6, 3], [-6.1, -2, 3.2]], 0.5, 0.42, white)
  tube(torso, [[6.7, 11, 2.8], [7.2, 4, 2.5]], 0.42, 0.38, chromeLight)
  for (const side of [-1, 1]) {
    tube(torso, [[side * 7.4, 3.2, 1.8], [side * 6.7, -4.5, 2.2]], 0.34, 0.34, chromeDeep)
  }
  ellipsoid(torso, [0, 14.6, 0.2], [2.9, 2.4, 2.6], chromeDark)

  // Kanji vermelho do peito (peça king-etching), seguindo a curva do peito
  const engraving = new VoxelGrid()
  const kanjiLeft = [
    '#####',
    '  #  ',
    '#### ',
    '#  # ',
    '#### ',
    ' # # ',
    '# # #',
    '  #  ',
  ]
  const kanjiRight = [
    ' ####',
    ' #  #',
    '#####',
    ' ####',
    '##  #',
    ' ####',
    ' #   ',
    ' # ##',
  ]
  const stampKanji = (pattern: string[], cx: number) => {
    pattern.forEach((row, ry) => {
      row.split('').forEach((ch, rx) => {
        if (ch !== '#') return
        const x = cx + rx - 2
        engraving.set(x, 3.5 - ry, -((Math.abs(x) / 6) ** 2) * 1.35, ry < 2 ? red : redDark)
      })
    })
  }
  stampKanji(kanjiLeft, -3.3)
  stampKanji(kanjiRight, 3.3)

  // Corrente dourada em V com plaqueta pendurada sobre o peito
  const chain = new VoxelGrid()
  const chainPoints: Pt[] = [
    [-4.6, 5.6, -0.9], [-3.4, 3.2, 0.25], [-1.7, 1.2, 0.75], [0, 0.2, 0.9],
    [1.7, 1.2, 0.75], [3.4, 3.2, 0.25], [4.6, 5.6, -0.9],
  ]
  tube(chain, chainPoints, 0.58, 0.58, gold)
  chainPoints.forEach(([x, y, z], i) => chain.set(x, y, z + 0.42, i % 2 ? goldLight : gold))
  ellipsoid(chain, [0, -2.1, 0.9], [1.15, 2.1, 0.55], gold)
  ellipsoid(chain, [0, -1.9, 1.25], [0.62, 1.45, 0.34], goldLight)
  chain.set(0, -0.35, 1.45, chromeDeep)

  // Pelúcia preta do Monzaemon na cintura: olhos vermelhos, barriga
  // clara com costura em X e patinhas
  const charm = new VoxelGrid()
  ellipsoid(charm, [0, -1.6, 0], [2.5, 2.9, 1.7], black)
  ellipsoid(charm, [0, -2.1, 1.15], [1.6, 2, 1], cream)
  stamp(charm, ['B B', ' B ', 'B B'], 0, -1.1, 2.25, { B: black })
  ellipsoid(charm, [0, 2.3, 0.2], [2.45, 2.3, 1.85], black)
  for (const side of [-1, 1]) {
    ellipsoid(charm, [side * 2.15, 4.25, 0], [1.15, 1.15, 0.85], black)
    ellipsoid(charm, [side * 2.15, 4.25, 0.65], [0.62, 0.62, 0.5], chromeDeep)
    ellipsoid(charm, [side * 2.85, -0.6, 0.5], [1.05, 1.9, 1.05], black)
    ellipsoid(charm, [side * 1.75, -4.7, 0.7], [1.25, 1.05, 1.35], black)
    ellipsoid(charm, [side * 1.75, -4.9, 1.75], [0.8, 0.68, 0.6], cream)
    charm.set(side * 1.05, 2.9, 1.95, red)
  }
  ellipsoid(charm, [0, 1.55, 1.55], [1.35, 0.95, 0.8], cream)
  charm.set(0, 2.05, 2.35, black)
  tube(charm, [[-0.85, 1.15, 2.25], [0, 0.85, 2.4], [0.85, 1.15, 2.25]], 0.3, 0.3, chromeDeep)
  tube(charm, [[0, 4.6, -0.4], [0.4, 6.6, -1.2]], 0.34, 0.3, chromeDeep)

  // Cabeça em cúpula pontuda de cromo, viseira escura e focinho claro
  const head = new VoxelGrid()
  for (let x = -7; x <= 7; x++) {
    for (let y = -7; y <= 9; y++) {
      for (let z = -6; z <= 6; z++) {
        const topTaper = y > 2 ? Math.max(0.18, 1 - (y - 2) * 0.13) : 1
        const jawTaper = y < -2 ? 1 - (-2 - y) * 0.09 : 1
        const taper = Math.min(topTaper, jawTaper)
        if ((x / (6 * taper)) ** 2 + ((y - 1) / 7.2) ** 2 + (z / (5 * taper)) ** 2 > 1) continue
        let color = chrome
        if (y > 3 && z > -1) color = chromeLight
        if (z < -2.4 || Math.abs(x) > 5) color = chromeDark
        if (z < -3.8) color = chromeDeep
        head.set(x, y, z, color)
      }
    }
  }
  // Ponta central da cúpula, varrida levemente para trás
  tube(head, [[0, 5.2, -0.4], [0, 8.8, -1.2], [0, 12.2, -2.2]], 2.15, 0.3, (t) => (t < 0.4 ? chromeLight : chromeMid))
  tube(head, [[-1.15, 6.4, 0.8], [-0.7, 9.6, -0.5]], 0.42, 0.3, white)
  // Bochechas e focinho projetado
  ellipsoid(head, [0, -3.2, 3.6], [4.5, 2.7, 2.4], chromeLight)
  ellipsoid(head, [0, -2.5, 4.8], [3.5, 1.9, 1.6], cream)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 4.6, -1.9, 2.6], [1.9, 2.4, 2.1], chromeMid)
    ellipsoid(head, [side * 6.1, 1.1, -0.4], [1.55, 2.4, 2.25], chromeDark)
    ellipsoid(head, [side * 6.8, 1.1, 0.1], [0.95, 1.7, 1.6], chromeMid)
    ellipsoid(head, [side * 7.1, 1.1, 0.35], [0.55, 1.05, 1], chromeDeep)
  }
  // Argola dourada na orelha esquerda
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2
    head.set(7, -2.3 + Math.sin(angle) * 1.2, 0.5 + Math.cos(angle) * 1.2, i % 3 ? gold : goldLight)
  }
  ellipsoid(head, [0, -1.15, 6.05], [0.95, 0.65, 0.6], chromeDeep)
  // Sorriso largo de dentes amarelos
  tube(head, [[-3.1, -3.15, 5.65], [-1.4, -3.85, 6.15], [1.4, -3.85, 6.15], [3.1, -3.15, 5.65]], 0.42, 0.42, black)
  stamp(head, ['Y Y Y Y', 'Y Y Y Y'], 0, -3.55, 6.05, { Y: yellow })
  stamp(head, ['Y     Y'], 0, -4.55, 5.75, { Y: yellow })
  // Viseira/óculos escuros envolvendo a frente e as laterais
  for (const side of [-1, 1]) {
    for (let x = 0.4; x <= 5.7; x += 0.5) {
      for (let y = 0.7; y <= 3.5; y += 0.5) {
        const corner = (x > 5.1 && (y > 3 || y < 1.2)) || (x < 0.9 && y > 3)
        if (corner) continue
        head.set(side * x, y, 5.3 - (x - 0.4) * 0.2, lens)
      }
    }
    stamp(head, ['S  ', ' S ', '  S'], side * 3.7, 3.3, 4.85, { S: lensShine })
    tube(head, [[side * 5.7, 2.9, 4.25], [side * 6.5, 2.7, 0.6], [side * 6.4, 2.5, -1.2]], 0.52, 0.42, black)
    tube(head, [[side * 0.4, 3.85, 5.35], [side * 5.7, 3.85, 4.35]], 0.46, 0.46, black)
    tube(head, [[side * 0.4, 0.45, 5.3], [side * 5.5, 0.45, 4.4]], 0.4, 0.4, chromeDeep)
  }
  tube(head, [[-0.8, 3.2, 5.45], [0.8, 3.2, 5.45]], 0.46, 0.46, black)

  // Banana curva com cascas abertas (Banana Slip)
  const banana = () => {
    const grid = new VoxelGrid()
    tube(
      grid,
      [[-3.6, 2.8, 0], [-2.2, 0.4, 0.4], [0, -0.9, 0.6], [2.4, -0.2, 0.4], [3.9, 2.2, 0]],
      1.05,
      0.72,
      (t) => (t > 0.85 ? bananaDark : yellow)
    )
    tube(grid, [[-3.4, 2.2, 0.75], [-1.8, 0.2, 1.25], [0.4, -0.55, 1.45], [2.8, 0.7, 1.1]], 0.36, 0.3, goldLight)
    tube(grid, [[3.9, 2.2, 0], [4.5, 3.7, -0.2]], 0.55, 0.38, brown)
    // Cascas abertas para baixo a partir do centro
    for (const [dx, dz] of [[-2.6, 0.8], [0, 1.5], [2.6, 0.8], [0, -1.4]] as const) {
      tube(grid, [[0, -0.9, 0.5], [dx * 0.6, -3, 0.5 + dz * 0.6], [dx, -4.7, 0.5 + dz]], 0.72, 0.28, (t) => (t < 0.35 ? cream : yellow))
    }
    return grid
  }

  // Braço cromado musculoso, rebite no ombro e mão enorme com garras;
  // o direito em punho, o esquerdo leva a faixa preta no pulso
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [side * 1.2, -1, 0], [3.9, 4.4, 3.6], chrome)
    ellipsoid(grid, [side * 1.5, 0.6, 1.4], [3.2, 2.9, 2.6], chromeLight)
    // Rebite circular do ombro com fenda em cruz
    ellipsoid(grid, [side * 2.4, 0.9, 3.15], [1.25, 1.25, 0.65], chromeDeep)
    tube(grid, [[side * 2.4 - 0.8, 0.9, 3.8], [side * 2.4 + 0.8, 0.9, 3.8]], 0.3, 0.3, black)
    tube(grid, [[side * 2.4, 0.1, 3.8], [side * 2.4, 1.7, 3.8]], 0.3, 0.3, black)
    tube(grid, [[side * 1.8, -3.6, 0], [side * 2.9, -10.5, 0.5]], 3.05, 2.45, chrome)
    tube(grid, [[side * 1.4, -3.6, 2.7], [side * 2.5, -10.5, 3.1]], 0.55, 0.45, white)
    ellipsoid(grid, [side * 3.1, -12.6, 0.8], [2.9, 3.4, 2.7], chromeMid)
    tube(grid, [[side * 3.2, -14.5, 0.9], [side * 3.7, -19.5, 1.4]], 2.55, 2.05, chromeDark)
    if (side > 0) {
      // Faixa preta larga no antebraço/pulso com filete dourado
      tube(grid, [[side * 3.45, -16.6, 1.15], [side * 3.65, -19.3, 1.4]], 2.85, 2.6, black)
      tube(grid, [[side * 3.45, -16.6, 3.75], [side * 3.65, -19.3, 3.95]], 0.4, 0.4, gold)
    }
    ellipsoid(grid, [side * 3.9, -22.2, 1.9], [2.9, 3.2, 2], chrome)
    ellipsoid(grid, [side * 3.9, -22.6, 3.2], [2.35, 2.5, 1.25], chromeLight)
    if (side < 0) {
      // Punho fechado do No.1 Punch
      ellipsoid(grid, [side * 3.9, -25.2, 3.1], [2.75, 2.5, 2.2], chrome)
      for (const off of [-1.9, -0.65, 0.65, 1.9]) {
        ellipsoid(grid, [side * 3.9 + off, -26.7, 4.35], [0.78, 0.9, 0.85], chromeLight)
      }
      tube(grid, [[side * 1.7, -23.4, 4.4], [side * 2.5, -25.8, 5.2]], 0.95, 0.7, chromeMid)
    } else {
      for (const [off, len] of [[-2.2, 5.6], [-0.75, 6.8], [0.75, 6.4], [2.2, 5.2]] as const) {
        const fx = side * 3.9 + off
        tube(
          grid,
          [
            [fx, -24.6, 2.6],
            [fx + off * 0.3, -24.6 - len * 0.55, 3.4],
            [fx + off * 0.45, -24.6 - len, 3.1],
          ],
          0.88,
          0.58,
          chrome
        )
        tube(
          grid,
          [
            [fx + off * 0.45, -24.6 - len, 3.1],
            [fx + off * 0.55, -25.6 - len, 3.9],
          ],
          0.52,
          0.16,
          chromeDeep
        )
      }
      tube(grid, [[side * 1.5, -22.4, 3], [side * 0.2, -25.6, 3.9], [side * 0.9, -28.4, 3.7]], 0.9, 0.55, chromeMid)
      tube(grid, [[side * 0.9, -28.4, 3.7], [side * 1.4, -29.6, 4.4]], 0.48, 0.16, chromeDeep)
    }
    return grid
  }

  // Perna cromada forte e pé enorme com dedos e unhas claras
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [side * 0.4, -5, 0], [4.7, 6.2, 4.1], chrome)
    ellipsoid(grid, [side * 0.5, -3.4, 2], [3.4, 4.2, 2.4], chromeLight)
    tube(grid, [[side * 0.5, -9.5, 0.3], [side * 0.7, -15.5, 0.6]], 3.7, 2.9, chromeMid)
    ellipsoid(grid, [side * 0.75, -17.4, 0.8], [2.85, 3.1, 2.7], chromeDark)
    tube(grid, [[side * 0.8, -19.5, 0.9], [side * 0.9, -23.5, 1.2]], 2.45, 2.05, chrome)
    tube(grid, [[side * 0.2, -8, 3.4], [side * 0.4, -16, 3.5], [side * 0.6, -22, 3.2]], 0.48, 0.4, white)
    ellipsoid(grid, [side * 0.9, -25.2, 3.4], [4, 2.2, 5.6], chrome)
    ellipsoid(grid, [side * 0.9, -24.3, 3.8], [3, 1.5, 4.2], chromeLight)
    for (const [off, len] of [[-2.55, 3.4], [-0.9, 4.3], [0.9, 4.1], [2.55, 3.2]] as const) {
      const fx = side * 0.9 + off
      tube(grid, [[fx, -25.6, 7.6], [fx + off * 0.14, -25.9, 7.6 + len]], 1.02, 0.82, chrome)
      tube(grid, [[fx + off * 0.14, -25.5, 7.6 + len], [fx + off * 0.18, -24.9, 8.7 + len]], 0.62, 0.2, cream)
    }
    return grid
  }

  // Cauda fina de cromo enrolando pela lateral
  const tail = new VoxelGrid()
  tube(
    tail,
    [
      [0, 0, 0], [-4.5, -4, -5], [-10.5, -8, -6.5], [-16, -7.5, -5],
      [-19, -3, -3], [-18.5, 3.5, -2],
    ],
    1.35,
    0.7,
    (t) => (t > 0.82 ? chromeDeep : t > 0.45 ? chromeMid : chromeDark)
  )

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 26, 0], torso)
      named(add(t, [0, 9.2, 5.55], engraving), 'king-etching')
      add(t, [0, 12.6, 5.05], chain)
      named(add(t, [-5.4, -8.2, 4.1], charm), 'monzaemon-charm')
      const h = add(t, [0, 19.2, 0.4], head)
      const jaw = add(h, [0, -4.9, 2.2], ellipsoid(new VoxelGrid(), [0, 0, 0], [2.6, 0.95, 2.1], chromeLight))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [9.5, 11.6, 0.2], arm(1)), add(t, [-9.5, 11.6, 0.2], arm(-1))],
        legs: [add(body, [4.7, 26, 0], leg(1)), add(body, [-4.7, 26, 0], leg(-1))],
        tail: add(t, [0, -6.5, -3.6], tail),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -3.4, 6.2],
      chest: [0, 34, 7.4],
      grip: [0, 3, 8.6],
      special: createVoxelBipedProjectile({
        grid: banana(),
        size: size * 1.8,
        colors: ['#FFFFFF', '#F2C230', '#6B4A2A'],
        joint: 'hand',
        origins: [[0, -0.42, 0.5]],
        range: 0.94,
        spin: 7,
      }),
    }
  )
}

export function createPuppetmonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): marionete de madeira da
  // referência composta oficial (settei de Adventure frente/lado/costas +
  // modelo e arte de New Century): cabeça de madeira cinzenta com chapéu
  // vermelho de caveira amarela e antena com bola, nariz metálico longo,
  // boca costurada em zigue-zague, suspensórios azuis com balas douradas,
  // shorts azuis rasgados, luvas brancas, botas de madeira com faixas de
  // metal, cruz de tábuas nas costas com fios vermelhos até pulsos e
  // tornozelos e o martelo gigante de tambor de revólver.
  const size = 0.038
  const wood = '#8A7A63'
  const woodLight = '#A89477'
  const woodDark = '#66573F'
  const woodDeep = '#4A3E2C'
  const plank = '#9C6B47'
  const plankDark = '#7A4F31'
  const red = '#D93A2E'
  const redDark = '#A32420'
  const stringRed = '#C1272D'
  const blue = '#1E9BD8'
  const blueDark = '#14719E'
  const gold = '#F2B01E'
  const goldLight = '#FFD95E'
  const metal = '#B9C0C7'
  const metalDark = '#6E767F'
  const metalDeep = '#454B53'
  const white = '#F6F3EA'
  const black = '#211D1A'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  const tube = (grid: VoxelGrid, points: Pt[], r0: number, r1: number, color: string | ((t: number) => string)) => {
    for (let s = 0; s < points.length - 1; s++) {
      const [x0, y0, z0] = points[s]
      const [x1, y1, z1] = points[s + 1]
      const steps = Math.max(2, Math.ceil(3.4 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))))
      for (let i = 0; i <= steps; i++) {
        const t = (s + i / steps) / (points.length - 1)
        const r = lerp(r0, r1, t)
        ellipsoid(
          grid,
          [lerp(x0, x1, i / steps), lerp(y0, y1, i / steps), lerp(z0, z1, i / steps)],
          [r, r, r],
          typeof color === 'function' ? color(t) : color
        )
      }
    }
    return grid
  }
  const stamp = (grid: VoxelGrid, pattern: string[], cx: number, topY: number, z: number, palette: Record<string, string>) => {
    pattern.forEach((row, ry) => {
      row.split('').forEach((ch, rx) => {
        const color = palette[ch]
        if (!color) return
        grid.set(cx + rx - (row.length - 1) / 2, topY - ry, z, color)
      })
    })
  }

  // Tronco de madeira com suspensórios, balas, cinto e shorts rasgados
  const torso = new VoxelGrid()
  for (let y = 0; y <= 13; y++) {
    const rx = y > 10 ? 6.4 : y > 4 ? 5.9 : 5.5
    const rz = y > 10 ? 4.1 : 3.8
    for (let x = -7; x <= 7; x++) {
      for (let z = -5; z <= 5; z++) {
        if ((x / rx) ** 2 + (z / rz) ** 2 > 1) continue
        let color = wood
        if (z > 2.4) color = woodLight
        if (z < -2.4 || Math.abs(x) > 5.2) color = woodDark
        torso.set(x, y, z, color)
      }
    }
  }
  // Rachaduras e engrenagem no peito
  for (const [x, y] of [[-1, 11], [0, 10], [1, 9], [0, 8], [-2, 7], [2, 6], [0, 5]] as const) {
    torso.set(x, y, 4, woodDeep)
  }
  ellipsoid(torso, [0, 8.5, 3.6], [1.7, 1.7, 0.9], metalDark)
  torso.set(0, 9, 5, metalDeep).set(0, 8, 5, metalDeep)
  for (const side of [-1, 1]) {
    // Suspensório azul com três balas douradas horizontais
    torso.box(side * 3.4, 2, 3.4, side * 4.6, 13, 4.2, blue)
    torso.box(side * 3.4, 2, -4.2, side * 4.6, 13, -3.4, blueDark)
    for (let i = 0; i < 3; i++) {
      const y = 10.6 - i * 1.9
      torso.box(side * 2.9, y, 4.4, side * 5.1, y + 0.9, 5, gold)
      torso.box(side * 2.9, y + 0.9, 5, side * 5.1, y + 0.9, 5, goldLight)
    }
    // Shorts azul: perna bufante com barra rasgada em pontas
    for (let y = -8; y <= 1; y++) {
      const rx = y > -3 ? 4.6 : 4.1
      for (let x = -5; x <= 5; x++) {
        for (let z = -5; z <= 5; z++) {
          const cx = side * 3.1
          if (((x + cx - cx) / 1) ** 2 > 999) continue
          if (((x) / rx) ** 2 + (z / 3.9) ** 2 > 1) continue
          const ragged = y === -8 && ((x + z) % 3 === 0)
          if (ragged) continue
          torso.set(cx + x * 0.82, y, z, z > 2 ? blue : z < -2 ? blueDark : '#1B8CC4')
        }
      }
    }
  }
  torso.box(-5.6, 0.6, -4, 5.6, 2.2, 4.2, black)
  torso.box(-1.6, 0.6, 4.3, 1.6, 2.2, 4.9, metal)
  torso.box(-0.8, 1.1, 5, 0.8, 1.8, 5, black)
  // Pescoço de madeira
  tube(torso, [[0, 12.5, 0], [0, 15.5, 0]], 2.1, 1.9, woodDark)

  // Cabeça de madeira com chapéu vermelho
  const head = new VoxelGrid()
  for (let x = -8; x <= 8; x++) {
    for (let y = -7; y <= 7; y++) {
      for (let z = -7; z <= 7; z++) {
        const jawTaper = y < -2 ? 1 - (-2 - y) * 0.07 : 1
        if ((x / (7.2 * jawTaper)) ** 2 + (y / 6.6) ** 2 + (z / 6.2) ** 2 > 1) continue
        let color = wood
        if (z > 3.4 && y > -3) color = woodLight
        if (z < -3.4 || Math.abs(x) > 6.2 || y < -5) color = woodDark
        head.set(x, y, z, color)
      }
    }
  }
  // Chapéu: cúpula vermelha cobrindo topo e laterais, ponta atrás
  for (let x = -8; x <= 8; x++) {
    for (let y = 1; y <= 10; y++) {
      for (let z = -8; z <= 7; z++) {
        const dome = (x / 7.7) ** 2 + ((y - 2.6) / 6.4) ** 2 + ((z + 0.6) / 6.9) ** 2
        if (dome > 1) continue
        if (y < 3.4 && z > 2.5) continue
        head.set(x, y, z, y > 7.4 ? '#E8503F' : z < -4.5 || Math.abs(x) > 6.6 ? redDark : red)
      }
    }
  }
  tube(head, [[0, 6.5, -6], [0, 5, -10.5], [0, 3, -13]], 2.6, 0.7, red)
  // Antena com bola amarela
  tube(head, [[2.6, 8.6, -1.5], [3.6, 12.5, -2], [4.1, 15, -2.2]], 0.55, 0.45, redDark)
  ellipsoid(head, [4.2, 16.4, -2.2], [1.9, 1.9, 1.9], gold)
  ellipsoid(head, [3.7, 17.1, -1.2], [0.9, 0.9, 0.9], goldLight)
  // Caveira amarela do chapéu
  stamp(head, ['.YYY.'], 0, 6.9, 4.9, { Y: gold })
  stamp(head, ['YKYKY'], 0, 5.9, 5.9, { Y: gold, K: black })
  stamp(head, ['YYYYY'], 0, 4.9, 6.5, { Y: gold })
  stamp(head, ['.Y.Y.'], 0, 3.9, 6.8, { Y: gold })
  // Olhos semicerrados sob a aba, pupila escura com brilho
  for (const side of [-1, 1]) {
    stamp(
      head,
      ['KKKKK', 'WWWWW', 'WWKWW', '.KKK.'],
      side * 3.4,
      2.4,
      6.15,
      { K: black, W: white }
    )
    head.set(side * 3.4, 0.4, 6.3, black)
    // Parafuso na lateral da cabeça
    ellipsoid(head, [side * 7.1, -0.5, 0.5], [0.8, 1.5, 1.5], metalDark)
    head.set(side * 7.8, -0.5, 0.5, metal)
  }
  // Nariz metálico longo de Pinóquio, com anéis
  tube(head, [[0, -0.6, 5.4], [0, -0.9, 10], [0, -1.1, 14.5]], 1.55, 0.42, metal)
  ellipsoid(head, [0, -0.75, 8.2], [1.35, 1.35, 0.8], metalDark)
  ellipsoid(head, [0, -0.95, 11.4], [0.95, 0.95, 0.65], metalDark)
  head.set(0, -1.1, 15.2, metalDeep)
  // Boca costurada em zigue-zague
  const mouth: Array<[number, number]> = [
    [-3.6, -4.2], [-2.7, -3.4], [-1.8, -4.3], [-0.9, -3.4], [0, -4.3],
    [0.9, -3.4], [1.8, -4.3], [2.7, -3.4], [3.6, -4.2],
  ]
  for (let i = 0; i < mouth.length - 1; i++) {
    voxelLine(head, [mouth[i][0], mouth[i][1], 5.9], [mouth[i + 1][0], mouth[i + 1][1], 5.9], black, 0.3)
  }
  for (const [x, y] of [[-4.6, -1.8], [4.7, -2.2], [-2.2, -5.8], [2.4, -5.9]] as const) {
    head.set(x, y, 5.6, woodDeep)
  }

  // Cruz de tábuas nas costas + fios vermelhos
  const frame = new VoxelGrid()
  const plankLine = (from: [number, number], to: [number, number]) => {
    const steps = 44
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const cx = lerp(from[0], to[0], t)
      const cy = lerp(from[1], to[1], t)
      const dx = to[0] - from[0]
      const dy = to[1] - from[1]
      const len = Math.hypot(dx, dy)
      const px = -dy / len
      const py = dx / len
      for (let w = -2.3; w <= 2.3; w += 0.55) {
        const edge = Math.abs(w) > 1.9
        frame.set(cx + px * w, cy + py * w, -6.2, edge ? plankDark : plank)
        frame.set(cx + px * w, cy + py * w, -7.3, plankDark)
      }
      if (i % 9 === 0) frame.set(cx, cy, -5.6, woodDeep)
    }
  }
  plankLine([-13.5, -11], [13.5, 17])
  plankLine([13.5, -11], [-13.5, 17])
  ellipsoid(frame, [0, 3, -6.4], [2.2, 2.2, 1.1], metalDark)
  frame.set(0, 3, -5.4, metal)
  // Fios: das pontas das tábuas aos pulsos e tornozelos, com folga
  const string = (points: Pt[]) => {
    for (let i = 0; i < points.length - 1; i++) voxelLine(frame, points[i], points[i + 1], stringRed, 0.55)
  }
  for (const side of [-1, 1]) {
    string([[side * 13, 16.5, -6], [side * 14.5, 4, -4.5], [side * 11.5, -7, -2], [side * 8.6, -10.5, 0.5]])
    string([[side * 13, -10.5, -6], [side * 13.5, -19, -4], [side * 8, -25.5, -2], [side * 4.6, -27.5, 0]])
    ellipsoid(frame, [side * 13.2, 16.8, -5.8], [0.9, 0.9, 0.9], gold)
    ellipsoid(frame, [side * 13.2, -10.8, -5.8], [0.9, 0.9, 0.9], gold)
  }
  string([[0, 17.5, -6], [1.5, 22, -4.5], [2.8, 25.5, -3]])

  // Braços de madeira com luvas brancas grandes
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [side * 0.6, 0.5, 0], [2.7, 2.9, 2.7], metalDark)
    grid.set(side * 3, 0.5, 0, metal)
    tube(grid, [[side * 0.8, -1, 0], [side * 1.6, -7.5, 0.4]], 1.95, 1.6, wood)
    ellipsoid(grid, [side * 1.7, -8.6, 0.5], [1.9, 1.7, 1.9], metalDark)
    tube(grid, [[side * 1.8, -9.5, 0.6], [side * 2.2, -14, 1]], 1.6, 1.45, woodLight)
    // Punho de metal e luva branca com dedos
    ellipsoid(grid, [side * 2.3, -14.8, 1.1], [2, 1.5, 2], metal)
    ellipsoid(grid, [side * 2.5, -17.6, 1.4], [2.7, 3.3, 2.5], white)
    for (const off of [-1.7, -0.6, 0.6, 1.7]) {
      tube(grid, [[side * 2.5 + off, -19.8, 1.8], [side * 2.5 + off * 1.12, -22.4, 2.3]], 0.78, 0.62, white)
    }
    tube(grid, [[side * 0.4, -17.8, 2.2], [side * -0.6, -20, 3]], 0.85, 0.65, white)
    return grid
  }

  // Pernas: joelho de metal, bota de madeira e pé em bloco
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    tube(grid, [[0, -6, 0], [side * 0.3, -10.5, 0.2]], 2.3, 2, wood)
    ellipsoid(grid, [side * 0.35, -11.8, 0.3], [2.5, 2.1, 2.5], metalDark)
    grid.set(side * 0.35, -11.8, 2.9, metal)
    // Bota trapezoidal de madeira
    for (let y = -21; y <= -13; y++) {
      const t = (-13 - y) / 8
      const rx = lerp(2.5, 3.4, t)
      const rz = lerp(2.4, 3.1, t)
      for (let x = -4; x <= 4; x++) {
        for (let z = -4; z <= 4; z++) {
          if ((x / rx) ** 2 + ((z - 0.3) / rz) ** 2 > 1) continue
          grid.set(side * 0.4 + x, y, z, z > 1.8 ? woodLight : z < -1.8 ? woodDark : wood)
        }
      }
    }
    // Faixa de metal com rebites no topo da bota
    for (let x = -3; x <= 3; x++) {
      for (let z = -3; z <= 3; z++) {
        if ((x / 3) ** 2 + ((z - 0.3) / 2.9) ** 2 > 1) continue
        if ((x / 2.2) ** 2 + ((z - 0.3) / 2.1) ** 2 < 1) continue
        grid.set(side * 0.4 + x, -13.6, z, metal)
        grid.set(side * 0.4 + x, -14.6, z, metalDark)
      }
    }
    for (const x of [-2.4, 0, 2.4]) grid.set(side * 0.4 + x, -14, 3.2, metalDeep)
    // Pé em bloco de madeira
    grid.box(side * 0.4 - 3.2, -24.4, -2.6, side * 0.4 + 3.2, -21.4, 5.2, woodDark)
    grid.box(side * 0.4 - 3.2, -21.4, -2.6, side * 0.4 + 3.2, -20.8, 5.2, wood)
    grid.box(side * 0.4 - 3.2, -24.4, 4.4, side * 0.4 + 3.2, -22.4, 5.2, woodDeep)
    return grid
  }

  // Martelo gigante: cabo longo e tambor de revólver com balas
  const hammer = new VoxelGrid()
  tube(hammer, [[-9, -7, 0], [0, 2, 0], [9.5, 13.5, 0]], 1.05, 0.95, metal)
  tube(hammer, [[-9, -7, 0], [-11, -9.5, 0]], 1.2, 1, metalDark)
  const drum = new VoxelGrid()
  for (let z = -4.4; z <= 4.4; z += 0.55) {
    const face = Math.abs(z) > 3.6
    for (let x = -7; x <= 7; x++) {
      for (let y = -7; y <= 7; y++) {
        const r2 = (x / 6.8) ** 2 + (y / 6.8) ** 2
        if (r2 > 1) continue
        drum.set(x, y, z, face ? metal : r2 > 0.78 ? metalDark : '#8B949E')
      }
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6
    const bx = Math.cos(a) * 4.1
    const by = Math.sin(a) * 4.1
    ellipsoid(drum, [bx, by, 4.6], [1.75, 1.75, 0.8], gold)
    ellipsoid(drum, [bx, by, 5.1], [1.1, 1.1, 0.6], goldLight)
    ellipsoid(drum, [bx, by, -4.6], [1.6, 1.6, 0.7], metalDeep)
  }
  ellipsoid(drum, [0, 0, 4.7], [1.5, 1.5, 0.9], metalDeep)
  drum.set(0, 0, 5.6, black)
  // Projétil do especial: bala dourada
  const bullet = new VoxelGrid()
  tube(bullet, [[0, 0, -3.4], [0, 0, 1.6]], 1.5, 1.5, gold)
  tube(bullet, [[0, 0, 1.6], [0, 0, 4.6]], 1.45, 0.35, goldLight)
  ellipsoid(bullet, [0, 0, -3.8], [1.7, 1.7, 0.7], metalDark)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 24.6, 0], torso)
      named(add(t, [0, 3, -2.4], frame), 'cross-frame')
      const h = add(t, [0, 17.4, 0.2], head)
      const right = add(t, [6.6, 11.4, 0.2], arm(1))
      const weapon = named(add(right, [2.6, -18.6, 3.4], hammer), 'bullet-hammer')
      named(add(weapon, [12.5, 17.5, 0], drum), 'revolver-cylinder')
      const jaw = add(h, [0, -5.6, 2.4], ellipsoid(new VoxelGrid(), [0, 0, 0], [2.9, 1.1, 2.4], woodDark))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [right, add(t, [-6.6, 11.4, 0.2], arm(-1))],
        legs: [add(body, [3.6, 24.6, 0], leg(1)), add(body, [-3.6, 24.6, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -3.8, 7.2],
      chest: [0, 33, 6.4],
      grip: [0, 3.4, 8.4],
      special: createVoxelBipedProjectile({
        grid: bullet,
        size: size * 1.7,
        colors: ['#FFD95E', '#F2B01E', '#C1272D'],
        joint: 'hand',
        origins: [[0, -0.35, 0.46]],
        range: 0.94,
        spin: 6,
      }),
    }
  )
}

export function createApocalymonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): forma verdadeira da referência
  // composta (Reference Book + New Century + settei de Adventure + modelo):
  // poliedro gigante azul-marinho/dourado facetado com ponta embaixo, torso
  // humanoide azul musculoso emergindo do topo, capa vermelha por dentro,
  // gola crescente preta enorme atrás da cabeça, capacete preto com marca
  // de olho vermelha/amarela, cabelo grisalho, braços longos com antebraços
  // marrons segmentados e garras vermelhas, cabos teal/laranja na cintura e
  // tentáculos de corrente saindo do poliedro terminando em garras-estrela.
  const size = 0.038
  const navy = '#1D2C6E'
  const navyLight = '#2C4396'
  const navyDark = '#121E4C'
  const gold = '#C8A15E'
  const goldLight = '#E3C98D'
  const goldDark = '#96733C'
  const circuit = '#7A5C2E'
  const skin = '#5E74A8'
  const skinLight = '#7E97C4'
  const skinDark = '#3D4E78'
  const pale = '#A9BCD4'
  const black = '#1B1E2A'
  const capeRed = '#A31621'
  const capeDark = '#6E0E18'
  const brown = '#6B4A2F'
  const brownDark = '#4A3120'
  const grayHair = '#C9CDD6'
  const silver = '#B9C0CC'
  const silverDark = '#7E8798'
  const red = '#E0342C'
  const yellow = '#F5C51E'
  const teal = '#1E9E9A'
  const orange = '#E86A2A'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  const curve = (points: Pt[], samplesPerSegment = 18): Pt[] => {
    const ext = [points[0], ...points, points[points.length - 1]]
    const out: Pt[] = []
    for (let s = 0; s < ext.length - 3; s++) {
      const [p0, p1, p2, p3] = [ext[s], ext[s + 1], ext[s + 2], ext[s + 3]]
      for (let i = 0; i < samplesPerSegment; i++) {
        const t = i / samplesPerSegment
        const t2 = t * t
        const t3 = t2 * t
        out.push([0, 1, 2].map((k) =>
          0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
        ) as Pt)
      }
    }
    out.push(points[points.length - 1])
    return out
  }
  const tube = (
    grid: VoxelGrid,
    points: Pt[],
    r0: number,
    r1: number,
    color: string | ((t: number) => string)
  ) => {
    const pts = curve(points)
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1)
      const r = lerp(r0, r1, t)
      ellipsoid(grid, p, [r, r, r], typeof color === 'function' ? color(t) : color)
    })
  }
  // Lâmina/garra afunilando em linha reta
  const blade = (grid: VoxelGrid, from: Pt, to: Pt, r0: number, color: string) =>
    tube(grid, [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to], r0, 0.22, color)

  // ---------- Poliedro gigante (corpo inferior) ----------
  const poly = new VoxelGrid()
  const profile: Array<[number, number]> = [
    [0, 0.8], [2, 3.6], [5, 8.4], [6, 10.4], [10, 14.6], [12, 16.2],
    [16, 16.6], [18, 15.2], [22, 11.6], [24, 9.2], [27, 6.5],
  ]
  const radiusAt = (y: number) => {
    for (let i = 0; i < profile.length - 1; i++) {
      const [y0, r0] = profile[i]
      const [y1, r1] = profile[i + 1]
      if (y >= y0 && y <= y1) return lerp(r0, r1, (y - y0) / (y1 - y0))
    }
    return profile[profile.length - 1][1]
  }
  for (let y = 0; y <= 27; y++) {
    const rx = radiusAt(y)
    const rz = rx * 0.84
    for (let x = -18; x <= 18; x++) {
      for (let z = -15; z <= 15; z++) {
        // Seção octogonal: facetas planas em vez de esfera
        if (Math.abs(x) > rx || Math.abs(z) > rz) continue
        if (Math.abs(x) / rx + Math.abs(z) / rz > 1.45) continue
        const edge = (Math.abs(x) > rx - 1.7 && Math.abs(z) > rz * 0.4) ||
          ((y === 6 || y === 12 || y === 18 || y === 24) &&
            (Math.abs(x) > rx - 1.2 || Math.abs(z) > rz - 1.2))
        const ang = Math.atan2(z / rz, x / rx) // 0 = +x, PI/2 = frente
        const sector = Math.floor(((ang + Math.PI) / (Math.PI / 4)) % 8)
        let color: string
        if (edge) color = (x + y + z) % 5 === 0 ? goldLight : gold
        else if (sector === 1 || sector === 2) color = navy // faceta frontal
        else if (sector === 0 || sector === 3) color = navyLight // facetas frontais-laterais
        else if (sector === 4 || sector === 7) color = navyDark // laterais
        else color = navy // costas
        // Painel frontal mais claro com contorno hexagonal dourado
        if (z > rz - 1.15 && Math.abs(x) < rx * 0.55 && y > 6 && y < 23) {
          const hexEdge = Math.abs(Math.abs(x) + Math.abs(y - 14.5) * 0.72 - 8.2) < 0.7
          color = hexEdge ? goldLight : navyLight
          if (!hexEdge && (Math.abs(x) === 4 || y === 10 || y === 19)) color = navy
        }
        // Circuitos gravados nas facetas douradas
        if (!edge && (sector === 0 || sector === 3) && z > 2 && y % 3 === 0 &&
          ((Math.abs(x) % 6 === 3 && y % 4 !== 0) || (y % 7 === 3 && Math.abs(x) % 3 !== 0))) {
          color = goldDark
        }
        if (y >= 25 && edge) color = gold
        if (y <= 2) color = edge ? goldDark : navyDark
        poly.set(x, y, z, color)
      }
    }
  }
  // Plataforma dourada no topo, de onde emerge o torso
  for (let y = 27; y <= 28; y++) {
    const w = y === 27 ? 6.9 : 6.1
    for (let x = -8; x <= 8; x++) {
      for (let z = -7; z <= 7; z++) {
        if (Math.abs(x) > w || Math.abs(z) > w * 0.82) continue
        if (Math.abs(x) / w + Math.abs(z) / (w * 0.82) > 1.6) continue
        const rim = Math.abs(x) > w - 1.1 || Math.abs(z) > w * 0.82 - 1.1
        let color = rim ? goldDark : gold
        if (!rim && y === 28 && (Math.abs(x) === 3 || Math.abs(z) === 2)) color = circuit
        poly.set(x, y, z, color)
      }
    }
  }
  // Ponta inferior
  blade(poly, [0, 1.8, 0], [0, 0.2, 0], 1.5, goldDark)

  // Tentáculo de corrente com garra-estrela na ponta
  const tentacle = (from: Pt, mid: Pt, end: Pt, clawScale = 1) => {
    const grid = new VoxelGrid()
    const pts = curve([from, mid, end], 26)
    pts.forEach((p, i) => {
      if (i % 3 !== 0) return
      const link = i % 6 === 0
      ellipsoid(grid, p, link ? [1.15, 0.8, 0.8] : [0.8, 1.1, 0.8], link ? silverDark : '#565E6E')
    })
    // Garra-estrela: orbe azul central + cinco lâminas prateadas
    ellipsoid(grid, end, [2.2 * clawScale, 2.2 * clawScale, 1.9 * clawScale], navy)
    ellipsoid(grid, [end[0], end[1], end[2] + 1.2 * clawScale], [1.1 * clawScale, 1.1 * clawScale, 0.9 * clawScale], navyLight)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.5
      const tip: Pt = [
        end[0] + Math.cos(a) * 7 * clawScale,
        end[1] + Math.sin(a) * 7 * clawScale,
        end[2] + 0.6,
      ]
      blade(grid, [end[0] + Math.cos(a) * 1.4, end[1] + Math.sin(a) * 1.4, end[2] + 0.4], tip, 0.8 * clawScale, i % 2 ? silver : silverDark)
    }
    return grid
  }

  // ---------- Torso humanoide ----------
  const torso = new VoxelGrid()
  // Abdômen estreito e peito largo musculoso (junta na plataforma, y 26)
  for (let y = 1; y <= 15; y++) {
    const t = y / 15
    const rx = y < 6 ? lerp(2.9, 3.6, y / 6) : lerp(3.6, 5.6, Math.min(1, (y - 6) / 6))
    const rz = lerp(2.5, 3.6, t)
    for (let x = -7; x <= 7; x++) {
      for (let z = -4; z <= 4; z++) {
        if ((x / rx) ** 2 + (z / rz) ** 2 > 1) continue
        let color = skin
        if (z < -1.6 || Math.abs(x) > rx - 1) color = skinDark
        if (z > rz - 1.2 && y >= 9) color = skinLight // peitorais
        if (z > rz - 1.2 && (x === 0 || y === 8 || (y < 8 && y % 2 === 0))) color = skinDark // sulcos
        torso.set(x, y, z, color)
      }
    }
  }
  for (const side of [-1, 1]) ellipsoid(torso, [side * 2.7, 11.4, 2.7], [2.5, 2.2, 1.5], skinLight)
  // Ombros
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 5.5, 13.6, 0], [2.4, 2.6, 2.6], skin)
    ellipsoid(torso, [side * 5.9, 14.6, 0.6], [1.9, 1.8, 1.9], skinLight)
  }
  // Saia de fios escuros na cintura + cabos teal/laranja descendo à plataforma
  for (let x = -4; x <= 4; x++) {
    const len = 3 + ((x * 7) % 3 + 3) % 3
    for (let y = 0; y > -len; y--) torso.set(x, y, 2.6 - Math.abs(x) * 0.22, y % 2 ? skinDark : black)
  }
  tube(torso, [[-1.8, 4.5, 3.2], [-2.6, 0.5, 4.2], [-2.2, -3.6, 4.6]], 0.72, 0.72, teal)
  tube(torso, [[1.8, 4.5, 3.2], [2.7, 0.8, 4.2], [2.3, -3.6, 4.6]], 0.72, 0.72, orange)
  // Pescoço
  ellipsoid(torso, [0, 15.8, 0.2], [1.9, 1.8, 1.8], skinDark)

  // ---------- Cabeça com capacete ----------
  const head = new VoxelGrid()
  // Rosto pálido fino
  for (let y = -1; y <= 6; y++) {
    const rx = y < 1 ? 2.5 : y > 4 ? 3.4 : 3.8
    for (let x = -4; x <= 4; x++) {
      for (let z = -3; z <= 4; z++) {
        if ((x / rx) ** 2 + ((z - 0.4) / 2.9) ** 2 > 1) continue
        head.set(x, y, z, z < -1.4 ? skinDark : pale)
      }
    }
  }
  // Capacete preto em cúpula cobrindo topo e laterais
  for (let y = 2; y <= 9; y++) {
    const t = (y - 2) / 7
    const rx = lerp(5, 1.9, t * t)
    const rz = lerp(4.7, 2, t * t)
    for (let x = -5; x <= 5; x++) {
      for (let z = -5; z <= 4; z++) {
        if ((x / rx) ** 2 + ((z + 0.3) / rz) ** 2 > 1) continue
        if (y < 5 && z > 2.2 && Math.abs(x) < 3) continue // abertura do rosto
        let color = black
        if (z > rz - 1.3 && (Math.abs(x) === 2 || y === 7)) color = goldDark // circuitos do capacete
        head.set(x, y, z, color)
      }
    }
  }
  // Marca de olho vermelha com íris amarela na testa do capacete
  for (let x = -2; x <= 2; x++) head.set(x, 5, 3.7 - Math.abs(x) * 0.3, red)
  head.set(-3, 5.4, 3.1, red).set(3, 5.4, 3.1, red)
  head.set(0, 5, 4.15, yellow).set(0, 4.4, 4.05, yellow).set(0, 5.6, 4.05, yellow)
  // Olhos sombreados, sorriso de dentes
  for (const side of [-1, 1]) {
    head.set(side * 1.6, 2.6, 3.1, black).set(side * 1.6, 2.6, 3.5, '#7A1E1E')
    // Cabelo grisalho espetado saindo sob o capacete
    for (let i = 0; i < 4; i++) {
      blade(head, [side * 3.4, 3.4 - i * 0.9, -0.6 - i * 0.5],
        [side * (5.6 + (i % 2)), 1.6 - i * 1.15, -1.4 - i * 0.5], 0.85, i % 2 ? '#AEB4C2' : grayHair)
    }
  }
  for (let x = -1; x <= 1; x++) {
    head.set(x, 0.2, 3.15 - Math.abs(x) * 0.28, '#3A0E14')
    if (x % 2 === 0) head.set(x, -0.55, 3.05 - Math.abs(x) * 0.28, '#F2EFE4')
  }
  head.set(0, 1.3, 3.5, pale)

  // Gola crescente: duas pontas enormes pretas subindo atrás da cabeça
  const helm = new VoxelGrid()
  for (const side of [-1, 1]) {
    // Membrana em crescente: coluna curva engrossando na base
    for (let i = 0; i <= 20; i++) {
      const t = i / 20
      const cx = side * (3.4 + Math.sin(t * Math.PI * 0.82) * 8.6)
      const cy = -3 + t * 16
      const cz = -3.4 - Math.sin(t * Math.PI) * 1.6
      const w = lerp(5, 0.6, t)
      for (let a = -w; a <= w; a += 0.55) {
        const color = a < -w + 0.8 ? '#2E3348' : black
        helm.set(cx + a * 0.82, cy + a * side * 0.34, cz, color)
        helm.set(cx + a * 0.82, cy + a * side * 0.34, cz - 0.9, '#14161F')
      }
    }
    // Borda interna clara da crescente
    tube(helm, [[side * 4.6, -1, -2.6], [side * 8.6, 5.5, -3.4], [side * 9.4, 11.5, -3.6], [side * 6.4, 15.6, -3.2]], 0.55, 0.3, '#454C66')
  }

  // Capa: preta por fora, vermelha por dentro, descendo atrás do poliedro
  const cape = new VoxelGrid()
  for (let y = 14; y >= -23; y--) {
    const drop = 14 - y
    const width = drop <= 16 ? 7.5 + drop * 0.5 : Math.max(10, 15.5 - (drop - 16) * 0.45)
    for (let x = -16; x <= 16; x++) {
      if (Math.abs(x) > width) continue
      if (drop > 26 && Math.abs(x) < (drop - 26) * 1.5) continue // barra em V
      const z = -4.2 - drop * 0.34 + Math.abs(x) * 0.3
      const edge = Math.abs(x) > width - 1.4
      cape.set(x, y, z, edge ? capeRed : drop % 5 === 4 ? capeDark : capeRed)
      cape.set(x, y, z - 1, black)
      if (edge) cape.set(x, y, z + 0.9, capeDark)
    }
  }

  // Braços longos: azul, antebraço marrom segmentado, mão grande, garras vermelhas
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    tube(grid, [[0, 0, 0], [side * 3.6, -5, 1.2], [side * 6.2, -9.5, 2.4]], 2.05, 1.55, skin)
    tube(grid, [[side * 6.2, -9.5, 2.4], [side * 8, -13.5, 3.8], [side * 8.8, -16.5, 4.8]], 1.75, 1.45,
      (t) => (Math.floor(t * 7) % 2 ? brownDark : brown))
    // Mão grande azul
    ellipsoid(grid, [side * 9, -18.6, 5.4], [2.5, 2.9, 2.1], skin)
    ellipsoid(grid, [side * 9, -17.6, 6.4], [2, 2.1, 1.4], skinLight)
    // Quatro dedos com garras vermelhas longas
    for (let d = 0; d < 4; d++) {
      const fx = side * 9 + (d - 1.5) * 1.45
      tube(grid, [[fx, -20.4, 5.8], [fx + (d - 1.5) * 0.5, -22.8, 6.6]], 0.78, 0.6, skinDark)
      blade(grid, [fx + (d - 1.5) * 0.5, -22.6, 6.6], [fx + (d - 1.5) * 0.85, -26.6, 7.4], 0.62, red)
    }
    // Polegar interno com garra
    tube(grid, [[side * 7.2, -19.4, 6], [side * 6, -21.6, 7]], 0.8, 0.6, skinDark)
    blade(grid, [side * 6, -21.6, 7], [side * 5.3, -25, 7.8], 0.6, red)
    return grid
  }

  // Projétil do especial: orbe de trevas com núcleo vermelho
  const orb = new VoxelGrid()
  ellipsoid(orb, [0, 0, 0], [3.4, 3.4, 3.4], '#241038')
  ellipsoid(orb, [0, 0, 1.6], [2.2, 2.2, 2], '#4A1E6E')
  ellipsoid(orb, [0, 0, 3], [1.2, 1.2, 1], red)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    blade(orb, [Math.cos(a) * 2.6, Math.sin(a) * 2.6, -0.6],
      [Math.cos(a) * 5.2, Math.sin(a) * 5.2, -1.6], 0.8, '#3A1860')
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 26, 0], torso)
      named(add(t, [0, -25.5, 0], poly), 'polyhedron-body')
      named(add(t, [0, 0, -0.6], cape), 'lined-cape')
      // Tentáculos de corrente ao redor do poliedro
      named(add(t, [0, -25.5, 0], tentacle([-13, 19, 3], [-21, 23, 5], [-25.5, 27, 6])), 'chain-tentacles')
      add(t, [0, -25.5, 0], tentacle([13, 18, 3], [21, 20, 5], [25.5, 23.5, 6]))
      add(t, [0, -25.5, 0], tentacle([-14, 11, 5], [-21, 9.5, 8], [-24.5, 7.5, 9], 0.92))
      add(t, [0, -25.5, 0], tentacle([14, 10, 5], [20, 8.5, 8], [23.5, 6.5, 9], 0.92))
      add(t, [0, -25.5, 0], tentacle([0, 9, 11], [1.5, 6.5, 15], [2.5, 5.5, 16.5], 0.85))
      const h = add(t, [0, 16.2, 0.2], head)
      named(add(h, [0, 0.5, -0.4], helm), 'crescent-helm')
      const jaw = add(h, [0, -0.8, 1.8], ellipsoid(new VoxelGrid(), [0, 0, 0], [1.9, 0.8, 1.7], pale))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [5.6, 13.2, 0.2], arm(1)), add(t, [-5.6, 13.2, 0.2], arm(-1))],
        // Sem pernas: o poliedro é o corpo; tentáculos laterais fazem o papel
        legs: [
          add(body, [12, 15, -4], tentacle([0, 0, 0], [8, -3, -3], [13, -8, -4], 0.8)),
          add(body, [-12, 15, -4], tentacle([0, 0, 0], [-8, -3, -3], [-13, -8, -4], 0.8)),
        ],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 0.4, 4.6],
      chest: [0, 36, 7],
      grip: [0, 7, 8.5],
      special: createVoxelBipedProjectile({
        grid: orb,
        size: size * 1.9,
        colors: ['#C85786', '#7A2EA0', '#241038'],
        joint: 'torso',
        origins: [[0, 0.62, 0.66]],
        range: 0.96,
        spin: 5,
      }),
    }
  )
}

export function createDiaboromonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): referência composta oficial
  // (Reference Book + arte Bandai + figura Digivolving Spirits + carta
  // P-016 + frame de Our War Game): armadura azul-marinho com ombreiras
  // pontudas enormes, juba loira/laranja longa, capacete com chifres
  // curvos, núcleo verde no abdômen, braços-cabo bege longuíssimos com
  // mãos azuis gigantes de garras vermelhas, lâminas vermelhas nas costas
  // e pernas bege digitígradas com garras vermelhas nos pés.
  const size = 0.038
  const armor = '#2B2E7A'
  const armorLight = '#3D42A6'
  const armorDark = '#1B1D52'
  const armorDeep = '#12133A'
  const tan = '#B8A888'
  const tanLight = '#D2C4A2'
  const tanDark = '#8A7A5C'
  const hair = '#E8A81C'
  const hairLight = '#F7C948'
  const hairDark = '#B97A10'
  const red = '#C81E2B'
  const redDark = '#7E1019'
  const green = '#18C95E'
  const greenLight = '#7CF2A0'
  const greenDark = '#0B7A38'
  const yellow = '#F5C51E'
  const black = '#14121F'
  const teeth = '#F4EFE2'
  const mouthDark = '#4A0E16'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  const curve = (points: Pt[], samplesPerSegment = 18): Pt[] => {
    const ext = [points[0], ...points, points[points.length - 1]]
    const out: Pt[] = []
    for (let s = 0; s < ext.length - 3; s++) {
      const [p0, p1, p2, p3] = [ext[s], ext[s + 1], ext[s + 2], ext[s + 3]]
      for (let i = 0; i < samplesPerSegment; i++) {
        const t = i / samplesPerSegment
        const t2 = t * t
        const t3 = t2 * t
        out.push([0, 1, 2].map((k) =>
          0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
        ) as Pt)
      }
    }
    out.push(points[points.length - 1])
    return out
  }
  const tube = (
    grid: VoxelGrid,
    points: Pt[],
    r0: number,
    r1: number,
    color: string | ((t: number) => string)
  ) => {
    const pts = curve(points)
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1)
      const r = lerp(r0, r1, t)
      ellipsoid(grid, p, [r, r, r], typeof color === 'function' ? color(t) : color)
    })
  }
  const blade = (grid: VoxelGrid, from: Pt, to: Pt, r0: number, color: string) =>
    tube(grid, [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to], r0, 0.4, color)
  // Cabo bege segmentado (braços/pernas/cauda): anéis escuros periódicos
  const cable = (grid: VoxelGrid, points: Pt[], r0: number, r1: number) =>
    tube(grid, points, r0, r1, (t) => (Math.floor(t * 22) % 4 === 3 ? tanDark : t < 0.15 ? tanLight : tan))

  // ---------- Torso blindado ----------
  const torso = new VoxelGrid()
  for (let y = 0; y <= 16; y++) {
    const t = y / 16
    const rx = y < 5 ? lerp(3.4, 4.1, y / 5) : lerp(4.1, 6.9, Math.min(1, (y - 5) / 8))
    const rz = lerp(2.7, 4.1, t)
    for (let x = -8; x <= 8; x++) {
      for (let z = -5; z <= 5; z++) {
        if ((x / rx) ** 2 + (z / rz) ** 2 > 1) continue
        let color = armor
        if (z < -1.8 || Math.abs(x) > rx - 1.1) color = armorDark
        if (z > rz - 1.25 && y >= 9) color = armorLight
        if (z > rz - 1.25 && (x === 0 || y === 8 || y === 12)) color = armorDeep // sulcos da placa
        if (y <= 1) color = armorDeep
        torso.set(x, y, z, color)
      }
    }
  }
  // Peitorais angulares
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 3.4, 12.6, 2.9], [3.1, 2.7, 1.7], armorLight)
    ellipsoid(torso, [side * 3.4, 10.6, 3.2], [2.7, 1.7, 1.4], armor)
  }
  // Núcleo verde do Catastrophe Cannon no abdômen, em anel escuro
  ellipsoid(torso, [0, 5.6, 3.1], [2.5, 2.5, 1.5], armorDeep)
  ellipsoid(torso, [0, 5.6, 3.9], [1.85, 1.85, 1.25], greenDark)
  ellipsoid(torso, [0, 5.6, 4.7], [1.35, 1.35, 0.95], green)
  ellipsoid(torso, [-0.5, 6.2, 5.4], [0.62, 0.62, 0.45], greenLight)
  // Ombreiras pontudas enormes: cunha subindo e apontando para fora
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 22; i++) {
      const t = i / 22
      const cx = side * lerp(5.2, 16.5, t)
      const cy = lerp(12.4, 19.6, Math.pow(t, 1.35))
      const halfH = lerp(5.4, 0.35, t)
      const halfZ = lerp(4.3, 0.8, t)
      for (let dy = -halfH; dy <= halfH; dy += 0.55) {
        for (let dz = -halfZ; dz <= halfZ; dz += 0.55) {
          if (Math.abs(dy) / halfH + Math.abs(dz) / halfZ > 1.25) continue
          let color = armor
          if (dy > halfH - 1.2) color = armorLight // crista superior
          if (dy < -halfH + 1.4 || dz < -halfZ + 1.1) color = armorDark
          if (dz > halfZ - 1.1 && Math.abs(dy) < 1) color = armorDeep // sulco frontal
          torso.set(cx, cy + dy, dz - 0.4, color)
        }
      }
    }
    // Lâminas vermelhas saindo das costas, atrás das ombreiras
    blade(torso, [side * 4.6, 14.5, -3.4], [side * 8.6, 21.5, -5.4], 1.05, red)
    blade(torso, [side * 3.2, 13.2, -3.8], [side * 5.6, 19.4, -6], 0.85, redDark)
    // Espinhos menores na lateral do quadril
    blade(torso, [side * 3.8, 2.4, -0.6], [side * 7.4, 0.4, -1.6], 0.95, armorDark)
  }
  // Pescoço
  ellipsoid(torso, [0, 16.4, 0.2], [2.1, 1.9, 2], armorDark)

  // ---------- Cabeça com capacete ----------
  const head = new VoxelGrid()
  // Crânio/capacete azul alongado, focinho afunilando para a frente
  for (let y = -2; y <= 7; y++) {
    const t = (y + 2) / 9
    const rx = y < 1 ? lerp(2.4, 3.6, (y + 2) / 3) : lerp(3.6, 2.5, (y - 1) / 6)
    for (let x = -4; x <= 4; x++) {
      for (let z = -4; z <= 6; z++) {
        const zc = y < 1 ? 1.6 : 0.2
        const rz = y < 1 ? 3.9 : 3.4
        if ((x / rx) ** 2 + ((z - zc) / rz) ** 2 > 1) continue
        let color = armor
        if (z < -1.8) color = armorDark
        if (y >= 5) color = armorLight
        if (y < 0 && z > 3.4) color = armorDark // focinho
        head.set(x, y, z, color)
      }
    }
  }
  // Crista central pontuda do capacete
  blade(head, [0, 6.4, -1.6], [0, 9.6, -3.4], 1.15, armorDark)
  blade(head, [0, 6.8, 1.2], [0, 8.8, -0.6], 0.95, armor)
  // Chifres curvos em lira, subindo e curvando para dentro nas pontas
  for (const side of [-1, 1]) {
    tube(head, [
      [side * 2.6, 5.6, -0.8],
      [side * 5.2, 7.6, -1.4],
      [side * 6.6, 10.6, -1.8],
      [side * 6.2, 13.4, -1.8],
      [side * 4.6, 15, -1.6],
    ], 1.05, 0.28, (t) => (t > 0.45 ? armorDark : armor))
    // Espinho lateral da bochecha
    blade(head, [side * 3.4, 1.6, -0.6], [side * 6.4, 2.6, -2.2], 0.8, armorDark)
    // Olho amarelo-esverdeado sob a aba do capacete
    head.set(side * 1.8, 3.1, 3.35, black)
    head.set(side * 1.8, 3.1, 3.75, yellow)
    head.set(side * 1.8, 3.1, 4.1, green)
    head.set(side * 2.7, 3.5, 3.2, armorDeep) // sobrancelha angular
    head.set(side * 1.1, 3.7, 3.45, armorDeep)
  }
  // Boca larga com dentes no focinho
  for (let x = -2; x <= 2; x++) {
    head.set(x, -0.7, 5.15 - Math.abs(x) * 0.34, mouthDark)
    if (x % 2 === 0) head.set(x, -1.45, 5.0 - Math.abs(x) * 0.34, teeth)
  }
  head.set(-2.4, -1.3, 4.3, teeth).set(2.4, -1.3, 4.3, teeth) // presas
  // Juba loira/laranja: mechas longas dos lados do rosto até o peito
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const spread = i - 2
      tube(head, [
        [side * (3.1 + Math.abs(spread) * 0.35), 4.6 - Math.abs(spread) * 0.7, -0.4 + spread * 0.85],
        [side * (4.6 + Math.abs(spread) * 0.3), 0.5, 0.7 + spread * 0.8],
        [side * (4.3 + Math.abs(spread) * 0.28), -5.5 - (i % 2) * 1.6, 1.9 + spread * 0.62],
        [side * (3.7 + Math.abs(spread) * 0.24), -11 - (i % 3) * 1.7, 2.7 + spread * 0.5],
      ], 1.3, 0.35, i % 2 ? hair : hairLight)
    }
    // Mechas espetadas para trás no topo
    for (let i = 0; i < 3; i++) {
      blade(head, [side * 2.4, 5.8 - i * 0.8, -2.2 - i * 0.4],
        [side * (4.4 + i * 0.7), 7.6 - i * 1.7, -5.6 - i * 0.7], 0.85, i % 2 ? hairDark : hair)
    }
  }
  // Barba/juba frontal sob o queixo
  for (let i = -2; i <= 2; i++) {
    if (i === 0) continue
    tube(head, [
      [i * 1.15, -1.8, 3.4 - Math.abs(i) * 0.4],
      [i * 1.5, -5.5, 3.9 - Math.abs(i) * 0.35],
      [i * 1.55, -8.6 - (Math.abs(i) % 2) * 1.6, 3.6 - Math.abs(i) * 0.3],
    ], 0.92, 0.28, i % 2 ? hairLight : hair)
  }

  // ---------- Braços-cabo longuíssimos com mãos gigantes ----------
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    // Ombro blindado na junta
    ellipsoid(grid, [side * 1.2, 0.6, 0], [2.7, 2.9, 2.8], armor)
    ellipsoid(grid, [side * 1.6, 1.8, 0.7], [2.1, 2, 2], armorLight)
    // Cabo bege fino e muito longo, curvando para fora
    cable(grid, [
      [side * 1.6, -0.8, 0.2],
      [side * 4.4, -8, 1],
      [side * 6.4, -16, 2],
      [side * 7.4, -23.5, 3],
    ], 1.18, 0.95)
    // Mão azul gigante achatada
    ellipsoid(grid, [side * 7.8, -27.4, 3.6], [5.5, 4.6, 2.9], armor)
    ellipsoid(grid, [side * 7.8, -25.9, 5.2], [3.9, 3.3, 1.7], armorLight)
    ellipsoid(grid, [side * 7.8, -29.6, 4.6], [4.2, 2.6, 2], armorDark)
    // Quatro garras vermelhas longas em leque
    for (let d = 0; d < 4; d++) {
      const spread = d - 1.5
      const fx = side * 7.8 + spread * 2.6
      blade(grid, [fx, -30.6, 5.2], [fx + spread * 2.9, -36.2 - (1.5 - Math.abs(spread)) * 1.2, 7.8], 0.88, d % 2 ? red : redDark)
    }
    // Garra do polegar, interna e mais curta
    blade(grid, [side * 4.2, -28.6, 5.4], [side * 1.9, -34.6, 7.2], 1.0, red)
    return grid
  }

  // ---------- Pernas bege digitígradas ----------
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    // Coxa grossa descendo, joelho à frente, canela voltando (digitígrado)
    cable(grid, [
      [0, 0.5, 0],
      [side * 1.4, -7, 1.6],
      [side * 2, -13.5, 2.6],
    ], 2.0, 1.35)
    ellipsoid(grid, [side * 1.2, -5.5, 1.2], [2.5, 3.6, 2.4], tan)
    cable(grid, [
      [side * 2, -13.5, 2.6],
      [side * 2.3, -19, 0.6],
      [side * 2.4, -23, 1.4],
    ], 1.4, 1.05)
    // Pé bege alongado com três garras vermelhas longas
    ellipsoid(grid, [side * 2.4, -24.2, 3.4], [2.2, 1.5, 3.6], tan)
    ellipsoid(grid, [side * 2.4, -23.6, 5.6], [1.9, 1.2, 1.9], tanLight)
    for (let d = -1; d <= 1; d++) {
      blade(grid, [side * 2.4 + d * 1.55, -24.4, 6.6],
        [side * 2.4 + d * 2.9, -25.2, 13.6 - Math.abs(d) * 1.2], 0.82, d === 0 ? red : redDark)
    }
    // Garra traseira do calcanhar
    blade(grid, [side * 2.4, -23.8, 0.6], [side * 2.4, -25, -3.4], 0.8, redDark)
    return grid
  }

  // Cauda-cabo bege longa varrendo pela lateral (atrás)
  const tail = new VoxelGrid()
  cable(tail, [
    [0, 1, -2.5],
    [6.5, -4, -6.5],
    [11.5, -12, -7.5],
    [13, -17, -5],
    [11, -20.5, -1.5],
  ], 1.7, 0.55)
  blade(tail, [11, -20.5, -1.5], [9.6, -23.8, 1.2], 0.75, redDark)

  // Projétil do especial: esfera de energia verde do Catastrophe Cannon
  const orb = new VoxelGrid()
  ellipsoid(orb, [0, 0, 0], [3.3, 3.3, 3.3], greenDark)
  ellipsoid(orb, [0, 0, 1.5], [2.3, 2.3, 2.1], green)
  ellipsoid(orb, [-0.7, 0.8, 3], [1.15, 1.15, 0.9], greenLight)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    blade(orb, [Math.cos(a) * 2.7, Math.sin(a) * 2.7, -0.8],
      [Math.cos(a) * 5.4, Math.sin(a) * 5.4, -2], 0.8, greenDark)
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 26, 0], torso)
      const h = add(t, [0, 15.6, 0.3], head)
      const jaw = add(h, [0, -1.7, 3.2], ellipsoid(new VoxelGrid(), [0, 0, 0], [2, 0.85, 2.2], armorDark))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [named(add(t, [6.4, 13, 0.2], arm(1)), 'long-claws'), add(t, [-6.4, 13, 0.2], arm(-1))],
        legs: [add(body, [3.9, 26, 0], leg(1)), add(body, [-3.9, 26, 0], leg(-1))],
        tail: add(t, [0, 1.5, -1], tail),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -0.4, 6.4],
      chest: [0, 11, 8.6],
      grip: [0, 3, 9],
      special: createVoxelBipedProjectile({
        grid: orb,
        size: size * 1.9,
        colors: ['#7CF2A0', '#18C95E', '#0B7A38'],
        joint: 'torso',
        origins: [[0, 0.42, 0.62]],
        range: 0.98,
        spin: 4,
      }),
    }
  )
}

export function createKeramonVoxelRig() {
  const size = 0.064
  const faceLight = '#A6A3E6'
  const face = '#7674C8'
  const headMid = '#6563B4'
  const headDeep = '#403E8C'
  const body = '#3B3988'
  const bodyDark = '#2A2870'
  const bodyLight = '#6B69C4'
  const ribbonEdge = '#9694DC'
  const green = '#2CC653'
  const greenLight = '#63E878'
  const red = '#D63A4A'
  const mouthRed = '#8E1626'
  const mouthDark = '#5E0D1C'
  const orange = '#F59A23'
  const yellow = '#FFC93C'
  const dark = '#17142E'
  const teeth = '#FFF6E8'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  // Amostra uma curva suave (Catmull-Rom) pelos pontos de controle
  const curve = (points: Pt[], samplesPerSegment = 22): Pt[] => {
    const ext = [points[0], ...points, points[points.length - 1]]
    const out: Pt[] = []
    for (let s = 0; s < ext.length - 3; s++) {
      const [p0, p1, p2, p3] = [ext[s], ext[s + 1], ext[s + 2], ext[s + 3]]
      for (let i = 0; i < samplesPerSegment; i++) {
        const t = i / samplesPerSegment
        const t2 = t * t
        const t3 = t2 * t
        out.push([0, 1, 2].map((k) =>
          0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
        ) as Pt)
      }
    }
    out.push(points[points.length - 1])
    return out
  }
  // Tubo afunilando ao longo de uma curva (braços, dedos, tentáculos, pontas da gola)
  const tube = (
    grid: VoxelGrid,
    points: Pt[],
    r0: number,
    r1: number,
    color: string | ((t: number) => string)
  ) => {
    const pts = curve(points)
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1)
      const r = lerp(r0, r1, t)
      ellipsoid(grid, p, [r, r, r], typeof color === 'function' ? color(t) : color)
    })
  }
  // Fita achatada ao longo de uma curva (antenas), com borda clara de um lado
  const ribbon = (grid: VoxelGrid, points: Pt[], w0: number, w1: number) => {
    const pts = curve(points, 26)
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1)
      const next = pts[Math.min(pts.length - 1, i + 1)]
      const prev = pts[Math.max(0, i - 1)]
      let nx = -(next[1] - prev[1])
      let ny = next[0] - prev[0]
      const nl = Math.hypot(nx, ny) || 1
      nx /= nl
      ny /= nl
      const halfW = lerp(w0, w1, t) / 2
      for (let a = -halfW; a <= halfW; a += 0.42) {
        const color = a > halfW - 0.55 ? ribbonEdge : a < -halfW + 0.55 ? bodyDark : headDeep
        grid.set(p[0] + nx * a, p[1] + ny * a, p[2] - 0.35, color)
        grid.set(p[0] + nx * a, p[1] + ny * a, p[2] + 0.35, color)
      }
    })
  }
  // Marca circular concêntrica (laranja/verde/amarelo) sobre uma superfície
  const mark = (grid: VoxelGrid, cx: number, cy: number, radius: number, zAt: (x: number, y: number) => number) => {
    for (let dx = -radius; dx <= radius; dx += 0.42) {
      for (let dy = -radius; dy <= radius; dy += 0.42) {
        const r = Math.hypot(dx, dy)
        if (r > radius) continue
        const color = r > radius * 0.78 ? orange : r > radius * 0.48 ? green : yellow
        grid.set(cx + dx, cy + dy, zAt(cx + dx, cy + dy), color)
      }
    }
  }

  // Cabeça enorme e redonda, azul-violeta com o rosto claro no centro
  const headRaw = new VoxelGrid()
  const headCy = 5
  const headRx = 9.6
  const headRy = 8.0
  const headRz = 7.2
  for (let y = -3; y <= 14; y++) {
    const rx = headRx * (1 - 0.22 * Math.max(0, (y - 8.5) / 4.5) ** 1.5)
    for (let x = -10; x <= 10; x++) {
      for (let z = -8; z <= 8; z++) {
        if ((x / rx) ** 2 + ((y - headCy) / headRy) ** 2 + (z / headRz) ** 2 > 1) continue
        let color = headMid
        if (z > 2.6 && Math.abs(x) < 6.4 && y < 9.5) color = faceLight
        else if (z > 0.5) color = face
        if (y > 11.5 || z < -3.5 || Math.abs(x) > 8.2) color = headDeep
        if (y < -1 && z > 2) color = faceLight
        headRaw.set(x, y, z, color)
      }
    }
  }
  const faceZ = (x: number, y: number) =>
    headRz * Math.sqrt(Math.max(0.04, 1 - (x / headRx) ** 2 - ((y - headCy) / headRy) ** 2)) + 0.35
  for (const side of [-1, 1]) {
    // Olhos verdes enormes e redondos, pupila preta grande e brilho
    const ex = side * 4.2
    const ey = 6.6
    for (let dx = -2.4; dx <= 2.4; dx += 0.32) {
      for (let dy = -2.4; dy <= 2.4; dy += 0.32) {
        const r = Math.hypot(dx, dy)
        if (r > 2.35) continue
        let color = green
        if (r > 1.95) color = '#123D22'
        else if (dy > 0.9) color = greenLight
        if (r < 1.18) color = dark
        if (Math.hypot(dx + 0.65, dy - 0.85) < 0.4) color = '#FFFFFF'
        headRaw.set(ex + dx, ey + dy, faceZ(ex + dx, ey + dy) + 0.25, color)
      }
    }
    // Arco vermelho costurado acima de cada olho
    for (let i = 0; i <= 14; i++) {
      if (i % 2 === 1) continue
      const angle = (i / 14) * Math.PI
      const x = ex + Math.cos(angle) * 2.75
      const y = ey + 2.85 + Math.sin(angle) * 1.45
      headRaw.set(x, y, faceZ(x, y) + 0.3, red)
    }
    headRaw.set(ex, ey + 4.7, faceZ(ex, ey + 4.7) + 0.3, red)
    // Marca circular nas bochechas, abaixo dos cantos da boca
    mark(headRaw, side * 6.9, -1.7, 1.8, (x, y) => faceZ(x, y) + 0.2)
  }
  // Sorriso largo de interior vermelho, com poucas presas pequenas
  for (let x = -6.1; x <= 6.1; x += 0.42) {
    const k = (Math.abs(x) / 6.1) ** 2
    const top = 0.55 + k * 1.55
    const bottom = -1.05 + k * 2.1
    for (let y = bottom; y <= top; y += 0.42) {
      headRaw.set(x, y, faceZ(x, y) + 0.15, Math.abs(x) < 3.4 ? mouthRed : mouthDark)
    }
  }
  for (const [x, len] of [[4.4, 1.8], [5.6, 1.3], [-5.0, 1.4]] as const) {
    const k = (Math.abs(x) / 6.1) ** 2
    const top = 0.55 + k * 1.55
    tube(headRaw, [[x, top + 0.3, faceZ(x, top) + 0.3], [x, top - len, faceZ(x, top - len) + 0.3]], 0.42, 0.08, teeth)
  }
  for (const [x, len] of [[-3.7, 1.1], [1.9, 1.0]] as const) {
    const k = (Math.abs(x) / 6.1) ** 2
    const bottom = -1.05 + k * 2.1
    tube(headRaw, [[x, bottom - 0.3, faceZ(x, bottom) + 0.3], [x, bottom + len, faceZ(x, bottom + len) + 0.3]], 0.4, 0.08, teeth)
  }
  // Inclinação da cabeça embutida na geometria, como na referência
  const head = new VoxelGrid()
  const tilt = 0.11
  for (const cell of headRaw.toCells()) {
    const dx = cell.x
    const dy = cell.y - headCy
    head.set(
      dx * Math.cos(tilt) - dy * Math.sin(tilt),
      headCy + dx * Math.sin(tilt) + dy * Math.cos(tilt),
      cell.z,
      cell.color
    )
  }
  // Antenas longas em fita, ondulando para cima e caindo dos lados
  ribbon(head, [[-2.8, 12.2, -2.2], [-6.8, 20.5, -3.2], [-12.6, 19.5, -3.6], [-15.4, 13.6, -3.2], [-13.2, 7.4, -2.6], [-10.2, 10.6, -2.2]], 1.25, 0.65)
  ribbon(head, [[3.0, 12.6, -2.2], [6.0, 22.5, -3.2], [9.8, 16.8, -3.6], [13.4, 23.4, -3.2], [18.2, 20.6, -2.6], [16.8, 15.8, -2.2]], 1.25, 0.65)

  // Corpo finíssimo azul-marinho, com gola espetada laranja
  const torso = new VoxelGrid()
  const torsoProfile: Array<[number, number, number]> = [
    [-8, 1.7, 1.5], [-5, 2.2, 1.9], [-2, 2.5, 2.1], [1, 2.9, 2.4], [4, 3.4, 2.7], [7, 3.7, 2.9],
  ]
  for (let y = -8; y <= 7; y++) {
    let rx = torsoProfile[torsoProfile.length - 1][1]
    let rz = torsoProfile[torsoProfile.length - 1][2]
    for (let i = 1; i < torsoProfile.length; i++) {
      if (y <= torsoProfile[i][0]) {
        const [y0, rx0, rz0] = torsoProfile[i - 1]
        const [y1, rx1, rz1] = torsoProfile[i]
        const t = (y - y0) / (y1 - y0)
        rx = lerp(rx0, rx1, t)
        rz = lerp(rz0, rz1, t)
        break
      }
    }
    for (let x = -4; x <= 4; x++) {
      for (let z = -3; z <= 3; z++) {
        if ((x / rx) ** 2 + (z / rz) ** 2 > 1) continue
        let color = body
        if (z > 1.2 && Math.abs(x) < 1.6) color = bodyLight
        if (Math.abs(x) > rx - 0.8 || z < -1.4) color = bodyDark
        torso.set(x, y, z, color)
      }
    }
  }
  // Gola de pontas triangulares laranja/amarelas ao redor do pescoço
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2
    torso.set(Math.cos(angle) * 4.6, 7.0, Math.sin(angle) * 4.0, orange)
    torso.set(Math.cos(angle) * 5.1, 6.4, Math.sin(angle) * 4.45, orange)
  }
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2
    const front = Math.sin(angle) > 0.55
    const reach = front ? 10.2 : 8.4
    tube(
      torso,
      [
        [Math.cos(angle) * 3.4, 7.2, Math.sin(angle) * 3.0],
        [Math.cos(angle) * reach, front ? 2.6 : 3.8, Math.sin(angle) * (reach - 1.1)],
      ],
      1.3,
      0.1,
      (t) => (t > 0.72 ? yellow : orange)
    )
  }

  // Braço longo e fino com mão grande, marca circular e dedos longos
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    tube(grid, [[0, 0, 0], [side * 5.2, -2.6, 0.8], [side * 8.6, -6.4, 1.9], [side * 10.4, -11.0, 3.2]], 1.25, 0.82, body)
    tube(grid, [[0, 0.4, 0.9], [side * 5.2, -2.2, 1.7], [side * 8.6, -6.0, 2.8], [side * 10.4, -10.6, 4.1]], 0.36, 0.28, bodyLight)
    // Mão grande achatada
    ellipsoid(grid, [side * 11.2, -13.6, 3.4], [3.4, 3.8, 1.2], '#3B3988')
    mark(grid, side * 11.2, -12.9, 1.32, () => 4.95)
    // Quatro dedos longos e finos, pontas claras
    for (const off of [-2.3, -0.8, 0.8, 2.3]) {
      tube(
        grid,
        [
          [side * 11.2 + off, -16.4, 3.6],
          [side * 11.2 + off * 1.3, -18.8, 4.1],
          [side * 11.2 + off * 1.55, -21.6, 3.8],
        ],
        0.62,
        0.26,
        (t) => (t > 0.68 ? '#9B99D8' : body)
      )
    }
    // Polegar do lado interno
    tube(
      grid,
      [
        [side * 8.6, -14.2, 3.6],
        [side * 6.7, -16.6, 4.4],
        [side * 7.1, -19.2, 4.2],
      ],
      0.6,
      0.26,
      (t) => (t > 0.68 ? '#9B99D8' : body)
    )
    return grid
  }
  // Tentáculos fantasmagóricos: leque bem aberto fluindo para baixo como
  // cauda de fantasma, ondulando e com as pontas curvando para cima.
  // side = -1/1 abre para cada lado; side = 0 é o feixe central das costas.
  const tendrils = (side: number, count: number, length = 1) => {
    const grid = new VoxelGrid()
    for (let i = 0; i < count; i++) {
      const k = count === 1 ? 0.5 : i / (count - 1)
      // Posição no leque: -1 (bem para um lado) até 1 (bem para o outro)
      const fan = side === 0 ? (k - 0.5) * 2 : side * (0.18 + k * 1.05)
      const wave = Math.sin(k * Math.PI * 2.2 + side) * 2.3
      const depth = (k - 0.5) * 4.6
      const drop = (15.5 - Math.abs(fan) * 2.2 + Math.sin(k * 9.1) * 1.4) * length
      tube(
        grid,
        [
          [fan * 0.9, 0.6, depth * 0.25],
          [fan * 4.8 + wave * 0.45, -drop * 0.28, depth * 0.55],
          [fan * 9.4 - wave * 0.7, -drop * 0.55, depth * 0.85],
          [fan * 13.6 + wave * 0.85, -drop * 0.82, depth],
          // Ponta curvando para cima, como cauda de fantasma flutuando
          [fan * 16.8 + wave * 0.5, -drop + 2.8 + Math.abs(fan) * 1.6, depth * 0.9],
        ],
        0.66,
        0.13,
        (t) => (t > 0.88 ? '#B7E33C' : t > 0.68 ? bodyLight : body)
      )
    }
    return grid
  }

  return createVoxelBipedRig(
    (bodyGroup, add) => {
      const t = add(bodyGroup, [0, 13.5, 0], torso)
      const h = add(t, [0, 9.0, 0.6], head)
      const jaw = add(h, [0, -2.4, 2.6], ellipsoid(new VoxelGrid(), [0, 0, 0], [3.6, 0.8, 2.0], face))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [named(add(t, [3.2, 5.2, 0.6], arm(1)), 'ribbon-arms'), add(t, [-3.2, 5.2, 0.6], arm(-1))],
        legs: [add(bodyGroup, [1.5, 8.6, 0.4], tendrils(1, 5)), add(bodyGroup, [-1.5, 8.6, 0.4], tendrils(-1, 5))],
        tail: named(add(t, [0, -4.6, -2.2], tendrils(0, 4, 1.12)), 'tendril-bundle'),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.2],
      chest: [0, 8.6, 7.2],
      grip: [0, 0.4, 8.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-1, -1, -2, 1, 1, 2, green).set(0, 0, 3, orange),
        size,
        colors: ['#FFFFFF', '#2CC653', '#F59A23'],
        joint: 'torso',
        origins: [[0, 0.44, 0.52]],
        range: 0.9,
        spin: 4,
      }),
    }
  )
}

export function createChrysalimonVoxelRig() {
  const size = 0.066
  const lavLight = '#DED2F7'
  const lav = '#C6B4EE'
  const purple = '#A68BD4'
  const deep = '#7E63B8'
  const darkest = '#5E4A9C'
  const gold = '#F0C65C'
  const goldLight = '#F8E28F'
  const red = '#D93A2B'
  const redOrange = '#E86A35'
  const cableColor = '#211D2E'
  const amber = '#E8A33D'
  const dark = '#1E1A2E'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  const profileAt = (profile: Array<[number, ...number[]]>, y: number): number[] => {
    if (y <= profile[0][0]) return profile[0].slice(1)
    for (let i = 1; i < profile.length; i++) {
      if (y <= profile[i][0]) {
        const [y0, ...v0] = profile[i - 1]
        const [y1, ...v1] = profile[i]
        const t = (y - y0) / (y1 - y0)
        return v0.map((v, k) => lerp(v, v1[k], t))
      }
    }
    return profile[profile.length - 1].slice(1)
  }
  // Linha com raio afunilando (chifres, espinhos, ferrão)
  const spike = (grid: VoxelGrid, points: Pt[], radii: number[], colors: string[]) => {
    for (let s = 0; s < points.length - 1; s++) {
      const [x0, y0, z0] = points[s]
      const [x1, y1, z1] = points[s + 1]
      const steps = Math.max(2, Math.ceil(2.4 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))))
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const r = lerp(radii[s], radii[s + 1], t)
        const color = colors[Math.min(colors.length - 1, Math.floor((s + t) / (points.length - 1) * colors.length))]
        ellipsoid(grid, [lerp(x0, x1, t), lerp(y0, y1, t), lerp(z0, z1, t)], [r, r, r], color)
      }
    }
  }
  // Cabo preto em curva suave (Catmull-Rom) pelos pontos de controle
  const cable = (grid: VoxelGrid, points: Pt[], offset: Pt) => {
    const pts = points.map(([x, y, z]): Pt => [x - offset[0], y - offset[1], z - offset[2]])
    const ext = [pts[0], ...pts, pts[pts.length - 1]]
    for (let s = 0; s < ext.length - 3; s++) {
      const [p0, p1, p2, p3] = [ext[s], ext[s + 1], ext[s + 2], ext[s + 3]]
      const steps = 26
      for (let i = 0; i < steps; i++) {
        const t = i / steps
        const t2 = t * t
        const t3 = t2 * t
        const pos = [0, 1, 2].map((k) =>
          0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
        )
        grid.set(pos[0], pos[1], pos[2], cableColor)
      }
    }
    const last = pts[pts.length - 1]
    grid.set(last[0], last[1], last[2], cableColor)
  }
  // Lâmina alongada roxa com bordas e ponta douradas, a partir da base na direção dada
  const blade = (grid: VoxelGrid, base: Pt, dir: Pt, length: number, width: number, offset: Pt) => {
    const len = Math.hypot(...dir)
    const d: Pt = [dir[0] / len, dir[1] / len, dir[2] / len]
    // Normal desejada da face da lâmina: voltada para a câmera do palco
    const n0: Pt = [0.35, 0.15, 1]
    let u: Pt = [d[1] * n0[2] - d[2] * n0[1], d[2] * n0[0] - d[0] * n0[2], d[0] * n0[1] - d[1] * n0[0]]
    const ul = Math.hypot(...u) || 1
    u = [u[0] / ul, u[1] / ul, u[2] / ul]
    const v: Pt = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]]
    // Conector roxo entre o cabo e a base da lâmina
    spike(
      grid,
      [
        [base[0] - d[0] * 2.6 - offset[0], base[1] - d[1] * 2.6 - offset[1], base[2] - d[2] * 2.6 - offset[2]],
        [base[0] - offset[0], base[1] - offset[1], base[2] - offset[2]],
      ],
      [0.55, 0.95],
      [deep, purple]
    )
    for (let s = 0; s <= length; s += 0.45) {
      const t = s / length
      const halfW = (width / 2) * Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * t)), 0.65) * (1 - t * 0.25)
      const halfT = 0.62 * (1 - t * 0.55)
      const cx = base[0] + d[0] * s - offset[0]
      const cy = base[1] + d[1] * s - offset[1]
      const cz = base[2] + d[2] * s - offset[2]
      for (let a = -halfW; a <= halfW; a += 0.45) {
        for (let b = -halfT; b <= halfT; b += 0.45) {
          if ((a / Math.max(halfW, 0.01)) ** 2 + (b / Math.max(halfT, 0.01)) ** 2 > 1) continue
          let color = t < 0.4 ? purple : lav
          if (Math.abs(a) < 0.55 && b > 0) color = deep
          if (Math.abs(a) / Math.max(halfW, 0.01) > 0.8 || t > 0.9) color = t > 0.95 ? goldLight : gold
          grid.set(cx + u[0] * a + v[0] * b, cy + u[1] * a + v[1] * b, cz + u[2] * a + v[2] * b, color)
        }
      }
    }
  }

  // Casulo blindado alto, segmentado em faixas com borda inferior em V (chevron)
  const torso = new VoxelGrid()
  const cocoonProfile: Array<[number, number, number]> = [
    [0, 1.6, 1.45], [2, 2.7, 2.35], [4, 3.7, 3.2], [6, 4.4, 3.8], [8, 5.0, 4.3],
    [10, 5.4, 4.65], [12, 5.6, 4.85], [14, 5.5, 4.75], [16, 5.0, 4.35], [17, 4.3, 3.8],
  ]
  for (let y = 0; y <= 17; y++) {
    const [rx, rz] = profileAt(cocoonProfile, y)
    for (let x = -6; x <= 6; x++) {
      for (let z = -6; z <= 6; z++) {
        if ((x / rx) ** 2 + (z / rz) ** 2 > 1) continue
        const phase = (y - Math.abs(x) * 0.42) / 3.0
        const band = Math.floor(phase)
        const frac = phase - band
        let color = band % 2 === 0 ? lav : purple
        if (frac < 0.16) color = deep
        if (y <= 1) color = deep
        if (y >= 16) color = purple
        torso.set(x, y, z, color)
      }
    }
  }
  // Ferrão dourado grande e curvado na base do casulo
  spike(torso, [[0, 0.8, 0.2], [0, -3.6, 1.0], [0, -7.6, 2.2]], [1.55, 1.0, 0.3], [goldLight, gold])
  // Cravos dourados em gota no peito
  for (const [x, y, z, s] of [[2.4, 13.6, 4.15, 1.3], [-2.0, 10.6, 4.5, 1.3], [0.6, 7.6, 4.65, 0.95]] as const) {
    spike(torso, [[x, y + 0.9 * s, z - 0.7], [x, y - 0.5 * s, z + 0.9 * s], [x, y - 1.5 * s, z + 1.5 * s]], [0.8 * s, 0.68 * s, 0.26 * s], [goldLight, goldLight, gold])
  }
  // Espinhos dourados nos ombros e nas laterais
  for (const side of [-1, 1]) {
    spike(torso, [[side * 4.4, 15.4, 0.6], [side * 6.2, 18.6, 0.9]], [0.95, 0.28], [goldLight, gold])
    spike(torso, [[side * 5.0, 12.2, 0.6], [side * 7.9, 13.1, 1.0]], [0.9, 0.26], [goldLight, gold])
  }

  // Capacete alto em forma de barbatana pontuda, integrado ao casulo
  const head = new VoxelGrid()
  const finProfile: Array<[number, number, number, number]> = [
    // y, meia-espessura x, z da frente, z de trás
    [0, 3.3, 4.4, -4.7], [2, 3.15, 4.3, -4.75], [4, 2.95, 4.05, -4.7], [6, 2.7, 3.65, -4.55],
    [8, 2.4, 3.1, -4.3], [10, 2.05, 2.4, -3.95], [12, 1.65, 1.55, -3.5], [13.5, 1.2, 0.8, -3.0],
    [15, 0.75, 0.05, -2.45], [16.2, 0.35, -0.6, -1.85],
  ]
  for (let y = 0; y <= 17; y++) {
    const [tx, zf, zb] = profileAt(finProfile, y)
    const zc = (zf + zb) / 2
    const rz = (zf - zb) / 2
    for (let x = -4; x <= 4; x++) {
      for (let z = -5; z <= 5; z++) {
        if ((x / tx) ** 2 + ((z - zc) / rz) ** 2 > 1) continue
        let color = lav
        if (z > zf - 1.15) color = purple
        if (z < zb + 1.15) color = deep
        if (y <= 2) color = purple
        if (y >= 13) color = lavLight
        head.set(x, y, z, color)
      }
    }
  }
  for (const side of [-1, 1]) {
    // Olho estreito e bravo na lateral do capacete, com marcas de sobrancelha
    head.box(side * 2.8, 4.7, 2.0, side * 2.8, 6.3, 2.8, amber)
      .set(side * 2.8, 6.5, 2.2, dark).set(side * 2.8, 4.5, 2.6, dark)
      .set(side * 3.0, 5.6, 2.4, dark)
      .set(side * 2.8, 7.6, 1.6, deep).set(side * 2.8, 8.0, 2.2, deep)
  }
  // Chifre vermelho único, grosso, nascendo no alto do capacete e curvando para cima
  spike(head, [[-0.6, 10.5, 1.7], [-1.7, 13.2, 2.3], [-2.8, 16.0, 2.5], [-3.5, 18.6, 2.3]], [1.5, 1.12, 0.7, 0.22], [red, red, redOrange])

  // Seis cabos pretos em loop ao redor do corpo, cada um com sua lâmina
  // (coordenadas no espaço do torso; pivôs nas costas para a animação de asas)
  const cableSets: Array<{ pivot: Pt; routes: Array<{ points: Pt[]; base: Pt; dir: Pt; length: number }> }> = [
    {
      pivot: [-2.5, 12, -3.5],
      routes: [
        { // lâmina superior esquerda, ponta para cima
          points: [[-2.5, 13.5, -4], [-7.5, 16.5, -5.5], [-11, 19.5, -4.5], [-10.6, 22.5, -3.4]],
          base: [-9.8, 23.4, -3], dir: [-0.36, 0.93, -0.04], length: 9.5,
        },
        { // lâmina média esquerda, ponta para baixo-direita
          points: [[-3.5, 10.5, -4.2], [-9.5, 14.5, -2.5], [-13, 12.5, 0.5], [-12.6, 10.2, 1.8]],
          base: [-12.6, 8.8, 2.4], dir: [0.6, -0.78, 0.14], length: 8.6,
        },
        { // lâmina inferior central, ponta para baixo-esquerda
          points: [[-3, 7, -3.8], [-8.5, 3.5, -0.5], [-6, -2, 3.8], [-2.2, -3, 5.2]],
          base: [-0.6, -2.6, 5.4], dir: [-0.4, -0.91, 0.08], length: 9.2,
        },
      ],
    },
    {
      pivot: [2.5, 12, -3.5],
      routes: [
        { // lâmina superior direita, ponta para cima
          points: [[2.5, 13.5, -4], [8, 17.5, -5.5], [11.5, 20.5, -5], [11.2, 23.2, -3.8]],
          base: [10.4, 24, -3.4], dir: [0.34, 0.94, -0.06], length: 9.5,
        },
        { // lâmina inferior direita, ponta para baixo-direita
          points: [[3.5, 10.5, -4.2], [10.5, 7.5, -2], [13, 3.5, 0.5], [12.2, 0.6, 1.8]],
          base: [11.4, -0.2, 2.2], dir: [0.54, -0.83, 0.1], length: 8.8,
        },
        { // lâmina inferior esquerda via cabo que cruza a frente do corpo
          points: [[3, 7, -3.8], [8.5, 4.5, -0.5], [4.5, 0.8, 5.2], [-4, -0.2, 6.4], [-8.8, 0.9, 4.8]],
          base: [-10.2, 0.8, 4.2], dir: [-0.55, -0.83, 0.1], length: 9.2,
        },
      ],
    },
  ]
  const cableGrids = cableSets.map(({ pivot, routes }) => {
    const grid = new VoxelGrid()
    for (const route of routes) {
      cable(grid, route.points, pivot)
      blade(grid, route.base, route.dir, route.length, 4.5, pivot)
    }
    return grid
  })

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.2, 0], torso)
      const h = add(t, [0, 15.2, 0.7], head)
      const jaw = add(h, [0, 0.6, 2.2], new VoxelGrid().box(-1.6, 0, 0, 1.6, 0, 1.6, purple))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [new Group(), new Group()],
        wings: [
          named(add(t, cableSets[0].pivot, cableGrids[0]), 'back-cables'),
          add(t, cableSets[1].pivot, cableGrids[1]),
        ],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 3.2, 5.2],
      chest: [0, 17.5, 7.2],
      grip: [0, 10, 7.4],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-1, -2, -2, 1, 2, 2, purple).set(0, 3, 0, gold),
        size,
        colors: ['#FFFFFF', '#9D88CF', '#F0C65C'],
        joint: 'torso',
        origins: [[0, 0.52, 0.56]],
        range: 0.94,
        spin: 4,
      }),
    }
  )
}

export function createInfermonVoxelRig() {
  // Espaço de design ampliado: as coordenadas abaixo são multiplicadas por D
  // e o voxel é proporcionalmente menor, para caber o detalhamento fino da
  // referência (costuras da máscara e cabos torcidos) sem mudar o tamanho
  // final do modelo no palco.
  const D = 1.55
  const size = 0.057 / D
  const white = '#F5F7F9'
  const whitePure = '#FFFFFF'
  const whiteShade = '#E9EDF1'
  const whiteDeep = '#BCC4CE'
  const seam = '#868F99'
  const red = '#B31B2A'
  const redBright = '#DE3B36'
  const redDark = '#71101E'
  const redDeep = '#470812'
  const gold = '#E7B44C'
  const goldLight = '#FCE08A'
  const goldDark = '#A8741F'
  const cableColor = '#20262F'
  const cableMid = '#3F4856'
  const cableLight = '#8B95A3'
  const cablePale = '#C6CDD6'
  const eyeYellow = '#DCE84E'
  const eyeGreen = '#93C93E'
  const eyeDeep = '#4E7D24'
  const dark = '#14141C'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const P = (p: Pt): Pt => [p[0] * D, p[1] * D, p[2] * D]
  // Elipsoide em coordenadas de design
  const E = (grid: VoxelGrid, center: Pt, radii: Pt, color: string) =>
    ellipsoid(grid, P(center), [radii[0] * D, radii[1] * D, radii[2] * D], color)
  // Elipsoide rotacionado no plano XY (discos dos pés inclinados, etc.)
  const rotE = (grid: VoxelGrid, center: Pt, radii: Pt, angle: number, color: string) => {
    const cos = Math.cos(-angle)
    const sin = Math.sin(-angle)
    const reach = Math.max(radii[0], radii[1]) + 0.6
    for (let x = center[0] - reach; x <= center[0] + reach; x += 1 / D) {
      for (let y = center[1] - reach; y <= center[1] + reach; y += 1 / D) {
        for (let z = center[2] - radii[2] - 0.6; z <= center[2] + radii[2] + 0.6; z += 1 / D) {
          const dx = x - center[0]
          const dy = y - center[1]
          const lx = dx * cos - dy * sin
          const ly = dx * sin + dy * cos
          const lz = z - center[2]
          if ((lx / radii[0]) ** 2 + (ly / radii[1]) ** 2 + (lz / radii[2]) ** 2 <= 1) {
            grid.set(x * D, y * D, z * D, color)
          }
        }
      }
    }
  }
  // Amostra uma curva suave (Catmull-Rom) pelos pontos de controle
  const curve = (points: Pt[], samplesPerSegment = 28): Pt[] => {
    const ext = [points[0], ...points, points[points.length - 1]]
    const out: Pt[] = []
    for (let s = 0; s < ext.length - 3; s++) {
      const [p0, p1, p2, p3] = [ext[s], ext[s + 1], ext[s + 2], ext[s + 3]]
      for (let i = 0; i < samplesPerSegment; i++) {
        const t = i / samplesPerSegment
        const t2 = t * t
        const t3 = t2 * t
        out.push([0, 1, 2].map((k) =>
          0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
        ) as Pt)
      }
    }
    out.push(points[points.length - 1])
    return out
  }
  // Tubo afunilando ao longo de uma curva
  const tube = (
    grid: VoxelGrid,
    points: Pt[],
    r0: number,
    r1: number,
    color: string | ((t: number) => string)
  ) => {
    const pts = curve(points, 36)
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1)
      const r = lerp(r0, r1, t)
      E(grid, p, [r, r, r], typeof color === 'function' ? color(t) : color)
    })
  }
  // Cabo torcido de verdade: núcleo escuro com DOIS fios enrolando ao redor
  // em fases opostas (um claro, um médio), como a corda da referência,
  // com nós de articulação nos pontos de controle.
  const cable = (grid: VoxelGrid, points: Pt[], radius = 0.88) => {
    const pts = curve(points, 40)
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1)
      const r = radius * (1 - t * 0.16)
      E(grid, p, [r, r, r], Math.sin(i * 0.95) > 0.3 ? cableMid : cableColor)
      const next = pts[Math.min(pts.length - 1, i + 1)]
      const prev = pts[Math.max(0, i - 1)]
      const tangent: Pt = [next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]]
      const tl = Math.hypot(...tangent) || 1
      const tan: Pt = [tangent[0] / tl, tangent[1] / tl, tangent[2] / tl]
      let n1: Pt = [tan[1], -tan[0], 0]
      const nl = Math.hypot(...n1)
      n1 = nl > 0.2 ? [n1[0] / nl, n1[1] / nl, 0] : [1, 0, 0]
      const n2: Pt = [
        tan[1] * n1[2] - tan[2] * n1[1],
        tan[2] * n1[0] - tan[0] * n1[2],
        tan[0] * n1[1] - tan[1] * n1[0],
      ]
      const phase = i * 0.46
      const off = r * 0.82
      for (const [ph, col, rr] of [[phase, cableLight, 0.31], [phase + Math.PI, cableMid, 0.28]] as const) {
        E(
          grid,
          [
            p[0] + (n1[0] * Math.cos(ph) + n2[0] * Math.sin(ph)) * off,
            p[1] + (n1[1] * Math.cos(ph) + n2[1] * Math.sin(ph)) * off,
            p[2] + (n1[2] * Math.cos(ph) + n2[2] * Math.sin(ph)) * off,
          ],
          [r * rr, r * rr, r * rr],
          col
        )
      }
    })
    for (const p of points.slice(1, -1)) {
      E(grid, p, [radius * 1.14, radius * 1.14, radius * 1.14], cableMid)
    }
  }
  // Espinho/garra afunilando com gradiente e crista clara voltada à câmera
  const spike = (
    grid: VoxelGrid,
    points: Pt[],
    r0: number,
    r1: number,
    colors: string[],
    widthScale = 1,
    depthScale = 1,
    ridge = true
  ) => {
    const pts = curve(points, 72)
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1)
      const r = lerp(r0, r1, t)
      const color = colors[Math.min(colors.length - 1, Math.floor(t * colors.length))]
      E(grid, p, [r * widthScale, r, r * depthScale], color)
      if (ridge && r > 0.42) {
        E(
          grid,
          [p[0], p[1] + r * 0.18, p[2] + r * depthScale * 0.62],
          [r * widthScale * 0.42, r * 0.5, r * depthScale * 0.4],
          colors[colors.length - 1]
        )
      }
    })
  }
  // Pé detalhado: disco vermelho inclinado em camadas (borda escura, topo
  // claro, cubo central onde o cabo entra) e três garras douradas longas
  // e curvas em leque, com nós dourados na base de cada garra.
  const foot = (grid: VoxelGrid, center: Pt, clawTips: Pt[], scale = 1, angle = 0) => {
    rotE(grid, [center[0], center[1] - 0.45 * scale, center[2]], [2.95 * scale, 1.15 * scale, 1.95 * scale], angle, redDeep)
    rotE(grid, center, [2.9 * scale, 1.3 * scale, 1.9 * scale], angle, redDark)
    rotE(grid, [center[0], center[1] + 0.55 * scale, center[2]], [2.55 * scale, 1.0 * scale, 1.7 * scale], angle, red)
    rotE(grid, [center[0], center[1] + 1.0 * scale, center[2]], [1.7 * scale, 0.7 * scale, 1.45 * scale], angle, redBright)
    E(grid, [center[0], center[1] + 1.25 * scale, center[2]], [1.05 * scale, 0.8 * scale, 1.05 * scale], cableColor)
    E(grid, [center[0], center[1] + 1.7 * scale, center[2]], [0.78 * scale, 0.55 * scale, 0.78 * scale], cableMid)
    for (const tip of clawTips) {
      const base: Pt = [
        lerp(center[0], tip[0], 0.3),
        lerp(center[1], tip[1], 0.3) + 0.3 * scale,
        lerp(center[2], tip[2], 0.3),
      ]
      const mid: Pt = [
        lerp(center[0], tip[0], 0.62),
        lerp(center[1], tip[1], 0.62) + 0.55 * scale,
        lerp(center[2], tip[2], 0.62),
      ]
      E(grid, base, [0.95 * scale, 0.85 * scale, 0.95 * scale], goldDark)
      spike(grid, [base, mid, tip], (scale > 1.6 ? 1.3 : 1.02) * scale, 0.1, [goldDark, gold, goldLight], scale > 1.6 ? 0.85 : 0.5, 0.95)
    }
  }
  // Perna completa em coordenadas do torso, convertida para o espaço do pivô
  const leg = (pivot: Pt, points: Pt[], footCenter: Pt, clawTips: Pt[], scale = 1, angle = 0) => {
    const grid = new VoxelGrid()
    cable(grid, points.map((p) => sub(p, pivot)), 1.34)
    foot(grid, sub(footCenter, pivot), clawTips.map((p) => sub(p, pivot)), scale, angle)
    return grid
  }

  // Abdômen grande em forma de ovo, inclinado na diagonal como na referência:
  // branco com faixa crescente vermelha no topo/esquerda, placas segmentadas,
  // espinhos dourados e ferrão longo.
  const torso = new VoxelGrid()
  const abdomenC: Pt = [4.5, -1.5, -1]
  const axisU: Pt = [-0.62, 0.785, 0] // eixo longo, apontando para o topo
  const axisV: Pt = [0.785, 0.62, 0] // largura
  for (let ix = Math.floor(-10 * D); ix <= 18 * D; ix++) {
    for (let iy = Math.floor(-16 * D); iy <= 15 * D; iy++) {
      for (let iz = Math.floor(-9 * D); iz <= 7 * D; iz++) {
        const x = ix / D
        const y = iy / D
        const z = iz / D
        const dx = x - abdomenC[0]
        const dy = y - abdomenC[1]
        const a = dx * axisU[0] + dy * axisU[1]
        const b = dx * axisV[0] + dy * axisV[1]
        const c = z - abdomenC[2]
        const widthScale = a > 6.5 ? lerp(1, 0.68, (a - 6.5) / 6) : a < -6.5 ? lerp(1, 0.4, (-a - 6.5) / 6) : 1
        if ((a / 14.5) ** 2 + (b / (8.1 * widthScale)) ** 2 + (c / (6.5 * widthScale)) ** 2 > 1) continue
        // Sombreamento por volume: frente clara, laterais e fundo em sombra
        let color = whitePure
        if (c < -1.8 || b > 5.2) color = white
        if (c < -3.6 || b > 6.6) color = whiteShade
        if (c < -5.2) color = whiteDeep
        if (b < -6.4) color = whiteShade
        // Costuras das placas do abdômen
        const plate = Math.abs(((a + 14.5) % 4.6) - 2.3)
        if (c > 2.2 && plate > 2.2 && a > -6.2 && a < 7.6) color = '#E2E7EC'
        // Faixa crescente vermelha com contorno escuro e gradiente
        const crescent = a - b * 0.7 + Math.max(0, c) * 0.38
        if (crescent > 5.9 && crescent <= 6.7) color = redDeep
        if (crescent > 6.7) color = red
        if (crescent > 9.2) color = redBright
        if (crescent > 11.4) color = redDark
        if (a > 10.8 && b < 2.5) color = red
        // Bulbo vermelho inferior, com anel de costura na junção
        if (a < -6.1 && a >= -6.9) color = redDeep
        if (a < -6.9) color = red
        if (a < -9.4) color = redDark
        if (a < -11.6) color = redDeep
        torso.set(ix, iy, iz, color)
      }
    }
  }
  // Espinhos dourados facetados com colar na base
  const goldSpike = (from: Pt, to: Pt, r: number, widthScale = 1, depthScale = 1) => {
    E(torso, from, [r * 1.25, r * 1.05, r * 1.25], goldDark)
    spike(torso, [from, to], r, 0.14, [goldDark, gold, goldLight], widthScale, depthScale)
  }
  // A face do abdômen fica lisa: sem portas circulares e sem espinhos
  // projetados sobre a barriga. Restam três embaixo e dois nas costas.
  goldSpike([-2.5, -6, 3], [-5.2, -10.2, 3.8], 1.3)
  goldSpike([1, -9.2, 3.2], [-0.6, -13.4, 3.9], 1.25)
  goldSpike([4.5, -11, 2.6], [3.2, -15, 3.3], 1.2)
  goldSpike([-2, 10.5, -3], [-3.8, 16, -4.8], 1.65, 1.4, 0.48)
  goldSpike([3.5, 11, -3.4], [5.4, 16.6, -5.2], 1.7, 1.4, 0.48)
  // Ferrão dourado longo e curvado, segmentado em anéis perto da base
  spike(
    torso,
    [[12.6, -11.8, 0.6], [12.1, -15.8, 1.4], [11.7, -19.8, 2.0], [11.5, -22.8, 2.4]],
    1.55,
    0.1,
    [goldDark, gold, gold, goldLight]
  )
  for (const [ry, rr] of [[-13.6, 1.72], [-15.2, 1.5], [-16.8, 1.28]] as const) {
    E(torso, [12.25 - (ry + 13.6) * 0.06, ry, 0.55 + (ry + 13.6) * -0.08], [rr, 0.42, rr], goldDark)
  }
  // Feixe de cabos do pescoço: sete cabos finos torcidos ligando a máscara
  // ao topo do abdômen, enrolando uns nos outros como na referência
  for (const [ox, oz, rr] of [[-2.1, 0.8, 0.78], [-1.3, 1.7, 0.88], [-0.4, 2.3, 0.84], [0.5, 2.0, 0.9], [1.3, 1.3, 0.8], [2.0, 0.4, 0.72], [0.1, 0.9, 0.76]] as const) {
    cable(
      torso,
      [
        [-9.8 + ox, 8.2, 1.6 + oz * 0.45],
        [-7.4 + ox * 0.9, 5.2, 2.7 + oz * 0.3],
        [-3.4 + ox, 5.9, 2.2 + oz * 0.3],
        [ox * 0.7, 8.6, oz * 0.45],
      ],
      rr
    )
  }
  // Laços de cabos atrás da pata erguida, como na referência
  cable(torso, [[7, 9, -4], [12.5, 14, -5], [14.5, 20, -4.5], [12, 24.5, -3.5]], 0.82)
  cable(torso, [[8.5, 8, -4.5], [13.5, 13, -5.5], [15.5, 19, -5], [13.5, 23.5, -4]], 0.74)
  cable(torso, [[6, 10, -4.6], [11, 15.5, -5.8], [13, 21.5, -5.2], [10.8, 25.5, -4.2]], 0.66)

  // Máscara branca alongada e angular, com costuras de painel, olhos
  // verde-amarelados, marcas vermelhas, boca em zigue-zague e chifre em lâmina
  const head = new VoxelGrid()
  for (let iy = Math.floor(-9.5 * D); iy <= 10.5 * D; iy++) {
    const y = iy / D
    const widthScale = y < -2 ? lerp(1, 0.52, (-2 - y) / 5.2) : y > 4.8 ? lerp(1, 0.78, (y - 4.8) / 3.8) : 1
    for (let ix = Math.floor(-8 * D); ix <= 8 * D; ix++) {
      const x = ix / D
      for (let iz = Math.floor(-6 * D); iz <= 6 * D; iz++) {
        const z = iz / D
        const q =
          Math.abs(x / (5.7 * widthScale)) ** 2.7 +
          Math.abs((y - 0.8) / 9.3) ** 2.7 +
          Math.abs(z / 4.6) ** 2.7
        if (q > 1) continue
        let color = white
        if (z > 2.6 && Math.abs(x) < 2.6 && y > 0) color = whitePure
        if (z < 0.6 || Math.abs(x) > 3.5) color = whiteShade
        if (z < -2.4 || Math.abs(x) > 4.4) color = whiteDeep
        head.set(ix, iy, iz, color)
      }
    }
  }
  const faceZ = (x: number, y: number) =>
    4.6 * Math.pow(Math.max(0.04, 1 - Math.abs(x / 5.7) ** 2.7 - Math.abs((y - 0.8) / 9.3) ** 2.7), 1 / 2.7) + 0.22
  const faceDot = (x: number, y: number, color: string, lift = 0) =>
    head.set(x * D, y * D, (faceZ(x, y) + lift) * D, color)
  // Costuras dos painéis da máscara: centro vertical, arco da testa,
  // diagonais das bochechas e arco da mandíbula
  tube(head, [[0, 7.6, faceZ(0, 7.6)], [0, 4.9, faceZ(0, 4.9)]], 0.17, 0.17, seam)
  tube(head, [[-3.4, 5.3, faceZ(-3.4, 5.3)], [-1.6, 5.9, faceZ(-1.6, 5.9)], [0, 6.05, faceZ(0, 6.05)], [1.6, 5.9, faceZ(1.6, 5.9)], [3.4, 5.3, faceZ(3.4, 5.3)]], 0.17, 0.17, seam)
  for (const side of [-1, 1]) {
    tube(head, [[side * 3.9, 2.2, faceZ(side * 3.9, 2.2)], [side * 3.3, -0.6, faceZ(side * 3.3, -0.6)], [side * 2.2, -3.4, faceZ(side * 2.2, -3.4)]], 0.16, 0.16, seam)
  }
  tube(head, [[-2.6, -4.3, faceZ(-2.6, -4.3)], [-1.2, -5.1, faceZ(-1.2, -5.1)], [0, -5.35, faceZ(0, -5.35)], [1.2, -5.1, faceZ(1.2, -5.1)], [2.6, -4.3, faceZ(2.6, -4.3)]], 0.17, 0.17, seam)
  // Olhos amendoados inclinados, com contorno escuro, íris em gradiente
  // amarelo→verde, pupila e brilho
  for (const side of [-1, 1]) {
    const ex = side * 2.75
    const ey = 3.1
    const tilt = side * -0.22
    for (let dx = -2.1; dx <= 2.1; dx += 0.24) {
      for (let dy = -1.5; dy <= 1.5; dy += 0.24) {
        const rx = dx * Math.cos(tilt) - dy * Math.sin(tilt)
        const ry = dx * Math.sin(tilt) + dy * Math.cos(tilt)
        const r = (rx / 1.8) ** 2 + (ry / 1.38) ** 2
        if (r > 1) continue
        let color = dy > 0.18 ? eyeYellow : eyeGreen
        if (dy < -0.42) color = eyeDeep
        if (r > 0.78) color = dark
        if ((dx / 0.44) ** 2 + (dy / 0.58) ** 2 < 1) color = dark
        if (Math.hypot(dx - 0.38, dy - 0.34) < 0.26) color = whitePure
        faceDot(ex + dx, ey + dy, color, 0.06)
      }
    }
    // Pálpebra superior branca sobre o olho
    tube(
      head,
      [
        [ex - side * 1.55, ey + 0.72, faceZ(ex - side * 1.55, ey + 0.72) + 0.14],
        [ex, ey + 1.12, faceZ(ex, ey + 1.12) + 0.14],
        [ex + side * 1.55, ey + 0.55, faceZ(ex + side * 1.55, ey + 0.55) + 0.14],
      ],
      0.34,
      0.34,
      whiteShade
    )
  }
  // Marcas vermelhas: coroa de três risquinhos sobre o olho esquerdo e
  // linha diagonal sobre o direito, como na referência
  tube(head, [[-3.7, 4.85, faceZ(-3.7, 4.85)], [-2.35, 5.2, faceZ(-2.35, 5.2)], [-1.0, 4.95, faceZ(-1.0, 4.95)]], 0.2, 0.2, red)
  for (const off of [-3.25, -2.35, -1.45]) {
    tube(head, [[off, 5.05, faceZ(off, 5.05)], [off, 5.95, faceZ(off, 5.95)]], 0.19, 0.19, red)
  }
  tube(head, [[0.9, 5.15, faceZ(0.9, 5.15)], [2.4, 4.75, faceZ(2.4, 4.75)], [3.8, 4.35, faceZ(3.8, 4.35)]], 0.2, 0.2, red)
  tube(head, [[3.35, 4.5, faceZ(3.35, 4.5)], [3.35, 5.2, faceZ(3.35, 5.2)]], 0.18, 0.18, red)
  // Boca em zigue-zague bem marcada, com sombra logo abaixo
  const mouthPts: Pt[] = []
  const mouthShadow: Pt[] = []
  for (let i = 0; i <= 10; i++) {
    const x = -3.9 + i * 0.78
    const y = -2.7 + (i % 2 === 0 ? 0.7 : -0.7)
    mouthPts.push([x, y, faceZ(x, y) + 0.05])
    mouthShadow.push([x, y - 0.42, faceZ(x, y - 0.42)])
  }
  tube(head, mouthShadow, 0.2, 0.2, whiteDeep)
  tube(head, mouthPts, 0.27, 0.27, '#333A44')
  // Chifre vermelho único em lâmina curvada, com soquete escuro na base,
  // gradiente e crista clara, no topo da cabeça apontando para cima
  E(head, [0.75, 7.3, 0.1], [1.7, 1.5, 1.35], redDeep)
  spike(
    head,
    [[0.75, 7.0, 0.15], [0.55, 11.5, -0.1], [0.0, 16.2, -0.45], [-0.9, 20.6, -0.85], [-1.7, 23.4, -1.1]],
    2.35,
    0.16,
    [redDeep, redDark, red, redBright],
    1.45,
    0.42
  )

  // Mandíbula simples, sem canhão ou qualquer protuberância na frente da boca
  const jaw = new VoxelGrid()
  E(jaw, [0, 0.25, 0.2], [2.8, 1.3, 2.15], whiteShade)
  E(jaw, [0, -0.5, 0.9], [2.2, 0.95, 1.7], whiteDeep)

  // Seis patas de cabo bem espalhadas em pose de aranha; a dianteira
  // direita erguida no alto, com disco inclinado e garras enormes
  const frontLeftPivot: Pt = [-7, 8, -1]
  const frontRightPivot: Pt = [5, 7, -1]
  const middleLeftPivot: Pt = [-2, 2, -3]
  const middleRightPivot: Pt = [8, 0, -3]
  const rearLeftPivot: Pt = [1, -6, -3]
  const rearRightPivot: Pt = [8, -6, -3]

  return createVoxelBipedRig(
    (body, add) => {
      const A = (parent: Parameters<typeof add>[0], position: Pt, grid: VoxelGrid) => add(parent, P(position), grid)
      const t = A(body, [0, 17, 0], torso)
      const h = A(t, [-11, 10.8, 2.6], head)
      const jawJoint = A(h, [0, -4.4, 2.2], jaw)
      return {
        torso: t,
        head: h,
        jaw: jawJoint,
        arms: [
          named(
            A(t, frontLeftPivot, leg(
              frontLeftPivot,
              [[-7, 8, -1], [-15, 10, -2], [-20, 3, -1], [-19, -7, 0], [-16, -14, 1.5]],
              [-15.5, -16, 2],
              [[-23, -19, 3.5], [-20, -22.5, 4.5], [-16, -23, 5]],
              1.15,
              0.48
            )),
            'front-legs'
          ),
          A(t, frontRightPivot, leg(
            frontRightPivot,
            [[5, 7, -1], [11, 10, -2], [14, 15, -2], [14, 19.5, -1]],
            [14, 20.5, -0.5],
            [[5, 31, 1], [14.5, 34, 1.5], [25, 27, 1]],
            2.15,
            -0.85
          )),
        ],
        wings: [
          named(
            A(t, middleLeftPivot, leg(
              middleLeftPivot,
              [[-2, 2, -3], [-8, 4, -4], [-10, -3, -2], [-8, -11, 0], [-6, -17, 1]],
              [-5.5, -18.5, 1.5],
              [[-11, -22, 3.5], [-6.5, -24.5, 4.5], [-2, -24, 4.5]],
              1.05,
              0.18
            )),
            'middle-legs'
          ),
          A(t, middleRightPivot, leg(
            middleRightPivot,
            [[8, 0, -3], [16, 2, -4], [20, -6, -2], [18.5, -12, 0]],
            [18, -14, 1],
            [[14, -19, 3], [18, -20.5, 4], [22, -19, 3]],
            1.08,
            -0.3
          )),
        ],
        legs: [
          A(t, rearLeftPivot, leg(
            rearLeftPivot,
            [[1, -6, -3], [-5, -10, -2], [-6, -15, 0]],
            [-5, -17, 1.5],
            [[-9.5, -21, 3.5], [-5.5, -23.5, 4.5], [-2, -23, 4.5]],
            1.02,
            0.22
          )),
          A(t, rearRightPivot, leg(
            rearRightPivot,
            [[8, -6, -3], [15, -11, -2], [16, -16, 0]],
            [16, -18, 1.5],
            [[12.5, -23, 3.5], [16, -24.5, 4.5], [19.5, -23, 3.5]],
            1.02,
            -0.22
          )),
        ],
      }
    },
    {
      voxelSize: size,
      mouth: P([0, -3.2, 7.6]),
      chest: P([3, 2, 7.4]),
      grip: P([0, -2, 8.4]),
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, red).box(-1, -1, 2, 1, 1, 4, white),
        size: size * D,
        colors: ['#FFFFFF', '#B31B2A', '#E7B44C'],
        joint: 'torso',
        origins: [[0, 0.5, 0.6]],
        range: 0.98,
        spin: 4,
      }),
    }
  )
}
