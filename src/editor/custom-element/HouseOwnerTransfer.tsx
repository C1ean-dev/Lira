import React, { useState } from 'react'
import { ArrowRightLeft } from 'lucide-react'
import type { HouseOwnerControlProps } from './HouseConfigControls'

type Props = Pick<HouseOwnerControlProps, 'ownerId' | 'ownerName' | 'candidates' | 'onSetOwner'>

export function HouseOwnerTransfer({ ownerId, ownerName, candidates, onSetOwner }: Props) {
  const [selection, setSelection] = useState<{ from?: string; to: string }>()
  const players = candidates.filter(player => player.id !== ownerId)
  const target = selection && selection.from === ownerId
    ? players.find(player => player.id === selection.to && !player.ownedHouseId)
    : undefined
  const nameCounts = new Map<string, number>()
  for (const player of players) nameCounts.set(player.name, (nameCounts.get(player.name) ?? 0) + 1)

  return (
    <div className="flex items-center gap-1.5 text-[11px]">
      <select
        aria-label="Novo dono da casa"
        value={target?.id ?? ''}
        onChange={event => setSelection({ from: ownerId, to: event.target.value })}
        className="min-w-0 flex-1 rounded-md border border-lira-rule bg-lira-ground px-2 py-1.5 text-lira-ink"
      >
        <option value="" disabled>
          {ownerId && selection?.to === ownerId ? `Transferida para ${ownerName}` : 'Escolher novo dono'}
        </option>
        {players.map(player => (
          <option key={player.id} value={player.id} disabled={Boolean(player.ownedHouseId)}>
            {player.name}{player.isLocal ? ' (você)' : ''}
            {(nameCounts.get(player.name) ?? 0) > 1 && ` · ${player.id.slice(-6)}`}
            {player.ownedHouseId && ' (já possui casa)'}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={!target}
        onClick={() => target && onSetOwner({ ownerId: target.id, ownerName: target.name })}
        className="flex shrink-0 items-center gap-1 rounded-md bg-lira-amber px-2 py-1.5 font-bold text-lira-ground disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ArrowRightLeft className="h-3.5 w-3.5" />
        Transferir casa
      </button>
    </div>
  )
}
