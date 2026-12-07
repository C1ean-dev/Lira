import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { accountSyncAvailable, getAccountClient, syncAccountNow, useAccountSync } from '../../services/accountSync'
import { useGameStore } from '../../store/useGameStore'
import { useSavedSpacesStore } from '../../store/useSavedSpacesStore'
import { useProfileModalStore } from '../../store/useProfileModalStore'
import { useDigibotState } from '../../hooks/useDigibotState'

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
const field = 'w-full rounded-md border border-lira-rule bg-lira-surface px-3 py-2 text-sm text-lira-ink'
const link = 'text-sm text-lira-accent underline underline-offset-4'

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
  const { email: account, status, lastSync, recoveringPassword } = useAccountSync()
  const [formMode, setMode] = useState<Mode>('sign-in')
  const mode = recoveringPassword ? 'new-password' : formMode
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [token, setToken] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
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
      changeMode('sign-in')
    } catch (error) {
      setError(authError(error))
    } finally {
      setBusy(false)
    }
  }

  const statusText = {
    starting: 'Verificando sessão…',
    'signed-out': '',
    pending: 'Aguardando sincronização. Atualizações em mapas abertos são aplicadas ao sair do espaço.',
    syncing: 'Sincronizando seu perfil…',
    synced: 'Seus dados estão sincronizados.',
    offline: 'Sem conexão. A sincronização será retomada ao voltar online.',
    error: 'Falha na sincronização. Seus dados locais continuam disponíveis.',
    'other-account': 'Este perfil local já está vinculado a outra conta. Entre com essa conta ou use um perfil separado do aplicativo.',
  }[status]

  return (
    <section className="space-y-4 rounded-xl border border-lira-rule bg-lira-ground p-4 text-lira-ink" aria-label="Conta e sincronização">
      <h3 className="font-display text-base font-bold">Conta e sincronização</h3>
      <p className="text-xs text-lira-muted">Crie uma conta ou entre para salvar e recuperar seu perfil, amizades, mapas salvos, Digimons, notas e preferências mesmo depois de desinstalar e apagar tudo.</p>
      {!accountSyncAvailable ? (
        <p className="text-sm text-lira-muted">A sincronização de contas está indisponível nesta versão.</p>
      ) : account && mode !== 'new-password' ? (
        <div className="space-y-3">
          <p className="break-all text-sm">{account}</p>
          <p className="text-xs text-lira-muted" role="status">{statusText}</p>
          {lastSync && <p className="text-xs text-lira-muted">Última sincronização {new Date(lastSync).toLocaleString('pt-BR')}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={busy || status === 'syncing' || status === 'other-account'} onClick={() => void syncAccountNow()}>Sincronizar agora</button>
            <button type="button" className={button} disabled={busy} onClick={() => void signOut()}>Sair da conta</button>
          </div>
        </div>
      ) : status === 'starting' ? (
        <p className="text-xs text-lira-muted" role="status">{statusText}</p>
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
      <div className="space-y-2 rounded-lg border border-dashed border-lira-rule/70 bg-lira-surface/60 p-3">
        <p className="text-xs font-bold text-lira-ink">Dados incluídos na sincronização</p>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
          <div><dt className="text-lira-muted">Perfil</dt><dd className="font-bold text-lira-ink truncate">{playerName || 'Player'}</dd></div>
          <div><dt className="text-lira-muted">Amigos</dt><dd className="font-bold text-lira-ink">{friendsCount}</dd></div>
          <div><dt className="text-lira-muted">Mapas salvos</dt><dd className="font-bold text-lira-ink">{savedSpacesCount}</dd></div>
          <div><dt className="text-lira-muted">Digimons</dt><dd className="font-bold text-lira-ink">{digimonsCount}</dd></div>
          <div><dt className="text-lira-muted">Notas privadas</dt><dd className="font-bold text-lira-ink">{notesCount}</dd></div>
        </dl>
      </div>
    </section>
  )
}
