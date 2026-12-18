import { useEffect, useState, type FormEvent } from 'react'
import { ShieldCheck, Shield } from 'lucide-react'
import { getAccountClient } from '../../services/accountSync'
import { mfaErrorMessage, normalizeMfaCode, type AccountMfaFactor, type PendingAccountMfa } from '../../services/accountSync/mfa'

const button = 'rounded-md border border-lira-accent px-3 py-2 text-sm text-lira-accent hover:bg-lira-accent/10 disabled:opacity-50'
const secondary = 'rounded-md border border-lira-rule px-3 py-2 text-sm text-lira-muted hover:text-lira-ink disabled:opacity-50'
const danger = 'rounded-md border border-lira-error/50 px-3 py-2 text-sm text-lira-error hover:bg-lira-error/10 disabled:opacity-50'

function CodeField({ code, setCode, busy }: { code: string; setCode: (code: string) => void; busy: boolean }) {
  return (
    <label className="block space-y-1 text-xs font-semibold">
      Código do autenticador
      <input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
        required value={code} disabled={busy} onChange={event => setCode(normalizeMfaCode(event.target.value))}
        placeholder="000000" className="block w-full rounded-md border border-lira-rule bg-lira-ground px-3 py-2 text-sm tracking-widest text-lira-ink" />
    </label>
  )
}

async function verifyFactor(factorId: string, code: string) {
  const { error } = await getAccountClient().auth.mfa.challengeAndVerify({ factorId, code })
  if (error) throw error
}

export function AccountMfaChallenge({ pending, onCancel, disabled }: {
  pending: PendingAccountMfa; onCancel: () => void; disabled: boolean
}) {
  const [selected, setSelected] = useState('')
  const factorId = pending.factors.some(factor => factor.id === selected) ? selected : pending.factors[0]?.id
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!factorId || busy || code.length !== 6) return
    setBusy(true)
    setError('')
    try { await verifyFactor(factorId, code) } catch (error) {
      setError(mfaErrorMessage(error))
      setCode('')
    } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} aria-label="Verificação em duas etapas" className="space-y-3 rounded-lg border border-lira-accent/50 bg-lira-surface p-3">
      <div className="flex items-center gap-2 font-bold"><ShieldCheck className="h-5 w-5 text-lira-accent" aria-hidden="true" /> Verificação em duas etapas (2FA)</div>
      <p className="break-all text-xs text-lira-muted">{pending.email}</p>
      <p className="text-xs text-lira-muted">{factorId ? 'Digite o código do seu aplicativo autenticador para concluir o acesso à conta.' : 'Esta conta possui um fator que não é compatível com esta versão do Lira.'}</p>
      {pending.factors.length > 1 && <fieldset className="space-y-1 text-xs"><legend>Aplicativo autenticador</legend>{pending.factors.map(factor => (
        <label key={factor.id} className="flex items-center gap-2"><input type="radio" name="mfa-factor" checked={factorId === factor.id} onChange={() => setSelected(factor.id)} disabled={busy || disabled} />{factor.name}</label>
      ))}</fieldset>}
      {factorId && <CodeField code={code} setCode={setCode} busy={busy || disabled} />}
      {error && <p role="alert" className="text-xs text-lira-amber">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {factorId && <button type="submit" className={button} disabled={busy || disabled || code.length !== 6}>{busy ? 'Verificando…' : 'Confirmar código'}</button>}
        <button type="button" className={secondary} onClick={onCancel} disabled={busy || disabled}>Cancelar acesso</button>
      </div>
    </form>
  )
}

type Enrollment = { id: string; qr: string; secret: string }

export function AccountMfaSettings({ disabled }: { disabled: boolean }) {
  const [factors, setFactors] = useState<AccountMfaFactor[] | null>(null)
  const [otherFactors, setOtherFactors] = useState(false)
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [removing, setRemoving] = useState<AccountMfaFactor | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function loadFactors() {
    const { data, error } = await getAccountClient().auth.mfa.listFactors()
    if (error) throw error
    return data
  }

  function applyFactors(data: Awaited<ReturnType<typeof loadFactors>>) {
    setFactors(data.totp.map(factor => ({ id: factor.id, name: factor.friendly_name || 'Aplicativo autenticador' })))
    setOtherFactors(data.all.some(factor => factor.status === 'verified' && factor.factor_type !== 'totp'))
  }

  useEffect(() => {
    let current = true
    void loadFactors().then(data => { if (current) applyFactors(data) }).catch(error => {
      if (current) setError(mfaErrorMessage(error))
    })
    return () => { current = false }
  }, [])

  async function perform(action: () => Promise<void>) {
    if (busy || disabled) return
    setBusy(true)
    setError('')
    try { await action() } catch (error) { setError(mfaErrorMessage(error)) }
    finally { setBusy(false) }
  }

  async function startEnrollment() {
    await perform(async () => {
      const api = getAccountClient()
      // Prevent activation against a backend that hasn't installed MFA enforcement yet.
      const { data: allowed, error: policyError } = await api.rpc('lira_account_mfa_allowed')
      if (policyError) throw policyError
      if (allowed !== true) throw new Error('MFA assurance required')
      const data = await loadFactors()
      applyFactors(data)
      if (data.all.some(factor => factor.status === 'verified')) return
      // A previous unfinished setup may be left behind if the settings were closed.
      for (const factor of data.all.filter(f => f.status === 'unverified' && f.factor_type === 'totp' && f.friendly_name === 'Lira')) {
        const { error } = await api.auth.mfa.unenroll({ factorId: factor.id })
        if (error) throw error
      }
      const { data: enrolled, error } = await api.auth.mfa.enroll({ factorType: 'totp', issuer: 'Lira', friendlyName: 'Lira' })
      if (error) throw error
      // Supabase returns an SVG data URI. Encode it as an image, never inject markup.
      const prefix = 'data:image/svg+xml;utf-8,'
      const qr = enrolled.totp.qr_code.startsWith(prefix)
        ? `data:image/svg+xml,${encodeURIComponent(enrolled.totp.qr_code.slice(prefix.length))}` : ''
      setEnrollment({ id: enrolled.id, qr, secret: enrolled.totp.secret })
      setCode('')
    })
  }

  async function cancelEnrollment() {
    if (!enrollment) return
    await perform(async () => {
      const { error } = await getAccountClient().auth.mfa.unenroll({ factorId: enrollment.id })
      if (error) throw error
      setEnrollment(null)
      setCode('')
    })
  }

  async function finish(event: FormEvent) {
    event.preventDefault()
    if (code.length !== 6 || (!enrollment && !removing)) return
    await perform(async () => {
      if (enrollment) {
        await verifyFactor(enrollment.id, code)
        setFactors(previous => [...(previous ?? []), { id: enrollment.id, name: 'Lira' }])
        setEnrollment(null)
      } else if (removing) {
        await verifyFactor(removing.id, code)
        const api = getAccountClient()
        const { error } = await api.auth.mfa.unenroll({ factorId: removing.id })
        if (error) throw error
        setFactors(previous => previous?.filter(factor => factor.id !== removing.id) ?? [])
        setRemoving(null)
        await api.auth.refreshSession()
      }
      setCode('')
    })
  }

  const active = Boolean(factors?.length || otherFactors)
  return (
    <section aria-label="Segurança da conta" className="space-y-3 rounded-lg border border-lira-rule bg-lira-surface/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {active ? <ShieldCheck className="h-5 w-5 text-lira-accent" aria-hidden="true" /> : <Shield className="h-5 w-5 text-lira-muted" aria-hidden="true" />}
          <div><h4 className="text-sm font-bold">Autenticação de dois fatores (2FA)</h4><p role="status" className="text-xs text-lira-muted">{factors === null ? 'Status não verificado' : active ? 'Ativado' : 'Desativado · Opcional'}</p></div>
        </div>
        {!active && !enrollment && <button type="button" className={button} disabled={busy || disabled || factors === null} onClick={() => void startEnrollment()}>Ativar 2FA</button>}
        {factors === null && error && <button type="button" className={secondary} disabled={busy || disabled} onClick={() => void perform(async () => applyFactors(await loadFactors()))}>Atualizar status</button>}
      </div>
      {!enrollment && !removing && active && factors?.map(factor => (
        <div key={factor.id} className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>{factor.name}</span><button type="button" className={danger} disabled={busy || disabled} onClick={() => { setRemoving(factor); setCode(''); setError('') }}>Desativar 2FA</button></div>
      ))}
      {enrollment && <form onSubmit={finish} className="space-y-3 border-t border-lira-rule pt-3">
        <p className="text-xs text-lira-muted">Escaneie o QR Code no Google Authenticator, Microsoft Authenticator ou outro aplicativo compatível com TOTP.</p>
        {enrollment.qr && <img src={enrollment.qr} alt="QR Code para configurar o 2FA" className="mx-auto h-40 w-40 rounded-md bg-white p-2" />}
        <p className="text-xs text-lira-muted">Chave para configuração manual:</p>
        <code className="block select-all break-all rounded-md bg-lira-ground p-2 text-xs">{enrollment.secret}</code>
        <p className="text-xs text-lira-amber">Mantenha um backup seguro do autenticador. A recuperação por e-mail não substitui o segundo fator.</p>
        <CodeField code={code} setCode={setCode} busy={busy || disabled} />
        <div className="flex flex-wrap gap-2"><button type="submit" className={button} disabled={busy || disabled || code.length !== 6}>Confirmar ativação</button><button type="button" className={secondary} onClick={() => void cancelEnrollment()} disabled={busy || disabled}>Cancelar</button></div>
      </form>}
      {removing && <form onSubmit={finish} className="space-y-3 border-t border-lira-rule pt-3">
        <p className="text-xs text-lira-muted">Confirme com o código do autenticador para remover esta proteção da conta.</p>
        <CodeField code={code} setCode={setCode} busy={busy || disabled} />
        <div className="flex flex-wrap gap-2"><button type="submit" className={danger} disabled={busy || disabled || code.length !== 6}>Confirmar desativação</button><button type="button" className={secondary} disabled={busy || disabled} onClick={() => { setRemoving(null); setCode(''); setError('') }}>Cancelar</button></div>
      </form>}
      {error && <p role="alert" className="text-xs text-lira-amber">{error}</p>}
    </section>
  )
}
