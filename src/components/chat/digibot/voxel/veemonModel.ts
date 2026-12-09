import * as THREE from 'three'
import { VoxelGrid } from './voxelBuilder'
import { createVoxelBipedRig } from './voxelBipedRig'
import { buildEnergyOrbMesh, createEnergyMaterial } from './voxelProps'
import { ellipsoid, named, voxelLine } from './voxelSculpt'

// Veemon desenhado em grade 2x mais fina (voxel 0,055), fiel à referência
// composta oficial (arte do Reference Book + Crusader + Collectors + modelo
// Encounters): dragão azul bípede, V amarelo na testa entre os olhos e
// marquinhas amarelas triangulares nas bochechas, chifre nasal pequeno
// cinza, olhos vermelhos grandes ovais, focinho e barriga brancos,
// orelhas longas apontando para trás/fora (não caídas), espetos nas
// bochechas, punhos grandes, pés com três garras brancas e cauda cônica.
export function createVeemonVoxelRig() {
  const size = 0.055
  const colors = ['#FEF9C3', '#FACC15', '#EAB308'] as const
  const blue = '#1E88D8'
  const blueDark = '#1468AC'
  const blueLight = '#4FB0EC'
  const faceWhite = '#FFFFFF'
  const bellyWhite = '#F4F8FC'
  const goldV = '#FFD21F'
  const hornGray = '#C9D4DE'
  const eyeOutline = '#2A0E14'
  const eyeDeep = '#7E1220'
  const eyeRed = '#C1272D'
  const eyeBright = '#E85D5D'
  const pupil = '#160608'
  const mouthLine = '#5B7A99'
  const tongue = '#F08CA8'
  const claw = '#F5F6FA'
  const sides = [1, -1] as const

  return createVoxelBipedRig((body, add) => {
    // tronco azul com barriga branca oval do peito à virilha
    const torsoGrid = ellipsoid(new VoxelGrid(), [0, 4, 0], [5.2, 6.5, 4.4], blue)
    ellipsoid(torsoGrid, [0, 8.6, 0], [4.4, 3.2, 3.8], blue)
    ellipsoid(torsoGrid, [0, 3.2, 2.9], [3.3, 5.6, 2.1], bellyWhite)
    const torso = add(body, [0, 11, 0], torsoGrid)

    // cabeça grande azul, focinho branco curto
    const headGrid = ellipsoid(new VoxelGrid(), [0, 4, 0], [7.6, 6.8, 6.8], blue)
    ellipsoid(headGrid, [0, 7.8, -0.6], [6.8, 3.6, 6], blue)
    ellipsoid(headGrid, [0, 0.8, 4.4], [5.2, 3.4, 3.8], faceWhite)
    ellipsoid(headGrid, [0, 1.8, 5.0], [3.8, 2.0, 2.6], faceWhite)
    for (const side of sides) {
      ellipsoid(headGrid, [side * 6.4, 2.2, 0.4], [2, 4.2, 4.8], blue)
    }

    const frontZ = (x: number, y: number): number => {
      const skull = 6.8 * Math.sqrt(Math.max(0, 1 - (x / 7.6) ** 2 - ((y - 4) / 6.8) ** 2))
      const muzzle =
        3.8 * Math.sqrt(Math.max(0, 1 - (x / 5.2) ** 2 - ((y - 0.8) / 3.4) ** 2)) + 4.4
      return Math.round(Math.max(skull, muzzle))
    }

    // olhos vermelhos ovais e contidos, com contorno escuro em volta toda
    // (sem vermelho descendo para o focinho/bochecha), íris em gradiente,
    // pupila e brilho
    for (const side of sides) {
      const cx = side * 4.1
      const rows: Array<[number, number]> = [
        [8, 1], [7, 2], [6, 2], [5, 2], [4, 1],
      ]
      for (const [y, half] of rows) {
        for (let dx = -half; dx <= half; dx++) {
          const x = Math.round(cx + dx)
          const cap = y === 8 || y === 4
          const sideEdge = Math.abs(dx) >= half
          const color = cap
            ? eyeOutline
            : sideEdge || y >= 7
              ? eyeDeep
              : y >= 6
                ? eyeRed
                : eyeBright
          headGrid.set(x, y, frontZ(x, y), color)
        }
      }
      for (const y of [5, 6]) headGrid.set(Math.round(cx), y, frontZ(Math.round(cx), y), pupil)
      headGrid.set(Math.round(cx), 7, frontZ(Math.round(cx), 7), faceWhite)
    }

    // marquinhas amarelas triangulares nas bochechas, abaixo dos olhos
    for (const side of sides) {
      headGrid.set(side * 6, 2, frontZ(side * 6, 2), goldV)
      headGrid.set(side * 6, 1, frontZ(side * 6, 1), goldV)
      headGrid.set(side * 5, 1, frontZ(side * 5, 1), goldV)
    }

    // linha da boca com presinhas brancas nas laterais do focinho
    for (let x = -3; x <= 3; x++) if (x !== 0) headGrid.set(x, -1, frontZ(x, -1), mouthLine)
    for (const side of sides) {
      headGrid.set(side * 3, -2, frontZ(side * 3, -2), faceWhite)
    }

    // chifre nasal pequeno cinza sobre a ponte do focinho
    voxelLine(headGrid, [0, 2.8, 6.8], [0, 4.2, 8.6], hornGray, 0.65)
    voxelLine(headGrid, [0, 4.2, 8.6], [0, 5.0, 9.3], hornGray, 0.35)

    const head = add(torso, [0, 11.5, 0.5], headGrid)

    // V amarelo na testa, entre os olhos, ponta para baixo
    const vGrid = new VoxelGrid()
    for (const side of sides) {
      const steps: Array<[number, number]> = [
        [4, 10], [4, 9], [3, 9], [3, 8], [2, 8], [2, 7], [1, 7], [1, 6],
      ]
      for (const [x, y] of steps) {
        vGrid.set(side * x, y, frontZ(side * x, y), goldV)
      }
    }
    vGrid.set(0, 6, frontZ(0, 6), goldV)
    vGrid.set(0, 5, frontZ(0, 5), goldV)
    named(add(head, [0, 0, 0.45], vGrid), 'forehead-v')

    // orelhas longas apontando para trás/fora, achatadas, ponta fina,
    // e dois espetos em cada bochecha
    for (const side of sides) {
      const ear = new VoxelGrid()
      const segments: Array<[number, number, number, number, number, number, string]> = [
        [0, 0, 0, 2.7, 2.5, 1.9, blue],
        [1.9, 0.5, -2.0, 2.6, 2.2, 1.7, blue],
        [3.8, 0.6, -4.0, 2.4, 1.9, 1.5, blue],
        [5.6, 0.3, -6.0, 2.2, 1.5, 1.3, blueDark],
        [7.2, -0.3, -7.8, 1.9, 1.1, 1.1, blueDark],
      ]
      for (const [x, y, z, rx, ry, rz, color] of segments) {
        ellipsoid(ear, [side * x, y, z], [rx, ry, rz], color)
      }
      voxelLine(ear, [side * 7.2, -0.3, -7.8], [side * 9.4, -1.4, -10.2], blueDark, 0.65)
      add(head, [side * 5.6, 8.2, -0.8], ear)

      const spikes = new VoxelGrid()
      voxelLine(spikes, [0, 0, 0], [side * 3.8, -0.8, -3.0], blue, 1.0)
      voxelLine(spikes, [0, -2.6, 0], [side * 3.2, -3.8, -2.6], blueDark, 0.85)
      add(head, [side * 6.4, 1.6, -0.6], spikes)
    }

    const jawGrid = ellipsoid(new VoxelGrid(), [0, -0.4, 2.2], [4.3, 1.6, 3.7], faceWhite)
    jawGrid.box(-1.5, 0.3, 1.8, 1.5, 0.3, 3.0, tongue)
    const jaw = add(head, [0, -2.8, 1.2], jawGrid)

    // braços com punhos grandes, sulcos dos dedos e garra branca do polegar
    const arm = (side: number) => {
      const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.4, -5.4, 0.8], blue, 2.05)
      ellipsoid(g, [side * 3.1, -7.8, 1.4], [2.9, 3.0, 2.8], blue)
      ellipsoid(g, [side * 3.1, -6.4, 2.4], [2, 1.6, 1.6], blueLight)
      for (const dx of [-1.2, 0.2, 1.6]) {
        voxelLine(g, [side * 3.1 + dx, -6.2, 4.0], [side * 3.1 + dx, -9.2, 4.0], blueDark, 0.45)
      }
      voxelLine(g, [side * 1.2, -8.6, 3.2], [side * 0.8, -10.2, 4.2], claw, 0.8)
      return g
    }

    // pernas com coxas, pés grandes e três garras brancas
    const leg = () => {
      const g = ellipsoid(new VoxelGrid(), [0, -2.4, 0], [3.6, 4.6, 3.3], blue)
      ellipsoid(g, [0, -7, 0.4], [2.5, 3.4, 2.5], blue)
      ellipsoid(g, [0, -10.4, 2.4], [3.5, 1.9, 5], blue)
      ellipsoid(g, [0, -9.4, 3.2], [2.6, 1.1, 3.4], blueLight)
      for (const x of [-2.3, 0, 2.3]) {
        voxelLine(g, [x, -10.8, 6.6], [x, -11.8, 8.8], claw, 0.95)
        voxelLine(g, [x, -11.8, 8.8], [x, -11.9, 10], claw, 0.55)
      }
      return g
    }

    // cauda cônica apontando para trás, levemente para cima
    const tailGrid = new VoxelGrid()
    const tailPath: Array<[number, number, number, number]> = [
      // y, z, raio, cor via índice
      [0, -1, 3.1, 0], [0.4, -4.5, 2.7, 0], [1, -8, 2.1, 0], [1.8, -11.5, 1.4, 1],
    ]
    for (const [y, z, r, dark] of tailPath) {
      ellipsoid(tailGrid, [0, y, z], [r, r, 2.6], dark ? blueDark : blue)
    }
    voxelLine(tailGrid, [0, 1.8, -11.5], [0, 3, -15.5], blueDark, 0.65)
    const tail = add(torso, [0, 0.8, -3.2], tailGrid)

    return {
      torso, head, jaw, tail,
      arms: [add(torso, [5.2, 7.6, 0.5], arm(1)), add(torso, [-5.2, 7.6, 0.5], arm(-1))],
      legs: [add(body, [4.6, 12.5, 0], leg()), add(body, [-4.6, 12.5, 0], leg())],
    }
  }, {
    voxelSize: size,
    propScale: 2.2,
    mouth: [0, 0, 14],
    chest: [0, 20, 10],
    grip: [0, 2, 11],
    special: (effects, { head, jaw, arms }, particles) => {
      const orb = buildEnergyOrbMesh(createEnergyMaterial(colors[2], 0.82), 0.089, {
        core: colors[0], mid: colors[1], tip: colors[2],
      })
      effects.add(orb)
      return (time, previous) => {
        const charge = THREE.MathUtils.smoothstep(time, 0.03, 0.68)
        const flight = THREE.MathUtils.smoothstep(time, 0.72, 1.8)
        const scale = charge * (1 - THREE.MathUtils.smoothstep(time, 1.65, 1.97))
        head.rotation.x = (0.22 - 0.4 * flight) * scale
        jaw.rotation.x = 0.49 * scale
        arms[0].rotation.x = arms[1].rotation.x = -scale * 0.86
        orb.position.set(0, 1.55 + flight * 0.25, 0.75 + flight * 1.15)
        orb.rotation.y = time * 7
        orb.scale.setScalar(scale)
        orb.visible = scale > 0.02
        if (previous <= 1.84 && time > 1.84) {
          particles.spawnEnergyParticles(orb.position.y, orb.position.z, 8, colors, true)
        }
        return scale
      }
    },
  })
}
