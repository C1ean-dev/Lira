// @vitest-environment jsdom
import React from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
})

const { mockAccountSyncState, mockSyncAccountNow, mockSignInWithPassword } = vi.hoisted(() => ({
  mockAccountSyncState: {
    email: null as string | null,
    status: 'signed-out' as const,
    lastSync: undefined as number | undefined,
    recoveringPassword: false,
  },
  mockSyncAccountNow: vi.fn(async () => {}),
  mockSignInWithPassword: vi.fn(async () => ({ data: {}, error: null as unknown })),
}))

vi.mock('../../services/accountSync', () => ({
  accountSyncAvailable: true,
  getAccountClient: () => ({
    auth: {
      signUp: vi.fn(),
      signInWithPassword: mockSignInWithPassword,
      resetPasswordForEmail: vi.fn(),
      updateUser: vi.fn(),
      verifyOtp: vi.fn(),
      signOut: vi.fn(),
    },
  }),
  syncAccountNow: mockSyncAccountNow,
  useAccountSync: () => mockAccountSyncState,
}))

vi.mock('../../media/MediaManager', () => ({
  MediaManager: {
    getInstance: () => ({
      setTestMic: vi.fn(async () => {}),
      stopAudioTestBeep: vi.fn(),
      playAudioTestBeep: vi.fn(async () => {}),
      updateNoiseSuppression: vi.fn(),
      updateCaptureProcessing: vi.fn(async () => {}),
      reprocessStream: vi.fn(async () => {}),
      updateInputVolume: vi.fn(),
      updateSensitivity: vi.fn(),
    }),
  },
}))

import { AudioSettingsModal } from '../../components/AudioSettingsModal'
import { AccountSettingsTab } from '../../components/settings/AccountSettingsTab'
import { useMediaStore } from '../../store/useMediaStore'
import { useGameStore } from '../../store/useGameStore'
import { useSavedSpacesStore } from '../../store/useSavedSpacesStore'
import { useProfileModalStore } from '../../store/useProfileModalStore'
import { createCaughtDigimon, getDigibotProfileState, getOrCreateTamer, resetDigibotProfileState, saveDigibotProfileState } from '../../services/bots/digimonStore'

describe('Settings modal Bots removal & Account sync tab', () => {
  const initialMedia = useMediaStore.getState()
  const initialGame = useGameStore.getState()
  const initialSpaces = useSavedSpacesStore.getState()
  const initialProfileModal = useProfileModalStore.getState()

  beforeEach(() => {
    localStorage.clear()
    useMediaStore.setState({ ...initialMedia, isSettingsModalOpen: false })
    useGameStore.setState({
      ...initialGame,
      localPlayer: { ...initialGame.localPlayer, id: 'u-aaaaaaaaaaaaaaaaaaaa', gameId: 'u-aaaaaaaaaaaaaaaaaaaa', name: 'Erick' },
      friends: ['friend-1', 'friend-2'],
    })
    useSavedSpacesStore.setState({
      ...initialSpaces,
      savedSpaces: [{ ...initialSpaces.savedSpaces[0], id: 'sp-1', name: 'Sala 1', roomCode: 'ABCD-1234', createdAt: 1, updatedAt: 1, mapData: {} as any }],
    })
    useProfileModalStore.setState({ ...initialProfileModal, notes: { 'friend-1': 'Nota privada' } })
    const state = getDigibotProfileState('u-aaaaaaaaaaaaaaaaaaaa')
    const tamer = getOrCreateTamer(state, 'u-aaaaaaaaaaaaaaaaaaaa', 'Erick')
    tamer.digimons = [
      createCaughtDigimon({
        speciesId: 2,
        rareData: false,
        level: 5,
        ivs: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
        ivPercent: 32.3,
      }),
    ]
    saveDigibotProfileState('u-aaaaaaaaaaaaaaaaaaaa', state)
  })

  afterEach(() => {
    cleanup()
    resetDigibotProfileState('u-aaaaaaaaaaaaaaaaaaaa')
    useMediaStore.setState(initialMedia)
    useGameStore.setState(initialGame)
    useSavedSpacesStore.setState(initialSpaces)
    useProfileModalStore.setState(initialProfileModal)
  })

  it('removes Bots & Integrações from AudioSettingsModal and shows Conta with Digimons sync summary', async () => {
    const user = userEvent.setup()
    useMediaStore.setState({ isSettingsModalOpen: true })
    render(<AudioSettingsModal />)

    expect(screen.queryByRole('tab', { name: /Bots & Integrações/i })).toBeNull()
    const accountTab = screen.getByRole('tab', { name: /Conta/i })
    expect(accountTab).toBeTruthy()

    await user.click(accountTab)

    const region = screen.getByRole('region', { name: /Conta e sincronização/i })
    expect(region.textContent).toContain('Digimons')
    expect(screen.getByText('Dados incluídos na sincronização')).toBeTruthy()
    expect(region.textContent).toContain('Erick')
    expect(region.textContent).toContain('2')
    expect(region.textContent).toContain('1')
  })

  it('provides accessible autofill attributes and password visibility toggle in AccountSettingsTab', async () => {
    const user = userEvent.setup()
    render(<AccountSettingsTab />)

    const emailInput = screen.getByLabelText('E-mail') as HTMLInputElement
    expect(emailInput.id).toBe('account-email')
    expect(emailInput.name).toBe('email')
    expect(emailInput.getAttribute('autocomplete')).toBe('username')
    expect(emailInput.getAttribute('spellcheck')).toBe('false')

    const passwordInput = screen.getByLabelText('Senha') as HTMLInputElement
    expect(passwordInput.id).toBe('account-password')
    expect(passwordInput.name).toBe('password')
    expect(passwordInput.type).toBe('password')
    expect(passwordInput.getAttribute('autocomplete')).toBe('current-password')

    const toggleBtn = screen.getByRole('button', { name: 'Mostrar senha' })
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false')

    await user.click(toggleBtn)
    expect(passwordInput.type).toBe('text')
    const hideBtn = screen.getByRole('button', { name: 'Ocultar senha' })
    expect(hideBtn.getAttribute('aria-pressed')).toBe('true')

    await user.click(hideBtn)
    expect(passwordInput.type).toBe('password')
  })

  it('shows a clear Portuguese message when the signaling proxy returns 503', async () => {
    const user = userEvent.setup()
    mockSignInWithPassword.mockResolvedValueOnce({
      data: {},
      error: { status: 503, message: 'Account sync unavailable' },
    })

    render(<AccountSettingsTab />)

    await user.type(screen.getByLabelText('E-mail'), 'ana@example.com')
    await user.type(screen.getByLabelText('Senha'), 'password123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('A sincronização de contas ainda não está configurada no servidor. Tente novamente em breve.')
  })
})
