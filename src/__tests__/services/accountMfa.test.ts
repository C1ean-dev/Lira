// @vitest-environment jsdom
import type { Session } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { configureAccountSyncForTests, getAccountOwnerId, syncAccountNow, useAccountSync } from '../../services/accountSync'

const owner = '11111111-1111-4111-8111-111111111111'
const factor = { id: 'factor-id', factor_type: 'totp', status: 'verified', friendly_name: 'Lira' }

function session(aal: string, factors: unknown[] = []): Session {
  return {
    access_token: `header.${btoa(JSON.stringify({ aal }))}.signature`,
    user: { id: owner, email: 'ana@example.com', factors },
  } as Session
}

describe('optional account MFA session gate', () => {
  afterEach(() => configureAccountSyncForTests({ reset: true }))

  it('accepts password-only accounts and ignores unconfirmed enrollment', () => {
    configureAccountSyncForTests({ session: session('aal1', [{ ...factor, status: 'unverified' }]) })
    expect(getAccountOwnerId()).toBe(owner)
    expect(useAccountSync.getState().email).toBe('ana@example.com')
    expect(useAccountSync.getState().pendingMfa).toBeNull()
  })

  it('withholds ownership and sync until an opted-in account has aal2, including restored sessions', async () => {
    const factory = vi.fn(() => { throw new Error('must not sync') })
    configureAccountSyncForTests({ reset: true, repositoryFactory: factory, session: session('aal1', [factor]) })
    expect(getAccountOwnerId()).toBeNull()
    expect(useAccountSync.getState()).toMatchObject({ email: null, status: 'verify-mfa', pendingMfa: { email: 'ana@example.com', factors: [{ id: 'factor-id', name: 'Lira' }] } })
    await syncAccountNow()
    expect(factory).not.toHaveBeenCalled()
    configureAccountSyncForTests({ session: session('aal2', [factor]) })
    expect(getAccountOwnerId()).toBe(owner)
    expect(useAccountSync.getState().pendingMfa).toBeNull()
    configureAccountSyncForTests({ session: null })
    expect(getAccountOwnerId()).toBeNull()
    expect(useAccountSync.getState().status).toBe('signed-out')
  })

  it('withdraws an already active owner if a later session needs MFA', () => {
    configureAccountSyncForTests({ session: session('aal1') })
    expect(getAccountOwnerId()).toBe(owner)
    configureAccountSyncForTests({ session: session('aal1', [factor]) })
    expect(getAccountOwnerId()).toBeNull()
    expect(useAccountSync.getState().status).toBe('verify-mfa')
  })
})
