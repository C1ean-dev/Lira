import React, { useEffect, useMemo, useState } from 'react'
import { Bookmark, Globe, Headphones, PhoneOff, Plus, Search, Users } from 'lucide-react'
import { FriendProfile, PublicRoomInfo } from '../../types/game'
import { useGameStore } from '../../store/useGameStore'
import { SavedSpace } from '../../store/useSavedSpacesStore'
import { useChatStore } from '../../store/useChatStore'
import { FriendsPresenceService } from '../../services/friendsPresenceService'
import { isSameParticipant } from '../../utils/userId'
import { PlayerAvatar } from '../common/PlayerAvatar'
import { LiraLogo } from '../LiraLogo'
import { TabsList, TabsTrigger } from '../ui'

export function useLobbyFriends() {
  const friends = useGameStore(s => s.friends)
  const profiles = useGameStore(s => s.friendProfiles)
  const [tick, setTick] = useState(0)
  useEffect(() => FriendsPresenceService.getInstance().subscribe(() => setTick(t => t + 1)), [])
  return useMemo(() => friends.map(id => {
    const friend = profiles[id] || { id, name: 'Amigo' }
    const presence = FriendsPresenceService.getInstance().getFriendStatus(friend)
    return {
      ...friend,
      isOnline: presence.isOnline,
      roomCode: presence.roomCode,
      roomName: presence.roomName,
      inRoom: presence.inRoom,
      status: presence.status || friend.status || 'available',
      statusText: presence.statusText || friend.statusText || 'Disponível',
    }
  }), [friends, profiles, tick])
}

export type LobbyFriend = ReturnType<typeof useLobbyFriends>[number]

function RoomIcon({ name, color, picture, label, disabled, onClick, online, current }: {
  name: string
  color?: string
  picture?: string | null
  label: string
  disabled: boolean
  onClick: () => void
  online?: boolean
  current?: boolean
}) {
  const words = name.trim().split(/\s+/)
  const initials = words.filter((_, i) => i === 0 || i === words.length - 1)
    .map(part => Array.from(part)[0]).join('').toUpperCase()
  const tint = color || 'var(--accent)'
  return (
    <button type="button" onClick={onClick} title={current ? `${name} (conectado)` : name} aria-label={label}
      aria-current={current ? 'location' : undefined} disabled={disabled}
      className={`relative grid h-10 w-10 shrink-0 place-items-center border font-display text-base font-bold transition-all hover:rounded-lg hover:brightness-125 focus-visible:outline-lira-accent disabled:opacity-50 sm:h-11 sm:w-11 ${
        current ? 'rounded-xl ring-2 ring-lira-online' : 'rounded-2xl'
      }`}
      style={{ backgroundColor: `color-mix(in srgb, ${tint} 28%, var(--surface))`, borderColor: `color-mix(in srgb, ${tint} 60%, var(--quiet-rule))` }}>
      {current && <span aria-hidden="true" className="absolute -left-2 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-lira-online" />}
      {picture ? <img src={picture} alt="" className="absolute inset-0 h-full w-full rounded-[inherit] object-cover" /> : initials || <Bookmark size={16} />}
      {online && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-lira-ground bg-lira-online" />}
    </button>
  )
}

const groupClass = 'w-full gap-1 border-0 px-0 py-1.5 text-[11px] hover:bg-lira-surface'
export function RoomRail({ publicRooms, savedSpaces, currentRoomId, join, open, reset, loading }: {
  publicRooms: PublicRoomInfo[]
  savedSpaces: SavedSpace[]
  currentRoomId?: string | null
  join: (room: PublicRoomInfo) => void
  open: (id: string) => void
  reset: () => void
  loading: boolean
}) {
  const normalizedCurrent = currentRoomId?.trim().toUpperCase() || null
  const isCurrent = (code?: string) => Boolean(normalizedCurrent && code && code.trim().toUpperCase() === normalizedCurrent)
  const currentPicture = useGameStore(s => s.roomPicture)
  const currentName = useGameStore(s => s.roomName)
  const currentColor = useGameStore(s => s.roomColor)
  const isHost = useGameStore(s => s.isHost)
  const publicRoomPicture = (room: PublicRoomInfo) => {
    if (isCurrent(room.code) && isHost) return currentPicture
    if (room.picture !== undefined) return room.picture
    if (isCurrent(room.code) && currentPicture) return currentPicture
    return savedSpaces.find(space => space.roomCode.toUpperCase() === room.code.toUpperCase())?.picture
  }
  const savedRoomPicture = (space: SavedSpace) => {
    if (isCurrent(space.roomCode) && isHost) return currentPicture
    const catalog = publicRooms.find(room => room.code.toUpperCase() === space.roomCode.toUpperCase())
    if (catalog?.picture !== undefined) return catalog.picture
    return (isCurrent(space.roomCode) && currentPicture) || space.picture
  }
  return (
    <TabsList aria-label="Início e salas" className="rail-scroll col-start-1 row-start-1 row-span-2 flex min-h-0 flex-1 flex-col justify-start gap-2 overflow-y-auto overflow-x-hidden rounded-none border-0 border-r border-lira-quiet/50 px-1 py-2">
      <TabsTrigger value="friends" onClick={reset} title="Início do Lira" aria-label="Amigos — Início do Lira"
        className="sticky top-0 z-10 h-11 w-11 shrink-0 rounded-xl border-0 bg-lira-ground p-0 hover:brightness-125 data-[state=active]:bg-lira-ground">
        <LiraLogo size={36} />
      </TabsTrigger>
      <div className="w-8 border-t border-lira-quiet" />
      <TabsTrigger value="available_rooms" aria-label={`Salas Disponíveis (Hub) · ${publicRooms.length}`} title="Salas disponíveis" className={groupClass}>
        <Globe size={15} /> {publicRooms.length}
      </TabsTrigger>
      {publicRooms.map(room => <RoomIcon key={room.code} name={isCurrent(room.code) && isHost ? currentName : room.name} color={isCurrent(room.code) && isHost ? currentColor : room.color} picture={publicRoomPicture(room)} online={room.playerCount > 0}
        current={isCurrent(room.code)} label={`Entrar em ${isCurrent(room.code) && isHost ? currentName : room.name}`} disabled={loading} onClick={() => join(room)} />)}
      <div className="w-8 border-t border-lira-quiet" />
      <TabsTrigger value="saved_rooms" aria-label={`Salas Salvas · ${savedSpaces.length}`} title="Salas salvas" className={groupClass}>
        <Bookmark size={15} /> {savedSpaces.length}
      </TabsTrigger>
      {savedSpaces.map(space => <RoomIcon key={space.id} name={space.name} color={space.color} picture={savedRoomPicture(space)}
        current={isCurrent(space.roomCode)} label={`Abrir sala salva ${space.name}`} disabled={loading} onClick={() => open(space.id)} />)}
      <TabsTrigger value="connect" title="Adicionar sala" aria-label="Adicionar sala"
        className="mt-1 h-11 w-11 shrink-0 rounded-2xl bg-lira-surface p-0 text-lira-online hover:bg-lira-online hover:text-lira-ground data-[state=active]:bg-lira-online data-[state=active]:text-lira-ground">
        <Plus size={23} />
      </TabsTrigger>
    </TabsList>
  )
}

export function CurrentRoom({ onReturn, onDisconnect }: { onReturn: () => void; onDisconnect: () => void }) {
  const name = useGameStore(s => s.roomName)
  return (
    <div className="flex items-center gap-1 border-b border-lira-quiet/60 px-2 py-1.5 text-xs">
      <button type="button" onClick={onReturn} aria-label={`Voltar para ${name}`} title={`Voltar para ${name}`}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-2 text-lira-online hover:bg-lira-surface">
        <Headphones className="shrink-0" size={16} /><span className="truncate">Voltar para {name}</span>
      </button>
      <button type="button" aria-label="Sair da sala" title="Sair da sala" onClick={onDisconnect} className="rounded-lg p-2 text-lira-error hover:bg-lira-surface"><PhoneOff size={16} /></button>
    </div>
  )
}

export function DirectMessages({ friends, selected, onChat, onHome, active, unread, expanded }: {
  friends: LobbyFriend[]
  selected?: string
  onChat: (friend: FriendProfile) => void
  onHome: () => void
  active: boolean
  unread: number
  expanded: boolean
}) {
  const [query, setQuery] = useState('')
  const lastMessage = useChatStore(s => s.getLastMessageWithFriend)
  const unreadCount = useChatStore(s => s.getUnreadCountForFriend)
  const channels = useChatStore(s => s.channels)
  const contacts: FriendProfile[] = [...friends]
  for (const channel of channels) {
    if (channel.type !== 'dm' || !channel.recipientId) continue
    if (contacts.some(person => isSameParticipant(person, channel.recipientId, channel.name))) continue
    contacts.push({ id: channel.recipientId, name: channel.name })
  }
  const conversations = contacts.filter(f => f.name.toLowerCase().includes(query.trim().toLowerCase()))
    .map(friend => ({ friend, last: lastMessage(friend), count: unreadCount(friend) }))
    .sort((a, b) => (b.last?.timestamp || 0) - (a.last?.timestamp || 0) || a.friend.name.localeCompare(b.friend.name))
  return (
    <aside aria-label="Mensagens diretas" className={`${expanded ? 'flex' : 'hidden'} z-10 col-start-2 row-start-2 min-h-0 flex-col gap-2 border-r border-lira-quiet/60 bg-lira-sidebar px-2 py-3 md:flex`}>
      <label className="mx-1 flex items-center gap-2 rounded-lg border border-lira-quiet bg-lira-ground px-2.5 py-2 text-lira-muted">
        <Search size={15} />
        <input aria-label="Buscar conversa" placeholder="Buscar conversa" value={query} onChange={e => setQuery(e.target.value)}
          className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-lira-muted" />
      </label>
      <button type="button" onClick={onHome} aria-current={active && !selected ? 'page' : undefined}
        className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-lira-muted hover:bg-lira-surface aria-[current=page]:bg-lira-surface aria-[current=page]:text-lira-ink">
        <Users size={18} /> Amigos
      </button>
      <h2 className="mx-2 mt-2 flex items-center justify-between border-t border-lira-quiet/60 pt-4 text-xs font-semibold text-lira-muted">
        Mensagens diretas {unread > 0 && <span className="rounded-full bg-lira-error px-2 text-lira-ground">{unread}</span>}
      </h2>
      <div className="min-h-0 space-y-1 overflow-y-auto">
        {conversations.map(({ friend, last, count }) => (
          <button key={friend.id} type="button" aria-label={`Mensagem para ${friend.name}`} onClick={() => onChat(friend)}
            aria-current={selected === friend.id ? 'page' : undefined}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-lira-surface aria-[current=page]:bg-lira-surface">
            <PlayerAvatar player={friend} showStatus status={friend.isOnline ? friend.status : 'offline'} size="sm" className="rounded-full" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold">{friend.name}</span>
              <span className="mt-0.5 block truncate text-[11px] text-lira-muted">{last?.content || (friend.isOnline ? friend.statusText : 'Offline')}</span>
            </span>
            {count > 0 && <span className="rounded-full bg-lira-error px-1.5 text-xs text-lira-ground">{count}</span>}
          </button>
        ))}
        {!conversations.length && <p className="px-2 py-3 text-xs leading-relaxed text-lira-muted">{query ? 'Nenhuma conversa encontrada.' : 'Seus amigos aparecerão aqui.'}</p>}
      </div>
    </aside>
  )
}
