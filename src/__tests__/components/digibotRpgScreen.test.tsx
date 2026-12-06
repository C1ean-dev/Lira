// @vitest-environment jsdom
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PersonalDigibotModal } from '../../components/chat/digibot/PersonalDigibotModal'
import { useDigibotActivity } from '../../services/bots/digimonRuntime'
import { BotEmbedCard } from '../../components/chat/BotEmbedCard'
import { DigibotRpgScreen } from '../../components/chat/digibot/DigibotRpgScreen'
import { getDigibotCooldowns } from '../../services/bots/digimonCooldowns'
import { clearProcessedDigibotMessages, processDigibotCallTick, processDigibotMessage } from '../../services/bots/digimonEngine'
import {
  getDigibotProfileState,
  getOrCreateTamer,
  getSelectedDigimon,
  resetDigibotProfileState,
  saveDigibotProfileState,
} from '../../services/bots/digimonStore'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { DIGIBOT_CHANNEL_ID } from '../../utils/roomChannels'

const { mockSendChatMessage, mockSendRoomChannels } = vi.hoisted(() => ({
  mockSendChatMessage: vi.fn(),
  mockSendRoomChannels: vi.fn(),
}))

vi.mock('../../p2p/PeerManager', () => ({
  PeerManager: {
    getInstance: () => ({
      sendChatMessage: mockSendChatMessage,
      sendRoomChannels: mockSendRoomChannels,
      sendMessageStatus: vi.fn(),
      disconnect: vi.fn(),
    }),
  },
}))

vi.mock('../../services/friendsPresenceService', () => ({
  FriendsPresenceService: {
    getInstance: () => ({
      subscribe: vi.fn(() => () => {}),
      getFriendStatus: vi.fn(() => ({ isOnline: true, status: 'available' })),
      sendDirectMessage: vi.fn(),
      sendReadReceipt: vi.fn(),
    }),
  },
}))

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('DigibotRpgScreen & personal panel integration', () => {
  beforeEach(() => {
    localStorage.clear()
    useDigibotActivity.setState({}, true)
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })))
    resetDigibotProfileState('u-host-rpg')
    clearProcessedDigibotMessages()

    useGameStore.setState({

      roomId: 'ROOM-RPG-UI-TEST',
      isConnected: true,
      isOwner: false,
      isHost: false,
      localPlayer: {
        ...useGameStore.getState().localPlayer,
        id: 'host-1',
        gameId: 'u-host-rpg',
        name: 'Tai',
        currentZoneId: 'zone-1',
      },
      remotePlayers: {},
      proximityPeerIds: [],
      callStates: {},
    })

    useChatStore.getState().resetRoomChannels()
    useChatStore.setState({
      isChatOpen: true,
      activeChannelId: 'general',
      messages: [],
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    cleanup()
    vi.clearAllMocks()
    vi.unstubAllGlobals()
  })

  it('gives the 3D preview pointer and keyboard focus inside Meus Digimons', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<PersonalDigibotModal onClose={onClose} />)

    const openPreview = screen.getByTitle(/Ampliar Agumon/)
    await user.click(openPreview)

    const preview = within(screen.getByRole('dialog', { name: 'Agumon' }))
    const stage = preview.getByTestId('digimon-voxel-stage')
    await user.click(preview.getByRole('button', { name: 'Comer' }))
    expect(stage.getAttribute('data-voxel-action')).toBe('eat')
    await user.click(preview.getByRole('button', { name: 'Treinar' }))
    expect(stage.getAttribute('data-voxel-action')).toBe('train')

    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('digimon-voxel-modal')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(openPreview))
    expect(screen.getByRole('dialog', { name: 'Meus Digimons' })).toBeTruthy()
    expect(onClose).not.toHaveBeenCalled()

    await user.click(openPreview)
    await user.click(screen.getByRole('button', { name: 'Fechar visualização 3D' }))
    expect(screen.queryByTestId('digimon-voxel-modal')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('executes starter pick, care with live cooldown countdown, train, anomaly intercept, micro-events, and tabs without room permissions', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-01T20:00:00Z'))

    render(<PersonalDigibotModal onClose={() => {}} />)

    // 1. Onboarding starter selection
    expect(screen.getByTestId('digibot-rpg-screen')).toBeTruthy()
    expect(screen.getByText('Escolha seu Parceiro Inicial')).toBeTruthy()
    expect(screen.getByText(/Em chamada • \+10 XP/i)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Escolher Agumon' }))
    await flushMicrotasks()

    const rpg = screen.getByTestId('digibot-rpg-screen')
    expect(within(rpg).getByRole('heading', { name: 'Agumon' })).toBeTruthy()
    expect(within(rpg).getByText('Lv. 5')).toBeTruthy()
    expect(within(rpg).getAllByText('100 Bits').length).toBeGreaterThanOrEqual(1)

    // 2. Train ATK starts disabled at 0 charges; leveling up grants +1 charge -> +30 stress, 0 XP
    const atkButtonInitial = within(rpg).getByRole('button', { name: /ATK/i }) as HTMLButtonElement
    expect(within(rpg).getByText('Cargas: 0')).toBeTruthy()
    expect(atkButtonInitial.disabled).toBe(true)

    const preLevelTamer = getDigibotProfileState('u-host-rpg').tamers['u-host-rpg']
    preLevelTamer.digimons[0].ivs.atk = 10
    preLevelTamer.digimons[0].xp = preLevelTamer.digimons[0].maxXp - 5
    act(() => {
      processDigibotCallTick({
        channelId: DIGIBOT_CHANNEL_ID,
        participants: [{ id: 'u-host-rpg', name: 'Tai' }],
        now: Date.now() + 60_000,
        rng: () => 0.9,
      })
    })
    expect(within(rpg).getByText('Cargas: 1')).toBeTruthy()

    const atkButton = within(rpg).getByRole('button', { name: /ATK/i }) as HTMLButtonElement
    expect(atkButton.disabled).toBe(false)
    fireEvent.click(atkButton)
    await flushMicrotasks()

    const tamerAfterTrain = getDigibotProfileState('u-host-rpg').tamers['u-host-rpg']
    expect(tamerAfterTrain.digimons[0].trainedStats.atk).toBe(3)
    expect(tamerAfterTrain.digimons[0].stress).toBe(30)
    expect(tamerAfterTrain.digimons[0].trainingCharges).toBe(0)

    // 3. Care -> /care descansar removes -20 stress and enters 5:00 cooldown + rest lock
    const restBtn = screen.getByRole('button', { name: /Descansar/i }) as HTMLButtonElement
    fireEvent.click(restBtn)
    await flushMicrotasks()

    expect(getDigibotProfileState('u-host-rpg').tamers['u-host-rpg'].digimons[0].stress).toBe(10)

    const feedBtn = screen.getByRole('button', { name: /Alimentar/i }) as HTMLButtonElement
    const petBtn = screen.getByRole('button', { name: /Carinho/i }) as HTMLButtonElement
    expect(restBtn.disabled).toBe(true)
    expect(feedBtn.disabled).toBe(true)
    expect(petBtn.disabled).toBe(true)
    expect(screen.getAllByText('5:00').length).toBeGreaterThanOrEqual(2)

    // Advance 10s -> 4:50 remaining
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(screen.getAllByText('4:50').length).toBeGreaterThanOrEqual(2)

    // Advance remaining 291s -> Descansar and Carinho re-enable (Alimentar stays disabled until buying food)
    act(() => {
      vi.advanceTimersByTime(291_000)
    })
    expect(restBtn.disabled).toBe(false)
    expect(petBtn.disabled).toBe(false)
    expect(feedBtn.disabled).toBe(true)

    // 4. Anomaly spawn & turn-based battle -> enters 8s cooldown
    const anomalyBtn = screen.getByRole('button', { name: /Detectar Anomalia/i }) as HTMLButtonElement
    fireEvent.click(anomalyBtn)
    await flushMicrotasks()

    expect(screen.getByTestId('digibot-anomaly-banner')).toBeTruthy()
    const activeSpawn = getDigibotProfileState('u-host-rpg').activeSpawn!
    expect(activeSpawn).toBeTruthy()

    // Start battle from RPG anomaly banner
    const startBattleBtn = screen.getByRole('button', { name: /Batalhar com meu time/i })
    fireEvent.click(startBattleBtn)
    await flushMicrotasks()

    const arena = screen.getByTestId('digibot-battle-arena')
    expect(arena).toBeTruthy()
    expect(within(arena).getByText(/Turno 1/i)).toBeTruthy()

    // Defend on turn 1 -> advances to Turno 2
    fireEvent.click(within(arena).getByRole('button', { name: /^Defender$/i }))
    await flushMicrotasks()
    expect(within(screen.getByTestId('digibot-battle-arena')).getByText(/Turno 2/i)).toBeTruthy()

    // Finish anomaly battle with Attack
    const tamerBeforeWin = getDigibotProfileState('u-host-rpg').tamers['u-host-rpg']
    const bitsBeforeWin = tamerBeforeWin.bits
    tamerBeforeWin.activeBattle!.enemy.hp = 1
    tamerBeforeWin.activeBattle!.party[0].spe = 999
    fireEvent.click(within(screen.getByTestId('digibot-battle-arena')).getByRole('button', { name: /^Atacar$/i }))
    await flushMicrotasks()

    expect(screen.queryByTestId('digibot-anomaly-banner')).toBeNull()
    expect(getDigibotProfileState('u-host-rpg').tamers['u-host-rpg'].bits).toBeGreaterThan(bitsBeforeWin)
    const anomalyBtnAfter = screen.getByRole('button', { name: /Detectar Anomalia/i }) as HTMLButtonElement
    expect(anomalyBtnAfter.disabled).toBe(true)
    expect(screen.getByText('8s')).toBeTruthy()

    // 5. Micro-Event -> opens 3-choice RPG dialogue, resolves choice 1, enters 5:00 cooldown
    const eventBtn = screen.getByRole('button', { name: /Micro-Evento/i }) as HTMLButtonElement
    fireEvent.click(eventBtn)
    await flushMicrotasks()

    const eventBanner = screen.getByTestId('digibot-event-banner')
    expect(eventBanner).toBeTruthy()
    const choiceButtons = eventBanner.querySelectorAll('button')
    expect(choiceButtons.length).toBe(3)
    fireEvent.click(choiceButtons[0])
    await flushMicrotasks()

    expect(screen.queryByTestId('digibot-event-banner')).toBeNull()
    const eventBtnAfter = screen.getByRole('button', { name: /Micro-Evento/i }) as HTMLButtonElement
    expect(eventBtnAfter.disabled).toBe(true)
    expect(within(rpg).getAllByText('5:00').length).toBeGreaterThan(0)

    // 6. Tabs: Teia, Loja & Mochila, Equipe
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Teia/i }))
    fireEvent.click(screen.getByRole('tab', { name: /Teia/i }))
    expect(screen.getByText(/Teia Evolutiva — Agumon/i)).toBeTruthy()

    fireEvent.mouseDown(screen.getByRole('tab', { name: /Loja/i }))
    fireEvent.click(screen.getByRole('tab', { name: /Loja/i }))
    const shop = within(screen.getByRole('region', { name: 'Loja Digital' }))
    const bag = within(screen.getByText('Mochila', { exact: true }).parentElement!)
    const inventoryBefore = { ...getDigibotProfileState('u-host-rpg').tamers['u-host-rpg'].inventory }

    expect(shop.getByRole('tabpanel', { name: 'DigiTama' })).toBeTruthy()
    expect(shop.getByRole('button', { name: 'Comprar DigiTama Clássico' })).toBeTruthy()
    expect(shop.queryByRole('button', { name: 'Comprar Fruta Solar' })).toBeNull()

    fireEvent.mouseDown(shop.getByRole('tab', { name: 'Catalisadores' }))
    expect(shop.getByRole('tabpanel', { name: 'Catalisadores' })).toBeTruthy()
    expect(shop.getByRole('button', { name: 'Comprar Digi-Ovo da Esperança' })).toBeTruthy()
    expect(shop.queryByRole('button', { name: 'Comprar DigiTama Clássico' })).toBeNull()

    fireEvent.mouseDown(shop.getByRole('tab', { name: 'Comidas' }))
    expect(shop.getByRole('tabpanel', { name: 'Comidas' })).toBeTruthy()
    // Buy Fruta Solar (30 Bits) & Fruta Digital Serena (70 Bits) -> appear in Mochila
    fireEvent.click(shop.getByRole('button', { name: 'Comprar Fruta Solar' }))
    await flushMicrotasks()
    const solarInventoryRow = bag.getByText('Fruta Solar').parentElement!.parentElement!
    expect(within(solarInventoryRow).getByRole('button', { name: 'Alimentar' })).toBeTruthy()

    fireEvent.click(shop.getByRole('button', { name: 'Comprar Fruta Digital Serena' }))
    await flushMicrotasks()
    const inventoryAfter = getDigibotProfileState('u-host-rpg').tamers['u-host-rpg'].inventory
    expect(inventoryAfter.food_light).toBe((inventoryBefore.food_light ?? 0) + 1)
    expect(inventoryAfter.calm_berry).toBe((inventoryBefore.calm_berry ?? 0) + 1)
    const calmBerryInventoryRow = bag.getByText('Fruta Digital Serena').parentElement!.parentElement!
    expect(within(calmBerryInventoryRow).getByRole('button', { name: 'Usar' })).toBeTruthy()

    // Ferramentas: nova aba com os itens de uso (Rede de Captura, Expansão, ...)
    const toolsTamer = getDigibotProfileState('u-host-rpg').tamers['u-host-rpg']
    toolsTamer.bits = 500
    saveDigibotProfileState('u-host-rpg', getDigibotProfileState('u-host-rpg'))
    await flushMicrotasks()
    fireEvent.mouseDown(shop.getByRole('tab', { name: 'Ferramentas' }))
    expect(shop.getByRole('tabpanel', { name: 'Ferramentas' })).toBeTruthy()
    expect(shop.getByRole('button', { name: 'Comprar Rede de Captura' })).toBeTruthy()
    expect(shop.getByRole('button', { name: 'Comprar Expansão de Digivice' })).toBeTruthy()
    expect(shop.queryByRole('button', { name: 'Comprar DigiTama Campeão' })).toBeNull()
    expect(shop.queryByRole('button', { name: 'Comprar DigiTama Clássico' })).toBeNull()
    // Buy Rede de Captura (150 Bits) -> aparece na Mochila com ação Usar
    fireEvent.click(shop.getByRole('button', { name: 'Comprar Rede de Captura' }))
    await flushMicrotasks()
    expect(getDigibotProfileState('u-host-rpg').tamers['u-host-rpg'].inventory.capture_net).toBe(1)
    const netInventoryRow = bag.getByText('Rede de Captura').parentElement!.parentElement!
    expect(within(netInventoryRow).getByRole('button', { name: 'Usar' })).toBeTruthy()

    expect(mockSendChatMessage).not.toHaveBeenCalled()
    expect(useChatStore.getState().channels.some(channel => channel.id === DIGIBOT_CHANNEL_ID)).toBe(false)
  })

  it('shows overload warning when stress >= 70 and lets BotEmbedCard disable actions on cooldown', async () => {
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'pre-pick',
      senderId: 'u-host-rpg',
      senderName: 'Tai',
      content: '/pick agumon',
      now: 1000,
      skipDescriptionFetch: true,
    })

    const state = getDigibotProfileState('u-host-rpg')
    const tamer = getOrCreateTamer(state, 'u-host-rpg', 'Tai')
    tamer.digimons[0].stress = 75
    tamer.lastCareAt = 50_000
    saveDigibotProfileState('u-host-rpg', state)

    render(<PersonalDigibotModal onClose={() => {}} />)
    expect(screen.getByText(/Estresse alto \(75\/100\)/i)).toBeTruthy()

    // BotEmbedCard cooldown unit check
    const onAction = vi.fn()
    const cdSnapshot = getDigibotCooldowns(state, tamer, 60_000)
    render(
      <BotEmbedCard
        embed={{
          title: 'Cuidado',
          actions: [
            { id: 'rest', label: 'Descansar', command: '/care descansar', autoSubmit: true },
            { id: 'info', label: 'Info', command: '/info', autoSubmit: true },
          ],
        }}
        onAction={onAction}
        getActionCooldown={(cmd) => (cmd.includes('descansar') ? cdSnapshot.care : null)}
      />
    )

    const embedRestBtn = screen.getByRole('button', { name: /Descansar.*4:50/i }) as HTMLButtonElement
    expect(embedRestBtn.disabled).toBe(true)
    fireEvent.click(embedRestBtn)
    expect(onAction).not.toHaveBeenCalled()

    const embedInfoBtn = screen.getByRole('button', { name: 'Info' }) as HTMLButtonElement
    expect(embedInfoBtn.disabled).toBe(false)
    fireEvent.click(embedInfoBtn)
    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it('renders cleanly in SSR via renderToStaticMarkup', async () => {
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ssr-pick',
      senderId: 'u-ssr',
      senderName: 'Sora',
      content: '/pick patamon',
      now: 1000,
      skipDescriptionFetch: true,
    })
    const state = getDigibotProfileState('u-ssr')
    const tamer = state.tamers['u-ssr']
    const selected = getSelectedDigimon(tamer)
    const cooldowns = getDigibotCooldowns(state, tamer, 2000)

    const html = renderToStaticMarkup(
      <DigibotRpgScreen

        state={state}
        version={1}
        tamer={tamer}
        selectedDigimon={selected}
        isInCall={true}
        cooldowns={cooldowns}
        playerName="Sora"
        onExecuteCommand={() => {}}
      />
    )
    expect(html).toContain('DIGIVICE RPG')
    expect(html).toContain('Patamon')

    // Also render cleanly in SSR with an active anomaly battle
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ssr-anomaly',
      senderId: 'u-ssr',
      senderName: 'Sora',
      content: '/anomaly',
      now: 12_000,
      rng: () => 0.3,
      skipDescriptionFetch: true,
    })
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ssr-battle',
      senderId: 'u-ssr',
      senderName: 'Sora',
      content: '/battle',
      now: 13_000,
      skipDescriptionFetch: true,
    })
    const battleState = getDigibotProfileState('u-ssr')
    const battleHtml = renderToStaticMarkup(
      <DigibotRpgScreen

        state={battleState}
        version={2}
        tamer={battleState.tamers['u-ssr']}
        selectedDigimon={getSelectedDigimon(battleState.tamers['u-ssr'])}
        isInCall={true}
        cooldowns={getDigibotCooldowns(battleState, battleState.tamers['u-ssr'], 14_000)}
        playerName="Sora"
        onExecuteCommand={() => {}}
      />
    )
    expect(battleHtml).toContain('digibot-battle-arena')
    expect(battleHtml).toContain('Batalha de Anomalia')
  })
})
