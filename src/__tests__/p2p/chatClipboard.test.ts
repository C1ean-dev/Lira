import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  copyChatMessage,
  copyTextToClipboard,
  downloadAttachmentFile,
  getSelectedTextWithin,
  isImageAttachment,
  dataUrlToBlob,
  sanitizeDownloadFilename,
} from '../../utils/chatClipboard'
import type { ChatMessage } from '../../types/chat'

describe('chatClipboard - copyChatMessage', () => {
  const originalNavigator = globalThis.navigator
  const originalWindow = globalThis.window

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      writable: true,
      configurable: true,
    })
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      writable: true,
      configurable: true,
    })
  })

  it('correctly identifies image attachments by MIME type or extension', () => {
    expect(isImageAttachment({ type: 'image/png', name: 'foto.png' })).toBe(true)
    expect(isImageAttachment({ type: 'image/jpeg', name: 'foto.jpg' })).toBe(true)
    expect(isImageAttachment({ type: 'application/octet-stream', name: 'imagem.webp' })).toBe(true)
    expect(isImageAttachment({ type: 'image/gif', name: 'anim.gif' })).toBe(true)
    expect(isImageAttachment({ type: 'application/pdf', name: 'doc.pdf' })).toBe(false)
    expect(isImageAttachment({ type: 'application/zip', name: 'arquivo.zip' })).toBe(false)
    expect(isImageAttachment(null)).toBe(false)
    expect(isImageAttachment(undefined)).toBe(false)
  })

  it('copies text content via writeText for text-only messages', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText } },
      writable: true,
      configurable: true,
    })

    const msg: ChatMessage = {
      id: 'msg-1',
      senderId: 'user-1',
      senderName: 'Alice',
      channelId: 'general',
      content: 'Olá mundo!',
      timestamp: Date.now(),
    }

    const success = await copyChatMessage(msg)
    expect(success).toBe(true)
    expect(writeText).toHaveBeenCalledWith('Olá mundo!')
  })

  it('copies attachment name via writeText for non-image attachments when content is empty', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText } },
      writable: true,
      configurable: true,
    })

    const msg: ChatMessage = {
      id: 'msg-2',
      senderId: 'user-1',
      senderName: 'Alice',
      channelId: 'general',
      content: '',
      attachment: {
        id: 'att-1',
        name: 'documento.pdf',
        size: 1024,
        type: 'application/pdf',
        dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK...',
      },
      timestamp: Date.now(),
    }

    const success = await copyChatMessage(msg)
    expect(success).toBe(true)
    expect(writeText).toHaveBeenCalledWith('documento.pdf')
  })

  it('copies image via window.electronAPI.copyImage when in Electron environment', async () => {
    const copyImage = vi.fn().mockResolvedValue(true)
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { copyImage } },
      writable: true,
      configurable: true,
    })

    const msg: ChatMessage = {
      id: 'msg-3',
      senderId: 'user-1',
      senderName: 'Alice',
      channelId: 'general',
      content: 'Veja esta foto',
      attachment: {
        id: 'att-img-1',
        name: 'foto.png',
        size: 2048,
        type: 'image/png',
        dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      },
      timestamp: Date.now(),
    }

    const success = await copyChatMessage(msg)
    expect(success).toBe(true)
    expect(copyImage).toHaveBeenCalledWith(
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'Veja esta foto'
    )
  })

  it('copies image to clipboard using ClipboardItem when in Web environment', async () => {
    const write = vi.fn().mockResolvedValue(undefined)
    class MockClipboardItem {
      items: Record<string, Blob>
      constructor(items: Record<string, Blob>) {
        this.items = items
      }
    }

    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { write } },
      writable: true,
      configurable: true,
    })
    Object.defineProperty(globalThis, 'window', {
      value: { ClipboardItem: MockClipboardItem },
      writable: true,
      configurable: true,
    })

    const base64Png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const msg: ChatMessage = {
      id: 'msg-4',
      senderId: 'user-1',
      senderName: 'Alice',
      channelId: 'general',
      content: 'Foto com legenda',
      attachment: {
        id: 'att-img-2',
        name: 'pixel.png',
        size: 100,
        type: 'image/png',
        dataUrl: base64Png,
      },
      timestamp: Date.now(),
    }

    const success = await copyChatMessage(msg)
    expect(success).toBe(true)
    expect(write).toHaveBeenCalledTimes(1)
    const writtenItem = write.mock.calls[0][0][0] as MockClipboardItem
    expect(writtenItem.items['image/png']).toBeDefined()
    expect(writtenItem.items['image/png'].type).toBe('image/png')
    expect(writtenItem.items['text/plain']).toBeDefined()
  })

  it('retries with image-only if combined image and text write is rejected by browser', async () => {
    let callCount = 0
    const write = vi.fn().mockImplementation(async (items: any[]) => {
      callCount++
      const item = items[0]
      // Reject if text/plain is included together with image/png
      if (item.items['text/plain'] && item.items['image/png']) {
        throw new Error('Type text/plain not allowed with image/png')
      }
      return undefined
    })

    class MockClipboardItem {
      items: Record<string, Blob>
      constructor(items: Record<string, Blob>) {
        this.items = items
      }
    }

    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { write } },
      writable: true,
      configurable: true,
    })
    Object.defineProperty(globalThis, 'window', {
      value: { ClipboardItem: MockClipboardItem },
      writable: true,
      configurable: true,
    })

    const base64Png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const msg: ChatMessage = {
      id: 'msg-5',
      senderId: 'user-1',
      senderName: 'Alice',
      channelId: 'general',
      content: 'Legenda que causou rejeição múltipla',
      attachment: {
        id: 'att-img-3',
        name: 'pixel.png',
        size: 100,
        type: 'image/png',
        dataUrl: base64Png,
      },
      timestamp: Date.now(),
    }

    const success = await copyChatMessage(msg)
    expect(success).toBe(true)
    expect(write).toHaveBeenCalledTimes(2)
    const secondCallItem = write.mock.calls[1][0][0] as MockClipboardItem
    expect(secondCallItem.items['image/png']).toBeDefined()
  })

  it('falls back to writeText if ClipboardItem writing fails completely', async () => {
    const write = vi.fn().mockRejectedValue(new Error('Permission denied'))
    const writeText = vi.fn().mockResolvedValue(undefined)

    class MockClipboardItem {
      items: Record<string, Blob>
      constructor(items: Record<string, Blob>) {
        this.items = items
      }
    }

    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { write, writeText } },
      writable: true,
      configurable: true,
    })
    Object.defineProperty(globalThis, 'window', {
      value: { ClipboardItem: MockClipboardItem },
      writable: true,
      configurable: true,
    })

    const base64Png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const msg: ChatMessage = {
      id: 'msg-6',
      senderId: 'user-1',
      senderName: 'Alice',
      channelId: 'general',
      content: 'Texto fallback',
      attachment: {
        id: 'att-img-4',
        name: 'pixel.png',
        size: 100,
        type: 'image/png',
        dataUrl: base64Png,
      },
      timestamp: Date.now(),
    }

    const success = await copyChatMessage(msg)
    expect(success).toBe(true)
    expect(writeText).toHaveBeenCalledWith('Texto fallback')
  })

  it('converts base64 dataUrl to Blob correctly', () => {
    const base64Png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const blob = dataUrlToBlob(base64Png)
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.type).toBe('image/png')
    expect(blob.size).toBeGreaterThan(0)
  })
})

describe('chatClipboard - copyTextToClipboard and getSelectedTextWithin', () => {
  const originalNavigator = globalThis.navigator

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      writable: true,
      configurable: true,
    })
  })

  it('copies a non-empty string via navigator.clipboard.writeText and returns true', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText } },
      writable: true,
      configurable: true,
    })

    const ok = await copyTextToClipboard('/r /f')
    expect(ok).toBe(true)
    expect(writeText).toHaveBeenCalledWith('/r /f')
  })

  it('returns false for empty string or when clipboard API is unavailable', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText } },
      writable: true,
      configurable: true,
    })
    expect(await copyTextToClipboard('')).toBe(false)
    expect(writeText).not.toHaveBeenCalled()

    Object.defineProperty(globalThis, 'navigator', {
      value: {},
      writable: true,
      configurable: true,
    })
    expect(await copyTextToClipboard('texto')).toBe(false)
  })

  it('returns selected substring when anchorNode or focusNode is inside container', () => {
    const insideNode = {} as Node
    const container = { contains: (n: Node | null) => n === insideNode } as unknown as Node
    const selection = {
      isCollapsed: false,
      rangeCount: 1,
      anchorNode: insideNode,
      focusNode: insideNode,
      toString: () => '/r /f',
      getRangeAt: () => ({ intersectsNode: () => false }),
    } as unknown as Selection

    expect(getSelectedTextWithin(container, selection)).toBe('/r /f')
  })

  it('returns empty string when selection is null, collapsed, empty range, whitespace-only, or outside container', () => {
    const insideNode = {} as Node
    const outsideNode = {} as Node
    const container = { contains: (n: Node | null) => n === insideNode } as unknown as Node

    expect(getSelectedTextWithin(container, null)).toBe('')
    expect(
      getSelectedTextWithin(container, {
        isCollapsed: true,
        rangeCount: 1,
        anchorNode: insideNode,
        focusNode: insideNode,
        toString: () => '/r',
      } as unknown as Selection)
    ).toBe('')
    expect(
      getSelectedTextWithin(container, {
        isCollapsed: false,
        rangeCount: 0,
        anchorNode: insideNode,
        focusNode: insideNode,
        toString: () => '/r',
      } as unknown as Selection)
    ).toBe('')
    expect(
      getSelectedTextWithin(container, {
        isCollapsed: false,
        rangeCount: 1,
        anchorNode: insideNode,
        focusNode: insideNode,
        toString: () => '   \n\t  ',
      } as unknown as Selection)
    ).toBe('')
    expect(
      getSelectedTextWithin(container, {
        isCollapsed: false,
        rangeCount: 1,
        anchorNode: outsideNode,
        focusNode: outsideNode,
        toString: () => 'outro texto',
        getRangeAt: () => ({ intersectsNode: () => false }),
      } as unknown as Selection)
    ).toBe('')
  })

  it('returns selected text when selection spans across containers and range.intersectsNode is true', () => {
    const outsideStart = {} as Node
    const outsideEnd = {} as Node
    const container = { contains: () => false } as unknown as Node
    const selection = {
      isCollapsed: false,
      rangeCount: 1,
      anchorNode: outsideStart,
      focusNode: outsideEnd,
      toString: () => 'texto parcial',
      getRangeAt: () => ({ intersectsNode: (target: Node) => target === container }),
    } as unknown as Selection

    expect(getSelectedTextWithin(container, selection)).toBe('texto parcial')
  })
})

describe('chatClipboard - downloadAttachmentFile & remote image copy', () => {
  const originalDocument = globalThis.document
  const originalFetch = globalThis.fetch
  const originalWindow = globalThis.window

  afterEach(() => {
    Object.defineProperty(globalThis, 'document', { value: originalDocument, writable: true, configurable: true })
    Object.defineProperty(globalThis, 'fetch', { value: originalFetch, writable: true, configurable: true })
    Object.defineProperty(globalThis, 'window', { value: originalWindow, writable: true, configurable: true })
    vi.restoreAllMocks()
  })

  it('sanitizes download filenames and appends image extension when missing', () => {
    expect(sanitizeDownloadFilename('Prévia: Agumon/1', 'image/png')).toBe('Prévia_ Agumon_1.png')
    expect(sanitizeDownloadFilename('foto.webp', 'image/webp')).toBe('foto.webp')
  })

  it('downloads cross-origin https image via blob object URL instead of navigating directly', async () => {
    const clickSpy = vi.fn()
    const createdLinks: Array<{ href: string; download: string }> = []
    Object.defineProperty(globalThis, 'document', {
      value: {
        createElement: () => {
          const link = { href: '', download: '', style: {}, click: clickSpy }
          createdLinks.push(link)
          return link
        },
        body: { appendChild: vi.fn(), removeChild: vi.fn() },
      },
      writable: true,
      configurable: true,
    })

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
    })
    Object.defineProperty(globalThis, 'fetch', { value: fetchMock, writable: true, configurable: true })
    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/agumon-1')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

    const ok = await downloadAttachmentFile({
      name: 'Prévia do Parceiro — Agumon',
      type: 'image/png',
      dataUrl: 'https://digi-api.com/images/digimon/w/Agumon.png',
    })

    expect(ok).toBe(true)
    expect(fetchMock).toHaveBeenCalledWith('https://digi-api.com/images/digimon/w/Agumon.png')
    expect(createObjectUrlSpy).toHaveBeenCalledOnce()
    expect(createdLinks[0].href).toBe('blob:http://localhost/agumon-1')
    expect(createdLinks[0].download).toBe('Prévia do Parceiro — Agumon.png')
    expect(clickSpy).toHaveBeenCalledOnce()
  })

  it('falls back to window.open when fetching remote image fails', async () => {
    const openSpy = vi.fn()
    Object.defineProperty(globalThis, 'document', {
      value: { createElement: vi.fn(), body: { appendChild: vi.fn(), removeChild: vi.fn() } },
      writable: true,
      configurable: true,
    })
    Object.defineProperty(globalThis, 'window', {
      value: { open: openSpy },
      writable: true,
      configurable: true,
    })
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockRejectedValue(new Error('network error')),
      writable: true,
      configurable: true,
    })

    const ok = await downloadAttachmentFile({
      name: 'Agumon',
      type: 'image/png',
      dataUrl: 'https://digi-api.com/images/digimon/w/Agumon.png',
    })

    expect(ok).toBe(true)
    expect(openSpy).toHaveBeenCalledWith('https://digi-api.com/images/digimon/w/Agumon.png', '_blank', 'noopener,noreferrer')
  })

  it('copies remote https image via fetch + electronAPI.copyImage', async () => {
    const copyImage = vi.fn().mockResolvedValue(true)
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { copyImage } },
      writable: true,
      configurable: true,
    })
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue({
        ok: true,
        headers: { get: () => 'image/png' },
        arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
      }),
      writable: true,
      configurable: true,
    })

    const ok = await copyChatMessage({
      attachment: {
        id: 'remote-1',
        name: 'Agumon.png',
        size: 4,
        type: 'image/png',
        dataUrl: 'https://digi-api.com/images/digimon/w/Agumon.png',
      },
    })

    expect(ok).toBe(true)
    expect(copyImage).toHaveBeenCalledWith('data:image/png;base64,AQIDBA==', undefined)
  })
})
