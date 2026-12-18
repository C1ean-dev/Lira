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

const {
  mockAccountSyncState,
  mockSyncAccountNow,
  mockSignInWithPassword,
  mockCreateNewDeviceSave,
  mockSelectExistingDeviceSave,
  mockRenameActiveDeviceSave,
  mockDeleteDeviceSave,
  mockRefreshDeviceSaves,
  mockMfaList,
  mockMfaEnroll,
  mockMfaVerify,
  mockMfaUnenroll,
  mockMfaPolicy,
} = vi.hoisted(() => ({
  mockAccountSyncState: {
    email: null as string | null,
    status: 'signed-out' as string,
    lastSync: undefined as number | undefined,
    recoveringPassword: false,
    activeDeviceSave: null as any,
    availableDeviceSaves: [] as any[],
    loadingDeviceSaves: false,
    pendingMfa: null as { email: string; factors: { id: string; name: string }[] } | null,
  },
  mockSyncAccountNow: vi.fn(async () => {}),
  mockSignInWithPassword: vi.fn(async () => ({ data: {}, error: null as unknown })),
  mockCreateNewDeviceSave: vi.fn(async () => {}),
  mockSelectExistingDeviceSave: vi.fn(async () => {}),
  mockRenameActiveDeviceSave: vi.fn(async () => {}),
  mockDeleteDeviceSave: vi.fn(async () => true),
  mockRefreshDeviceSaves: vi.fn(async () => {}),
  mockMfaList: vi.fn(async () => ({ data: { all: [] as any[], totp: [] as any[] }, error: null as unknown })),
  mockMfaEnroll: vi.fn(async () => ({ data: { id: 'factor1', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg></svg>', secret: 'TESTSECRET' } }, error: null as unknown })),
  mockMfaVerify: vi.fn(async () => ({ error: null as unknown })),
  mockMfaUnenroll: vi.fn(async () => ({ error: null as unknown })),
  mockMfaPolicy: vi.fn(async () => ({ data: true, error: null as unknown })),
}))

vi.mock('../../services/accountSync', () => ({
  accountSyncAvailable: true,
  getAccountClient: () => ({
    rpc: mockMfaPolicy,
    auth: {
      signUp: vi.fn(),
      signInWithPassword: mockSignInWithPassword,
      resetPasswordForEmail: vi.fn(),
      updateUser: vi.fn(),
      verifyOtp: vi.fn(),
      signOut: vi.fn(),
      refreshSession: vi.fn(async () => ({})),
      mfa: { listFactors: mockMfaList, enroll: mockMfaEnroll, challengeAndVerify: mockMfaVerify, unenroll: mockMfaUnenroll },
    },
  }),
  syncAccountNow: mockSyncAccountNow,
  createNewDeviceSave: mockCreateNewDeviceSave,
  selectExistingDeviceSave: mockSelectExistingDeviceSave,
  renameActiveDeviceSave: mockRenameActiveDeviceSave,
  deleteDeviceSave: mockDeleteDeviceSave,
  refreshDeviceSaves: mockRefreshDeviceSaves,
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
    mockAccountSyncState.email = null
    mockAccountSyncState.status = 'signed-out'
    mockAccountSyncState.lastSync = undefined
    mockAccountSyncState.recoveringPassword = false
    mockAccountSyncState.activeDeviceSave = null
    mockAccountSyncState.availableDeviceSaves = []
    mockAccountSyncState.loadingDeviceSaves = false
    mockAccountSyncState.pendingMfa = null
    mockMfaList.mockClear()
    mockMfaEnroll.mockClear()
    mockMfaVerify.mockClear()
    mockMfaUnenroll.mockClear()
    mockMfaPolicy.mockClear()
    mockCreateNewDeviceSave.mockClear()
    mockSelectExistingDeviceSave.mockClear()
    mockRenameActiveDeviceSave.mockClear()
    mockDeleteDeviceSave.mockClear()
    mockRefreshDeviceSaves.mockClear()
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

    expect(screen.queryByRole('button', { name: 'Ativar 2FA' })).toBeNull()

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

  it('prompts the user to create a new device save or continue an existing save on new device sign-in', async () => {
    const user = userEvent.setup()
    mockAccountSyncState.email = 'erick@example.com'
    mockAccountSyncState.status = 'choose-device-save'
    mockAccountSyncState.availableDeviceSaves = [
      { id: 'save-pc', name: 'PC de Casa', platform: 'windows', createdAt: 1000, updatedAt: 2000 },
      { id: 'save-cell', name: 'Celular', platform: 'android', createdAt: 1500, updatedAt: 2500 },
    ]

    useMediaStore.setState({ isSettingsModalOpen: true })
    render(<AudioSettingsModal />)

    expect(screen.getByLabelText('Ação pendente na conta')).toBeTruthy()
    await user.click(screen.getByRole('tab', { name: /Conta/i }))

    expect(screen.getByText('Escolha o save deste dispositivo')).toBeTruthy()
    expect(screen.getByText('PC de Casa')).toBeTruthy()
    expect(screen.getByText('Celular')).toBeTruthy()

    const nameInput = screen.getByLabelText('Criar um save novo para este dispositivo') as HTMLInputElement
    await user.clear(nameInput)
    await user.type(nameInput, 'Notebook Trabalho')
    await user.click(screen.getByRole('button', { name: 'Criar novo save' }))
    expect(mockCreateNewDeviceSave).toHaveBeenCalledWith('Notebook Trabalho')

    const continueButtons = screen.getAllByRole('button', { name: 'Continuar com este save' })
    await user.click(continueButtons[0])
    expect(mockSelectExistingDeviceSave).toHaveBeenCalledWith('save-pc', undefined)
  })

  it('lets signed-in users rename, switch, and delete inactive device saves in AccountSettingsTab', async () => {
    const user = userEvent.setup()
    mockAccountSyncState.email = 'erick@example.com'
    mockAccountSyncState.status = 'synced'
    mockAccountSyncState.lastSync = 5000
    mockAccountSyncState.activeDeviceSave = {
      id: 'save-pc',
      name: 'PC de Casa',
      platform: 'windows',
      createdAt: 1000,
      updatedAt: 2000,
    }
    mockAccountSyncState.availableDeviceSaves = [
      mockAccountSyncState.activeDeviceSave,
      { id: 'save-note', name: 'Notebook', platform: 'linux', createdAt: 1500, updatedAt: 3000 },
    ]

    render(<AccountSettingsTab />)

    expect(screen.getByText('PC de Casa')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Renomear' }))
    const renameInput = screen.getByLabelText('Novo nome do save do dispositivo')
    await user.clear(renameInput)
    await user.type(renameInput, 'PC Principal')
    await user.click(screen.getByRole('button', { name: 'Confirmar nome' }))
    expect(mockRenameActiveDeviceSave).toHaveBeenCalledWith('PC Principal')

    await user.click(screen.getByRole('button', { name: /Trocar save/i }))
    expect(mockRefreshDeviceSaves).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Este dispositivo')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Usar neste dispositivo' }))
    expect(mockSelectExistingDeviceSave).toHaveBeenCalledWith('save-note', undefined)

    await user.click(screen.getByRole('button', { name: 'Trocar save (2)' }))
    await user.click(screen.getByRole('button', { name: 'Excluir save Notebook' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar exclusão' }))
    expect(mockDeleteDeviceSave).toHaveBeenCalledWith('save-note')
  })

  it('offers optional 2FA after login and confirms enrollment and removal with a code', async () => {
    const user = userEvent.setup()
    mockAccountSyncState.email = 'erick@example.com'
    mockAccountSyncState.status = 'synced'
    render(<AccountSettingsTab />)
    await screen.findByText('Desativado · Opcional')
    await user.click(screen.getByRole('button', { name: 'Ativar 2FA' }))
    expect(await screen.findByAltText('QR Code para configurar o 2FA')).toBeTruthy()
    expect(mockMfaPolicy).toHaveBeenCalledWith('lira_account_mfa_allowed')
    expect(mockMfaEnroll).toHaveBeenCalledWith({ factorType: 'totp', issuer: 'Lira', friendlyName: 'Lira' })
    await user.type(screen.getByLabelText('Código do autenticador'), '123456')
    await user.click(screen.getByRole('button', { name: 'Confirmar ativação' }))
    await screen.findByText('Ativado')
    expect(mockMfaVerify).toHaveBeenCalledWith({ factorId: 'factor1', code: '123456' })
    expect(screen.queryByText('TESTSECRET')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Desativar 2FA' }))
    await user.type(screen.getByLabelText('Código do autenticador'), '654321')
    await user.click(screen.getByRole('button', { name: 'Confirmar desativação' }))
    await screen.findByText('Desativado · Opcional')
    expect(mockMfaVerify).toHaveBeenLastCalledWith({ factorId: 'factor1', code: '654321' })
    expect(mockMfaUnenroll).toHaveBeenCalledWith({ factorId: 'factor1' })
  })

  it('blocks enrollment if the server does not have the MFA policy', async () => {
    const user = userEvent.setup()
    mockAccountSyncState.email = 'erick@example.com'
    mockAccountSyncState.status = 'synced'
    mockMfaPolicy.mockResolvedValueOnce({ data: false, error: { code: 'PGRST202' } })
    render(<AccountSettingsTab />)
    await screen.findByText('Desativado · Opcional')
    await user.click(screen.getByRole('button', { name: 'Ativar 2FA' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(mockMfaEnroll).not.toHaveBeenCalled()
  })

  it('cancels an unverified setup without turning 2FA on', async () => {
    const user = userEvent.setup()
    mockAccountSyncState.email = 'erick@example.com'
    mockAccountSyncState.status = 'synced'
    render(<AccountSettingsTab />)
    await screen.findByText('Desativado · Opcional')
    await user.click(screen.getByRole('button', { name: 'Ativar 2FA' }))
    await screen.findByAltText('QR Code para configurar o 2FA')
    await user.click(screen.getByRole('button', { name: 'Cancelar', exact: true }))
    await screen.findByRole('button', { name: 'Ativar 2FA' })
    expect(mockMfaUnenroll).toHaveBeenCalledWith({ factorId: 'factor1' })
    expect(mockMfaVerify).not.toHaveBeenCalled()
    expect(screen.queryByText('TESTSECRET')).toBeNull()
  })

  it('does not expose account controls or password recovery while a factor is pending', async () => {
    const user = userEvent.setup()
    mockAccountSyncState.status = 'verify-mfa'
    mockAccountSyncState.recoveringPassword = true
    mockAccountSyncState.pendingMfa = { email: 'erick@example.com', factors: [{ id: 'factor1', name: 'Lira' }] }
    mockMfaVerify.mockResolvedValueOnce({ error: { code: 'mfa_verification_failed' } })
    render(<AccountSettingsTab />)
    expect(screen.queryByRole('button', { name: 'Ativar 2FA' })).toBeNull()
    expect(screen.queryByLabelText('Nova senha')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sincronizar agora' })).toBeNull()
    await user.type(screen.getByLabelText('Código do autenticador'), '123456')
    await user.click(screen.getByRole('button', { name: 'Confirmar código' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Código inválido')
    expect(mockMfaVerify).toHaveBeenCalledWith({ factorId: 'factor1', code: '123456' })
  })
})
