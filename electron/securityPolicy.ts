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
