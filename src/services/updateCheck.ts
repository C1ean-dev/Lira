import { isNewerVersion } from '../utils/versionUtils'
export { isNewerVersion } from '../utils/versionUtils'
export const GITHUB_REPO = 'C1ean-dev/Lira'
export const UPDATE_CACHE_URL = 'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest'
const ASSET_PREFIX = 'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/assets/'

export interface UpdateInfo {
  hasUpdate: boolean
  currentVersion: string
  latestVersion: string
  releaseName: string
  releaseNotes: string
  downloadUrl: string | null
  releaseUrl: string
  prUrl?: string | null
  checkFailed?: boolean
}

export interface UpdateCheckTimeouts {
  cacheTimeoutMs?: number
  githubTimeoutMs?: number
  verifiedGitHubAsset?: boolean
}

/** Prefer the Lira update server's cached metadata; query GitHub if it cannot confirm the latest release. */
export async function checkCachedUpdate(
  currentVersion: string,
  platform: 'windows' | 'android',
  fetcher: typeof fetch = fetch,
  timeouts: UpdateCheckTimeouts = {},
): Promise<UpdateInfo & { assetSize: number; assetDigest?: string }> {
  const fallback = { hasUpdate: false, currentVersion, latestVersion: currentVersion, releaseName: '', releaseNotes: '',
    downloadUrl: null, releaseUrl: `https://github.com/${GITHUB_REPO}/releases`, checkFailed: true, assetSize: 0 }
  const sources = [
    // The update server can need time to wake up or refresh release metadata.
    { url: UPDATE_CACHE_URL, timeout: timeouts.cacheTimeoutMs ?? 65000, cached: true },
    { url: `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, timeout: timeouts.githubTimeoutMs ?? 15000, cached: false },
  ]
  for (const source of sources) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), source.timeout)
    try {
      const response = await fetcher(source.url, {
        signal: controller.signal, cache: 'no-store', headers: { Accept: 'application/json' },
        ...(timeouts.verifiedGitHubAsset ? { redirect: 'error' } : {}),
      })
      if (!response.ok) continue
      const data = await response.json()
      if (!/^v?\d+\.\d+\.\d+$/.test(data?.tag_name || '') || !Array.isArray(data.assets) ||
          data.draft || data.prerelease || (source.cached && data.stale === true)) continue
      const extension = platform === 'android' ? '.apk' : '.exe'
      const asset = data.assets.find((item: { name?: string }) => typeof item?.name === 'string' && item.name.toLowerCase().endsWith(extension))
      const url = asset?.browser_download_url
      const officialGitHubUrl = asset
        ? `https://github.com/${GITHUB_REPO}/releases/download/${data.tag_name}/${encodeURIComponent(asset.name)}`
        : null
      const validCachedUrl = typeof url === 'string' &&
        url.startsWith(ASSET_PREFIX) && /^[1-9]\d*$/.test(url.slice(ASSET_PREFIX.length))
      const validAssetName = typeof asset?.name === 'string' &&
        /^[A-Za-z0-9._ -]+$/.test(asset.name) &&
        !asset.name.includes('..') &&
        asset.name.toLowerCase().endsWith(extension)
      let downloadUrl: string | null = null
      if (source.cached) {
        if (validCachedUrl) {
          // For privileged Windows updates, keep the official GitHub asset URL so downstream
          // signature authentication and download allowlists stay strictly bound to GitHub.
          downloadUrl = timeouts.verifiedGitHubAsset
            ? (validAssetName ? officialGitHubUrl : null)
            : url
        }
      } else if (typeof url === 'string' && url === officialGitHubUrl) {
        downloadUrl = url
      }
      const newer = isNewerVersion(data.tag_name, currentVersion)
      const assetDigest = timeouts.verifiedGitHubAsset && typeof asset?.digest === 'string'
        ? /^sha256:([a-f0-9]{64})$/i.exec(asset.digest)?.[1].toLowerCase()
        : undefined
      if (newer && (!downloadUrl || (timeouts.verifiedGitHubAsset && !assetDigest))) continue
      const notes = typeof data.body === 'string' ? data.body : ''
      return { hasUpdate: newer, currentVersion, latestVersion: data.tag_name,
        releaseName: typeof data.name === 'string' ? data.name : data.tag_name, releaseNotes: notes, downloadUrl,
        releaseUrl: `https://github.com/${GITHUB_REPO}/releases/tag/${data.tag_name}`,
        prUrl: notes.match(/https:\/\/github\.com\/(?:[^\s/]+\/[^\s/]+\/)?pull\/\d+/i)?.[0] || null,
        assetSize: Number.isSafeInteger(asset?.size) && asset.size > 0 ? asset.size : 0,
        ...(assetDigest ? { assetDigest } : {}) }
    } catch { /* Try the next source after a network, timeout or metadata failure. */ }
    finally { clearTimeout(timer) }
  }
  return fallback
}
