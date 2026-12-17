// @vitest-environment jsdom
import React, { useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../data/nativeAssets.json', () => ({ default: { categories: [], assets: [] } }))
vi.mock('../../p2p/PeerManager', () => ({
  PeerManager: {
    getInstance: () => ({
      broadcast: vi.fn(),
      sendPlayerUpdate: vi.fn(),
      sendChatMessage: vi.fn(),
    }),
  },
}))
vi.mock('../../media/MediaManager', () => ({
  MediaManager: {
    getInstance: () => ({
      setTestMic: vi.fn(),
      stopAudioTestBeep: vi.fn(),
      playAudioTestBeep: vi.fn(async () => {}),
      startDjAudio: vi.fn(async () => ({ ok: true })),
      stopDjAudio: vi.fn(async () => {}),
      stopScreenShare: vi.fn(),
      cancelPendingScreenShare: vi.fn(),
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
      broadcastPresence: vi.fn(),
    }),
  },
}))
vi.mock('../../hooks/useSpotifyLogin', () => ({
  useSpotifyLogin: () => ({ ready: false, checking: false, loggedIn: false }),
}))
vi.mock('../../components/ExportLogsButton', () => ({
  ExportLogsButton: () => <button type="button">Exportar logs</button>,
}))
vi.mock('../../components/settings/AudioDevicesTab', () => ({
  AudioDevicesTab: () => <div>Dispositivos de áudio</div>,
}))
vi.mock('../../components/settings/AdvancedAudioTab', () => ({
  AdvancedAudioTab: () => <div>DSP avançado</div>,
}))
vi.mock('../../components/settings/SystemSettingsTab', () => ({
  SystemSettingsTab: () => <div>Sistema</div>,
}))
vi.mock('../../components/settings/MaintenanceTab', () => ({
  MaintenanceTab: () => <div>Manutenção</div>,
}))

import { AudioSettingsModal } from '../../components/AudioSettingsModal'
import { RoomSettingsModal } from '../../components/RoomSettingsModal'
import { ScreenShareModal } from '../../components/ScreenShareModal'
import { SpotifyJamModal } from '../../components/spotify/SpotifyJamModal'
import { LobbyChatModal } from '../../components/lobby/LobbyChatModal'
import { UserProfileModal } from '../../components/profile/UserProfileModal'
import { CustomDropdown } from '../../components/common/CustomDropdown'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../components/ui'
import { useMediaStore } from '../../store/useMediaStore'
import { useSpotifyJamStore } from '../../store/useSpotifyJamStore'
import { useGameStore } from '../../store/useGameStore'
import { useProfileModalStore } from '../../store/useProfileModalStore'
import { useChatStore } from '../../store/useChatStore'

beforeAll(() => {
  if (!window.PointerEvent) window.PointerEvent = MouseEvent as typeof PointerEvent
  HTMLElement.prototype.hasPointerCapture = () => false
  HTMLElement.prototype.setPointerCapture = () => {}
  HTMLElement.prototype.releasePointerCapture = () => {}
  HTMLElement.prototype.scrollIntoView = () => {}
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
})

const initialMedia = useMediaStore.getState()
const initialSpotify = useSpotifyJamStore.getState()
const initialGame = useGameStore.getState()
const initialProfileModal = useProfileModalStore.getState()
const initialChat = useChatStore.getState()
const originalElectronApi = (window as any).electronAPI

beforeEach(() => {
  useMediaStore.setState(initialMedia)
  useSpotifyJamStore.setState(initialSpotify)
  useGameStore.setState(initialGame)
  useProfileModalStore.setState(initialProfileModal)
  useChatStore.setState(initialChat)
  ;(window as any).electronAPI = {
    getSources: vi.fn(async () => [{ id: 'screen:0:0', name: 'Tela 1', thumbnail: '' }]),
    getProcessAudioCaptureInfo: vi.fn(async () => ({ supported: true })),
  }
})

afterEach(() => {
  cleanup()
  useMediaStore.setState(initialMedia)
  useSpotifyJamStore.setState(initialSpotify)
  useGameStore.setState(initialGame)
  useProfileModalStore.setState(initialProfileModal)
  useChatStore.setState(initialChat)
  ;(window as any).electronAPI = originalElectronApi
})

describe('Dialogs Batch B jsdom integration', () => {
  describe('AudioSettingsModal', () => {
    it('mounts into document.body via portal and keeps settings open when Escape closes nested ReportIssueModal', async () => {
      const user = userEvent.setup()
      useMediaStore.setState({ isSettingsModalOpen: true })

      render(
        <div data-testid="audio-root">
          <AudioSettingsModal />
        </div>
      )

      const root = screen.getByTestId('audio-root')
      const settingsDialog = screen.getByRole('dialog')
      expect(document.body.contains(settingsDialog)).toBe(true)
      expect(root.contains(settingsDialog)).toBe(false)

      await user.click(screen.getByRole('button', { name: /Reportar problema/i }))
      expect(screen.getByRole('dialog', { name: 'Reportar problema' })).toBeDefined()

      await user.keyboard('{Escape}')
      expect(screen.queryByRole('dialog', { name: 'Reportar problema' })).toBeNull()
      expect(useMediaStore.getState().isSettingsModalOpen).toBe(true)

      await user.keyboard('{Escape}')
      expect(useMediaStore.getState().isSettingsModalOpen).toBe(false)
    })
  })

  describe('RoomSettingsModal', () => {
    it('mounts into document.body via portal and closes on Escape', async () => {
      const user = userEvent.setup()
      const onClose = vi.fn()
      const zone = {
        id: 'zone-1',
        name: 'Sala Alpha',
        x: 0,
        y: 0,
        width: 4,
        height: 4,
        color: '#4c6ef5',
        isLocked: false,
      }

      render(
        <div data-testid="room-root">
          <RoomSettingsModal zone={zone} isOpen onClose={onClose} />
        </div>
      )

      const root = screen.getByTestId('room-root')
      const dialog = screen.getByRole('dialog')
      expect(document.body.contains(dialog)).toBe(true)
      expect(root.contains(dialog)).toBe(false)
      expect(screen.getByText('Configurar Sala Privada')).toBeDefined()

      await user.keyboard('{Escape}')
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })

  describe('ScreenShareModal', () => {
    it('mounts into document.body via portal and closes on Escape', async () => {
      const user = userEvent.setup()
      const onClose = vi.fn()

      render(
        <div data-testid="share-root">
          <ScreenShareModal isOpen onClose={onClose} />
        </div>
      )

      const root = screen.getByTestId('share-root')
      const dialog = screen.getByRole('dialog')
      expect(document.body.contains(dialog)).toBe(true)
      expect(root.contains(dialog)).toBe(false)

      await user.keyboard('{Escape}')
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })

  describe('SpotifyJamModal', () => {
    it('mounts into document.body via portal with DJ title and closes on Escape', async () => {
      const user = userEvent.setup()
      useSpotifyJamStore.setState({ isModalOpen: true })

      render(
        <div data-testid="spotify-root">
          <SpotifyJamModal />
        </div>
      )

      const root = screen.getByTestId('spotify-root')
      const dialog = screen.getByRole('dialog', { name: 'DJ' })
      expect(document.body.contains(dialog)).toBe(true)
      expect(root.contains(dialog)).toBe(false)

      await user.keyboard('{Escape}')
      expect(useSpotifyJamStore.getState().isModalOpen).toBe(false)
    })
  })

  describe('LobbyChatModal', () => {
    it('mounts into document.body via portal and closes on Escape', async () => {
      const user = userEvent.setup()
      const onClose = vi.fn()

      render(
        <div data-testid="lobby-chat-root">
          <LobbyChatModal friend={{ id: 'friend-1', name: 'Bia', lastSeen: 1000 }} onClose={onClose} />
        </div>
      )

      const root = screen.getByTestId('lobby-chat-root')
      const dialog = screen.getByRole('dialog')
      expect(document.body.contains(dialog)).toBe(true)
      expect(root.contains(dialog)).toBe(false)

      await user.keyboard('{Escape}')
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })

  describe('UserProfileModal', () => {
    it('mounts into document.body via portal and closes inline editor before closing the profile dialog on Escape', async () => {
      const user = userEvent.setup()
      useProfileModalStore.getState().openLocalProfile('view')

      render(
        <div data-testid="profile-root">
          <UserProfileModal />
        </div>
      )

      const root = screen.getByTestId('profile-root')
      const dialog = screen.getByRole('dialog')
      expect(document.body.contains(dialog)).toBe(true)
      expect(root.contains(dialog)).toBe(false)

      await user.click(screen.getByRole('button', { name: 'Editar banner' }))
      expect(screen.getByText('Banner & Tema do Cartão')).toBeDefined()

      await user.keyboard('{Escape}')
      expect(screen.queryByText('Banner & Tema do Cartão')).toBeNull()
      expect(useProfileModalStore.getState().isOpen).toBe(true)

      await user.keyboard('{Escape}')
      expect(useProfileModalStore.getState().isOpen).toBe(false)
    })

    it('places the photo crop above the profile and closes it without leaving the photo editor', async () => {
      const user = userEvent.setup()
      useProfileModalStore.getState().openLocalProfile('view')
      render(<UserProfileModal />)

      const profile = screen.getByRole('dialog')
      await user.click(screen.getByRole('button', { name: 'Editar foto e borda da imagem' }))
      const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')!
      await user.upload(fileInput, new File(['photo'], 'photo.png', { type: 'image/png' }))

      const crop = await screen.findByRole('dialog', { name: 'Recortar Foto de Perfil' })
      const getLayer = (dialog: HTMLElement) => Number(dialog.className.match(/\bz-\[(\d+)\]/)?.[1])
      expect(getLayer(crop)).toBeGreaterThan(getLayer(profile))
      await user.keyboard('{Escape}')

      expect(screen.queryByRole('dialog', { name: 'Recortar Foto de Perfil' })).toBeNull()
      expect(useProfileModalStore.getState().editorSection).toBe('avatar')
    })
  })

  describe('Nested CustomDropdown inside Dialog', () => {
    it('closes only the dropdown on first Escape, then closes the Dialog on second Escape', async () => {
      const user = userEvent.setup()

      const Harness = () => {
        const [open, setOpen] = useState(true)
        const [value, setValue] = useState('a')
        return (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent>
              <DialogTitle>Preferências</DialogTitle>
              <DialogDescription>Escolha uma opção</DialogDescription>
              <CustomDropdown
                value={value}
                onChange={setValue}
                labelPrefix="Qualidade"
                options={[
                  { value: 'a', label: 'Alta' },
                  { value: 'b', label: 'Média' },
                ]}
              />
            </DialogContent>
          </Dialog>
        )
      }

      render(<Harness />)
      expect(screen.getByRole('dialog')).toBeDefined()

      await user.click(screen.getByRole('combobox', { name: 'Qualidade' }))
      expect(await screen.findByRole('listbox')).toBeDefined()

      await user.keyboard('{Escape}')
      expect(screen.queryByRole('listbox')).toBeNull()
      expect(screen.getByRole('dialog')).toBeDefined()

      await user.keyboard('{Escape}')
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })
})
