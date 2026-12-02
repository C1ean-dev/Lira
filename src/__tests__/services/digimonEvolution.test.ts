import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearProcessedDigibotMessages,
  processDigibotCallTick,
  processDigibotMessage,
} from '../../services/bots/digimonEngine'
import { getDigibotSpaceState, resetDigibotSpaceState } from '../../services/bots/digimonStore'
import { getDigimonSpeciesById, getEvolutionRoutes } from '../../services/bots/digimonCatalog'
import { DIGIBOT_CHANNEL_ID } from '../../utils/roomChannels'

describe('Digimon branching evolution web, emotions, overtraining, catalysts & micro-events', () => {
  const ROOM_ID = 'ROOM-EVO-TEST'

  beforeEach(() => {
    resetDigibotSpaceState(ROOM_ID)
    clearProcessedDigibotMessages()
  })

  it('models Patamon branching web and reconvergent Megas accurately', () => {
    const patamonRoutes = getEvolutionRoutes(13).map((r) => getDigimonSpeciesById(r.targetId)?.name)
    expect(patamonRoutes).toEqual(
      expect.arrayContaining(['Angemon', 'Pegasusmon', 'Prairiemon', 'Seasarmon', 'Devimon'])
    )

    // Tanto MagnaAngemon (15) quanto Baalmon (129) convergem em Seraphimon (16)
    expect(getEvolutionRoutes(15).some((r) => r.targetId === 16)).toBe(true)
    expect(getEvolutionRoutes(129).some((r) => r.targetId === 16)).toBe(true)

    // Tanto Cerberumon (130) quanto Caturamon (131) convergem em CresGarurumon (137)
    expect(getEvolutionRoutes(130).some((r) => r.targetId === 137)).toBe(true)
    expect(getEvolutionRoutes(131).some((r) => r.targetId === 137)).toBe(true)
  })

  it('branches Patamon evolution based on dominant emotion (Light vs Harmony vs Fury)', async () => {
    // 1. Tamer Light -> Angemon
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-pick-light',
      senderId: 'u-light',
      senderName: 'TK',
      content: '/pick patamon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotSpaceState(ROOM_ID)
    const dLight = state.tamers['u-light'].digimons[0]
    dLight.level = 15
    dLight.xp = 395
    dLight.emotions = { light: 65, fury: 5, harmony: 5, shadow: 0 }
    dLight.ivs = { hp: 10, atk: 10, def: 10, spa: 30, spd: 10, spe: 10 }

    processDigibotCallTick({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-light', name: 'TK' }],
      now: 70_000,
      rng: () => 0.9,
    })
    expect(dLight.speciesId).toBe(14) // Angemon

    // 2. Tamer Harmony -> Prairiemon
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-pick-harmony',
      senderId: 'u-harm',
      senderName: 'Hikari',
      content: '/pick patamon',
      now: 2000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const dHarm = state.tamers['u-harm'].digimons[0]
    dHarm.level = 15
    dHarm.xp = 395
    dHarm.emotions = { light: 5, fury: 5, harmony: 70, shadow: 0 }
    dHarm.ivs = { hp: 10, atk: 28, def: 10, spa: 10, spd: 10, spe: 10 }

    processDigibotCallTick({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-harm', name: 'Hikari' }],
      now: 71_000,
      rng: () => 0.9,
    })
    expect(dHarm.speciesId).toBe(127) // Prairiemon
  })

  it('triggers care mistake and Dark Digivolution when overtraining at high stress, and supports /dedigivolve', async () => {
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dark-pick',
      senderId: 'u-dark',
      senderName: 'Tai',
      content: '/pick agumon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotSpaceState(ROOM_ID)
    const agumon = state.tamers['u-dark'].digimons[0]
    agumon.speciesId = 3 // Greymon
    agumon.evolutionHistory = [2, 3]
    agumon.level = 29
    agumon.xp = 745
    agumon.maxXp = 750
    agumon.stress = 75
    agumon.careMistakes = 1
    agumon.trainingCharges = 1

    const trainReply = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dark-train',
      senderId: 'u-dark',
      senderName: 'Tai',
      content: '/train atk',
      now: 20_000,
      skipDescriptionFetch: true,
    })

    expect(agumon.trainingCharges).toBe(0)
    expect(agumon.level).toBe(29) // Treinar não dá mais XP
    expect(agumon.careMistakes).toBe(2)
    expect(trainReply.some((m) => m.content.includes('Sobrecarga'))).toBe(true)

    const callReplies = processDigibotCallTick({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-dark', name: 'Tai' }],
      now: 80_000,
      rng: () => 0.9,
    })

    expect(agumon.speciesId).toBe(96) // SkullGreymon
    expect(agumon.emotions.shadow).toBeGreaterThan(10)
    expect(callReplies.some((m) => m.botEmbed?.title.includes('SkullGreymon'))).toBe(true)

    // De-Digivolve volta para Greymon (com +5 ABI, menos estresse e emoções reiniciadas) para tentar outro caminho
    const dedigi = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dark-dedigi',
      senderId: 'u-dark',
      senderName: 'Tai',
      content: '/dedigivolve',
      now: 90_000,
      skipDescriptionFetch: true,
    })
    expect(agumon.speciesId).toBe(3) // Greymon
    expect(agumon.abi).toBe(5)
    expect(agumon.level).toBe(16)
    expect(agumon.emotions).toEqual({ light: 10, fury: 10, harmony: 10, shadow: 10 })
    expect(dedigi[0].botEmbed?.title).toContain('De-Digivolution')
  })

  it('supports /shop, /buy, /catalyst (Digi-Egg of Courage & Calm Berry), /care, and /event', async () => {
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'shop-pick',
      senderId: 'u-vee',
      senderName: 'Davis',
      content: '/pick veemon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotSpaceState(ROOM_ID)
    const tamer = state.tamers['u-vee']
    const veemon = tamer.digimons[0]
    tamer.bits = 200

    const shopReply = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'shop-list',
      senderId: 'u-vee',
      senderName: 'Davis',
      content: '/shop',
      now: 2000,
      skipDescriptionFetch: true,
    })
    expect(shopReply[0].botEmbed?.title).toContain('Loja Digital')

    const buyReply = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'shop-buy',
      senderId: 'u-vee',
      senderName: 'Davis',
      content: '/buy digi_egg_courage',
      now: 3000,
      skipDescriptionFetch: true,
    })
    expect(buyReply[0].botEmbed?.title).toContain('Digi-Ovo da Coragem')
    expect(tamer.bits).toBe(120)

    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'shop-equip',
      senderId: 'u-vee',
      senderName: 'Davis',
      content: '/catalyst digi_egg_courage',
      now: 4000,
      skipDescriptionFetch: true,
    })
    expect(veemon.equippedCatalyst).toBe('digi_egg_courage')

    veemon.level = 15
    veemon.xp = 390
    processDigibotCallTick({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-vee', name: 'Davis' }],
      now: 80_000,
      rng: () => 0.9,
    })
    expect(veemon.speciesId).toBe(48) // Flamedramon!
    expect(veemon.equippedCatalyst).toBeUndefined()

    // Micro-evento + escolha
    const evStart = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-start',
      senderId: 'u-vee',
      senderName: 'Davis',
      content: '/event',
      now: 300_000,
      rng: () => 0.0,
      skipDescriptionFetch: true,
    })
    expect(tamer.pendingEvent).toBeDefined()
    expect(evStart[0].botEmbed?.actions?.length).toBe(3)

    const evChoose = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-choose',
      senderId: 'u-vee',
      senderName: 'Davis',
      content: '/event 1',
      now: 310_000,
      skipDescriptionFetch: true,
    })
    expect(tamer.pendingEvent).toBeUndefined()
    expect(evChoose[0].botEmbed?.title).toContain('Resultado')

    // /care descansar reduz estresse (-20) e aplica trava de 5 minutos
    veemon.stress = 50
    const careReply = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'care-rest',
      senderId: 'u-vee',
      senderName: 'Davis',
      content: '/care descansar',
      now: 320_000,
      skipDescriptionFetch: true,
    })
    expect(careReply[0].content).toContain('descansou')
    expect(veemon.stress).toBe(30)
    expect(veemon.recoveryReason).toBe('rest')
    expect(veemon.restingUntil).toBe(320_000 + 5 * 60_000)

    const treeReply = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'tree-view',
      senderId: 'u-vee',
      senderName: 'Davis',
      content: '/tree',
      now: 330_000,
      skipDescriptionFetch: true,
    })
    expect(treeReply[0].botEmbed?.title).toContain('Teia Evolutiva')
  })

  it('adds care mistake when neglected with extreme stress across 3 call ticks', async () => {
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'neglect-pick',
      senderId: 'u-neg',
      senderName: 'Matt',
      content: '/pick gabumon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotSpaceState(ROOM_ID)
    const gabumon = state.tamers['u-neg'].digimons[0]
    gabumon.stress = 85

    processDigibotCallTick({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-neg', name: 'Matt' }],
      now: 70_000,
      rng: () => 0.9,
    })
    processDigibotCallTick({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-neg', name: 'Matt' }],
      now: 130_000,
      rng: () => 0.9,
    })
    const thirdTick = processDigibotCallTick({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-neg', name: 'Matt' }],
      now: 190_000,
      rng: () => 0.9,
    })

    expect(gabumon.careMistakes).toBe(1)
    expect(thirdTick.some((m) => m.botEmbed?.title.includes('Cuidado negligenciado'))).toBe(true)
  })

  it('binds micro-events to the originating partner UID and rejects stale event instances', async () => {
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-bind-pick',
      senderId: 'u-bind',
      senderName: 'Sora',
      content: '/pick agumon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })

    const state = getDigibotSpaceState(ROOM_ID)
    const tamer = state.tamers['u-bind']
    tamer.bits = 200
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-bind-buy',
      senderId: 'u-bind',
      senderName: 'Sora',
      content: '/buy digitama_classic',
      now: 1200,
      skipDescriptionFetch: true,
    })
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-bind-hatch',
      senderId: 'u-bind',
      senderName: 'Sora',
      content: '/hatch digitama_classic',
      now: 1400,
      rng: () => 0.25, // Tsunomon
      skipDescriptionFetch: true,
    })

    const agumon = tamer.digimons[0]
    const tsunomon = tamer.digimons[1]
    expect(tamer.selectedDigimonUid).toBe(agumon.uid)

    // Abre micro-evento com Agumon selecionado (rng 0 -> corrupted_data; escolha 1 dá light+12, bond+8, xp+12)
    const evPrompt = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-bind-open',
      senderId: 'u-bind',
      senderName: 'Sora',
      content: '/event',
      now: 400_000,
      rng: () => 0.0,
      skipDescriptionFetch: true,
    })
    const instanceCmd = evPrompt[0].botEmbed?.actions?.[0]?.command ?? ''
    expect(instanceCmd).toMatch(/^\/event ev-/)

    // Troca o parceiro selecionado para Tsunomon antes de responder ao evento original
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-bind-switch',
      senderId: 'u-bind',
      senderName: 'Sora',
      content: '/select 2',
      now: 401_000,
      skipDescriptionFetch: true,
    })
    expect(tamer.selectedDigimonUid).toBe(tsunomon.uid)

    const tsunomonLightBefore = tsunomon.emotions.light
    const tsunomonBondBefore = tsunomon.bond
    const agumonLightBefore = agumon.emotions.light
    const agumonBondBefore = agumon.bond

    // Responde ao evento original clicando no botão (contém o instanceId)
    const res = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-bind-answer',
      senderId: 'u-bind',
      senderName: 'Sora',
      content: instanceCmd,
      now: 402_000,
      skipDescriptionFetch: true,
    })
    expect(res[0].botEmbed?.footer).toContain('Agumon')
    expect(agumon.emotions.light).toBe(agumonLightBefore + 12)
    expect(agumon.bond).toBe(agumonBondBefore + 8)
    expect(tsunomon.emotions.light).toBe(tsunomonLightBefore)
    expect(tsunomon.bond).toBe(tsunomonBondBefore)

    // Reutilizar o mesmo instanceId depois de respondido é recusado sem alterar ninguém
    const stale = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-bind-stale',
      senderId: 'u-bind',
      senderName: 'Sora',
      content: instanceCmd,
      now: 403_000,
      skipDescriptionFetch: true,
    })
    expect(stale[0].content).toContain('já foi respondido ou expirou')
    expect(agumon.emotions.light).toBe(agumonLightBefore + 12)
    expect(tsunomon.emotions.light).toBe(tsunomonLightBefore)
  })

  it('strictly blocks MetalGreymon -> WarGreymon when bond is below 25 until bond requirement is met', async () => {
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'strict-pick',
      senderId: 'u-strict',
      senderName: 'Tai',
      content: '/pick agumon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotSpaceState(ROOM_ID)
    const partner = state.tamers['u-strict'].digimons[0]
    partner.speciesId = 4 // MetalGreymon
    partner.evolutionHistory = [2, 3, 4]
    partner.level = 44
    partner.xp = 1120
    partner.maxXp = 1125
    partner.bond = 10 // WarGreymon exige Vínculo >= 25
    partner.careMistakes = 0

    processDigibotCallTick({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-strict', name: 'Tai' }],
      now: 70_000,
      rng: () => 0.9,
    })
    expect(partner.level).toBe(45)
    expect(partner.speciesId).toBe(4) // Continua MetalGreymon sem furar o requisito de vínculo

    // Quando cumpre Vínculo >= 25 e recebe XP de chamada, evolui normalmente para WarGreymon
    partner.bond = 25
    processDigibotCallTick({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-strict', name: 'Tai' }],
      now: 140_000,
      rng: () => 0.9,
    })
    expect(partner.speciesId).toBe(5) // WarGreymon
  })

  it('prevents releasing the sole partner and prevents claiming starter bonus twice', async () => {
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'once-pick',
      senderId: 'u-once',
      senderName: 'Joe',
      content: '/pick patamon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotSpaceState(ROOM_ID)
    const tamer = state.tamers['u-once']
    expect(tamer.starterClaimed).toBe(true)
    expect(tamer.bits).toBe(100)

    const releaseAlone = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'once-release',
      senderId: 'u-once',
      senderName: 'Joe',
      content: '/release 1',
      now: 2000,
      skipDescriptionFetch: true,
    })
    expect(releaseAlone[0].content).toContain('não pode liberar seu único parceiro')
    expect(tamer.digimons).toHaveLength(1)
    expect(tamer.bits).toBe(100)

    // Mesmo se a equipe ficasse vazia por outro motivo, starterClaimed impede novo bônus inicial
    tamer.digimons = []
    const repick = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'once-repick',
      senderId: 'u-once',
      senderName: 'Joe',
      content: '/pick agumon',
      now: 3000,
      skipDescriptionFetch: true,
    })
    expect(repick[0].content).toContain('já resgatou seu parceiro inicial')
    expect(tamer.digimons).toHaveLength(0)
    expect(tamer.bits).toBe(100)
  })
})
