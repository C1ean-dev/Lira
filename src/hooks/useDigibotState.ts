import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useGameStore } from '../store/useGameStore'
import { getPlayerUserId } from '../utils/userId'
import { isInDigibotCall } from '../services/bots/digimonRuntime'
import {
  getDigibotCooldowns,
  type DigibotCooldownSnapshot,
} from '../services/bots/digimonCooldowns'
import {
  getDigibotProfileState,
  getDigibotStateVersion,
  getSelectedDigimon,
  subscribeDigibotState,
  type CaughtDigimon,
  type DigibotProfileState,
  type TamerProfile,
} from '../services/bots/digimonStore'

export interface UseDigibotStateResult {
  state: DigibotProfileState
  version: number
  tamer: TamerProfile | undefined
  selectedDigimon: CaughtDigimon | undefined
  isInCall: boolean
  cooldowns: DigibotCooldownSnapshot
  now: number
}

export function useDigibotState(): UseDigibotStateResult {
  const version = useSyncExternalStore(
    subscribeDigibotState,
    getDigibotStateVersion,
    getDigibotStateVersion
  )

  const localPlayer = useGameStore((s) => s.localPlayer)
  const isInCall = useGameStore(isInDigibotCall)

  const persistentId = getPlayerUserId(localPlayer)
  const state = useMemo(() => getDigibotProfileState(persistentId), [persistentId, version])
  const tamer = state.tamers[persistentId]
  const selectedDigimon = tamer ? getSelectedDigimon(tamer) : undefined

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
