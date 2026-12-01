import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DIGIMON_SPECIES,
  buildDigimonHint,
  findDigimonSpeciesByName,
  getDigimonArtworkUrl,
  getDigimonSpeciesById,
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
    expect(getDigimonArtworkUrl(agumon)).toBe('https://digi-api.com/images/digimon/w/Agumon.png')
    expect(buildDigimonHint('Agumon', () => 0.1)).toContain('A')
  })

  it('parses both slash commands and @DigiBot mentions', () => {
    expect(parseDigibotInvocation('/intercept agumon')).toEqual({ command: 'intercept', args: 'agumon' })
    expect(parseDigibotInvocation('/catch agumon')).toEqual({ command: 'intercept', args: 'agumon' })
    expect(parseDigibotInvocation('/c wargreymon')).toEqual({ command: 'intercept', args: 'wargreymon' })
    expect(parseDigibotInvocation('@DigiBot intercept gabumon')).toEqual({ command: 'intercept', args: 'gabumon' })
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
    expect(hintReplies[0].content).toContain('Dica')
    expect(hintReplies[0].mentions).toEqual([{ kind: 'person', id: 'u-1', name: 'Tai', start: 0, end: 4 }])

    const wrongIntercept = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-wrong',
      senderId: 'u-1',
      senderName: 'Tai',
      content: '/intercept digimon-inexistente',
      now: 14_000,
      skipDescriptionFetch: true,
    })
    expect(wrongIntercept[0].content.startsWith('@Tai ')).toBe(true)
    expect(wrongIntercept[0].content).toContain('Esse não é o Digimon da anomalia')
    expect(wrongIntercept[0].mentions).toEqual([{ kind: 'person', id: 'u-1', name: 'Tai', start: 0, end: 4 }])
    expect(getDigibotSpaceState(ROOM_ID).activeSpawn).not.toBeNull()

    const bitsBeforeIntercept = getDigibotSpaceState(ROOM_ID).tamers['u-1'].bits
    const interceptReplies = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-intercept',
      senderId: 'u-1',
      senderName: 'Tai',
      content: `@DigiBot intercept ${wildSpecies.name}`,
      now: 15_000,
      rng: () => 0.1,
      skipDescriptionFetch: true,
    })
    expect(interceptReplies[0].content).toBe('@Tai')
    expect(interceptReplies[0].mentions).toEqual([{ kind: 'person', id: 'u-1', name: 'Tai', start: 0, end: 4 }])
    expect(interceptReplies[0].botEmbed?.title).toContain('Anomalia Interceptada')
    expect(getDigibotSpaceState(ROOM_ID).activeSpawn).toBeNull()
    // Interceptar NÃO adiciona o Digimon selvagem à equipe, mas dá Bits e drop/XP
    expect(getDigibotSpaceState(ROOM_ID).tamers['u-1'].digimons).toHaveLength(1)
    expect(getDigibotSpaceState(ROOM_ID).tamers['u-1'].bits).toBeGreaterThan(bitsBeforeIntercept)

    const secondIntercept = await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'dm-intercept-2',
      senderId: 'u-2',
      senderName: 'Matt',
      content: `/intercept ${wildSpecies.name}`,
      now: 16_000,
      skipDescriptionFetch: true,
    })
    expect(secondIntercept[0].content.startsWith('@Matt ')).toBe(true)
    expect(secondIntercept[0].content).toContain('Não há nenhuma Anomalia Digital')
    expect(secondIntercept[0].mentions).toEqual([{ kind: 'person', id: 'u-2', name: 'Matt', start: 0, end: 5 }])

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

    // Tempo em chamada (mesmo sozinho!) dá +5 Bits e +10 XP, evoluindo o Agumon para Greymon
    const callReplies = processDigibotCallTick({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      participants: [{ id: 'u-xp', name: 'Izzy' }],
      now: 120_000,
      rng: () => 0.9,
    })
    expect(state.tamers['u-xp'].bits).toBe(bitsBeforeChat + 5)
    expect(state.tamers['u-xp'].callMinutesTotal).toBe(1)
    expect(state.tamers['u-xp'].digimons[0].level).toBe(16)
    expect(state.tamers['u-xp'].digimons[0].xp).toBe(0)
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
})
