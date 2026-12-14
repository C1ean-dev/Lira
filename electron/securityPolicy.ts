export function allowLlmEndpointUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 2048 || /[\\\x00-\x20\x7f]/.test(trimmed)) return null
  try {
    const url = new URL(trimmed)
    if (url.username || url.password) return null
    const host = url.hostname.toLowerCase()
    if (host === '169.254.169.254' || host === 'metadata.google.internal' || host === 'metadata.goog') {
      return null
    }
    if (url.protocol === 'https:') return url.href
    if (url.protocol === 'http:' && (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1')) {
      return url.href
    }
    return null
  } catch {
    return null
  }
}

const ALLOWED_LLM_HEADERS = new Set([
  'content-type',
  'authorization',
  'x-api-key',
  'x-goog-api-key',
  'anthropic-version',
  'http-referer',
  'x-title',
])

export function sanitizeLlmRequestHeaders(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const headers: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const lower = key.toLowerCase()
    if (!ALLOWED_LLM_HEADERS.has(lower)) continue
    if (typeof value !== 'string' || value.length > 8192 || /[\r\n\0]/.test(value)) return null
    headers[lower] = value
  }
  headers['content-type'] = 'application/json'
  return headers
}

export function externalWebUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value) || /[\\\x00-\x20\x7f]/.test(value)) return null
  try {
    const url = new URL(value)
    return url.username || url.password ? null : url.href
  } catch {
    return null
  }
}

export function isAppDocument(value: string | undefined, expected: string): boolean {
  if (!value) return false
  try {
    const url = new URL(value)
    const trusted = new URL(expected)
    url.hash = ''
    trusted.hash = ''
    return url.href === trusted.href
  } catch {
    return false
  }
}

export function externalAppLink(value: unknown): string | null {
  if (typeof value === 'string' && (
    /^spotify:(?:track|album|playlist|artist|episode|show|jam):[A-Za-z0-9_-]{1,80}$/.test(value) ||
    /^spotify:search:(?:[A-Za-z0-9_.!~*'()-]|%[a-fA-F0-9]{2}){1,1000}$/.test(value)
  )) return value
  return externalWebUrl(value)
}

function allowGitHubReleaseAssetUrl(url: URL, isRedirect: boolean, assetPattern: RegExp): boolean {
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash) return false
  if (isRedirect && ['release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(url.hostname)) {
    return url.pathname.startsWith('/github-production-release-asset')
  }
  return url.hostname === 'github.com' && !url.search && assetPattern.test(url.pathname)
}

export function allowWindowsReleaseUrl(url: URL, isRedirect: boolean): boolean {
  return allowGitHubReleaseAssetUrl(
    url,
    isRedirect,
    /^\/C1ean-dev\/Lira\/releases\/download\/v?\d+\.\d+\.\d+\/[^/]+\.exe$/i,
  )
}

export function allowIncrementalReleaseUrl(url: URL, isRedirect: boolean): boolean {
  return allowGitHubReleaseAssetUrl(
    url,
    isRedirect,
    /^\/C1ean-dev\/Lira\/releases\/download\/v?\d+\.\d+\.\d+\/(?:lira-win-x64-release\.json|lira-win-x64-incremental\.json\.gz|lira-win-x64-payload\.pack)$/,
  )
}

export type CspMode = 'production' | 'development'
export type CspTarget = 'header' | 'meta'

export interface ContentSecurityPolicyOptions {
  mode?: CspMode
  target?: CspTarget
  devServerUrl?: string
  extraConnectOrigins?: string[]
}

/** SHA-256 of the inline `onload="this.media='all'"` handler on index.html's Google Fonts link. */
export const FONT_LOADER_ONLOAD_HASH = "'sha256-MhtPZXr7+LpJUY5qtMutB+qWfQtMaPccfe7QXtCcEYc='"

const PROD_IMG_ORIGINS = [
  'https://shared.fastly.steamstatic.com',
  'https://images.igdb.com',
  'https://digi-api.com',
  'https://*.scdn.co',
  'https://*.spotifycdn.com',
  'https://*.spotifycdn.net',
  'https://assets.tcgdex.net',
  // Capas reais dos booster packs do gacha Pokémon.
  'https://pokemondungeon.com',
  // Verso real da carta Pokémon (Bulbapedia, fallback Wikimedia) no gacha.
  'https://archives.bulbagarden.net',
  'https://upload.wikimedia.org',
] as const

const PROD_CONNECT_ORIGINS = [
  'https://p01--lira--tj9yvq5j5cgs.code.run',
  'wss://p01--lira--tj9yvq5j5cgs.code.run',
  'https://0.peerjs.com',
  'wss://0.peerjs.com',
  'wss://broker.emqx.io:8084',
  'wss://broker.hivemq.com:8884',
  'https://api.github.com',
  'https://github.com',
  'https://cdn.jsdelivr.net',
  'https://huggingface.co',
  'https://*.huggingface.co',
  'https://*.hf.co',
  'https://openrouter.ai',
  'https://api.openai.com',
  'https://generativelanguage.googleapis.com',
  'https://api.anthropic.com',
  'https://api.groq.com',
  'https://digi-api.com',
  'https://api.tcgdex.net',
] as const

function toExtraConnectOrigin(rawUrl: string | undefined, mode: CspMode): string[] {
  if (!rawUrl) return []
  try {
    const parsed = new URL(rawUrl)
    if (parsed.username || parsed.password) return []
    if (parsed.protocol === 'https:' || (mode === 'development' && parsed.protocol === 'http:')) {
      return [parsed.origin]
    }
  } catch {
    // Ignore invalid URLs
  }
  return []
}

function toOriginPair(rawUrl: string | undefined): string[] {
  if (!rawUrl) return []
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:'
      return [parsed.origin, `${wsProtocol}//${parsed.host}`]
    }
    if (parsed.protocol === 'ws:' || parsed.protocol === 'wss:') {
      return [parsed.origin]
    }
  } catch {
    // Ignore non-URL values such as about:blank
  }
  return []
}

function uniqueTokens(tokens: string[]): string[] {
  return [...new Set(tokens.filter(Boolean))]
}

/** Build a restrictive Content Security Policy tailored to Lira's renderer capabilities. */
export function buildContentSecurityPolicy(options: ContentSecurityPolicyOptions = {}): string {
  const mode = options.mode ?? 'production'
  const target = options.target ?? 'header'

  const scriptSrc = mode === 'development'
    ? ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", 'blob:']
    : ["'self'", "'wasm-unsafe-eval'", 'blob:', "'unsafe-hashes'", FONT_LOADER_ONLOAD_HASH]

  const extraConnect = (options.extraConnectOrigins ?? []).flatMap((url) => toExtraConnectOrigin(url, mode))
  const devConnect = mode === 'development'
    ? [
        'http://localhost:*',
        'ws://localhost:*',
        'http://127.0.0.1:*',
        'ws://127.0.0.1:*',
        ...toOriginPair(options.devServerUrl),
      ]
    : []

  const connectSrc = uniqueTokens([
    "'self'",
    'data:',
    'blob:',
    'lira-board-font:',
    ...PROD_CONNECT_ORIGINS,
    ...extraConnect,
    ...devConnect,
  ])

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    ...(target === 'header' ? ["frame-ancestors 'none'"] : []),
    "form-action 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: lira-board-font: https://fonts.gstatic.com",
    `img-src 'self' data: blob: ${PROD_IMG_ORIGINS.join(' ')}`,
    "media-src 'self' data: blob:",
    "worker-src 'self' blob:",
    `connect-src ${connectSrc.join(' ')}`,
  ]

  return directives.join('; ')
}

export function applyContentSecurityPolicyHeaders(
  responseHeaders: Record<string, string | string[]> | undefined,
  options: Omit<ContentSecurityPolicyOptions, 'target'> = {},
): Record<string, string | string[]> {
  const nextHeaders: Record<string, string | string[]> = {}
  if (responseHeaders) {
    for (const [key, value] of Object.entries(responseHeaders)) {
      if (key.toLowerCase() !== 'content-security-policy') {
        nextHeaders[key] = value
      }
    }
  }
  nextHeaders['Content-Security-Policy'] = [buildContentSecurityPolicy({ ...options, target: 'header' })]
  return nextHeaders
}

export function injectCspMetaTag(html: string, csp: string): string {
  const escaped = csp
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  const metaTag = `<meta http-equiv="Content-Security-Policy" content="${escaped}" />`
  const cleaned = html.replace(
    /<meta\s+[^>]*http-equiv\s*=\s*(?:"Content-Security-Policy"|'Content-Security-Policy'|Content-Security-Policy)[^>]*>\s*/gi,
    '',
  )
  if (/<meta\s+[^>]*charset\b[^>]*>/i.test(cleaned)) {
    return cleaned.replace(/<meta\s+[^>]*charset\b[^>]*>/i, (match) => `${match}\n    ${metaTag}`)
  }
  if (/<head(?:\s[^>]*)?>/i.test(cleaned)) {
    return cleaned.replace(/<head(?:\s[^>]*)?>/i, (match) => `${match}\n    ${metaTag}`)
  }
  return `${metaTag}\n${cleaned}`
}
