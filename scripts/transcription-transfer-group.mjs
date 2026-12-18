// The caller measures HTTPS requests; classify only the exact CDN hostname.
export function transcriptionTransferGroup(url) {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.hostname === 'cdn.jsdelivr.net' ? 'dependencies' : 'model'
  } catch {
    return 'model'
  }
}
