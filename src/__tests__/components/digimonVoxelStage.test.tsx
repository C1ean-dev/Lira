// @vitest-environment jsdom
import React from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Box3, Mesh, Vector3 } from 'three'
import { DigimonVoxelStage } from '../../components/chat/digibot/DigimonVoxelStage'
import { DigibotRpgScreen } from '../../components/chat/digibot/DigibotRpgScreen'
import { createAgumonVoxelRig, type VoxelDigimonAction } from '../../components/chat/digibot/voxel/agumonModel'
import { buildVoxelGeometry } from '../../components/chat/digibot/voxel/voxelBuilder'
import {
  createVoxelRigForSpecies,
  getRegisteredVoxelSlugs,
  hasInteractiveVoxelModel,
} from '../../components/chat/digibot/voxel/voxelRegistry'
import { getDigimonSpeciesById } from '../../services/bots/digimonCatalog'
import { getDigibotCooldowns } from '../../services/bots/digimonCooldowns'
import { clearProcessedDigibotMessages } from '../../services/bots/digimonEngine'
import { getDigibotSpaceState, resetDigibotSpaceState } from '../../services/bots/digimonStore'
import type { CaughtDigimon, TamerProfile } from '../../services/bots/digimonStore'

function advanceRig(rig: ReturnType<typeof createAgumonVoxelRig>, seconds: number, step = 0.05): void {
  const steps = Math.ceil(seconds / step)
  for (let i = 1; i <= steps; i++) {
    rig.update(step, i * step)
  }
}

describe('Digimon Voxel 3D builder, Agumon rig, and DigimonVoxelStage', () => {
  beforeEach(() => {
    resetDigibotSpaceState('ROOM-VOXEL-TEST')
    clearProcessedDigibotMessages()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('culls internal faces between adjacent voxels and generates valid geometry attributes', () => {
    const geom = buildVoxelGeometry([
      { x: 0, y: 0, z: 0, color: '#F59B1A' },
      { x: 1, y: 0, z: 0, color: '#FFB638' },
    ])

    expect(geom.getAttribute('position').count).toBe(40)
    expect(geom.getAttribute('normal').count).toBe(40)
    expect(geom.getAttribute('color').count).toBe(40)
    expect(geom.getIndex()?.count).toBe(60)
    geom.dispose()
  })

  it('animates Agumon eating, training with barbell effort, combat actions (attack, defend, special), and returns to idle', () => {
    const rig = createAgumonVoxelRig()
    expect(rig.getCurrentAction()).toBe('idle')
    expect(rig.getDebugState().meatScale).toBe(0)

    // Eat
    rig.playAction('eat')
    expect(rig.getCurrentAction()).toBe('eat')
    advanceRig(rig, 0.7, 0.05)
    const biteState = rig.getDebugState()
    expect(biteState.action).toBe('eat')
    expect(biteState.meatScale).toBeGreaterThan(0.5)
    expect(biteState.jawAngle).toBeGreaterThan(0.2)
    advanceRig(rig, 3.0, 0.1)
    expect(rig.getCurrentAction()).toBe('idle')
    expect(rig.getDebugState().meatScale).toBe(0)

    // Train (effort with barbell)
    rig.playAction('train')
    advanceRig(rig, 0.3, 0.05)
    const trainState = rig.getDebugState()
    expect(trainState.action).toBe('train')
    expect(trainState.barbellVisible).toBe(true)
    advanceRig(rig, 2.5, 0.1)
    expect(rig.getCurrentAction()).toBe('idle')
    expect(rig.getDebugState().barbellVisible).toBe(false)

    // Attack (forward dash)
    rig.playAction('attack')
    advanceRig(rig, 0.65, 0.05)
    const attackState = rig.getDebugState()
    expect(attackState.action).toBe('attack')
    expect(attackState.bodyZ).toBeGreaterThan(0.15)
    advanceRig(rig, 1.2, 0.1)
    expect(rig.getCurrentAction()).toBe('idle')

    // Defend (cyan energy shield)
    rig.playAction('defend')
    advanceRig(rig, 0.6, 0.05)
    const defendState = rig.getDebugState()
    expect(defendState.action).toBe('defend')
    expect(defendState.shieldScale).toBeGreaterThan(0.5)
    advanceRig(rig, 1.8, 0.1)
    expect(rig.getCurrentAction()).toBe('idle')
    expect(rig.getDebugState().shieldScale).toBe(0)

    // Special (Pepper Breath fireball)
    rig.playAction('special')
    advanceRig(rig, 0.9, 0.05)
    const specialState = rig.getDebugState()
    expect(specialState.action).toBe('special')
    expect(specialState.fireballScale).toBeGreaterThan(0.5)
    advanceRig(rig, 1.8, 0.1)
    expect(rig.getCurrentAction()).toBe('idle')
    expect(rig.getDebugState().fireballScale).toBe(0)

    const bonusActions: Array<Exclude<VoxelDigimonAction, 'idle'>> = ['happy', 'rest']
    for (const actType of bonusActions) {
      rig.playAction(actType)
      expect(rig.getCurrentAction()).toBe(actType)
    }

    rig.dispose()
  })

  it('registers Digimons from the roadmap with full action support', () => {
    const slugs = getRegisteredVoxelSlugs()
    expect(slugs).toEqual(expect.arrayContaining([
      'Agumon', 'Koromon', 'Greymon', 'Metal_Greymon', 'War_Greymon',
      'Tunomon', 'Gabumon', 'Garurumon', 'Were_Garurumon', 'Metal_Garurumon', 'Omegamon',
      'Tokomon', 'Patamon', 'Angemon', 'Holy_Angemon', 'Seraphimon',
      'Chibimon', 'V-mon', 'XV-mon', 'Paildramon', 'Imperialdramon(Dragon_Mode)', 'Fladramon', 'Lighdramon', 'Magnamon',
      'Mugendramon', 'Skull_Greymon', 'Monzaemon', 'Numemon', 'Andromon', 'Meramon',
      'Tyranomon', 'Dark_Tyranomon', 'Black_War_Greymon',
      'Orgemon', 'Centalmon', 'Drimogemon', 'Cerberumon', 'Cres_Garurumon',
      'Pegasmon', 'Prairiemon', 'Siesamon', 'Baalmon', 'Caturamon', 'Bastemon', 'Kyukimon',
      'Hippogriffomon', 'Tyilinmon', 'Anubimon', 'Kuzuhamon', 'Duftmon', 'Mitamamon', 'Valdurmon',
      'V-dramon', 'Aero_V-dramon', 'Ulforce_V-dramon',
      'Pyocomon', 'Piyomon', 'Birdramon', 'Garudamon', 'Hououmon',
      'Mochimon', 'Tentomon', 'Kabuterimon', 'Atlur_Kabuterimon_(Red)', 'Herakle_Kabuterimon',
      'Tanemon', 'Palmon', 'Togemon', 'Lilimon', 'Rosemon',
      'Pukamon', 'Gomamon', 'Ikkakumon', 'Zudomon', 'Vikemon',
      'Nyaromon', 'Plotmon', 'Tailmon', 'Angewomon', 'Ofanimon', 'Holydramon', 'Lady_Devimon', 'Lilithmon',
      'Guilmon', 'Growmon', 'Megalo_Growmon', 'Dukemon', 'Megidramon',
      'Terriermon', 'Galgomon', 'Rapidmon_Perfect', 'Saint_Galgomon',
      'Renamon', 'Kyubimon', 'Taomon', 'Sakuyamon',
      'Wormmon', 'Stingmon', 'Hawkmon', 'Aquilamon', 'Silphymon', 'Valkyrimon',
      'Armadimon', 'Ankylomon', 'Shakkoumon',
      'Impmon', 'Beelzebumon', 'Lopmon', 'Wendimon', 'Andiramon', 'Cherubimon_(Virtue)',
      'Elecmon', 'Leomon', 'Saber_Leomon', 'Betamon', 'Seadramon', 'Mega_Seadramon', 'Metal_Seadramon',
      'Whamon', 'Shellmon', 'Kuwagamon', 'Airdramon', 'Sukamon', 'Wizarmon', 'Gottsumon', 'Gazimon',
      'Candmon', 'Bakemon', 'Fantomon', 'Unimon', 'Yukidarumon', 'Mojyamon', 'Vegimon',
      'Pico_Devimon', 'Devimon', 'Vamdemon', 'Venom_Vamdemon', 'Piemon', 'Etemon', 'Metal_Etemon',
      'Pinochimon', 'Apocalymon', 'Diablomon',
      'DORUmon', 'Alphamon', 'Hackmon', 'JESmon', 'Gammamon',
    ]))
    expect(slugs).toHaveLength(148)

    for (const slug of slugs) {
      expect(hasInteractiveVoxelModel({ imageSlug: slug })).toBe(true)
      const rig = createVoxelRigForSpecies({ imageSlug: slug })!
      expect(rig).not.toBeNull()
      expect(rig.getCurrentAction()).toBe('idle')

      rig.playAction('eat')
      advanceRig(rig, 0.7, 0.05)
      expect(rig.getDebugState().meatScale).toBeGreaterThan(0.5)

      rig.playAction('train')
      advanceRig(rig, 0.25, 0.05)
      expect(rig.getDebugState().barbellVisible).toBe(true)

      rig.playAction('attack')
      advanceRig(rig, 0.65, 0.05)
      expect(rig.getDebugState().bodyZ).toBeGreaterThan(0.1)

      rig.playAction('defend')
      advanceRig(rig, 0.6, 0.05)
      expect(rig.getDebugState().shieldScale).toBeGreaterThan(0.5)

      rig.playAction('special')
      advanceRig(rig, 0.9, 0.05)
      expect(rig.getDebugState().fireballScale).toBeGreaterThan(0.5)

      advanceRig(rig, 2.5, 0.1)
      expect(rig.getCurrentAction()).toBe('idle')

      // Persistent rest loop while Digimon is in resting state
      rig.setResting(true)
      expect(rig.getCurrentAction()).toBe('rest')
      advanceRig(rig, 10, 0.1)
      expect(rig.getCurrentAction()).toBe('rest')

      // Temporary action while resting returns to 'rest' once finished
      rig.playAction('happy')
      expect(rig.getCurrentAction()).toBe('happy')
      advanceRig(rig, 2.6, 0.1)
      expect(rig.getCurrentAction()).toBe('rest')

      // Exiting resting state returns cleanly to 'idle'
      rig.setResting(false)
      expect(rig.getCurrentAction()).toBe('idle')

      // One-shot modal preview still ends after ACTION_DURATION.rest
      rig.playAction('rest')
      expect(rig.getCurrentAction()).toBe('rest')
      advanceRig(rig, 3.0, 0.1)
      expect(rig.getCurrentAction()).toBe('idle')

      rig.dispose()
    }
  })

  it.each([
    'Metal_Greymon', 'War_Greymon', 'Tunomon', 'Garurumon', 'Were_Garurumon', 'Metal_Garurumon',
    'Omegamon', 'Tokomon', 'Angemon', 'Holy_Angemon', 'Seraphimon',
    'Chibimon', 'XV-mon', 'Paildramon', 'Imperialdramon(Dragon_Mode)', 'Fladramon', 'Lighdramon', 'Magnamon',
    'Mugendramon', 'Skull_Greymon', 'Monzaemon', 'Numemon', 'Andromon', 'Meramon',
    'Tyranomon', 'Dark_Tyranomon', 'Black_War_Greymon',
    'Orgemon', 'Centalmon', 'Drimogemon', 'Cerberumon', 'Cres_Garurumon',
    'Pegasmon', 'Prairiemon', 'Siesamon', 'Baalmon', 'Caturamon', 'Bastemon', 'Kyukimon',
    'Hippogriffomon', 'Tyilinmon', 'Anubimon', 'Kuzuhamon', 'Duftmon', 'Mitamamon', 'Valdurmon',
    'DORUmon', 'Alphamon', 'Hackmon', 'JESmon', 'Gammamon',
  ])('grounds %s and releases its GPU resources', (imageSlug) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    const bounds = new Box3()
    const resources = new Set<Mesh['geometry'] | Mesh['material']>()
    rig.root.updateMatrixWorld(true)
    rig.root.traverse((part) => {
      if (!(part instanceof Mesh)) return
      resources.add(part.geometry)
      resources.add(part.material)
    })
    rig.root.traverseVisible((part) => {
      if (!(part instanceof Mesh)) return
      bounds.expandByObject(part)
    })

    expect(bounds.min.y).toBeCloseTo(0)
    expect(bounds.max.y).toBeLessThan(2.6)
    const disposals = [...resources].map((resource) => {
      const onDispose = vi.fn()
      if (Array.isArray(resource)) throw new Error('Expected one material per voxel mesh')
      resource.addEventListener('dispose', onDispose)
      return onDispose
    })
    rig.dispose()
    disposals.forEach((onDispose) => expect(onDispose).toHaveBeenCalledOnce())
  })

  it.each([
    { imageSlug: 'Alphamon', parts: ['pauldron-left', 'pauldron-right', 'sword', 'mantle'] },
    { imageSlug: 'Hackmon', parts: ['horn', 'cape', 'foreleg-left', 'foreleg-right', 'hindleg-left', 'hindleg-right'] },
    { imageSlug: 'JESmon', parts: ['scarf', 'blade-left', 'blade-right', 'tail-blade'] },
    { imageSlug: 'Gammamon', parts: ['bandana', 'eye-left', 'eye-right', 'horn-left', 'horn-right', 'nose-horn'] },
  ])('builds the signature parts of $imageSlug in the playable rig', ({ imageSlug, parts }) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    try {
      rig.root.updateMatrixWorld(true)
      const boundsFor = (name: string) => {
        const part = rig.root.getObjectByName(name)
        expect(part, name).toBeDefined()
        return new Box3().setFromObject(part!, true)
      }
      for (const name of parts) expect(boundsFor(name).isEmpty(), name).toBe(false)

      if (imageSlug === 'Alphamon') {
        expect(boundsFor('sword').getSize(new Vector3()).y).toBeGreaterThan(1.3)
        expect(boundsFor('pauldron-left').min.x).toBeGreaterThan(0)
        expect(boundsFor('pauldron-right').max.x).toBeLessThan(0)
      }
      if (imageSlug === 'Hackmon') {
        expect(boundsFor('foreleg-left').min.z).toBeGreaterThan(boundsFor('hindleg-left').max.z)
        expect(boundsFor('cape').min.z).toBeLessThan(boundsFor('hindleg-left').min.z)
      }
      if (imageSlug === 'JESmon') {
        expect(boundsFor('scarf').min.z).toBeLessThan(-0.5)
        expect(boundsFor('blade-left').getSize(new Vector3()).y).toBeGreaterThan(0.6)
        expect(boundsFor('blade-right').getSize(new Vector3()).y).toBeGreaterThan(0.6)
      }
      if (imageSlug === 'Gammamon') {
        expect(boundsFor('bandana').min.y).toBeLessThan(boundsFor('eye-left').min.y)
        expect(boundsFor('horn-left').max.y).toBeGreaterThan(boundsFor('eye-left').max.y)
        expect(boundsFor('nose-horn').max.z).toBeGreaterThan(boundsFor('eye-right').max.z)
      }
    } finally {
      rig.dispose()
    }
  })

  it('triggers eat, train, and combat animations in DigibotRpgScreen and opens interactive 3D modal on click', () => {
    const agumon = getDigimonSpeciesById(2)!
    const { rerender } = render(<DigimonVoxelStage species={agumon} size="lg" interactive={false} />)

    const stage = screen.getByTestId('digimon-voxel-stage')
    expect(stage.getAttribute('data-voxel-fallback')).toBe('sprite')
    expect(stage.getAttribute('data-voxel-interactive')).toBe('false')
    expect(stage.getAttribute('data-voxel-action')).toBe('idle')

    rerender(<DigimonVoxelStage species={agumon} size="lg" interactive={false} action={{ type: 'eat', id: 1 }} />)
    expect(screen.getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('eat')

    cleanup()

    const mockExecute = vi.fn()
    const partner: CaughtDigimon = {
      uid: 'digi-agu-1',
      speciesId: 2,
      rareData: false,
      level: 5,
      xp: 0,
      maxXp: 100,
      ivs: { hp: 20, atk: 24, def: 18, spa: 15, spd: 16, spe: 20 },
      ivPercent: 75,
      caughtAt: 1000,
      emotions: { light: 10, fury: 10, harmony: 10, shadow: 0 },
      bond: 15,
      stress: 25,
      careMistakes: 0,
      trainedStats: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      trainingCharges: 3,
      abi: 0,
      evolutionHistory: [2],
      highStressTicks: 0,
    }
    const spaceState = getDigibotSpaceState('ROOM-VOXEL-TEST')
    spaceState.activeSpawn = {
      spawnId: 'spawn-test-1',
      speciesId: 7,
      rareData: false,
      level: 5,
      ivs: { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 },
      ivPercent: 50,
      spawnedAt: 1000,
      channelId: 'bot-digibot',
    }

    const tamer: TamerProfile = {
      id: 'u-1',
      name: 'Tai',
      bits: 100,
      starterClaimed: true,
      selectedDigimonUid: partner.uid,
      digimons: [partner],
      digidexIds: [2],
      lastXpAt: 0,
      inventory: { food_light: 1 },
      callMinutesTotal: 0,
      lastCallTickAt: 0,
      lastEventAt: 0,
      lastCareAt: 0,
      activeBattle: {
        battleId: 'battle-1',
        spawnId: 'spawn-test-1',
        turn: 1,
        activeMemberIndex: 0,
        party: [
          {
            uid: partner.uid,
            speciesId: 2,
            name: 'Agumon',
            level: 5,
            attribute: 'Vaccine',
            stage: 'Rookie',
            rareData: false,
            hp: 40,
            maxHp: 40,
            atk: 20,
            def: 15,
            spa: 18,
            spd: 14,
            spe: 18,
            specialCooldown: 0,
            defending: false,
            charged: false,
          },
        ],
        enemy: {
          speciesId: 7,
          name: 'Gabumon',
          level: 5,
          attribute: 'Data',
          stage: 'Rookie',
          rarity: 'uncommon',
          rareData: false,
          hp: 45,
          maxHp: 45,
          atk: 16,
          def: 14,
          spa: 16,
          spd: 14,
          spe: 15,
          charging: false,
        },
        log: ['Batalha iniciada!'],
        startedAt: 1000,
      },
    }

    let screenVersion = 1
    const renderScreen = (ver: number) => (
      <DigibotRpgScreen
        roomId="ROOM-VOXEL-TEST"
        state={spaceState}
        version={ver}
        tamer={tamer}
        selectedDigimon={partner}
        isInCall={false}
        cooldowns={getDigibotCooldowns(spaceState, tamer, 1000, partner)}
        playerName="Tai"
        onExecuteCommand={mockExecute}
      />
    )

    const { rerender: rerenderScreen } = render(renderScreen(screenVersion))
    const bumpVersion = () => {
      screenVersion += 1
      rerenderScreen(renderScreen(screenVersion))
    }

    const arena = screen.getByTestId('digibot-battle-arena')

    // Combat animations
    act(() => {
      fireEvent.click(within(arena).getByRole('button', { name: /^Atacar$/i }))
    })
    expect(mockExecute).toHaveBeenCalledWith('/battle attack')
    expect(within(arena).getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('attack')
    bumpVersion()

    act(() => {
      fireEvent.click(within(arena).getByRole('button', { name: /^Defender$/i }))
    })
    expect(mockExecute).toHaveBeenCalledWith('/battle defend')
    expect(within(arena).getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('defend')
    bumpVersion()

    act(() => {
      fireEvent.click(within(arena).getByRole('button', { name: /^Especial$/i }))
    })
    expect(mockExecute).toHaveBeenCalledWith('/battle special')
    expect(within(arena).getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('special')
    bumpVersion()

    // Feed with elemental food
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Alimentar/i }))
    })
    expect(mockExecute).toHaveBeenCalledWith('/care alimentar food_light')
    expect(within(arena).getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('eat')
    bumpVersion()

    // Train (effort animation)
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /ATK/i }))
    })
    expect(mockExecute).toHaveBeenCalledWith('/train atk')
    expect(within(arena).getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('train')

    // Click main pedestal to open expanded interactive 3D modal
    const stages = screen.getAllByTestId('digimon-voxel-stage')
    const mainPedestalImg = within(stages[1]).getByRole('img', { name: 'Agumon' })
    act(() => {
      fireEvent.click(mainPedestalImg.parentElement!)
    })

    const modal = screen.getByTestId('digimon-voxel-modal')
    expect(modal).toBeTruthy()
    expect(within(modal).getByTestId('digimon-voxel-stage').getAttribute('data-voxel-interactive')).toBe('true')

    // Close modal via Escape
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' })
    })
    expect(screen.queryByTestId('digimon-voxel-modal')).toBeNull()
  })

  it('keeps DigimonVoxelStage and DigibotRpgScreen in rest animation throughout recovery state and returns to idle when awake', () => {
    const agumon = getDigimonSpeciesById(2)!
    const { rerender } = render(
      <DigimonVoxelStage species={agumon} size="lg" interactive={false} resting={true} />
    )
    expect(screen.getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('rest')

    rerender(<DigimonVoxelStage species={agumon} size="lg" interactive={false} resting={false} />)
    expect(screen.getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('idle')

    cleanup()

    const restingPartner: CaughtDigimon = {
      uid: 'digi-rest-1',
      speciesId: 2,
      rareData: false,
      level: 5,
      xp: 0,
      maxXp: 100,
      ivs: { hp: 20, atk: 20, def: 18, spa: 15, spd: 16, spe: 20 },
      ivPercent: 70,
      caughtAt: 1000,
      emotions: { light: 10, fury: 5, harmony: 10, shadow: 0 },
      bond: 20,
      stress: 10,
      careMistakes: 0,
      trainedStats: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      trainingCharges: 2,
      abi: 0,
      evolutionHistory: [2],
      highStressTicks: 0,
      restingUntil: 500_000,
      recoveryReason: 'rest',
    }
    const awakePartner: CaughtDigimon = {
      ...restingPartner,
      uid: 'digi-awake-2',
      speciesId: 7,
      restingUntil: undefined,
      recoveryReason: undefined,
    }

    const spaceState = getDigibotSpaceState('ROOM-VOXEL-TEST')
    const tamer: TamerProfile = {
      id: 'u-rest',
      name: 'Tai',
      bits: 100,
      starterClaimed: true,
      selectedDigimonUid: restingPartner.uid,
      digimons: [restingPartner, awakePartner],
      digidexIds: [2, 7],
      lastXpAt: 0,
      inventory: {},
      callMinutesTotal: 0,
      lastCallTickAt: 0,
      lastEventAt: 0,
      lastCareAt: 0,
    }

    const { rerender: rerenderScreen } = render(
      <DigibotRpgScreen
        roomId="ROOM-VOXEL-TEST"
        state={spaceState}
        version={1}
        tamer={tamer}
        selectedDigimon={restingPartner}
        isInCall={false}
        cooldowns={getDigibotCooldowns(spaceState, tamer, 1000, restingPartner)}
        playerName="Tai"
        onExecuteCommand={vi.fn()}
      />
    )

    const pedestalStage = screen.getByTestId('digimon-voxel-stage')
    expect(pedestalStage.getAttribute('data-voxel-action')).toBe('rest')

    // Expanded modal reflects ongoing resting state
    const pedestalImg = within(pedestalStage).getByRole('img', { name: 'Agumon' })
    act(() => {
      fireEvent.click(pedestalImg.parentElement!)
    })
    const modal = screen.getByTestId('digimon-voxel-modal')
    expect(within(modal).getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('rest')

    // Once recovery timer expires, both modal and main pedestal return to idle
    rerenderScreen(
      <DigibotRpgScreen
        roomId="ROOM-VOXEL-TEST"
        state={spaceState}
        version={2}
        tamer={tamer}
        selectedDigimon={restingPartner}
        isInCall={false}
        cooldowns={getDigibotCooldowns(spaceState, tamer, 600_000, restingPartner)}
        playerName="Tai"
        onExecuteCommand={vi.fn()}
      />
    )
    expect(within(screen.getByTestId('digimon-voxel-modal')).getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('idle')
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' })
    })
    expect(screen.getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('idle')

    // Back in resting state, then switching to an awake partner clears rest animation
    rerenderScreen(
      <DigibotRpgScreen
        roomId="ROOM-VOXEL-TEST"
        state={spaceState}
        version={3}
        tamer={tamer}
        selectedDigimon={restingPartner}
        isInCall={false}
        cooldowns={getDigibotCooldowns(spaceState, tamer, 1000, restingPartner)}
        playerName="Tai"
        onExecuteCommand={vi.fn()}
      />
    )
    expect(screen.getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('rest')

    rerenderScreen(
      <DigibotRpgScreen
        roomId="ROOM-VOXEL-TEST"
        state={spaceState}
        version={4}
        tamer={{ ...tamer, selectedDigimonUid: awakePartner.uid }}
        selectedDigimon={awakePartner}
        isInCall={false}
        cooldowns={getDigibotCooldowns(spaceState, tamer, 1000, awakePartner)}
        playerName="Tai"
        onExecuteCommand={vi.fn()}
      />
    )
    expect(screen.getByTestId('digimon-voxel-stage').getAttribute('data-voxel-action')).toBe('idle')
  })
})
