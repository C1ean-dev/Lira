import { Group } from 'three'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, sweptWing, voxelLine, voxelRing } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

export function createKuwagamonVoxelRig() {
  const size = 0.038
  const red = '#D63A2E'
  const bright = '#F0563A'
  const orange = '#F2762E'
  const shade = '#A92828'
  const darkRed = '#7E1B22'
  const black = '#241A20'
  const gray = '#7E8B8F'
  const grayLight = '#A8B8BA'
  const grayDark = '#46545A'
  const ivory = '#F6EEDC'
  const mouthPurple = '#4A1E5C'
  const tongue = '#9B6BB5'
  const tongueDark = '#7A4C96'
  const olive = '#8A9455'
  const wingPale = '#DCEEF2'
  const wingShade = '#9FC3D4'

  return createVoxelBipedRig((body, add) => {
    const torsoGrid = new VoxelGrid()
    // Quadril, cintura e peito de exoesqueleto vermelho.
    torsoGrid
      .box(-7, 0, -5, 7, 6, 5, red)
      .box(-6, 6, -4, 6, 13, 4, red)
      .box(-8, 13, -5, 8, 19, 5, red)
      .box(-7, 14, 5, -1, 18, 6, bright).box(1, 14, 5, 7, 18, 6, bright)
      .box(-5, 15, 6, -2, 17, 6, orange).box(2, 15, 6, 5, 17, 6, orange)
      .box(0, 13, 6, 0, 19, 6, shade)
      .box(-3, 19, -2, 3, 20, 3, shade)
    // Abdômen cinza segmentado em placas.
    torsoGrid.box(-4, 1, 5, 4, 12, 6, gray)
    for (const y of [1, 4, 7, 10]) {
      torsoGrid.box(-4, y, 6, 4, y + 1, 6, grayLight)
      torsoGrid.box(-4, y + 2, 6, 4, y + 2, 6, grayDark)
    }
    torsoGrid.box(0, 1, 6, 0, 12, 6, grayDark)
    for (const side of [-1, 1]) {
      // Laterais segmentadas e espinhos dos ombros.
      torsoGrid
        .box(side * 8, 2, -3, side * 9, 5, 3, shade)
        .box(side * 8, 8, -3, side * 8, 11, 3, shade)
        .box(side * 9, 17, -2, side * 11, 19, 2, red)
        .set(side * 12, 20, 0, bright).set(side * 11, 21, 0, orange)
      // Élitos vermelhos nas costas, com fenda central e furos.
      torsoGrid.box(side * 1, 8, -7, side * 8, 19, -6, darkRed)
      torsoGrid.box(side * 2, 10, -7, side * 6, 17, -7, shade)
      torsoGrid.set(side * 4, 15, -8, black).set(side * 6, 11, -8, black)
    }
    torsoGrid.box(0, 8, -7, 0, 19, -7, black)
    const torso = add(body, [0, 14.5, 0], torsoGrid)

    const skull = new VoxelGrid()
    skull
      .box(-7, 0, -5, 7, 9, 5, red)
      .box(-6, 9, -4, 6, 11, 4, bright)
      .box(-7, 7, 5, 7, 9, 6, bright)
      .box(-4, 11, -2, 4, 12, 3, orange)
    for (const side of [-1, 1]) {
      // Marcas pretas da testa e olhos amarelos em órbita escura.
      skull
        .box(side * 3, 11, 6, side * 5, 11, 6, black)
        .box(side * 5, 9, 6, side * 6, 10, 6, black)
        .set(side * 5, 8, 7, '#F2C230').set(side * 5, 8, 8, black)
        .box(side * 7, 4, -2, side * 8, 7, 2, shade)
        .set(side * 8, 8, 0, darkRed)
    }
    skull.box(0, 11, 6, 0, 12, 6, black).set(-1, 12, 6, black).set(1, 12, 6, black)
    // Boca enorme: aro oliva, interior roxo, língua e dentes.
    skull
      .box(-5, 0, 5, 5, 6, 6, olive)
      .box(-6, 2, 5, 6, 4, 6, olive)
      .box(-4, 1, 6, 4, 5, 7, mouthPurple)
      .box(-5, 2, 6, 5, 4, 7, mouthPurple)
      .box(-3, 1, 7, 3, 3, 8, tongue)
      .box(-2, 0, 8, 2, 2, 9, tongue)
      .box(0, 1, 9, 0, 3, 9, tongueDark)
    for (const [x, len] of [[-4, 2], [-2, 3], [0, 2], [2, 3], [4, 2]] as const) {
      for (let i = 0; i < len; i++) skull.set(x, 5 - i, 8, ivory)
    }
    skull.set(-5, 4, 8, ivory).set(5, 4, 8, ivory)
    const head = add(torso, [0, 19, 1], skull)
    const jaw = add(head, [0, -0.5, 2], new VoxelGrid()
      .box(-6, -3, 2, 6, -1, 6, red)
      .box(-5, -1, 5, 5, -1, 6, olive)
      .box(-3, -1, 4, 3, 0, 6, tongue)
      .set(-4, 0, 6, ivory).set(-2, 1, 6, ivory).set(2, 1, 6, ivory).set(4, 0, 6, ivory))

    // Pinças gigantes de besouro: sobem, curvam para dentro, dentes internos.
    const pincers = new VoxelGrid()
    for (const side of [-1, 1]) {
      const curve: Array<[number, number, number]> = [
        [5, 8, 3], [7, 11, 3], [9, 14, 3], [10, 17, 2], [10, 20, 2], [8, 23, 1], [6, 25, 1],
      ]
      curve.forEach(([x, y, half], i) => {
        const c = i < 2 ? red : i < 5 ? bright : orange
        pincers.box(side * (x - half), y - 1, 0, side * (x + half), y + 1, 3, c)
        pincers.box(side * (x - half), y + 1, 3, side * (x + half), y + 1, 3, orange)
      })
      pincers.set(side * 5, 26, 1, orange).set(side * 4, 26, 1, bright)
      // Dentes/notches na borda interna e furos pretos.
      for (const [x, y] of [[6, 13], [7, 16], [7, 19], [6, 22]] as const) {
        pincers.box(side * (x - 1), y, 1, side * x, y, 2, ivory)
      }
      pincers.set(side * 9, 15, 4, black).set(side * 10, 19, 3, black).set(side * 7, 11, 4, black)
    }
    named(add(head, [0, 0, 0], pincers), 'scissor-jaws')

    const arm = (side: number, reach = 1) => {
      const grid = new VoxelGrid()
        .box(-3, -4, -3, 3, 2, 3, red)
        .box(-2, -3, 3, 2, 1, 3, bright)
      // Braço fino vermelho descendo para fora.
      for (let i = 0; i <= 6; i++) {
        const x = Math.round(side * i * 0.7 * reach)
        grid.box(x - 2, -5 - i, -2, x + 2, -3 - i, 2, i % 2 ? shade : red)
      }
      const hx = Math.round(side * 5 * reach)
      // Antebraço cinza segmentado.
      grid.box(hx - 2, -17, -2, hx + 2, -11, 2, gray)
      for (const y of [-16, -14, -12]) grid.box(hx - 2, y, 2, hx + 2, y, 2, grayDark)
      grid.box(hx - 2, -13, 2, hx + 2, -13, 2, grayLight)
      // Mão vermelha de três garras.
      grid.box(hx - 3, -20, -1, hx + 3, -17, 3, red)
      for (const dx of [-3, 0, 3]) {
        grid.box(hx + dx, -23, 2, hx + dx, -20, 3, bright)
        grid.set(hx + dx, -24, 3, ivory)
      }
      return grid
    }
    // Segundo par de braços, menor, preso ao tronco.
    for (const side of [-1, 1]) {
      const extra = add(torso, [side * 8, 11, -2], arm(side, 0.75))
      extra.rotation.z = side * 0.3
      if (side > 0) named(extra, 'extra-arms')
    }

    const leg = () => {
      const grid = new VoxelGrid()
        .box(-4, -7, -3, 4, 1, 3, red)
        .box(-3, -6, 3, 3, -2, 4, bright)
        // Canela cinza segmentada na frente.
        .box(-3, -12, 1, 3, -7, 4, gray)
        .box(-3, -12, -3, 3, -7, 0, shade)
      for (const y of [-11, -9]) grid.box(-3, y, 4, 3, y, 4, grayDark)
      grid.box(-3, -10, 4, 3, -10, 4, grayLight)
      // Pé vermelho de três dedos com garras.
      grid.box(-4, -14, -2, 4, -12, 5, red).box(-4, -13, 5, 4, -12, 6, bright)
      for (const x of [-3, 0, 3]) grid.set(x, -14, 7, ivory)
      return grid
    }

    const wing = (side: number) => {
      const grid = new VoxelGrid()
      // Asa translúcida pálida varrendo para o lado e para trás, com nervuras.
      for (let i = 0; i <= 24; i++) {
        const chord = Math.max(0, Math.round(8 * Math.sin(Math.PI * i / 26)))
        const y = Math.round(i * 0.45 + 3 * Math.sin(Math.PI * i / 30))
        for (let k = -chord; k <= chord; k++) {
          const vein = k === 0 || i % 5 === 0
          grid.set(side * i, y - Math.round(Math.abs(k) * 0.4), -k - Math.round(i * 0.3), vein ? wingShade : wingPale)
        }
      }
      grid.box(0, -1, -2, side * 3, 2, 2, darkRed)
      return grid
    }

    const armR = add(torso, [10, 17, 1], arm(1)); armR.rotation.z = 0.16
    const armL = add(torso, [-10, 17, 1], arm(-1)); armL.rotation.z = -0.16
    const wingR = add(torso, [6, 17, -6], wing(1)); wingR.rotation.z = 0.52
    const wingL = add(torso, [-6, 17, -6], wing(-1)); wingL.rotation.z = -0.52
    return {
      torso, head, jaw,
      arms: [armR, armL],
      legs: [add(body, [6, 14.5, 0], leg()), add(body, [-6, 14.5, 0], leg())],
      wings: [wingR, wingL],
    }
  }, {
    voxelSize: size, propScale: 2, mouth: [0, 2, 9], chest: [0, 30, 8], grip: [0, 8, 10],
    special: createVoxelBipedProjectile({
      // Lâmina de energia do Scissor Arms.
      grid: new VoxelGrid()
        .box(-5, 0, 0, 5, 1, 1, '#F0563A')
        .box(-4, 1, 1, 4, 2, 1, '#FFD9C9')
        .set(-6, -1, 0, '#D63A2E').set(6, -1, 0, '#D63A2E').set(0, 3, 1, '#FFFFFF'),
      size, colors: ['#FFFFFF', '#FCA5A5', '#DC2626'],
      joint: 'head', origins: [[0, 0.35, 0.5]], range: 0.98, spin: 7,
    }),
  })
}

export function createSukamonVoxelRig() {
  // Grade fina (voxel 0,038): monte dourado de cocô com ponta em espiral
  // inclinada, bocão de dentes quadrados, língua vermelha enorme
  // pendurada, braços finos com algemas pretas duplas e mãos gigantes
  // de dedos longos enfaixados (Reference Book/carta BT3-063/anime).
  // O parceiro Chuumon não entra: é outro Digimon.
  const size = 0.038
  const gold = '#F5B301'
  const light = '#FFCE2E'
  const pale = '#FFE873'
  const shade = '#D98E04'
  const deep = '#B96F06'
  const mouthDark = '#5C0A14'
  const gum = '#A31621'
  const tongue = '#E01E37'
  const tongueDark = '#B30F2B'
  const tongueLight = '#FF7A8A'
  const tooth = '#FFFFFF'
  const eyeWhite = '#FFFDF4'
  const iris = '#D21F2E'
  const pupil = '#1A0508'
  const cuff = '#1C1C22'
  const metal = '#C9CDD4'
  const bandage = '#E8E4DA'
  const bandageShade = '#B9B2A4'

  const mound = new VoxelGrid()
  // Monte empilhado: base larga, bochechas, testa e a ponta em espiral
  // subindo e inclinando para o lado, como uma chama.
  ellipsoid(mound, [0, 6.5, -0.5], [17.5, 6.5, 14.5], gold)
  ellipsoid(mound, [0, 13, -1], [15.5, 8.5, 13], gold)
  ellipsoid(mound, [0, 20, -0.5], [13, 8, 11], gold)
  ellipsoid(mound, [0, 26.5, -1], [10.5, 7, 9.5], light)
  ellipsoid(mound, [0, 23, 5], [9.5, 6.5, 6.5], light)
  ellipsoid(mound, [0, 29, 3], [8, 5.5, 6], light)
  ellipsoid(mound, [0.5, 33, -1], [7.4, 5, 6.8], light)
  ellipsoid(mound, [2.2, 37.5, -1.5], [5.8, 4.8, 5.4], light)
  ellipsoid(mound, [4.2, 41.5, -2], [4.2, 4.2, 4], pale)
  ellipsoid(mound, [5.6, 45, -2.2], [2.9, 3.6, 3], pale)
  ellipsoid(mound, [6.4, 48.2, -2.4], [1.9, 2.8, 2.1], pale)
  voxelLine(mound, [6.6, 49.8, -2.5], [5.6, 52.4, -2.9], pale, 0.85)
  // Sombra da base e brilho dourado na testa/bochecha.
  ellipsoid(mound, [0, 1.6, -0.5], [17, 1.8, 14], shade)
  ellipsoid(mound, [-4.5, 28.5, 6.5], [3.5, 2.6, 2], pale)
  ellipsoid(mound, [-9, 15, 8.5], [3, 4, 2.4], light)
  // Sulcos da espiral enrolando o monte em três voltas inclinadas.
  for (const [cy, rx, rz] of [[10.5, 17, 14.2], [18.5, 14.4, 12.2], [26, 11.2, 10]] as const) {
    let prev: [number, number, number] | null = null
    for (let i = 0; i <= 40; i++) {
      const a = i / 40 * Math.PI * 2
      const point: [number, number, number] = [
        Math.cos(a) * rx, cy + Math.sin(a) * 1.6, -0.7 + Math.sin(a) * rz,
      ]
      if (prev) voxelLine(mound, prev, point, shade, 1.0)
      prev = point
    }
  }

  // Bocão escancarado escavado na frente: interior vermelho escuro,
  // gengiva e fileira de dentes quadrados grandes em cima.
  for (let x = -13; x <= 13; x++) {
    for (let y = 11; y <= 23; y++) {
      if ((x / 12.5) ** 2 + ((y - 17) / 5.4) ** 2 > 1) continue
      for (let z = 4; z <= 16; z++) mound.clear(x, y, z)
    }
  }
  ellipsoid(mound, [0, 17, 3], [11.5, 4.6, 3], mouthDark)
  ellipsoid(mound, [0, 20.6, 5], [11, 1.9, 3], gum)
  ellipsoid(mound, [0, 13.4, 5], [10.5, 1.7, 3], gum)
  for (let i = -3; i <= 3; i++) {
    const cx = Math.round(i * 2.9)
    const arc = (cx / 12.5) ** 2
    const z = Math.round(10.6 - arc * 3.6)
    const bottom = 18.7 + arc * 1.6
    mound.box(cx - 1, bottom, z - 1, cx, 21.9 - arc * 1.2, z + 1, tooth)
  }

  // Olhos ovais enormes nas laterais da testa: branco, íris vermelha
  // pequena, pupila negra e pálpebra dourada por cima.
  for (const side of [-1, 1]) {
    ellipsoid(mound, [side * 6.8, 26, 8.2], [3.4, 4.8, 2.6], eyeWhite)
    ellipsoid(mound, [side * 6.8, 25.7, 10.9], [1.15, 1.55, 0.8], iris)
    ellipsoid(mound, [side * 6.8, 25.7, 11.6], [0.5, 0.8, 0.5], pupil)
    mound.set(side * 6.2, 26.6, 11.9, '#FFFFFF')
    ellipsoid(mound, [side * 6.8, 30.4, 7.6], [3.5, 1.4, 2.2], gold)
  }

  // Mandíbula: dentes quadrados de baixo e a língua vermelha enorme
  // pendurada para fora, com sulco central e ponta afunilando.
  const jaw = new VoxelGrid()
  for (let i = -3; i <= 3; i++) {
    const cx = Math.round(i * 3.1)
    if (i === 0) continue
    const arc = (cx / 11) ** 2
    const z = Math.round(3.4 - arc * 2.6)
    jaw.box(cx - 1, 0.2 + arc, z - 1, cx, 2.9 - arc * 0.8, z + 1, tooth)
  }
  ellipsoid(jaw, [0, 1.2, 2], [4.6, 1.9, 3.2], tongueDark)
  const tonguePath: Array<[number, number, number, number]> = [
    [0, 0.4, 3.4, 3.7], [0.4, -1.8, 4.8, 3.6], [0.8, -4.2, 5.6, 3.3],
    [1.1, -6.6, 5.9, 2.9], [1.3, -8.8, 5.8, 2.4], [1.4, -10.6, 5.5, 1.8],
  ]
  for (const [x, y, z, r] of tonguePath) {
    ellipsoid(jaw, [x, y, z], [r, 2.3, 2.1], tongue)
  }
  ellipsoid(jaw, [-1.9, -3.6, 7.2], [1.3, 2.8, 0.9], tongueLight)
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    jaw.set(0.2 + t * 1.2, -0.4 - t * 9.6, 6.4 - t * 0.6, tongueDark)
  }

  // Braço fino dobrado para cima com algemas pretas duplas no pulso e
  // mão gigante de dedos longos enfaixados terminando em garra dourada.
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    voxelLine(grid, [0, 0, 0], [side * 7, 6, -1], gold, 1.8)
    voxelLine(grid, [side * 7, 6, -1], [side * 10, -2.5, 1], light, 1.6)
    ellipsoid(grid, [side * 9.2, 1.2, 0.5], [2.7, 1.9, 2.7], cuff)
    ellipsoid(grid, [side * 10, -2.2, 1], [2.8, 1.9, 2.8], cuff)
    grid.box(side * 9.2 - 0.6, 0.7, 3.1, side * 9.2 + 0.6, 1.7, 3.5, metal)
    grid.box(side * 10 - 0.6, -2.7, 3.7, side * 10 + 0.6, -1.7, 4.1, metal)
    // Palma larga e quatro dedos longos abrindo para baixo.
    ellipsoid(grid, [side * 10.5, -6.5, 2], [4.8, 4.4, 2.7], gold)
    ellipsoid(grid, [side * 10.5, -5.4, 3.4], [3.8, 3.2, 1.6], light)
    for (let i = 0; i < 4; i++) {
      const spread = -4.2 + i * 2.8
      const start: [number, number, number] = [side * 10.5 + spread * 0.82, -9.4, 2.4]
      const length = 10.5 - Math.abs(i - 1.5) * 1.5
      const tip: [number, number, number] = [
        side * 10.5 + spread * 1.55, -9.4 - length, 3.2,
      ]
      for (let s = 0; s <= 12; s++) {
        const t = s / 12
        const x = start[0] + (tip[0] - start[0]) * t
        const y = start[1] + (tip[1] - start[1]) * t
        const z = start[2] + (tip[2] - start[2]) * t
        const color = t > 0.88 ? deep
          : t < 0.16 ? gold
          : Math.floor(t * 6) % 2 ? bandage : bandageShade
        ellipsoid(grid, [x, y, z], [1.2 - t * 0.45, 1.2 - t * 0.45, 1.05 - t * 0.35], color)
      }
    }
    // Polegar curto do lado de dentro, também enfaixado.
    voxelLine(grid, [side * 6.4, -6.8, 2.6], [side * 3.8, -10.5, 3.4], bandage, 1.15)
    voxelLine(grid, [side * 3.8, -10.5, 3.4], [side * 2.8, -13, 3.8], deep, 0.8)
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const torso = named(add(body, [0, 0, 0], mound), 'spiral-body')
      const head = add(torso, [0, 17, 4], new VoxelGrid())
      const jawGroup = add(head, [0, -4, 4], jaw)
      return {
        torso,
        head,
        jaw: jawGroup,
        arms: [add(torso, [13, 24, 0], arm(1)), add(torso, [-13, 24, 0], arm(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 2, 9],
      chest: [0, 20, 14],
      grip: [0, 12, 15],
      special: createVoxelBipedProjectile({
        // Cocô rosa do ataque Poop: montinho em espiral com ponta.
        grid: (() => {
          const grid = new VoxelGrid()
          ellipsoid(grid, [0, -2.5, 0], [4.6, 3, 4.6], '#F27FB4')
          ellipsoid(grid, [0, 1.2, 0], [3.5, 2.7, 3.5], '#FF9CC6')
          ellipsoid(grid, [0.8, 4.4, 0], [2.3, 2.3, 2.3], '#F27FB4')
          ellipsoid(grid, [1.7, 7, 0], [1.2, 1.9, 1.2], '#FFB9D6')
          ellipsoid(grid, [-1.8, 0.4, 3], [1.5, 1.2, 1], '#FFD3E8')
          return grid
        })(),
        size,
        colors: ['#FFD3E8', '#F27FB4', '#B04A7E'],
        joint: 'hand',
        origins: [[0, -0.3, 0.42]],
        range: 0.9,
        spin: 6,
      }),
    }
  )
}

export function createWizardmonVoxelRig() {
  // Grade fina (voxel 0,038): mago do Reference Book/settei do Adventure —
  // chapéu pontudo azul-roxo de aba larga com caveira dourada, máscara
  // roxa cobrindo a boca, cabelo loiro e orelhas pontudas, manto azul
  // escuro rasgado com runas claras, macacão amarelo de zíper com faixas
  // vermelhas, luvas e botas marrons com fivela de lua crescente e o
  // cajado com o sol dourado de centro negro.
  const size = 0.038
  const hat = '#4A4FA8'
  const hatLight = '#666BC4'
  const hatDark = '#2E3168'
  const cape = '#2B2F63'
  const capeLight = '#454B8F'
  const rune = '#C9CFF2'
  const mask = '#5650A8'
  const maskDark = '#38336E'
  const skin = '#E8D9C4'
  const hair = '#E3B34E'
  const hairDark = '#B9852F'
  const suit = '#F2C94C'
  const suitLight = '#F8DE8A'
  const suitShade = '#D9A62E'
  const red = '#D63A2E'
  const redDark = '#A92828'
  const brown = '#8A5A2B'
  const brownDark = '#5F3B1A'
  const gold = '#E8B33C'
  const goldLight = '#FFD873'
  const bone = '#F2E3B8'
  const dark = '#1E1B33'
  const zipper = '#8E97A8'

  // Tronco: macacão amarelo bojudo, peito vermelho em V, zíper central,
  // faixa vermelha na cintura, remendos e costuras.
  const torsoGrid = new VoxelGrid()
  ellipsoid(torsoGrid, [0, 4, 0], [8.6, 7.5, 6.2], suit)
  ellipsoid(torsoGrid, [0, 11, 0], [8.2, 6.5, 6], suit)
  ellipsoid(torsoGrid, [0, 15.5, 0.5], [7, 3.4, 5.2], suitLight)
  ellipsoid(torsoGrid, [0, 0, 0], [8.8, 3.6, 6.4], suitShade)
  // Peito vermelho com abertura em V e zíper cinza descendo.
  ellipsoid(torsoGrid, [0, 13.5, 4.2], [5.6, 4.6, 2.6], red)
  ellipsoid(torsoGrid, [0, 16.5, 3.6], [4.2, 2.2, 2.4], redDark)
  for (let y = -1; y <= 15; y++) {
    const z = y > 10 ? 6.4 : 6.1
    torsoGrid.set(0, y, z, zipper)
    if (y % 2 === 0) torsoGrid.set(0, y, z + 0.6, '#5E6778')
  }
  torsoGrid.box(-1, 9, 6.4, 1, 10, 7, zipper) // cursor do zíper
  // Faixa vermelha na cintura e remendos costurados.
  ellipsoid(torsoGrid, [0, 1.8, 0], [9, 1.7, 6.6], red)
  ellipsoid(torsoGrid, [0, 1.8, 5.2], [6.5, 1.5, 1.8], redDark)
  torsoGrid.box(-6.5, 5, 5, -3.5, 8, 6.2, suitShade)
  torsoGrid.box(3.5, 6.5, 5.2, 6, 8.5, 6.2, red)
  for (const [x, y] of [[-6, 8.6], [-4.5, 8.6], [-6, 4.6], [4, 9.1], [5.5, 9.1]] as const) {
    torsoGrid.set(x, y, 6.4, dark)
  }
  // Chavezinha pendurada na cintura, como no settei.
  voxelLine(torsoGrid, [7.5, 1, 4], [8.5, -2.5, 4.5], zipper, 0.55)
  voxelRing(torsoGrid, [8.8, -4, 4.8], [1.5, 1.7], gold)
  const torso = torsoGrid

  // Manto: folha curva atrás do corpo, abrindo para baixo, barra rasgada
  // e runas claras bordadas nas costas e nas bordas da frente.
  const capeGrid = new VoxelGrid()
  for (let y = 16; y >= -17; y--) {
    const drop = 16 - y
    const half = 8.5 + drop * 0.24
    for (let x = -16; x <= 16; x++) {
      if (Math.abs(x) > half) continue
      // Barra rasgada em pontas irregulares.
      if (y < -12 && (Math.abs(x) * 7 + drop * 3) % 5 === 0) continue
      if (y < -15 && Math.abs(x) % 4 === 1) continue
      const wrap = (Math.abs(x) / half) ** 2 * 7.5
      const z = -5.6 - drop * 0.1 + wrap
      const edge = Math.abs(x) > half - 1.6
      capeGrid.set(x, y, z, edge ? capeLight : cape)
      capeGrid.set(x, y, z - 1.1, cape)
    }
  }
  // Runas bordadas: glifos claros espalhados pelas costas do manto.
  const glyphs: Array<[number, number]> = [
    [-9, 10], [-4, 6], [5, 11], [10, 5], [-11, 0], [0, 1], [8, -3],
    [-6, -6], [3, -8], [11, -9], [-12, -11], [-1, -13], [7, -14],
  ]
  for (const [gx, gy] of glyphs) {
    const drop = 16 - gy
    const half = 8.5 + drop * 0.24
    const wrap = (Math.abs(gx) / half) ** 2 * 7.5
    const z = -5.6 - drop * 0.1 + wrap - 2.2
    capeGrid.set(gx, gy, z, rune).set(gx, gy + 1.4, z, rune)
    if ((gx + gy) % 3 === 0) {
      capeGrid.set(gx - 1.2, gy + 1.4, z, rune).set(gx + 1.2, gy, z, rune)
    } else if ((gx + gy) % 3 === 1) {
      capeGrid.set(gx - 1.2, gy + 0.7, z, rune).set(gx + 1.2, gy + 0.7, z, rune)
    } else {
      capeGrid.set(gx + 1.2, gy + 1.4, z, rune).set(gx - 1.2, gy, z, rune)
      capeGrid.set(gx, gy + 0.7, z, rune)
    }
  }
  // Gola alta do manto em volta do pescoço.
  ellipsoid(capeGrid, [0, 17.5, -2.5], [8.4, 3.2, 5.6], cape)
  ellipsoid(capeGrid, [0, 18.6, -3], [7.6, 2.2, 4.8], capeLight)

  // Cabeça: rosto pálido, olhos verdes, cabelo loiro longo, orelhas
  // pontudas e a máscara roxa cobrindo nariz e boca.
  const headGrid = new VoxelGrid()
  ellipsoid(headGrid, [0, 3.5, 0], [6.2, 5.6, 5.4], skin)
  ellipsoid(headGrid, [0, 0.5, 1.5], [5.2, 3.4, 4.4], skin)
  // Cabelo loiro: franja sob a aba, laterais longas e rabo atrás.
  ellipsoid(headGrid, [0, 7.6, 1.8], [6, 2.4, 4.6], hair)
  for (const side of [-1, 1]) {
    ellipsoid(headGrid, [side * 5.9, 1.5, -0.5], [2.1, 6.5, 3.4], hair)
    ellipsoid(headGrid, [side * 6.3, -3.5, -1], [1.7, 3.6, 2.6], hairDark)
    voxelLine(headGrid, [side * 3.4, 8.4, 4.6], [side * 4.6, 5.6, 5.2], hair, 1.05)
    voxelLine(headGrid, [side * 1.2, 8.8, 5], [side * 1.8, 6, 5.6], hair, 1)
    // Orelha pontuda saindo de lado sob a aba.
    voxelLine(headGrid, [side * 5.6, 4.6, 0], [side * 10.6, 6.4, -0.6], skin, 1.25)
    voxelLine(headGrid, [side * 7.4, 5.2, 0.7], [side * 10.2, 6.3, 0.2], '#D9A08A', 0.65)
    // Olho verde sob sobrancelha angular.
    headGrid.box(side * 1.8, 5.2, 5.2, side * 4.4, 6.4, 6, dark)
    ellipsoid(headGrid, [side * 3.1, 5.7, 5.9], [1.15, 0.95, 0.7], '#2E9E5B')
    headGrid.set(side * 3.1, 5.7, 6.7, dark).set(side * 2.7, 6.2, 6.7, '#FFFFFF')
    voxelLine(headGrid, [side * 1.4, 7.3, 5.4], [side * 4.8, 6.7, 5.2], hairDark, 0.7)
  }
  voxelLine(headGrid, [0, -1, -5.4], [0.8, -8.5, -6.4], hair, 1.7)
  voxelLine(headGrid, [0.8, -8.5, -6.4], [1.2, -11, -6.8], hairDark, 1.1)
  // Máscara roxa: cobre a metade inferior do rosto e cai em ponta.
  ellipsoid(headGrid, [0, 1.6, 3.4], [5.7, 3.5, 3.4], mask)
  ellipsoid(headGrid, [0, -1.6, 3.2], [4.2, 2.8, 2.8], mask)
  voxelLine(headGrid, [0, -2.5, 4.2], [0, -5.6, 3.4], mask, 1.35)
  for (const side of [-1, 1]) {
    voxelLine(headGrid, [side * 4.8, 3.4, 3.4], [side * 6.2, 0.5, 1.5], maskDark, 1.1)
    headGrid.set(side * 2.2, 0.4, 6.6, maskDark).set(side * 3.6, 2.2, 6.2, maskDark)
  }
  headGrid.set(0, 3.6, 6.8, maskDark) // dobra sobre o nariz

  // Chapéu: aba larga ondulada e cone alto inclinando para trás,
  // com faixa vermelha e a caveira dourada na frente.
  const hatGrid = new VoxelGrid()
  ellipsoid(hatGrid, [0, 8.2, -0.4], [13.2, 1.7, 11.4], hatDark)
  ellipsoid(hatGrid, [0, 9.2, -0.4], [13.6, 1.8, 11.8], hat)
  ellipsoid(hatGrid, [-4, 10.2, 3.5], [6.5, 1.1, 4.5], hatLight)
  for (let i = 0; i <= 13; i++) {
    const t = i / 13
    const r = 7.4 * (1 - t * 0.88) + 0.4
    ellipsoid(
      hatGrid,
      [Math.sin(t * 1.5) * 2.2, 10 + i * 1.08, -0.6 - t * t * 5.2],
      [r, 1.5, r * 0.92],
      i === 1 ? red : i % 4 === 3 ? hatLight : hat
    )
  }
  voxelLine(hatGrid, [2, 24.2, -5.4], [3.4, 26.2, -7.6], hat, 0.95)
  hatGrid.set(3.6, 26.8, -8, hatLight)
  // Caveira dourada pregada na frente do cone.
  const skullGrid = new VoxelGrid()
  ellipsoid(skullGrid, [0, 1.8, 0], [3.3, 3.6, 1.7], bone)
  ellipsoid(skullGrid, [0, -1.8, 0.2], [2.3, 1.9, 1.5], bone)
  ellipsoid(skullGrid, [0, 3.6, 0.8], [2.4, 1.5, 1.2], '#FFF3D0')
  for (const side of [-1, 1]) {
    ellipsoid(skullGrid, [side * 1.5, 1.9, 1.6], [1.05, 1.35, 0.7], dark)
    skullGrid.set(side * 1.5, 1.7, 2.3, red)
    skullGrid.set(side * 2.9, 0.2, 1.2, gold)
  }
  skullGrid.set(0, 0.3, 2, dark)
  for (let x = -1.6; x <= 1.6; x += 1.05) {
    skullGrid.set(x, -2.2, 1.7, dark).set(x, -3.3, 1.5, bone)
  }

  // Cajado: haste de madeira e o sol dourado de raios pontudos
  // com o centro negro, como no settei.
  const staffGrid = new VoxelGrid()
  voxelLine(staffGrid, [0, -19.2, 0], [0, 11, 0], brownDark, 1.05)
  voxelLine(staffGrid, [0.9, -18.4, 0.6], [0.9, 10, 0.6], brown, 0.55)
  ellipsoid(staffGrid, [0, 15.5, 0], [4.6, 4.6, 1.7], gold)
  ellipsoid(staffGrid, [0, 15.5, 1.2], [3.7, 3.7, 1.2], goldLight)
  ellipsoid(staffGrid, [0, 15.5, 2], [2.1, 2.1, 1], dark)
  ellipsoid(staffGrid, [0, 15.5, -1.6], [3.4, 3.4, 1], gold)
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.39
    const len = i % 2 ? 6.4 : 8.2
    voxelLine(
      staffGrid,
      [Math.cos(a) * 3.6, 15.5 + Math.sin(a) * 3.6, 0],
      [Math.cos(a) * len, 15.5 + Math.sin(a) * len, 0],
      i % 2 ? gold : '#F59E2E',
      1.05
    )
  }

  // Braço do cajado: manga amarela descendo, luva marrom agarrando a haste.
  const staffArm = new VoxelGrid()
  voxelLine(staffArm, [0, 1, 0], [3.4, -6.5, 1], suit, 3.1)
  voxelLine(staffArm, [3.4, -6.5, 1], [4.4, -12.5, 2], suitLight, 2.7)
  ellipsoid(staffArm, [4.1, -10.6, 1.8], [2.9, 1.6, 2.9], red)
  ellipsoid(staffArm, [4.6, -14.6, 2.4], [3, 3.2, 3], brown)
  for (let i = 0; i < 4; i++) {
    voxelLine(staffArm, [3.2 + i * 0.9, -16.4, 4.6], [3.4 + i * 0.9, -13.6, 5.2], brownDark, 0.75)
  }
  // Braço livre levantado, palma aberta conjurando.
  const freeArm = new VoxelGrid()
  voxelLine(freeArm, [0, 1, 0], [-4.6, -4.5, 1.4], suit, 3.1)
  voxelLine(freeArm, [-4.6, -4.5, 1.4], [-6.4, 3.5, 3], suitLight, 2.6)
  ellipsoid(freeArm, [-5.9, 1.6, 2.6], [2.8, 1.5, 2.8], red)
  ellipsoid(freeArm, [-6.8, 6.4, 3.6], [2.9, 3.1, 2.2], brown)
  for (let i = 0; i < 4; i++) {
    const spread = -2.4 + i * 1.6
    voxelLine(
      freeArm,
      [-6.8 + spread * 0.7, 8.8, 4.2],
      [-6.8 + spread * 1.25, 12.6 - Math.abs(i - 1.5) * 0.8, 4.8],
      brown,
      0.8
    )
  }
  voxelLine(freeArm, [-4.2, 5.4, 4.4], [-2.4, 7.6, 5.2], brown, 0.85)

  // Perna: calça amarela folgada com faixas vermelhas, remendo e a
  // bota marrom grande de bico levantado e fivela de lua crescente.
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -4, 0], [4.6, 6, 4.2], suit)
    ellipsoid(grid, [0, -11, 0.4], [4.1, 5.4, 3.9], suitLight)
    if (side > 0) {
      for (const y of [-8.5, -11.5, -14.5]) {
        ellipsoid(grid, [0, y, 0.4], [4.35, 1.35, 4.15], red)
      }
    } else {
      ellipsoid(grid, [0, -13.5, 0.4], [4.35, 1.5, 4.15], red)
      grid.box(-3.4, -6.5, 3.4, -0.6, -3.8, 4.4, redDark)
      grid.set(-2, -3.2, 4.6, dark).set(-0.4, -7.1, 4.6, dark)
    }
    // Zíper lateral da calça.
    for (let y = -3; y >= -13; y -= 1.6) grid.set(side * 4.3, y, 1.8, zipper)
    // Bota marrom: cano dobrado, pé grande e bico curvando para cima.
    ellipsoid(grid, [0, -16.8, 0.4], [4.3, 2.2, 4.1], brownDark)
    ellipsoid(grid, [0, -19, 1.6], [4.2, 2.6, 5.6], brown)
    ellipsoid(grid, [0, -19.6, 6.4], [3.6, 2.1, 2.8], brown)
    voxelLine(grid, [0, -19.4, 8.4], [0, -17.2, 9.8], brownDark, 1.7)
    ellipsoid(grid, [0, -20.9, 2.4], [4.4, 1.1, 6.4], brownDark)
    // Fivela de lua crescente dourada na frente da bota.
    for (let i = 0; i <= 10; i++) {
      const a = -2.2 + i / 10 * 4.4
      grid.set(Math.cos(a) * 2.1, -17.8 + Math.sin(a) * 2.1, 7.3, goldLight)
    }
    grid.set(0, -17.8, 7.5, gold)
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 21, 0], torso)
      named(add(t, [0, 0, 0], capeGrid), 'embroidered-cape')
      // Broche de caveirinha prendendo o manto no pescoço.
      const clasp = new VoxelGrid()
      ellipsoid(clasp, [0, 0, 0], [1.9, 2.1, 1.1], bone)
      clasp.set(-0.8, 0.3, 1.1, dark).set(0.8, 0.3, 1.1, dark).set(0, -0.9, 1.1, dark)
      add(t, [0, 17.6, 5.4], clasp)
      const h = add(t, [0, 17.5, 0.4], headGrid)
      named(add(h, [0, 0, 0], hatGrid), 'pointed-hat')
      named(add(h, [0, 12.6, 6.2], skullGrid), 'skull-badge')
      const armStaff = add(t, [8.6, 14.5, 0.6], staffArm)
      named(add(armStaff, [4.6, -14.6, 2.4], staffGrid), 'sun-staff')
      const jaw = add(h, [0, -1, 2.8], new VoxelGrid()
        .box(-2.6, -2.2, 0, 2.6, -0.2, 2.2, mask))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [armStaff, add(t, [-8.6, 14.5, 0.6], freeArm)],
        legs: [add(body, [4.9, 22, 0], leg(1)), add(body, [-4.9, 22, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 0, 11],
      chest: [0, 32, 11],
      grip: [0, 10, 15],
      special: createVoxelBipedProjectile({
        // Esfera de fogo do Magical Game: núcleo claro e coroa de chamas.
        grid: (() => {
          const grid = new VoxelGrid()
          ellipsoid(grid, [0, 0, 0], [4.8, 4.8, 4.8], '#F2762E')
          ellipsoid(grid, [0, 0, 1.6], [3.6, 3.6, 3.4], '#FFB13C')
          ellipsoid(grid, [0, 0.4, 3.4], [2.2, 2.2, 2], '#FFE873')
          for (let i = 0; i < 8; i++) {
            const a = i / 8 * Math.PI * 2
            voxelLine(
              grid,
              [Math.cos(a) * 4, Math.sin(a) * 4, -0.6],
              [Math.cos(a) * 6.8, Math.sin(a) * 6.8, -2.4],
              i % 2 ? '#E85D1F' : '#F59E2E',
              1.15
            )
          }
          return grid
        })(),
        size,
        colors: ['#FFE873', '#FFB13C', '#E85D1F'],
        joint: 'hand',
        origins: [[0, -0.55, 0.45]],
        range: 0.95,
        spin: 5,
      }),
    }
  )
}

export function createGotsumonVoxelRig() {
  const size = 0.038
  const rock = '#8B929E'
  const rockLight = '#B9BEC6'
  const rockMid = '#767E8B'
  const rockDark = '#565E6B'
  const crack = '#2E333D'
  const black = '#14161C'
  const yellow = '#F5C518'

  // Pedra segmentada: elipsoide com faceta clara e rachadura escura.
  const stone = (
    grid: VoxelGrid,
    center: [number, number, number],
    radii: [number, number, number],
    color = rock
  ) => {
    ellipsoid(grid, center, radii, color)
    ellipsoid(
      grid,
      [center[0] - radii[0] * 0.28, center[1] + radii[1] * 0.34, center[2] + radii[2] * 0.55],
      [radii[0] * 0.42, radii[1] * 0.38, radii[2] * 0.42],
      rockLight
    )
    if (radii[0] > 3.2) {
      voxelLine(
        grid,
        [center[0] + radii[0] * 0.5, center[1] + radii[1] * 0.55, center[2] + radii[2] * 0.85],
        [center[0] + radii[0] * 0.22, center[1] - radii[1] * 0.3, center[2] + radii[2] * 0.95],
        crack,
        0.3
      )
    }
    return grid
  }

  // Tronco pequeno de placas de pedra empilhadas.
  const torsoGrid = new VoxelGrid()
  stone(torsoGrid, [0, 2, 0], [6.4, 3.6, 5], rockMid)
  stone(torsoGrid, [-3.4, 6.4, 0.6], [4.4, 3.8, 4.4], rock)
  stone(torsoGrid, [3.6, 6.2, 0.4], [4.2, 3.7, 4.3], rockMid)
  stone(torsoGrid, [0, 6.8, 2.6], [4.6, 3.9, 3.4], rockLight)
  stone(torsoGrid, [-3.2, 10.6, 0.4], [4.5, 3.6, 4.4], rockLight)
  stone(torsoGrid, [3.4, 10.8, 0.2], [4.4, 3.6, 4.3], rock)
  stone(torsoGrid, [0, 11.4, 2.4], [4.2, 3.4, 3.2], rock)
  stone(torsoGrid, [0, 8.6, -3.6], [5.6, 5.4, 3], rockMid)
  stone(torsoGrid, [0, 10.5, -6], [4.4, 3.4, 2], rock)
  stone(torsoGrid, [0, 14.2, -0.6], [5.8, 2.8, 4.6], rockMid)
  // Rachaduras verticais separando as placas do peito.
  voxelLine(torsoGrid, [0, 13.6, 5.6], [0.6, 5.2, 6], crack, 0.5)
  voxelLine(torsoGrid, [-6.4, 10, 4.2], [-5.6, 4.6, 4.8], crack, 0.45)
  voxelLine(torsoGrid, [6.6, 10.2, 4], [5.8, 4.8, 4.6], crack, 0.45)

  // Cabeça grande de pedra: crânio facetado, orelhas pontudas,
  // olhos amarelos enormes e bocão preto serrilhado.
  const headGrid = new VoxelGrid()
  stone(headGrid, [0, 5.4, -0.6], [9.6, 7.6, 7.6], rock)
  stone(headGrid, [-5.2, 9.6, 1.4], [5.6, 4.6, 5.6], rockLight)
  stone(headGrid, [5.4, 9.4, 1.2], [5.4, 4.5, 5.5], rock)
  stone(headGrid, [0, 12.2, 0.4], [6.4, 3.6, 6], rockLight)
  stone(headGrid, [-7.6, 3.4, 1.8], [4, 4.6, 4.8], rockMid)
  stone(headGrid, [7.6, 3.4, 1.8], [4, 4.6, 4.8], rockMid)
  stone(headGrid, [0, 0.6, 1.6], [7.6, 3.4, 3.8], rock)
  stone(headGrid, [0, 6.4, -5.4], [8.2, 6.4, 3.6], rockMid)
  stone(headGrid, [-4, 9, -7.4], [4.4, 3.8, 2.2], rock)
  stone(headGrid, [4.2, 5, -7.6], [4.2, 3.6, 2.2], rockLight)
  // Placas da testa com rachaduras em V.
  voxelLine(headGrid, [0, 14.6, 5.4], [-4.6, 10.8, 7], crack, 0.5)
  voxelLine(headGrid, [0, 14.6, 5.4], [4.6, 10.8, 7], crack, 0.5)
  voxelLine(headGrid, [0, 14.8, 5.2], [0, 11.4, 7.2], crack, 0.45)
  for (const side of [-1, 1]) {
    // Orelha pontuda de pedra subindo e inclinando para fora.
    stone(headGrid, [side * 8, 11.8, -0.4], [3.6, 3.4, 3.4], rockMid)
    stone(headGrid, [side * 9.2, 14.6, -0.6], [2.6, 3, 2.6], rock)
    stone(headGrid, [side * 10.1, 17.2, -0.8], [1.7, 2.4, 1.8], rockLight)
    headGrid.set(side * 10.6, 19.4, -0.8, rockLight)
    voxelLine(headGrid, [side * 8.8, 12.6, 2.4], [side * 10, 16.8, 0.9], crack, 0.35)
    // Olho enorme: órbita negra, íris amarela, pupila e brilho.
    ellipsoid(headGrid, [side * 4.3, 7.6, 6.2], [3.3, 3.5, 2.2], black)
    ellipsoid(headGrid, [side * 4.3, 7.4, 7.6], [2.5, 2.8, 1.5], yellow)
    ellipsoid(headGrid, [side * 4.3, 7.2, 8.8], [1.25, 1.5, 0.9], black)
    headGrid.set(side * 3.5, 8.7, 9.5, '#FFFFFF').set(side * 5.2, 6, 9.4, '#FFFFFF')
    // Sobrancelha de pedra sobre o olho.
    voxelLine(headGrid, [side * 1.4, 11.2, 7], [side * 7.2, 10.4, 6.4], rockDark, 1.15)
  }
  // Bocão preto largo e serrilhado, como no settei.
  headGrid.box(-6.8, -1.2, 7, 6.8, 3.4, 9, black)
  ellipsoid(headGrid, [0, 1.1, 7.4], [7.6, 2.5, 1.9], black)
  for (const x of [-5.4, -2.7, 0, 2.7, 5.4]) {
    // Dentes de pedra descendo do lábio superior.
    headGrid.box(x - 0.65, 2.4, 8.8, x + 0.65, 3.8, 9.5, rockLight)
    headGrid.set(x, 1.7, 9.4, rockLight)
  }
  for (const x of [-4, -1.35, 1.35, 4]) {
    // Dentes subindo do lábio inferior.
    headGrid.box(x - 0.6, -2.2, 8.8, x + 0.6, -0.9, 9.5, rock)
    headGrid.set(x, -0.2, 9.4, rock)
  }
  voxelLine(headGrid, [-7.4, 2.8, 6.8], [-8.6, 1.2, 5.6], crack, 0.55)
  voxelLine(headGrid, [7.4, 2.8, 6.8], [8.6, 1.2, 5.6], crack, 0.55)

  // Braço longo de pedras segmentadas com punho gigante.
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    stone(grid, [0, 0, 0], [4.3, 4, 4.1], rockMid)
    stone(grid, [side * 1.6, -5.2, 0.4], [3.5, 3.9, 3.5], rock)
    stone(grid, [side * 2.6, -10, 0.8], [3.1, 3.6, 3.2], rockLight)
    stone(grid, [side * 3.2, -14.4, 1.2], [3.4, 3.7, 3.5], rock)
    // Punho enorme de pedra com dedos segmentados.
    stone(grid, [side * 3.6, -19.4, 1.8], [4.9, 4.6, 4.7], rockMid)
    stone(grid, [side * 1.4, -22.6, 3.4], [2.5, 2.7, 2.7], rock)
    stone(grid, [side * 5.2, -22.8, 3.2], [2.6, 2.8, 2.7], rockLight)
    stone(grid, [side * 3.4, -23.4, 5.2], [2.7, 2.5, 2.4], rock)
    voxelLine(grid, [side * 3.4, -17.4, 6.2], [side * 3.4, -23.8, 6.6], crack, 0.5)
    voxelLine(grid, [side * 0.4, -20.4, 6], [side * 6.8, -20.8, 5.8], crack, 0.45)
    return grid
  }

  // Perna curta e grossa com pé grande de dedos de pedra.
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    stone(grid, [0, -3.4, 0], [4.1, 4.2, 4], rockMid)
    stone(grid, [side * 0.4, -8, 0.4], [3.7, 3.9, 3.7], rock)
    stone(grid, [side * 0.6, -11.8, 2.2], [4.4, 2.9, 5.2], rockDark)
    stone(grid, [side * 0.6, -12.4, 6.2], [4.2, 2.5, 3.4], rockMid)
    for (const dx of [-2.7, 0, 2.7]) {
      stone(grid, [side * 0.6 + dx, -13, 9.2], [1.55, 1.7, 2], rockLight)
    }
    voxelLine(grid, [side * 0.6 - 1.4, -11.6, 9.8], [side * 0.6 - 1.4, -14.2, 10.2], crack, 0.42)
    voxelLine(grid, [side * 0.6 + 1.4, -11.6, 9.8], [side * 0.6 + 1.4, -14.2, 10.2], crack, 0.42)
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 13.5, 0], torsoGrid)
      const h = named(add(t, [0, 13.2, 0.4], headGrid), 'stone-cranium')
      const jaw = add(h, [0, -4.8, 1.2], new VoxelGrid()
        .box(-5.2, -1.6, 0, 5.2, -0.2, 4.4, rockMid))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [8.8, 11.6, 0.2], arm(1)), add(t, [-8.8, 11.6, 0.2], arm(-1))],
        legs: [add(body, [4.4, 14.6, 0], leg(1)), add(body, [-4.4, 14.6, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 0, 10],
      chest: [0, 24, 10],
      grip: [0, 8, 13],
      special: createVoxelBipedProjectile({
        // Rocha do Rock Fist: pedra cinzenta facetada com rachaduras.
        grid: (() => {
          const grid = new VoxelGrid()
          stone(grid, [0, 0, 0], [5, 4.7, 4.8], rockMid)
          stone(grid, [-2.4, 2.6, 1.6], [3, 2.8, 3], rockLight)
          stone(grid, [2.8, -2.2, 1.8], [2.8, 2.6, 2.8], rock)
          voxelLine(grid, [-3.6, 3.4, 4.2], [1.4, -3.8, 4.8], crack, 0.55)
          voxelLine(grid, [4.2, 2.8, 3.8], [0.6, -1.2, 5.2], crack, 0.5)
          return grid
        })(),
        size,
        colors: ['#B9BEC6', '#8B929E', '#565E6B'],
        joint: 'hand',
        origins: [[0, -0.55, 0.45]],
        range: 0.92,
        spin: 5,
      }),
    }
  )
}

export function createGazimonVoxelRig() {
  const size = 0.038
  const fur = '#9B98BC'
  const furLight = '#C6C3E0'
  const furPale = '#E9E6F2'
  const shade = '#716D94'
  const dark = '#494563'
  const black = '#211E2E'
  const clawSilver = '#C9CDD8'
  const clawMid = '#7E8494'
  const orange = '#F26A1B'
  const amber = '#FFB03A'
  const fang = '#FFFFFF'
  const mouthDark = '#33222E'

  // Tronco bem curvado/corcovado: quadril baixo e atrás, ombros caídos
  // para a frente, corcova alta nas costas (postura bípede curvada).
  const torsoGrid = new VoxelGrid()
  ellipsoid(torsoGrid, [0, 0.6, -0.6], [6.6, 5.2, 5.4], fur)
  ellipsoid(torsoGrid, [0, 4.6, 1.2], [6.5, 5.6, 5.4], fur)
  ellipsoid(torsoGrid, [0, 8.6, 3.4], [6.9, 5.6, 5.5], furLight)
  ellipsoid(torsoGrid, [0, 11.6, 5.2], [6.1, 4.4, 5], furLight)
  // Corcova: o ponto mais alto das costas, atrás da cabeça baixa.
  ellipsoid(torsoGrid, [0, 11.4, -0.8], [5.9, 5.2, 3.8], fur)
  ellipsoid(torsoGrid, [0, 14.2, 1.2], [5, 3.6, 4.2], furLight)
  ellipsoid(torsoGrid, [0, 8.2, -3.4], [5.8, 6.2, 2.8], shade)
  ellipsoid(torsoGrid, [0, 3.4, -4.2], [5.4, 4.6, 2.6], shade)
  // Barriga clara acompanhando a inclinação do tronco.
  ellipsoid(torsoGrid, [0, 2.8, 4.4], [3.7, 4.4, 2.5], furPale)
  ellipsoid(torsoGrid, [0, 7.2, 7.2], [3.7, 4.4, 2.3], furPale)
  ellipsoid(torsoGrid, [0, 10.8, 8.8], [3.4, 3.2, 2], furPale)
  // Tufos de pelo no peito caído.
  for (const [x, y, z] of [[-2.6, 11.8, 10], [0, 11.2, 10.4], [2.6, 11.8, 10], [-1.4, 9.8, 9.8], [1.4, 9.8, 9.8]] as const) {
    voxelLine(torsoGrid, [x, y, z], [x * 1.15, y - 2.6, z + 0.4], furPale, 0.85)
  }
  for (const side of [-1, 1]) {
    ellipsoid(torsoGrid, [side * 6.2, 1.6, 0.2], [2.7, 4.4, 4.2], fur)
    voxelLine(torsoGrid, [side * 7.8, 5.6, 0.6], [side * 8.8, 1.8, 0.2], shade, 0.8)
    voxelLine(torsoGrid, [side * 5.6, 13.4, -1.8], [side * 7.2, 10.2, -2.8], shade, 0.9)
  }
  // Mechinhas escuras descendo a corcova.
  for (const x of [-3.6, -1.2, 1.2, 3.6]) {
    voxelLine(torsoGrid, [x, 15.6, -0.6], [x * 1.25, 11.4, -4.6], dark, 0.7)
  }

  // Cabeça: crânio lavanda, bochechas felpudas, focinho claro.
  const headGrid = new VoxelGrid()
  ellipsoid(headGrid, [0, 6.2, 0], [7.4, 6.4, 6.2], fur)
  ellipsoid(headGrid, [0, 9.8, 1], [6, 3.8, 5.2], furLight)
  ellipsoid(headGrid, [0, 5.6, -3.6], [6.4, 5.4, 3.4], fur)
  for (const side of [-1, 1]) {
    ellipsoid(headGrid, [side * 6.4, 3.6, 1.6], [2.8, 4, 4.2], fur)
    // Mechinhas da bochecha apontando para baixo/fora.
    voxelLine(headGrid, [side * 7.8, 5.4, 2.4], [side * 9.2, 1.8, 1.6], fur, 1)
    voxelLine(headGrid, [side * 7.2, 3.2, 3.4], [side * 8.8, 0.2, 2.6], shade, 0.85)
    voxelLine(headGrid, [side * 5.8, 1.6, 4], [side * 7, -1.2, 3.2], furLight, 0.8)
  }
  // Focinho e queixo claros.
  ellipsoid(headGrid, [0, 3.8, 4.4], [4.4, 2.7, 3.1], furLight)
  ellipsoid(headGrid, [0, 1.6, 3.8], [3.2, 1.9, 2.5], furLight)
  voxelLine(headGrid, [-1.6, 0.8, 5.2], [-2.1, -0.9, 4.6], furLight, 0.75)
  voxelLine(headGrid, [1.6, 0.8, 5.2], [2.1, -0.9, 4.6], furLight, 0.75)
  voxelLine(headGrid, [0, 0.6, 5.6], [0, -1.2, 5], furLight, 0.75)
  // Nariz preto pequeno e boca mal-humorada com presas.
  ellipsoid(headGrid, [0, 5.2, 7.4], [1.5, 1, 1], black)
  headGrid.set(0, 4.2, 7.8, dark)
  voxelLine(headGrid, [0, 3.6, 7.9], [-3.4, 2.9, 7.2], mouthDark, 0.42)
  voxelLine(headGrid, [0, 3.6, 7.9], [3.4, 2.9, 7.2], mouthDark, 0.42)
  voxelLine(headGrid, [-3.4, 2.9, 7.2], [-4.4, 3.5, 6.4], mouthDark, 0.4)
  voxelLine(headGrid, [3.4, 2.9, 7.2], [4.4, 3.5, 6.4], mouthDark, 0.4)
  for (const side of [-1, 1]) {
    // Presa grande descendo e dentinho subindo.
    voxelLine(headGrid, [side * 3.1, 3, 7.6], [side * 3.4, 0.4, 7.5], fang, 0.78)
    headGrid.set(side * 3.45, -0.3, 7.4, fang)
    voxelLine(headGrid, [side * 1.5, 1.9, 7.7], [side * 1.6, 3.1, 7.7], fang, 0.5)
    // Olho angular zangado: órbita negra, íris laranja, brilho.
    voxelLine(headGrid, [side * 1.7, 7.3, 6], [side * 6.3, 8.7, 4.7], black, 1.05)
    ellipsoid(headGrid, [side * 3.9, 7.7, 6.5], [2.2, 1.7, 1.6], orange)
    ellipsoid(headGrid, [side * 3.9, 7.7, 7.7], [0.8, 1.05, 0.7], black)
    headGrid.set(side * 3.1, 8.6, 8.2, '#FFFFFF').set(side * 4.8, 6.8, 8.1, amber)
    // Sobrancelha inclinada e risquinhos sob o olho.
    voxelLine(headGrid, [side * 1.2, 9.2, 6], [side * 6.6, 10.6, 4.6], dark, 0.85)
    voxelLine(headGrid, [side * 4.8, 5.9, 6.4], [side * 5.4, 4.9, 6], dark, 0.38)
  }

  // Orelhas-asas enormes e evidentes: lâmina larga em camadas de penas,
  // varrendo para os lados e para trás, pontas negras (como na referência).
  const ears = new VoxelGrid()
  for (const side of [-1, 1]) {
    // Lâmina principal larga, quase horizontal, inclinando para trás.
    const blade: Array<[number, number, number, number, number]> = [
      // x, y, z, raioX, raioY
      [4.4, 10.6, -0.6, 3.8, 3.4],
      [8.6, 12.6, -1.4, 4.8, 4],
      [13, 14.2, -2.2, 5.2, 4.2],
      [17.4, 15.4, -3, 5, 3.8],
      [21.2, 16, -3.8, 4.2, 3],
    ]
    blade.forEach(([x, y, z, rx, ry], i) => {
      ellipsoid(ears, [side * x, y, z], [rx, ry, 1.9], i % 2 ? furLight : fur)
      ellipsoid(ears, [side * x, y + ry * 0.5, z + 1], [rx * 0.74, ry * 0.58, 1.2], furLight)
      // Camada inferior de penas, separada da lâmina principal.
      ellipsoid(ears, [side * (x + 0.6), y - ry * 0.95, z - 0.4], [rx * 0.82, ry * 0.52, 1.4], i % 2 ? fur : shade)
    })
    // Face interna sombreada (lavanda escura, sem rosa).
    for (const [x, y] of [[8.4, 12], [12.8, 13.6], [16.8, 14.8]] as const) {
      ellipsoid(ears, [side * x, y, 1.1], [2.9, 1.8, 0.9], shade)
    }
    // Penas longas e separadas na ponta da asa, com pontas negras.
    const feathers: Array<[number, number, number, number]> = [
      [19.5, 19, 27.5, 22.4],
      [20.8, 16.8, 29.2, 18.4],
      [21, 14.4, 28.8, 14.6],
      [20.2, 12, 26.8, 10.6],
      [18.6, 9.8, 24, 7.2],
    ]
    for (const [x0, y0, x1, y1] of feathers) {
      voxelLine(ears, [side * x0, y0, -3.2], [side * (x1 - 2.6), y1 - (y1 - y0) * 0.3, -4], fur, 1.6)
      voxelLine(ears, [side * (x1 - 3), y1 - (y1 - y0) * 0.36, -4], [side * x1, y1, -4.4], black, 1.1)
    }
    // Serrilhado inferior da orelha-asa.
    for (const [x, y] of [[7.6, 8.6], [11.4, 10], [15.2, 11.2], [18.8, 12.2]] as const) {
      voxelLine(ears, [side * x, y + 1.6, -1.6], [side * (x + 1), y - 2, -2.2], shade, 1)
    }
    // Sulcos de pelo separando as camadas de penas.
    voxelLine(ears, [side * 6.2, 12.6, 1.4], [side * 18.4, 16.4, 0.2], shade, 0.45)
    voxelLine(ears, [side * 7, 10.6, 1.4], [side * 19.2, 14.4, 0], dark, 0.4)
    voxelLine(ears, [side * 8, 8.8, 0.6], [side * 18, 11.8, -0.8], dark, 0.4)
  }

  // Garra bem grande: curva longa afinando, dorso prateado, ponta negra,
  // descendo e avançando até perto do chão.
  const claw = (grid: VoxelGrid, x: number, y: number, z: number, drop: number, reach: number, lean = 0) => {
    const steps = 9
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const r = 1.55 * (1 - t * 0.74)
      ellipsoid(
        grid,
        [x + lean * t, y - drop * t * t, z + reach * t],
        [r, r * 1.25, r * 1.5],
        t > 0.55 ? black : i % 2 ? clawMid : clawSilver
      )
    }
  }

  // Braço bem longo caindo do ombro caído, pata grande e garras enormes
  // arrastando perto do chão, à frente dos pés.
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, 0, 0], [4, 4.2, 4], fur)
    ellipsoid(grid, [side * 1.2, -5.2, 1], [3.3, 4.8, 3.5], fur)
    ellipsoid(grid, [side * 2, -10.4, 2.6], [3.1, 4.8, 3.3], furLight)
    ellipsoid(grid, [side * 2.7, -14.8, 4.6], [4, 3.8, 4.2], fur)
    // Mechinhas do antebraço.
    voxelLine(grid, [side * 5, -8.4, 1.6], [side * 6.2, -12.8, 2.4], shade, 0.85)
    voxelLine(grid, [side * 4.8, -12, 4], [side * 6, -16, 4.6], fur, 0.85)
    // Dedos grossos de onde saem as garras gigantes.
    for (const dx of [-3.1, 0, 3.1]) {
      ellipsoid(grid, [side * 2.7 + dx, -16.8, 7.6], [1.7, 1.9, 2.3], furLight)
      claw(grid, side * 2.7 + dx, -17.6, 9.2, 2.8 - Math.abs(dx) * 0.15, 8.2 - Math.abs(dx) * 0.5, dx * 0.32)
    }
    return grid
  }

  // Perna agachada: coxa dobrada com joelho para a frente, pé grande no
  // chão e três garras negras bem grandes.
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [side * 1, -2.4, 1.8], [4.4, 4.8, 4.8], fur)
    ellipsoid(grid, [side * 0.8, -6.4, 0.6], [3.4, 3.8, 3.6], fur)
    ellipsoid(grid, [side * 0.6, -9.6, 3.4], [4.4, 2.4, 5.8], furLight)
    ellipsoid(grid, [side * 0.6, -10, 7.2], [4.1, 1.9, 3.2], furPale)
    for (const dx of [-3, 0, 3]) {
      ellipsoid(grid, [side * 0.6 + dx, -10.2, 9.6], [1.6, 1.7, 2.1], furLight)
      // Garra do pé grande, apontando para a frente e para baixo.
      claw(grid, side * 0.6 + dx, -10.4, 11.2, 0.8, 3.8 - Math.abs(dx) * 0.3, dx * 0.14)
    }
    voxelLine(grid, [side * 4.6, -4.4, -0.6], [side * 5.6, -8.4, -1.2], shade, 0.85)
    return grid
  }

  // Cauda longa e fina com três cintos de fivela e tufo em penas.
  const tail = new VoxelGrid()
  const tailCurve: Array<[number, number, number]> = [
    [0, 0, -2], [3.4, -0.6, -6.4], [7.6, 0.2, -9.6], [11.8, 1.8, -11.4],
    [15.6, 3.8, -12], [18.8, 6.2, -11.6],
  ]
  for (let seg = 0; seg < tailCurve.length - 1; seg++) {
    const [x0, y0, z0] = tailCurve[seg]
    const [x1, y1, z1] = tailCurve[seg + 1]
    voxelLine(tail, [x0, y0, z0], [x1, y1, z1], seg % 2 ? shade : fur, 1.25)
    voxelLine(tail, [x0, y0 + 0.9, z0 + 0.5], [x1, y1 + 0.9, z1 + 0.5], furLight, 0.55)
  }
  // Três cintos escuros com fivelas prateadas perto do tufo.
  for (const [x, y, z] of [[13.9, 2.9, -11.8], [15.6, 3.8, -12], [17.2, 4.9, -11.9]] as const) {
    ellipsoid(tail, [x, y, z], [1.55, 1.75, 1.55], black)
    tail.box(x - 0.8, y - 0.8, z + 1.2, x + 0.8, y + 0.8, z + 1.9, clawSilver)
    tail.set(x, y, z + 2, dark)
  }
  // Tufo final em penas com pontas negras.
  const tuft: Array<[number, number, number, number]> = [
    [19.6, 9.6, 23.4, 14.6],
    [20.4, 7.6, 25.2, 10.8],
    [20.6, 5.6, 25.4, 6.6],
    [20, 3.8, 23.8, 2.6],
  ]
  for (const [x0, y0, x1, y1] of tuft) {
    voxelLine(tail, [18.8, 6.2, -11.6], [x0, y0, -11.8], fur, 1.5)
    voxelLine(tail, [x0, y0, -11.8], [x1 - 1.8, y1 - (y1 - y0) * 0.3, -12], fur, 1.25)
    voxelLine(tail, [x1 - 2.2, y1 - (y1 - y0) * 0.36, -12], [x1, y1, -12.2], black, 0.9)
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 11, -2], torsoGrid)
      const h = add(t, [0, 10.6, 8.6], headGrid)
      named(add(h, [0, 0, -0.4], ears), 'rabbit-ears')
      const jaw = add(h, [0, 0.6, 2.2], new VoxelGrid()
        .box(-3.4, -1.4, 0, 3.4, -0.2, 4.6, furPale)
        .set(-1.6, 0.2, 4.6, fang).set(1.6, 0.2, 4.6, fang))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [8.2, 10.4, 5.6], arm(1)), add(t, [-8.2, 10.4, 5.6], arm(-1))],
        legs: [add(body, [5.2, 12, -1.4], leg(1)), add(body, [-5.2, 12, -1.4], leg(-1))],
        tail: add(t, [0, 2.4, -5.2], tail),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 2.2, 9.8],
      chest: [0, 19, 12.4],
      grip: [0, 1, 13],
      special: createVoxelBipedProjectile({
        // Paralyze Breath: nuvem de gás roxo com arcos elétricos.
        grid: (() => {
          const grid = new VoxelGrid()
          ellipsoid(grid, [0, 0, 0], [5.4, 4.6, 4.8], '#7E57C2')
          ellipsoid(grid, [-2.8, 2.4, 1.6], [3.4, 3, 3.2], '#A987E0')
          ellipsoid(grid, [3, -2, 1.8], [3.2, 2.8, 3], '#5E3FA3')
          ellipsoid(grid, [0.4, 0.6, 3.4], [3, 2.6, 2.2], '#C9B3F2')
          voxelLine(grid, [-4.6, 3.6, 3.8], [-1.2, 0.6, 5.2], '#FFE45C', 0.5)
          voxelLine(grid, [-1.2, 0.6, 5.2], [-2.8, -2.6, 5], '#FFE45C', 0.5)
          voxelLine(grid, [4.8, 2.8, 3.6], [1.8, -0.4, 5.4], '#FFE45C', 0.5)
          voxelLine(grid, [1.8, -0.4, 5.4], [3.6, -3.4, 4.8], '#FFE45C', 0.5)
          return grid
        })(),
        size,
        colors: ['#E9D5FF', '#A987E0', '#5E3FA3'],
        joint: 'head',
        origins: [[0, 0.34, 0.5]],
        range: 0.92,
        spin: 5,
      }),
    }
  )
}

export function createCandlemonVoxelRig() {
  const size = 0.038
  const wax = '#EEF4F3'
  const waxBright = '#FFFFFF'
  const waxShade = '#B9D2D8'
  const waxDeep = '#7FA3B0'
  const outline = '#3D5A68'
  const gold = '#C9973F'
  const goldBright = '#EBC26A'
  const goldDark = '#8A5A24'
  const goldDeep = '#5E3C18'
  const red = '#D92323'
  const redDark = '#8E1420'
  const mouthDark = '#5E0F1D'
  const ivory = '#FFF6E0'
  const flameOrange = '#F5821F'
  const flameRed = '#E14E1D'
  const flameYellow = '#FFC93C'
  const flamePale = '#FFE89A'
  const eyeBlue = '#3E7CD6'

  // Corpo de vela branca derretendo, encaixado no castiçal dourado inclinado.
  const torsoGrid = new VoxelGrid()
  // Base em sino do castiçal, deslocada e inclinada como na arte oficial.
  ellipsoid(torsoGrid, [-3, -14, 0], [9.5, 3.7, 7.5], goldDark)
  ellipsoid(torsoGrid, [-3.5, -13.1, 1], [8.5, 3.2, 6.8], gold)
  ellipsoid(torsoGrid, [-4.5, -12.2, 2.5], [6, 2.3, 5], goldBright)
  for (const [x, z] of [[-11, 2], [-8, 6], [-2, 7.5], [3, 6], [5, 1], [-12, -2]] as const) {
    ellipsoid(torsoGrid, [x, -15, z], [1.3, 1.3, 1.3], goldDeep)
    torsoGrid.set(x, -13.9, z + 0.8, goldBright)
  }
  // Haste curva com nó central ligando a base à taça.
  voxelLine(torsoGrid, [-3, -11.8, 0], [-1.5, -6.5, 0], goldDark, 2.5)
  voxelLine(torsoGrid, [-2.6, -11.2, 1.2], [-1, -6, 1.2], goldBright, 1.15)
  ellipsoid(torsoGrid, [-1.2, -6.2, 0], [3.6, 2.2, 3.2], gold)
  ellipsoid(torsoGrid, [-1.8, -5.6, 1.4], [2.4, 1.4, 2], goldBright)
  // Taça dourada que segura a vela, com aro e rebites.
  ellipsoid(torsoGrid, [0, -3.2, 0], [10.5, 3.8, 8.2], goldDark)
  ellipsoid(torsoGrid, [0, -2.4, 0.6], [10, 3.2, 7.8], gold)
  ellipsoid(torsoGrid, [-1, -1.4, 2.5], [8.2, 2, 5.8], goldBright)
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    const x = Math.cos(a) * 10.4
    const z = Math.sin(a) * 8.1
    torsoGrid.set(x, -0.6, z, i % 2 ? goldBright : gold)
    if (i % 4 === 0) torsoGrid.set(x, -3.4, z, goldDeep)
  }
  // Cilindro de cera: sombra azulada nas laterais, frente clara.
  ellipsoid(torsoGrid, [0, 7.5, 0], [8.8, 10.2, 7.2], waxShade)
  ellipsoid(torsoGrid, [-0.5, 7.6, 1.1], [8.2, 9.9, 6.7], wax)
  ellipsoid(torsoGrid, [-2, 9, 3.2], [6, 8.2, 4.8], waxBright)
  ellipsoid(torsoGrid, [5.8, 6.5, 2.2], [3, 8, 4.8], waxShade)
  // Borda superior derretida e escorrimentos de cera pela frente e laterais.
  ellipsoid(torsoGrid, [0, 16, 0], [9.4, 3, 7.8], wax)
  ellipsoid(torsoGrid, [-1.2, 16.8, 1.4], [7.8, 2.1, 6.5], waxBright)
  const drips: Array<[number, number, number, number]> = [
    [-8.2, 4.4, 15.5, 10], [-5.6, 6.4, 16, 12.6], [-2.6, 7.4, 16.2, 13.4],
    [1.4, 7.5, 16, 12.8], [4.8, 6.8, 16.2, 11.6], [8, 4.6, 15.5, 10.6],
    [-9.2, -1, 15, 10.5], [9.2, -1, 15, 11], [-6, -6.2, 15.5, 9.5], [6, -6.2, 15.5, 10.5],
  ]
  for (const [x, z, top, bottom] of drips) {
    voxelLine(torsoGrid, [x, top, z], [x, bottom + 1.5, z], waxBright, 1.25)
    ellipsoid(torsoGrid, [x, bottom, z], [1.5, 1.9, 1.5], waxBright)
    voxelLine(torsoGrid, [x + 1.1, top - 1, z - 0.4], [x + 1.1, bottom + 2, z - 0.4], waxShade, 0.55)
  }
  // Olhos vermelhos no corpo: um oval grande, outro inclinado e menor.
  ellipsoid(torsoGrid, [-3.2, 8, 6.9], [2.4, 3.6, 1.1], redDark)
  ellipsoid(torsoGrid, [-3.2, 8.2, 7.5], [2, 3.2, 0.9], red)
  ellipsoid(torsoGrid, [-3.9, 9.5, 8.2], [0.8, 1.2, 0.55], ivory)
  for (let i = 0; i < 5; i++) {
    ellipsoid(torsoGrid, [3.4 + i * 0.85, 7.8 - i * 0.6, 6.9], [1.15, 1.35 - i * 0.14, 0.9], red)
  }
  ellipsoid(torsoGrid, [4.6, 6.9, 7.9], [0.65, 0.65, 0.5], ivory)
  // Sobrancelhas de cera sombreada sobre os olhos.
  voxelLine(torsoGrid, [-5.8, 12.3, 6.7], [-1, 12.9, 7.1], waxDeep, 0.65)
  voxelLine(torsoGrid, [2.8, 9.4, 6.9], [7.6, 8.2, 6.1], waxDeep, 0.65)
  // Boca escancarada vermelha com dentes na parte baixa do corpo.
  ellipsoid(torsoGrid, [-0.6, 1.6, 6.6], [4.2, 3, 1.4], mouthDark)
  ellipsoid(torsoGrid, [-0.6, 1, 7.2], [3.6, 2.3, 1], redDark)
  ellipsoid(torsoGrid, [-0.6, 0, 7.7], [2.7, 1.2, 0.85], red)
  for (const [x, len] of [[-3.8, 1.3], [-2, 2], [-0.2, 1.5], [1.5, 1.9], [3, 1.2]] as const) {
    voxelLine(torsoGrid, [x, 4.1, 7.9], [x + 0.25, 4.1 - len, 8.1], ivory, 0.52)
  }

  // Braços fantasma de cera: ondulados, com dedos escorrendo e sulcos.
  const arm = (side: number, droop: number) => {
    const grid = new VoxelGrid()
    const curve: Array<[number, number, number]> = [
      [0, 0, 4.3], [3.8, 0.8 - droop * 0.5, 3.9], [7.2, -0.4 - droop * 1.2, 3.4],
      [10.2, -2.4 - droop * 2, 3], [12.4, -4.8 - droop * 2.4, 2.7],
    ]
    for (const [x, y, r] of curve) {
      ellipsoid(grid, [side * x, y, 0], [r + 0.8, r, r * 0.82], waxShade)
      ellipsoid(grid, [side * x - side * 0.5, y + 0.7, 1.1], [r, r * 0.82, r * 0.7], wax)
      ellipsoid(grid, [side * x - side * 1.1, y + 1.4, 2], [r * 0.66, r * 0.55, r * 0.5], waxBright)
    }
    // Dedos de cera escorrendo da ponta, de comprimentos variados.
    const handX = side * 13
    const handY = -5.2 - droop * 2.4
    for (const [dx, len] of [[-2.2, 4.2], [0, 5.8], [2.2, 5], [4.3, 3.6]] as const) {
      const fx = handX + side * dx
      voxelLine(grid, [fx, handY + 1, 0.8], [fx + side * 0.7, handY - len + 1.6, 1.2], wax, 1.02)
      ellipsoid(grid, [fx + side * 1, handY - len + 0.8, 1.3], [1.1, 1.5, 1.05], waxBright)
    }
    // Sulcos/rugas desenhados nos braços, como na arte oficial.
    voxelLine(grid, [side * 3.5, 2.6 - droop * 0.4, 3.6], [side * 8, 1.8 - droop, 3.4], outline, 0.42)
    voxelLine(grid, [side * 8.5, 0.2 - droop, 3.5], [side * 13, -2.4 - droop * 1.9, 3], outline, 0.42)
    voxelLine(grid, [side * 5.5, -1.6 - droop * 0.7, 3.8], [side * 10.5, -3 - droop * 1.5, 3.3], waxDeep, 0.42)
    return grid
  }

  // Topo da vela com pavio; a chama viva flutua sobre ele.
  const headGrid = new VoxelGrid()
  ellipsoid(headGrid, [0, 0.4, 0], [6.5, 2, 5.2], waxBright)
  ellipsoid(headGrid, [0, 1.1, 0.6], [4.2, 1.3, 3.4], '#FFE9B8')
  voxelLine(headGrid, [0, 0.8, 0], [0.4, 4.6, 0], '#4A2E22', 0.65)
  torsoGrid.set(0, 17.6, 0, waxBright)

  const flameGrid = new VoxelGrid()
  ellipsoid(flameGrid, [0, 7.2, 0], [7.2, 8.2, 4.8], flameRed)
  ellipsoid(flameGrid, [-0.4, 6.8, 1], [6.7, 7.7, 4.3], flameOrange)
  ellipsoid(flameGrid, [-1, 5.8, 2.2], [5.2, 6, 3.3], flameYellow)
  ellipsoid(flameGrid, [-1.5, 4.6, 3.2], [3.4, 4, 2.3], flamePale)
  // Línguas de fogo varrendo para cima e para os lados.
  const tongues: Array<[number, number, number, number, string]> = [
    [-5.8, 10, -9.5, 16.5, flameOrange], [-3.6, 13.5, -6, 20, flameRed],
    [-0.4, 15, -1.4, 21.5, flameOrange], [2.8, 14, 4.2, 20.2, flameYellow],
    [5.8, 11, 9.2, 17, flameOrange], [7, 7, 10.4, 12, flameRed],
    [-7, 6.5, -10.4, 11, flameYellow], [5, 14.5, 8, 18.8, flameRed],
  ]
  for (const [x0, y0, x1, y1, color] of tongues) {
    voxelLine(flameGrid, [x0, y0, -0.6], [(x0 + x1) / 2, (y0 + y1) / 2, -0.8], color, 1.9)
    voxelLine(flameGrid, [(x0 + x1) / 2, (y0 + y1) / 2, -0.8], [x1, y1, -1], color, 1.05)
    flameGrid.set(x1, y1 + 1, -1, flameYellow)
  }
  // Recortes de chama nas laterais inferiores.
  ellipsoid(flameGrid, [-7.6, 2.2, 0.5], [2.2, 3.4, 3], flameOrange)
  ellipsoid(flameGrid, [7.6, 2.6, 0.5], [2.2, 3.8, 3], flameOrange)

  // Olhos azuis amendoados da chama, com contorno e brilho.
  const flameEyes = new VoxelGrid()
  for (const side of [-1, 1]) {
    ellipsoid(flameEyes, [side * 3.1, 0, 0], [1.8, 2.6, 0.65], '#2A1A12')
    ellipsoid(flameEyes, [side * 3.1, 0.1, 0.6], [1.5, 2.3, 0.65], eyeBlue)
    ellipsoid(flameEyes, [side * 3.1, 2.2, 0.55], [0.85, 0.9, 0.55], eyeBlue)
    ellipsoid(flameEyes, [side * 3.1, -2, 0.55], [0.95, 0.85, 0.55], eyeBlue)
    ellipsoid(flameEyes, [side * 2.85, 0.95, 1.2], [0.6, 0.95, 0.45], '#BFE3FF')
    flameEyes.set(side * 3.55, -0.9, 1.25, '#173A63')
  }
  // Sorriso serrilhado preto da chama.
  const flameMouth = new VoxelGrid()
  for (let i = -4; i <= 4; i++) {
    const y = Math.abs(i) * 0.3
    flameMouth.box(i, y, 0, i, y + 0.55, 0.65, '#2A1A12')
    if (i % 2 === 0) flameMouth.set(i, y - 0.85, 0.65, '#2A1A12')
  }
  flameMouth.set(-4, 1.35, 0.3, '#2A1A12').set(4, 1.35, 0.3, '#2A1A12')

  // Mandíbula do corpo: dentes inferiores que acompanham a animação de comer.
  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -0.6, 0], [4, 1.5, 1.2], redDark)
  for (const [x, len] of [[-3.2, 1.2], [-1.2, 1.8], [0.9, 1.4], [2.8, 1.1]] as const) {
    voxelLine(jawGrid, [x, -0.4, 1], [x + 0.2, -0.4 + len, 1.2], ivory, 0.7)
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 17.7, 0], torsoGrid)
      const h = add(t, [0.6, 16.4, 0], headGrid)
      const fire = named(add(h, [0.2, 4.4, 0], flameGrid), 'living-flame')
      named(add(fire, [0, 8.4, 5.2], flameEyes), 'flame-eyes')
      named(add(fire, [0.2, 2.9, 5.9], flameMouth), 'flame-mouth')
      const jaw = add(t, [-0.6, 0.4, 7], jawGrid)
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [7.4, 13.4, 0.6], arm(1, 1.15)), add(t, [-7.4, 14, 0.6], arm(-1, 0.25))],
        legs: [new Group(), new Group()],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 7, 7.5],
      chest: [0, 24, 11],
      grip: [9, 6, 8],
      special: createVoxelBipedProjectile({
        // Bonfire: bola de fogo viva com línguas de chama.
        grid: (() => {
          const grid = new VoxelGrid()
          ellipsoid(grid, [0, 0, 0], [5.6, 5.2, 4.8], flameRed)
          ellipsoid(grid, [-0.6, -0.4, 1.2], [4.9, 4.5, 4.1], flameOrange)
          ellipsoid(grid, [-1.2, -1.2, 2.6], [3.5, 3.2, 2.8], flameYellow)
          ellipsoid(grid, [-1.8, -2, 3.8], [2.1, 1.9, 1.7], flamePale)
          voxelLine(grid, [-3.5, 3.5, -0.5], [-5.5, 8, -1], flameOrange, 1.5)
          voxelLine(grid, [0, 4.5, -0.5], [0.8, 9.5, -1], flameYellow, 1.4)
          voxelLine(grid, [3.5, 3.5, -0.5], [5.8, 7.6, -1], flameRed, 1.3)
          return grid
        })(),
        size,
        colors: ['#FFE89A', '#F5821F', '#E14E1D'],
        joint: 'head',
        origins: [[0, 0.42, 0.42]],
        range: 0.92,
        spin: 4,
      }),
    }
  )
}

export function createBakemonVoxelRig() {
  const size = 0.038
  const sheet = '#F8F5EF'
  const sheetBright = '#FFFFFF'
  const sheetShade = '#D8D2E2'
  const sheetDeep = '#A79DBB'
  const black = '#17131F'
  const mouthDark = '#650D1B'
  const mouthRed = '#B01E2E'
  const tongue = '#D93A3A'
  const ivory = '#FFF6E0'
  const handBlue = '#3155C7'
  const handLight = '#5B83E8'
  const handDark = '#1D2B6E'
  const claw = '#8FE3FF'

  // Lençol do corpo: volume arredondado que alarga para baixo e termina
  // em pontas rasgadas de comprimentos alternados, como na arte oficial.
  const torsoGrid = new VoxelGrid()
  const spikeAt = (x: number) => {
    const peaks = [-13, -8, -3, 2, 7, 12]
    const dist = Math.min(...peaks.map((peak) => Math.abs(x - peak)))
    return Math.max(0, 6 - dist * 2)
  }
  for (let x = -17; x <= 17; x++) {
    const bottom = -19 - spikeAt(x)
    for (let y = bottom; y <= 5; y++) {
      const t = (y + 19) / 24
      const halfWidth = 16.5 - t * 3.2
      if (Math.abs(x) > halfWidth) continue
      const depth = Math.max(1, Math.round(8 * Math.sqrt(Math.max(0, 1 - (x / halfWidth) ** 2))))
      for (let z = -depth; z <= depth; z++) {
        let color = sheet
        if (z >= depth - 1 && Math.abs(x) < 6) color = sheetBright
        else if (Math.abs(x) > halfWidth - 2.4 || z <= -depth + 1) color = sheetShade
        if (z === depth && [-10, -5, 5, 10].includes(x)) color = sheetShade
        if (z === depth && [-11, 0, 11].includes(x)) color = sheetDeep
        torsoGrid.set(x, y, z, color)
      }
    }
  }
  // Rasgos/furos negros do lençol, frente e costas.
  const tears: Array<[number, number, number]> = [
    [-9, -8, 6.6], [-4, -15, 7.6], [3, -10, 7.6], [8, -17, 6.6], [11, -6, 5.6],
    [-12, -16, 4.6], [0, -19, 7.6], [6, -3, 7.6], [-7, -2, 7.6],
  ]
  for (const [x, y, z] of tears) {
    voxelLine(torsoGrid, [x, y + 2.4, z], [x + 0.8, y - 2.4, z], black, 0.72)
    voxelLine(torsoGrid, [x, y + 2, -z], [x - 0.8, y - 2, -z], black, 0.66)
  }
  // Dobras verticais sombreadas e bainha rasgada destacada.
  for (const x of [-10, -5, 5, 10]) {
    voxelLine(torsoGrid, [x, 3, 6.8], [x + Math.sign(x), -15, 5.8], sheetShade, 0.34)
  }
  for (const peak of [-13, -8, -3, 2, 7, 12]) {
    torsoGrid.set(peak, -25, 2, sheetBright).set(peak, -24, 3, sheetShade)
  }

  // Cabeça: cúpula do lençol sobre o corpo, olhos negros redondos,
  // cicatriz fina sob um olho e bocão vermelho escancarado.
  const headGrid = new VoxelGrid()
  ellipsoid(headGrid, [0, 8.5, 0], [13.6, 12.6, 8.4], sheetShade)
  ellipsoid(headGrid, [-0.6, 9, 1], [13, 12, 8], sheet)
  ellipsoid(headGrid, [-2.8, 11.5, 3.4], [9.2, 9, 5.2], sheetBright)
  ellipsoid(headGrid, [9.8, 6.5, 1.8], [3.8, 8.6, 6], sheetShade)
  ellipsoid(headGrid, [0, 0.5, 0], [13.8, 5.4, 8.2], sheet)
  // Dobras laterais da cúpula.
  voxelLine(headGrid, [-10.6, 15, 3.6], [-11.8, 2, 3], sheetDeep, 0.42)
  voxelLine(headGrid, [10.8, 14, 3.2], [12, 2, 2.6], sheetDeep, 0.42)
  voxelLine(headGrid, [-6, 20.8, 4.6], [-8.6, 13, 5.4], sheetShade, 0.4)
  // Olhos negros enormes com brilho branco.
  for (const side of [-1, 1]) {
    ellipsoid(headGrid, [side * 5.6, 15.2, 7.6], [2.9, 3.25, 1.15], black)
    ellipsoid(headGrid, [side * 5, 16.4, 8.55], [0.62, 0.72, 0.45], sheetBright)
  }
  // Cicatriz fina descendo do olho direito.
  voxelLine(headGrid, [8.2, 12.8, 7.8], [10.4, 9.2, 6.8], black, 0.36)
  // Bocão: cavidade vermelha larga, gengiva e língua.
  ellipsoid(headGrid, [0, 6.4, 6.8], [8.8, 5.6, 1.8], mouthDark)
  ellipsoid(headGrid, [0, 6, 7.7], [8.1, 4.9, 1.4], mouthRed)
  ellipsoid(headGrid, [0, 3.4, 8.3], [6, 2.3, 1.1], tongue)
  ellipsoid(headGrid, [-1.8, 3, 9], [3.6, 1.35, 0.75], '#EF6A5E')
  // Dentes superiores triangulares descendo sobre a boca.
  for (const [x, len] of [[-6.2, 2.7], [-3.8, 3.8], [-1.2, 3.1], [1.4, 4], [4, 3.2], [6.2, 2.5]] as const) {
    voxelLine(headGrid, [x, 11.4, 8.7], [x + 0.35, 11.4 - len, 9.1], ivory, 0.98)
    headGrid.set(x + 0.4, 11 - len, 9.15, ivory)
  }

  // Mandíbula com dentes inferiores, acompanhando a animação de comer.
  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -0.7, 0], [6.6, 1.7, 1.5], mouthDark)
  ellipsoid(jawGrid, [0, -0.25, 0.8], [5.8, 1.25, 1.15], tongue)
  for (const [x, len] of [[-5.2, 2.1], [-2.7, 3], [0, 2.5], [2.7, 3.1], [5.2, 2]] as const) {
    voxelLine(jawGrid, [x, -0.2, 1.15], [x + 0.25, -0.2 + len, 1.45], ivory, 0.78)
  }

  // Mangas do lençol erguidas como asas rasgadas, sem mãos emergindo.
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    for (let i = 0; i <= 14; i++) {
      const x = side * i
      const top = 1.5 + i * 0.92 - Math.max(0, i - 11) * 0.7
      const tatter = i % 3 === 0 ? 2.6 : i % 3 === 1 ? 0.6 : 1.6
      const bottom = top - 13 + tatter + i * 0.3
      const depth = Math.max(1, Math.round(3.6 - i * 0.13))
      for (let y = Math.ceil(bottom); y <= top; y++) {
        for (let z = -depth; z <= depth; z++) {
          let color = sheet
          if (z >= depth - 1 && i < 8) color = sheetBright
          else if (z <= -depth + 1 || y < bottom + 1.6) color = sheetShade
          if (z === depth && i % 4 === 2) color = sheetDeep
          grid.set(x, y, z, color)
        }
      }
      if (i % 3 === 0) grid.set(x, Math.floor(bottom) - 1, 1, sheetShade)
    }
    // Rasgos negros na manga.
    voxelLine(grid, [side * 6, 1.5, 3.4], [side * 7, -2.6, 3.2], black, 0.58)
    voxelLine(grid, [side * 11, 3.4, 2.7], [side * 12, -0.4, 2.5], black, 0.52)
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = named(add(body, [0, 25, 0], torsoGrid), 'spectral-shroud')
      const h = add(t, [0, 3.5, 0], headGrid)
      const jaw = add(h, [0, 2.4, 8.7], jawGrid)
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [11, 0.5, 0.4], arm(1)), add(t, [-11, 0.5, 0.4], arm(-1))],
        legs: [new Group(), new Group()],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 6.5, 10.8],
      chest: [0, 23, 11],
      grip: [24, 10, 2],
      special: createVoxelBipedProjectile({
        // Hell's Hand: mão azul gigante de garras claras.
        grid: (() => {
          const grid = new VoxelGrid()
          ellipsoid(grid, [0, 0, 0], [5.2, 4.6, 3.6], handDark)
          ellipsoid(grid, [-0.8, 0.8, 1.6], [4.5, 3.9, 2.9], handBlue)
          ellipsoid(grid, [-1.7, 1.9, 3], [3, 2.5, 1.9], handLight)
          for (const [x, len] of [[-4.2, 7.5], [-1.5, 9.6], [1.4, 9.2], [4.2, 7.2]] as const) {
            voxelLine(grid, [x, -2.8, 2.6], [x * 1.22, -2.8 - len * 0.58, 4.2], handBlue, 1.25)
            voxelLine(grid, [x * 1.22, -2.8 - len * 0.58, 4.2], [x * 1.38, -2.8 - len, 5], claw, 0.62)
          }
          voxelLine(grid, [-4.8, -0.6, 2.4], [-8.4, -4.8, 4], handBlue, 1.15)
          voxelLine(grid, [-8.4, -4.8, 4], [-9.8, -7.8, 4.8], claw, 0.6)
          return grid
        })(),
        size,
        colors: ['#8FE3FF', '#5B83E8', '#1D2B6E'],
        joint: 'torso',
        origins: [[0, 0.18, 0.52]],
        range: 0.94,
        spin: 3,
      }),
    }
  )
}

export function createPhantomonVoxelRig() {
  const size = 0.034
  const red = '#C1272D'
  const redBright = '#E23A2E'
  const redDark = '#7E1622'
  const redDeep = '#57101E'
  const grey = '#9AA0A3'
  const greyLight = '#C9CDCE'
  const greyShade = '#6E7478'
  const greyDark = '#454B52'
  const purple = '#4B2A6E'
  const purpleDark = '#2E1A4A'
  const symbol = '#E8E4F5'
  const black = '#0B0B12'
  const cyan = '#35E0E6'
  const cyanBright = '#BFFBFF'
  const gold = '#D9A441'
  const goldLight = '#F6D67C'
  const goldDark = '#9A6B1F'
  const bladeLight = '#FFF3C4'
  const silver = '#C7CDD6'
  const bone = '#D8D2C4'
  const iron = '#3A3548'
  const ironLight = '#6B6480'

  // Manto cinza rasgado que esconde o corpo: alarga para baixo, termina
  // em pontas desiguais e flutua sem pernas, como na arte oficial.
  const torsoGrid = new VoxelGrid()
  const spikeAt = (x: number) => {
    const peaks = [-14, -9, -4, 1, 6, 11, 15]
    const dist = Math.min(...peaks.map((peak) => Math.abs(x - peak)))
    return Math.max(0, 6 - dist * 2)
  }
  for (let x = -17; x <= 17; x++) {
    const bottom = -20 - spikeAt(x)
    for (let y = bottom; y <= 7; y++) {
      const t = (y + 20) / 27
      const halfWidth = 16.5 - t * 5
      if (Math.abs(x) > halfWidth) continue
      const depth = Math.max(1, Math.round(7.5 * Math.sqrt(Math.max(0, 1 - (x / halfWidth) ** 2))))
      for (let z = -depth; z <= depth; z++) {
        let color = grey
        if (z <= -depth + 1) color = redDark
        else if (z >= depth - 1 && Math.abs(x) < 6) color = greyLight
        else if (Math.abs(x) > halfWidth - 2.6) color = z > 0 ? purple : purpleDark
        else if (z <= -depth + 3) color = greyShade
        if (z === depth && [-9, -4, 4, 9].includes(x)) color = greyShade
        if (z === depth && [-11, 11].includes(x)) color = greyDark
        torsoGrid.set(x, y, z, color)
      }
    }
  }
  // Símbolos claros do forro roxo, visíveis nas laterais da frente.
  for (const side of [-1, 1]) {
    const sx = side * 13
    voxelLine(torsoGrid, [sx, -4, 4.6], [sx + side * 2, -8, 3.6], symbol, 0.42)
    voxelLine(torsoGrid, [sx + side * 2, -4, 3.6], [sx, -8, 4.6], symbol, 0.42)
    torsoGrid.set(side * 14, -13, 3, symbol).set(side * 12, -16, 4, symbol)
    voxelLine(torsoGrid, [side * 10, -11, 5.6], [side * 13, -14, 4.2], symbol, 0.4)
  }
  ellipsoid(torsoGrid, [-6, -12, 6.4], [5.5, 7, 1.6], greyShade)
  ellipsoid(torsoGrid, [7, -16, 6.2], [4.5, 5.5, 1.5], greyShade)
  ellipsoid(torsoGrid, [2, -6, 7], [4, 4.5, 1.4], greyLight)
  // Rasgos negros no pano cinza.
  for (const [x, y, z] of [[-7, -9, 6.6], [5, -14, 6.6], [8, -5, 6.2], [-3, -17, 7.2]] as const) {
    voxelLine(torsoGrid, [x, y + 2.2, z], [x + 0.8, y - 2.2, z], black, 0.62)
  }
  // Símbolos claros nas costas da capa vermelha.
  for (const side of [-1, 1]) {
    voxelLine(torsoGrid, [side * 4, -5, -7.4], [side * 8, -10, -6.4], symbol, 0.45)
    voxelLine(torsoGrid, [side * 8, -5, -6.4], [side * 4, -10, -7.4], symbol, 0.45)
    torsoGrid.set(side * 6, -14, -7, symbol).set(0, -8, -7.8, symbol)
  }
  // Manto vermelho sobre os ombros, com pontas caindo na frente.
  ellipsoid(torsoGrid, [0, 7.5, -1.5], [15.5, 6.5, 8], redDark)
  ellipsoid(torsoGrid, [-1, 8.5, -0.5], [14.5, 5.8, 7.5], red)
  ellipsoid(torsoGrid, [-4, 10.5, 2.5], [9, 3.8, 5], redBright)
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 6; i++) {
      const x = side * (8 + i)
      const top = 8 - i * 0.5
      const bottom = -9 + i * 1.7 + (i % 2) * 2.4
      for (let y = Math.ceil(bottom); y <= top; y++) {
        for (let z = 4; z <= 7; z++) {
          let color = red
          if (z === 7 && i < 3) color = redBright
          if (z === 4) color = purpleDark
          if (y < bottom + 1.6) color = redDark
          torsoGrid.set(x, y, z, color)
        }
      }
    }
    // Losango prateado costurado na ponta do manto.
    const dx = side * 10
    torsoGrid.set(dx, 1, 7.6, silver).set(dx - 1, 0, 7.6, silver)
      .set(dx + 1, 0, 7.6, silver).set(dx, -1, 7.6, silver).set(dx, 0, 7.8, redDeep)
  }
  // Colar de corrente dourada com cristal em forma de olho.
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    const x = -7.5 + t * 15
    const y = 5.5 - Math.sin(t * Math.PI) * 6
    ellipsoid(torsoGrid, [x, y, 8.2], [0.85, 0.85, 0.7], i % 2 ? gold : goldDark)
  }
  ellipsoid(torsoGrid, [0, -3.4, 8.6], [3.1, 3.4, 1.7], goldDark)
  ellipsoid(torsoGrid, [0, -3.2, 9.4], [2.6, 2.9, 1.5], '#F4EFE4')
  ellipsoid(torsoGrid, [0, -3.2, 10.6], [1.35, 1.6, 0.8], '#C1272D')
  ellipsoid(torsoGrid, [0, -3.2, 11.2], [0.62, 0.85, 0.5], black)
  torsoGrid.set(-0.8, -1.8, 11.2, cyanBright)

  // Capuz vermelho pontudo, rosto em sombra negra e olhos ciano.
  const headGrid = new VoxelGrid()
  ellipsoid(headGrid, [0, 8, -1], [11.5, 11, 8.4], redDark)
  ellipsoid(headGrid, [-0.7, 8.8, 0], [11, 10.4, 8], red)
  ellipsoid(headGrid, [-3.4, 12, 3], [7.6, 6.4, 5], redBright)
  // Ponta do capuz curvando para trás e pontas laterais caídas.
  voxelLine(headGrid, [1, 16.5, -2], [3.4, 20.5, -5], red, 2.5)
  voxelLine(headGrid, [3.4, 20.5, -5], [5.2, 22.5, -8], redDark, 1.25)
  headGrid.set(5.6, 23, -8.6, redDeep)
  for (const side of [-1, 1]) {
    ellipsoid(headGrid, [side * 10.4, 1.5, 1], [3.2, 7.5, 5.4], red)
    voxelLine(headGrid, [side * 11.4, -3, 2], [side * 12.4, -8.5, 1], redDark, 1.5)
    // Losangos cinza costurados nas laterais do capuz.
    const dx = side * 8.6
    headGrid.set(dx, 11.5, 6.4, silver).set(dx - 1.2, 10.3, 6.8, silver)
      .set(dx + 1.2, 10.3, 6.8, silver).set(dx, 9.1, 6.4, silver).set(dx, 10.3, 7.1, greyDark)
  }
  // Rosto negro sob a aba do capuz.
  ellipsoid(headGrid, [0, 5.2, 5.2], [7.6, 6.8, 3.6], black)
  ellipsoid(headGrid, [0, 10.8, 6.4], [8.2, 2.6, 2.4], redDeep)
  for (const side of [-1, 1]) {
    // Olhos ciano angulares e inclinados, com núcleo claro.
    voxelLine(headGrid, [side * 1.8, 7.6, 8.6], [side * 5.2, 6.2, 8.3], cyan, 0.72)
    voxelLine(headGrid, [side * 2.6, 7.3, 9.1], [side * 4.4, 6.6, 8.8], cyanBright, 0.42)
    headGrid.set(side * 5.9, 5.9, 8, cyan)
  }
  // Emblema prateado da testa: caveira cercada pelo símbolo de perigo.
  ellipsoid(headGrid, [0, 14.8, 7.4], [3.3, 3.5, 1.2], silver)
  ellipsoid(headGrid, [0, 15.1, 8.4], [2, 2.2, 0.9], '#F4EFE4')
  headGrid.set(-0.75, 15.2, 9.2, black).set(0.75, 15.2, 9.2, black)
    .set(0, 14.2, 9.2, black).set(-0.6, 13.4, 9, black).set(0.6, 13.4, 9, black)
  for (const [x, y] of [[0, 18.1], [-3.2, 12.9], [3.2, 12.9]] as const) {
    voxelLine(headGrid, [0, 14.6, 8.2], [x, y, 7.4], silver, 0.95)
    ellipsoid(headGrid, [x, y, 7.2], [1.15, 1.15, 0.8], greyDark)
  }
  const jawGrid = new VoxelGrid().box(-2, -1, 0, 2, 0, 2, black)

  // Mangas cinza rasgadas com mãos esqueléticas de osso.
  const arm = (side: number, wrist: readonly [number, number, number], gripShaft: boolean) => {
    const grid = new VoxelGrid()
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const x = wrist[0] * t
      const y = wrist[1] * t - Math.sin(t * Math.PI) * 1.6
      const z = wrist[2] * t
      const r = 4.6 - t * 1.1 + Math.sin(t * Math.PI) * 0.9
      ellipsoid(grid, [x, y, z], [r, r * 1.08, r * 0.82], i % 3 === 2 ? greyDark : greyShade)
      if (i > 6) ellipsoid(grid, [x, y - r * 0.55, z - 0.6], [r * 0.8, r * 0.7, r * 0.6], purpleDark)
    }
    ellipsoid(grid, [wrist[0] * 0.28, wrist[1] * 0.28 + 2.2, wrist[2] * 0.28 + 2.4], [3.4, 3, 2.2], greyLight)
    // Pontas rasgadas da manga ao redor do pulso.
    for (const [dx, len] of [[-3.4, 5.5], [-1.2, 8], [1.4, 6.4], [3.6, 4.6]] as const) {
      voxelLine(grid, [wrist[0] + dx, wrist[1] + 1.5, wrist[2] - 0.5],
        [wrist[0] + dx * 1.15, wrist[1] + 1.5 - len, wrist[2] - 1], greyShade, 1.05)
    }
    // Mão de osso: palma e dedos longos.
    ellipsoid(grid, wrist, [2.5, 2.9, 2.1], bone)
    ellipsoid(grid, [wrist[0] - side * 0.7, wrist[1] + 1, wrist[2] + 1.2], [1.8, 2, 1.4], '#EFE9DA')
    if (gripShaft) {
      // Dedos enrolados no cabo da foice.
      for (const dy of [1.8, 0.4, -1, -2.4]) {
        voxelLine(grid, [wrist[0] - 2.4, wrist[1] + dy, wrist[2] + 1.8],
          [wrist[0] + 1.6, wrist[1] + dy - 0.5, wrist[2] + 2.3], bone, 0.72)
        voxelLine(grid, [wrist[0] + 1.6, wrist[1] + dy - 0.5, wrist[2] + 2.3],
          [wrist[0] + 2.7, wrist[1] + dy - 1.6, wrist[2] + 0.4], bone, 0.62)
      }
      voxelLine(grid, [wrist[0] - 2.6, wrist[1] + 2.4, wrist[2] - 0.4],
        [wrist[0] - 3.8, wrist[1] - 0.6, wrist[2] + 1.6], bone, 0.75)
    } else {
      for (const [dx, len] of [[-2.2, 6.4], [-0.7, 7.6], [0.9, 7], [2.4, 5.6]] as const) {
        voxelLine(grid, [wrist[0] + dx, wrist[1] - 2.2, wrist[2] + 0.8],
          [wrist[0] + dx * 1.25, wrist[1] - 2.2 - len * 0.62, wrist[2] + 1.6], bone, 0.72)
        voxelLine(grid, [wrist[0] + dx * 1.25, wrist[1] - 2.2 - len * 0.62, wrist[2] + 1.6],
          [wrist[0] + dx * 1.05, wrist[1] - 2.2 - len, wrist[2] + 2.6], bone, 0.55)
      }
      voxelLine(grid, [wrist[0] + side * 2.4, wrist[1] - 0.4, wrist[2] + 0.6],
        [wrist[0] + side * 4.4, wrist[1] - 4.4, wrist[2] + 1.8], bone, 0.75)
    }
    return grid
  }

  // Foice gigante dourada (Soul Chopper): cabo com faixas negras, lâmina
  // crescente enorme e corrente terminando na bola de ferro espinhosa.
  const scytheGrid = new VoxelGrid()
  voxelLine(scytheGrid, [-2, -14, -1], [10, 36, -1], goldDark, 1.45)
  voxelLine(scytheGrid, [-2.7, -13.4, -0.2], [9.3, 35.4, -0.2], gold, 0.9)
  for (const t of [0.08, 0.3, 0.52, 0.74, 0.92]) {
    const x = -2 + 12 * t
    const y = -14 + 50 * t
    ellipsoid(scytheGrid, [x, y, -1], [1.85, 1.85, 1.85], black)
    ellipsoid(scytheGrid, [x - 0.7, y + 0.7, 0.2], [0.8, 0.8, 0.8], goldLight)
  }
  // Ponteira acima da lâmina e encaixe rebitado.
  voxelLine(scytheGrid, [10, 36, -1], [12.6, 41.5, -1], goldLight, 0.95)
  scytheGrid.set(13, 42.4, -1, bladeLight)
  ellipsoid(scytheGrid, [10, 35.4, -1], [3.4, 3.8, 2.3], goldDark)
  scytheGrid.set(8.4, 37, 0.8, silver).set(11.6, 33.8, 0.8, silver)
  // Lâmina crescente: arco externo dourado e fio interno claro.
  const bladePoint = (t: number): [number, number] => {
    const x = (1 - t) ** 2 * 10 + 2 * (1 - t) * t * 36 + t ** 2 * 31
    const y = (1 - t) ** 2 * 36 + 2 * (1 - t) * t * 37 + t ** 2 * 11
    return [x, y]
  }
  for (let i = 0; i <= 42; i++) {
    const t = i / 42
    const [x, y] = bladePoint(t)
    const thick = 13.5 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.98)) ** 0.7 * (1 - t * 0.5)
    const ix = x - thick * 0.72
    const iy = y - thick * 0.42
    voxelLine(scytheGrid, [x, y, -1], [ix, iy, -1], gold, 1.25)
    voxelLine(scytheGrid, [x - thick * 0.3, y - thick * 0.18, -0.1],
      [ix + thick * 0.16, iy + thick * 0.1, -0.1], goldLight, 0.8)
    scytheGrid.set(ix, iy, 0.1, bladeLight)
    if (i % 6 === 0) scytheGrid.set(x, y, 0.1, bladeLight)
  }
  // Corrente do cabo até a bola de ferro, caindo em arco na frente.
  const chainPoint = (t: number): [number, number, number] => [
    (1 - t) ** 2 * -2 + 2 * (1 - t) * t * -24 + t ** 2 * -38,
    (1 - t) ** 2 * -14 + 2 * (1 - t) * t * -6 + t ** 2 * -2,
    1.5 + Math.sin(t * Math.PI) * 1.6,
  ]
  for (let i = 0; i <= 26; i++) {
    const [x, y, z] = chainPoint(i / 26)
    ellipsoid(scytheGrid, [x, y, z], [0.95, 0.95, 0.8], i % 2 ? goldDark : ironLight)
    if (i % 2 === 0) scytheGrid.set(x - 0.4, y + 0.5, z + 0.7, goldLight)
  }
  // Bola de ferro espinhosa (Diabolic Star).
  const ball: [number, number, number] = [-44, -2.5, 2]
  ellipsoid(scytheGrid, ball, [5.4, 5.4, 5], iron)
  ellipsoid(scytheGrid, [ball[0] - 1.7, ball[1] + 1.9, ball[2] + 2.9], [3.5, 3.3, 2.4], ironLight)
  ellipsoid(scytheGrid, [ball[0] - 2, ball[1] + 2.4, ball[2] + 3.6], [1.4, 1.3, 1], silver)
  for (const [dx, dy, dz] of [
    [0, 1, 0.2], [0.8, 0.65, 0.3], [1, -0.15, 0.2], [0.65, -0.8, 0.3],
    [-0.1, -1, 0.2], [-0.85, -0.6, 0.3], [-1, 0.25, 0.2], [-0.6, 0.85, 0.3],
    [0.35, 0.35, 1], [-0.45, -0.3, 1],
  ] as const) {
    voxelLine(scytheGrid,
      [ball[0] + dx * 3.6, ball[1] + dy * 3.6, ball[2] + dz * 3.4],
      [ball[0] + dx * 7, ball[1] + dy * 7, ball[2] + dz * 6.4], ironLight, 0.85)
    scytheGrid.set(ball[0] + dx * 7.5, ball[1] + dy * 7.5, ball[2] + dz * 6.8, silver)
  }
  voxelRing(scytheGrid, [ball[0] + 0.6, ball[1] - 0.4, ball[2] + 4.4], [1.7, 1.7], gold)

  return createVoxelBipedRig(
    (body, add) => {
      const t = named(add(body, [0, 30, 0], torsoGrid), 'tattered-robe')
      const h = add(t, [0, 8, 0.5], headGrid)
      const jaw = add(h, [0, -0.6, 6.4], jawGrid)
      const right = add(t, [11, 3, 2], arm(1, [10, -12, 6], true))
      named(add(right, [10, -12, 6], scytheGrid), 'soul-scythe')
      const left = add(t, [-11, 3, 2], arm(-1, [-7.5, -14, 6], false))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [right, left],
        legs: [new Group(), new Group()],
      }
    },
    {
      voxelSize: size,
      propScale: 2.2,
      mouth: [0, -0.4, 9.6],
      chest: [0, 16, 11],
      grip: [21, -9, 10],
      special: createVoxelBipedProjectile({
        // Soul Chopper: crescente dourada com chama de alma roxa.
        grid: (() => {
          const grid = new VoxelGrid()
          for (let i = 0; i <= 26; i++) {
            const t = i / 26
            const x = (1 - t) ** 2 * -8 + 2 * (1 - t) * t * 2 + t ** 2 * 9
            const y = (1 - t) ** 2 * 7 + 2 * (1 - t) * t * 10 + t ** 2 * -6
            const thick = 3.6 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.9)) ** 0.8
            voxelLine(grid, [x, y, 0], [x - thick * 0.5, y - thick * 0.62, 0], gold, 0.95)
            grid.set(x - thick * 0.5, y - thick * 0.62, 0.8, bladeLight)
          }
          ellipsoid(grid, [-6.5, -3.5, 0], [3.4, 4.2, 2.8], purpleDark)
          ellipsoid(grid, [-7.2, -2.4, 1.4], [2.5, 3.2, 2], purple)
          voxelLine(grid, [-6.5, 0.2, 0.6], [-8.6, 4.6, 0.4], '#8B5CF6', 1)
          grid.set(-7.8, -2.2, 3.2, cyanBright).set(-5.6, -2.2, 3.2, cyanBright)
          return grid
        })(),
        size,
        colors: ['#F6D67C', '#8B5CF6', '#2E1A4A'],
        joint: 'hand',
        origins: [[0, -0.3, 0.46]],
        range: 0.98,
        spin: 7,
      }),
    }
  )
}

export function createUnimonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): unicórnio alado da referência
  // composta — corpo branco musculoso, máscara vermelha com visor ciano e
  // chifre central alto, orelhas longas brancas de ponta dourada, crina e
  // cauda douradas espetadas, asas negras enormes rasgadas/costuradas,
  // cascos negros com rebites e chamas douradas nos boletos.
  const size = 0.038
  const white = '#F4F1EA'
  const whiteLight = '#FFFFFF'
  const shade = '#D9DEE6'
  const shadeDeep = '#B9C2CF'
  const red = '#D92323'
  const redDark = '#A5121B'
  const redLight = '#F0442E'
  const gold = '#F2B705'
  const goldLight = '#FFD23F'
  const goldDeep = '#D98E04'
  const wingDark = '#2E343C'
  const wingMid = '#454E59'
  const wingLight = '#66707C'
  const hoof = '#24262B'
  const hoofLight = '#454A52'
  const cyan = '#39D5E8'
  const scar = '#B07A5A'
  const dark = '#1C1E24'

  // Corpo de cavalo: peito, barriga e garupa arredondados, pescoço
  // subindo em diagonal até a cabeça.
  const hips = new VoxelGrid()
  ellipsoid(hips, [0, 1, -1], [8.2, 8, 17.5], white)
  ellipsoid(hips, [0, 2, 11], [7.8, 8.4, 8], whiteLight)
  ellipsoid(hips, [0, 2.5, -12], [8.4, 8.4, 8], white)
  ellipsoid(hips, [0, -4.5, -1], [7.2, 4.8, 13], shade)
  ellipsoid(hips, [0, 5, 14], [6.8, 6.8, 6.5], white)
  ellipsoid(hips, [0, 8.5, 17.5], [6, 6.2, 5.5], whiteLight)
  ellipsoid(hips, [0, 11, 20], [5.2, 5.4, 4.8], white)
  for (const side of [-1, 1]) {
    // Ombro e coxa musculosos, sombreamento lateral.
    ellipsoid(hips, [side * 6.2, 0, 10], [3.4, 7, 5.5], white)
    ellipsoid(hips, [side * 6.6, 1, -13], [3.6, 7.4, 6], white)
    ellipsoid(hips, [side * 7.8, -3, -1], [1.6, 4.5, 11], shade)
    // Cicatrizes marrons costuradas no flanco e no peito.
    voxelLine(hips, [side * 8.4, 3, 4], [side * 8.2, 0, 7], scar)
    voxelLine(hips, [side * 8.5, 1.5, 5.5], [side * 8.3, 2.5, 4.2], scar)
    voxelLine(hips, [side * 7.6, 5, 13], [side * 6.8, 2, 15.5], scar)
  }
  // Crina dourada espetada descendo pela nuca/pescoço até a cernelha,
  // em chamas separadas que caem para os lados.
  const maneSpikes: Array<[number, number, number, number]> = [
    // [y, z, altura, abertura]
    [17, 18, 9, 4], [14.5, 15.5, 10, 5], [12, 13, 10, 5.5],
    [9.5, 10.5, 9, 5.5], [8, 7.5, 8, 5], [7, 4.5, 7, 4.5],
  ]
  for (const [y, z, height, spread] of maneSpikes) {
    voxelLine(hips, [0, y, z], [0, y + height, z - 2.5], gold, 2.2)
    voxelLine(hips, [0, y + height * 0.55, z - 1.4], [0, y + height + 1.5, z - 3.2], goldLight, 0.9)
    for (const side of [-1, 1]) {
      voxelLine(hips, [side * 2, y - 1, z], [side * spread, y + height * 0.62, z - 2], goldDeep, 1.6)
      voxelLine(hips, [side * spread, y + height * 0.62, z - 2], [side * (spread + 1), y + height * 0.28, z - 2.6], gold, 0.8)
    }
  }

  // Cabeça: crânio e focinho brancos sob a máscara.
  const head = new VoxelGrid()
  ellipsoid(head, [0, 2, -1], [5.6, 6, 6.2], white)
  ellipsoid(head, [0, 0, 4.5], [4.9, 4.8, 5.5], whiteLight)
  ellipsoid(head, [0, -1.2, 9], [4.1, 3.7, 4.6], white)
  ellipsoid(head, [0, -2.2, 12], [3.4, 2.8, 2.6], '#EDE6DA')
  for (const side of [-1, 1]) {
    // Bochechas, narinas e boca com dentinhos.
    ellipsoid(head, [side * 4.4, -1.5, 3], [2, 3.4, 4.2], shade)
    head.box(side * 1.7, -0.5, 14.2, side * 2.5, 0.4, 14.5, dark)
    voxelLine(head, [side * 3.8, -3.4, 9], [side * 2.4, -3.9, 12.6], '#8A7F78')
  }
  head.box(-2, -3.8, 13.4, 2, -3.8, 14, '#6E625C')
  for (const x of [-2, -1, 0, 1, 2]) head.set(x, -4.6, 13.6, whiteLight)

  // Máscara vermelha (peça-assinatura): capacete sobre os olhos com
  // visor ciano, chifre central altíssimo e orelhas longas de ponta
  // dourada ladeando o chifre.
  const mask = new VoxelGrid()
  ellipsoid(mask, [0, 5, 0.5], [6.3, 4.9, 6.8], red)
  ellipsoid(mask, [0, 7.5, -0.5], [5.2, 3.2, 5.4], redLight)
  ellipsoid(mask, [0, 3.4, 6], [5.7, 4.2, 2.8], red)
  mask.box(-5, 0.5, 5.5, 5, 2, 7.5, redDark)
  for (const side of [-1, 1]) {
    // Protetores laterais descendo pelas bochechas, com rebites.
    ellipsoid(mask, [side * 5.8, 1.5, 2.5], [1.9, 4.6, 4.6], red)
    ellipsoid(mask, [side * 6.2, 4.5, 4.5], [1.4, 2.8, 2.6], redLight)
    mask.set(side * 7.2, 0, 5, dark).set(side * 7.2, 3.5, 6, dark)
    // Orelha longa branca subindo para fora, ponta dourada.
    voxelLine(mask, [side * 3.6, 7, -1.5], [side * 7, 16, -3], white, 1.4)
    voxelLine(mask, [side * 7, 16, -3], [side * 8.8, 21.5, -3.6], whiteLight, 1.0)
    voxelLine(mask, [side * 8.8, 21.5, -3.6], [side * 9.7, 25, -4], gold, 0.7)
    voxelLine(mask, [side * 4.4, 8.5, 0.2], [side * 7.6, 16.5, -1.2], '#E8B7B0', 0.45)
  }
  // Visor ciano horizontal com moldura escura.
  mask.box(-3.8, 3.6, 8.2, 3.8, 5.4, 8.6, dark)
  mask.box(-3, 4.1, 8.8, 3, 5, 9, cyan)
  mask.box(-3, 4.9, 9.1, 3, 5.1, 9.1, '#BFF6FF')
  mask.set(-5.6, 1.4, 7.6, dark).set(5.6, 1.4, 7.6, dark)
  // Chifre central vermelho, afunilando até a ponta.
  for (let i = 0; i <= 15; i++) {
    const half = Math.max(0, Math.round(3 - i * 0.19))
    const z = 2.6 - i * 0.09
    mask.box(-half, 8 + i, z - half * 0.7, half, 8 + i, z + half * 0.7, i < 5 ? redDark : red)
    if (half > 0) mask.set(0, 8 + i, z + half * 0.7 + 0.6, redLight)
  }
  mask.set(0, 24.2, 1.2, redLight)

  // Mandíbula branca com dentes inferiores.
  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -1, 4.5], [3.7, 2.1, 5.2], white)
  ellipsoid(jawGrid, [0, -1.8, 8.5], [3, 1.7, 2.6], shade)
  for (const x of [-2, 0, 2]) jawGrid.set(x, 0.6, 9.4, whiteLight)

  // Perna dianteira: braço musculoso, canela fina, chama dourada no
  // boleto e casco negro com rebites.
  const frontLeg = () => {
    const leg = new VoxelGrid()
    ellipsoid(leg, [0, -4, 0], [3.7, 7, 4.2], white)
    ellipsoid(leg, [0, -10, 0.4], [3, 4.6, 3.4], whiteLight)
    ellipsoid(leg, [0, -15, 0.2], [2.5, 4.4, 2.8], white)
    ellipsoid(leg, [0, -18, 0.4], [2.7, 2.2, 3], shade)
    voxelLine(leg, [2.8, -7, 2.6], [2.4, -12, 2.8], scar)
    // Chama dourada atrás do boleto.
    voxelLine(leg, [0, -17, -2.4], [0, -12.5, -4.6], gold, 1.25)
    voxelLine(leg, [0, -12.5, -4.6], [0.8, -10, -5.2], goldLight, 0.65)
    for (const side of [-1, 1]) {
      voxelLine(leg, [side * 1.6, -17.5, -2], [side * 3, -13.5, -3.6], goldDeep, 0.9)
    }
    // Casco negro largo com rebites prateados.
    ellipsoid(leg, [0, -20.2, 0.8], [3.2, 2.3, 3.8], hoof)
    leg.box(-2.6, -21.6, -0.6, 2.6, -19.4, 4, hoof)
    leg.box(-2.6, -19.6, 3.8, 2.6, -18.7, 4.5, hoofLight)
    for (const x of [-1.7, 0, 1.7]) leg.set(x, -20.4, 4.7, '#9AA3AD')
    return leg
  }
  // Perna traseira: coxa enorme, jarrete e o mesmo casco.
  const rearLeg = () => {
    const leg = new VoxelGrid()
    ellipsoid(leg, [0, -3.5, -0.5], [4.3, 7.6, 5.4], white)
    ellipsoid(leg, [0, -9.5, -1.6], [3.2, 4.8, 3.8], whiteLight)
    voxelLine(leg, [0, -11, -2], [0, -16, 0], white, 2.5)
    ellipsoid(leg, [0, -17.8, 0.4], [2.7, 2.2, 3], shade)
    voxelLine(leg, [3.4, -6, 2.8], [3, -11, 1.6], scar)
    voxelLine(leg, [0, -17, -2.4], [0, -12, -5], gold, 1.35)
    voxelLine(leg, [0, -12, -5], [-0.8, -9.5, -5.6], goldLight, 0.7)
    for (const side of [-1, 1]) {
      voxelLine(leg, [side * 1.6, -17.5, -2], [side * 3.2, -13, -4], goldDeep, 0.95)
    }
    ellipsoid(leg, [0, -20.2, 0.8], [3.2, 2.3, 3.8], hoof)
    leg.box(-2.6, -21.6, -0.6, 2.6, -19.4, 4, hoof)
    leg.box(-2.6, -19.6, 3.8, 2.6, -18.7, 4.5, hoofLight)
    for (const x of [-1.7, 0, 1.7]) leg.set(x, -20.4, 4.7, '#9AA3AD')
    return leg
  }

  // Asa negra enorme: penas longas varrendo para cima/fora/trás, borda
  // inferior rasgada em pontas, furos e costuras como na referência.
  const wing = (side: number) => {
    const grid = new VoxelGrid()
    const span = 26
    for (let i = 0; i <= span; i++) {
      const t = i / span
      const top = i < 18 ? Math.round(8 + 21 * (i / 18) ** 0.8) : Math.round(29 - (i - 18) * 0.95)
      let chord = Math.round(7 + 15 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)))
      if (i % 5 === 3) chord -= 4
      if (i % 7 === 5) chord -= 3
      const bottom = top - Math.max(3, chord)
      const z = -Math.round(i * 0.38)
      for (let y = bottom; y <= top; y++) {
        const edge = y >= top - 2
        const featherLine = i % 4 === 0 && y < top - 3
        const color = edge ? wingLight : featherLine ? wingDark : (i + y) % 5 === 0 ? wingMid : wingDark
        grid.set(side * i, y, z, color)
        if (i < 7 && y > bottom + 2) grid.set(side * i, y, z + 1, wingMid)
      }
      // Ponta de pena primária descendo além da borda rasgada.
      if (i >= 14 && i % 3 === 2) {
        voxelLine(grid, [side * i, bottom + 1, z], [side * (i + 1), bottom - 3.5, z - 1], wingDark, 0.85)
      }
    }
    // Ombro da asa e costuras/furos.
    ellipsoid(grid, [side * 1, 3, 0], [3.4, 5, 3], wingMid)
    for (const [x, y] of [[13, 12], [18, 10], [21, 14], [10, 7]] as const) {
      const z = -Math.round(x * 0.38) + 0.6
      voxelLine(grid, [side * (x - 1.4), y, z], [side * (x + 1.4), y + 0.8, z], '#98A2AC')
      grid.set(side * x, y + 1.6, z, '#98A2AC')
    }
    for (const [x, y] of [[16, 16], [22, 9], [12, 15]] as const) {
      grid.clear(side * x, y, -Math.round(x * 0.38))
      grid.clear(side * x, y + 1, -Math.round(x * 0.38))
    }
    return grid
  }

  // Cauda dourada longa e ondulada, em chamas que afinam na ponta.
  const tail = new VoxelGrid()
  const tailCurve: Array<[number, number, number, number]> = [
    // [x, y, z, raio]
    [0, 0, -1, 3], [1.4, -4, -3.5, 3.2], [2.8, -9, -5, 3],
    [2.6, -14, -5.5, 2.6], [1, -18.5, -5, 2.2], [-0.8, -22, -4, 1.7],
  ]
  tailCurve.forEach(([x, y, z, r], index) => {
    ellipsoid(tail, [x, y, z], [r, r + 2.2, r], index % 2 ? goldDeep : gold)
  })
  voxelLine(tail, [-0.8, -22, -4], [-2.2, -25.5, -3], goldLight, 0.95)
  voxelLine(tail, [2.8, -9, -6.5], [5.6, -15, -7], goldLight, 0.85)
  voxelLine(tail, [1, -18.5, -6.4], [-2.2, -23, -6.6], gold, 0.8)

  // Holy Shot: esfera de luz disparada do chifre, com raios dourados.
  const holyShot = new VoxelGrid()
  ellipsoid(holyShot, [0, 0, 0], [3.4, 3.4, 3.4], cyan)
  ellipsoid(holyShot, [0, 0, 1.4], [2.4, 2.4, 2.2], '#DFFBFF')
  ellipsoid(holyShot, [0, 0, 3], [1.3, 1.3, 1.3], '#FFFFFF')
  for (const [x, y] of [[0, 6], [0, -6], [6, 0], [-6, 0], [4.4, 4.4], [-4.4, -4.4]] as const) {
    voxelLine(holyShot, [x * 0.45, y * 0.45, -0.5], [x, y, -1.5], goldLight, 0.75)
  }

  return createVoxelWolfRig(
    size,
    ['#FFFFFF', cyan, goldLight],
    (body, add) => {
      const hGrid = add(body, [0, 22, -3], hips)
      const headGroup = add(hGrid, [0, 12.5, 21], head)
      named(add(headGroup, [0, 0, 0], mask), 'masked-horn')
      const jaw = add(headGroup, [0, -3.6, 3.5], jawGrid)
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -19, 6],
        mouth: [0, -4.5, 15.5],
        guard: [0, 34, 34],
        front: [add(hGrid, [5.6, 0, 11.5], frontLeg()), add(hGrid, [-5.6, 0, 11.5], frontLeg())],
        rear: [add(hGrid, [6, 0, -13], rearLeg()), add(hGrid, [-6, 0, -13], rearLeg())],
        tail: add(hGrid, [0, 5, -17.5], tail),
        wings: [add(hGrid, [6.5, 8, 4], wing(1)), add(hGrid, [-6.5, 8, 4], wing(-1))],
      }
    },
    { grid: holyShot, anchor: [0, 38, 24], travel: 0.66 },
    { propScale: 2 }
  )
}

export function createFrigimonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): boneco de neve gigante da
  // referência composta — cabeça redonda de orelhinhas de urso, olhos de
  // carvão com brilho, narizinho preto, barrigão redondo com dois botões
  // vermelhos, braços enormes caindo até perto do chão com mãos de luva,
  // pernas curtas e pés ovais gigantes, sombreamento azul-gelo nas bordas.
  const size = 0.038
  const snow = '#F4FAFF'
  const snowBright = '#FFFFFF'
  const ice = '#D6ECF9'
  const shade = '#A9CFE8'
  const shadeDeep = '#7FB2D9'
  const coal = '#1B1E2A'
  const coalLight = '#343A4E'
  const red = '#E5322D'
  const redLight = '#FF7A5C'
  const redDark = '#9E1616'
  const cyan = '#7FE3FF'

  // Barrigão: esfera enorme com peito/ombros arredondados e sombreamento
  // azul-gelo nas laterais, costas e parte baixa.
  const torso = new VoxelGrid()
  ellipsoid(torso, [0, 6, 0], [13, 11, 10], snow)
  ellipsoid(torso, [0, 13, 0.5], [11, 7, 9], snowBright)
  ellipsoid(torso, [0, 9, 4.5], [10.5, 9, 6.5], snowBright)
  ellipsoid(torso, [0, -1, -2], [11.5, 6, 8.5], ice)
  ellipsoid(torso, [0, 1, -7.5], [10, 6, 4], ice)
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 11, 6, -1], [3.2, 9, 8], ice)
    ellipsoid(torso, [side * 12.2, 2, 1], [1.8, 6, 6], shade)
    ellipsoid(torso, [side * 9.5, 15.5, 2], [4.5, 4, 5], snow)
    // Cristais de gelo discretos brilhando no pelo de neve.
    torso.set(side * 7.5, 3.5, 8.8, cyan).set(side * 8.5, 12, 7.8, cyan)
    torso.set(side * 5.5, -2.5, 7.6, cyan)
  }
  // Dois botões vermelhos redondos no peito/barriga, com aro escuro e brilho.
  for (const [y, z] of [[12.5, 9.8], [6, 10.8]] as const) {
    ellipsoid(torso, [0, y, z - 1.1], [2.45, 2.45, 1.5], redDark)
    ellipsoid(torso, [0, y, z], [2.25, 2.25, 1.6], red)
    torso.set(-0.8, y + 0.9, z + 1.6, redLight)
  }

  // Cabeça redonda com orelhinhas de urso e bochechas de neve.
  const head = new VoxelGrid()
  ellipsoid(head, [0, 5, 0], [9.5, 7.5, 8], snow)
  ellipsoid(head, [0, 7, 3], [8, 5.5, 5.5], snowBright)
  ellipsoid(head, [0, 1.5, 3.5], [7.5, 4, 5], snowBright)
  ellipsoid(head, [0, 1.5, -5.5], [8, 4.5, 3.5], ice)
  for (const side of [-1, 1]) {
    // Orelha redonda com interior azul-gelo.
    ellipsoid(head, [side * 6.5, 11.5, -1], [3.4, 3.8, 2.8], snow)
    ellipsoid(head, [side * 6.5, 11.8, 1.4], [1.5, 1.9, 1], shade)
    ellipsoid(head, [side * 8.6, 3.5, 0], [1.7, 4.4, 5], ice)
    head.set(side * 7.5, 9, 5.4, cyan)
  }
  // Rosto de carvão (peça-assinatura): olhos ovais enormes com brilho e
  // narizinho preto no centro.
  const face = new VoxelGrid()
  for (const side of [-1, 1]) {
    ellipsoid(face, [side * 4.2, 7, 7.8], [1.6, 2.4, 1.2], coal)
    face.set(side * 3.7, 8.2, 8.9, snowBright)
  }
  ellipsoid(face, [0, 4.2, 9.8], [1.3, 1.6, 1], coal)
  // Queixo de neve que acompanha a animação de comer.
  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -1.2, 2.5], [4.6, 2.2, 3.6], ice)
  ellipsoid(jawGrid, [0, -0.4, 4.6], [3.4, 1.4, 2], snowBright)

  // Braço enorme caindo ao lado do barrigão, mão de luva gigante com
  // polegar e sulcos de dedos.
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [side * 0.5, -2, 0], [4.8, 6, 4.8], snow)
    ellipsoid(grid, [side * 2, -9, 0.5], [5.2, 7.5, 5.2], snow)
    ellipsoid(grid, [side * 3, -16, 1], [5.6, 6.5, 5.4], snowBright)
    ellipsoid(grid, [side * 3.5, -21.5, 2.5], [6.2, 6.2, 5.8], snowBright)
    ellipsoid(grid, [side * 3.5, -21.5, 7.2], [4.6, 4.6, 1.4], snowBright)
    ellipsoid(grid, [side * -3.4, -13, 0], [1.8, 10, 4.4], shade)
    ellipsoid(grid, [side * 5.5, -14, -2], [2.4, 9, 3.4], ice)
    ellipsoid(grid, [side * 6.5, -21, 0], [2, 5, 4.4], shade)
    // Polegar voltado para dentro/frente.
    ellipsoid(grid, [side * -3.6, -20, 1.8], [2.2, 4.6, 2.6], snow)
    ellipsoid(grid, [side * -4.4, -23.5, 2.2], [1.8, 2.6, 2.2], snowBright)
    grid.set(side * 4, -8, 5.4, cyan)
    return grid
  }

  // Perna curta e grossa com pé oval gigante e sulcos de dedos.
  const leg = () => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -3.5, 0], [5.8, 6, 5.8], snow)
    ellipsoid(grid, [0, -8, 1], [5.4, 4.5, 5.6], ice)
    ellipsoid(grid, [0, -11, 3.5], [6.8, 3.4, 7.8], snowBright)
    ellipsoid(grid, [0, -12.6, 4], [5.8, 1.6, 7], shade)
    for (const dx of [-2.2, 2.2]) {
      voxelLine(grid, [dx, -10, 10.6], [dx, -13, 9.8], shade)
    }
    grid.set(0, -9.2, 10.8, cyan)
    return grid
  }

  // Subzero Ice Punch: punho de gelo gigante com nós dos dedos e
  // espinhos de cristal.
  const icePunch = new VoxelGrid()
  ellipsoid(icePunch, [0, 0, 0], [5.4, 5, 5], ice)
  ellipsoid(icePunch, [-1, 1, 2.4], [4.4, 4, 3.4], snowBright)
  for (const x of [-3.6, -1.2, 1.2, 3.6]) {
    ellipsoid(icePunch, [x, 2.6, 4.6], [1.5, 1.7, 1.8], snow)
  }
  ellipsoid(icePunch, [-5.4, -1.6, 2.6], [2, 3, 2.4], snow)
  for (const [x, y] of [[0, 7.5], [6.5, 3], [-6.5, 3], [4.5, -5.5], [-4.5, -5.5]] as const) {
    voxelLine(icePunch, [x * 0.5, y * 0.5, -1], [x, y, -2.5], cyan, 0.8)
  }
  icePunch.set(0, 0, 6.2, cyan).set(-2, -2.5, 5.4, cyan).set(2.4, -1, 5.6, cyan)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 16, 0], torso)
      const h = add(t, [0, 19, 1], head)
      named(add(h, [0, 0, 0], face), 'coal-face')
      const jaw = add(h, [0, 0.5, 4], jawGrid)
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [13, 13, 0.5], arm(1)), add(t, [-13, 13, 0.5], arm(-1))],
        legs: [add(body, [6.5, 14, 0], leg()), add(body, [-6.5, 14, 0], leg())],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 3, 9.5],
      chest: [0, 28, 11.5],
      grip: [16.5, -8.5, 3],
      special: createVoxelBipedProjectile({
        grid: icePunch,
        size,
        colors: ['#FFFFFF', '#BAE6FD', '#38BDF8'],
        joint: 'hand',
        origins: [[0, -0.35, 0.42]],
        range: 0.92,
        spin: 3,
      }),
    }
  )
}

export function createMojyamonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): yeti peludo da folha de
  // referência oficial do anime + arte do Reference Book — pelo branco
  // desgrenhado com sombreamento lavanda e bordas serrilhadas, orelhas
  // redondas roxas de interior rosa, tufo em estrela roxa na testa,
  // crista espetada, olhos âmbar, focinho de bigode com bocão de dentes
  // serrilhados, barba oval enorme na frente, braços longos com mãos
  // gigantes cor de pele de unhas rosas (uma segurando o osso
  // bumerangue), pernas curtas e pés enormes com dedos e unhas rosas.
  const size = 0.038
  const fur = '#F4F6FF'
  const furBright = '#FFFFFF'
  const furShade = '#C6C9EA'
  const furDeep = '#9A9BD2'
  const purple = '#7B6FC9'
  const purpleDark = '#554E96'
  const pink = '#F2A7BB'
  const pinkDeep = '#DE7E9C'
  const skin = '#F2B98A'
  const skinLight = '#F9D2A8'
  const skinShade = '#DE9A68'
  const amber = '#E8862E'
  const dark = '#26222E'
  const mouthRed = '#C22E2E'
  const tongue = '#E2607A'
  const ivory = '#FFF6DC'
  const bone = '#F3E7C8'
  const boneShade = '#D9C69A'

  // Tufo de pelo espetado: cone curto apontando para fora/baixo, usado
  // nas bordas serrilhadas do corpo, bochechas, crista e bainha.
  const tuft = (grid: VoxelGrid, from: [number, number, number], to: [number, number, number], color: string) => {
    voxelLine(grid, from, to, color, 1.15)
    voxelLine(grid, [
      from[0] + (to[0] - from[0]) * 0.45,
      from[1] + (to[1] - from[1]) * 0.45,
      from[2] + (to[2] - from[2]) * 0.45,
    ], to, color, 0.55)
  }

  // Corpo ovo peludo com barba/barriga oval clara na frente e
  // sombreamento lavanda nas laterais, costas e parte baixa.
  const torso = new VoxelGrid()
  ellipsoid(torso, [0, 7, 0], [14.5, 12, 10.5], fur)
  ellipsoid(torso, [0, 14, 1], [11.5, 7, 9], furBright)
  ellipsoid(torso, [0, -2, -2], [11.5, 6, 8.5], furShade)
  ellipsoid(torso, [0, 2, -7.5], [10, 8, 4], furShade)
  // Barba oval: desce do peito até a ponta perto das pernas.
  ellipsoid(torso, [0, 8, 5.5], [9, 10, 6], furBright)
  ellipsoid(torso, [0, 1, 6.5], [7.5, 7, 5], furBright)
  ellipsoid(torso, [0, -4.5, 5.5], [4.5, 4.5, 4], fur)
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 11.5, 7, -1], [3.4, 10, 8], furShade)
    ellipsoid(torso, [side * 12.6, 2, 1], [1.9, 7, 6], furDeep)
    ellipsoid(torso, [side * 10, 16, 2], [4.5, 4.5, 5], fur)
    // Bainha serrilhada do pelo nas laterais e embaixo.
    for (const [y, len] of [[12, 3], [7, 4], [2, 4], [-3, 3]] as const) {
      tuft(torso, [side * 12.5, y, 2], [side * (12.5 + len * 0.7), y - len, 2.5], furShade)
      tuft(torso, [side * 12, y - 2, -4], [side * (12 + len * 0.7), y - 2 - len, -4.5], furDeep)
    }
    tuft(torso, [side * 8, -6, 3], [side * 9.5, -10.5, 3.5], furShade)
    tuft(torso, [side * 4, -7, 5], [side * 4.5, -11, 5.5], fur)
    tuft(torso, [side * 9, -5, -5], [side * 10.5, -9.5, -6], furDeep)
  }
  tuft(torso, [0, -7.5, 5], [0, -12, 5.5], furBright)

  // Cabeça fundida ao corpo: crista espetada, orelhas redondas e
  // bochechas peludas caindo dos lados do focinho.
  const head = new VoxelGrid()
  ellipsoid(head, [0, 6, 0], [11, 9, 9], fur)
  ellipsoid(head, [0, 9, 3], [9, 6, 6], furBright)
  ellipsoid(head, [0, 2, -5.5], [9, 6, 4], furShade)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 9.5, 4, 0], [2.6, 7, 7], furShade)
    // Orelha redonda: topo roxo escuro, interior rosa.
    ellipsoid(head, [side * 7.5, 13.5, -1], [3.8, 4.2, 3], fur)
    ellipsoid(head, [side * 7.5, 14.8, -0.6], [3.4, 3, 2.8], purpleDark)
    ellipsoid(head, [side * 7.5, 13.2, 1.6], [1.9, 2.4, 1.2], pink)
    ellipsoid(head, [side * 7.5, 12.6, 2.2], [1.2, 1.5, 0.9], pinkDeep)
    // Bochecha peluda longa caindo ao lado da boca.
    ellipsoid(head, [side * 8, -1, 3.5], [3.2, 6.5, 4.5], fur)
    tuft(head, [side * 8.5, -5, 4], [side * 9.5, -10, 4.5], furShade)
    tuft(head, [side * 6.5, -6, 5.5], [side * 7, -10.5, 6], fur)
    // Espetos laterais da crista e da juba.
    tuft(head, [side * 9, 11, -2], [side * 14, 13.5, -3], fur)
    tuft(head, [side * 10, 8, -3], [side * 15, 8.5, -4], furShade)
    tuft(head, [side * 10.5, 4, -3], [side * 15, 2.5, -4], furDeep)
    tuft(head, [side * 4.5, 14, -2], [side * 6.5, 19, -3], furBright)
  }
  // Crista espetada no topo.
  tuft(head, [0, 14.5, -1], [0, 20.5, -2], furBright)
  tuft(head, [-2.5, 14, 1], [-4, 19, 0], fur)
  tuft(head, [2.5, 14, 1], [4, 19, 0], fur)
  tuft(head, [0, 14, -4], [0, 19, -6], furShade)
  // Franja espetada sobre os olhos.
  for (const [x, len] of [[-7, 3.5], [-4.5, 4.5], [-1.5, 3.5], [1.5, 3.5], [4.5, 4.5], [7, 3.5]] as const) {
    tuft(head, [x, 11.5, 6.5], [x * 1.12, 11.5 - len, 7.8], furBright)
  }
  // Tufo em estrela roxa no centro da testa (assinatura do settei).
  ellipsoid(head, [0, 12.3, 7.6], [1.7, 1.7, 1], purple)
  for (const [dx, dy] of [[0, 3], [0, -3], [-3, 0], [3, 0], [-2.2, 2.2], [2.2, 2.2], [-2.2, -2.2], [2.2, -2.2]] as const) {
    voxelLine(head, [0, 12.3, 7.8], [dx, 12.3 + dy, 8], purple, 0.55)
  }
  head.set(0, 12.3, 8.8, purpleDark)

  // Rosto: olhos âmbar sob a franja, nariz preto e bigode de pelo
  // sobre o bocão de lábios negros e dentes serrilhados.
  const face = new VoxelGrid()
  for (const side of [-1, 1]) {
    ellipsoid(face, [side * 4.4, 7.2, 8.2], [2, 2.5, 1.2], dark)
    ellipsoid(face, [side * 4.4, 7.2, 9], [1.65, 2.15, 1], amber)
    ellipsoid(face, [side * 4.4, 7.2, 9.9], [0.55, 0.95, 0.7], dark)
    face.set(side * 3.9, 8.6, 10.1, furBright)
  }
  // Nariz preto triangular.
  ellipsoid(face, [0, 5.4, 9.9], [1.5, 1.15, 1.1], dark)
  face.set(0, 4.3, 10.1, dark)
  // Bigode peludo descendo dos lados do nariz sobre a boca.
  ellipsoid(face, [0, 4.1, 8.6], [6.2, 2.1, 2.6], furBright)
  for (const side of [-1, 1]) {
    tuft(face, [side * 5.5, 3, 8.6], [side * 7, -0.5, 8], fur)
    tuft(face, [side * 3.2, 2.6, 9.4], [side * 3.8, -0.8, 9], furBright)
  }
  tuft(face, [0, 2.4, 9.6], [0, -0.4, 9.4], furBright)
  // Bocão: lábios negros, interior vermelho, língua e fileira
  // superior serrilhada limpa de dentes marfim.
  ellipsoid(face, [0, -1.6, 8.3], [3.6, 1.9, 2], dark)
  ellipsoid(face, [0, -1.7, 9], [2.9, 1.4, 1.7], mouthRed)
  ellipsoid(face, [0, -2.7, 9.4], [1.9, 0.8, 1.2], tongue)
  for (const x of [-3, -1, 1, 3]) face.set(x, -0.4, 10.2, ivory)
  for (const x of [-2, 0, 2]) face.set(x, -1.1, 10.3, ivory)
  // Mandíbula peluda com fileira inferior serrilhada (animação de comer).
  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -2.6, 3.4], [5.2, 2.6, 4.2], fur)
  ellipsoid(jawGrid, [0, -3.6, 5], [3.6, 1.6, 2.4], furBright)
  tuft(jawGrid, [0, -4.6, 5], [0, -8, 5.5], furBright)
  tuft(jawGrid, [-3.5, -4.4, 4.5], [-4.2, -7.6, 5], fur)
  tuft(jawGrid, [3.5, -4.4, 4.5], [4.2, -7.6, 5], fur)

  // Osso bumerangue: haste curva com nós duplos nas pontas.
  const boneGrid = new VoxelGrid()
  voxelLine(boneGrid, [-8.5, -4.5, 0], [-1, 0.5, 0], bone, 1.8)
  voxelLine(boneGrid, [-1, 0.5, 0], [7.5, 4, 0], bone, 1.8)
  voxelLine(boneGrid, [-7.5, -3.4, 1.3], [6.5, 4.6, 1.3], ivory, 0.7)
  for (const [x, y] of [[-9, -5.5], [-7.2, -2.4], [8, 5.2], [6.4, 2]] as const) {
    ellipsoid(boneGrid, [x, y, 0], [2.3, 2.3, 2.1], bone)
    ellipsoid(boneGrid, [x - 0.7, y + 0.8, 1.4], [1.2, 1.2, 1], ivory)
  }
  boneGrid.set(-3, -1, 1.8, boneShade).set(2.5, 2.2, 1.8, boneShade)

  // Braço longo peludo terminando em mão gigante cor de pele, com
  // dedos separados e unhas rosas.
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [side * 0.5, -3, 0], [5, 6.5, 5], fur)
    ellipsoid(grid, [side * 2, -9, 0.5], [5.2, 7, 5.2], furShade)
    ellipsoid(grid, [side * 3, -14.5, 1], [5.4, 6, 5.2], fur)
    ellipsoid(grid, [side * -3.4, -9, -1], [1.9, 10, 4.6], furDeep)
    ellipsoid(grid, [side * 6.2, -10, -2], [2.2, 8, 3.4], furDeep)
    tuft(grid, [side * 6.5, -5, 2], [side * 9, -9, 2.5], furShade)
    tuft(grid, [side * 7, -12, 1], [side * 9.5, -16, 1.5], furDeep)
    tuft(grid, [side * 4, -18, 3], [side * 5, -21.5, 3.5], fur)
    // Mão gigante: palma, quatro dedos curvados e polegar interno.
    ellipsoid(grid, [side * 3.5, -19.5, 2.5], [5.8, 5, 5.2], skin)
    ellipsoid(grid, [side * 3.5, -19.5, 6.6], [4.6, 4.1, 1.6], skinLight)
    for (const [dx, len] of [[-4.2, 4.2], [-1.4, 5], [1.4, 4.8], [4.2, 3.8]] as const) {
      ellipsoid(grid, [side * 3.5 + dx, -23, 3.4], [1.6, 2.9, 2.5], skin)
      ellipsoid(grid, [side * 3.5 + dx, -23 - len * 0.5, 4.8], [1.45, 2.2, 2.2], skinLight)
      ellipsoid(grid, [side * 3.5 + dx, -23.8 - len * 0.5, 6.3], [1, 1.35, 0.8], pink)
    }
    ellipsoid(grid, [side * -3, -18.8, 3.6], [2, 4, 2.6], skin)
    ellipsoid(grid, [side * -4.3, -21.8, 4.8], [1.7, 2.7, 2.3], skinLight)
    ellipsoid(grid, [side * -4.6, -23.4, 6.3], [1.05, 1.45, 0.8], pink)
    return grid
  }

  // Perna curta peluda com pé enorme cor de pele, dedos e unhas rosas.
  const leg = () => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -3.5, 0], [6, 6, 6], fur)
    ellipsoid(grid, [0, -8, 0.5], [5.6, 4.5, 5.6], furShade)
    tuft(grid, [-5, -6, 2], [-7.5, -10.5, 2.5], furShade)
    tuft(grid, [5, -6, 2], [7.5, -10.5, 2.5], furShade)
    tuft(grid, [0, -9.5, 5], [0, -13.5, 5.5], fur)
    // Pé gigante achatado para a frente.
    ellipsoid(grid, [0, -11.5, 4], [6.8, 3.6, 8.2], skin)
    ellipsoid(grid, [0, -13.2, 4.5], [6, 1.7, 7.4], skinShade)
    ellipsoid(grid, [0, -10.2, 6], [5.6, 2.2, 5.6], skinLight)
    for (const [dx, r] of [[-4.6, 1.8], [-1.6, 2.05], [1.6, 2.05], [4.6, 1.8]] as const) {
      ellipsoid(grid, [dx, -11.8, 11.2], [r, 2.4, 2.6], skin)
      ellipsoid(grid, [dx, -11.2, 12.9], [r * 0.55, 0.85, 0.85], pink)
    }
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 16, 0], torso)
      const h = add(t, [0, 16.5, 1], head)
      add(h, [0, 0, 0], face)
      const jaw = add(h, [0, -1.1, 3.2], jawGrid)
      const left = add(t, [13.5, 15, 0.5], arm(1))
      named(add(left, [4, -17, 9], boneGrid), 'bone-boomerang')
      return {
        torso: t,
        head: h,
        jaw,
        arms: [left, add(t, [-13.5, 15, 0.5], arm(-1))],
        legs: [add(body, [6.8, 15.4, 0], leg()), add(body, [-6.8, 15.4, 0], leg())],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 3.4, 11],
      chest: [0, 27, 12],
      grip: [16.5, -12, 8],
      special: createVoxelBipedProjectile({
        grid: boneGrid,
        size,
        colors: ['#FFF6DC', '#F3E7C8', '#D9C69A'],
        joint: 'hand',
        origins: [[0, -0.35, 0.42]],
        range: 0.94,
        spin: 9,
      }),
    }
  )
}

export function createVegiemonVoxelRig() {
  // Grade fina (voxel 0,038): planta carnívora de bulbo amarelo com
  // veios, bocão escancarado de dentes afiados e língua vermelha,
  // olhos vermelhos inclinados, marcas vermelhas na testa, crista de
  // cinco folhas longas (base vermelha, meio menta, ponta verde-azulada)
  // e cipós grossos enrolados no lugar de braços/pernas
  // (Reference Book/carta BT1-071/anime/modelo 3D).
  const size = 0.038
  const yellow = '#E8B90F'
  const light = '#F7CE2E'
  const pale = '#FFE45E'
  const shade = '#C79408'
  const deep = '#9C7306'
  const vein = '#9A7B18'
  const red = '#C81E2B'
  const redDark = '#8F1220'
  const mint = '#7FE8C8'
  const teal = '#1FA8A0'
  const mouthDark = '#5C0A14'
  const gum = '#A31621'
  const tongue = '#E8455A'
  const tongueDark = '#B81F3A'
  const tooth = '#FFFFFF'
  const black = '#1A1206'

  const bodyGrid = new VoxelGrid()
  // Bulbo em forma de jarro: base larga arredondada, barriga e
  // ombros estreitando até a cabeça integrada no topo.
  ellipsoid(bodyGrid, [0, 13, -0.5], [15.5, 13, 13], yellow)
  ellipsoid(bodyGrid, [0, 22, -0.5], [13.5, 9.5, 11.5], yellow)
  ellipsoid(bodyGrid, [0, 29, 0], [11, 7.5, 10], light)
  ellipsoid(bodyGrid, [0, 1.8, -0.5], [13.5, 1.9, 11], shade)
  ellipsoid(bodyGrid, [-6, 18, 9.5], [6, 7, 3.5], light)
  // Focinho/bico da mandíbula superior projetando para a frente,
  // afunilando até a ponta, como no perfil da carta.
  ellipsoid(bodyGrid, [0, 32.5, 6], [9.5, 5, 7], light)
  ellipsoid(bodyGrid, [0, 32, 12], [7, 3.8, 6], yellow)
  ellipsoid(bodyGrid, [0, 31.5, 17.5], [4.4, 2.7, 4.6], light)
  ellipsoid(bodyGrid, [0, 31.1, 21.5], [2, 1.7, 3], pale)

  // Bocão escancarado escavado na frente, de canto a canto:
  // interior vermelho escuro e gengiva superior.
  for (let x = -13; x <= 13; x++) {
    for (let y = 21; y <= 30; y++) {
      if ((x / 11.5) ** 2 + ((y - 26.8) / 4.2) ** 2 > 1) continue
      for (let z = 3; z <= 24; z++) bodyGrid.clear(x, y, z)
    }
  }
  ellipsoid(bodyGrid, [0, 26.8, 2.5], [10.5, 3.8, 3], mouthDark)
  ellipsoid(bodyGrid, [0, 29.6, 5], [10, 1.8, 3.5], gum)
  // Dentes superiores afiados pendurados ao longo do arco da boca,
  // maiores nos cantos, com vãos entre eles.
  for (let i = -4; i <= 4; i++) {
    const cx = Math.round(i * 2.7)
    const arc = (cx / 12) ** 2
    const z = Math.round(15.5 - arc * 7)
    const len = 1.5 + Math.abs(i) * 0.24
    for (let s = 0; s <= 4; s++) {
      const t = s / 4
      ellipsoid(bodyGrid, [cx, 30.2 - arc * 1.4 - t * len, z], [0.55 - t * 0.32, 0.7, 0.55 - t * 0.28], tooth)
    }
  }

  // Olhos vermelhos inclinados de raiva, com contorno preto grosso
  // descendo em direção ao centro, nas laterais da cabeça.
  for (const side of [-1, 1]) {
    voxelLine(bodyGrid, [side * 10, 35.8, 5.5], [side * 3.8, 33.4, 10], black, 1.4)
    voxelLine(bodyGrid, [side * 9.6, 34.4, 6.8], [side * 4.4, 32.4, 10.8], red, 1.2)
    voxelLine(bodyGrid, [side * 7.8, 34.8, 8], [side * 7, 32.8, 9.6], black, 0.6)
    bodyGrid.set(side * 5.6, 33.2, 11.2, '#FFFFFF')
  }
  // Marcas vermelhas em chama na testa, três línguas descendo.
  for (const [x, len] of [[-3.6, 3], [0, 3.8], [3.6, 3]] as const) {
    for (let s = 0; s <= 6; s++) {
      const t = s / 6
      ellipsoid(
        bodyGrid,
        [x * (1 - t * 0.15), 38.6 - t * len, 4.2 + t * 3.8],
        [0.9 - t * 0.5, 0.9, 0.9],
        red
      )
    }
  }

  // Crista de cinco folhas longas em leque atrás da cabeça:
  // base vermelha, faixa menta e ponta verde-azulada afiada.
  for (const [angle, len] of [[-1.15, 19], [-0.58, 22.5], [0, 24], [0.58, 22.5], [1.15, 19]] as const) {
    const dirX = Math.sin(angle)
    const dirY = Math.cos(angle)
    for (let s = 0; s <= 30; s++) {
      const t = s / 30
      const width = 2.35 * Math.sin(Math.PI * (0.08 + t * 0.92)) ** 0.8 * (1 - t * 0.35)
      const color = t < 0.34 ? red : t < 0.74 ? mint : teal
      const cx = dirX * len * t
      const cy = 36 + dirY * len * t
      const cz = -5 - t * 1.5
      for (let o = -width; o <= width; o += 0.8) {
        bodyGrid.set(cx + dirY * o, cy - dirX * o, cz, color)
        if (Math.abs(o) < width * 0.55) bodyGrid.set(cx + dirY * o, cy - dirX * o, cz + 1, color)
      }
    }
  }

  // Veios escuros ramificados subindo pela barriga, desenhados
  // sobre a superfície do bulbo.
  for (let col = -4; col <= 4; col++) {
    let x = col * 3.1
    for (let y = 3; y <= 15; y++) {
      x += Math.sin(y * 1.7 + col * 2.3) * 0.55
      const inside = 1 - (x / 15.5) ** 2 - ((y - 13) / 13) ** 2
      if (inside <= 0.04) continue
      const z = Math.round(-0.5 + 13 * Math.sqrt(inside))
      bodyGrid.set(Math.round(x), y, z, vein)
      if (y % 4 === col % 4) bodyGrid.set(Math.round(x) + (col >= 0 ? 1 : -1), y + 1, z - 1, vein)
    }
  }
  // Espinhos vermelhos curtos nos ombros e nas costas.
  for (const side of [-1, 1]) {
    voxelLine(bodyGrid, [side * 11.5, 28, -2], [side * 14, 30, -3], red, 0.85)
    voxelLine(bodyGrid, [side * 12.5, 21, -6], [side * 14.5, 22.5, -8], redDark, 0.8)
    voxelLine(bodyGrid, [side * 6.5, 31, -9], [side * 7.5, 33.5, -11], red, 0.8)
  }
  // Mandíbula inferior: queixo amarelo, dentes afiados para cima
  // e a língua vermelha grossa ocupando a boca.
  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -3.2, 5], [10, 3.4, 8], yellow)
  ellipsoid(jawGrid, [0, -3.8, 9], [8, 2.4, 5.5], shade)
  ellipsoid(jawGrid, [0, -0.6, 10.5], [7, 1.8, 3.5], light)
  ellipsoid(jawGrid, [0, 0.2, 6], [7.4, 2.2, 6.5], tongue)
  ellipsoid(jawGrid, [0, 1.2, 9.5], [5.4, 1.7, 3.6], tongue)
  ellipsoid(jawGrid, [-2.5, 1.8, 8], [2.6, 0.9, 3], '#FF8FA0')
  for (let i = 0; i <= 6; i++) jawGrid.set(0, 2.2, 3 + i * 1.4, tongueDark)
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue
    const cx = Math.round(i * 2.6)
    const arc = (cx / 11) ** 2
    const z = Math.round(12.5 - arc * 6)
    const len = 1.3 + Math.abs(i) * 0.22
    for (let s = 0; s <= 4; s++) {
      const t = s / 4
      ellipsoid(jawGrid, [cx, -0.6 + t * len, z], [0.52 - t * 0.3, 0.7, 0.52 - t * 0.26], tooth)
    }
  }

  // Braço-cipó grosso: sai do ombro, desce enrolando e termina em
  // ponta afunilada levantada, com gavinha fina em espiral.
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    const path: Array<[number, number, number, number]> = [
      [0, 0, 0, 2.6], [side * 5.5, -3, 2, 2.4], [side * 8.5, -9, 4, 2.1],
      [side * 8, -15, 6, 1.85], [side * 4.5, -18, 8, 1.55],
      [side * 1, -16, 9.5, 1.25],
    ]
    for (let i = 0; i < path.length - 1; i++) {
      const [x0, y0, z0, r0] = path[i]
      const [x1, y1, z1, r1] = path[i + 1]
      for (let s = 0; s <= 10; s++) {
        const t = s / 10
        const r = r0 + (r1 - r0) * t
        ellipsoid(grid, [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t], [r, r, r], yellow)
        ellipsoid(grid, [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + r * 0.72, z0 + (z1 - z0) * t], [r * 0.62, r * 0.4, r * 0.62], light)
      }
    }
    // Gavinha fina enrolada saindo do cotovelo do cipó.
    for (let s = 0; s <= 26; s++) {
      const t = s / 26
      const a = t * Math.PI * 4.2
      const rr = 2.3 * (1 - t * 0.72)
      grid.set(
        Math.round(side * 8.5 + Math.cos(a) * rr),
        Math.round(-9 - t * 5 + Math.sin(a) * rr * 0.7),
        Math.round(6.5 + t * 2),
        deep
      )
    }
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const torso = named(add(body, [0, 0, 0], bodyGrid), 'pitcher-body')
      const head = add(torso, [0, 27, 3], new VoxelGrid())
      const jaw = add(head, [0, -3, 2], jawGrid)
      return {
        torso,
        head,
        jaw,
        arms: [
          named(add(torso, [12.5, 21, 1], arm(1)), 'vine-arms'),
          add(torso, [-12.5, 21, 1], arm(-1)),
        ],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 0.5, 13],
      chest: [0, 17, 14.5],
      grip: [17, 8, 9],
      special: createVoxelBipedProjectile({
        // Sharp Leaf: três folhas afiadas da crista girando.
        grid: (() => {
          const grid = new VoxelGrid()
          for (const angle of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
            for (let s = 0; s <= 14; s++) {
              const t = s / 14
              const width = 2.2 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) * (1 - t * 0.7) + 0.3
              const color = t < 0.36 ? red : t < 0.74 ? mint : teal
              ellipsoid(grid, [Math.sin(angle) * 8 * t, Math.cos(angle) * 8 * t, 0], [width, width, 0.8], color)
            }
          }
          ellipsoid(grid, [0, 0, 0], [1.8, 1.8, 1.2], yellow)
          return grid
        })(),
        size,
        colors: ['#7FE8C8', '#1FA8A0', '#C81E2B'],
        joint: 'head',
        origins: [[0, 0.34, 0.42]],
        range: 0.92,
        spin: 9,
      }),
    }
  )
}
