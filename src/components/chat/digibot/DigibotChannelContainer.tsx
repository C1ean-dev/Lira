import React, { useCallback } from 'react'
import { useDigibotState } from '../../../hooks/useDigibotState'
import { getCommandCooldown, type CooldownEntry } from '../../../services/bots/digimonCooldowns'
import { DigibotRpgScreen } from './DigibotRpgScreen'

export type DigibotViewMode = 'split' | 'rpg' | 'chat'

export interface DigibotChannelContainerProps {
  roomId: string | null | undefined
  playerName: string
  viewMode: DigibotViewMode
  onExecuteCommand: (command: string) => void
  onImageClick?: (image: { url: string; name: string }) => void
  children: (getActionCooldown: (command: string) => CooldownEntry | null) => React.ReactNode
}

export const DigibotChannelContainer: React.FC<DigibotChannelContainerProps> = ({
  roomId,
  playerName,
  viewMode,
  onExecuteCommand,
  onImageClick,
  children,
}) => {
  const { state, version, tamer, selectedDigimon, isInCall, cooldowns } = useDigibotState(roomId)

  const getActionCooldown = useCallback(
    (command: string) => getCommandCooldown(command, cooldowns),
    [cooldowns]
  )

  return (
    <div
      className={
        viewMode === 'split'
          ? 'flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden'
          : 'flex-1 min-h-0 flex flex-col overflow-hidden'
      }
    >
      {viewMode !== 'chat' && (
        <div
          className={
            viewMode === 'split'
              ? 'lg:w-[58%] lg:max-w-[680px] max-h-[52%] lg:max-h-none shrink-0 overflow-y-auto border-b lg:border-b-0 lg:border-r border-dashed border-lira-rule/60 bg-lira-ground/40'
              : 'flex-1 min-h-0 overflow-y-auto bg-lira-ground/40'
          }
        >
          <DigibotRpgScreen
            roomId={roomId}
            state={state}
            version={version}
            tamer={tamer}
            selectedDigimon={selectedDigimon}
            isInCall={isInCall}
            cooldowns={cooldowns}
            playerName={playerName}
            onExecuteCommand={onExecuteCommand}
            onImageClick={onImageClick}
          />
        </div>
      )}

      <div
        className={
          viewMode === 'rpg'
            ? 'hidden'
            : 'flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden'
        }
      >
        {children(getActionCooldown)}
      </div>
    </div>
  )
}
