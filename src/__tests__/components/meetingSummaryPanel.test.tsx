// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MeetingSummaryPanel } from '../../components/collaboration/MeetingSummaryPanel'
import { useMeetingStore } from '../../store/useMeetingStore'

const originalMeetings = useMeetingStore.getState()

beforeAll(() => {
  if (!window.PointerEvent) window.PointerEvent = MouseEvent as typeof PointerEvent
  HTMLElement.prototype.hasPointerCapture = () => false
  HTMLElement.prototype.setPointerCapture = () => {}
  HTMLElement.prototype.releasePointerCapture = () => {}
  HTMLElement.prototype.scrollIntoView = () => {}
})

beforeEach(() => {
  localStorage.clear()
  useMeetingStore.setState({ meetings: [], isOpen: true, storageError: false })
  const id = useMeetingStore.getState().begin('room', 'zone', 'Alinhamento semanal')
  useMeetingStore.getState().append(id, {
    id: 1,
    speakerId: 'ana',
    speakerName: 'Ana',
    text: 'Vamos publicar na quinta-feira.',
    timestamp: 1000,
  })
  useMeetingStore.getState().finish(id)
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  useMeetingStore.setState(originalMeetings)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('MeetingSummaryPanel multi-provider selection', () => {
  it('switches between Gemini, Ollama, and Custom providers and generates summary without persisting API keys', async () => {
    const user = userEvent.setup()
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Resumo via Gemini: publicação na quinta.' }] } }],
      }),
    }))
    vi.stubGlobal('fetch', fetchMock)

    render(<MeetingSummaryPanel />)

    // Default provider is OpenRouter
    const providerTrigger = screen.getByRole('combobox', { name: 'Provedor de IA' })
    expect(providerTrigger.textContent).toContain('OpenRouter')
    const modelInput = screen.getByLabelText('Modelo') as HTMLInputElement
    expect(modelInput.value).toBe('openrouter/free')

    // Switch to Google Gemini
    await user.click(providerTrigger)
    await user.click(await screen.findByRole('option', { name: 'Google Gemini' }))
    expect(modelInput.value).toBe('gemini-2.5-flash')
    expect(screen.getByText(/provedor selecionado \(Google Gemini\)/i)).toBeDefined()

    // Enter API key and generate summary
    const apiKeyInput = screen.getByLabelText(/Chave de API \(Google Gemini\)/i)
    await user.type(apiKeyInput, 'AIza-secret-key')
    await user.click(screen.getByRole('button', { name: 'Gerar resumo com IA' }))

    await waitFor(() => {
      expect(screen.getByText('Resumo via Gemini: publicação na quinta.')).toBeDefined()
    })
    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, options] = fetchMock.mock.calls[0] as any
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent')
    expect(options.headers['x-goog-api-key']).toBe('AIza-secret-key')

    // API key must never be stored in localStorage
    const persisted = Object.keys(localStorage).map(k => localStorage.getItem(k) ?? '').join(' ')
    expect(persisted).not.toContain('AIza-secret-key')
    expect(persisted).toContain('gemini')

    // Switch to Ollama (Local) — shows URL input and optional key label
    await user.click(providerTrigger)
    await user.click(await screen.findByRole('option', { name: 'Ollama (Local)' }))
    expect((screen.getByLabelText('URL da API') as HTMLInputElement).value).toBe('http://localhost:11434/v1')
    expect(screen.getByLabelText(/opcional/i)).toBeDefined()
    expect(screen.getByText(/endpoint local configurado/i)).toBeDefined()

    // Switch to Custom — shows URL input + protocol selector
    await user.click(providerTrigger)
    await user.click(await screen.findByRole('option', { name: 'Outro provedor (Personalizado)' }))
    expect(screen.getByLabelText('URL da API')).toBeDefined()
    expect(screen.getByRole('combobox', { name: 'Formato da API' })).toBeDefined()
  })
})
