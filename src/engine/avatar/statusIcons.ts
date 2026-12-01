const FILE_BY_STATUS: Record<string, string> = {
  available: 'terra.png',
  focusing: 'lua_roxa.png',
  away: 'ausente.png',
  busy: 'marte.png',
}

function resolveAssetBase(base = import.meta.env.BASE_URL): string {
  return base === '/' && typeof window !== 'undefined' && window.location?.protocol === 'file:'
    ? './'
    : base
}

const imageCache = new Map<string, HTMLImageElement>()

export function getStatusIconSrc(status: string, base = import.meta.env.BASE_URL): string | null {
  const file = FILE_BY_STATUS[status]
  return file ? `${resolveAssetBase(base)}assets/status/${file}` : null
}

export function getStatusIconImage(status: string): HTMLImageElement | null {
  const src = getStatusIconSrc(status)
  if (!src || typeof Image === 'undefined') return null
  let image = imageCache.get(status)
  if (!image) {
    image = new Image()
    image.src = src
    imageCache.set(status, image)
  }
  return image.complete && image.naturalWidth > 0 ? image : null
}
