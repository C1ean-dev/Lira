import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  generateMeetingSummary,
  loadMeetingSummaryPreferences,
  meetingMarkdown,
  saveMeetingSummaryPreferences,
} from '../../services/meetingSummary'
import { useMeetingStore } from '../../store/useMeetingStore'

const entry = { id: 1, speakerId: 'ana', speakerName: 'Ana', text: 'Entrego o relatório na sexta.', timestamp: 1000 }
const original = useMeetingStore.getState()
afterEach(() => { vi.unstubAllGlobals(); useMeetingStore.setState(original); vi.restoreAllMocks() })

describe('post-call meeting summaries', () => {
  it('archives final utterances after leaving the call without mixing sessions', () => {
    const store = useMeetingStore.getState()
    const id = store.begin('room', 'zone', 'Reunião de produto')
    store.append(id, entry); store.finish(id); store.append(id, { ...entry, id: 2, text: 'Até amanhã.' })
    const next = store.begin('room', 'other', 'Outra reunião')
    expect(useMeetingStore.getState().meetings.find(m => m.id === id)?.entries).toHaveLength(2)
    expect(useMeetingStore.getState().meetings.find(m => m.id === next)?.entries).toEqual([])
    expect(useMeetingStore.getState().meetings.find(m => m.id === id)?.endedAt).toBeDefined()
    store.append(id, entry)
    expect(useMeetingStore.getState().meetings.find(m => m.id === id)?.entries).toHaveLength(2)
  })
  it('requires a key and actual speech before sending anything', async () => {
    const fetcher = vi.fn()
    await expect(generateMeetingSummary('', [entry], fetcher)).rejects.toThrow(/chave/i)
    await expect(generateMeetingSummary('secret', [], fetcher)).rejects.toThrow(/falas/i)
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('asks AI for decisions, tasks, owners and deadlines with speaker attribution', async () => {
    const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'Resumo\nAna: entregar relatório na sexta.' } }] }) }))
    const summary = await generateMeetingSummary('secret', [entry], fetcher as any)
    const [url, options] = fetcher.mock.calls[0] as any
    const payload = JSON.parse(options.body)
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions')
    expect(options.headers.Authorization).toBe('Bearer secret')
    expect(payload.model).toBe('openrouter/free')
    expect(payload.messages[0].content).toMatch(/decisões/i)
    expect(payload.messages[0].content).toMatch(/não invent/i)
    expect(payload.messages[1].content).toContain('Ana')
    expect(payload.messages[1].content).toContain(entry.text)
    expect(payload.messages[1].content).not.toContain('secret')
    expect(summary).toContain('sexta')
  })
  it('supports Google Gemini native generateContent API and ignores thought parts', async () => {
    const fetcher = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{
          content: {
            parts: [
              { text: 'raciocínio interno', thought: true },
              { text: 'Resumo Gemini: Ana entrega na sexta.' },
            ],
          },
        }],
      }),
    }))
    const summary = await generateMeetingSummary(
      { provider: 'gemini', apiKey: 'AIza-test', model: 'models/gemini-2.5-flash' },
      [entry],
      fetcher as any,
    )
    const [url, options] = fetcher.mock.calls[0] as any
    const payload = JSON.parse(options.body)
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent')
    expect(options.headers['x-goog-api-key']).toBe('AIza-test')
    expect(options.headers.Authorization).toBeUndefined()
    expect(payload.systemInstruction.parts[0].text).toMatch(/decisões/i)
    expect(payload.contents[0].parts[0].text).toContain('Ana')
    expect(summary).toBe('Resumo Gemini: Ana entrega na sexta.')
  })
  it('supports OpenAI API with max_completion_tokens and structured content blocks', async () => {
    const fetcher = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: [{ type: 'text', text: 'Resumo OpenAI.' }] } }],
      }),
    }))
    const summary = await generateMeetingSummary(
      { provider: 'openai', apiKey: 'sk-openai-test', model: 'gpt-4.1-mini' },
      [entry],
      fetcher as any,
    )
    const [url, options] = fetcher.mock.calls[0] as any
    const payload = JSON.parse(options.body)
    expect(url).toBe('https://api.openai.com/v1/chat/completions')
    expect(options.headers.Authorization).toBe('Bearer sk-openai-test')
    expect(payload.model).toBe('gpt-4.1-mini')
    expect(payload.max_completion_tokens).toBe(3000)
    expect(payload.max_tokens).toBeUndefined()
    expect(summary).toBe('Resumo OpenAI.')
  })
  it('supports Anthropic Claude Messages API', async () => {
    const fetcher = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        content: [{ type: 'text', text: 'Resumo Claude.' }],
      }),
    }))
    const summary = await generateMeetingSummary(
      { provider: 'anthropic', apiKey: 'sk-ant-test', model: 'claude-haiku-4-5' },
      [entry],
      fetcher as any,
    )
    const [url, options] = fetcher.mock.calls[0] as any
    const payload = JSON.parse(options.body)
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(options.headers['x-api-key']).toBe('sk-ant-test')
    expect(options.headers['anthropic-version']).toBe('2023-06-01')
    expect(payload.system).toMatch(/decisões/i)
    expect(payload.messages[0].content).toContain('Ana')
    expect(summary).toBe('Resumo Claude.')
  })
  it('supports Groq and local Ollama without requiring an API key', async () => {
    const fetcher = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: 'Resumo local.' } }] }),
    }))
    const ollamaSummary = await generateMeetingSummary(
      { provider: 'ollama', apiKey: '', model: 'qwen2.5:7b', baseUrl: 'http://localhost:11434/v1/' },
      [entry],
      fetcher as any,
    )
    const [ollamaUrl, ollamaOpts] = fetcher.mock.calls[0] as any
    expect(ollamaUrl).toBe('http://localhost:11434/v1/chat/completions')
    expect(ollamaOpts.headers.Authorization).toBeUndefined()
    expect(ollamaSummary).toBe('Resumo local.')

    await generateMeetingSummary(
      { provider: 'groq', apiKey: 'gsk_test', model: 'llama-3.3-70b-versatile' },
      [entry],
      fetcher as any,
    )
    expect((fetcher.mock.calls[1] as any)[0]).toBe('https://api.groq.com/openai/v1/chat/completions')
  })
  it('supports custom OpenAI-compatible, Gemini, and Anthropic endpoints and rejects unsafe URLs', async () => {
    const fetcher = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: 'Resumo DeepSeek.' } }] }),
    }))
    const summary = await generateMeetingSummary(
      {
        provider: 'custom',
        protocol: 'openai-compatible',
        baseUrl: 'https://api.deepseek.com/v1',
        model: 'deepseek-chat',
        apiKey: 'sk-ds-test',
      },
      [entry],
      fetcher as any,
    )
    expect((fetcher.mock.calls[0] as any)[0]).toBe('https://api.deepseek.com/v1/chat/completions')
    expect(summary).toBe('Resumo DeepSeek.')

    await expect(generateMeetingSummary(
      { provider: 'custom', baseUrl: 'http://remote.example.com/v1', model: 'm', apiKey: 'k' },
      [entry],
      fetcher as any,
    )).rejects.toThrow(/URL/i)
    await expect(generateMeetingSummary(
      { provider: 'custom', baseUrl: 'https://169.254.169.254/v1', model: 'm', apiKey: 'k' },
      [entry],
      fetcher as any,
    )).rejects.toThrow(/URL/i)
    await expect(generateMeetingSummary(
      { provider: 'custom', baseUrl: 'https://api.deepseek.com/v1', model: '', apiKey: 'k' },
      [entry],
      fetcher as any,
    )).rejects.toThrow(/modelo/i)
  })
  it('routes through Electron IPC bridge when available and no custom fetcher is supplied', async () => {
    const requestLlmCompletion = vi.fn(async () => ({
      ok: true,
      status: 200,
      bodyText: JSON.stringify({ choices: [{ message: { content: 'Resumo via IPC.' } }] }),
    }))
    vi.stubGlobal('window', { electronAPI: { requestLlmCompletion } })
    const summary = await generateMeetingSummary(
      { provider: 'openai', apiKey: 'sk-ipc', model: 'gpt-4o-mini' },
      [entry],
    )
    expect(requestLlmCompletion).toHaveBeenCalledOnce()
    const [req] = requestLlmCompletion.mock.calls[0] as any
    expect(req.url).toBe('https://api.openai.com/v1/chat/completions')
    expect(req.headers.Authorization).toBe('Bearer sk-ipc')
    expect(summary).toBe('Resumo via IPC.')
  })
  it('reports provider errors and rejects empty responses', async () => {
    await expect(generateMeetingSummary('secret', [entry], vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) })) as any)).rejects.toThrow(/chave/i)
    await expect(generateMeetingSummary({ provider: 'gemini', apiKey: 'k' }, [entry], vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })) as any)).rejects.toThrow(/Google Gemini/i)
    await expect(generateMeetingSummary('secret', [entry], vi.fn(async () => ({ ok: true, json: async () => ({ choices: [] }) })) as any)).rejects.toThrow(/resumo/i)
  })
  it('summarizes long meetings in chunks without omitting the final decisions', async () => {
    const sent: string[] = []
    const fetcher = vi.fn(async (_url: any, options: any) => {
      sent.push(JSON.parse(options.body).messages[1].content)
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'Resumo parcial de decisões e tarefas.' } }] }) }
    })
    await generateMeetingSummary('secret', [{ ...entry, text: 'Primeira decisão. ' + 'discussão '.repeat(6000) + 'Decisão final.' }], fetcher as any)
    expect(sent.length).toBeGreaterThan(2)
    expect(sent[0]).toContain('Primeira decisão.')
    expect(sent.slice(0, -1).join('')).toContain('Decisão final.')
    expect(sent.every(text => text.length < 25000)).toBe(true)
  })
  it('persists non-secret provider preferences without storing API keys', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => { storage.set(k, v) },
    })
    saveMeetingSummaryPreferences({
      provider: 'gemini',
      modelsByProvider: { gemini: 'gemini-2.5-pro' },
      baseUrlsByProvider: { custom: 'https://api.deepseek.com/v1' },
      customProtocol: 'openai-compatible',
    })
    const loaded = loadMeetingSummaryPreferences()
    expect(loaded.provider).toBe('gemini')
    expect(loaded.modelsByProvider.gemini).toBe('gemini-2.5-pro')
    expect(loaded.baseUrlsByProvider.custom).toBe('https://api.deepseek.com/v1')
    expect([...storage.values()].join('')).not.toContain('apiKey')
  })
  it('exports the summary and timestamped transcript as Markdown', () => {
    const id = useMeetingStore.getState().begin('room', 'zone', 'Planejamento')
    useMeetingStore.getState().append(id, entry)
    useMeetingStore.getState().setSummary(id, 'Tarefa: relatório — Ana — sexta.')
    const markdown = meetingMarkdown(useMeetingStore.getState().meetings[0])
    expect(markdown).toContain('Planejamento')
    expect(markdown).toContain('Tarefa: relatório')
    expect(markdown).toContain('Ana: Entrego o relatório')
  })
  it('keeps meetings exportable and reports a local storage failure', () => {
    vi.stubGlobal('localStorage', { setItem: () => { throw new Error('QuotaExceededError') } })
    const id = useMeetingStore.getState().begin('room', 'zone', 'Review')
    useMeetingStore.getState().append(id, entry)
    expect(useMeetingStore.getState().storageError).toBe(true)
    expect(meetingMarkdown(useMeetingStore.getState().meetings[0])).toContain(entry.text)
  })
})
