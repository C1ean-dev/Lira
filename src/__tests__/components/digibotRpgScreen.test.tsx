// @vitest-environment jsdom
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChatDrawer } from '../../components/ChatDrawer'
import { BotEmbedCard } from '../../components/chat/BotEmbedCard'
import { DigibotRpgScreen } from '../../components/chat/digibot/DigibotRpgScreen'
import { getDigibotCooldowns } from '../../services/bots/digimonCooldowns'
import { clearProcessedDigibotMessages, processDigibotMessage } from '../../services/bots/digimonEngine'
import {
  getDigibotSpaceState,
  getOrCreateTamer,
  getSelectedDigimon,
  resetDigibotSpaceState,
  saveDigibotSpaceState,
} from '../../services/bots/digimonStore'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { DIGIBOT_CHANNEL_ID } from '../../utils/roomChannels'

const { mockSendChatMessage, mockSendRoomChannels, mockBroadcastDigibotState } = vi.hoisted(() => ({
  mockSendChatMessage: vi.fn(),
  mockSendRoomChannels: vi.fn(),
  mockBroadcastDigibotState: vi.fn(),
}))

vi.mock('../../p2p/PeerManager', () => ({
  PeerManager: {
    getInstance: () => ({
      sendChatMessage: mockSendChatMessage,
      sendRoomChannels: mockSendRoomChannels,
      broadcastDigibotState: mockBroadcastDigibotState,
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

const ROOM_ID = 'ROOM-RPG-UI-TEST'

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('DigibotRpgScreen & ChatDrawer #digibot integration', () => {
  beforeEach(() => {
    localStorage.clear()
    resetDigibotSpaceState(ROOM_ID)
    clearProcessedDigibotMessages()

    useGameStore.setState({
      roomId: ROOM_ID,
      isOwner: true,
      isHost: true,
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
      activeChannelId: DIGIBOT_CHANNEL_ID,
      messages: [],
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    cleanup()
    vi.clearAllMocks()
  })

  it('executes starter pick, care with live cooldown countdown, train, anomaly intercept, micro-events, tabs, and view modes', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-01T20:00:00Z'))

    render(<ChatDrawer />)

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

    // 2. Train ATK (+22 stress, +8 fury)
    const atkButton = screen.getByRole('button', { name: /ATK/i })
    fireEvent.click(atkButton)
    await flushMicrotasks()

    const tamerAfterTrain = getDigibotSpaceState(ROOM_ID).tamers['u-host-rpg']
    expect(tamerAfterTrain.digimons[0].trainedStats.atk).toBe(3)
    expect(tamerAfterTrain.digimons[0].stress).toBe(22)

    // 3. Care -> enters 30s cooldown across Alimentar / Descansar / Carinho
    const restBtn = screen.getByRole('button', { name: /Descansar/i }) as HTMLButtonElement
    fireEvent.click(restBtn)
    await flushMicrotasks()

    expect(getDigibotSpaceState(ROOM_ID).tamers['u-host-rpg'].digimons[0].stress).toBe(0)

    const feedBtn = screen.getByRole('button', { name: /Alimentar/i }) as HTMLButtonElement
    const petBtn = screen.getByRole('button', { name: /Carinho/i }) as HTMLButtonElement
    expect(restBtn.disabled).toBe(true)
    expect(feedBtn.disabled).toBe(true)
    expect(petBtn.disabled).toBe(true)
    expect(screen.getAllByText('30s').length).toBeGreaterThanOrEqual(3)

    // Advance 10s -> 20s remaining
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(screen.getAllByText('20s').length).toBeGreaterThanOrEqual(3)

    // Advance remaining 21s -> buttons re-enable
    act(() => {
      vi.advanceTimersByTime(21_000)
    })
    expect(restBtn.disabled).toBe(false)
    expect(feedBtn.disabled).toBe(false)
    expect(petBtn.disabled).toBe(false)

    // 4. Anomaly spawn & intercept -> enters 8s cooldown
    const anomalyBtn = screen.getByRole('button', { name: /Detectar Anomalia/i }) as HTMLButtonElement
    fireEvent.click(anomalyBtn)
    await flushMicrotasks()

    expect(screen.getByTestId('digibot-anomaly-banner')).toBeTruthy()
    const activeSpawn = getDigibotSpaceState(ROOM_ID).activeSpawn!
    expect(activeSpawn).toBeTruthy()

    // Intercept by typing the spawned species name into the RPG banner input
    const interceptInput = screen.getByLabelText('Nome do invasor da anomalia') as HTMLInputElement
    const { getDigimonSpeciesById } = await import('../../services/bots/digimonCatalog')
    const wildName = getDigimonSpeciesById(activeSpawn.speciesId)!.name
    fireEvent.change(interceptInput, { target: { value: wildName } })
    fireEvent.click(screen.getByRole('button', { name: 'Interceptar' }))
    await flushMicrotasks()

    expect(screen.queryByTestId('digibot-anomaly-banner')).toBeNull()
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
    expect(screen.getByText('5:00')).toBeTruthy()

    // 6. Tabs: Teia, Loja & Mochila, Equipe
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Teia/i }))
    fireEvent.click(screen.getByRole('tab', { name: /Teia/i }))
    expect(screen.getByText(/Teia Evolutiva — Agumon/i)).toBeTruthy()

    fireEvent.mouseDown(screen.getByRole('tab', { name: /Loja/i }))
    fireEvent.click(screen.getByRole('tab', { name: /Loja/i }))
    expect(screen.getByText('Loja Digital')).toBeTruthy()
    expect(screen.getByText('Fruta Digital Serena')).toBeTruthy()

    // Buy Fruta Digital Serena (45 Bits) -> appears in Mochila
    const buyButtons = screen.getAllByRole('button', { name: 'Comprar' })
    const calmBerryBuyBtn = buyButtons[buyButtons.length - 1]
    fireEvent.click(calmBerryBuyBtn)
    await flushMicrotasks()
    expect(screen.getByRole('button', { name: 'Usar' })).toBeTruthy()

    // 7. View mode switching (Tela RPG / Chat / RPG + Chat)
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }))
    expect(screen.queryByTestId('digibot-rpg-screen')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Tela RPG' }))
    expect(screen.getByTestId('digibot-rpg-screen')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'RPG + Chat' }))
    expect(screen.getByTestId('digibot-rpg-screen')).toBeTruthy()
  })

  it('shows overload warning when stress >= 70 and lets BotEmbedCard disable actions on cooldown', async () => {
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'pre-pick',
      senderId: 'u-host-rpg',
      senderName: 'Tai',
      content: '/pick agumon',
      now: 1000,
      skipDescriptionFetch: true,
    })

    const state = getDigibotSpaceState(ROOM_ID)
    const tamer = getOrCreateTamer(state, 'u-host-rpg', 'Tai')
    tamer.digimons[0].stress = 75
    tamer.lastCareAt = 50_000
    saveDigibotSpaceState(ROOM_ID, state)

    render(<ChatDrawer />)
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

    const embedRestBtn = screen.getByRole('button', { name: /Descansar.*20s/i }) as HTMLButtonElement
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
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'ssr-pick',
      senderId: 'u-ssr',
      senderName: 'Sora',
      content: '/pick patamon',
      now: 1000,
      skipDescriptionFetch: true,
    })
    const state = getDigibotSpaceState(ROOM_ID)
    const tamer = state.tamers['u-ssr']
    const selected = getSelectedDigimon(tamer)
    const cooldowns = getDigibotCooldowns(state, tamer, 2000)

    const html = renderToStaticMarkup(
      <DigibotRpgScreen
        roomId={ROOM_ID}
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
  })
})
