import React, { useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { chatFileTransfer } from '../../p2p/chatFileTransfer'
import { PeerManager } from '../../p2p/PeerManager'
import { FriendsPresenceService } from '../../services/friendsPresenceService'
import type { ChatFileOffer, ChatMessage } from '../../types/chat'
import { downloadAttachmentFile, formatChatFileSize, sanitizeDownloadFilename } from '../../utils/chatClipboard'

async function saveBlob(offer: ChatFileOffer, blob: Blob) {
  const dataUrl = URL.createObjectURL(blob)
  try {
    if (!(await downloadAttachmentFile({ ...offer, dataUrl }))) throw new Error('Não foi possível salvar o arquivo.')
  } finally {
    setTimeout(() => URL.revokeObjectURL(dataUrl), 60_000)
  }
}

async function openSaveStream(offer: ChatFileOffer) {
  const picker = (window as Window & {
    showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileSystemFileHandle>
  }).showSaveFilePicker
  if (!picker) return
  try {
    const handle = await picker.call(window, { suggestedName: sanitizeDownloadFilename(offer.name, offer.type) })
    return await handle.createWritable()
  } catch (error) {
    if (!(error instanceof DOMException) || !['SecurityError', 'NotAllowedError'].includes(error.name)) throw error
  }
}

async function saveRemoteFile(message: ChatMessage, offer: ChatFileOffer, onProgress: (percentage: number) => void) {
  const route = PeerManager.getInstance().getChatFileRoute(message.senderId) ??
    (message.recipientId ? FriendsPresenceService.getInstance().getChatFileRoute(message.senderId) : undefined)
  if (!route) throw new Error('Arquivo indisponível. O remetente precisa estar conectado.')
  const stream = await openSaveStream(offer)
  const parts: Blob[] = []
  let received = 0
  try {
    await chatFileTransfer.download(offer, route, async (chunk) => {
      if (stream) await stream.write(chunk)
      else parts.push(new Blob([chunk]))
      received += chunk.byteLength
      onProgress(Math.floor(received * 100 / offer.size))
    })
    if (stream) await stream.close()
    else await saveBlob(offer, new Blob(parts, { type: offer.type }))
  } catch (error) {
    await stream?.abort().catch(() => {})
    throw error
  }
}

export function ChatFileOfferCard({ message, offer }: { message: ChatMessage; offer: ChatFileOffer }) {
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const download = async () => {
    setError(null)
    setProgress(0)
    try {
      const local = chatFileTransfer.getLocalFile(message)
      if (local) await saveBlob(offer, local)
      else await saveRemoteFile(message, offer, setProgress)
    } catch (failure) {
      if (failure instanceof DOMException && failure.name === 'AbortError') return
      setError(failure instanceof Error ? failure.message : 'Não foi possível baixar o arquivo.')
    } finally {
      setProgress(null)
    }
  }

  return (
    <div className="min-w-0 rounded-lg border border-lira-quiet bg-lira-ground p-2 text-lira-ink">
      <div className="flex items-center gap-2">
        <FileText className="h-4 w-4 shrink-0 text-lira-accent" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold" title={offer.name}>{offer.name}</div>
          <div className="text-[10px] text-lira-muted">{formatChatFileSize(offer.size)}</div>
        </div>
        <button type="button" onClick={() => void download()} disabled={progress !== null}
          aria-label={`Baixar ${offer.name}`} title="Baixar arquivo"
          className="shrink-0 rounded p-1.5 text-lira-accent hover:bg-lira-surface disabled:opacity-50">
          <Download className="h-4 w-4" />
        </button>
      </div>
      {progress !== null && <progress className="mt-1 h-1.5 w-full" value={progress} max={100} aria-label={`Baixando ${offer.name}`} />}
      {error && <div role="alert" className="mt-1 text-[10px] text-lira-error">{error}</div>}
    </div>
  )
}
