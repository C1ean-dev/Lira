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
    rnnoiseStatus: 'error',
    rnnoiseError: 'worklet failed',
  })
})
afterEach(() => { useMediaStore.setState(originalMedia); useGameStore.setState(originalGame) })
const bars = [
  ['expanded call', () => <CallControlsBar onLeaveCall={() => {}} onToggleScreenShare={() => {}} />],
  ['mini display', () => <MiniCallOverlay />],
] as const
describe.each(bars)('noise suppression feedback in %s', (_, render) => {
  it('marks RNNoise C active once ready', () => {
    useMediaStore.setState({ rnnoiseStatus: 'ready', rnnoiseError: null })
    const html = renderToStaticMarkup(render())
    expect(html).toContain('Supressão de ruído ativa (RNNoise C)')
    expect(html).not.toContain('Tentar RNNoise C novamente')
  })

  it('announces raw audio after failure and offers a retry', () => {
    const html = renderToStaticMarkup(render())
    expect(html).toContain('O áudio do microfone segue sem o filtro.')
    expect(html).toContain('Tentar RNNoise C novamente')
    expect(html).not.toContain('Supressão de ruído ativa (RNNoise C)')
  })

  it('offers to enable suppression when it is off', () => {
    useMediaStore.setState({ isNoiseSuppressionEnabled: false })
    const html = renderToStaticMarkup(render())
    expect(html).toContain('Ativar RNNoise C')
    expect(html).toContain('Desligado')
    expect(html).not.toContain('Tentar RNNoise C novamente')
  })
})

it('can retry RNNoise C from the call controls', () => {
  let tree: React.ReactNode
  function Probe() { tree = CallControlsBar({ onLeaveCall() {}, onToggleScreenShare() {} }); return null }
  renderToStaticMarkup(<Probe />)
  let retry: React.ReactElement<any> | undefined
  function visit(node: React.ReactNode) {
    React.Children.forEach(node, child => {
      if (!React.isValidElement(child)) return
      const props = child.props as any
      if (child.type === 'button' && props.children === 'Tentar RNNoise C novamente') retry = child
      visit(props.children)
    })
  }
  visit(tree!)
  expect(retry).toBeDefined()
  retry!.props.onClick()
  expect(ui.reprocess).toHaveBeenCalledOnce()
})
