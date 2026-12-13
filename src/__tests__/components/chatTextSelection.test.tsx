// @vitest-environment jsdom
import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChatDrawer } from '../../components/ChatDrawer'
import { LobbyChatModal } from '../../components/lobby/LobbyChatModal'
import { App } from '../../App'
import { useChatStore, getLocalDmChannelId } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { useMediaStore } from '../../store/useMediaStore'
import { linkifyText } from '../../utils/chatLinks'

vi.mock('../../p2p/PeerManager', () => ({
  PeerManager: {
    getInstance: () => ({
      sendChatMessage: vi.fn(),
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
      connectFriendsNetwork: vi.fn(),
    }),
  },
}))

vi.mock('../../services/updateScheduler', () => ({
  startAutoUpdateChecks: vi.fn(() => () => {}),
}))

vi.mock('../../services/idleManager', () => ({
  idleManager: {
    start: vi.fn(),
    stop: vi.fn(),
  },
}))

vi.mock('../../services/callNotificationService', () => ({
  callNotificationService: {
    init: vi.fn(),
    clearNotification: vi.fn(),
  },
}))

vi.mock('../../media/MediaManager', () => ({
  MediaManager: {
    getInstance: () => ({
      stopAllMedia: vi.fn(),
      isDjAudioActive: vi.fn(() => false),
    }),
  },
}))

const originalChat = useChatStore.getState()
const originalGame = useGameStore.getState()
const originalMedia = useMediaStore.getState()

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

describe('chat text selection and partial copy', () => {
  const originalClipboard = navigator.clipboard
  const originalGetSelection = window.getSelection
  const originalWindowOpen = window.open

  beforeEach(() => {
    vi.clearAllMocks()
    useGameStore.setState({
      ...originalGame,
      localPlayer: {
        ...originalGame.localPlayer,
        id: 'local-1',
        name: 'clean',
        currentZoneId: 'zone-1',
      },
      friends: [],
      friendProfiles: {},
      remotePlayers: {},
      roomId: 'room-1',
    })
    useChatStore.setState({
      ...originalChat,
      isChatOpen: true,
      activeChannelId: 'general',
      channels: [{ id: 'general', name: 'general', type: 'general', unreadCount: 0 }],
      messages: [],
    })
    useMediaStore.setState({
      ...originalMedia,
      isMuted: false,
      isCameraOff: false,
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      writable: true,
      configurable: true,
    })
    Object.defineProperty(window, 'getSelection', {
      value: originalGetSelection,
      writable: true,
      configurable: true,
    })
    window.open = originalWindowOpen
    useChatStore.setState(originalChat)
    useGameStore.setState(originalGame)
    useMediaStore.setState(originalMedia)
  })

  it('marks ChatDrawer text messages (including collapsed friend-request text) with select-text while keeping attachments and Spotify cards select-none', () => {
    useChatStore.setState({
      isChatOpen: true,
      activeChannelId: 'general',
      channels: [{ id: 'general', name: 'general', type: 'general', unreadCount: 0 }],
      messages: [
        {
          id: 'msg-text',
          senderId: 'local-1',
          senderName: 'clean',
          channelId: 'general',
          content: 'chkdsk /r /f /x',
          timestamp: 1000,
        },
        {
          id: 'msg-spotify',
          senderId: 'user-2',
          senderName: 'Aravon',
          channelId: 'general',
          content: 'Ouça https://open.spotify.com/track/123',
          timestamp: 1500,
        },
        {
          id: 'msg-image-only',
          senderId: 'user-2',
          senderName: 'Aravon',
          channelId: 'general',
          content: '',
          attachment: {
            id: 'att-img',
            name: 'image.png',
            size: 18700,
            type: 'image/png',
            dataUrl: TINY_PNG,
          },
          timestamp: 2000,
        },
        {
          id: 'msg-req-1',
          senderId: 'user-2',
          senderName: 'Aravon',
          channelId: 'general',
          content: 'Pedido inicial',
          timestamp: 2500,
          friendRequest: {
            requestId: 'req-dup',
            fromUserId: 'user-2',
            fromUserName: 'Aravon',
            toUserId: 'local-1',
            toUserName: 'clean',
            status: 'pending',
          },
        },
        {
          id: 'msg-req-2',
          senderId: 'user-2',
          senderName: 'Aravon',
          channelId: 'general',
          content: 'Texto duplicado selecionável',
          timestamp: 3000,
          friendRequest: {
            requestId: 'req-dup',
            fromUserId: 'user-2',
            fromUserName: 'Aravon',
            toUserId: 'local-1',
            toUserName: 'clean',
            status: 'pending',
          },
        },
      ],
    })

    const { container } = render(<ChatDrawer />)

    const textEl = screen.getByText('chkdsk /r /f /x')
    expect(textEl.className).toContain('select-text')
    expect(textEl.closest('.bg-lira-surface\\/60')?.className).toContain('select-text')

    const dupTextEl = screen.getByText('Texto duplicado selecionável')
    expect(dupTextEl.className).toContain('select-text')

    const imgEl = screen.getByAltText('image.png')
    const imgWrapper = imgEl.closest('.select-none')
    expect(imgWrapper).not.toBeNull()
    expect(imgWrapper?.className).toContain('cursor-default')
    const imgBubble = imgEl.closest('.bg-lira-surface\\/60')
    expect(imgBubble?.className).not.toContain('select-text')

    const spotifyTitle = screen.getByText('Spotify Music Link')
    const spotifyCard = spotifyTitle.closest('.select-none')
    expect(spotifyCard).not.toBeNull()
    expect(spotifyCard?.className).toContain('cursor-default')
    expect(container.querySelectorAll('.select-text').length).toBeGreaterThan(0)
  })

  it('marks LobbyChatModal text messages with select-text while keeping incoming sender name select-none', () => {
    const friend = { id: 'friend-aravon', name: 'Aravon', lastSeen: 1000 }
    const dmChannelId = getLocalDmChannelId(friend.id)
    useChatStore.setState({
      isChatOpen: true,
      activeChannelId: dmChannelId,
      channels: [{ id: dmChannelId, name: friend.name, type: 'dm', recipientId: friend.id, unreadCount: 0 }],
      messages: [
        {
          id: 'dm-1',
          senderId: friend.id,
          senderName: friend.name,
          channelId: dmChannelId,
          recipientId: 'local-1',
          content: '1751023119',
          timestamp: 1000,
        },
        {
          id: 'dm-req-1',
          senderId: friend.id,
          senderName: friend.name,
          channelId: dmChannelId,
          recipientId: 'local-1',
          content: 'Convite 1',
          timestamp: 1500,
          friendRequest: {
            requestId: 'req-dm-dup',
            fromUserId: friend.id,
            fromUserName: friend.name,
            toUserId: 'local-1',
            toUserName: 'clean',
            status: 'pending',
          },
        },
        {
          id: 'dm-req-2',
          senderId: friend.id,
          senderName: friend.name,
          channelId: dmChannelId,
          recipientId: 'local-1',
          content: 'Texto amigo duplicado',
          timestamp: 2000,
          friendRequest: {
            requestId: 'req-dm-dup',
            fromUserId: friend.id,
            fromUserName: friend.name,
            toUserId: 'local-1',
            toUserName: 'clean',
            status: 'pending',
          },
        },
      ],
    })

    render(<LobbyChatModal friend={friend} onClose={vi.fn()} />)

    const dmText = screen.getByText('1751023119')
    expect(dmText.className).toContain('select-text')
    expect(dmText.closest('.bg-lira-surface')?.className).toContain('select-text')

    const dupText = screen.getByText('Texto amigo duplicado')
    expect(dupText.className).toContain('select-text')
    expect(dupText.closest('.bg-lira-surface')?.className).toContain('select-text')

    const senderLabel = dmText.previousElementSibling as HTMLElement
    expect(senderLabel.textContent).toBe('Aravon')
    expect(senderLabel.className).toContain('select-none')
    expect(senderLabel.className).toContain('cursor-default')
  })

  it('right-clicking a ChatDrawer message with selected text offers "Copiar seleção" and copies the captured substring even after selection clears', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      writable: true,
      configurable: true,
    })

    useChatStore.setState({
      isChatOpen: true,
      activeChannelId: 'general',
      channels: [{ id: 'general', name: 'general', type: 'general', unreadCount: 0 }],
      messages: [
        {
          id: 'msg-cmd',
          senderId: 'local-1',
          senderName: 'clean',
          channelId: 'general',
          content: 'chkdsk /r /f /x',
          timestamp: 1000,
        },
      ],
    })

    render(<ChatDrawer />)
    const textEl = screen.getByText('chkdsk /r /f /x')
    const textNode = textEl.firstChild!

    let activeSelection: Partial<Selection> | null = {
      isCollapsed: false,
      rangeCount: 1,
      anchorNode: textNode,
      focusNode: textNode,
      toString: () => '/r /f',
      getRangeAt: () => ({ intersectsNode: () => true } as unknown as Range),
    }
    vi.spyOn(window, 'getSelection').mockImplementation(() => activeSelection as Selection)

    fireEvent.contextMenu(textEl, { clientX: 120, clientY: 140 })

    // Simulate the browser clearing the selection before the menu item is clicked
    activeSelection = {
      isCollapsed: true,
      rangeCount: 0,
      toString: () => '',
    }

    const copySelectionItem = screen.getByRole('menuitem', { name: 'Copiar seleção' })
    expect(screen.getByRole('menuitem', { name: 'Copiar conteúdo' })).toBeTruthy()

    fireEvent.click(copySelectionItem)

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('/r /f')
    })
  })

  it('does not show "Copiar seleção" when right-clicking a message without selection or when selection is in another message, and copies full content via "Copiar conteúdo"', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      writable: true,
      configurable: true,
    })

    useChatStore.setState({
      isChatOpen: true,
      activeChannelId: 'general',
      channels: [{ id: 'general', name: 'general', type: 'general', unreadCount: 0 }],
      messages: [
        {
          id: 'msg-1',
          senderId: 'local-1',
          senderName: 'clean',
          channelId: 'general',
          content: 'primeira mensagem',
          timestamp: 1000,
        },
        {
          id: 'msg-2',
          senderId: 'user-2',
          senderName: 'Aravon',
          channelId: 'general',
          content: 'segunda mensagem',
          timestamp: 2000,
        },
      ],
    })

    render(<ChatDrawer />)
    const msg1Text = screen.getByText('primeira mensagem')
    const msg2Text = screen.getByText('segunda mensagem')

    // Case 1: No selection
    vi.spyOn(window, 'getSelection').mockImplementation(
      () => ({ isCollapsed: true, rangeCount: 0, toString: () => '' }) as unknown as Selection
    )
    fireEvent.contextMenu(msg1Text, { clientX: 80, clientY: 90 })
    expect(screen.queryByRole('menuitem', { name: 'Copiar seleção' })).toBeNull()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copiar conteúdo' }))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('primeira mensagem')
    })

    // Case 2: Selection is inside msg2 while right-clicking msg1
    const msg2Node = msg2Text.firstChild!
    vi.spyOn(window, 'getSelection').mockImplementation(
      () =>
        ({
          isCollapsed: false,
          rangeCount: 1,
          anchorNode: msg2Node,
          focusNode: msg2Node,
          toString: () => 'segunda',
          getRangeAt: () => ({ intersectsNode: () => false }),
        }) as unknown as Selection
    )
    fireEvent.contextMenu(msg1Text, { clientX: 80, clientY: 90 })
    expect(screen.queryByRole('menuitem', { name: 'Copiar seleção' })).toBeNull()
  })

  it('ignores text dragover in ChatDrawer and only opens the drop overlay for file drags', () => {
    const { container } = render(<ChatDrawer />)
    const root = container.firstElementChild as HTMLElement

    fireEvent.dragOver(root, {
      dataTransfer: { types: ['text/plain'] },
    })
    expect(screen.queryByText('Solte os arquivos para anexar ao chat')).toBeNull()

    fireEvent.dragOver(root, {
      dataTransfer: { types: ['Files'] },
    })
    expect(screen.getByText('Solte os arquivos para anexar ao chat')).toBeTruthy()
  })

  it('does not open linkified URLs when a non-empty text selection exists, and opens when selection is collapsed', () => {
    const windowOpen = vi.fn()
    window.open = windowOpen

    render(<div>{linkifyText('Acesse https://example.com/docs agora')}</div>)
    const link = screen.getByRole('link', { name: 'https://example.com/docs' })

    const getSelectionSpy = vi.spyOn(window, 'getSelection')
    getSelectionSpy.mockReturnValue({
      isCollapsed: false,
      toString: () => 'example.com',
    } as unknown as Selection)

    fireEvent.click(link)
    expect(windowOpen).not.toHaveBeenCalled()

    getSelectionSpy.mockReturnValue({
      isCollapsed: true,
      toString: () => '',
    } as unknown as Selection)

    fireEvent.click(link)
    expect(windowOpen).toHaveBeenCalledWith('https://example.com/docs', '_blank', 'noopener,noreferrer')
  })

  it('does not trigger global single-key shortcuts on Ctrl+C / Cmd+C / Alt+C / Ctrl+M / Ctrl+V in App', () => {
    render(<App />)
    expect(useChatStore.getState().isChatOpen).toBe(true)

    fireEvent.keyDown(window, { key: 'c', ctrlKey: true })
    expect(useChatStore.getState().isChatOpen).toBe(true)

    fireEvent.keyDown(window, { key: 'c', metaKey: true })
    expect(useChatStore.getState().isChatOpen).toBe(true)

    fireEvent.keyDown(window, { key: 'c', altKey: true })
    expect(useChatStore.getState().isChatOpen).toBe(true)

    fireEvent.keyDown(window, { key: 'm', ctrlKey: true })
    expect(useMediaStore.getState().isMuted).toBe(false)

    fireEvent.keyDown(window, { key: 'v', ctrlKey: true })
    expect(useMediaStore.getState().isCameraOff).toBe(false)

    fireEvent.keyDown(window, { key: 'c' })
    expect(useChatStore.getState().isChatOpen).toBe(false)
  })
})
