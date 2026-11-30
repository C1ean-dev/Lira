import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CanvasEngine } from '../engine/CanvasEngine'
import {
  computeOffscreenPlayerIndicators,
  type OffscreenIndicatorBoxSize,
} from '../engine/camera/offscreenIndicators'
import { useGameStore } from '../store/useGameStore'
import { STATUS_META, type Player } from '../types/game'
import { PlayerAvatar } from './common/PlayerAvatar'

interface OffscreenPlayerIndicatorsProps {
  engine: CanvasEngine | null
  onSelectPlayer?: (playerId: string) => void
}

function getCandidatePlayers(
  localPlayer: Player,
  remotePlayers: Record<string, Player>
): Player[] {
  const localHouseId = localPlayer.currentHouseId ?? null
  return Object.values(remotePlayers)
    .filter((p) => {
      if (!p || p.isDjBot || p.id.startsWith('dj-')) return false
      if (p.id === localPlayer.id || (p.gameId && p.gameId === localPlayer.id)) return false
      if ((p.currentHouseId ?? null) !== localHouseId) return false
      return true
    })
    .sort((a, b) => a.id.localeCompare(b.id))
}

function haveCandidateMetadataChanged(prev: Player[], next: Player[]): boolean {
  if (prev.length !== next.length) return true
  for (let i = 0; i < prev.length; i++) {
    const a = prev[i]
    const b = next[i]
    if (
      a.id !== b.id ||
      a.name !== b.name ||
      a.status !== b.status ||
      a.profilePicture !== b.profilePicture ||
      a.avatar !== b.avatar ||
      a.profile?.avatarFrame !== b.profile?.avatarFrame ||
      (a.currentHouseId ?? null) !== (b.currentHouseId ?? null)
    ) {
      return true
    }
  }
  return false
}

export const OffscreenPlayerIndicators: React.FC<OffscreenPlayerIndicatorsProps> = ({
  engine,
  onSelectPlayer,
}) => {
  const [candidates, setCandidates] = useState<Player[]>(() => {
    const { localPlayer, remotePlayers } = useGameStore.getState()
    return getCandidatePlayers(localPlayer, remotePlayers)
  })

  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const arrowRefs = useRef<Map<string, HTMLSpanElement>>(new Map())

  useEffect(() => {
    const syncCandidates = () => {
      const { localPlayer, remotePlayers } = useGameStore.getState()
      const next = getCandidatePlayers(localPlayer, remotePlayers)
      setCandidates((prev) => (haveCandidateMetadataChanged(prev, next) ? next : prev))
    }

    syncCandidates()
    return useGameStore.subscribe(syncCandidates)
  }, [])

  const syncPositions = useCallback(() => {
    if (!engine) return
    const { localPlayer, remotePlayers } = useGameStore.getState()
    const viewport = engine.getViewportSize()

    const boxSizes: Record<string, OffscreenIndicatorBoxSize> = {}
    for (const [id, el] of itemRefs.current) {
      boxSizes[id] = {
        width: el.offsetWidth || 124,
        height: el.offsetHeight || 32,
      }
    }

    const indicators = computeOffscreenPlayerIndicators(
      engine.camera,
      viewport,
      localPlayer,
      remotePlayers,
      { boxSizes }
    )
    const byId = new Map(indicators.map((ind) => [ind.id, ind]))

    for (const [id, el] of itemRefs.current) {
      const ind = byId.get(id)
      if (ind) {
        el.style.visibility = 'visible'
        el.style.pointerEvents = 'auto'
        el.style.transform = `translate3d(${ind.x}px, ${ind.y}px, 0) translate(-50%, -50%)`
        el.dataset.visible = 'true'
        el.dataset.edge = ind.edge

        const arrowEl = arrowRefs.current.get(id)
        if (arrowEl) {
          arrowEl.style.transform = `translate(${ind.arrowOffsetX}px, ${ind.arrowOffsetY}px) translate(-50%, -50%) rotate(${ind.angleDeg}deg)`
        }
      } else {
        el.style.visibility = 'hidden'
        el.style.pointerEvents = 'none'
        el.dataset.visible = 'false'
        delete el.dataset.edge
      }
    }
  }, [engine])

  useEffect(() => {
    if (!engine) return
    syncPositions()
    return engine.onFrame(syncPositions)
  }, [engine, candidates, syncPositions])

  if (candidates.length === 0) return null

  return (
    <div
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
      aria-label="Jogadores fora da visão"
    >
      {candidates.map((player) => {
        const displayName = player.name || 'Player'
        const statusColor =
          STATUS_META[player.status || 'available']?.hexColor || '#34d399'

        return (
          <button
            key={player.id}
            ref={(el) => {
              if (el) itemRefs.current.set(player.id, el)
              else itemRefs.current.delete(player.id)
            }}
            type="button"
            data-offscreen-indicator={player.id}
            data-visible="false"
            title={`Ir até ${displayName}`}
            aria-label={`Ir até ${displayName}`}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={() => onSelectPlayer?.(player.id)}
            style={{
              left: 0,
              top: 0,
              visibility: 'hidden',
              pointerEvents: 'none',
            }}
            className="absolute flex max-w-[144px] cursor-pointer select-none items-center gap-1.5 rounded-[10px] border border-lira-rule/80 bg-lira-panel/90 px-2 py-1 text-left font-mono text-[11px] font-semibold text-lira-ink shadow-lg backdrop-blur-sm transition-colors hover:border-lira-accent hover:bg-lira-surface/95"
          >
            <PlayerAvatar
              player={player}
              size="xs"
              showStatus={false}
              className="shrink-0"
            />
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: statusColor }}
            />
            <span className="min-w-0 truncate leading-none">{displayName}</span>
            <span
              ref={(el) => {
                if (el) arrowRefs.current.set(player.id, el)
                else arrowRefs.current.delete(player.id)
              }}
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 flex h-3.5 w-3.5 items-center justify-center text-lira-accent"
            >
              <svg
                viewBox="0 0 12 12"
                className="h-3 w-3 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
              >
                <path
                  d="M11 6L2 1.5L4.2 6L2 10.5Z"
                  fill="currentColor"
                  stroke="#100c18"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </button>
        )
      })}
    </div>
  )
}
