import type { ChatAttachment } from '../types/chat'

export function formatChatFileSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${bytes / 1024 ** 3} GB`
}

export function isImageAttachment(att?: { type?: string; name?: string } | null): boolean {
  if (!att) return false
  if (att.type && att.type.startsWith('image/')) return true
  const ext = att.name?.toLowerCase().split('.').pop() || ''
  return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(ext)
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',')
  const header = parts[0]
  const base64 = parts[1] || ''
  const mime = header.match(/:(.*?);/)?.[1] || 'image/png'
  const binary = atob(base64)
  const array = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    array[i] = binary.charCodeAt(i)
  }
  return new Blob([array], { type: mime })
}

export async function dataUrlToPngBlob(dataUrl: string): Promise<Blob> {
  const blob = dataUrlToBlob(dataUrl)
  if (blob.type === 'image/png') {
    return blob
  }
  if (typeof document !== 'undefined' && typeof Image !== 'undefined') {
    try {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new Error('Failed to load image'))
        img.src = dataUrl
      })
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth || img.width
      canvas.height = img.naturalHeight || img.height
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.drawImage(img, 0, 0)
        const pngBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png')
        )
        if (pngBlob) return pngBlob
      }
    } catch {}
  }
  return blob
}

export function sanitizeDownloadFilename(name?: string, mimeType?: string): string {
  const cleaned = (name || 'arquivo')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
  const base = cleaned || 'arquivo'
  if (/\.[a-z0-9]{2,5}$/i.test(base)) return base
  if (mimeType && mimeType.startsWith('image/')) {
    const ext = mimeType.slice('image/'.length).split('+')[0].toLowerCase()
    const safeExt = ext === 'jpeg' ? 'jpg' : ext || 'png'
    return `${base}.${safeExt}`
  }
  return base
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

export async function resolveImageToDataUrl(url: string): Promise<string | null> {
  if (!url) return null
  if (url.startsWith('data:')) return url
  if (!/^https?:\/\//i.test(url) || typeof fetch !== 'function') return null
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    const contentType = response.headers?.get?.('content-type')?.split(';')[0]?.trim() || 'image/png'
    const buffer = await response.arrayBuffer()
    return `data:${contentType};base64,${uint8ToBase64(new Uint8Array(buffer))}`
  } catch {
    return null
  }
}

function triggerAnchorDownload(href: string, filename: string): void {
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export async function downloadAttachmentFile(att: {
  name?: string
  type?: string
  dataUrl: string
}): Promise<boolean> {
  if (!att?.dataUrl || typeof document === 'undefined') return false
  const filename = sanitizeDownloadFilename(att.name, att.type)

  if (att.dataUrl.startsWith('data:') || att.dataUrl.startsWith('blob:')) {
    try {
      triggerAnchorDownload(att.dataUrl, filename)
      return true
    } catch {
      return false
    }
  }

  if (/^https?:\/\//i.test(att.dataUrl)) {
    try {
      if (typeof fetch === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const response = await fetch(att.dataUrl)
        if (response.ok) {
          const blob = await response.blob()
          const resolvedName = sanitizeDownloadFilename(att.name, blob.type || att.type)
          const objectUrl = URL.createObjectURL(blob)
          try {
            triggerAnchorDownload(objectUrl, resolvedName)
            return true
          } finally {
            setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000)
          }
        }
      }
    } catch {
      // Fallback below opens externally without navigating the main app window
    }
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      window.open(att.dataUrl, '_blank', 'noopener,noreferrer')
      return true
    }
  }

  return false
}

export async function copyChatMessage(msg: {
  content?: string
  attachment?: ChatAttachment | null
  fileOffer?: { name: string }
}): Promise<boolean> {
  const hasImage = Boolean(msg.attachment && isImageAttachment(msg.attachment) && msg.attachment.dataUrl)

  if (hasImage && msg.attachment?.dataUrl) {
    const resolvedDataUrl = await resolveImageToDataUrl(msg.attachment.dataUrl)
    if (resolvedDataUrl) {
      const electronAPI = typeof window !== 'undefined' ? (window as any).electronAPI : null
      if (electronAPI && typeof electronAPI.copyImage === 'function') {
        try {
          const ok = await electronAPI.copyImage(resolvedDataUrl, msg.content || undefined)
          if (ok) return true
        } catch {}
      }

      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === 'function' &&
        typeof (window as any).ClipboardItem !== 'undefined'
      ) {
        try {
          const pngBlob = await dataUrlToPngBlob(resolvedDataUrl)
          const ClipboardItemClass = (window as any).ClipboardItem
          const itemRecord: Record<string, Blob> = {
            'image/png': pngBlob,
          }
          if (msg.content) {
            itemRecord['text/plain'] = new Blob([msg.content], { type: 'text/plain' })
          }
          await navigator.clipboard.write([new ClipboardItemClass(itemRecord)])
          return true
        } catch {
          // Some browsers fail if text/plain is included alongside image/png; retry with image only
          try {
            const pngBlob = await dataUrlToPngBlob(resolvedDataUrl)
            const ClipboardItemClass = (window as any).ClipboardItem
            await navigator.clipboard.write([new ClipboardItemClass({ 'image/png': pngBlob })])
            return true
          } catch {}
        }
      }
    }
  }

  // Text fallback or non-image message
  const textContent = msg.content || msg.attachment?.name || msg.fileOffer?.name || ''
  return copyTextToClipboard(textContent)
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {}
  }
  return false
}

export function getSelectedTextWithin(
  container: Node | null | undefined,
  selection: Selection | null = typeof window !== 'undefined' ? window.getSelection() : null
): string {
  if (!container || !selection || selection.isCollapsed || selection.rangeCount === 0) {
    return ''
  }
  const text = selection.toString()
  if (!text.trim()) return ''

  if (
    (selection.anchorNode && container.contains(selection.anchorNode)) ||
    (selection.focusNode && container.contains(selection.focusNode))
  ) {
    return text
  }

  try {
    const range = selection.getRangeAt(0)
    if (range && typeof range.intersectsNode === 'function' && range.intersectsNode(container)) {
      return text
    }
  } catch {}

  return ''
}
