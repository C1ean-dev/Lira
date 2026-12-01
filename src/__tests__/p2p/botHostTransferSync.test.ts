import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { randomBytes } from '../../crypto/primitives'
import { PeerManager } from '../../p2p/PeerManager'
import { handleRoomChatMessageForBots } from '../../services/bots/digimonRuntime'
import {
  clearProcessedDigibotMessages,
  processDigibotMessage,
} from '../../services/bots/digimonEngine'
import {
  getDigibotSpaceState,
  resetDigibotSpaceState,
} from '../../services/bots/digimonStore'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { DIGIBOT_CHANNEL_ID } from '../../utils/roomChannels'

const ROOM_ID = 'HBOT'
const HOST_PEER = 'lira-HBOT-host'
const NEXT_HOST_PEER = 'lira-HBOT-peer-next'
const OTHER_PEER = 'lira-HBOT-peer-other'

describe('DigiBot state sync across E2EE and host transfer', () => {
  beforeEach(() => {
    resetDigibotSpaceState(ROOM_ID)
    clearProcessedDigibotMessages()
    useChatStore.getState().resetRoomChannels()
    useChatStore.setState({ messages: [], activeChannelId: DIGIBOT_CHANNEL_ID })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    resetDigibotSpaceState(ROOM_ID)
  })

  it('syncs Digimons, Bits, inventory and DigiDex over E2EE during host transfer and keeps one executor', async () => {
    const oldHostPm = new (PeerManager as any)()
    const newHostPm = new (PeerManager as any)()
    oldHostPm.peer = { id: HOST_PEER, destroyed: false }
    oldHostPm.roomCode = ROOM_ID
    oldHostPm.isHost = true
    newHostPm.peer = { id: NEXT_HOST_PEER, destroyed: false }
    newHostPm.roomCode = ROOM_ID
    newHostPm.isHost = false

    const keyOut = randomBytes(32)
    const keyIn = randomBytes(32)
    oldHostPm.pairwiseRatchets.initSession(NEXT_HOST_PEER, keyOut, keyIn)
    newHostPm.pairwiseRatchets.initSession(HOST_PEER, keyIn, keyOut)

    const rogueKeyOut = randomBytes(32)
    const rogueKeyIn = randomBytes(32)
    newHostPm.pairwiseRatchets.initSession(OTHER_PEER, rogueKeyIn, rogueKeyOut)

    const packetsToNextHost: any[] = []
    oldHostPm.connections.set(NEXT_HOST_PEER, {
      open: true,
      peer: NEXT_HOST_PEER,
      send: (pkt: any) => packetsToNextHost.push(pkt),
    })

    // 1. No dispositivo do host antigo, o jogador cria progresso no DigiBot
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ht-pick',
      senderId: 'u-player-persist',
      senderName: 'Kari',
      content: '/pick patamon',
      now: 1000,
      rng: () => 0.5,
      skipDescriptionFetch: true,
    })
    const hostState = getDigibotSpaceState(ROOM_ID)
    hostState.tamers['u-player-persist'].bits = 240
    hostState.tamers['u-player-persist'].inventory['digi_egg_hope'] = 1

    useGameStore.setState({
      roomId: ROOM_ID,
      isHost: true,
      isOwner: true,
      connectionHostId: HOST_PEER,
    })

    // Host envia estado criptografado ao futuro host
    await oldHostPm.sendDigibotStateToPeer(NEXT_HOST_PEER)
    expect(packetsToNextHost).toHaveLength(1)
    expect(packetsToNextHost[0].type).toBe('E2EE_DIRECT_ENVELOPE')
    expect(packetsToNextHost[0].payload.kind).toBe('bot-state')

    // Simula dispositivo limpo do novo host antes de receber o pacote
    resetDigibotSpaceState(ROOM_ID)
    expect(Object.keys(getDigibotSpaceState(ROOM_ID).tamers)).toHaveLength(0)

    // Pacote forjado de peer não-host deve ser ignorado
    const roguePm = new (PeerManager as any)()
    roguePm.peer = { id: OTHER_PEER, destroyed: false }
    roguePm.pairwiseRatchets.initSession(NEXT_HOST_PEER, rogueKeyOut, rogueKeyIn)
    const rogueEnvelope = await roguePm.pairwiseRatchets.encryptJson(NEXT_HOST_PEER, OTHER_PEER, NEXT_HOST_PEER, {
      kind: 'bot-state',
      roomId: ROOM_ID,
      state: { tamers: { spoof: { id: 'spoof', name: 'Evil', bits: 9999 } }, updatedAt: 999999999 },
    })
    useGameStore.setState({ roomId: ROOM_ID, isHost: false, isOwner: false, connectionHostId: HOST_PEER })
    await newHostPm.handleIncomingDirectEnvelope(OTHER_PEER, { ...rogueEnvelope, kind: 'bot-state' })
    expect(getDigibotSpaceState(ROOM_ID).tamers['spoof']).toBeUndefined()

    // Pacote autêntico do host restaura parceiro, Bits, inventário e DigiDex no dispositivo do novo host
    await newHostPm.handleIncomingDirectEnvelope(HOST_PEER, packetsToNextHost[0].payload)
    const synced = getDigibotSpaceState(ROOM_ID)
    expect(synced.tamers['u-player-persist']?.bits).toBe(240)
    expect(synced.tamers['u-player-persist']?.inventory['digi_egg_hope']).toBe(1)
    expect(synced.tamers['u-player-persist']?.digimons).toHaveLength(1)
    expect(synced.tamers['u-player-persist']?.digidexIds).toContain(13)

    // 2. Transferência concluída: dono antigo fica na sala sem isHost (não executa), novo host assume
    const sendChatSpy = vi.spyOn(PeerManager.getInstance(), 'sendChatMessage').mockImplementation(() => {})
    const bcastSpy = vi.spyOn(PeerManager.getInstance(), 'broadcastDigibotState').mockImplementation(() => {})

    useGameStore.setState({ roomId: ROOM_ID, isHost: false, isOwner: true })
    await handleRoomChatMessageForBots({
      id: 'after-transfer-old-owner',
      senderId: 'u-player-persist',
      senderName: 'Kari',
      channelId: DIGIBOT_CHANNEL_ID,
      content: '/info',
      timestamp: 5000,
    })
    expect(sendChatSpy).not.toHaveBeenCalled()

    useGameStore.setState({
      roomId: ROOM_ID,
      isHost: true,
      isOwner: false,
      localPlayer: { ...useGameStore.getState().localPlayer, id: HOST_PEER, gameId: 'u-newhost', name: 'NewHost' },
      remotePlayers: {
        'lira-HBOT-peer-kari': {
          id: 'lira-HBOT-peer-kari',
          gameId: 'u-player-persist',
          name: 'Kari',
          x: 0,
          y: 0,
          direction: 'down',
          isMoving: false,
          avatar: {} as any,
          status: 'available',
          lastUpdated: 5000,
        },
      },
    })
    await handleRoomChatMessageForBots({
      id: 'after-transfer-new-host',
      senderId: 'lira-HBOT-peer-kari',
      senderName: 'Kari',
      channelId: DIGIBOT_CHANNEL_ID,
      content: '/info',
      timestamp: 6000,
    })
    expect(sendChatSpy).toHaveBeenCalledTimes(1)
    expect(sendChatSpy.mock.calls[0][0].botEmbed?.title).toContain('Patamon')
    expect(bcastSpy).toHaveBeenCalledWith(ROOM_ID)
  })
})
