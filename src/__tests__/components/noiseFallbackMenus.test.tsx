import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CallControlsBar } from '../../components/grid/CallControlsBar'
import { MiniCallOverlay } from '../../components/MiniCallOverlay'
import { useMediaStore } from '../../store/useMediaStore'
import { useGameStore } from '../../store/useGameStore'

const ui = vi.hoisted(() => ({ hook: 0, reprocess: vi.fn(async () => {}) }))
vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react')
  const useState = (initial: unknown) => actual.useState(ui.hook++ === 2 ? true : initial)
  return { ...actual, default: { ...actual.default, useState }, useState }
})
vi.mock('../../data/nativeAssets.json', () => ({ default: { assets: [], categories: [] } }))
vi.mock('../../p2p/PeerManager', () => ({ PeerManager: { getInstance: () => ({}) } }))
vi.mock('../../media/MediaManager', () => ({ MediaManager: { getInstance: () => ({ reprocessStream: ui.reprocess }) } }))
vi.mock('../../components/ScreenShareModal', () => ({ ScreenShareModal: () => null }))
vi.mock('../../components/common/PlayerAvatar', () => ({ PlayerAvatar: () => null }))
vi.mock('../../hooks/usePlayerDetails', () => ({
  useLocalPlayerDetails: () => useGameStore.getState().localPlayer,
  useZonePeerDetails: () => [],
}))
vi.mock('../../store/useMediaStore', async () => {
  const actual = await vi.importActual<typeof import('../../store/useMediaStore')>('../../store/useMediaStore')
  return { ...actual, useMediaStore: Object.assign((select: any) => select(actual.useMediaStore.getState()), actual.useMediaStore) }
})
vi.mock('../../store/useGameStore', async () => {
  const actual = await vi.importActual<typeof import('../../store/useGameStore')>('../../store/useGameStore')
  return { ...actual, useGameStore: Object.assign((select: any) => select(actual.useGameStore.getState()), actual.useGameStore) }
})
const originalMedia = useMediaStore.getState()
const originalGame = useGameStore.getState()
beforeEach(() => {
  vi.clearAllMocks(); ui.hook = 0
  useGameStore.setState({ localPlayer: { ...originalGame.localPlayer, currentZoneId: 'room' }, remotePlayers: {} })
  useMediaStore.setState({
    ...originalMedia,
    isNoiseSuppressionEnabled: true,
    audioProcessorMode: 'rnnoise',
    hasUserChosenProcessorMode: true,
    rnnoiseStatus: 'fallback',
    rnnoiseError: 'worklet failed',
    rnnoiseRustStatus: 'ready',
    rnnoiseRustError: null,
  })
})
afterEach(() => { useMediaStore.setState(originalMedia); useGameStore.setState(originalGame) })
const bars = [
  ['expanded call', () => <CallControlsBar onLeaveCall={() => {}} onToggleScreenShare={() => {}} />],
  ['mini display', () => <MiniCallOverlay />],
] as const
const row = (html: string, text: string) => html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g)?.find(button => button.includes(`>${text}</span>`)) || ''

describe.each(bars)('noise suppression feedback in %s', (_, render) => {
  it('offers only RNNoise C and RNNoise Rust with no DeepFilterNet or classic DSP', () => {
    useMediaStore.setState({ rnnoiseStatus: 'ready', rnnoiseError: null })
    const html = renderToStaticMarkup(render())
    const cBtn = row(html, 'RNNoise C')
    const rustBtn = row(html, 'RNNoise Rust')
    expect(cBtn).not.toBe('')
    expect(rustBtn).not.toBe('')
    expect(html.indexOf(cBtn)).toBeLessThan(html.indexOf(rustBtn))
    expect(cBtn).toContain('aria-pressed="true"')
    expect(rustBtn).toContain('aria-pressed="false"')
    expect(html).not.toContain('DeepFilterNet')
    expect(html).not.toContain('DSP Clássico')
    expect(html).not.toContain('DSP Suave')
  })

  it('announces RNNoise C fallback to RNNoise Rust while preserving preference', () => {
    const html = renderToStaticMarkup(render())
    expect(html).toContain('RNNoise Rust ativo — fallback do RNNoise C')
    expect(row(html, 'RNNoise Rust')).toContain('aria-pressed="true"')
    expect(row(html, 'RNNoise C')).toContain('aria-pressed="false"')
    expect(html).not.toContain('Supressor de Ruído Ativo (RNNoise C)')
    expect(useMediaStore.getState().audioProcessorMode).toBe('rnnoise')
  })

  it('announces RNNoise Rust fallback to RNNoise C while preserving preference', () => {
    useMediaStore.setState({
      audioProcessorMode: 'rnnoise-rust',
      rnnoiseRustStatus: 'fallback',
      rnnoiseRustError: 'rust failed',
      rnnoiseStatus: 'ready',
    })
    const html = renderToStaticMarkup(render())
    expect(html).toContain('RNNoise C ativo — fallback do RNNoise Rust')
    expect(row(html, 'RNNoise C')).toContain('aria-pressed="true"')
    expect(row(html, 'RNNoise Rust')).toContain('aria-pressed="false"')
    expect(useMediaStore.getState().audioProcessorMode).toBe('rnnoise-rust')
  })

  it('removes the fallback notice after the neural processor recovers', () => {
    useMediaStore.setState({ rnnoiseStatus: 'ready', rnnoiseError: null })
    const html = renderToStaticMarkup(render())
    expect(html).not.toContain('fallback do RNNoise C')
    expect(row(html, 'RNNoise C')).toContain('aria-pressed="true"')
  })

  it('does not advertise fallback or an active processor when suppression is disabled', () => {
    useMediaStore.setState({ isNoiseSuppressionEnabled: false })
    const html = renderToStaticMarkup(render())
    expect(html).not.toContain('fallback do RNNoise')
    expect(row(html, 'RNNoise Rust')).not.toContain('aria-pressed="true"')
    expect(row(html, 'RNNoise C')).not.toContain('aria-pressed="true"')
    expect(html).toContain('Desligado')
  })

  it.each(['loading', 'idle', 'error'] as const)('does not mark the preferred processor active while its status is %s', status => {
    useMediaStore.setState({ rnnoiseStatus: status, rnnoiseRustStatus: 'idle' })
    const html = renderToStaticMarkup(render())
    expect(row(html, 'RNNoise C')).toContain('aria-pressed="false"')
    expect(row(html, 'RNNoise Rust')).toContain('aria-pressed="false"')
    expect(html).not.toContain('RNNoise Rust ativo — fallback do RNNoise C')
    expect(html).not.toContain('Supressor de Ruído Ativo (RNNoise C)')
  })
})

it.each(['fallback', 'error'] as const)('can retry the preferred RNNoise C processor after %s without switching preference', async status => {
  useMediaStore.setState({ rnnoiseStatus: status })
  let tree: React.ReactNode
  function Probe() { tree = CallControlsBar({ onLeaveCall() {}, onToggleScreenShare() {} }); return null }
  renderToStaticMarkup(<Probe />)
  let retry: React.ReactElement<any> | undefined
  function visit(node: React.ReactNode) {
    React.Children.forEach(node, child => {
      if (!React.isValidElement(child)) return
      const props = child.props as any
      if (child.type === 'button' && props.title === 'Tentar RNNoise C novamente') retry = child
      visit(props.children)
    })
  }
  visit(tree!)
  expect(retry).toBeDefined()
  await retry!.props.onClick()
  expect(ui.reprocess).toHaveBeenCalledOnce()
  expect(useMediaStore.getState().audioProcessorMode).toBe('rnnoise')
})
