import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearProcessedDigibotMessages,
  processDigibotCallTick,
  processDigibotMessage,
} from '../../services/bots/digimonEngine'
import {
  getDigibotProfileState,
  resetDigibotProfileState,
  type CaughtDigimon,
} from '../../services/bots/digimonStore'
import {
  CHAMPION_SPECIES_IDS,
  DIGIMON_SPECIES,
  ROOKIE_SPECIES_IDS,
  getDigimonSpeciesById,
  getEvolutionRoutes,
} from '../../services/bots/digimonCatalog'
import {
  DIGIBOT_SHOP_CATEGORIES,
  DIGIBOT_SHOP_ITEMS,
  TRAINING_EMOTION_BY_STAT,
  getShopItemById,
  pickAnomalyDropItem,
  pickNextEvolution,
} from '../../services/bots/digimonEvolution'
import { DIGIBOT_CHANNEL_ID } from '../../utils/roomChannels'

describe('Digimon branching evolution web, emotions, overtraining, catalysts & micro-events', () => {
  beforeEach(() => {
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
    resetDigibotProfileState('u-light')
    resetDigibotProfileState('u-harm')
    // 1. Tamer Light -> Angemon
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-pick-light',
      senderId: 'u-light',
      senderName: 'TK',
      content: '/pick patamon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotProfileState('u-light')
    const dLight = state.tamers['u-light'].digimons[0]
    dLight.level = 15
    dLight.xp = 395
    dLight.emotions = { light: 65, fury: 5, harmony: 5, shadow: 0 }
    dLight.ivs = { hp: 10, atk: 10, def: 10, spa: 30, spd: 10, spe: 10 }

    processDigibotCallTick({
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-light', name: 'TK' }],
      now: 70_000,
      rng: () => 0.9,
    })
    expect(dLight.speciesId).toBe(14) // Angemon

    // 2. Tamer Harmony -> Prairiemon
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-pick-harmony',
      senderId: 'u-harm',
      senderName: 'Hikari',
      content: '/pick patamon',
      now: 2000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const dHarm = getDigibotProfileState('u-harm').tamers['u-harm'].digimons[0]
    dHarm.level = 15
    dHarm.xp = 395
    dHarm.emotions = { light: 5, fury: 5, harmony: 70, shadow: 0 }
    dHarm.ivs = { hp: 10, atk: 28, def: 10, spa: 10, spd: 10, spe: 10 }

    processDigibotCallTick({
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-harm', name: 'Hikari' }],
      now: 71_000,
      rng: () => 0.9,
    })
    expect(dHarm.speciesId).toBe(127) // Prairiemon
  })

  it('triggers care mistake and Dark Digivolution when overtraining at high stress, and supports /dedigivolve', async () => {
    resetDigibotProfileState('u-dark')
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dark-pick',
      senderId: 'u-dark',
      senderName: 'Tai',
      content: '/pick agumon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotProfileState('u-dark')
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
    resetDigibotProfileState('u-vee')
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'shop-pick',
      senderId: 'u-vee',
      senderName: 'Davis',
      content: '/pick veemon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotProfileState('u-vee')
    const tamer = state.tamers['u-vee']
    const veemon = tamer.digimons[0]
    tamer.bits = 200

    const shopReply = await processDigibotMessage({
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
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-vee', name: 'Davis' }],
      now: 80_000,
      rng: () => 0.9,
    })
    expect(veemon.speciesId).toBe(48) // Flamedramon!
    expect(veemon.equippedCatalyst).toBeUndefined()

    // Micro-evento + escolha
    const evStart = await processDigibotMessage({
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

  it('catalisadores só guiam a rota, sem bônus de elemento (comidas cuidam das emoções)', async () => {
    const catalysts = DIGIBOT_SHOP_ITEMS.filter((item) => item.kind === 'catalyst')
    expect(catalysts.length).toBeGreaterThan(0)
    for (const item of catalysts) {
      expect(item.description).not.toMatch(/\+\d+\s*(Luz|Fúria|Harmonia|Sombra)/)
    }
    // Comidas continuam sendo a fonte de emoção da loja: ganha uma, perde a oposta
    const opposite = { light: 'shadow', shadow: 'light', fury: 'harmony', harmony: 'fury' } as const
    for (const food of DIGIBOT_SHOP_ITEMS.filter((item) => item.kind === 'food')) {
      expect(food.foodEffect?.emotionGain).toBe(10)
      expect(food.foodEffect?.emotionLoss).toBe(10)
      expect(food.foodEffect?.oppositeEmotion).toBe(opposite[food.foodEffect!.emotion])
    }

    resetDigibotProfileState('u-cat')
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'cat-pick',
      senderId: 'u-cat',
      senderName: 'TK',
      content: '/pick patamon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const tamer = getDigibotProfileState('u-cat').tamers['u-cat']
    const patamon = tamer.digimons[0]
    tamer.bits = 500
    const emotionsBefore = { ...patamon.emotions }

    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'cat-buy',
      senderId: 'u-cat',
      senderName: 'TK',
      content: '/buy digi_egg_hope',
      now: 2000,
      skipDescriptionFetch: true,
    })
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'cat-equip',
      senderId: 'u-cat',
      senderName: 'TK',
      content: '/catalyst digi_egg_hope',
      now: 3000,
      skipDescriptionFetch: true,
    })
    expect(patamon.equippedCatalyst).toBe('digi_egg_hope')
    expect(patamon.emotions).toEqual(emotionsBefore)
  })

  it('treinamento alimenta a emoção do atributo (HP Luz, ATK/SPA Fúria, DEF/SPD Harmonia, SPE Sombra)', async () => {
    expect(TRAINING_EMOTION_BY_STAT).toEqual({
      hp: 'light',
      atk: 'fury',
      def: 'harmony',
      spa: 'fury',
      spd: 'harmony',
      spe: 'shadow',
    })

    resetDigibotProfileState('u-train-emo')
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'te-pick',
      senderId: 'u-train-emo',
      senderName: 'Mimi',
      content: '/pick agumon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const mon = getDigibotProfileState('u-train-emo').tamers['u-train-emo'].digimons[0]
    mon.emotions = { light: 10, fury: 10, harmony: 10, shadow: 10 }
    mon.trainingCharges = 10
    for (const key of Object.keys(mon.ivs) as Array<keyof typeof mon.ivs>) mon.ivs[key] = 31

    const train = async (stat: string, now: number) => {
      mon.stress = 0
      return processDigibotMessage({
        channelId: DIGIBOT_CHANNEL_ID,
        messageId: `te-${stat}`,
        senderId: 'u-train-emo',
        senderName: 'Mimi',
        content: `/train ${stat}`,
        now,
        skipDescriptionFetch: true,
      })
    }

    const hpReply = await train('hp', 2000)
    expect(hpReply[0].content).toContain('Luz +8')
    expect(mon.emotions).toEqual({ light: 18, fury: 10, harmony: 10, shadow: 10 })

    await train('def', 3000)
    expect(mon.emotions).toEqual({ light: 18, fury: 10, harmony: 18, shadow: 10 })

    await train('spe', 4000)
    expect(mon.emotions).toEqual({ light: 18, fury: 10, harmony: 18, shadow: 18 })

    await train('spa', 5000)
    expect(mon.emotions).toEqual({ light: 18, fury: 18, harmony: 18, shadow: 18 })
  })

  it('adds care mistake when neglected with extreme stress across 3 call ticks', async () => {
    resetDigibotProfileState('u-neg')
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'neglect-pick',
      senderId: 'u-neg',
      senderName: 'Matt',
      content: '/pick gabumon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotProfileState('u-neg')
    const gabumon = state.tamers['u-neg'].digimons[0]
    gabumon.stress = 85

    processDigibotCallTick({
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-neg', name: 'Matt' }],
      now: 70_000,
      rng: () => 0.9,
    })
    processDigibotCallTick({
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-neg', name: 'Matt' }],
      now: 130_000,
      rng: () => 0.9,
    })
    const thirdTick = processDigibotCallTick({
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-neg', name: 'Matt' }],
      now: 190_000,
      rng: () => 0.9,
    })

    expect(gabumon.careMistakes).toBe(1)
    expect(thirdTick.some((m) => m.botEmbed?.title.includes('Cuidado negligenciado'))).toBe(true)
  })

  it('binds micro-events to the originating partner UID and rejects stale event instances', async () => {
    resetDigibotProfileState('u-bind')
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-bind-pick',
      senderId: 'u-bind',
      senderName: 'Sora',
      content: '/pick agumon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })

    const state = getDigibotProfileState('u-bind')
    const tamer = state.tamers['u-bind']
    tamer.bits = 200
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ev-bind-buy',
      senderId: 'u-bind',
      senderName: 'Sora',
      content: '/buy digitama_classic',
      now: 1200,
      skipDescriptionFetch: true,
    })
    await processDigibotMessage({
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
    resetDigibotProfileState('u-strict')
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'strict-pick',
      senderId: 'u-strict',
      senderName: 'Tai',
      content: '/pick agumon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotProfileState('u-strict')
    const partner = state.tamers['u-strict'].digimons[0]
    partner.speciesId = 4 // MetalGreymon
    partner.evolutionHistory = [2, 3, 4]
    partner.level = 44
    partner.xp = 1120
    partner.maxXp = 1125
    partner.bond = 10 // WarGreymon exige Vínculo >= 25
    partner.careMistakes = 0

    processDigibotCallTick({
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
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-strict', name: 'Tai' }],
      now: 140_000,
      rng: () => 0.9,
    })
    expect(partner.speciesId).toBe(5) // WarGreymon
  })

  it('prevents releasing the sole partner and prevents claiming starter bonus twice', async () => {
    resetDigibotProfileState('u-once')
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'once-pick',
      senderId: 'u-once',
      senderName: 'Joe',
      content: '/pick patamon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotProfileState('u-once')
    const tamer = state.tamers['u-once']
    expect(tamer.starterClaimed).toBe(true)
    expect(tamer.bits).toBe(100)

    const releaseAlone = await processDigibotMessage({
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

  it('lists the new shop tools with approved prices and keeps tools/eggs out of anomaly drops', () => {
    expect(getShopItemById('capture_net')).toMatchObject({ price: 150, kind: 'tool' })
    expect(getShopItemById('repair_kit')).toMatchObject({ price: 60, kind: 'tool' })
    expect(getShopItemById('digitama_champion')).toMatchObject({ price: 350, kind: 'egg' })
    expect(getShopItemById('xp_dice')).toMatchObject({ price: 50, kind: 'tool' })
    expect(getShopItemById('toy_digital')).toMatchObject({ price: 25, kind: 'tool' })
    expect(getShopItemById('training_supplement')).toMatchObject({ price: 40, kind: 'tool' })
    expect(getShopItemById('digivice_expansion')).toMatchObject({ price: 500, kind: 'tool' })
    expect(getShopItemById('iv_dice')).toMatchObject({ price: 200, kind: 'tool' })
    // Ajustes de preço aprovados
    expect(getShopItemById('calm_berry')).toMatchObject({ price: 70, kind: 'consumable' })
    expect(getShopItemById('dark_chip')).toMatchObject({ price: 60, kind: 'catalyst' })

    const toolsCategory = DIGIBOT_SHOP_CATEGORIES.find((c) => c.id === 'ferramentas')
    expect(toolsCategory?.name).toBe('Ferramentas')
    expect(toolsCategory?.items.map((i) => i.id)).toEqual([
      'capture_net',
      'repair_kit',
      'xp_dice',
      'toy_digital',
      'training_supplement',
      'digivice_expansion',
      'iv_dice',
    ])
    // Ovo Campeão entra na categoria DigiTama
    expect(DIGIBOT_SHOP_CATEGORIES.find((c) => c.id === 'digitama')?.items.map((i) => i.id)).toContain(
      'digitama_champion'
    )

    // Pool de Champion para o DigiTama Campeão: 45 espécies Champion (com Tenkomon) do catálogo
    expect(CHAMPION_SPECIES_IDS).toHaveLength(45)
    expect(CHAMPION_SPECIES_IDS.every((id) => getDigimonSpeciesById(id)?.stage === 'Champion')).toBe(true)

    // Drops de anomalia nunca são ovos nem ferramentas (propriedade sobre muitas rolagens)
    let seed = 42
    const rng = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31
      return seed / 2 ** 31
    }
    const droppedKinds = new Set<string>()
    for (let i = 0; i < 500; i++) {
      const drop = pickAnomalyDropItem('mega', rng)
      if (drop) droppedKinds.add(drop.kind)
    }
    expect(droppedKinds.size).toBeGreaterThan(0)
    expect([...droppedKinds].sort()).toEqual(['catalyst', 'consumable', 'food'])
    expect(DIGIBOT_SHOP_ITEMS.filter((i) => i.kind === 'tool').length).toBe(7)
  })
})

describe('rotas que desbloqueiam as 18 espécies antes inalcançáveis', () => {
  const IVS_BASE = { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 }
  const EMOTIONS_BASE = { light: 10, fury: 10, harmony: 10, shadow: 10 }

  function pick(speciesId: number, overrides: Partial<CaughtDigimon> = {}): number | null {
    const species = getDigimonSpeciesById(speciesId)!
    const partner: CaughtDigimon = {
      uid: 'evo-test',
      speciesId,
      rareData: false,
      level: 16,
      xp: 0,
      maxXp: 100,
      ivs: { ...IVS_BASE },
      ivPercent: 50,
      caughtAt: 0,
      emotions: { ...EMOTIONS_BASE },
      bond: 20,
      stress: 10,
      careMistakes: 0,
      trainedStats: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      trainingCharges: 3,
      abi: 0,
      evolutionHistory: [speciesId],
      highStressTicks: 0,
      ...overrides,
    }
    return pickNextEvolution(partner, species)?.targetSpecies.id ?? null
  }

  const furyAtk = { emotions: { ...EMOTIONS_BASE, fury: 70 }, ivs: { ...IVS_BASE, atk: 30 } }
  const lightSpe = { emotions: { ...EMOTIONS_BASE, light: 70 }, ivs: { ...IVS_BASE, spe: 30 } }
  const lightDef = { emotions: { ...EMOTIONS_BASE, light: 70 }, ivs: { ...IVS_BASE, def: 30 } }
  const lightHp = { emotions: { ...EMOTIONS_BASE, light: 70 }, ivs: { ...IVS_BASE, hp: 30 } }
  const lightSpa = { emotions: { ...EMOTIONS_BASE, light: 70 }, ivs: { ...IVS_BASE, spa: 30 } }
  const harmonyHp = { emotions: { ...EMOTIONS_BASE, harmony: 70 }, ivs: { ...IVS_BASE, hp: 30 } }
  const furyDef = { emotions: { ...EMOTIONS_BASE, fury: 70 }, ivs: { ...IVS_BASE, def: 30 } }
  const shadowSpa = { emotions: { ...EMOTIONS_BASE, shadow: 70 }, ivs: { ...IVS_BASE, spa: 30 } }
  const shadowDef = { emotions: { ...EMOTIONS_BASE, shadow: 70 }, ivs: { ...IVS_BASE, def: 30 } }

  it('roster tem 154 espécies e a linha do Diaboromon nasce dos ovos por estágio', () => {
    expect(DIGIMON_SPECIES).toHaveLength(154)
    // Keramon (Rookie) nasce do DigiTama de Batalha; Chrysalimon (Champion) do DigiTama Campeão
    expect(ROOKIE_SPECIES_IDS).toContain(149)
    expect(CHAMPION_SPECIES_IDS).toContain(150)
    expect(getDigimonSpeciesById(149)?.name).toBe('Keramon')
    expect(getDigimonSpeciesById(150)?.name).toBe('Chrysalimon')
    expect(getDigimonSpeciesById(151)?.name).toBe('Infermon')
    expect(getDigimonSpeciesById(152)).toMatchObject({ name: 'Tenkomon', stage: 'Champion', attribute: 'Virus' })
    expect(getDigimonSpeciesById(153)).toMatchObject({ name: 'Sekkamon', stage: 'Ultimate', attribute: 'Virus' })
    expect(getDigimonSpeciesById(154)).toMatchObject({ name: 'Yukinamon', stage: 'Mega', attribute: 'Virus' })
  })

  it('todas as espécies são alcançáveis a partir dos ovos (inalcançáveis 18 -> 0)', () => {
    // Sementes: tudo que nasce de ovo (In-Training do Clássico, Rookie do de Batalha)
    const reachable = new Set<number>()
    const queue: number[] = []
    for (const species of DIGIMON_SPECIES) {
      if (species.stage === 'In-Training' || species.stage === 'Rookie') {
        reachable.add(species.id)
        queue.push(species.id)
      }
    }
    while (queue.length) {
      const current = queue.shift()!
      for (const route of getEvolutionRoutes(current)) {
        if (!reachable.has(route.targetId)) {
          reachable.add(route.targetId)
          queue.push(route.targetId)
        }
      }
    }
    expect(reachable.size).toBe(DIGIMON_SPECIES.length)
    // As 18 que eram inalcançáveis: 11 Champion, 2 Ultimate, 5 Mega
    const antesInalcancaveis = [98, 99, 102, 105, 109, 113, 115, 116, 117, 119, 120, 90, 110, 89, 91, 93, 94, 95]
    for (const id of antesInalcancaveis) {
      expect(reachable.has(id), getDigimonSpeciesById(id)?.name).toBe(true)
    }
  })

  it('todo Rookie tem a rota dark universal para Sukamon (4+ erros de cuidado)', () => {
    for (const rookieId of ROOKIE_SPECIES_IDS) {
      const route = getEvolutionRoutes(rookieId).find((r) => r.targetId === 102)
      expect(route, getDigimonSpeciesById(rookieId)?.name).toMatchObject({
        minLevel: 16,
        requiresCareMistakesMin: 4,
        isDark: true,
      })
    }
  })

  it('rotas novas existem e as que já existiam não foram duplicadas', () => {
    const hasRoute = (from: number, to: number) =>
      getEvolutionRoutes(from).filter((r) => r.targetId === to).length
    expect(hasRoute(23, 98)).toBe(1) // Tentomon -> Kuwagamon
    expect(hasRoute(18, 99)).toBe(1) // Biyomon -> Airdramon
    expect(hasRoute(108, 105)).toBe(1) // Candlemon -> Wizardmon
    expect(hasRoute(85, 109)).toBe(1) // DemiDevimon -> Bakemon
    expect(hasRoute(13, 113)).toBe(1) // Patamon -> Unimon
    expect(hasRoute(33, 115)).toBe(1) // Gomamon -> Frigimon
    expect(hasRoute(33, 116)).toBe(1) // Gomamon -> Whamon
    expect(hasRoute(33, 119)).toBe(1) // Gomamon -> Mojyamon
    expect(hasRoute(81, 117)).toBe(1) // Betamon -> Shellmon
    expect(hasRoute(28, 120)).toBe(1) // Palmon -> Vegiemon
    expect(hasRoute(102, 90)).toBe(1) // Sukamon -> Etemon
    expect(hasRoute(110, 89)).toBe(1) // Phantomon -> Piedmon
    expect(hasRoute(30, 93)).toBe(1) // Lillymon -> Puppetmon
    expect(hasRoute(89, 94)).toBe(1) // Piedmon -> Apocalymon
    expect(hasRoute(149, 150)).toBe(1) // Keramon -> Chrysalimon
    expect(hasRoute(150, 151)).toBe(1) // Chrysalimon -> Infermon
    expect(hasRoute(151, 95)).toBe(1) // Infermon -> Diaboromon
    expect(hasRoute(68, 152)).toBe(1) // Renamon -> Tenkomon (gelo)
    expect(hasRoute(152, 153)).toBe(1) // Tenkomon -> Sekkamon
    expect(hasRoute(153, 154)).toBe(1) // Sekkamon -> Yukinamon
    // Já existiam no código: continuam únicas
    expect(hasRoute(109, 110)).toBe(1) // Bakemon -> Phantomon
    expect(hasRoute(90, 91)).toBe(1) // Etemon -> MetalEtemon
  })

  it('seletor mantém a rota padrão no neutro e segue a direção do treino', () => {
    // Tentomon: neutro -> Kabuterimon; Fúria/ATK -> Kuwagamon
    expect(pick(23)).toBe(24)
    expect(pick(23, furyAtk)).toBe(98)
    // Biyomon: neutro -> Birdramon; Luz/SPE -> Airdramon
    expect(pick(18)).toBe(19)
    expect(pick(18, lightSpe)).toBe(99)
    // Palmon: neutro -> Togemon; Fúria/ATK -> Vegiemon
    expect(pick(28)).toBe(29)
    expect(pick(28, furyAtk)).toBe(120)
    // Betamon: neutro -> Seadramon; Fúria/DEF -> Shellmon
    expect(pick(81)).toBe(82)
    expect(pick(81, furyDef)).toBe(117)
    // Patamon: Luz/DEF -> Unimon (sem colidir com Angemon Luz/SPA nem Pegasusmon Luz/SPE)
    expect(pick(13, lightDef)).toBe(113)
    expect(pick(13, lightSpa)).toBe(14)
  })

  it('Gomamon vira a teia aquática com quatro ramos distinguíveis', () => {
    expect(pick(33, furyAtk)).toBe(34) // Ikkakumon
    expect(pick(33, lightDef)).toBe(115) // Frigimon
    expect(pick(33, harmonyHp)).toBe(116) // Whamon
    expect(pick(33, lightHp)).toBe(119) // Mojyamon
  })

  it('negligência vira Sukamon; cuidado normal mantém a evolução da espécie', () => {
    expect(pick(64, { careMistakes: 4 })).toBe(102) // Terriermon negligenciado
    expect(pick(64, { careMistakes: 3 })).toBe(65) // Gargomon
    expect(pick(125, { careMistakes: 4 })).toBe(102) // Gammamon (antes sem saída)
    expect(pick(149, { careMistakes: 4 })).toBe(102) // Keramon negligenciado
    expect(pick(149)).toBe(150) // Keramon cuidado -> Chrysalimon
  })

  it('cadeias sombrias: Candlemon/DemiDevimon -> Wizardmon/Bakemon -> Phantomon -> Piedmon -> Apocalymon', () => {
    expect(pick(108, shadowSpa)).toBe(105) // Candlemon -> Wizardmon
    expect(pick(85, shadowSpa)).toBe(105) // DemiDevimon -> Wizardmon
    expect(pick(85, { emotions: { ...EMOTIONS_BASE, shadow: 70 }, careMistakes: 2 })).toBe(109) // -> Bakemon
    expect(pick(109, { level: 30 })).toBe(110) // Bakemon -> Phantomon (já existia)
    expect(pick(110, { level: 45, ...shadowSpa })).toBe(89) // Phantomon -> Piedmon
    // Apocalymon: Mega dark Nv. 55 com 2+ erros
    expect(pick(89, { level: 55, careMistakes: 2, emotions: { ...EMOTIONS_BASE, shadow: 70 } })).toBe(94)
    expect(pick(89, { level: 54, careMistakes: 2, emotions: { ...EMOTIONS_BASE, shadow: 70 } })).toBeNull()
    expect(pick(89, { level: 55, careMistakes: 1, emotions: { ...EMOTIONS_BASE, shadow: 70 } })).toBeNull()
  })

  it('cadeias Sukamon -> Etemon -> MetalEtemon, Lillymon -> Puppetmon e linha do Diaboromon', () => {
    expect(pick(102, { level: 30, emotions: { ...EMOTIONS_BASE, fury: 70 } })).toBe(90) // Sukamon -> Etemon
    expect(pick(90, { level: 45 })).toBe(91) // Etemon -> MetalEtemon (já existia)
    expect(pick(30, { level: 45, ...shadowDef })).toBe(93) // Lillymon -> Puppetmon
    expect(pick(30, { level: 45, ...lightSpa })).toBe(31) // Lillymon -> Rosemon (padrão)
    expect(pick(150, { level: 30 })).toBe(151) // Chrysalimon -> Infermon
    expect(pick(151, { level: 45 })).toBe(95) // Infermon -> Diaboromon
  })
})
