import { z } from 'zod'
import { base64ToUint8Array, uint8ArrayToBase64 } from '../crypto/attachmentCrypto'
import { randomBytes, toBase64Url } from '../crypto/primitives'
import { MAX_CHAT_FILE_BYTES, type ChatFileOffer, type ChatMessage } from '../types/chat'

export const CHAT_FILE_CHUNK_BYTES = 128 * 1024
const CHUNKS_IN_FLIGHT = 4
const REQUEST_TIMEOUT_MS = 30_000

const packetKey = {
  fileId: z.string().min(1).max(64),
  requestId: z.string().min(1).max(64),
  offset: z.number().int().min(0).max(MAX_CHAT_FILE_BYTES - 1).multipleOf(CHAT_FILE_CHUNK_BYTES),
}
const packetSchema = z.discriminatedUnion('type', [
  z.object({ ...packetKey, type: z.literal('request') }),
  z.object({ ...packetKey, type: z.literal('missing') }),
  z.object({ ...packetKey, type: z.literal('chunk'), data: z.string().max(Math.ceil(CHAT_FILE_CHUNK_BYTES / 3) * 4) }),
])
type ChatFilePacket = z.infer<typeof packetSchema>

export interface ChatFileRoute {
  key: string
  send: (packet: ChatFilePacket) => Promise<boolean>
}

type FileSource = { message: ChatMessage; file: File; roomId: string | null }
type Chunk = Uint8Array<ArrayBuffer>
type PendingChunk = {
  fileId: string
  routeKey: string
  size: number
  finish: (result: Chunk | Error) => void
}

export function createChatFileId(): string {
  return toBase64Url(randomBytes(16))
}

export class ChatFileTransfer {
  private sources = new Map<string, FileSource>()
  private pending = new Map<string, PendingChunk>()

  register(message: ChatMessage, file: File, roomId: string | null) {
    if (message.fileOffer) this.sources.set(message.fileOffer.id, { message, file, roomId })
  }

  getLocalFile(message: ChatMessage): File | undefined {
    const source = message.fileOffer && this.sources.get(message.fileOffer.id)
    if (source?.message.id === message.id && source.message.senderId === message.senderId) return source.file
  }

  async receive(route: ChatFileRoute, raw: unknown, canRead?: (source: FileSource) => boolean) {
    const parsed = packetSchema.safeParse(raw)
    if (!parsed.success) return
    const { fileId, requestId, offset } = parsed.data
    if (parsed.data.type === 'request') {
      const source = this.sources.get(fileId)
      let data: string | undefined
      if (source && canRead?.(source) && offset < source.file.size) {
        try {
          const bytes = await source.file.slice(offset, offset + CHAT_FILE_CHUNK_BYTES).arrayBuffer()
          if (canRead(source)) data = uint8ArrayToBase64(new Uint8Array(bytes))
        } catch {}
      }
      await route.send(data === undefined
        ? { type: 'missing', fileId, requestId, offset }
        : { type: 'chunk', fileId, requestId, offset, data })
      return
    }

    const pending = this.pending.get(`${requestId}:${offset}`)
    if (!pending || pending.routeKey !== route.key || pending.fileId !== fileId) return
    if (parsed.data.type === 'missing') {
      pending.finish(new Error('Arquivo indisponível. O remetente precisa estar conectado.'))
      return
    }
    try {
      const bytes = base64ToUint8Array(parsed.data.data)
      if (bytes.byteLength !== pending.size) throw new Error()
      pending.finish(new Uint8Array(bytes))
    } catch {
      pending.finish(new Error('O arquivo recebido está incompleto ou inválido.'))
    }
  }

  async download(offer: ChatFileOffer, route: ChatFileRoute, write: (chunk: Chunk) => Promise<void>) {
    if (!Number.isSafeInteger(offer.size) || offer.size <= 0 || offer.size > MAX_CHAT_FILE_BYTES) {
      throw new Error('Tamanho de arquivo inválido.')
    }
    const requestId = createChatFileId()
    const controller = new AbortController()
    try {
      const batchBytes = CHUNKS_IN_FLIGHT * CHAT_FILE_CHUNK_BYTES
      for (let start = 0; start < offer.size; start += batchBytes) {
        const requests: Promise<Chunk>[] = []
        for (let offset = start; offset < Math.min(start + batchBytes, offer.size); offset += CHAT_FILE_CHUNK_BYTES) {
          requests.push(this.requestChunk(offer, route, requestId, offset, controller.signal))
        }
        for (const chunk of await Promise.all(requests)) await write(chunk)
      }
    } finally {
      controller.abort()
    }
  }

  private requestChunk(offer: ChatFileOffer, route: ChatFileRoute, requestId: string, offset: number, signal: AbortSignal) {
    return new Promise<Chunk>((resolve, reject) => {
      const key = `${requestId}:${offset}`
      const finish = (result: Chunk | Error) => {
        if (!this.pending.delete(key)) return
        clearTimeout(timeout)
        signal.removeEventListener('abort', interrupt)
        if (result instanceof Error) reject(result)
        else resolve(result)
      }
      const interrupt = () => finish(new Error('Conexão interrompida durante o download.'))
      const timeout = setTimeout(interrupt, REQUEST_TIMEOUT_MS)
      this.pending.set(key, {
        fileId: offer.id,
        routeKey: route.key,
        size: Math.min(CHAT_FILE_CHUNK_BYTES, offer.size - offset),
        finish,
      })
      signal.addEventListener('abort', interrupt, { once: true })
      void route.send({ type: 'request', fileId: offer.id, requestId, offset }).then((sent) => {
        if (!sent) interrupt()
      }, interrupt)
    })
  }
}

export const chatFileTransfer = new ChatFileTransfer()
