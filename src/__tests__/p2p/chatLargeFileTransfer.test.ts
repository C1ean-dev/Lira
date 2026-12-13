import { describe, expect, it, vi } from 'vitest'
import { CHAT_FILE_CHUNK_BYTES, ChatFileTransfer, type ChatFileRoute } from '../../p2p/chatFileTransfer'
import type { ChatMessage } from '../../types/chat'

function setup(canRead = () => true) {
  const contents = new Uint8Array(CHAT_FILE_CHUNK_BYTES * 2 + 3)
  contents[0] = 42
  contents[CHAT_FILE_CHUNK_BYTES] = 82
  contents[contents.length - 1] = 91
  const file = new File([contents], 'arquivo.bin')
  const offer = { id: 'capability', name: file.name, size: file.size, type: 'application/octet-stream' }
  const message: ChatMessage = {
    id: 'msg-1', senderId: 'alice', senderName: 'Alice', channelId: 'general',
    content: '', timestamp: 1, fileOffer: offer,
  }
  const sender = new ChatFileTransfer()
  const receiver = new ChatFileTransfer()
  sender.register(message, file, 'room-1')
  const toAlice: ChatFileRoute = {
    key: 'alice',
    send: async (packet) => { await sender.receive(toBob, packet, canRead); return true },
  }
  const toBob: ChatFileRoute = {
    key: 'bob',
    send: async (packet) => { await receiver.receive(toAlice, packet); return true },
  }
  return { contents, offer, receiver, toAlice, toBob }
}

describe('transferência de arquivos do chat em partes', () => {
  it('reúne as partes e grava o conteúdo em ordem mesmo quando as respostas se invertem', async () => {
    const { contents, offer, receiver, toAlice, toBob } = setup()
    const responses: Parameters<ChatFileRoute['send']>[0][] = []
    const reply = toBob.send
    toBob.send = async (packet) => {
      responses.push(packet)
      if (responses.length === 3) {
        for (const response of responses.reverse()) await reply(response)
      }
      return true
    }
    const written: Uint8Array[] = []

    await receiver.download(offer, toAlice, async (chunk) => { written.push(chunk) })

    expect(written.map((chunk) => chunk.byteLength)).toEqual([CHAT_FILE_CHUNK_BYTES, CHAT_FILE_CHUNK_BYTES, 3])
    const data = new Uint8Array(await new Blob(written).arrayBuffer())
    expect(data).toEqual(contents)
  })

  it('recusa o pedido de um participante não autorizado', async () => {
    const { offer, receiver, toAlice } = setup(() => false)
    const write = vi.fn()

    await expect(receiver.download(offer, toAlice, write)).rejects.toThrow('Arquivo indisponível')
    expect(write).not.toHaveBeenCalled()
  })

  it('encerra o download quando a rota cai', async () => {
    const { offer, receiver, toAlice } = setup()
    toAlice.send = async () => false
    const write = vi.fn()

    await expect(receiver.download(offer, toAlice, write)).rejects.toThrow('Conexão interrompida')
    expect(write).not.toHaveBeenCalled()
  })
})
