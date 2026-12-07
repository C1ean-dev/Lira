import * as THREE from 'three'
import { createVoxelBipedRig } from './voxelBipedRig'
import { buildVoxelMesh, VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'
import { createEnergyMaterial } from './voxelProps'

// Omnimon desenhado em grade 2x mais fina (voxel 0,039) que o rig
// original, a partir de referencia composta (arte do Reference Book
// + modelos DSR frontal e Encounters lateral): cavaleiro branco alto
// e esguio, capacete branco de dois chifres longos (dourado a
// esquerda, prateado a direita) e crista dourada, peitoral branco
// com listras azuis e gema, braco esquerdo com a cabeca laranja do
// WarGreymon (escudo Brave Shield dourado no ombro e espada saindo
// da boca), braco direito com a cabeca azul do MetalGarurumon
// (canhao saindo da boca), capa vermelha longa ate o chao e pes
// grandes com tres garras douradas.
const size = 0.039
const white = '#F4F6F8'
const ivory = '#E2E7EE'
const silver = '#A9B8C8'
const silverShadow = '#6E7F92'
const navy = '#232A4D'
const black = '#1B2130'
const stripeBlue = '#1D4E89'
const gold = '#EFA90C'
const goldLight = '#FFD23F'
const goldShadow = '#B97A0A'
const orange = '#F07D10'
const orangeShadow = '#C85A08'
const capeRed = '#A31621'
const capeDark = '#6E0F18'
const capeLight = '#C1272D'
const lavender = '#8B9BD4'
const metalBlue = '#4A5FA5'
const metalBlueDark = '#33477E'
const gemCyan = '#35C4E8'
const eyeBlue = '#2E9BE6'
const eyeGreen = '#1FA84F'
const eyeRed = '#E23B3B'
const clawWhite = '#E8F1F8'

function torsoGrid() {
  const grid = new VoxelGrid()
  // Pelve branca com cinto azul-marinho e fivela dourada
  ellipsoid(grid, [0, 2, 0], [6.4, 3.5, 4.5], ivory)
  grid.box(-6, 4, -4, 6, 5, 4, navy)
  grid.box(-1.5, 4, 4, 1.5, 5, 4.6, gold)
  // Abdomen preto segmentado com placa central branca
  ellipsoid(grid, [0, 7.5, 0], [4.4, 3.5, 3.5], black)
  grid.box(-2, 6, 3, 2, 9, 3.8, ivory)
  grid.box(-2, 7.4, 3.8, 2, 7.4, 3.8, silverShadow)
  // Peitoral branco musculoso com peitorais claros
  ellipsoid(grid, [0, 13, 0], [9, 5, 5], white)
  ellipsoid(grid, [-4, 14, 3], [4, 3, 2.5], white)
  ellipsoid(grid, [4, 14, 3], [4, 3, 2.5], white)
  grid.box(0, 10, 4.6, 0, 16, 4.6, silver)
  // Listras azuis tribais sobre os peitorais (frente do modelo DSR)
  for (const side of [-1, 1]) {
    voxelLine(grid, [side * 1.2, 16.2, 4.9], [side * 7.6, 14.4, 3.7], stripeBlue, 0.42)
    voxelLine(grid, [side * 1.6, 14.8, 5.1], [side * 7.2, 13.2, 4.1], stripeBlue, 0.38)
    voxelLine(grid, [side * 2.2, 13.4, 5.1], [side * 6.4, 12.2, 4.4], stripeBlue, 0.34)
  }
  // Gema ciano com aro dourado no centro do peito
  ellipsoid(grid, [0, 10.3, 4.6], [1.6, 1.6, 0.9], gold)
  ellipsoid(grid, [0, 10.3, 5.2], [1, 1, 0.7], gemCyan)
  // Ombreiras brancas grandes com borda prateada e fecho dourado da capa
  for (const side of [-1, 1]) {
    ellipsoid(grid, [side * 10, 16, 0], [4.5, 3.5, 4.5], white)
    ellipsoid(grid, [side * 10.5, 14.6, 0], [4.2, 1.6, 4.2], silver)
    ellipsoid(grid, [side * 7.5, 16.5, 4], [1.4, 1.4, 1], gold)
  }
  // Saiotes brancos pontudos do quadril com pontas douradas
  for (const side of [-1, 1]) {
    grid.box(side * 6, -3, -3, side * 8.5, 3, 3.5, white)
    grid.box(side * 6.5, -6, -2, side * 8, -3, 3, ivory)
    voxelLine(grid, [side * 7.2, -6, 0.5], [side * 7.2, -9, 0.5], gold, 0.8)
  }
  // Aba central frontal branca pontuda com ponta dourada
  grid.box(-2.2, -4, 4, 2.2, 3, 4.8, white)
  grid.box(-1.6, -7, 4, 1.6, -4, 4.8, ivory)
  voxelLine(grid, [0, -7, 4.4], [0, -10, 4.4], gold, 0.8)
  // Placa prateada das costas sob a capa
  ellipsoid(grid, [0, 13, -4.2], [7, 5, 2], silver)
  // Pescoco azul-marinho com gola prateada
  grid.box(-2.6, 17.5, -2.6, 2.6, 20, 2.6, navy)
  grid.box(-3.6, 17.5, -3.6, 3.6, 18.6, 3.6, silverShadow)
  return grid
}

function helmetGrid() {
  const grid = new VoxelGrid()
  // Capacete branco arredondado com placa superior clara
  ellipsoid(grid, [0, 6, -0.5], [5, 5, 5.2], white)
  ellipsoid(grid, [0, 8.6, -0.5], [3.6, 2.4, 4], white)
  ellipsoid(grid, [0, 5, -3.4], [4.2, 4, 2.2], silver)
  // Mascara facial prateada afunilada com queixo pontudo
  grid.box(-3.4, 2.4, 2.6, 3.4, 6.4, 4.4, ivory)
  grid.box(-2.4, 1.2, 3.4, 2.4, 3.4, 4.8, silver)
  voxelLine(grid, [0, 1.4, 4.6], [0, -0.6, 4.2], silver, 0.9)
  grid.box(-3.4, 6.4, 3.4, 3.4, 7.4, 4.6, silverShadow)
  // Olhos azuis vivos sob a aba, com contorno escuro
  for (const side of [-1, 1]) {
    ellipsoid(grid, [side * 2, 5.6, 4.3], [1.3, 1.5, 0.8], black)
    ellipsoid(grid, [side * 2, 5.6, 4.8], [0.85, 1.05, 0.6], eyeBlue)
    grid.set(side * 1.7, 6.1, 5.3, clawWhite)
    // Protetores de bochecha brancos descendo nas laterais
    grid.box(side * 3.8, 0.6, -1, side * 4.8, 5.4, 3, white)
    voxelLine(grid, [side * 4.3, 0.8, 1], [side * 4.3, -1.6, 0.4], silver, 0.8)
  }
  // Crista dourada central subindo da testa e curvando para tras
  voxelLine(grid, [0, 7, 4.2], [0, 11.5, 2.4], gold, 1)
  voxelLine(grid, [0, 11.5, 2.4], [0, 14.5, 0.6], goldLight, 0.62)
  grid.set(0, 15.4, 0.2, goldLight)
  // Dois chifres longos: dourado a esquerda (+x), prateado a direita
  for (const side of [-1, 1]) {
    const horn = side > 0 ? gold : silver
    const hornLight = side > 0 ? goldLight : clawWhite
    voxelLine(grid, [side * 3.6, 8, -1.4], [side * 4.8, 12.5, -2], horn, 1.35)
    voxelLine(grid, [side * 4.8, 12.5, -2], [side * 5.4, 16.4, -2.4], hornLight, 0.8)
    grid.set(side * 5.3, 17.2, -2.5, hornLight)
  }
  return grid
}

function capeGrid() {
  const grid = new VoxelGrid()
  // Capa vermelha longa: sai dos ombros, alarga e desce ate perto
  // do chao atras das pernas, com dobras em tons de vermelho
  for (let y = 0; y >= -43; y--) {
    const t = -y / 43
    const half = 8 + Math.round(t * 5.5)
    for (let x = -half; x <= half; x++) {
      if (y < -38 && Math.abs(x) > half - (y + 44) + (x < 0 ? 1 : 0)) continue
      const fold = Math.cos(x * 0.62)
      const z = -1.5 - t * 7.5 + fold * 1.1 + Math.abs(x) * 0.14
      const color = fold < -0.45 ? capeDark : fold > 0.55 ? capeLight : capeRed
      grid.set(x, y, z, color)
      grid.set(x, y, z - 1, capeDark)
    }
  }
  // Gola da capa atras do pescoco
  grid.box(-6, 0, -2.6, 6, 2, -1.4, capeRed)
  grid.box(-6, 2, -2.6, 6, 2.6, -1.4, capeLight)
  return grid
}

/** Cabeca do WarGreymon no braco esquerdo, com o Brave Shield no ombro. */
function dragonArmGrid() {
  const grid = new VoxelGrid()
  // Braco superior branco e cotovelo dourado
  ellipsoid(grid, [0, -3, 0], [3, 4.2, 3], white)
  ellipsoid(grid, [0, -7.4, 0], [2.6, 2, 2.6], gold)
  // Brave Shield: placa dourada grande na lateral externa do ombro,
  // borda vermelha e emblema solar
  ellipsoid(grid, [2.6, -5, 3.6], [5.2, 6.2, 1.8], goldShadow)
  ellipsoid(grid, [2.6, -5, 4.4], [4.7, 5.6, 1.5], gold)
  ellipsoid(grid, [2.6, -5, 5.2], [4, 4.8, 1], goldLight)
  for (let i = 0; i < 20; i++) {
    const angle = i * Math.PI / 10
    grid.set(2.6 + Math.cos(angle) * 3.9, -5 + Math.sin(angle) * 4.7, 5.9, capeRed)
  }
  ellipsoid(grid, [2.6, -5, 6], [1.7, 1.7, 0.6], capeRed)
  ellipsoid(grid, [2.6, -5, 6.4], [0.9, 0.9, 0.5], goldLight)
  // Cabeca laranja do WarGreymon como antebraco, focinho para baixo/frente
  ellipsoid(grid, [1.2, -13, 0.5], [5.2, 5.6, 5.6], orange)
  ellipsoid(grid, [1.2, -16.5, 2.5], [4, 3.2, 4], orange)
  grid.box(-1.4, -19.4, 2.4, 3.8, -17.4, 5.6, orangeShadow)
  grid.box(-1, -20.4, 3, 3.4, -19.4, 5.2, ivory)
  // Dentes brancos na boca de onde sai a espada
  for (const x of [-0.6, 0.6, 1.8, 3]) grid.set(x, -18.6, 5.6, clawWhite)
  // Olhos verdes nas laterais do focinho
  for (const side of [-1, 1]) {
    ellipsoid(grid, [1.2 + side * 3.6, -14.6, 3.6], [1, 1.3, 1.1], black)
    ellipsoid(grid, [1.2 + side * 4.1, -14.6, 4], [0.7, 0.95, 0.8], eyeGreen)
    // Chifres prateados do WarGreymon varrendo para tras/cima
    voxelLine(grid, [side * 3.6, -10.5, -1], [side * 5.4, -7, -3.4], silver, 1)
    voxelLine(grid, [side * 5.4, -7, -3.4], [side * 6.2, -4.4, -4.4], clawWhite, 0.55)
    // Placa dourada da bochecha
    ellipsoid(grid, [side * 4.2, -16, 0.5], [1.2, 2.6, 2.6], gold)
  }
  // Crista prateada no topo da cabeca
  voxelLine(grid, [0, -9.4, 2.6], [0, -7.6, -1.4], silver, 0.9)
  return grid
}

/** Cabeca do MetalGarurumon no braco direito, com o canhao na boca. */
function cannonArmGrid() {
  const grid = new VoxelGrid()
  // Braco superior branco e cotovelo azul-marinho
  ellipsoid(grid, [0, -3, 0], [3, 4.2, 3], white)
  ellipsoid(grid, [0, -7.4, 0], [2.6, 2, 2.6], navy)
  // Cabeca azul/lavanda do MetalGarurumon como antebraco
  ellipsoid(grid, [-1.2, -13, 0.5], [5.2, 5.6, 5.6], lavender)
  ellipsoid(grid, [-1.2, -11, -1], [5.4, 3.8, 4.8], metalBlue)
  ellipsoid(grid, [-1.2, -16.5, 2.5], [4, 3.2, 4], lavender)
  grid.box(-3.8, -19.2, 2.4, 1.4, -17.2, 5.4, metalBlueDark)
  // Nariz vermelho de laser sight na ponta do focinho
  ellipsoid(grid, [-1.2, -18.2, 5.8], [1.6, 1.3, 1.1], eyeRed)
  // Olhos vermelhos em orbita preta
  for (const side of [-1, 1]) {
    ellipsoid(grid, [-1.2 + side * 3.6, -14.6, 3.6], [1, 1.3, 1.1], black)
    ellipsoid(grid, [-1.2 + side * 4.1, -14.6, 4], [0.7, 0.95, 0.8], eyeRed)
    // Espinhos azuis varrendo para tras/cima e laminas douradas
    voxelLine(grid, [side * 3.4, -10.4, -1.4], [side * 5.6, -6.6, -3.8], metalBlue, 1.05)
    voxelLine(grid, [side * 5.6, -6.6, -3.8], [side * 6.4, -4, -4.8], metalBlueDark, 0.55)
    voxelLine(grid, [side * 4.2, -13.4, -2], [side * 6, -10.6, -4.6], gold, 0.7)
    // Presas metalicas sob o focinho
    voxelLine(grid, [side * 2, -19, 4.6], [side * 2.2, -21, 4.2], clawWhite, 0.55)
  }
  // Espinho central azul no topo
  voxelLine(grid, [0, -9.2, -0.6], [0, -6.2, -3], metalBlue, 0.95)
  // Canhao saindo da boca: cano cinza-azulado com anel ciano e boca escura
  grid.box(-3.3, -24.5, 3.2, 0.9, -19.5, 6, silver)
  grid.box(-3.7, -21.8, 2.9, 1.3, -20.4, 6.3, silverShadow)
  grid.box(-3.5, -26.8, 3.1, 1.1, -24.5, 6.1, silverShadow)
  grid.box(-2.9, -27.8, 3.6, 0.5, -26.8, 5.7, black)
  grid.box(-3.7, -25.6, 2.9, 1.3, -25, 6.3, gemCyan)
  return grid
}

function legGrid(side: number) {
  const grid = new VoxelGrid()
  // Coxa branca musculosa com faixa dourada externa
  ellipsoid(grid, [0, -6, 0], [3.9, 6.4, 3.9], white)
  grid.box(side * 3.4, -9, -1.6, side * 4.1, -3.4, 1.6, gold)
  // Joelho prateado com espinho dourado frontal
  ellipsoid(grid, [0, -13, 0.8], [3.1, 2.7, 3.1], silver)
  voxelLine(grid, [0, -13, 3.4], [0, -14.6, 5.2], gold, 0.75)
  // Canela branca afunilando, panturrilha atras
  ellipsoid(grid, [0, -18.5, -0.4], [3, 5, 3.2], ivory)
  ellipsoid(grid, [0, -17, -2.4], [2.6, 4, 1.8], silver)
  grid.box(-2.6, -22.4, -2.4, 2.6, -21.2, 2.4, navy)
  // Pe grande branco com tres garras douradas longas
  grid.box(-3.2, -26, -2.6, 3.2, -22.8, 4.6, white)
  grid.box(-3.2, -23.6, 3.4, 3.2, -22.8, 5.2, silver)
  for (const x of [-2.2, 0, 2.2]) {
    voxelLine(grid, [x, -24.6, 4.6], [x * 1.15, -25.8, 8.6], gold, 0.95)
    voxelLine(grid, [x * 1.15, -25.8, 8.6], [x * 1.25, -26, 10.6], goldLight, 0.5)
  }
  return grid
}

function swordGrid() {
  const grid = new VoxelGrid()
  // Guarda dourada e lamina prateada longa e larga, ponta afunilada,
  // vinco central dourado e inscricoes escuras perto da guarda
  grid.box(-3.4, -1.4, -1.2, 3.4, 0.6, 1.2, gold)
  grid.box(-1.2, 0.6, -1, 1.2, 2.2, 1, goldShadow)
  for (let reach = 1; reach <= 26; reach++) {
    const width = reach < 20 ? 2.1 : reach < 23 ? 1.5 : reach < 25 ? 0.9 : 0.3
    const z = Math.floor(reach * 0.16)
    grid.box(-width, -reach - 1, z - 0.7, width, -reach, z + 0.7, silver)
    grid.box(-width, -reach - 1, z + 0.7, width, -reach, z + 0.9, clawWhite)
    grid.set(0, -reach - 0.5, z + 0.95, reach < 12 ? gold : silverShadow)
    if (reach >= 3 && reach <= 9 && reach % 2 === 1) {
      grid.set(-1.2, -reach - 0.5, z + 0.95, navy)
      grid.set(1.2, -reach - 0.5, z + 0.95, navy)
    }
  }
  return grid
}

export function createOmnimonVoxelRig() {
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 26.5, 0], torsoGrid())
    const head = add(torso, [0, 20.5, 0.4], helmetGrid())
    const jaw = add(head, [0, 1.2, 1.6], new VoxelGrid()
      .box(-2.2, -1.4, 0, 2.2, 0, 3, silver)
      .box(-1.4, -0.6, 3, 1.4, 0, 3.8, ivory))
    const dragonArm = add(torso, [12.5, 16.5, 0], dragonArmGrid())
    const cannonArm = named(add(torso, [-12.5, 16.5, 0], cannonArmGrid()), 'garuru-cannon')
    const greySword = named(add(dragonArm, [1.2, -19.5, 4.6], swordGrid()), 'grey-sword')
    greySword.rotation.set(-0.88, 0.16, 0.14)
    return {
      torso, head, jaw,
      arms: [dragonArm, cannonArm],
      legs: [add(body, [6.2, 26.5, 0], legGrid(1)), add(body, [-6.2, 26.5, 0], legGrid(-1))],
      tail: add(torso, [0, 18.5, -4.6], capeGrid()),
    }
  }, {
    voxelSize: size,
    mouth: [0, 1.6, 5.6],
    chest: [0, 39, 7],
    grip: [0, 6, 11],
    special: (parent, { torso, head, arms }, particles) => {
      const bladeGrid = new VoxelGrid()
        .box(-2, -2, 0, 2, 2, 2, gold)
        .box(-2, -2, 3, 2, 0, 14, silver)
        .box(0, -2, 3, 0, 2, 16, clawWhite)
        .box(0, 0, 16, 0, 0, 18, clawWhite)
        .set(0, 2, 9, '#92E8F1')
        .set(0, 2, 13, gold)
      const blade = buildVoxelMesh(bladeGrid.toCells(), createEnergyMaterial('#9ED9F7', 0.6), size)
      const beamGrid = new VoxelGrid()
        .box(-2, -2, 0, 2, 2, 10, '#53B9F4')
        .box(0, 0, 2, 0, 0, 16, '#E6FFFF')
        .box(-2, 0, 10, 2, 0, 12, '#8AF6FF')
        .set(0, 2, 10, '#AFFBFF')
      const beam = buildVoxelMesh(beamGrid.toCells(), createEnergyMaterial('#3A84F9'), size)
      parent.add(blade, beam)
      const muzzle = new THREE.Vector3()
      const rotation = new THREE.Quaternion()
      const parentRotation = new THREE.Quaternion()
      return (time, previous) => {
        const ready = THREE.MathUtils.smoothstep(time, 0.04, 0.48)
        const swing = THREE.MathUtils.smoothstep(time, 0.55, 1.07)
        const aim = THREE.MathUtils.smoothstep(time, 0.99, 1.31)
        const flight = THREE.MathUtils.smoothstep(time, 1.38, 2.13)
        const settle = 1 - THREE.MathUtils.smoothstep(time, 2.07, 2.48)
        torso.rotation.y = (0.48 * ready - 0.93 * swing + 0.51 * aim) * settle
        head.rotation.y = -0.5 * torso.rotation.y
        arms[0].rotation.x = (-1.44 * ready + 1.05 * swing) * settle
        arms[1].rotation.x = (-0.24 * ready - 0.66 * aim) * settle
        const bladeStrength = ready * (1 - THREE.MathUtils.smoothstep(time, 1.24, 1.86))
        arms[0].localToWorld(muzzle.set(1.2 * size, -19.5 * size, 5.5 * size))
        blade.position.copy(parent.worldToLocal(muzzle))
        parent.getWorldQuaternion(parentRotation).invert()
        blade.quaternion.copy(parentRotation.multiply(arms[0].getWorldQuaternion(rotation)))
        blade.rotateY(0.16 - 1.25 * swing)
        blade.rotateX(-0.23 * swing)
        blade.scale.setScalar(bladeStrength)
        blade.visible = bladeStrength > 0.02
        const beamStrength = THREE.MathUtils.smoothstep(time, 1.18, 1.44)
          * (1 - THREE.MathUtils.smoothstep(time, 1.96, 2.28))
        arms[1].localToWorld(muzzle.set(-1.2 * size, -27 * size, 4.6 * size))
        beam.position.copy(parent.worldToLocal(muzzle))
        beam.position.z += 1.12 * flight
        beam.scale.set(beamStrength, beamStrength, beamStrength * (0.8 + flight))
        beam.visible = beamStrength > 0.02
        if (previous <= 0.87 && time > 0.87) particles.spawnSlashSparks(1, 0.5, 1.55, 0.9)
        if (beam.visible && Math.floor(previous / 0.1) < Math.floor(time / 0.1)) {
          particles.spawnEnergyParticles(beam.position.y, beam.position.z, 3, [white, gemCyan, stripeBlue])
        }
        return Math.max(bladeStrength, beamStrength)
      }
    },
  })
}
