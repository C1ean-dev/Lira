import React, { useEffect } from 'react'
import { MeetingSummaryPanel } from './collaboration/MeetingSummaryPanel'
import { WhiteboardPanel } from './collaboration/WhiteboardPanel'
import { SpaceTranscriptionProvider } from './collaboration/SpaceTranscriptionProvider'
import { useGameStore } from '../store/useGameStore'
import { useWhiteboardStore } from '../store/useWhiteboardStore'
import { useMapStore } from '../store/useMapStore'
import { TopNavBar } from './TopNavBar'
import { MapViewport } from './MapViewport'
import { AssetPalette } from '../editor/AssetPalette'
import { MiniCallOverlay } from './MiniCallOverlay'
import { FullScreenGrid } from './FullScreenGrid'
import { ChatDrawer } from './ChatDrawer'
import { CustomElementModal } from '../editor/CustomElementModal'
import { OnlineUsersMenu } from './OnlineUsersMenu'
import { DoorKnockNotification } from './DoorKnockNotification'
import { DoorKnockPrompt } from './DoorKnockPrompt'
import { SpotifyJamSideDisplay } from './spotify/SpotifyJamSideDisplay'
import { SpotifyJamModal } from './spotify/SpotifyJamModal'
import { useSpotifyPresence } from '../hooks/useSpotifyPresence'
import { SpotifyDjAudio } from './spotify/SpotifyDjAudio'
import { useSpotifyDjPlaybackSync } from '../hooks/useSpotifyDjPlaybackSync'
import { useAvatarInactivity } from '../hooks/useAvatarInactivity'
import { BedInteractionPrompt } from './BedInteractionPrompt'

interface Props {
  browsingHome?: boolean
  onHome?: () => void
  onEnterWorld?: () => void
  onOpenAvatarModal: () => void
  onOpenDigibot: () => void
  onOpenPokemonCards: () => void
  onApplyUpdate: () => void
  hasUpdate: boolean
  isUpdateReady: boolean
  isUpdating: boolean
  onDisconnect: () => void
}

export const SpaceShell: React.FC<Props> = ({
  browsingHome,
  onHome,
  onEnterWorld,
  onOpenAvatarModal,
  onOpenDigibot,
  onOpenPokemonCards,
  onApplyUpdate,
  hasUpdate,
  isUpdateReady,
  isUpdating,
  onDisconnect,
}) => {
  useSpotifyPresence()
  useSpotifyDjPlaybackSync()
  useAvatarInactivity()
  const chatOnly = useGameStore(s => s.localPlayer.chatOnly)
  const roomId = useGameStore(s => s.roomId)
  useEffect(() => {
    useWhiteboardStore.getState().selectRoom(roomId)
    useMapStore.getState().clearHistory()
    return () => useWhiteboardStore.getState().reset()
  }, [roomId])

  return (
    <SpaceTranscriptionProvider>
      <div hidden={browsingHome} className="h-full w-full">
        <div className="flex flex-row h-full w-full min-h-0 min-w-0 overflow-hidden">
          {!onEnterWorld && (
            <TopNavBar
              onHome={onHome}
              onOpenAvatarModal={onOpenAvatarModal}
              onOpenDigibot={onOpenDigibot}
              onOpenPokemonCards={onOpenPokemonCards}
              onApplyUpdate={onApplyUpdate}
              hasUpdate={hasUpdate}
              isUpdateReady={isUpdateReady}
              isUpdating={isUpdating}
              onDisconnect={onDisconnect}
            />
          )}

          <main className="relative flex-1 min-w-0 h-full overflow-hidden flex bg-lira-ground text-lira-ink">
            {!browsingHome && !onEnterWorld && <MapViewport />}
            {!onEnterWorld && <AssetPalette />}
            <ChatDrawer onEnterWorld={onEnterWorld} onBack={onEnterWorld ? onHome : undefined} />
            {!chatOnly && <MiniCallOverlay />}
          </main>
        </div>

        {!chatOnly && <FullScreenGrid />}
        {!browsingHome && <MeetingSummaryPanel />}
        <WhiteboardPanel />

        <DoorKnockNotification />
        <DoorKnockPrompt />
        <BedInteractionPrompt />

        <CustomElementModal />

        <OnlineUsersMenu />

        <SpotifyDjAudio />
        <SpotifyJamSideDisplay />
        <SpotifyJamModal />
      </div>
    </SpaceTranscriptionProvider>
  )
}
