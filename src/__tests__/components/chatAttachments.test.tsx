// @vitest-environment jsdom
import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChatDrawer } from '../../components/ChatDrawer'
import { useChatStore } from '../../store/useChatStore'
import type { ChatMessage } from '../../types/chat'

const { sendChatMessage } = vi.hoisted(() => ({ sendChatMessage: vi.fn<(message: ChatMessage) => void>() }))

vi.mock('../../p2p/PeerManager', () => ({
  PeerManager: { getInstance: () => ({ sendChatMessage }) },
}))

vi.mock('../../services/friendsPresenceService', () => ({
  FriendsPresenceService: { getInstance: () => ({ subscribe: () => () => {} }) },
}))

function renderComposer() {
  const { container } = render(<ChatDrawer />)
  const picker = container.querySelector<HTMLInputElement>('input[type="file"]')!
  const input = screen.getByPlaceholderText('Mensagem em #general...')
  const send = screen.getByRole<HTMLButtonElement>('button', { name: 'Enviar', exact: true })
  return { picker, input, send }
}

function textFile(name: string) {
  return new File(['arquivo'], name, { type: 'text/plain' })
}

async function sendWhenReady(send: HTMLButtonElement) {
  await waitFor(() => expect(send.disabled).toBe(false))
  fireEvent.click(send)
}

describe('anexos no chat', () => {
  beforeEach(() => {
    useChatStore.getState().resetRoomChannels()
    useChatStore.setState({ isChatOpen: true, activeChannelId: 'general', messages: [] })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('seleciona vários arquivos e envia todos com uma única legenda', async () => {
    const { picker, input, send } = renderComposer()
    expect(picker.multiple).toBe(true)
    fireEvent.change(input, { target: { value: 'Seguem os arquivos' } })
    fireEvent.change(picker, { target: { files: [textFile('primeiro.txt'), textFile('segundo.txt')] } })

    expect(send.disabled).toBe(true)
    await sendWhenReady(send)

    const messages = useChatStore.getState().messages
    expect(messages.map(({ content, attachment }) => [content, attachment?.name])).toEqual([
      ['Seguem os arquivos', 'primeiro.txt'],
      ['', 'segundo.txt'],
    ])
    expect(messages.map(({ attachment }) => attachment?.dataUrl)).toEqual([
      'data:text/plain;base64,YXJxdWl2bw==',
      'data:text/plain;base64,YXJxdWl2bw==',
    ])
    expect(sendChatMessage.mock.calls.map(([message]) => message)).toEqual(messages)
    expect(screen.queryByRole('button', { name: /Remover .*\.txt/ })).toBeNull()
    expect(send.disabled).toBe(true)
  })

  it('acumula arquivos selecionados, arrastados e colados e permite remover um por vez', async () => {
    const { picker, input, send } = renderComposer()
    fireEvent.change(picker, { target: { files: [textFile('selecionado.txt')] } })
    fireEvent.drop(input, { dataTransfer: { files: [textFile('arrastado.txt'), textFile('remover.txt')] } })
    fireEvent.paste(input, { clipboardData: { files: [textFile('colado-1.txt'), textFile('colado-2.txt')] } })

    const remove = await screen.findByRole('button', { name: 'Remover remover.txt' })
    fireEvent.click(remove)
    expect(screen.queryByText('remover.txt')).toBeNull()
    await sendWhenReady(send)

    expect(sendChatMessage.mock.calls.map(([message]) => message.attachment?.name)).toEqual([
      'selecionado.txt', 'arrastado.txt', 'colado-1.txt', 'colado-2.txt',
    ])
  })

  it('explica quais arquivos passam do limite e mantém os válidos no lote', async () => {
    const { picker, send } = renderComposer()
    const oversized = textFile('grande.txt')
    const atLimit = textFile('no-limite.txt')
    const limit = 1024 ** 3
    Object.defineProperty(oversized, 'size', { value: limit + 1 })
    Object.defineProperty(atLimit, 'size', { value: limit })
    fireEvent.change(picker, { target: { files: [oversized, atLimit, textFile('valido.txt')] } })

    expect(screen.getByText(/grande\.txt.*1 GB/)).toBeTruthy()
    await sendWhenReady(send)

    expect(sendChatMessage).toHaveBeenCalledTimes(2)
    expect(sendChatMessage).toHaveBeenNthCalledWith(1, expect.objectContaining({
      attachment: undefined,
      fileOffer: expect.objectContaining({ name: 'no-limite.txt', size: limit }),
    }))
    expect(sendChatMessage).toHaveBeenNthCalledWith(2, expect.objectContaining({
      attachment: expect.objectContaining({ name: 'valido.txt' }),
    }))
  })
})
