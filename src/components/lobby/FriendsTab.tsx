import React, { useState, useMemo } from 'react'
import {
  Users,
  Search,
  UserPlus,
  MessageSquare,
  ArrowRight,
  Trash2,
  Globe,
  Sparkles,
  Clock,
  AlertCircle,
} from 'lucide-react'
import { FriendProfile } from '../../types/game'
import { useGameStore } from '../../store/useGameStore'
import { useChatStore } from '../../store/useChatStore'
import { FriendsPresenceService } from '../../services/friendsPresenceService'
import { PlayerAvatar } from '../common/PlayerAvatar'
import { NameplateArtwork } from '../profile/ProfileBar'
import { MedalBadgeList } from '../profile/MedalBadgeList'
import { getNameplateStyle, resolveProfile } from '../../utils/profileUtils'
import { buildProfileTargetFromFriend, useProfileModalStore } from '../../store/useProfileModalStore'
import { Button, Input, Card } from '../ui'
import { FriendToRemove, RemoveFriendConfirmModal } from '../RemoveFriendConfirmModal'
import type { LobbyFriend } from './LobbySidebar'

interface Props {
  friendsList?: LobbyFriend[]
  onOpenChat: (friend: FriendProfile) => void
  onJoinRoom: (code: string, friendId: string) => void
  error?: string | null
  joining?: boolean
}

export const FriendsTab: React.FC<Props> = ({ friendsList = [], onOpenChat, onJoinRoom, error, joining }) => {
  const { friends, friendProfiles, localPlayer } = useGameStore()
  const {
    getUnreadCountForFriend,
    sendFriendRequest,
    getFriendRequestStatus,
  } = useChatStore()

  const [searchQuery, setSearchQuery] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)
  const [newFriendName, setNewFriendName] = useState('')
  const [addFeedback, setAddFeedback] = useState<string | null>(null)
  const [friendToRemove, setFriendToRemove] = useState<FriendToRemove | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [sendingTargetIds, setSendingTargetIds] = useState<Set<string>>(new Set())

  const filteredFriends = useMemo(() => {
    let list = friendsList
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      list = list.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          (f.statusText && f.statusText.toLowerCase().includes(q)) ||
          (f.roomName && f.roomName.toLowerCase().includes(q))
      )
    }
    return list
  }, [friendsList, searchQuery])

  const nonFriendOnlineUsers = useMemo(() => {
    if (!showAddForm) return []
    const allPresences = FriendsPresenceService.getInstance().getAllPresences()
    const myId = localPlayer.id
    const myGameId = localPlayer.gameId

    return allPresences.filter((p) => {
      if (p.userId === myId || (myGameId && p.userId === myGameId)) return false
      const isAlreadyFriend = friends.some((fid) => {
        const fp = friendProfiles[fid]
        return (
          fid === p.userId ||
          (fp?.actualUserId && fp.actualUserId === p.userId) ||
          (fp?.name && fp.name.toLowerCase() === p.name.toLowerCase())
        )
      })
      return !isAlreadyFriend
    })
  }, [friends, friendProfiles, localPlayer, friendsList, showAddForm])

  const onlineFriends = filteredFriends.filter((f) => f.isOnline)
  const offlineFriends = showAll ? filteredFriends.filter(f => !f.isOnline) : []

  const handleAddFriend = (e: React.FormEvent) => {
    e.preventDefault()
    const name = newFriendName.trim()
    if (!name) return

    const isAlreadyFriend = friends.some((id) => {
      const p = friendProfiles[id]
      return (
        id.toLowerCase() === name.toLowerCase() ||
        (p?.name && p.name.toLowerCase() === name.toLowerCase())
      )
    })
    if (isAlreadyFriend) {
      setAddFeedback('Esta pessoa já está na sua lista de amigos!')
      setTimeout(() => setAddFeedback(null), 3000)
      return
    }

    const existingReq = getFriendRequestStatus(name)
    if (existingReq?.status === 'pending') {
      setAddFeedback('Solicitação de amizade já está pendente no chat!')
      setTimeout(() => setAddFeedback(null), 3000)
      return
    }

    const allPresences = FriendsPresenceService.getInstance().getAllPresences()
    const targetPresence = allPresences.find(
      (p) =>
        p.name.toLowerCase() === name.toLowerCase() ||
        p.userId.toLowerCase() === name.toLowerCase()
    )

    const targetId = targetPresence
      ? targetPresence.userId
      : `friend-${name.toLowerCase().replace(/\s+/g, '-')}`

    sendFriendRequest({
      id: targetId,
      name,
      avatar: targetPresence?.avatar,
    })

    onOpenChat({
      id: targetId,
      name,
      avatar: targetPresence?.avatar,
      actualUserId: targetPresence?.userId,
      lastSeen: Date.now(),
      statusText: 'Solicitação enviada',
    })

    setNewFriendName('')
    setShowAddForm(false)
  }

  const renderFriend = (friend: LobbyFriend) => {
    const unread = getUnreadCountForFriend(friend)
    const profile = resolveProfile(friend.profile)
    const plate = getNameplateStyle(profile)
    return (
      <div key={friend.id} className="relative flex flex-wrap items-center gap-2 overflow-hidden rounded-lg border-b border-lira-quiet/50 px-2 py-3 hover:bg-lira-surface"
        style={plate.hasCustomNameplate ? { background: plate.background, borderColor: plate.borderColor } : undefined}>
        {plate.hasCustomNameplate && <NameplateArtwork nameplateId={plate.nameplateId} accentColor={plate.accentColor} />}
        <button type="button" title={`Ver perfil de ${friend.name}`}
          onClick={() => useProfileModalStore.getState().openProfile(buildProfileTargetFromFriend(friend), 'view')}
          className="relative flex min-w-0 flex-[1_1_10rem] items-center gap-3 text-left">
          <PlayerAvatar player={friend} showStatus status={friend.isOnline ? friend.status : 'offline'} className="rounded-full" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold">{friend.name}</span>
              <MedalBadgeList medals={profile.medals} size="xs" maxVisible={3} />
            </div>
            <div className="mt-1 truncate text-[11px] text-lira-muted">
              {friend.isOnline ? (
                <>
                  {friend.statusText} · <span className={friend.inRoom ? 'text-lira-accent' : ''}>
                    {friend.inRoom ? `Em: ${friend.roomName || 'Sala'}` : 'No Lobby / Tela Inicial'}
                  </span>
                </>
              ) : friend.lastSeen ? `Visto por último em ${new Date(friend.lastSeen).toLocaleString()}` : 'Offline'}
            </div>
          </div>
        </button>
        <div className="relative ml-auto flex items-center gap-1">
          {friend.inRoom && friend.roomCode && (
            <Button variant="secondary" size="sm" disabled={joining} title={`Entrar na sala "${friend.roomName || ''}"`}
              onClick={() => onJoinRoom(friend.roomCode!, friend.id)}>
              Entrar <ArrowRight size={14} />
            </Button>
          )}
          <Button variant={unread ? 'destructive' : 'quiet'} size="sm" onClick={() => onOpenChat(friend)}>
            <MessageSquare size={15} /><span className={unread ? '' : 'sr-only'}>{unread ? `Responder (${unread})` : 'Chat'}</span>
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setFriendToRemove({ key: friend.id, name: friend.name })}
            className="h-8 w-8 text-lira-muted hover:text-lira-error" title="Remover dos amigos">
            <Trash2 size={14} />
          </Button>
        </div>
      </div>
    )
  }

  const active = friendsList.filter(friend => friend.isOnline && friend.inRoom)
  const filterClass = 'rounded-lg px-2 py-2 text-xs font-semibold text-lira-muted hover:text-lira-ink aria-pressed:bg-lira-surface aria-pressed:text-lira-ink sm:px-3'
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-lira-panel">
      <header className="flex flex-wrap items-center gap-1 border-b border-lira-quiet/60 px-3 py-3 sm:gap-3 sm:px-6">
        <h1 className="mr-2 flex items-center gap-2 font-bold"><Users size={19} className="text-lira-accent" />Amigos</h1>
        <button type="button" className={filterClass} aria-pressed={!showAll} onClick={() => setShowAll(false)}>Online</button>
        <button type="button" className={filterClass} aria-pressed={showAll} onClick={() => setShowAll(true)}>Todos</button>
        <Button variant="primary" size="sm" aria-expanded={showAddForm} onClick={() => setShowAddForm(prev => !prev)}>
          <UserPlus size={15} />{showAddForm ? 'Fechar' : 'Adicionar amigo'}
        </Button>
      </header>
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 space-y-5 overflow-y-auto p-3 sm:p-6">
          {error && <p role="alert" className="text-sm text-lira-error">{error}</p>}
          {joining && <p role="status" className="text-sm text-lira-accent">Conectando ao espaço…</p>}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-lira-muted" size={16} />
            <Input type="search" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              aria-label="Buscar amigos por nome ou sala" placeholder="Buscar amigos por nome ou sala..." className="h-10 pl-10" />
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddFriend}
              className="p-3.5 bg-lira-ground border border-dashed border-lira-rule rounded-[12px] space-y-2.5"
            >
              <div className="flex items-center gap-1.5 font-display text-sm font-bold text-lira-accent">
                <Sparkles className="w-3.5 h-3.5 text-lira-accent" />
                <span>Adicionar amigo pelo nome</span>
              </div>

              <p className="text-[11px] font-mono text-lira-muted">
                A pessoa receberá um pedido de amizade por mensagem direta.
              </p>

              {addFeedback && (
                <div className="flex items-center gap-1.5 text-xs text-lira-amber bg-lira-amber/15 border border-lira-amber/40 rounded-[8px] p-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 text-lira-amber" />
                  <span>{addFeedback}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Input
                  type="text"
                  value={newFriendName}
                  onChange={(e) => setNewFriendName(e.target.value)}
                  placeholder="Digite o nome ou apelido do amigo..."
                  className="min-w-0 flex-[1_1_12rem]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!newFriendName.trim()}
                  className="h-9"
                >
                  Enviar solicitação
                </Button>
              </div>
            </form>
          )}

          {showAddForm && nonFriendOnlineUsers.length > 0 && (
            <Card variant="dashed" className="p-3.5 bg-lira-ground space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-lira-accent">
                <div className="flex items-center gap-1.5 font-display text-sm">
                  <Sparkles className="w-3.5 h-3.5 text-lira-accent" />
                  <span>Pessoas online ({nonFriendOnlineUsers.length})</span>
                </div>
                <span className="text-[10px] font-mono text-lira-muted font-normal">
                  Envie uma solicitação para virarem amigos
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {nonFriendOnlineUsers.map((user) => {
                  const req = getFriendRequestStatus(user.userId) || getFriendRequestStatus(user.name)
                  const isPending = req?.status === 'pending'

                  return (
                    <Card
                      key={user.userId}
                      variant="surface"
                      className="p-2.5 hover:border-lira-accent rounded-[8px] flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar
                          player={user}
                          name={user.name}
                          avatar={user.avatar}
                          profilePicture={(user as any).profilePicture}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-lira-ink truncate">
                            {user.name}
                          </div>
                          <div className="text-[10px] text-lira-muted truncate">
                            {user.inRoom ? `Em: ${user.roomName || 'Sala'}` : 'No Lobby'}
                          </div>
                        </div>
                      </div>

                      {isPending ? (
                        <Button
                          type="button"
                          variant="quiet"
                          size="xs"
                          onClick={() =>
                            onOpenChat({
                              id: user.userId,
                              name: user.name,
                              avatar: user.avatar,
                              actualUserId: user.userId,
                              lastSeen: Date.now(),
                              statusText: 'Solicitação pendente',
                            })
                          }
                          title="Abrir conversa no chat"
                        >
                          <Clock className="w-3 h-3 text-lira-accent" />
                          <span>Pendente</span>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="primary"
                          size="xs"
                          disabled={isPending || sendingTargetIds.has(user.userId)}
                          onClick={() => {
                            if (isPending || sendingTargetIds.has(user.userId)) return
                            setSendingTargetIds((prev) => new Set(prev).add(user.userId))
                            sendFriendRequest({
                              id: user.userId,
                              name: user.name,
                              avatar: user.avatar,
                            })
                            onOpenChat({
                              id: user.userId,
                              name: user.name,
                              avatar: user.avatar,
                              actualUserId: user.userId,
                              lastSeen: Date.now(),
                              statusText: 'Solicitação enviada',
                            })
                            setTimeout(() => {
                              setSendingTargetIds((prev) => {
                                const next = new Set(prev)
                                next.delete(user.userId)
                                return next
                              })
                            }, 1500)
                          }}
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Adicionar</span>
                        </Button>
                      )}
                    </Card>
                  )
                })}
              </div>
            </Card>
          )}
          {onlineFriends.length > 0 && (
            <section>
              <h2 className="mb-1 text-xs font-bold text-lira-muted">Online Agora ({onlineFriends.length})</h2>
              {onlineFriends.map(renderFriend)}
            </section>
          )}
          {offlineFriends.length > 0 && (
            <section>
              <h2 className="mb-1 text-xs font-bold text-lira-muted">Offline ({offlineFriends.length})</h2>
              {offlineFriends.map(renderFriend)}
            </section>
          )}
          {!showAddForm && !onlineFriends.length && !offlineFriends.length && (
            <div className="mx-auto flex max-w-sm flex-col items-center gap-3 py-12 text-center">
              <div className="rounded-2xl bg-lira-surface p-4 text-lira-accent"><Users size={32} /></div>
              <h2 className="font-display text-xl font-semibold">
                {!friends.length ? 'Sua lista de amigos está vazia' : searchQuery.trim() ? 'Nenhum amigo encontrado' : 'Nenhum amigo online agora'}
              </h2>
              <p className="text-xs leading-relaxed text-lira-muted">
                {!friends.length ? 'Adicione alguém pelo nome para conversar ou entrar na mesma sala.' : 'Escolha Todos para ver também quem está offline.'}
              </p>
            </div>
          )}
        </div>
        <section aria-label="Ativos agora" className="hidden w-72 shrink-0 space-y-3 overflow-y-auto border-l border-lira-quiet/60 bg-lira-sidebar p-5 xl:block 2xl:w-80">
          <h2 className="mb-5 font-display text-xl font-bold">Ativos agora</h2>
          {!active.length && <p className="text-xs leading-relaxed text-lira-muted">Quando seus amigos entrarem em uma sala, você verá a atividade deles aqui.</p>}
          {active.map(friend => (
            <div key={friend.id} className="space-y-3 rounded-xl border border-lira-quiet/60 bg-lira-panel p-3">
              <button type="button" onClick={() => onOpenChat(friend)} className="flex w-full items-center gap-3 text-xs font-semibold hover:text-lira-accent">
                <PlayerAvatar player={friend} showStatus size="sm" className="rounded-full" />
                <span className="truncate">{friend.name}</span>
              </button>
              <button type="button" disabled={joining || !friend.roomCode} onClick={() => onJoinRoom(friend.roomCode!, friend.id)}
                aria-label={`Acompanhar ${friend.name} em ${friend.roomName || 'sala'}`}
                className="flex w-full items-center gap-2 rounded-lg bg-lira-surface p-3 text-xs text-lira-accent enabled:hover:brightness-125">
                <Globe size={16} /><span className="flex-1 truncate text-left">{friend.roomName || 'Em uma sala'}</span>
                {friend.roomCode && <ArrowRight size={15} />}
              </button>
            </div>
          ))}
        </section>
      </div>
      <RemoveFriendConfirmModal friendToRemove={friendToRemove} onClose={() => setFriendToRemove(null)} />
    </div>
  )
}
