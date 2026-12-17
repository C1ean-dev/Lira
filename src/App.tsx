import React, { Suspense, lazy, useState, useEffect, useLayoutEffect } from 'react'
import { LobbyModal } from './components/LobbyModal'
import { ConfirmModal } from './components/ConfirmModal'
import { useGameStore } from './store/useGameStore'
import { useMediaStore } from './store/useMediaStore'
import { useChatStore } from './store/useChatStore'
import { useMapStore } from './store/useMapStore'
import { useUpdateStore, UPDATE_STALE_AFTER_MS } from './store/useUpdateStore'
import { useProfileModalStore } from './store/useProfileModalStore'
import { useRoomJoinStore } from './store/useRoomJoinStore'
import { useSpotifyJamStore } from './store/useSpotifyJamStore'
import { startAutoUpdateChecks } from './services/updateScheduler'
import { AppUpdateScreen } from './components/AppUpdateScreen'
import { idleManager } from './services/idleManager'
import { FriendsPresenceService } from './services/friendsPresenceService'
import { PeerManager } from './p2p/PeerManager'
import { MediaManager } from './media/MediaManager'
import { useMountOnFirstOpen } from './hooks/useMountOnFirstOpen'
import { markStartup, reportStartupAfterPaint } from './utils/startupTrace'
import { callNotificationService } from './services/callNotificationService'
import { handleBedInteractionShortcut } from './services/bedInteraction'
import { spaceInviteRoom } from './utils/spaceInviteLink'
import { SafetyNumberModal } from './components/security/SafetyNumberModal'
import { SecurityAlertBanner } from './components/security/SecurityAlertBanner'
import { startDigibotCallLoop } from './services/bots/digimonRuntime'

const loadSpaceShell = () => import('./components/SpaceShell').then((m) => ({ default: m.SpaceShell }))
const loadAvatarCustomizerModal = () =>
  import('./components/AvatarCustomizerModal').then((m) => ({ default: m.AvatarCustomizerModal }))
const loadAudioSettingsModal = () =>
  import('./components/AudioSettingsModal').then((m) => ({ default: m.AudioSettingsModal }))
const loadUserProfileModal = () =>
  import('./components/profile/UserProfileModal').then((m) => ({ default: m.UserProfileModal }))
const SpaceShell = lazy(loadSpaceShell)
const AvatarCustomizerModal = lazy(loadAvatarCustomizerModal)
const AudioSettingsModal = lazy(loadAudioSettingsModal)
const UserProfileModal = lazy(loadUserProfileModal)
const PersonalDigibotModal = lazy(() =>
  import('./components/chat/digibot/PersonalDigibotModal').then(m => ({ default: m.PersonalDigibotModal })))
const PokemonCardsModal = lazy(() =>
  import('./components/pokemon/PokemonCardsModal').then(m => ({ default: m.PokemonCardsModal })))

export const App: React.FC = () => {
  const [inLobby, setInLobby] = useState(true)
  const [browsingHome, setBrowsingHome] = useState(false)
  const [roomChat, setRoomChat] = useState(false)
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false)
  const [isDisconnectModalOpen, setIsDisconnectModalOpen] = useState(false)
  const [isDigibotOpen, setIsDigibotOpen] = useState(false)
  const [isPokemonCardsOpen, setIsPokemonCardsOpen] = useState(false)

  const toggleMute = useMediaStore((s) => s.toggleMute)
  const toggleCamera = useMediaStore((s) => s.toggleCamera)
  const { toggleChat } = useChatStore()
  const toggleEditor = useMapStore((s) => s.toggleEditor)

  const updateInfo = useUpdateStore((s) => s.updateInfo)
  const updateStatus = useUpdateStore((s) => s.status)
  const isUpdateScreenOpen = useUpdateStore((s) => s.isUpdateScreenOpen)
  const startInteractiveUpdate = useUpdateStore((s) => s.startInteractiveUpdate)

  useLayoutEffect(() => {
    markStartup('commit')
    reportStartupAfterPaint()
  }, [])

  const isSettingsModalOpen = useMediaStore((s) => s.isSettingsModalOpen)
  const isProfileModalOpen = useProfileModalStore((s) => s.isOpen)
  const mountAudioSettings = useMountOnFirstOpen(isSettingsModalOpen)
  const mountAvatarModal = useMountOnFirstOpen(isAvatarModalOpen)
  const mountProfileModal = useMountOnFirstOpen(isProfileModalOpen)

  useEffect(() => {
    const preload = () => {
      for (const load of [loadSpaceShell, loadAvatarCustomizerModal, loadAudioSettingsModal]) {
        load().catch(() => {})
      }
    }
    const win = window as any
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(preload)
      return () => win.cancelIdleCallback?.(id)
    }
  }, [])

  useEffect(() => startAutoUpdateChecks(), [])
  useEffect(() => startDigibotCallLoop(), [])

  useEffect(() => window.electronAPI?.onSpaceInvite?.(link => {
    useRoomJoinStore.getState().requestJoin(link)
  }), [])

  useEffect(() => {
    const updates = useUpdateStore.getState()
    if (inLobby && updates.lastCheckAt !== null) updates.checkIfDue(UPDATE_STALE_AFTER_MS)
  }, [inLobby])

  useEffect(() => {
    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      if (browsingHome || roomChat || !useGameStore.getState().roomId) return
      const target = e.target as HTMLElement | null
      const tag = target?.tagName || ''
      if (target?.isContentEditable || target?.closest?.('input, textarea, select, [role="slider"]')) {
        return
      }

      if (e.key.toLowerCase() === 'e' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (handleBedInteractionShortcut(e)) return
      }

      if (tag === 'BUTTON') {
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return
      }

      if (e.key.toLowerCase() === 'm') {
        toggleMute()
      } else if (e.key.toLowerCase() === 'v') {
        toggleCamera()
      } else if (e.key.toLowerCase() === 'c') {
        toggleChat()
      } else if (e.key.toLowerCase() === 'e') {
        if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggleEditor()
      }
    }

    window.addEventListener('keydown', handleGlobalShortcuts)
    return () => window.removeEventListener('keydown', handleGlobalShortcuts)
  }, [browsingHome, roomChat, toggleMute, toggleCamera, toggleChat, toggleEditor])

  useEffect(() => {
    const handleUnload = () => {
      PeerManager.getInstance().disconnect()
    }

    window.addEventListener('beforeunload', handleUnload)
    window.addEventListener('pagehide', handleUnload)

    return () => {
      window.removeEventListener('beforeunload', handleUnload)
      window.removeEventListener('pagehide', handleUnload)
    }
  }, [])

  useEffect(() => {
    idleManager.start()
    return () => idleManager.stop()
  }, [])

  useEffect(() => {
    FriendsPresenceService.getInstance().connectFriendsNetwork()
  }, [])

  useEffect(() => {
    callNotificationService.init()
  }, [])

  const openRoom = (destination?: 'chat') => {
    const chatFirst = destination === 'chat' || !!useGameStore.getState().localPlayer.chatOnly
    if (chatFirst) {
      const chat = useChatStore.getState()
      if (inLobby || !chat.isChatOpen) chat.setActiveChannel('general')
      chat.setChatOpen(true)
    }
    setRoomChat(chatFirst)
    setBrowsingHome(false)
    setInLobby(false)
  }

  const enterWorld = () => {
    const game = useGameStore.getState()
    if (game.localPlayer.chatOnly) {
      game.setLocalPlayer({ chatOnly: false })
      PeerManager.getInstance().sendPlayerUpdate({ chatOnly: false })
      void MediaManager.getInstance().startMedia(false, true).catch(error => {
        console.error('[Lira] Não foi possível iniciar o áudio ao entrar no mundo.', error)
      })
    }
    useChatStore.getState().setChatOpen(false)
    useMediaStore.getState().setGridCallOpen(false)
    setRoomChat(false)
  }

  const leaveSpace = () => {
    setRoomChat(false)
    useGameStore.getState().setLocalPlayer({ chatOnly: false })
    callNotificationService.clearNotification()
    PeerManager.getInstance().disconnect()
    useChatStore.getState().leaveRoomChat()
    MediaManager.getInstance().stopAllMedia()
    useGameStore.getState().setOnlineUsersOpen(false)
    useGameStore.getState().setCurrentHouseId(null)
    useMapStore.getState().setActiveHouseId(null)
    useMapStore.getState().setEditorOpen(false)
    useSpotifyJamStore.getState().clearAllJams()
    setBrowsingHome(false)
    setInLobby(true)
  }

  const handleConfirmDisconnect = () => {
    setIsDisconnectModalOpen(false)
    leaveSpace()
  }

  const pendingRoomCode = useRoomJoinStore((s) => s.pendingRoomCode)
  useEffect(() => {
    if (!pendingRoomCode || inLobby) return
    try {
      if (spaceInviteRoom(pendingRoomCode) === useGameStore.getState().roomId) {
        useRoomJoinStore.getState().clear()
        setBrowsingHome(false)
      } else leaveSpace()
    } catch { useRoomJoinStore.getState().clear() }
  }, [pendingRoomCode, inLobby])

  return (
    <div className="flex flex-col h-screen w-screen bg-lira-ground text-lira-ink overflow-hidden font-sans select-none">
      {!inLobby && (
        <Suspense fallback={null}>
          <SpaceShell
            browsingHome={browsingHome}
            onEnterWorld={roomChat ? enterWorld : undefined}
            onHome={() => setBrowsingHome(true)}
            onOpenAvatarModal={() => setIsAvatarModalOpen(true)}
            onOpenDigibot={() => setIsDigibotOpen(true)}
            onOpenPokemonCards={() => setIsPokemonCardsOpen(true)}
            onApplyUpdate={startInteractiveUpdate}
            hasUpdate={!!updateInfo?.hasUpdate}
            isUpdateReady={updateStatus === 'ready'}
            isUpdating={updateStatus === 'installing'}
            onDisconnect={() => setIsDisconnectModalOpen(true)}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>{mountAudioSettings && <AudioSettingsModal />}</Suspense>

      <Suspense fallback={null}>
        {mountAvatarModal && (
          <AvatarCustomizerModal
            isOpen={isAvatarModalOpen}
            onClose={() => setIsAvatarModalOpen(false)}
          />
        )}
      </Suspense>

      <Suspense fallback={null}>
        {mountProfileModal && (
          <UserProfileModal
            onOpenAvatarCustomizer={() => setIsAvatarModalOpen(true)}
          />
        )}
      </Suspense>

      <ConfirmModal
        isOpen={isDisconnectModalOpen}
        title="Sair do Espaço?"
        message="Você será desconectado da sessão atual, suas transmissões de áudio e vídeo serão encerradas e você retornará ao menu inicial."
        confirmText="Sim, Desconectar"
        cancelText="Permanecer no Espaço"
        variant="danger"
        icon="logout"
        onConfirm={handleConfirmDisconnect}
        onCancel={() => setIsDisconnectModalOpen(false)}
      />

      {(inLobby || browsingHome || roomChat) && (
        <LobbyModal
          onJoined={openRoom}
          onBrowseHome={roomChat && !browsingHome ? () => setBrowsingHome(true) : undefined}
          onLeaveCurrent={!inLobby ? leaveSpace : undefined}
          onDisconnect={!inLobby ? () => setIsDisconnectModalOpen(true) : undefined}
          onOpenAvatarCustomizer={() => setIsAvatarModalOpen(true)}
          onOpenDigibot={() => setIsDigibotOpen(true)}
          onApplyUpdate={startInteractiveUpdate}
          hasUpdate={!!updateInfo?.hasUpdate}
          isUpdateReady={updateStatus === 'ready'}
          isUpdating={updateStatus === 'installing'}
        />
      )}

      {isDigibotOpen && (
        <Suspense fallback={null}>
          <PersonalDigibotModal onClose={() => setIsDigibotOpen(false)} />
        </Suspense>
      )}

      {isPokemonCardsOpen && (
        <Suspense fallback={null}>
          <PokemonCardsModal onClose={() => setIsPokemonCardsOpen(false)} />
        </Suspense>
      )}

      {(isUpdateScreenOpen || updateStatus === 'installing') && (
        <AppUpdateScreen />
      )}

      <SecurityAlertBanner />
      <SafetyNumberModal />
    </div>
  )
}
export default App
