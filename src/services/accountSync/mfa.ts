import type { Session } from '@supabase/supabase-js'

export interface AccountMfaFactor {
  id: string
  name: string
}

export interface PendingAccountMfa {
  email: string
  factors: AccountMfaFactor[]
}

/** Only a server-issued aal2 session can finish login for an opted-in account.
 * The database independently enforces this claim; the client gate prevents premature sync.
 */
export function pendingAccountMfa(session: Session): PendingAccountMfa | null {
  const verified = (session.user.factors ?? []).filter(factor => factor.status === 'verified')
  if (!verified.length) return null
  try {
    const payload = session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    if (JSON.parse(atob(payload)).aal === 'aal2') return null
  } catch {
    // A missing or malformed claim is never treated as second-factor verification.
  }
  return {
    email: session.user.email ?? '',
    factors: verified.filter(factor => factor.factor_type === 'totp').map(factor => ({
      id: factor.id,
      name: factor.friendly_name || 'Aplicativo autenticador',
    })),
  }
}

export function normalizeMfaCode(input: string): string {
  return input.replace(/\D/g, '').slice(0, 6)
}

export function mfaErrorMessage(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
  const status = error && typeof error === 'object' && 'status' in error ? error.status : undefined
  if (status === 429 || code === 'over_request_rate_limit') return 'Muitas tentativas. Aguarde um pouco e tente novamente.'
  if (code === 'mfa_verification_failed' || code === 'mfa_challenge_expired' || code === 'otp_expired') {
    return 'Código inválido ou expirado. Confira o aplicativo autenticador e tente novamente.'
  }
  if (status === 404 || status === 503 || code === 'PGRST202' || code === 'mfa_totp_enroll_disabled') {
    return 'O 2FA ainda não está disponível no servidor. Tente novamente mais tarde.'
  }
  return 'Não foi possível concluir a verificação. Confira o código e a conexão e tente novamente.'
}
