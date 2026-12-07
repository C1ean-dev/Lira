export const DEFAULT_ACCOUNT_SYNC_URL = 'https://p01--lira--tj9yvq5j5cgs.code.run/account'
export const PROXY_ACCOUNT_KEY = 'sb_publishable_lira_proxy'

export interface AccountSyncEnv {
  VITE_ACCOUNT_SYNC_URL?: string
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

export interface AccountSyncConfig {
  url: string
  key: string
  mode: 'proxy' | 'direct'
}

function parseEndpointUrl(raw: string | undefined, keepPath: boolean): string | undefined {
  const trimmed = raw?.trim()
  if (!trimmed) return undefined
  try {
    const url = new URL(trimmed)
    if (url.username || url.password) return undefined
    const isLocalHttp = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)
    if (url.protocol !== 'https:' && !isLocalHttp) return undefined
    if (!keepPath) return url.origin
    const path = url.pathname.replace(/\/+$/, '')
    return `${url.origin}${path}`
  } catch {
    return undefined
  }
}

export function resolveAccountSyncConfig(env: AccountSyncEnv): AccountSyncConfig | undefined {
  const directKey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (directKey?.startsWith('sb_publishable_')) {
    const directUrl = parseEndpointUrl(env.VITE_SUPABASE_URL, false)
    if (directUrl) return { url: directUrl, key: directKey, mode: 'direct' }
  }

  const rawProxy = env.VITE_ACCOUNT_SYNC_URL?.trim()
  if (rawProxy && /^(off|disabled|false)$/i.test(rawProxy)) return undefined

  const proxyUrl = parseEndpointUrl(rawProxy || DEFAULT_ACCOUNT_SYNC_URL, true)
  if (!proxyUrl) return undefined
  return { url: proxyUrl, key: PROXY_ACCOUNT_KEY, mode: 'proxy' }
}
