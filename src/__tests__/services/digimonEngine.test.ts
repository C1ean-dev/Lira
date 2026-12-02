import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DIGIMON_SPECIES,
  buildDigimonHint,
  findDigimonSpeciesByName,
  getDigimonArtworkUrl,
  getDigimonFallbackArtworkUrl,
  getDigimonFallbackArtworkUrlFromSrc,
  getDigimonSpeciesById,
  resolveDigimonEmbedArtworkUrl,
} from '../../services/bots/digimonCatalog'
import { clearProcessedDigibotMessages, parseDigibotInvocation, processDigibotCallTick, processDigibotMessage } from '../../services/bots/digimonEngine'
import { getDigibotSpaceState, resetDigibotSpaceState } from '../../services/bots/digimonStore'
import { collectInCallParticipants, handleRoomChatMessageForBots } from '../../services/bots/digimonRuntime'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { PeerManager } from '../../p2p/PeerManager'
import { DIGIBOT_CHANNEL_ID, DIGIBOT_ID } from '../../utils/roomChannels'

describe('digimon catalog & DigiBot engine', () => {
  const ROOM_ID = 'ROOM-DIGI-TEST'

  beforeEach(() => {
    vi.restoreAllMocks()
    resetDigibotSpaceState(ROOM_ID)
    clearProcessedDigibotMessages()
  })

  it('provides Digimon species, Digi-API artwork URLs, and English/Japanese alias normalization', () => {
    expect(DIGIMON_SPECIES.length).toBeGreaterThanOrEqual(100)
    expect(findDigimonSpeciesByName('Gatomon')?.id).toBe(39)
    expect(findDigimonSpeciesByName('Tailmon')?.id).toBe(39)
    expect(findDigimonSpeciesByName('Omnimon')?.id).toBe(11)
    expect(findDigimonSpeciesByName('Omegamon')?.id).toBe(11)
    expect(findDigimonSpeciesByName('V-mon')?.id).toBe(44)
    expect(findDigimonSpeciesByName('veemon')?.id).toBe(44)
    expect(findDigimonSpeciesByName('piyomon')?.id).toBe(18)

    const agumon = getDigimonSpeciesById(2)!
    expect(getDigimonArtworkUrl(agumon, '/')).toBe('/assets/digimon-voxel/Agumon.png')
    expect(getDigimonArtworkUrl(agumon, './')).toBe('./assets/digimon-voxel/Agumon.png')
    expect(getDigimonFallbackArtworkUrl(agumon)).toBe('https://digi-api.com/images/digimon/w/Agumon.png')
    expect(resolveDigimonEmbedArtworkUrl('./assets/digimon-voxel/Agumon.png', '/')).toBe('/assets/digimon-voxel/Agumon.png')
    expect(resolveDigimonEmbedArtworkUrl('/assets/digimon-voxel/Agumon.png', './')).toBe('./assets/digimon-voxel/Agumon.png')
    expect(resolveDigimonEmbedArtworkUrl('https://digi-api.com/images/digimon/w/Agumon.png', '/')).toBe(
      '/assets/digimon-voxel/Agumon.png'
    )
    expect(getDigimonFallbackArtworkUrlFromSrc('/assets/digimon-voxel/Agumon.png')).toBe(
      'https://digi-api.com/images/digimon/w/Agumon.png'
    )

    for (const [id, slug] of [
      [1, 'Koromon'],
      [2, 'Agumon'],
      [3, 'Greymon'],
      [4, 'Metal_Greymon'],
      [5, 'War_Greymon'],
      [6, 'Tunomon'],
      [7, 'Gabumon'],
      [8, 'Garurumon'],
      [9, 'Were_Garurumon'],
      [10, 'Metal_Garurumon'],
      [11, 'Omegamon'],
      [12, 'Tokomon'],
      [13, 'Patamon'],
      [14, 'Angemon'],
      [15, 'Holy_Angemon'],
      [16, 'Seraphimon'],
      [43, 'Chibimon'],
      [44, 'V-mon'],
      [45, 'XV-mon'],
      [46, 'Paildramon'],
      [47, 'Imperialdramon(Dragon_Mode)'],
      [48, 'Fladramon'],
      [49, 'Lighdramon'],
      [50, 'Magnamon'],
      [92, 'Mugendramon'],
      [96, 'Skull_Greymon'],
      [100, 'Monzaemon'],
      [101, 'Numemon'],
      [103, 'Andromon'],
      [104, 'Meramon'],
      [111, 'Tyranomon'],
      [112, 'Dark_Tyranomon'],
      [143, 'Black_War_Greymon'],
      [97, 'Orgemon'],
      [114, 'Centalmon'],
      [118, 'Drimogemon'],
      [130, 'Cerberumon'],
      [137, 'Cres_Garurumon'],
      [126, 'Pegasmon'],
      [127, 'Prairiemon'],
      [128, 'Siesamon'],
      [129, 'Baalmon'],
      [131, 'Caturamon'],
      [132, 'Bastemon'],
      [133, 'Kyukimon'],
      [134, 'Hippogriffomon'],
      [135, 'Tyilinmon'],
      [136, 'Anubimon'],
      [138, 'Kuzuhamon'],
      [139, 'Duftmon'],
      [140, 'Mitamamon'],
      [141, 'Valdurmon'],
      [144, 'V-dramon'],
      [145, 'Aero_V-dramon'],
      [146, 'Ulforce_V-dramon'],
      [17, 'Pyocomon'],
      [18, 'Piyomon'],
      [19, 'Birdramon'],
      [20, 'Garudamon'],
      [21, 'Hououmon'],
      [22, 'Mochimon'],
      [23, 'Tentomon'],
      [24, 'Kabuterimon'],
      [25, 'Atlur_Kabuterimon_(Red)'],
      [26, 'Herakle_Kabuterimon'],
      [27, 'Tanemon'],
      [28, 'Palmon'],
      [29, 'Togemon'],
      [30, 'Lilimon'],
      [31, 'Rosemon'],
      [32, 'Pukamon'],
      [33, 'Gomamon'],
      [34, 'Ikkakumon'],
      [35, 'Zudomon'],
      [36, 'Vikemon'],
      [37, 'Nyaromon'],
      [38, 'Plotmon'],
      [39, 'Tailmon'],
      [40, 'Angewomon'],
      [41, 'Ofanimon'],
      [42, 'Holydramon'],
      [142, 'Lady_Devimon'],
      [148, 'Lilithmon'],
      [60, 'Guilmon'],
      [61, 'Growmon'],
      [62, 'Megalo_Growmon'],
      [63, 'Dukemon'],
      [147, 'Megidramon'],
      [64, 'Terriermon'],
      [65, 'Galgomon'],
      [66, 'Rapidmon_Perfect'],
      [67, 'Saint_Galgomon'],
      [68, 'Renamon'],
      [69, 'Kyubimon'],
      [70, 'Taomon'],
      [71, 'Sakuyamon'],
      [51, 'Wormmon'],
      [52, 'Stingmon'],
      [53, 'Hawkmon'],
      [54, 'Aquilamon'],
      [55, 'Silphymon'],
      [56, 'Valkyrimon'],
      [57, 'Armadimon'],
      [58, 'Ankylomon'],
      [59, 'Shakkoumon'],
      [72, 'Impmon'],
      [73, 'Beelzebumon'],
      [74, 'Lopmon'],
      [75, 'Wendimon'],
      [76, 'Andiramon'],
      [77, 'Cherubimon_(Virtue)'],
      [78, 'Elecmon'],
      [79, 'Leomon'],
      [80, 'Saber_Leomon'],
      [81, 'Betamon'],
      [82, 'Seadramon'],
      [83, 'Mega_Seadramon'],
      [84, 'Metal_Seadramon'],
      [116, 'Whamon'],
      [117, 'Shellmon'],
      [98, 'Kuwagamon'],
      [99, 'Airdramon'],
      [102, 'Sukamon'],
      [105, 'Wizarmon'],
      [106, 'Gottsumon'],
      [107, 'Gazimon'],
      [108, 'Candmon'],
      [109, 'Bakemon'],
      [110, 'Fantomon'],
      [113, 'Unimon'],
      [115, 'Yukidarumon'],
      [119, 'Mojyamon'],
      [120, 'Vegimon'],
      [85, 'Pico_Devimon'],
      [86, 'Devimon'],
      [87, 'Vamdemon'],
      [88, 'Venom_Vamdemon'],
      [89, 'Piemon'],
      [90, 'Etemon'],
      [91, 'Metal_Etemon'],
      [93, 'Pinochimon'],
      [94, 'Apocalymon'],
      [95, 'Diablomon'],
      [121, 'DORUmon'],
      [122, 'Alphamon'],
      [123, 'Hackmon'],
      [124, 'JESmon'],
      [125, 'Gammamon'],
    ] as const) {
      const sp = getDigimonSpeciesById(id)!
      expect(getDigimonArtworkUrl(sp, '/')).toBe(`/assets/digimon-voxel/${slug}.png`)
    }

    expect(getDigimonArtworkUrl({ imageSlug: 'Unmapped_Digimon' }, '/')).toBe(
      'https://digi-api.com/images/digimon/w/Unmapped_Digimon.png'
    )
    expect(resolveDigimonEmbedArtworkUrl('https://digi-api.com/images/digimon/w/Unmapped_Digimon.png', '/')).toBe(
      'https://digi-api.com/images/digimon/w/Unmapped_Digimon.png'
    )
    expect(buildDigimonHint('Agumon', () => 0.1)).toContain('A')
  })

  it('parses both slash commands and @DigiBot mentions', () => {
    expect(parseDigibotInvocation('/battle')).toEqual({ command: 'battle', args: '' })
    expect(parseDigibotInvocation('/batalhar attack')).toEqual({ command: 'battle', args: 'attack' })
    expect(parseDigibotInvocation('/intercept agumon')).toEqual({ command: 'battle', args: 'agumon' })
    expect(parseDigibotInvocation('/catch agumon')).toEqual({ command: 'battle', args: 'agumon' })
    expect(parseDigibotInvocation('/c wargreymon')).toEqual({ command: 'battle', args: 'wargreymon' })
    expect(parseDigibotInvocation('@DigiBot battle special')).toEqual({ command: 'battle', args: 'special' })
    expect(parseDigibotInvocation('/attack')).toEqual({ command: 'battle_attack', args: '' })
    expect(parseDigibotInvocation('/switch 2')).toEqual({ command: 'battle_switch', args: '2' })
    expect(parseDigibotInvocation('/flee')).toEqual({ command: 'battle_flee', args: '' })
    expect(parseDigibotInvocation('/hatch digitama_classic')).toEqual({ command: 'hatch', args: 'digitama_classic' })
    expect(
      parseDigibotInvocation('@DigiBot hint', [{ kind: 'bot', id: DIGIBOT_ID, name: 'DigiBot', start: 0, end: 8 }])
    ).toEqual({ command: 'hint', args: '' })
    expect(parseDigibotInvocation('olá pessoal')).toBeNull()
  })

  it('supports anomalies (Bits/XP/drops without catching), DigiTama /hatch (max 5), and full Digivice commands', async () => {
    const startReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-start',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/start',
      now: 1000,
      skipDescriptionFetch: true,
    })
    expect(startReplies[0].content).toBe('@Tai')
    expect(startReplies[0].mentions).toEqual([{ kind: 'person', id: 'u-1', name: 'Tai', start: 0, end: 4 }])
    expect(startReplies[0].botEmbed?.actions?.length).toBe(4)
    expect(startReplies[0].botEmbed?.actions?.every((a) => a.command.startsWith('/preview '))).toBe(true)

    const previewReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-preview',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/preview agumon',
      now: 1500,
      skipDescriptionFetch: true,
    })
    expect(previewReplies[0].content).toBe('@Tai')
    expect(previewReplies[0].mentions).toEqual([{ kind: 'person', id: 'u-1', name: 'Tai', start: 0, end: 4 }])
    expect(previewReplies[0].botEmbed?.title).toContain('Agumon')
    expect(previewReplies[0].botEmbed?.imageUrl).toContain('Agumon.png')
    expect(previewReplies[0].botEmbed?.fields?.some((f) => f.value.includes('WarGreymon'))).toBe(true)
    expect(previewReplies[0].botEmbed?.actions?.find((a) => a.id === 'confirm-pick')).toMatchObject({
      command: '/pick agumon',
      autoSubmit: true,
    })
    // Preview must NOT add the Digimon to the tamer's team yet
    expect(getDigibotSpaceState(ROOM_ID).tamers['u-1'].digimons).toHaveLength(0)

    const pickReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-pick',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/pick agumon',
      now: 2000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    expect(pickReplies[0].content).toBe('@Tai')
    expect(pickReplies[0].mentions).toEqual([{ kind: 'person', id: 'u-1', name: 'Tai', start: 0, end: 4 }])
    expect(pickReplies[0].botEmbed?.title).toContain('Agumon')

    const anomalyReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-anomaly',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/anomaly',
      now: 12_000,
      rng: () => 0.25,
      skipDescriptionFetch: true,
    })
    expect(anomalyReplies[0].botEmbed?.title).toContain('Anomalia Digital')
    expect(anomalyReplies[0].mentions).toBeUndefined()
    const stateAfterSpawn = getDigibotSpaceState(ROOM_ID)
    expect(stateAfterSpawn.activeSpawn).not.toBeNull()
    const wildSpecies = getDigimonSpeciesById(stateAfterSpawn.activeSpawn!.speciesId)!
    expect(stateAfterSpawn.activeSpawn!.level).toBeGreaterThanOrEqual(2)
    expect(stateAfterSpawn.activeSpawn!.level).toBeLessThanOrEqual(10)

    const hintReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-hint',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/hint',
      now: 13_000,
      skipDescriptionFetch: true,
    })
    expect(hintReplies[0].content.startsWith('@Tai ')).toBe(true)
    expect(hintReplies[0].content).toContain('Dica tática')
    expect(hintReplies[0].content).toContain(wildSpecies.name)
    expect(hintReplies[0].mentions).toEqual([{ kind: 'person', id: 'u-1', name: 'Tai', start: 0, end: 4 }])

    const startBattleReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-battle-start',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '@DigiBot battle',
      now: 14_000,
      skipDescriptionFetch: true,
    })
    expect(startBattleReplies[0].content).toBe('@Tai')
    expect(startBattleReplies[0].botEmbed?.title).toContain('Batalha de Anomalia')
    expect(getDigibotSpaceState(ROOM_ID).tamers['u-1'].activeBattle).toBeDefined()

    const turn1Replies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-battle-turn1',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/battle defend',
      now: 14_500,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    expect(turn1Replies[0].botEmbed?.title).toContain('Turno 2')
    expect(getDigibotSpaceState(ROOM_ID).activeSpawn).not.toBeNull()

    const bitsBeforeVictory = getDigibotSpaceState(ROOM_ID).tamers['u-1'].bits
    const activeBattle = getDigibotSpaceState(ROOM_ID).tamers['u-1'].activeBattle!
    activeBattle.enemy.hp = 1
    activeBattle.party[0].spe = 999

    const victoryReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-battle-win',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/battle attack',
      now: 15_000,
      rng: () => 0.1,
      skipDescriptionFetch: true,
    })
    expect(victoryReplies[0].content).toBe('@Tai')
    expect(victoryReplies[0].mentions).toEqual([{ kind: 'person', id: 'u-1', name: 'Tai', start: 0, end: 4 }])
    expect(victoryReplies[0].botEmbed?.title).toContain('Anomalia Derrotada')
    expect(getDigibotSpaceState(ROOM_ID).activeSpawn).toBeNull()
    expect(getDigibotSpaceState(ROOM_ID).tamers['u-1'].activeBattle).toBeUndefined()
    // Derrotar anomalia NÃO adiciona o Digimon selvagem à equipe, mas dá Bits e drop/XP
    expect(getDigibotSpaceState(ROOM_ID).tamers['u-1'].digimons).toHaveLength(1)
    expect(getDigibotSpaceState(ROOM_ID).tamers['u-1'].bits).toBeGreaterThan(bitsBeforeVictory)

    const secondBattle = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-battle-2',
      senderId: 'u-2',
      senderName: 'Matt',
      content: '/battle',
      now: 16_000,
      skipDescriptionFetch: true,
    })
    expect(secondBattle[0].content.startsWith('@Matt ')).toBe(true)
    expect(secondBattle[0].content).toContain('Não há nenhuma Anomalia Digital')
    expect(secondBattle[0].mentions).toEqual([{ kind: 'person', id: 'u-2', name: 'Matt', start: 0, end: 5 }])

    // Compra e choca um DigiTama para ter um 2º parceiro (nascido In-Training Lv.1 ou Rookie Lv.5)
    const tai = getDigibotSpaceState(ROOM_ID).tamers['u-1']
    tai.bits += 500
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-buy-egg',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/buy digitama_classic',
      now: 16_500,
      skipDescriptionFetch: true,
    })
    const hatchReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-hatch-egg',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/hatch digitama_classic',
      now: 16_800,
      rng: () => 0.1,
      skipDescriptionFetch: true,
    })
    expect(hatchReplies[0].botEmbed?.title).toContain('DigiTama chocou')
    expect(tai.digimons).toHaveLength(2)
    expect(getDigimonSpeciesById(tai.digimons[1].speciesId)?.stage).toBe('In-Training')

    // Verifica limite máximo de 5 parceiros ao tentar chocar o 6º DigiTama
    tai.inventory['digitama_rookie'] = 4
    for (let slot = 2; slot < 5; slot++) {
      await processDigibotMessage({
        roomId: ROOM_ID,
        channelId: DIGIBOT_CHANNEL_ID,
        messageId: `dm-hatch-fill-${slot}`,
        senderId: 'u-1',
        senderName: 'Tai',
        content: '/hatch digitama_rookie',
        now: 16_850 + slot,
        rng: () => 0.2,
        skipDescriptionFetch: true,
      })
    }
    expect(tai.digimons).toHaveLength(5)
    expect(tai.inventory['digitama_rookie']).toBe(1)

    const cappedHatch = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-hatch-cap',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/hatch digitama_rookie',
      now: 16_900,
      skipDescriptionFetch: true,
    })
    expect(cappedHatch[0].content).toContain('5/5 parceiros')
    expect(tai.digimons).toHaveLength(5)
    expect(tai.inventory['digitama_rookie']).toBe(1) // Não consome o ovo quando está lotado

    const listReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-list',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/digimon',
      now: 17_000,
      skipDescriptionFetch: true,
    })
    expect(listReplies[0].content).toBe('@Tai')
    expect(listReplies[0].mentions).toEqual([{ kind: 'person', id: 'u-1', name: 'Tai', start: 0, end: 4 }])
    expect(listReplies[0].botEmbed?.title).toContain('(5/5)')
    expect(listReplies[0].botEmbed?.description).toContain('Agumon')

    const selectReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-select',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/select 2',
      now: 18_000,
      skipDescriptionFetch: true,
    })
    expect(selectReplies[0].content).toContain('selecionou')

    const infoReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-info',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/info 1',
      now: 19_000,
      skipDescriptionFetch: true,
    })
    expect(infoReplies[0].botEmbed?.title).toContain('Agumon')

    const dexReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-dex',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/digidex agumon',
      now: 20_000,
      skipDescriptionFetch: true,
    })
    expect(dexReplies[0].botEmbed?.title).toContain('Agumon')

    const nickReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-nick',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/nickname Chama',
      now: 21_000,
      skipDescriptionFetch: true,
    })
    expect(nickReplies[0].content).toContain('Chama')

    const rankReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-rank',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/ranking',
      now: 22_000,
      skipDescriptionFetch: true,
    })
    expect(rankReplies[0].botEmbed?.description).toContain('Tai')

    const releaseReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-release',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/release 2',
      now: 23_000,
      skipDescriptionFetch: true,
    })
    expect(releaseReplies[0].content).toContain('liberou')

    const helpReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-help',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/help',
      now: 24_000,
      skipDescriptionFetch: true,
    })
    expect(helpReplies[0].content).toBe('@Tai')
    expect(helpReplies[0].mentions).toEqual([{ kind: 'person', id: 'u-1', name: 'Tai', start: 0, end: 4 }])
    expect(helpReplies[0].botEmbed?.title).toContain('Comandos')

    const digiHelpReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-digihelp',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/digihelp',
      now: 25_000,
      skipDescriptionFetch: true,
    })
    expect(digiHelpReplies[0].content).toBe('@Tai')
    expect(digiHelpReplies[0].mentions).toEqual([{ kind: 'person', id: 'u-1', name: 'Tai', start: 0, end: 4 }])
    expect(digiHelpReplies[0].botEmbed?.title).toContain('Guia & Regras')
    const rulesText = (digiHelpReplies[0].botEmbed?.fields ?? []).map((f) => f.value).join(' ')
    expect(rulesText).toContain('10 XP')
    expect(rulesText).toContain('5 parceiros')
    expect(rulesText).toContain('Anomalias')

    const regrasAliasReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-regras-alias',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/regras',
      now: 26_000,
      skipDescriptionFetch: true,
    })
    expect(regrasAliasReplies[0].botEmbed?.title).toContain('Guia & Regras')
  })

  it('does NOT grant chat XP from normal messages, and levels up / evolves via solo call-time ticks', async () => {
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dxp-pick',
      senderId: 'u-xp',
      senderName: 'Izzy',
      content: '/pick agumon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })

    const state = getDigibotSpaceState(ROOM_ID)
    state.tamers['u-xp'].digimons[0].emotions = { light: 10, fury: 55, harmony: 10, shadow: 10 }
    state.tamers['u-xp'].digimons[0].level = 15
    state.tamers['u-xp'].digimons[0].xp = 390
    state.tamers['u-xp'].digimons[0].maxXp = 400
    state.nextSpawnAtCount = 2
    const bitsBeforeChat = state.tamers['u-xp'].bits

    const r1 = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dxp-msg-1',
      senderId: 'u-xp',
      senderName: 'Izzy',
      content: 'conversando no canal do digibot',
      now: 20_000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    // Conversar no chat NÃO dá XP nem Bits
    expect(r1).toHaveLength(0)
    expect(state.tamers['u-xp'].digimons[0].level).toBe(15)
    expect(state.tamers['u-xp'].digimons[0].xp).toBe(390)
    expect(state.tamers['u-xp'].bits).toBe(bitsBeforeChat)

    const r2 = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dxp-msg-2',
      senderId: 'u-xp',
      senderName: 'Izzy',
      content: 'segunda mensagem para spawn',
      now: 35_000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const autoSpawnReply = r2.find((m) => m.botEmbed?.title.includes('Anomalia Digital'))
    expect(autoSpawnReply).toBeDefined()
    expect(autoSpawnReply?.mentions).toBeUndefined()

    // Tempo em chamada (mesmo sozinho!) dá +1 Bit e +10 XP, evoluindo o Agumon para Greymon e concedendo +1 carga de treino
    const callReplies = processDigibotCallTick({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-xp', name: 'Izzy' }],
      now: 120_000,
      rng: () => 0.9,
    })
    expect(state.tamers['u-xp'].bits).toBe(bitsBeforeChat + 1)
    expect(state.tamers['u-xp'].callMinutesTotal).toBe(1)
    expect(state.tamers['u-xp'].digimons[0].level).toBe(16)
    expect(state.tamers['u-xp'].digimons[0].xp).toBe(0)
    expect(state.tamers['u-xp'].digimons[0].trainingCharges).toBe(1)
    expect(state.tamers['u-xp'].digimons[0].speciesId).toBe(3) // Greymon
    const evoReply = callReplies.find((m) => m.botEmbed?.title.includes('Greymon'))
    expect(evoReply).toBeDefined()
    expect(evoReply?.content).toBe('@Izzy')
    expect(evoReply?.mentions).toEqual([{ kind: 'person', id: 'u-xp', name: 'Izzy', start: 0, end: 5 }])
  })

  it('detects solo player in call zone and proximity peers via collectInCallParticipants', () => {
    useGameStore.setState({
      localPlayer: {
        ...useGameStore.getState().localPlayer,
        id: 'local-solo',
        gameId: 'u-local-solo-persist',
        name: 'Tai',
        currentZoneId: null,
        currentHouseId: null,
      },
      remotePlayers: {},
      proximityPeerIds: [],
      callStates: {},
    })
    expect(collectInCallParticipants()).toEqual([])

    // Sozinho em uma zona de chamada (usa ID persistente do jogador)
    useGameStore.setState({
      localPlayer: {
        ...useGameStore.getState().localPlayer,
        id: 'local-solo',
        gameId: 'u-local-solo-persist',
        name: 'Tai',
        currentZoneId: 'zone-office-1',
      },
    })
    expect(collectInCallParticipants()).toEqual([{ id: 'u-local-solo-persist', name: 'Tai' }])
  })

  it('keeps the same tamer profile when a guest rejoins with a new peerId under the same gameId', async () => {
    useGameStore.setState({
      roomId: ROOM_ID,
      isHost: true,
      isOwner: true,
      localPlayer: {
        ...useGameStore.getState().localPlayer,
        id: 'host-peer',
        gameId: 'u-host-id',
        name: 'Host',
        currentZoneId: null,
        currentHouseId: null,
      },
      remotePlayers: {
        'lira-ROOM-DIGI-TEST-peer-11111': {
          id: 'lira-ROOM-DIGI-TEST-peer-11111',
          gameId: 'u-guest-persist',
          name: 'Convidado',
          x: 0,
          y: 0,
          direction: 'down',
          isMoving: false,
          currentZoneId: 'zone-1',
          avatar: {} as any,
          status: 'available',
          lastUpdated: 1000,
        },
      },
      proximityPeerIds: [],
      callStates: {},
    })
    useChatStore.getState().resetRoomChannels()
    useChatStore.setState({ messages: [] })
    const sendSpy = vi.spyOn(PeerManager.getInstance(), 'sendChatMessage').mockImplementation(() => {})
    const bcastSpy = vi.spyOn(PeerManager.getInstance(), 'broadcastDigibotState').mockImplementation(() => {})

    await handleRoomChatMessageForBots({
      id: 'guest-pick-1',
      senderId: 'lira-ROOM-DIGI-TEST-peer-11111',
      senderName: 'Convidado',
      channelId: DIGIBOT_CHANNEL_ID,
      content: '/pick agumon',
      timestamp: 1000,
    })

    // Convidado sai e volta com outro peerId de conexão, mantendo o mesmo gameId
    useGameStore.setState({
      remotePlayers: {
        'lira-ROOM-DIGI-TEST-peer-99999': {
          id: 'lira-ROOM-DIGI-TEST-peer-99999',
          gameId: 'u-guest-persist',
          name: 'Convidado',
          x: 0,
          y: 0,
          direction: 'down',
          isMoving: false,
          currentZoneId: 'zone-1',
          avatar: {} as any,
          status: 'available',
          lastUpdated: 2000,
        },
      },
    })

    expect(collectInCallParticipants()).toEqual([{ id: 'u-guest-persist', name: 'Convidado' }])

    await handleRoomChatMessageForBots({
      id: 'guest-info-2',
      senderId: 'lira-ROOM-DIGI-TEST-peer-99999',
      senderName: 'Convidado',
      channelId: DIGIBOT_CHANNEL_ID,
      content: '/info',
      timestamp: 3000,
    })

    const lastMsg = useChatStore.getState().messages.at(-1)
    expect(lastMsg?.botEmbed?.title).toContain('Agumon')
    expect(Object.keys(getDigibotSpaceState(ROOM_ID).tamers)).toEqual(['u-guest-persist'])
    sendSpy.mockRestore()
    bcastSpy.mockRestore()
  })

  it('ignores bot execution when local user is owner but no longer the active host', async () => {
    useGameStore.setState({ roomId: ROOM_ID, isHost: false, isOwner: true })
    useChatStore.getState().resetRoomChannels()
    useChatStore.setState({ messages: [] })
    const sendSpy = vi.spyOn(PeerManager.getInstance(), 'sendChatMessage').mockImplementation(() => {})

    await handleRoomChatMessageForBots({
      id: 'non-host-owner-msg',
      senderId: 'u-1',
      senderName: 'Tai',
      channelId: DIGIBOT_CHANNEL_ID,
      content: '/anomaly',
      timestamp: 60_000,
    })

    expect(useChatStore.getState().messages).toHaveLength(0)
    expect(sendSpy).not.toHaveBeenCalled()
    sendSpy.mockRestore()
  })

  it('ignores messages outside the dedicated bot channel', async () => {
    useGameStore.setState({ roomId: ROOM_ID, isHost: true, isOwner: true })
    useChatStore.getState().resetRoomChannels()
    const sendSpy = vi.spyOn(PeerManager.getInstance(), 'sendChatMessage').mockImplementation(() => {})
    const beforeCount = useChatStore.getState().messages.length

    await handleRoomChatMessageForBots({
      id: 'outside-msg',
      senderId: 'u-1',
      senderName: 'Tai',
      channelId: 'general',
      content: '/spawn',
      timestamp: 50_000,
    })

    expect(useChatStore.getState().messages).toHaveLength(beforeCount)
    expect(sendSpy).not.toHaveBeenCalled()
    sendSpy.mockRestore()
  })

  it('handles team battle guards (no team), flee, switch, and defeat (anomaly escapes without rewards)', async () => {
    // 1. Spawn anomaly before anyone picks a starter
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'bf-spawn-1',
      senderId: 'u-noteam',
      senderName: 'TK',
      content: '/anomaly',
      now: 10_000,
      rng: () => 0.4,
      skipDescriptionFetch: true,
    })

    const noTeamReply = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'bf-noteam-battle',
      senderId: 'u-noteam',
      senderName: 'TK',
      content: '/battle',
      now: 11_000,
      skipDescriptionFetch: true,
    })
    expect(noTeamReply[0].content).toContain('pelo menos um parceiro')
    expect(getDigibotSpaceState(ROOM_ID).activeSpawn).not.toBeNull()

    // 2. Pick two partners for TK (starter + hatched)
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'bf-pick',
      senderId: 'u-noteam',
      senderName: 'TK',
      content: '/pick patamon',
      now: 12_000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const state = getDigibotSpaceState(ROOM_ID)
    const tk = state.tamers['u-noteam']
    tk.inventory['digitama_rookie'] = 1
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'bf-hatch',
      senderId: 'u-noteam',
      senderName: 'TK',
      content: '/hatch digitama_rookie',
      now: 12_500,
      rng: () => 0.2,
      skipDescriptionFetch: true,
    })
    expect(tk.digimons).toHaveLength(2)

    // 3. Start battle & switch to #2, then flee (spawn remains active)
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'bf-start-1',
      senderId: 'u-noteam',
      senderName: 'TK',
      content: '/battle',
      now: 13_000,
      skipDescriptionFetch: true,
    })
    const switchReply = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'bf-switch-2',
      senderId: 'u-noteam',
      senderName: 'TK',
      content: '/battle switch 2',
      now: 13_500,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    expect(switchReply[0].botEmbed?.title).toContain('Batalha de Anomalia')
    expect(tk.activeBattle?.activeMemberIndex).toBe(1)

    const fleeReply = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'bf-flee',
      senderId: 'u-noteam',
      senderName: 'TK',
      content: '/flee',
      now: 14_000,
      skipDescriptionFetch: true,
    })
    expect(fleeReply[0].content).toContain('recuou')
    expect(tk.activeBattle).toBeUndefined()
    expect(state.activeSpawn).not.toBeNull()

    // 4. Immediately re-entering after flee is blocked for 5 minutes
    const blockedReenter = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'bf-reenter-blocked',
      senderId: 'u-noteam',
      senderName: 'TK',
      content: '/battle',
      now: 15_000,
      skipDescriptionFetch: true,
    })
    expect(blockedReenter[0].content).toContain('recuou')
    expect(tk.activeBattle).toBeUndefined()

    // 5. After 5 minutes, re-enter and lose -> anomaly escapes, grants zero bits, +50 stress and 5m defeat recovery lock
    const bitsBeforeDefeat = tk.bits
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'bf-reenter',
      senderId: 'u-noteam',
      senderName: 'TK',
      content: '/battle',
      now: 314_500,
      skipDescriptionFetch: true,
    })
    tk.activeBattle!.party[0].hp = 0
    tk.activeBattle!.party[1].hp = 1
    tk.activeBattle!.activeMemberIndex = 1
    tk.activeBattle!.enemy.spe = 999

    const defeatReply = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'bf-defeat',
      senderId: 'u-noteam',
      senderName: 'TK',
      content: '/attack',
      now: 315_000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    expect(defeatReply[0].botEmbed?.title).toContain('Anomalia Escapou')
    expect(state.activeSpawn).toBeNull()
    expect(tk.activeBattle).toBeUndefined()
    expect(tk.bits).toBe(bitsBeforeDefeat)
    expect(tk.digimons[0].stress).toBe(50)
    expect(tk.digimons[0].recoveryReason).toBe('defeat')
    expect(tk.digimons[0].restingUntil).toBe(315_000 + 5 * 60_000)
    expect(tk.digimons[1].stress).toBe(50)
    expect(tk.digimons[1].recoveryReason).toBe('defeat')
  })

  it('enforces level-based trainingCharges, 0 XP, +30 stress, IV+ABI*2 stat cap, and high-stress block', async () => {
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'tr-pick',
      senderId: 'u-train',
      senderName: 'Mimi',
      content: '/pick agumon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })

    const state = getDigibotSpaceState(ROOM_ID)
    const tamer = state.tamers['u-train']
    const mon = tamer.digimons[0]
    mon.ivs.atk = 5
    mon.abi = 0 // Cap ATK = 5 + 0 = 5
    expect(mon.trainingCharges).toBe(0)

    // Blocked at 0 charges without spending stress
    const noCharge = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'tr-nocharge',
      senderId: 'u-train',
      senderName: 'Mimi',
      content: '/train atk',
      now: 2000,
      skipDescriptionFetch: true,
    })
    expect(noCharge[0].content).toContain('cargas de treino')
    expect(mon.stress).toBe(0)

    // Level up via call tick grants +1 charge
    mon.xp = mon.maxXp - 5
    processDigibotCallTick({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-train', name: 'Mimi' }],
      now: 70_000,
      rng: () => 0.9,
    })
    expect(mon.level).toBe(6)
    expect(mon.trainingCharges).toBe(1)

    const xpBeforeTrain = mon.xp
    // First train: +3 ATK, 0 XP, +30 stress, charges 1 -> 0
    const train1 = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'tr-1',
      senderId: 'u-train',
      senderName: 'Mimi',
      content: '/train atk',
      now: 75_000,
      skipDescriptionFetch: true,
    })
    expect(train1[0].content).toContain('ATK +3')
    expect(mon.trainedStats.atk).toBe(3)
    expect(mon.xp).toBe(xpBeforeTrain)
    expect(mon.stress).toBe(30)
    expect(mon.trainingCharges).toBe(0)

    // Give 2 more charges: next /train atk clamps +2 to hit cap 5/5, then blocks at cap
    mon.trainingCharges = 2
    const train2 = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'tr-2',
      senderId: 'u-train',
      senderName: 'Mimi',
      content: '/train atk',
      now: 76_000,
      skipDescriptionFetch: true,
    })
    expect(train2[0].content).toContain('ATK +2')
    expect(mon.trainedStats.atk).toBe(5)
    expect(mon.stress).toBe(60)
    expect(mon.trainingCharges).toBe(1)

    const atCapReply = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'tr-cap',
      senderId: 'u-train',
      senderName: 'Mimi',
      content: '/train atk',
      now: 77_000,
      skipDescriptionFetch: true,
    })
    expect(atCapReply[0].content).toContain('teto de treinamento')
    expect(mon.trainingCharges).toBe(1)
    expect(mon.stress).toBe(60)

    // Block at stress >= 100 without consuming charge
    mon.stress = 100
    const maxStressReply = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'tr-maxstress',
      senderId: 'u-train',
      senderName: 'Mimi',
      content: '/train hp',
      now: 78_000,
      skipDescriptionFetch: true,
    })
    expect(maxStressReply[0].content).toContain('100/100')
    expect(mon.trainingCharges).toBe(1)
    expect(mon.trainedStats.hp).toBe(0)
  })

  it('requires buying elemental food from /shop to /care alimentar, applies element emotion/stat clamped to cap, and enforces 5m cooldown', async () => {
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'food-pick',
      senderId: 'u-food',
      senderName: 'Joe',
      content: '/pick gabumon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })

    const state = getDigibotSpaceState(ROOM_ID)
    const tamer = state.tamers['u-food']
    const mon = tamer.digimons[0]
    mon.stress = 40
    mon.ivs.spa = 5
    mon.abi = 0
    mon.trainedStats.spa = 4 // cap 5

    // Fails without food without starting care cooldown
    const emptyFeed = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'food-empty',
      senderId: 'u-food',
      senderName: 'Joe',
      content: '/care alimentar',
      now: 2000,
      skipDescriptionFetch: true,
    })
    expect(emptyFeed[0].content).toContain('comprar comida elemental')
    expect(tamer.lastCareAt).toBe(0)

    // Buy food_light (30 Bits) and food_fury (30 Bits)
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'food-buy-1',
      senderId: 'u-food',
      senderName: 'Joe',
      content: '/buy food_light',
      now: 3000,
      skipDescriptionFetch: true,
    })
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'food-buy-2',
      senderId: 'u-food',
      senderName: 'Joe',
      content: '/buy food_fury',
      now: 3100,
      skipDescriptionFetch: true,
    })
    expect(tamer.bits).toBe(40) // 100 - 30 - 30

    const lightBefore = mon.emotions.light
    const bondBefore = mon.bond
    const feedLight = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'food-use-1',
      senderId: 'u-food',
      senderName: 'Joe',
      content: '/care alimentar food_light',
      now: 4000,
      skipDescriptionFetch: true,
    })
    expect(feedLight[0].content).toContain('Fruta Solar')
    expect(mon.stress).toBe(25) // -15
    expect(mon.bond).toBe(bondBefore + 5)
    expect(mon.emotions.light).toBe(lightBefore + 10)
    expect(mon.trainedStats.spa).toBe(5) // +1 clamped to 5
    expect(tamer.inventory['food_light']).toBeUndefined()

    // Second feed blocked by 5m cooldown
    const feedBlocked = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'food-cd',
      senderId: 'u-food',
      senderName: 'Joe',
      content: '/care alimentar food_fury',
      now: 4000 + 2 * 60_000,
      skipDescriptionFetch: true,
    })
    expect(feedBlocked[0].content).toContain('3:00')
    expect(tamer.inventory['food_fury']).toBe(1)

    // After 5m, feeding when SPA would exceed cap still heals stress & emotion without breaking stat cap
    const feedAfterCd = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'food-use-2',
      senderId: 'u-food',
      senderName: 'Joe',
      content: '/care alimentar food_fury',
      now: 4000 + 5 * 60_000,
      skipDescriptionFetch: true,
    })
    expect(feedAfterCd[0].content).toContain('Carne Rubra')
    expect(mon.stress).toBe(10)
    expect(mon.trainedStats.atk).toBe(1)
  })

  it('locks all partner interactions during /care descansar (-20 stress), blocks battle at stress >= 80, and applies +50 stress on battle victory', async () => {
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-pick',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/pick patamon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })

    const state = getDigibotSpaceState(ROOM_ID)
    const tamer = state.tamers['u-lock']
    const patamon = tamer.digimons[0]
    patamon.trainingCharges = 1
    patamon.stress = 50
    tamer.inventory['digitama_rookie'] = 1

    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-hatch',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/hatch digitama_rookie',
      now: 2000,
      rng: () => 0.2,
      skipDescriptionFetch: true,
    })
    const secondPartner = tamer.digimons[1]

    // /care descansar removes -20 stress and locks patamon for 5m
    const restReply = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-rest',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/care descansar',
      now: 10_000,
      skipDescriptionFetch: true,
    })
    expect(restReply[0].content).toContain('-20 Estresse')
    expect(patamon.stress).toBe(30)
    expect(patamon.recoveryReason).toBe('rest')
    expect(patamon.restingUntil).toBe(10_000 + 5 * 60_000)

    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-anomaly',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/anomaly',
      now: 20_000,
      rng: () => 0.4,
      skipDescriptionFetch: true,
    })

    const lockedTrain = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-train',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/train atk',
      now: 21_000,
      skipDescriptionFetch: true,
    })
    expect(lockedTrain[0].content).toContain('descansando')

    const lockedBattle = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-battle',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/battle',
      now: 22_000,
      skipDescriptionFetch: true,
    })
    expect(lockedBattle[0].content).toContain('descansando')
    expect(tamer.activeBattle).toBeUndefined()

    const lockedEvent = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-event',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/event',
      now: 23_000,
      skipDescriptionFetch: true,
    })
    expect(lockedEvent[0].content).toContain('descansando')

    const lockedNick = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-nick',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/nickname Anjo',
      now: 24_000,
      skipDescriptionFetch: true,
    })
    expect(lockedNick[0].content).toContain('descansando')

    // /select still works to switch to secondPartner
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-select2',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/select 2',
      now: 25_000,
      skipDescriptionFetch: true,
    })
    expect(tamer.selectedDigimonUid).toBe(secondPartner.uid)

    // Second partner with stress >= 80 is blocked from starting battle
    secondPartner.stress = 80
    const highStressBattle = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-highstress-battle',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/battle',
      now: 26_000,
      skipDescriptionFetch: true,
    })
    expect(highStressBattle[0].content).toContain('80/100')
    expect(tamer.activeBattle).toBeUndefined()

    // Lower stress below 80 and after 5m rest expires, battle with patamon lead and win -> +50 stress ONLY on patamon (unused bench stays 20)
    secondPartner.stress = 20
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-select1',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/select 1',
      now: 320_000,
      skipDescriptionFetch: true,
    })
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-battle-start',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/battle',
      now: 321_000,
      skipDescriptionFetch: true,
    })
    tamer.activeBattle!.enemy.hp = 1
    tamer.activeBattle!.party[0].spe = 999
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'lock-battle-win',
      senderId: 'u-lock',
      senderName: 'Kari',
      content: '/attack',
      now: 322_000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    expect(patamon.stress).toBe(80) // 30 + 50
    expect(secondPartner.stress).toBe(20) // did not participate
  })
})
