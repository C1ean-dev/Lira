import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useGameStore } from '../store/useGameStore'
import { getPlayerUserId } from '../utils/userId'
import {
  getDigibotCooldowns,
  type DigibotCooldownSnapshot,
} from '../services/bots/digimonCooldowns'
import {
  getDigibotSpaceState,
  getDigibotStateVersion,
  getSelectedDigimon,
  subscribeDigibotState,
  type CaughtDigimon,
  type DigibotSpaceState,
  type TamerProfile,
} from '../services/bots/digimonStore'

export interface UseDigibotStateResult {
  state: DigibotSpaceState
  version: number
  tamer: TamerProfile | undefined
  selectedDigimon: CaughtDigimon | undefined
  isInCall: boolean
  cooldowns: DigibotCooldownSnapshot
  now: number
}

export function useDigibotState(roomId: string | null | undefined): UseDigibotStateResult {
  const version = useSyncExternalStore(
    subscribeDigibotState,
    getDigibotStateVersion,
    getDigibotStateVersion
  )

  const localPlayer = useGameStore((s) => s.localPlayer)
  const proximityPeerIds = useGameStore((s) => s.proximityPeerIds)
  const callStates = useGameStore((s) => s.callStates)

  const state = useMemo(() => getDigibotSpaceState(roomId), [roomId, version])
  const persistentId = getPlayerUserId(localPlayer)
  const tamer = state.tamers[persistentId] ?? state.tamers[localPlayer.id]
  const selectedDigimon = tamer ? getSelectedDigimon(tamer) : undefined

  const isInCall =
    Boolean(localPlayer.currentZoneId) ||
    proximityPeerIds.length > 0 ||
    Object.values(callStates).some((callState) => callState === 'connected')

  const [now, setNow] = useState<number>(() => Date.now())

  useEffect(() => {
    setNow(Date.now())
  }, [version])

  const cooldowns = useMemo(
    () => getDigibotCooldowns(state, tamer, now, selectedDigimon),
    [state, tamer, now, selectedDigimon, version]
  )

  const hasActiveCooldown =
    !cooldowns.care.ready ||
    !cooldowns.event.ready ||
    !cooldowns.anomaly.ready ||
    !cooldowns.battle.ready ||
    !cooldowns.recovery.ready

  useEffect(() => {
    if (!hasActiveCooldown) return
    const timer = setInterval(() => {
      setNow(Date.now())
    }, 250)
    return () => clearInterval(timer)
  }, [hasActiveCooldown])

  return {
    state,
    version,
    tamer,
    selectedDigimon,
    isInCall,
    cooldowns,
    now,
  }
}
