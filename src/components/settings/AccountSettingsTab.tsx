import { useState, type FormEvent } from 'react'
import { Check, Eye, EyeOff, Globe, HardDrive, Monitor, Pencil, Plus, RefreshCw, Smartphone, Trash2, X } from 'lucide-react'
import {
  accountSyncAvailable,
  createNewDeviceSave,
  deleteDeviceSave,
  getAccountClient,
  refreshDeviceSaves,
  renameActiveDeviceSave,
  selectExistingDeviceSave,
  syncAccountNow,
  useAccountSync,
  type DeviceSaveOption,
  type DeviceSavePlatform,
} from '../../services/accountSync'
import { formatDevicePlatformLabel, getDefaultDeviceSaveName } from '../../services/accountSync/deviceSaves'
import { useGameStore } from '../../store/useGameStore'
import { useSavedSpacesStore } from '../../store/useSavedSpacesStore'
import { useProfileModalStore } from '../../store/useProfileModalStore'
import { useDigibotState } from '../../hooks/useDigibotState'
import { AccountMfaChallenge, AccountMfaSettings } from './AccountMfaSettings'

type Mode = 'sign-in' | 'sign-up' | 'confirm' | 'forgot' | 'verify-recovery' | 'new-password'

const labels: Record<Mode, string> = {
  'sign-in': 'Entrar',
  'sign-up': 'Criar conta',
  confirm: 'Confirmar e-mail',
  forgot: 'Enviar código de recuperação',
  'verify-recovery': 'Verificar código',
  'new-password': 'Salvar nova senha',
}

const button = 'rounded-md border border-lira-accent px-3 py-2 text-sm text-lira-accent hover:bg-lira-accent/10 disabled:opacity-50'
const secondaryButton = 'rounded-md border border-lira-rule bg-lira-surface px-2.5 py-1.5 text-xs text-lira-ink hover:border-lira-accent hover:text-lira-accent disabled:opacity-50'
const dangerButton = 'rounded-md border border-lira-error/50 bg-lira-error/10 px-2.5 py-1.5 text-xs text-lira-error hover:bg-lira-error/20 disabled:opacity-50'
const field = 'w-full rounded-md border border-lira-rule bg-lira-surface px-3 py-2 text-sm text-lira-ink'
const link = 'text-sm text-lira-accent underline underline-offset-4'

function PlatformIcon({ platform }: { platform: DeviceSavePlatform }) {
  if (platform === 'android' || platform === 'ios') {
    return <Smartphone className="h-4 w-4 shrink-0 text-lira-muted" aria-hidden="true" />
  }
  if (platform === 'web') {
    return <Globe className="h-4 w-4 shrink-0 text-lira-muted" aria-hidden="true" />
  }
  if (platform === 'legacy') {
    return <HardDrive className="h-4 w-4 shrink-0 text-lira-muted" aria-hidden="true" />
  }
  return <Monitor className="h-4 w-4 shrink-0 text-lira-muted" aria-hidden="true" />
}

function formatSaveUpdatedAt(save: DeviceSaveOption): string {
  if (save.isLegacy) return 'Preferências anteriores salvas nesta conta'
  if (!save.updatedAt) return formatDevicePlatformLabel(save.platform)
  return `${formatDevicePlatformLabel(save.platform)} · Atualizado em ${new Date(save.updatedAt).toLocaleString('pt-BR')}`
}

function authError(error: unknown): string {
  const status = error && typeof error === 'object' && 'status' in error ? error.status : undefined
  const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' ? error.message : ''
  if (status === 503 || /Account sync unavailable/i.test(message)) {
    return 'A sincronização de contas ainda não está configurada no servidor. Tente novamente em breve.'
  }
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
  switch (code) {
    case 'invalid_credentials': return 'Confira o e-mail e a senha e tente novamente.'
    case 'email_not_confirmed': return 'Confirme o e-mail com o código de cadastro antes de entrar.'
    case 'otp_expired': return 'O código é inválido ou expirou. Solicite um novo código.'
    case 'weak_password': return 'Escolha uma senha mais forte.'
    case 'same_password': return 'Escolha uma senha diferente da atual.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Aguarde um pouco antes de tentar novamente.'
    default: return 'Não foi possível concluir esta ação. Tente novamente.'
  }
}

export function AccountSettingsTab() {
  const syncState = useAccountSync()
  const { email: account, status, lastSync, recoveringPassword, pendingMfa } = syncState
  const activeDeviceSave = syncState.activeDeviceSave ?? null
  const availableDeviceSaves = syncState.availableDeviceSaves ?? []
  const loadingDeviceSaves = Boolean(syncState.loadingDeviceSaves)

  const [formMode, setMode] = useState<Mode>('sign-in')
  const mode = recoveringPassword ? 'new-password' : formMode
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [token, setToken] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [newSaveName, setNewSaveName] = useState(() => getDefaultDeviceSaveName())
  const [renamingSave, setRenamingSave] = useState(false)
  const [renameDraft, setRenameDraft] = useState('')
  const [showManageSaves, setShowManageSaves] = useState(false)
  const [confirmDeleteSaveId, setConfirmDeleteSaveId] = useState<string | null>(null)

  const playerName = useGameStore(s => s.localPlayer.name)
  const friendsCount = useGameStore(s => s.friends.length)
  const savedSpacesCount = useSavedSpacesStore(s => s.savedSpaces.length)
  const notesCount = useProfileModalStore(s => Object.keys(s.notes).length)
  const { tamer } = useDigibotState()
  const digimonsCount = tamer?.digimons.length ?? 0
  const needsToken = mode === 'confirm' || mode === 'verify-recovery'
  const needsPassword = mode === 'sign-in' || mode === 'sign-up' || mode === 'new-password'

  function changeMode(next: Mode) {
    setMode(next)
    setPassword('')
    setToken('')
    setShowPassword(false)
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { auth } = getAccountClient()
      const address = email.trim()
      if (mode === 'sign-up') {
        const { data, error } = await auth.signUp({ email: address, password })
        if (error) throw error
        changeMode(data.session ? 'sign-in' : 'confirm')
      } else if (mode === 'sign-in') {
        const { error } = await auth.signInWithPassword({ email: address, password })
        if (error) throw error
        setPassword('')
      } else if (mode === 'forgot') {
        const { error } = await auth.resetPasswordForEmail(address)
        if (error) throw error
        changeMode('verify-recovery')
      } else if (mode === 'new-password') {
        const { error } = await auth.updateUser({ password })
        if (error) throw error
        useAccountSync.setState({ recoveringPassword: false })
        changeMode('sign-in')
        void syncAccountNow()
      } else {
        const { error } = await auth.verifyOtp({ email: address, token: token.trim(), type: mode === 'confirm' ? 'email' : 'recovery' })
        if (error) throw error
        changeMode('sign-in')
      }
    } catch (error) {
      setError(authError(error))
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    setError('')
    try {
      const { error } = await getAccountClient().auth.signOut({ scope: 'local' })
      if (error) throw error
      setShowManageSaves(false)
      setRenamingSave(false)
      setConfirmDeleteSaveId(null)
      changeMode('sign-in')
    } catch (error) {
      setError(authError(error))
    } finally {
      setBusy(false)
    }
  }

  async function handleCreateNewSave(event?: FormEvent) {
    event?.preventDefault()
    setBusy(true)
    setError('')
    try {
      await createNewDeviceSave(newSaveName)
      setShowManageSaves(false)
      setConfirmDeleteSaveId(null)
      setNewSaveName(getDefaultDeviceSaveName())
    } catch {
      setError('Não foi possível criar um novo save para este dispositivo.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSelectExistingSave(save: DeviceSaveOption) {
    setBusy(true)
    setError('')
    try {
      await selectExistingDeviceSave(save.id, save.isLegacy ? newSaveName : undefined)
      setShowManageSaves(false)
      setConfirmDeleteSaveId(null)
    } catch {
      setError('Não foi possível carregar este save do dispositivo.')
    } finally {
      setBusy(false)
    }
  }

  async function handleRenameSave(event: FormEvent) {
    event.preventDefault()
    if (!renameDraft.trim()) return
    setBusy(true)
    setError('')
    try {
      await renameActiveDeviceSave(renameDraft)
      setRenamingSave(false)
    } catch {
      setError('Não foi possível renomear o save deste dispositivo.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteSave(saveId: string) {
    setBusy(true)
    setError('')
    try {
      const ok = await deleteDeviceSave(saveId)
      if (!ok) {
        setError('Não foi possível excluir este save agora. Tente novamente.')
      }
      setConfirmDeleteSaveId(null)
    } catch {
      setError('Não foi possível excluir este save agora. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleManageSaves() {
    const next = !showManageSaves
    setShowManageSaves(next)
    setConfirmDeleteSaveId(null)
    if (next) {
      await refreshDeviceSaves()
    }
  }

  const statusText: Record<typeof status, string> = {
    starting: 'Verificando sessão…',
    'signed-out': '',
    'verify-mfa': 'Aguardando a verificação em duas etapas.',
    'choose-device-save': 'Escolha um save para as preferências deste dispositivo antes de concluir a sincronização.',
    pending: 'Aguardando sincronização. Atualizações em mapas abertos são aplicadas ao sair do espaço.',
    syncing: 'Sincronizando seu perfil…',
    synced: 'Seus dados estão sincronizados.',
    offline: 'Sem conexão. A sincronização será retomada ao voltar online.',
    error: 'Falha na sincronização. Seus dados locais continuam disponíveis.',
    'other-account': 'Este perfil local já está vinculado a outra conta. Entre com essa conta ou use um perfil separado do aplicativo.',
  }

  const otherDeviceSaves = availableDeviceSaves.filter(save => save.id !== activeDeviceSave?.id)

  return (
    <section className="space-y-4 rounded-xl border border-lira-rule bg-lira-ground p-4 text-lira-ink" aria-label="Conta e sincronização">
      <h3 className="font-display text-base font-bold">Conta e sincronização</h3>
      <p className="text-xs text-lira-muted">
        Crie uma conta ou entre para sincronizar seu perfil, amizades, mapas salvos, Digimons e notas em todos os dispositivos, mantendo um save separado de preferências para cada dispositivo apenas nesta conta.
      </p>

      {!accountSyncAvailable ? (
        <p className="text-sm text-lira-muted">A sincronização de contas está indisponível nesta versão.</p>
      ) : status === 'verify-mfa' && pendingMfa ? (
        <AccountMfaChallenge pending={pendingMfa} onCancel={() => void signOut()} disabled={busy} />
      ) : account && mode !== 'new-password' ? (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="break-all text-sm font-semibold">{account}</p>
            <p className="text-xs text-lira-muted" role="status">{statusText[status]}</p>
            {lastSync && status !== 'choose-device-save' && (
              <p className="text-xs text-lira-muted">Última sincronização {new Date(lastSync).toLocaleString('pt-BR')}</p>
            )}
          </div>

          <AccountMfaSettings key={account} disabled={busy} />

          {status === 'choose-device-save' ? (
            <div
              className="space-y-4 rounded-lg border border-lira-accent/50 bg-lira-surface/80 p-3.5"
              aria-label="Escolha o save deste dispositivo"
            >
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-lira-ink">Escolha o save deste dispositivo</h4>
                <p className="text-xs text-lira-muted">
                  Seu perfil, amigos, mapas salvos, Digimons e notas continuam compartilhados na conta. Escolha se este dispositivo deve ter um save próprio de preferências ou continuar usando um save existente.
                </p>
              </div>

              <form onSubmit={handleCreateNewSave} className="space-y-2 rounded-md border border-lira-rule bg-lira-ground/70 p-3">
                <label htmlFor="new-device-save-name" className="block text-xs font-semibold text-lira-ink">
                  Criar um save novo para este dispositivo
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="new-device-save-name"
                    name="deviceSaveName"
                    type="text"
                    maxLength={64}
                    placeholder="Ex: PC de Casa, Notebook, Celular"
                    value={newSaveName}
                    onChange={event => setNewSaveName(event.target.value)}
                    disabled={busy}
                    className={field}
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className={`${button} inline-flex shrink-0 items-center justify-center gap-1.5`}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Criar novo save</span>
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-lira-ink">
                    Ou continuar usando um save já salvo nesta conta
                  </p>
                  <button
                    type="button"
                    disabled={busy || loadingDeviceSaves}
                    onClick={() => void refreshDeviceSaves()}
                    className={`${secondaryButton} inline-flex items-center gap-1`}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingDeviceSaves ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>Atualizar</span>
                  </button>
                </div>

                <ul className="space-y-2">
                  {availableDeviceSaves.map(save => (
                    <li
                      key={save.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-lira-rule bg-lira-ground/80 p-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <PlatformIcon platform={save.platform} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-lira-ink">{save.name}</p>
                          <p className="text-[11px] text-lira-muted">{formatSaveUpdatedAt(save)}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSelectExistingSave(save)}
                        className={secondaryButton}
                      >
                        Continuar com este save
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" className={button} disabled={busy} onClick={() => void signOut()}>
                  Sair da conta
                </button>
              </div>
            </div>
          ) : (
            <>
              {activeDeviceSave && status !== 'other-account' && (
                <div className="space-y-3 rounded-lg border border-lira-rule bg-lira-surface/70 p-3" aria-label="Save deste dispositivo">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <PlatformIcon platform={activeDeviceSave.platform} />
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wide text-lira-muted">Save deste dispositivo</p>
                        {renamingSave ? (
                          <form onSubmit={handleRenameSave} className="mt-1 flex items-center gap-1.5">
                            <input
                              type="text"
                              aria-label="Novo nome do save do dispositivo"
                              maxLength={64}
                              value={renameDraft}
                              onChange={event => setRenameDraft(event.target.value)}
                              disabled={busy}
                              className="rounded-md border border-lira-rule bg-lira-ground px-2 py-1 text-xs text-lira-ink"
                              autoFocus
                            />
                            <button
                              type="submit"
                              aria-label="Confirmar nome"
                              disabled={busy || !renameDraft.trim()}
                              className={secondaryButton}
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label="Cancelar renomeação"
                              disabled={busy}
                              onClick={() => setRenamingSave(false)}
                              className={secondaryButton}
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </form>
                        ) : (
                          <p className="truncate text-sm font-bold text-lira-ink">
                            {activeDeviceSave.name}{' '}
                            <span className="font-normal text-xs text-lira-muted">
                              ({formatDevicePlatformLabel(activeDeviceSave.platform)})
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    {!renamingSave && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setRenameDraft(activeDeviceSave.name)
                            setRenamingSave(true)
                          }}
                          className={`${secondaryButton} inline-flex items-center gap-1`}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Renomear</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleManageSaves()}
                          className={secondaryButton}
                        >
                          {showManageSaves ? 'Ocultar saves' : `Trocar save${otherDeviceSaves.length > 0 ? ` (${availableDeviceSaves.length})` : ''}`}
                        </button>
                      </div>
                    )}
                  </div>

                  {showManageSaves && (
                    <div className="space-y-3 border-t border-dashed border-lira-rule/70 pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-lira-ink">Saves de dispositivos desta conta</p>
                        <button
                          type="button"
                          disabled={busy || loadingDeviceSaves}
                          onClick={() => void refreshDeviceSaves()}
                          className={`${secondaryButton} inline-flex items-center gap-1`}
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${loadingDeviceSaves ? 'animate-spin' : ''}`} aria-hidden="true" />
                          <span>Atualizar</span>
                        </button>
                      </div>

                      <ul className="space-y-2">
                        {availableDeviceSaves.map(save => {
                          const isCurrent = save.id === activeDeviceSave.id
                          const isConfirmingDelete = confirmDeleteSaveId === save.id
                          return (
                            <li
                              key={save.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-lira-rule bg-lira-ground/80 p-2.5"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <PlatformIcon platform={save.platform} />
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-lira-ink">
                                    {save.name}
                                    {isCurrent && (
                                      <span className="ml-2 rounded bg-lira-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-lira-accent">
                                        Este dispositivo
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] text-lira-muted">{formatSaveUpdatedAt(save)}</p>
                                </div>
                              </div>

                              {!isCurrent && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {isConfirmingDelete ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void handleDeleteSave(save.id)}
                                        className={dangerButton}
                                      >
                                        Confirmar exclusão
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => setConfirmDeleteSaveId(null)}
                                        className={secondaryButton}
                                      >
                                        Cancelar
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void handleSelectExistingSave(save)}
                                        className={secondaryButton}
                                      >
                                        Usar neste dispositivo
                                      </button>
                                      {!save.isLegacy && (
                                        <button
                                          type="button"
                                          aria-label={`Excluir save ${save.name}`}
                                          disabled={busy}
                                          onClick={() => setConfirmDeleteSaveId(save.id)}
                                          className={dangerButton}
                                        >
                                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              )}
                            </li>
                          )
                        })}
                      </ul>

                      <form onSubmit={handleCreateNewSave} className="space-y-1.5 rounded-md border border-dashed border-lira-rule bg-lira-ground/60 p-2.5">
                        <label htmlFor="create-extra-device-save-name" className="block text-xs font-semibold text-lira-ink">
                          Criar novo save separado para este dispositivo
                        </label>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            id="create-extra-device-save-name"
                            type="text"
                            maxLength={64}
                            value={newSaveName}
                            onChange={event => setNewSaveName(event.target.value)}
                            disabled={busy}
                            className={field}
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className={`${secondaryButton} inline-flex shrink-0 items-center justify-center gap-1`}
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Criar novo save</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={button}
                  disabled={busy || status === 'syncing' || status === 'other-account'}
                  onClick={() => void syncAccountNow()}
                >
                  Sincronizar agora
                </button>
                <button type="button" className={button} disabled={busy} onClick={() => void signOut()}>
                  Sair da conta
                </button>
              </div>
            </>
          )}
        </div>
      ) : status === 'starting' ? (
        <p className="text-xs text-lira-muted" role="status">{statusText[status]}</p>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          {mode === 'sign-in' || mode === 'sign-up' ? (
            <p className="text-xs text-lira-muted">Ao entrar, este perfil local será vinculado à sua conta.</p>
          ) : needsToken ? (
            <p className="text-xs text-lira-muted">Digite o código enviado por e-mail.</p>
          ) : null}
          {mode !== 'new-password' && (
            <div className="space-y-1">
              <label htmlFor="account-email" className="block text-xs">E-mail</label>
              <input
                id="account-email"
                name="email"
                className={field}
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint={needsPassword || needsToken ? 'next' : 'done'}
                required
                value={email}
                onChange={event => setEmail(event.target.value)}
              />
            </div>
          )}
          {needsPassword && (
            <div className="space-y-1">
              <label htmlFor="account-password" className="block text-xs">{mode === 'new-password' ? 'Nova senha' : 'Senha'}</label>
              <div className="flex items-center gap-2">
                <input
                  id="account-password"
                  name="password"
                  className={field}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                  enterKeyHint={needsToken ? 'next' : 'done'}
                  minLength={mode === 'sign-in' ? undefined : 8}
                  required
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(prev => !prev)}
                  className="shrink-0 rounded-md border border-lira-rule bg-lira-surface p-2 text-lira-muted hover:border-lira-accent hover:text-lira-ink"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>
          )}
          {needsToken && (
            <div className="space-y-1">
              <label htmlFor="account-token" className="block text-xs">Código</label>
              <input
                id="account-token"
                name="token"
                className={field}
                inputMode="numeric"
                autoComplete="one-time-code"
                enterKeyHint="done"
                required
                value={token}
                onChange={event => setToken(event.target.value)}
              />
            </div>
          )}
          <button type="submit" disabled={busy} className={button}>{busy ? 'Aguarde…' : labels[mode]}</button>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {mode === 'sign-in' ? (
              <>
                <button type="button" className={link} disabled={busy} onClick={() => changeMode('sign-up')}>Criar conta</button>
                <button type="button" className={link} disabled={busy} onClick={() => changeMode('confirm')}>Confirmar e-mail</button>
                <button type="button" className={link} disabled={busy} onClick={() => changeMode('forgot')}>Esqueci a senha</button>
              </>
            ) : mode === 'new-password' ? (
              <button type="button" className={link} disabled={busy} onClick={() => void signOut()}>Cancelar recuperação</button>
            ) : (
              <button type="button" className={link} disabled={busy} onClick={() => changeMode('sign-in')}>Voltar para entrar</button>
            )}
          </div>
        </form>
      )}
      {error && <p className="text-sm text-lira-amber" role="alert">{error}</p>}
      <div className="space-y-2.5 rounded-lg border border-dashed border-lira-rule/70 bg-lira-surface/60 p-3">
        <p className="text-xs font-bold text-lira-ink">Dados incluídos na sincronização</p>
        <div className="space-y-1">
          <p className="text-[11px] font-semibold text-lira-muted">Compartilhados em todos os dispositivos da conta</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
            <div><dt className="text-lira-muted">Perfil</dt><dd className="font-bold text-lira-ink truncate">{playerName || 'Player'}</dd></div>
            <div><dt className="text-lira-muted">Amigos</dt><dd className="font-bold text-lira-ink">{friendsCount}</dd></div>
            <div><dt className="text-lira-muted">Mapas salvos</dt><dd className="font-bold text-lira-ink">{savedSpacesCount}</dd></div>
            <div><dt className="text-lira-muted">Digimons</dt><dd className="font-bold text-lira-ink">{digimonsCount}</dd></div>
            <div><dt className="text-lira-muted">Notas privadas</dt><dd className="font-bold text-lira-ink">{notesCount}</dd></div>
          </dl>
        </div>
        <div className="border-t border-dashed border-lira-rule/60 pt-2">
          <p className="text-[11px] font-semibold text-lira-muted">
            Separados por dispositivo{activeDeviceSave ? ` (${activeDeviceSave.name})` : ''}
          </p>
          <p className="text-xs text-lira-ink">
            Tema, modo de visualização do mapa, zoom da câmera, gráficos e preferências de áudio/transmissão.
          </p>
        </div>
      </div>
    </section>
  )
}
