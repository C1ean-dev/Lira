import { useState, type FormEvent } from 'react'
import { accountSyncAvailable, getAccountClient, syncAccountNow, useAccountSync } from '../../services/accountSync'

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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const needsToken = mode === 'confirm' || mode === 'verify-recovery'
  const needsPassword = mode === 'sign-in' || mode === 'sign-up' || mode === 'new-password'

  function changeMode(next: Mode) {
    setMode(next)
    setPassword('')
    setToken('')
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
      <p className="text-xs text-lira-muted">Recupere seu perfil, espaços salvos, amizades e preferências visuais depois de reinstalar o Lira.</p>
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
            <label className="block space-y-1 text-xs">E-mail
              <input className={field} type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} />
            </label>
          )}
          {needsPassword && (
            <label className="block space-y-1 text-xs">{mode === 'new-password' ? 'Nova senha' : 'Senha'}
              <input className={field} type="password" autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} minLength={mode === 'sign-in' ? undefined : 8} required value={password} onChange={event => setPassword(event.target.value)} />
            </label>
          )}
          {needsToken && (
            <label className="block space-y-1 text-xs">Código
              <input className={field} inputMode="numeric" autoComplete="one-time-code" required value={token} onChange={event => setToken(event.target.value)} />
            </label>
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
    </section>
  )
}
