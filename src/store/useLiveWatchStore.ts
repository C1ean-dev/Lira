import { create } from 'zustand'
import { isPlayerInCorridor } from '../engine/proximityCall'
import { Player } from '../types/game'
import { diagLog } from '../utils/diagnosticLogger'
import { useGameStore } from './useGameStore'

interface LiveWatchState {
  watching: Record<string, number>
  watch: (sharerId: string) => void
  stop: (sharerId: string) => void
}

type LiveCall = {
  localPlayer: Pick<Player, 'currentZoneId' | 'currentHouseId'>
  proximityPeerIds: readonly string[]
}

export function isWatchable(sharer: Player | undefined, { localPlayer, proximityPeerIds }: LiveCall): boolean {
  if (sharer?.isScreenSharing !== true) return false
  const localZoneId = localPlayer.currentZoneId
  if (localZoneId != null) return sharer.currentZoneId === localZoneId
  return (
    proximityPeerIds.includes(sharer.id) &&
    isPlayerInCorridor(localPlayer) &&
    isPlayerInCorridor(sharer)
  )
}

export const useLiveWatchStore = create<LiveWatchState>((set, get) => ({
  watching: {},

  watch: (sharerId) => {
    if (!sharerId || get().watching[sharerId]) return
    const game = useGameStore.getState()
    if (!isWatchable(game.remotePlayers[sharerId], game)) return
    set({ watching: { ...get().watching, [sharerId]: Date.now() } })
    diagLog('screenshare', 'watch', { sharer: sharerId, on: true }, `${sharerId}:on`)
  },

  stop: (sharerId) => {
    if (!get().watching[sharerId]) return
    const next = { ...get().watching }
    delete next[sharerId]
    set({ watching: next })
    diagLog('screenshare', 'watch', { sharer: sharerId, on: false, why: 'click' }, `${sharerId}:off`)
  },
}))

const firstFrames = new Map<string, number>()

export function noteFirstFrame(sharerId: string): void {
  const clickedAt = useLiveWatchStore.getState().watching[sharerId]
  if (!clickedAt || firstFrames.get(sharerId) === clickedAt) return
  firstFrames.set(sharerId, clickedAt)
  diagLog('screenshare', 'watch-first-frame', { sharer: sharerId, ms: Date.now() - clickedAt })
}

useGameStore.subscribe((state) => {
  const { watching } = useLiveWatchStore.getState()
  let next: Record<string, number> | null = null
  for (const sharerId in watching) {
    if (isWatchable(state.remotePlayers[sharerId], state)) continue
    next = next ?? { ...watching }
    delete next[sharerId]
    diagLog('screenshare', 'watch', { sharer: sharerId, on: false, why: 'ended' }, `${sharerId}:off`)
  }
  if (next) useLiveWatchStore.setState({ watching: next })
})
