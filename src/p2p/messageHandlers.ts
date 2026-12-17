import { parseNetworkMessage } from '../validation/schemas'
import { receiveWhiteboardMessage } from '../services/whiteboardNetwork'
import { canModerateZone } from '../utils/roomPermissions'
import { receiveBoardPointer } from '../services/boardPointerNetwork'
import { applyConsumptionChange } from '../services/tabletopConsumption'
import { AtlasChunkReceiver } from '../assets/atlasChunks'
import { readAtlas, atlasDigest, decodeTransferredAtlas } from '../assets/atlasService'
import type { AtlasDocument, PersistedAtlas } from '../assets/atlasFormat'
import { NetworkMessage, PlayerMovePayload, MIN_COMPATIBLE_VERSION } from '../types/p2p'
import { isNewerVersion, normalizeVersion } from '../utils/versionUtils'
import { Player } from '../types/game'
import { useGameStore } from '../store/useGameStore'
import { autoSaveCurrentSpace, houseZoneIdForFurniture, useMapStore } from '../store/useMapStore'
import { useChatStore } from '../store/useChatStore'
import { useCustomAssetsStore } from '../store/useCustomAssetsStore'
import { useMediaStore } from '../store/useMediaStore'
import { useUpdateStore } from '../store/useUpdateStore'
import { PeerManager } from './PeerManager'
import { SuperPeerVoiceRelay } from './SuperPeerVoiceRelay'
import { PublicRoomsService } from '../services/publicRoomsService'
import { PublishedRoomsService } from '../services/publishedRoomsService'
import { MediaManager } from '../media/MediaManager'
import { resolveUniquePlayerName } from '../utils/playerName'
import { sanitizeRoomChannels } from '../utils/roomChannels'
import { useSpotifyJamStore } from '../store/useSpotifyJamStore'
import { receiveDjPlaybackMessage } from '../services/spotifyDjPlayback'
import { receiveDjRequestMessage } from '../services/spotifyDjRequests'
import { receiveDjSearchMessage } from '../services/spotifyDjSearch'
import { validDjRequestSnapshot } from '../types/spotifyDjRequests'
import { isStoppedDjSession, receiveDjStopMessage } from '../services/stopDjForEveryone'
import { DEFAULT_AVATAR, FURNITURE_CATALOG } from '../engine/Constants'
import { receiveBedInteraction } from '../services/bedInteraction'
import { receiveCallTts } from '../services/callTts'
import { isPlayerInCorridor } from '../engine/proximityCall'
import {
  canPlayerEditHouse,
  enforceHouseOwnershipOnMapSync,
  findOwnedHouseId,
  sanitizeHouseOwnerships,
  type PlayerIdentityLike,
} from '../engine/houseOwnership'
import { resolveFurnitureDimensions } from '../engine/rendering/furnitureRenderer'
import type { MapData, PlacedFurniture, PrivateZone } from '../types/map'
import { recordRejectedKnockAttempt, type VerifiedRoomControl } from './roomControl'
import { getDjPeerIdPrefix } from './djPeerId'

const receivedAtlases = new Map<string, AtlasDocument>()
const atlasChunks = new AtlasChunkReceiver()
let assetReceiveQueue: Promise<void> = Promise.resolve()
function receiveAtlas(pair: PersistedAtlas, digest: string) {
  assetReceiveQueue = assetReceiveQueue.then(async () => {
    if (typeof digest !== 'string' || await atlasDigest(pair) !== digest) throw new Error('Atlas recebido com assinatura inválida')
    let doc = receivedAtlases.get(digest)
    if (!doc) {
      doc = await readAtlas(pair)
      receivedAtlases.set(digest, doc)
      if (receivedAtlases.size > 16) receivedAtlases.delete(receivedAtlases.keys().next().value!)
    }
    await useCustomAssetsStore.getState().syncRemoteAtlas(pair, doc)
  }).catch(error => console.error('[Assets] Invalid incoming atlas:', error))
}

function isLocalPlayerMessage(senderId: string, player?: Partial<Player>, myPeerId?: string | null) {
  const state = useGameStore.getState()
  const local = state.localPlayer
  if (senderId === local.id || (myPeerId && senderId === myPeerId)) return true
  if (!player?.gameId && (player?.id === local.id || (!!myPeerId && player?.id === myPeerId))) return true
  // The canonical host ID can change hands while the former host keeps it as
  // its stable game identity. Prefer the sender's actual game identity then.
  const identity = player?.gameId || state.remotePlayers[senderId]?.gameId || player?.id || senderId
  return identity === (local.gameId || local.id)
}

function isDjMessageSource(msg: NetworkMessage, peerId: string, isHost: boolean): boolean {
  return msg.senderId === peerId || (!isHost && peerId === useGameStore.getState().connectionHostId)
}

function isOwnedDjBot(player: Player | undefined, ownerId: string): player is Player {
  return player?.isDjBot === true && player.id.startsWith('dj-') && player.djOwnerId === ownerId
}

function isGuestDjIntroduction(botId: string, ownerId: string, player: Partial<Player>): boolean {
  const { roomId, remotePlayers } = useGameStore.getState()
  const owner = remotePlayers[ownerId]
  if (!roomId || !owner || owner.isDjBot || owner.isOutdated || ownerId.startsWith('dj-')) return false
  if (player.isDjBot !== true || player.djOwnerId !== ownerId || player.id !== botId || player.gameId !== botId) return false
  const previous = remotePlayers[botId]
  if (previous && !isOwnedDjBot(previous, ownerId)) return false
  const prefix = getDjPeerIdPrefix(roomId, ownerId)
  return botId.startsWith(prefix) && /^[a-z0-9]{4,8}$/.test(botId.slice(prefix.length))
}

function isDmChatMessage(chatMsg: any): boolean {
  return Boolean(chatMsg?.recipientId) || Boolean(chatMsg?.channelId?.startsWith('dm-'))
}

function isDmStatusPayload(payload: any): boolean {
  return Boolean(payload?.recipientId) || Boolean(payload?.channelId?.startsWith('dm-'))
}

function resolveNonHostPlayerRole(previous?: Partial<Player>): Player['role'] {
  if (previous?.role && previous.role !== 'host') {
    return previous.role
  }
  return 'member'
}

function isPeerIdentityMatch(candidateId: unknown, peerId: string, remote?: Partial<Player>): boolean {
  if (typeof candidateId !== 'string' || !candidateId) return false
  return (
    candidateId === peerId ||
    (!!remote?.id && candidateId === remote.id) ||
    (!!remote?.gameId && candidateId === remote.gameId)
  )
}

function resolveModerationTarget(control: VerifiedRoomControl, peerId: string,
  { targetUserId, targetGameId }: { targetUserId?: string; targetGameId?: string }) {
  const state = useGameStore.getState()
  const sender = control.local ? state.localPlayer : state.remotePlayers[peerId]
  if (!sender) return
  const map = useMapStore.getState().mapData
  const area = sender.currentHouseId ? map.houseInteriors?.[sender.currentHouseId] : map
  const zone = area?.zones.find(item => item.id === sender.currentZoneId)
  if (!canModerateZone(control.local === true, zone, control.fingerprint)) return

  const target = [state.localPlayer, ...Object.values(state.remotePlayers)].find(player =>
    targetUserId ? player.id === targetUserId : !!targetGameId && player.gameId === targetGameId)
  if (!target || target.id === sender.id || (target.currentZoneId ?? null) !== (sender.currentZoneId ?? null) ||
    (target.currentHouseId ?? null) !== (sender.currentHouseId ?? null)) return
  return { targetUserId: target.id, adminName: sender.name }
}

function zoneAccess(zone?: Partial<PrivateZone>): string {
  return JSON.stringify([zone?.isLocked === true, zone?.allowKnock !== false, zone?.admins ?? [],
    Object.entries(zone?.moderatorIdentities ?? {}).sort(), zone?.members ?? [], zone?.authorizedPeers ?? [], zone?.knockGrants ?? []])
}

function sameZoneAccess(previous: MapData, next: MapData): boolean {
  const sameZones = (before: PrivateZone[] = [], after: PrivateZone[] = []) => {
    const current = new Map(before.map(zone => [zone.id, zone]))
    const proposed = new Map(after.map(zone => [zone.id, zone]))
    return proposed.size === after.length && [...new Set([...current.keys(), ...proposed.keys()])]
      .every(id => zoneAccess(current.get(id)) === zoneAccess(proposed.get(id)))
  }
  const houses = new Set([...Object.keys(previous.houseInteriors ?? {}), ...Object.keys(next.houseInteriors ?? {})])
  return sameZones(previous.zones, next.zones) && [...houses].every(houseId =>
    sameZones(previous.houseInteriors?.[houseId]?.zones, next.houseInteriors?.[houseId]?.zones))
}

function removesZoneAccess(map: MapData, houseId: string | null, furnitureId: string): boolean {
  const zones = houseId ? map.houseInteriors?.[houseId]?.zones : map.zones
  const linkedZone = zones?.find(zone => zone.id === houseZoneIdForFurniture(furnitureId))
  return zoneAccess(linkedZone) !== zoneAccess() || (!houseId &&
    !!map.houseInteriors?.[furnitureId]?.zones.some(zone => zoneAccess(zone) !== zoneAccess()))
}

function resolveSenderIdentity(peerId: string, msgSenderId: string | undefined, isHost: boolean): PlayerIdentityLike {
  const state = useGameStore.getState()
  const findRemote = (id?: string) => {
    if (!id) return undefined
    return (
      state.remotePlayers[id] ||
      Object.values(state.remotePlayers).find((p) => p.id === id || p.gameId === id)
    )
  }

  // On host, trust the authenticated connection peerId so guests cannot spoof senderId.
  if (isHost) {
    const remote = findRemote(peerId)
    if (remote) {
      return { id: remote.id, gameId: remote.gameId, name: remote.name }
    }
    return { id: peerId || msgSenderId || '' }
  }

  // On non-host guests, peerId is the relaying host while msgSenderId carries the original author.
  if (msgSenderId) {
    const local = state.localPlayer
    if (msgSenderId === local.id || (local.gameId && msgSenderId === local.gameId)) {
      return { id: local.id, gameId: local.gameId, name: local.name }
    }
    const author = findRemote(msgSenderId)
    if (author) {
      return { id: author.id, gameId: author.gameId, name: author.name }
    }
    return { id: msgSenderId }
  }

  const remote = findRemote(peerId)
  if (remote) {
    return { id: remote.id, gameId: remote.gameId, name: remote.name }
  }
  return { id: peerId || '' }
}

function resolveDmTargetPeerId(
  recipientId: string | undefined,
  channelId: string | undefined,
  senderPeerId: string,
  myPeerId?: string | null
): string | null {
  const state = useGameStore.getState()
  const local = state.localPlayer
  const isForHost =
    (recipientId &&
      (recipientId === local.id ||
        (!!local.gameId && recipientId === local.gameId) ||
        (!!myPeerId && recipientId === myPeerId))) ||
    (!recipientId &&
      channelId?.startsWith('dm-') &&
      (channelId.includes(local.id) ||
        (!!local.gameId && channelId.includes(local.gameId)) ||
        (!!myPeerId && channelId.includes(myPeerId))))
  if (isForHost) return null

  for (const [pid, player] of Object.entries(state.remotePlayers)) {
    if (pid === senderPeerId) continue
    if (recipientId) {
      if (pid === recipientId || player.id === recipientId || player.gameId === recipientId) {
        return pid
      }
    } else if (channelId?.startsWith('dm-')) {
      if (
        channelId.includes(pid) ||
        (player.id && channelId.includes(player.id)) ||
        (player.gameId && channelId.includes(player.gameId))
      ) {
        return pid
      }
    }
  }
  return null
}

export function processNetworkMessage(
  raw: unknown,
  peerId: string,
  isHost: boolean,
  broadcast: (msg: NetworkMessage, excludePeerId?: string) => void,
  removePeer: (peerId: string) => void,
  checkZoneCallEligibility: (remotePlayer: Player) => void,
  myPeerId?: string | null,
  onDjCallRequest?: (listenerId: string) => void,
  sendToTargetPeer?: (targetPeerId: string, msg: NetworkMessage) => boolean,
  roomControl?: VerifiedRoomControl,
) {
  const msg = parseNetworkMessage(raw)
  if (!msg) return
  const fromHost = !isHost && peerId === useGameStore.getState().connectionHostId
  switch (msg.type) {
    case 'WHITEBOARD_POINTER': {
      if (!receiveBoardPointer(msg, peerId, isHost)) return
      break
    }
    case 'WHITEBOARD_OP':
    case 'WHITEBOARD_REQUEST':
    case 'WHITEBOARD_STATE': {
      if (!receiveWhiteboardMessage(msg, peerId, isHost, myPeerId)) return
      break
    }
    case 'CALL_TTS': {
      if (!isDjMessageSource(msg, peerId, isHost)) return
      receiveCallTts(msg.senderId, msg.payload)
      break
    }
    case 'BED_INTERACTION': {
      const remote = useGameStore.getState().remotePlayers[peerId]
      const isAllowedSender = !isHost || msg.senderId === peerId ||
        remote?.gameId === msg.senderId || remote?.id === msg.senderId
      if (!isAllowedSender || !receiveBedInteraction(msg)) return
      break
    }
    // PeerManager handles these on the originating data connection.
    case 'HEARTBEAT':
    case 'HEARTBEAT_ACK':
    case 'HOST_TRANSFER':
    case 'PEER_UNREACHABLE_REPORT':
      return

    case 'VERSION_INCOMPATIBLE': {
      if (!fromHost || msg.senderId !== peerId) return
      const { minVersion, currentVersion, message } = msg.payload || {}
      const localVersion = useGameStore.getState().localPlayer.appVersion
      const requiredVersion = normalizeVersion(minVersion || MIN_COMPATIBLE_VERSION)
      if (requiredVersion && localVersion && normalizeVersion(localVersion) && !isNewerVersion(requiredVersion, localVersion)) return
      useChatStore.getState().addMessage({
        id: 'version-incompatible-warning',
        senderId: 'system',
        senderName: 'Sistema',
        channelId: 'general',
        content: message || `⚠️ Incompatibilidade de versão: este espaço exige o Lira >= v${minVersion || MIN_COMPATIBLE_VERSION} (versão recebida: ${currentVersion || 'desconhecida'}). Por favor, atualize o aplicativo.`,
        timestamp: Date.now(),
      })
      try {
        useUpdateStore.getState().setIsUpdateScreenOpen(true)
        useUpdateStore.getState().checkForUpdatesAndDownload()
      } catch {}
      setTimeout(() => {
        try {
          PeerManager.getInstance?.()?.disconnect?.()
        } catch {}
      }, 1000)
      break
    }

    case 'PLAYER_JOIN': {
      if (!fromHost && msg.senderId !== peerId &&
        !(isHost && isGuestDjIntroduction(msg.senderId, peerId, msg.payload.player))) return
      const remotePeerId = msg.senderId || msg.payload.player?.id || peerId
      // Treat fromHost as host-relayed transport; only messages originated by the host itself (senderId === peerId) are host-asserted.
      const isPeerHost = fromHost && msg.senderId === peerId
      const previous = useGameStore.getState().remotePlayers[remotePeerId]
      const incomingGameId: string | undefined =
        previous?.gameId ?? msg.payload.player?.gameId ?? msg.payload.player?.id ?? remotePeerId
      const localPlayer = useGameStore.getState().localPlayer
      const localId = localPlayer.id
      if (isLocalPlayerMessage(remotePeerId, msg.payload.player, myPeerId)) {
        return
      }

      if (incomingGameId) {
        const st = useGameStore.getState()
        for (const [key, p] of Object.entries(st.remotePlayers)) {
          if (key !== remotePeerId && (p.gameId ?? p.id) === incomingGameId) {
            if (!fromHost) return
            if (!isPeerHost && key === st.connectionHostId) return
            st.removeRemotePlayer(key)
          }
        }
      }

      const incomingName = msg.payload.player?.name || 'Player'
      const state = useGameStore.getState()
      const existingNames = [
        state.localPlayer.name,
        ...Object.values(state.remotePlayers)
          .filter((p) => p.id !== remotePeerId && (incomingGameId ? (p.gameId ?? p.id) !== incomingGameId : true))
          .map((p) => p.name),
      ]
      const resolvedName = isHost
        ? resolveUniquePlayerName(incomingName, existingNames)
        : incomingName

      const incomingPlayer = msg.payload.player || {}
      const isDj = !!incomingPlayer.isDjBot || remotePeerId.startsWith('dj-')
      const incomingVersion: string | undefined = incomingPlayer.appVersion
      const isOutdated = !isDj && (!incomingVersion || !normalizeVersion(incomingVersion) || isNewerVersion(MIN_COMPATIBLE_VERSION, incomingVersion))

      if (isOutdated) {
        const warnId = `compat-warn-${incomingGameId || remotePeerId}`
        const hasWarningInChat = useChatStore.getState().messages.some(
          (m) =>
            m.senderId === 'system' &&
            (m.id === warnId ||
              m.id === `compat-warn-${remotePeerId}` ||
              m.id === `compat-warn-${peerId}` ||
              (incomingGameId && m.id === `compat-warn-${incomingGameId}`) ||
              (resolvedName && m.content.includes(`"${resolvedName}"`)) ||
              (incomingName && m.content.includes(`"${incomingName}"`)))
        )
        if (!state.remotePlayers[remotePeerId]?.isOutdated && !hasWarningInChat) {
          useChatStore.getState().addMessage({
            id: warnId,
            senderId: 'system',
            senderName: 'Sistema',
            channelId: 'general',
            content: isPeerHost
              ? `⚠️ O Host está em uma versão desatualizada do Lira (${incomingVersion || 'desconhecida'}). Chamadas de voz e recursos de rede não funcionarão corretamente até que o Host atualize para >= v${MIN_COMPATIBLE_VERSION}.`
              : `⚠️ O participante "${resolvedName}" está em uma versão antiga do Lira (${incomingVersion || 'desconhecida'}) e não suporta o protocolo atual de colaboração e mídia. Requer atualização para >= v${MIN_COMPATIBLE_VERSION}.`,
            timestamp: Date.now(),
          })
        }

        // Envia de volta para esse par a mensagem VERSION_INCOMPATIBLE e CHAT_MESSAGE
        try {
          PeerManager.getInstance?.()?.sendVersionIncompatible?.(
            peerId || remotePeerId,
            MIN_COMPATIBLE_VERSION,
            incomingVersion || 'desconhecida',
            `⚠️ Incompatibilidade de versão: este espaço exige o Lira >= v${MIN_COMPATIBLE_VERSION}. Sua versão (${incomingVersion || 'desconhecida'}) é antiga e não suporta o protocolo atual de colaboração e mídia. Por favor, atualize o aplicativo.`
          )
        } catch {}

        // Se o nó local for o Host, fecha a conexão e remove o par desatualizado após 500ms
        if (isHost) {
          console.warn(`[P2P] Host rejeitando participante desatualizado: ${remotePeerId} (${incomingVersion || 'desconhecida'})`)
          setTimeout(() => {
            try {
              removePeer(remotePeerId)
              if (peerId && peerId !== remotePeerId) {
                removePeer(peerId)
              }
            } catch {}
          }, 500)
          return
        }
      }

      if (isPeerHost && incomingPlayer.minCompatibleVersion) {
        const localVer = state.localPlayer.appVersion || '1.0.0'
        if (isNewerVersion(incomingPlayer.minCompatibleVersion, localVer)) {
          useChatStore.getState().addMessage({
            id: `compat-local-warn-${remotePeerId}`,
            senderId: 'system',
            senderName: 'Sistema',
            channelId: 'general',
            content: `⚠️ Sua versão do Lira (v${localVer}) é anterior à versão mínima exigida pelo espaço (v${incomingPlayer.minCompatibleVersion}). Atualize seu aplicativo para conectar sem problemas.`,
            timestamp: Date.now(),
          })
          try {
            useUpdateStore.getState().setIsUpdateScreenOpen(true)
            useUpdateStore.getState().checkForUpdatesAndDownload()
          } catch {}
          setTimeout(() => {
            try {
              PeerManager.getInstance?.()?.disconnect?.()
            } catch {}
          }, 1000)
          return
        }
      }

      const player: Player = {
        x: 0, y: 0, direction: 'down', isMoving: false, avatar: { ...DEFAULT_AVATAR }, status: 'available', lastUpdated: Date.now(),
        ...incomingPlayer,
        isCameraOff: incomingPlayer.isCameraOff !== undefined ? incomingPlayer.isCameraOff : true,
        name: resolvedName,
        id: remotePeerId,
        gameId: incomingGameId,
        isHost: isPeerHost,
        appVersion: incomingVersion,
        minCompatibleVersion: isPeerHost ? incomingPlayer.minCompatibleVersion : undefined,
        isOutdated,
        role: isPeerHost ? 'host' : resolveNonHostPlayerRole(previous),
        permissions: isPeerHost ? incomingPlayer.permissions : previous?.permissions,
        isMutedByAdmin: isPeerHost
          ? incomingPlayer.isMutedByAdmin
          : (fromHost && incomingPlayer.isMutedByAdmin === true ? true : previous?.isMutedByAdmin),
      }
      useGameStore.getState().setRemotePlayer(player)
      PeerManager.getInstance().handlePeerZoneChange(remotePeerId, player.currentZoneId)
      if (!isHost) {
        PeerManager.getInstance().ensurePeerE2EESession(remotePeerId)
      }
      if (useGameStore.getState().callStates[remotePeerId] === 'failed') {
        useGameStore.getState().setCallState(remotePeerId, 'idle')
      }

      if (!isOutdated && !isHost) {
        try {
          SuperPeerVoiceRelay.getInstance().ensureVoiceRelayChannel(remotePeerId)
        } catch {}
      }

      if (isHost && resolvedName !== incomingName) {
        broadcast({
          type: 'PLAYER_UPDATE',
          senderId: remotePeerId,
          payload: {
            player: {
              ...player,
              name: resolvedName,
            },
          },
          timestamp: Date.now(),
        })
      }

      if (!isHost && incomingName.trim().toLowerCase() === state.localPlayer.name.trim().toLowerCase()) {
        const roomNames = [
          incomingName,
          ...Object.values(useGameStore.getState().remotePlayers).map((p) => p.name),
        ]
        const uniqueLocalName = resolveUniquePlayerName(state.localPlayer.name, roomNames)
        if (uniqueLocalName !== state.localPlayer.name) {
          useGameStore.getState().setLocalPlayer({ name: uniqueLocalName })
          broadcast({
            type: 'PLAYER_UPDATE',
            senderId: localId,
            payload: {
              player: {
                ...state.localPlayer,
                name: uniqueLocalName,
              },
            },
            timestamp: Date.now(),
          })
        }
      }

      if (isHost && useGameStore.getState().isRoomPublic) {
        const totalPlayers = Object.keys(useGameStore.getState().remotePlayers).length + 1
        PublicRoomsService.getInstance().updateHosting({ playerCount: totalPlayers })
        if (useGameStore.getState().isServerPublished) {
          PublishedRoomsService.getInstance().updateActiveSessionNow()
        }
      }
      checkZoneCallEligibility(player)
      if (isPlayerInCorridor(useGameStore.getState().localPlayer) || useGameStore.getState().proximityPeerIds.length > 0) {
        PeerManager.getInstance().syncProximityCalls?.()
      }
      if (isHost) broadcast({ ...msg, senderId: remotePeerId, payload: { player } }, peerId)
      break
    }

    case 'PLAYER_MOVE': {
      if (!fromHost && msg.senderId !== peerId) return
      const sender = msg.senderId || peerId
      if (isLocalPlayerMessage(sender, undefined, myPeerId)) {
        break
      }
      const payload: PlayerMovePayload = msg.payload
      const state = useGameStore.getState()
      let targetKey = state.remotePlayers[sender] ? sender : undefined
      if (!targetKey) {
        targetKey = Object.keys(state.remotePlayers).find(
          (k) => state.remotePlayers[k].id === sender || state.remotePlayers[k].gameId === sender
        )
      }
      if (targetKey) {
        state.updateRemotePlayerPosition(targetKey, payload.x, payload.y, payload.direction, payload.isMoving)
        if (isPlayerInCorridor(state.localPlayer)) {
          PeerManager.getInstance().scheduleProximitySync?.()
        }
      }
      break
    }

    case 'PLAYER_UPDATE': {
      const { localPlayer, remotePlayers } = useGameStore.getState()
      const bot = remotePlayers[msg.senderId]
      const guestDjUpdate = isHost && msg.senderId !== peerId && isOwnedDjBot(bot, peerId)
      if (!fromHost && msg.senderId !== peerId && !guestDjUpdate) return
      const localId = localPlayer.id
      const localGameId = localPlayer.gameId
      const targetPayloadPlayer = msg.payload?.player

      if (
        fromHost && (msg.senderId === localId || msg.senderId === myPeerId || (localGameId && msg.senderId === localGameId)) &&
        (targetPayloadPlayer?.id === localId || (localGameId && targetPayloadPlayer?.gameId === localGameId)) &&
        targetPayloadPlayer?.name &&
        targetPayloadPlayer.name !== localPlayer.name
      ) {
        useGameStore.getState().setLocalPlayer({ name: targetPayloadPlayer.name })
        break
      }

      if (isLocalPlayerMessage(msg.senderId || targetPayloadPlayer?.id || peerId, targetPayloadPlayer, myPeerId)) {
        return
      }
      let updated = { ...msg.payload.player }
      if (guestDjUpdate) {
        const { x, y, currentZoneId, currentHouseId } = updated
        updated = {
          x: x ?? bot.x,
          y: y ?? bot.y,
          currentZoneId: currentZoneId === undefined ? bot.currentZoneId : currentZoneId,
          currentHouseId: currentHouseId === undefined ? bot.currentHouseId : currentHouseId,
        }
      } else if (!fromHost) {
        const sender = remotePlayers[peerId]
        if (!sender) return
        updated = {
          ...updated,
          id: peerId,
          gameId: sender.gameId,
          role: resolveNonHostPlayerRole(sender),
          permissions: sender.permissions,
          isMutedByAdmin: sender.isMutedByAdmin,
          isMuted: sender.isMutedByAdmin ? true : updated.isMuted,
          isDjBot: sender.isDjBot,
          identityKey: sender.identityKey,
          isOutdated: sender.isOutdated,
          isHost: false,
          minCompatibleVersion: undefined,
        }
      }
      const targetSender = msg.senderId || updated?.id
      let existingKey = targetSender && remotePlayers[targetSender] ? targetSender : undefined
      if (!existingKey) {
        existingKey = Object.keys(remotePlayers).find(
          (k) =>
            (targetSender && (k === targetSender || remotePlayers[k].id === targetSender || remotePlayers[k].gameId === targetSender)) ||
            (!fromHost && updated?.id && (remotePlayers[k].id === updated.id || remotePlayers[k].gameId === updated.id)) ||
            (!fromHost && updated?.gameId && (remotePlayers[k].id === updated.gameId || remotePlayers[k].gameId === updated.gameId)) ||
            (!msg.senderId && k === peerId)
        )
      }
      const existing = existingKey ? remotePlayers[existingKey] : undefined
      if (existing && existingKey) {
        const isPeerHost = fromHost && existingKey === peerId && msg.senderId === peerId
        const nextMutedByAdmin = isPeerHost
          ? (updated.isMutedByAdmin ?? existing.isMutedByAdmin)
          : existing.isMutedByAdmin === true
          ? true
          : fromHost && updated.isMutedByAdmin === true
          ? true
          : existing.isMutedByAdmin
        const nextPlayer: Player = {
          ...existing,
          ...updated,
          isMuted: existing.isMutedByAdmin && !isPeerHost ? true : updated.isMuted ?? existing.isMuted,
          isMutedByAdmin: nextMutedByAdmin,
          isCameraOff: updated?.isCameraOff !== undefined ? updated.isCameraOff : (existing.isCameraOff ?? true),
          id: existingKey,
          gameId: existing.gameId,
          isHost: isPeerHost,
          role: isPeerHost ? 'host' : resolveNonHostPlayerRole(existing),
          permissions: isPeerHost ? (updated.permissions ?? existing.permissions) : existing.permissions,
          isDjBot: existing.isDjBot,
          identityKey: existing.identityKey,
          isOutdated: existing.isOutdated,
          minCompatibleVersion: isPeerHost
            ? (updated.minCompatibleVersion ?? existing.minCompatibleVersion)
            : existing.minCompatibleVersion,
        }
        useGameStore.getState().setRemotePlayer(nextPlayer)
        if (isHost) broadcast({ ...msg, senderId: existingKey, payload: { player: nextPlayer } }, peerId)
        checkZoneCallEligibility(nextPlayer)
        PeerManager.getInstance().handlePeerZoneChange(existingKey, nextPlayer.currentZoneId)
        if (!isHost) {
          PeerManager.getInstance().ensurePeerE2EESession(existingKey)
        }
        if (isPlayerInCorridor(useGameStore.getState().localPlayer) || useGameStore.getState().proximityPeerIds.length > 0) {
          PeerManager.getInstance().syncProximityCalls?.()
        }
        if (updated?.currentZoneId !== undefined) {
          useMapStore.getState().checkAndUnlockEmptyZones()
        }
      } else if (updated) {
        const fallbackKey = targetSender || peerId
        if (fallbackKey) {
          const isPeerHost = fromHost && fallbackKey === peerId && msg.senderId === peerId
          const isDj = isPeerHost ? !!updated.isDjBot : fallbackKey.startsWith('dj-')
          const fallbackOutdated = !isDj && (!updated.appVersion || !normalizeVersion(updated.appVersion) || isNewerVersion(MIN_COMPATIBLE_VERSION, updated.appVersion))
          const nextPlayer: Player = {
            ...updated,
            id: fallbackKey,
            gameId: updated.gameId || fallbackKey,
            name: updated.name || (isPeerHost ? 'Host' : 'Guest'),
            x: updated.x ?? 0,
            y: updated.y ?? 0,
            direction: updated.direction ?? 'down',
            isMoving: updated.isMoving ?? false,
            avatar: updated.avatar ? { ...DEFAULT_AVATAR, ...updated.avatar } : { ...DEFAULT_AVATAR },
            status: updated.status || 'available',
            lastUpdated: Date.now(),
            isOutdated: isPeerHost && updated.isOutdated !== undefined ? updated.isOutdated : fallbackOutdated,
            isMutedByAdmin: isPeerHost
              ? updated.isMutedByAdmin
              : fromHost && updated.isMutedByAdmin === true
              ? true
              : undefined,
            isCameraOff: updated.isCameraOff !== undefined ? updated.isCameraOff : true,
            isHost: isPeerHost,
            role: isPeerHost ? 'host' : 'member',
            permissions: isPeerHost ? updated.permissions : undefined,
            minCompatibleVersion: isPeerHost ? updated.minCompatibleVersion : undefined,
            identityKey: isPeerHost ? updated.identityKey : undefined,
            isDjBot: isDj,
          }
          useGameStore.getState().setRemotePlayer(nextPlayer)
          checkZoneCallEligibility(nextPlayer)
          PeerManager.getInstance().handlePeerZoneChange(fallbackKey, nextPlayer.currentZoneId)
          if (!isHost) {
            PeerManager.getInstance().ensurePeerE2EESession(fallbackKey)
          }
          if (isPlayerInCorridor(useGameStore.getState().localPlayer) || useGameStore.getState().proximityPeerIds.length > 0) {
            PeerManager.getInstance().syncProximityCalls?.()
          }
          if (updated.currentZoneId !== undefined) {
            useMapStore.getState().checkAndUnlockEmptyZones()
          }
        }
      }
      break
    }

    case 'PLAYER_LEAVE': {
      const targetId = msg.payload?.peerId || msg.senderId || peerId
      if (isHost && targetId !== peerId && msg.senderId === targetId &&
        isOwnedDjBot(useGameStore.getState().remotePlayers[targetId], peerId)) {
        removePeer(targetId)
        return
      }
      if (!fromHost && (targetId !== peerId || msg.senderId !== peerId)) return
      removePeer(targetId)
      break
    }

    case 'MAP_SYNC': {
      if (msg.payload.mapData) {
        const currentMap = useMapStore.getState().mapData
        const sender = resolveSenderIdentity(peerId, msg.senderId, isHost)
        let { mapData: nextMap, rejectedUnauthorizedChange } = isHost
          ? enforceHouseOwnershipOnMapSync(currentMap, msg.payload.mapData, sender)
          : { mapData: sanitizeHouseOwnerships(msg.payload.mapData), rejectedUnauthorizedChange: false }
        if ((!fromHost || !roomControl) && !sameZoneAccess(currentMap, nextMap)) {
          if (isHost) broadcast({ ...msg, senderId: myPeerId || useGameStore.getState().localPlayer.id,
            payload: { mapData: currentMap } })
          return
        }

        useMapStore.getState().setMapData(nextMap)
        if (isHost) {
          autoSaveCurrentSpace()
        }

        const local = useGameStore.getState().localPlayer
        if (
          local.currentHouseId &&
          !nextMap.furniture.some((f) => f.id === local.currentHouseId)
        ) {
          const spawnX = nextMap.spawnPoint?.x ?? Math.floor(nextMap.width / 2)
          const spawnY = nextMap.spawnPoint?.y ?? Math.floor(nextMap.height / 2)
          useMediaStore.getState().setGridCallOpen(false)
          useMapStore.getState().setActiveHouseId(null)
          useGameStore.getState().setLocalPlayer({
            x: spawnX,
            y: spawnY,
            currentHouseId: null,
            currentZoneId: null,
          })
          broadcast({
            type: 'PLAYER_UPDATE',
            senderId: local.id,
            payload: {
              player: {
                ...useGameStore.getState().localPlayer,
                x: spawnX,
                y: spawnY,
                currentHouseId: null,
                currentZoneId: null,
              },
            },
            timestamp: Date.now(),
          })
        }

        const activeHouseId = useMapStore.getState().activeHouseId
        const activeZones = activeHouseId
          ? (nextMap.houseInteriors?.[activeHouseId]?.zones || [])
          : (nextMap.zones || [])
        for (const zone of activeZones) {
          if (zone.isLocked) {
            const isAuth = useMapStore.getState().isPeerAuthorizedForZone(zone.id, local.id, local.name)
            if (!isAuth) {
              if (useGameStore.getState().myKnockStatus[zone.id] === 'approved') {
                useGameStore.getState().setMyKnockStatus(zone.id, 'idle')
              }
              if (local.currentZoneId === zone.id) {
                const mapWidth = nextMap.width || 32
                const mapHeight = nextMap.height || 24
                const doorW = Math.min(zone.width * 0.38, 2.0)
                const doorStartX = zone.x + (zone.width - doorW) / 2
                const doorCenterX = Math.round(doorStartX + doorW / 2)
                const doorX = Math.max(1, Math.min(mapWidth - 1, doorCenterX))
                const doorY = Math.min(mapHeight - 1.2, Number((zone.y + zone.height + 0.8).toFixed(1)))

                useMediaStore.getState().setGridCallOpen(false)
                useGameStore.getState().setLocalPlayer({
                  x: doorX,
                  y: doorY,
                  currentZoneId: null,
                })
                broadcast({
                  type: 'PLAYER_UPDATE',
                  senderId: local.id,
                  payload: {
                    player: {
                      ...useGameStore.getState().localPlayer,
                      x: doorX,
                      y: doorY,
                      currentZoneId: null,
                    },
                  },
                  timestamp: Date.now(),
                })
              }
            }
          }
        }

        if (isHost) {
          broadcast(
            rejectedUnauthorizedChange
              ? {
                  type: 'MAP_SYNC',
                  senderId: myPeerId || useGameStore.getState().localPlayer.id,
                  payload: { mapData: nextMap },
                  timestamp: Date.now(),
                }
              : { ...msg, payload: { mapData: nextMap } },
            rejectedUnauthorizedChange ? undefined : peerId
          )
        }
      }
      break
    }

    case 'CUSTOM_ASSETS_SYNC': {
      if (msg.payload.chunk) {
        const complete = atlasChunks.accept(peerId, msg.payload.chunk)
        if (complete) {
          assetReceiveQueue = assetReceiveQueue.then(async () => {
            const { atlas, document } = await decodeTransferredAtlas(complete)
            await useCustomAssetsStore.getState().syncRemoteAtlas(atlas, document)
          }).catch(error => console.error('[Assets] Invalid incoming atlas:', error))
        }
        break
      }
      if (msg.payload.atlas && msg.payload.digest) { receiveAtlas(msg.payload.atlas, msg.payload.digest); break }
      if (msg.payload.customAssets) {
        useCustomAssetsStore.getState().syncRemoteCustomAssets(
          msg.payload.customAssets,
          msg.payload.categories
        )
      }
      break
    }

    case 'CUSTOM_ASSET_ADD_OR_UPDATE': {
      if (msg.payload.atlas && msg.payload.digest) { receiveAtlas(msg.payload.atlas, msg.payload.digest); break }
      if (msg.payload.asset) {
        useCustomAssetsStore.getState().syncRemoteAssetAddOrUpdate(msg.payload.asset)
      }
      break
    }

    case 'CUSTOM_ASSET_DELETE': {
      if (msg.payload.id) {
        assetReceiveQueue = assetReceiveQueue.then(() => useCustomAssetsStore.getState().syncRemoteAssetDelete(msg.payload.id)).catch(error => console.error('[Assets] Delete failed:', error))
      }
      break
    }

    case 'MAP_EDIT': {
      const { action, data } = msg.payload
      const targetHouseId = data && typeof data === 'object' && 'houseId' in data ? (data.houseId ?? null) : null
      if (action === 'consume_furniture') {
        if (!data || !applyConsumptionChange(data.mapId, data.id, data.expected, targetHouseId)) return
      } else {
        const sender = resolveSenderIdentity(peerId, msg.senderId, isHost)
        const currentMap = useMapStore.getState().mapData
        if (!fromHost || !roomControl) {
          const zones = targetHouseId ? currentMap.houseInteriors?.[targetHouseId]?.zones : currentMap.zones
          if (action === 'add_zone' && zoneAccess(zones?.find(zone => zone.id === data.zone.id)) !== zoneAccess(data.zone)) return
          if (action === 'remove_zone' && zoneAccess(zones?.find(zone => zone.id === data.id)) !== zoneAccess()) return
          if (action === 'update_zone') {
            const previous = zones?.find(zone => zone.id === data.id)
            const update = data.partial || data.zone
            if (update && (update.id && update.id !== data.id || zoneAccess(previous) !== zoneAccess({ ...previous, ...update }))) return
          }
        }
        if (targetHouseId) {
          if (!canPlayerEditHouse(currentMap, targetHouseId, sender)) return
        } else if (action === 'add_furniture' && data.furniture?.id) {
          if (!canPlayerEditHouse(currentMap, data.furniture.id, sender)) return
          if (data.furniture.houseOwnerId) {
            const existingOwned = findOwnedHouseId(currentMap, data.furniture.houseOwnerId)
            if (existingOwned && existingOwned !== data.furniture.id) return
          }
        }
        if (action === 'remove_furniture') {
          if (typeof data.id === 'string') {
            if ((!targetHouseId && !canPlayerEditHouse(currentMap, data.id, sender)) ||
              ((!fromHost || !roomControl) && removesZoneAccess(currentMap, targetHouseId, data.id))) return
          } else if (data.x !== undefined && data.y !== undefined) {
            const tileX = data.x
            const tileY = data.y
            const customAssets = useCustomAssetsStore.getState().customAssets
            const matchesTile = (f: PlacedFurniture) => {
              const custom = customAssets.find((a) => a.id === f.defId)
              const def = custom || FURNITURE_CATALOG.find((cat) => cat.id === f.defId)
              const { tileW: w, tileH: h } = resolveFurnitureDimensions(f, custom, def)
              const isPointInside =
                tileX >= f.x - 0.05 &&
                tileX < f.x + w + 0.05 &&
                tileY >= f.y - 0.05 &&
                tileY < f.y + h + 0.05
              const isTileOverlap =
                Math.floor(tileX) < f.x + w &&
                Math.floor(tileX) + 1 > f.x &&
                Math.floor(tileY) < f.y + h &&
                Math.floor(tileY) + 1 > f.y
              return isPointInside || isTileOverlap
            }
            const targetMap = targetHouseId ? currentMap.houseInteriors?.[targetHouseId] : currentMap
            const matched = targetMap?.furniture.filter(matchesTile) ?? []
            if (matched.some(f => (!targetHouseId && !canPlayerEditHouse(currentMap, f.id, sender)) ||
              ((!fromHost || !roomControl) && removesZoneAccess(currentMap, targetHouseId, f.id)))) return
          }
        }
        useMapStore.getState().applyRemoteChange(() => {
          if (action === 'set_floor') {
            useMapStore.getState().setFloorTile(data.x, data.y, data.floor, targetHouseId)
          } else if (action === 'paint_floor_in_zone') {
            useMapStore.getState().paintFloorInZone(data.zoneId, data.floor, targetHouseId)
          } else if (action === 'set_wall') {
            useMapStore.getState().setWallTile(data.x, data.y, data.wall, targetHouseId)
          } else if (action === 'add_furniture') {
            useMapStore.getState().addFurniture(data.furniture, targetHouseId)
          } else if (action === 'remove_furniture') {
            if (typeof data.id === 'string') useMapStore.getState().removeFurnitureById(data.id, targetHouseId)
            else if (data.x !== undefined && data.y !== undefined) useMapStore.getState().removeFurnitureAt(data.x, data.y, targetHouseId)
          } else if (action === 'add_zone') {
            useMapStore.getState().addOrUpdateZone(data.zone, targetHouseId)
          } else if (action === 'remove_zone') {
            useMapStore.getState().removeZone(data.id, targetHouseId)
          } else if (action === 'update_zone') {
            useMapStore.getState().updateZone(data.id, data.partial || data.zone || {}, targetHouseId)
          }
        })
        if (isHost) {
          autoSaveCurrentSpace()
        }
      }
      break
    }

    case 'CHAT_MESSAGE': {
      if (PeerManager.getInstance().shouldRejectPlaintextDowngrade(peerId, msg)) return
      const chatMsg = msg.payload.message
      const state = useGameStore.getState()
      const local = state.localPlayer
      const isHostSource = fromHost

      if (isHost) {
        if (msg.senderId !== peerId) return
        if (chatMsg?.senderId === 'system' || chatMsg?.senderId === 'sistema') return
        if (chatMsg?.botId || (typeof chatMsg?.senderId === 'string' && chatMsg.senderId.startsWith('bot:'))) return
        const remote = state.remotePlayers[peerId]
        const isFriendReply = Boolean(
          chatMsg?.friendRequest &&
            (chatMsg.friendRequest.status === 'accepted' || chatMsg.friendRequest.status === 'declined')
        )
        const validAuthor =
          isPeerIdentityMatch(chatMsg?.senderId, peerId, remote) ||
          (isFriendReply && isPeerIdentityMatch(chatMsg?.friendRequest?.toUserId, peerId, remote))
        if (!validAuthor) return
      } else {
        if (chatMsg?.senderId === 'system') return
        if (chatMsg?.senderId === 'sistema' && !isHostSource) return
        if (chatMsg?.botId || (typeof chatMsg?.senderId === 'string' && chatMsg.senderId.startsWith('bot:'))) {
          const isAuthorizedBot =
            isHostSource &&
            typeof chatMsg?.botId === 'string' &&
            chatMsg?.senderId === `bot:${chatMsg.botId}` &&
            useChatStore.getState().channels.some((c) => c.id === chatMsg.channelId && c.botId === chatMsg.botId)
          if (!isAuthorizedBot) return
        }
        if (!isHostSource && msg.senderId !== peerId) return
      }

      if (chatMsg?.recipientId) {
        const isForMe =
          chatMsg.recipientId === local.id ||
          (local.gameId && chatMsg.recipientId === local.gameId) ||
          (myPeerId && chatMsg.recipientId === myPeerId)
        const isFromMe =
          chatMsg.senderId === local.id ||
          (local.gameId && chatMsg.senderId === local.gameId) ||
          (myPeerId && chatMsg.senderId === myPeerId)
        if (!isForMe && !isFromMe) {
          break
        }
      } else if (chatMsg?.channelId?.startsWith('dm-')) {
        const matchesMe =
          chatMsg.channelId.includes(local.id) ||
          (local.gameId && chatMsg.channelId.includes(local.gameId)) ||
          (myPeerId && chatMsg.channelId.includes(myPeerId))
        if (!matchesMe) {
          break
        }
      }
      useChatStore.getState().addMessage(chatMsg)
      break
    }

    case 'CHANNELS_SYNC': {
      if (!fromHost || msg.senderId !== peerId) break
      const channels = sanitizeRoomChannels(msg.payload?.channels)
      if (channels) useChatStore.getState().setRoomChannels(channels)
      break
    }

    case 'ROOM_DETAILS_SYNC': {
      if (!fromHost || msg.senderId !== peerId || !roomControl) return
      useGameStore.getState().updatePublicRoomDetails(msg.payload)
      break
    }

    case 'CHAT_MESSAGE_STATUS': {
      if (PeerManager.getInstance().shouldRejectPlaintextDowngrade(peerId, msg)) return
      if (isHost && msg.senderId !== peerId) return
      const {
        senderId,
        senderName,
        recipientId,
        messageId,
        channelId,
        status,
        upToTimestamp,
      } = msg.payload || {}
      const local = useGameStore.getState().localPlayer

      const isForMe =
        !recipientId ||
        recipientId === local.id ||
        (local.gameId && recipientId === local.gameId) ||
        (myPeerId && recipientId === myPeerId) ||
        (channelId && (channelId.includes(local.id) || (local.gameId && channelId.includes(local.gameId))))

      if (isForMe && status) {
        const chatStore = useChatStore.getState()
        if (messageId) {
          chatStore.updateMessageStatus(messageId, status)
        }
        if (senderId) {
          chatStore.updateMessagesStatusForPeer(senderId, status, upToTimestamp)
        }
        if (senderName) {
          chatStore.updateMessagesStatusForPeer(senderName, status, upToTimestamp)
        }
      }
      break
    }

    case 'REACTION': {
      useGameStore.getState().addReaction(msg.payload.reaction)
      break
    }

    case 'ROOM_LOCK_TOGGLE': {
      if (!roomControl || (!fromHost && (!isHost || msg.senderId !== peerId))) return
      const { zoneId, isLocked, houseId } = msg.payload
      const { mapData, activeHouseId } = useMapStore.getState()
      const zoneMap = houseId ? mapData.houseInteriors?.[houseId] : mapData
      const zone = zoneMap?.zones.find(item => item.id === zoneId)
      if (!zone || (!fromHost && !canModerateZone(roomControl.local === true, zone, roomControl.fingerprint))) return
      PeerManager.getInstance().handleZoneLockToggled(zoneId)
      useMapStore.getState().updateZone(zoneId, { isLocked }, houseId ?? null)
      if (!isLocked && !houseId) {
        roomControl.knocks.cancelZone(zoneId)
        const state = useGameStore.getState()
        state.setMyKnockStatus(zoneId, 'idle')
        for (const request of state.pendingKnocks) if (request.zoneId === zoneId) state.removeKnockRequest(request.id)
      }
      if ((houseId ?? null) !== activeHouseId) break

      const local = useGameStore.getState().localPlayer
      const isAuth = useMapStore.getState().isPeerAuthorizedForZone(zoneId, local.id, local.name)

      if (isLocked && !isAuth) {
        useGameStore.getState().setMyKnockStatus(zoneId, 'idle')

        if (local.currentZoneId === zoneId) {
          const zoneObj = useMapStore.getState().mapData.zones.find((z) => z.id === zoneId)
          if (zoneObj) {
            const mapWidth = useMapStore.getState().mapData.width || 32
            const mapHeight = useMapStore.getState().mapData.height || 24
            const doorW = Math.min(zoneObj.width * 0.38, 2.0)
            const doorStartX = zoneObj.x + (zoneObj.width - doorW) / 2
            const doorCenterX = Math.round(doorStartX + doorW / 2)
            const doorX = Math.max(1, Math.min(mapWidth - 1, doorCenterX))
            const doorY = Math.min(mapHeight - 1.2, Number((zoneObj.y + zoneObj.height + 0.8).toFixed(1)))

            useMediaStore.getState().setGridCallOpen(false)
            useGameStore.getState().setLocalPlayer({
              x: doorX,
              y: doorY,
              currentZoneId: null,
            })
            broadcast({
              type: 'PLAYER_UPDATE',
              senderId: local.id,
              payload: {
                player: {
                  ...useGameStore.getState().localPlayer,
                  x: doorX,
                  y: doorY,
                  currentZoneId: null,
                },
              },
              timestamp: Date.now(),
            })
          }
        }
      }

      break
    }

    case 'ROOM_KNOCK_REQUEST': {
      const knockReq = msg.payload
      if (!roomControl || (!fromHost && (!isHost || msg.senderId !== peerId))) {
        recordRejectedKnockAttempt({
          peerId,
          messageType: 'ROOM_KNOCK_REQUEST',
          reason: !roomControl ? 'unverified_context' : 'untrusted_transport',
          detail: !roomControl
            ? 'Pedido de knock sem contexto criptográfico verificado rejeitado.'
            : 'Pedido de knock rejeitado por remetente/transporte não autorizado.',
          zoneId: knockReq.zoneId,
          requesterId: knockReq.requesterId,
          requestId: knockReq.id,
        })
        return
      }
      const state = useGameStore.getState()
      const zone = useMapStore.getState().mapData.zones.find(item => item.id === knockReq.zoneId)
      if (!zone?.isLocked || zone.allowKnock === false) {
        recordRejectedKnockAttempt({
          peerId,
          messageType: 'ROOM_KNOCK_REQUEST',
          reason: 'invalid_zone_state',
          detail: 'Pedido de knock rejeitado para zona inexistente, destrancada ou que não aceita batidas.',
          zoneId: knockReq.zoneId,
          requesterId: knockReq.requesterId,
          requestId: knockReq.id,
        })
        return
      }
      if (isHost) {
        const requester = roomControl.local ? state.localPlayer : state.remotePlayers[peerId]
        if (!requester) {
          recordRejectedKnockAttempt({
            peerId,
            messageType: 'ROOM_KNOCK_REQUEST',
            reason: 'requester_mismatch',
            detail: 'Pedido de knock rejeitado: solicitante não encontrado no estado da sala.',
            zoneId: knockReq.zoneId,
            requesterId: knockReq.requesterId,
            requestId: knockReq.id,
          })
          return
        }
        if (!roomControl.local && knockReq.requesterId !== requester.id && knockReq.requesterId !== peerId) {
          recordRejectedKnockAttempt({
            peerId,
            messageType: 'ROOM_KNOCK_REQUEST',
            reason: 'requester_mismatch',
            detail: 'Pedido de knock com requesterId divergente do peer autenticado.',
            zoneId: knockReq.zoneId,
            requesterId: knockReq.requesterId,
            requestId: knockReq.id,
          })
          return
        }
        msg.payload = { id: knockReq.id, zoneId: zone.id, zoneName: zone.name, requesterId: requester.id,
          requesterName: requester.name, requesterProfilePicture: requester.profilePicture,
          requesterAvatar: requester.avatar, timestamp: Date.now() }
      }
      if (!roomControl.knocks.add(msg.payload, isHost ? roomControl.fingerprint : undefined)) {
        recordRejectedKnockAttempt({
          peerId,
          messageType: 'ROOM_KNOCK_REQUEST',
          reason: 'replay_detected',
          detail: 'Pedido de knock duplicado ou expirado rejeitado.',
          zoneId: msg.payload.zoneId,
          requesterId: msg.payload.requesterId,
          requestId: msg.payload.id,
        })
        return
      }
      if (state.localPlayer.currentZoneId === zone.id) state.addKnockRequest(msg.payload)
      break
    }

    case 'ROOM_KNOCK_RESPONSE': {
      const { requestId, zoneId, requesterId, approved } = msg.payload
      if (!roomControl || (!fromHost && (!isHost || msg.senderId !== peerId))) {
        recordRejectedKnockAttempt({
          peerId,
          messageType: 'ROOM_KNOCK_RESPONSE',
          reason: !roomControl ? 'unverified_context' : 'untrusted_transport',
          detail: !roomControl
            ? 'Resposta de knock sem contexto criptográfico verificado rejeitada.'
            : 'Resposta de knock rejeitada por remetente/transporte não autorizado.',
          zoneId,
          requesterId,
          requestId,
        })
        return
      }
      const zone = useMapStore.getState().mapData.zones.find(item => item.id === zoneId)
      if (!zone?.isLocked || zone.allowKnock === false) {
        recordRejectedKnockAttempt({
          peerId,
          messageType: 'ROOM_KNOCK_RESPONSE',
          reason: 'invalid_zone_state',
          detail: 'Resposta de knock rejeitada para zona inválida ou destrancada.',
          zoneId,
          requesterId,
          requestId,
        })
        return
      }
      const state = useGameStore.getState()
      const fingerprint = isHost ? roomControl.requesterFingerprint?.(requesterId) : undefined
      if (isHost) {
        if (!fingerprint) {
          recordRejectedKnockAttempt({
            peerId,
            messageType: 'ROOM_KNOCK_RESPONSE',
            reason: 'missing_e2ee_session',
            detail: `Sessão E2EE ausente para o solicitante ${requesterId}.`,
            zoneId,
            requesterId,
            requestId,
          })
          return
        }
        if (!canModerateZone(roomControl.local === true, zone, roomControl.fingerprint)) {
          recordRejectedKnockAttempt({
            peerId,
            messageType: 'ROOM_KNOCK_RESPONSE',
            reason: 'unauthorized_moderator',
            detail: `Remetente ${peerId} sem autoridade criptográfica de moderação na zona ${zoneId}.`,
            zoneId,
            requesterId,
            requestId,
          })
          return
        }
      }
      const answerStatus = roomControl.knocks.answerStatus(msg.payload, fingerprint)
      if (answerStatus !== 'ok') {
        const isLocalRequester = state.localPlayer.id === requesterId || (Boolean(myPeerId) && myPeerId === requesterId)
        // Late-joining peers receive host-relayed responses for knocks sent before they joined.
        if (isHost || isLocalRequester || answerStatus !== 'not_found') {
          recordRejectedKnockAttempt({
            peerId,
            messageType: 'ROOM_KNOCK_RESPONSE',
            reason: 'unbound_knock_response',
            detail: `Resposta de knock não corresponde a pedido pendente válido (${requestId}: ${answerStatus}).`,
            zoneId,
            requesterId,
            requestId,
          })
        }
        return
      }
      if (approved && fingerprint) {
        useMapStore.getState().updateZone(zoneId, { knockGrants: [...new Set([...(zone.knockGrants ?? []), fingerprint])] }, null)
        autoSaveCurrentSpace()
        broadcast({ type: 'MAP_SYNC', senderId: myPeerId || state.localPlayer.id, timestamp: Date.now(),
          payload: { mapData: useMapStore.getState().mapData } })
      }
      if (state.localPlayer.id === requesterId || myPeerId === requesterId) {
        state.setMyKnockStatus(zoneId, approved ? 'approved' : 'denied')
      }
      state.removeKnockRequest(requestId)
      break
    }

    case 'USER_AUDIO_ISOLATION': {
      if (!fromHost && msg.senderId !== peerId) return
      const { targetUserId, isSilenced } = msg.payload
      const sourceUserId = msg.senderId
      msg.payload.sourceUserId = sourceUserId
      const local = useGameStore.getState().localPlayer
      if (
        (myPeerId && myPeerId === targetUserId) ||
        local.id === targetUserId ||
        (local.gameId && local.gameId === targetUserId)
      ) {
        useMediaStore.getState().setMutuallySilencedBy(sourceUserId, isSilenced)
      }
      break
    }

    case 'ADMIN_MUTE_PARTICIPANT': {
      if (!roomControl || (!fromHost && (!isHost || msg.senderId !== peerId))) return
      if (isHost) {
        const target = resolveModerationTarget(roomControl, peerId, msg.payload)
        if (!target) return
        Object.assign(msg.payload, target)
      }
      const { targetUserId, targetGameId, mute, adminName } = msg.payload
      const local = useGameStore.getState().localPlayer

      const isTarget =
        (myPeerId && myPeerId === targetUserId) ||
        local.id === targetUserId ||
        (!targetUserId && Boolean(targetGameId) && (local.id === targetGameId || local.gameId === targetGameId))

      if (isTarget) {
        useMediaStore.getState().setMuted(mute)
        useGameStore.getState().setLocalPlayer({ isMuted: mute, isMutedByAdmin: mute })
        try {
          MediaManager.getInstance().syncMuteState(mute, mute)
        } catch {}
        useMediaStore.getState().setAdminNotice({
          message: mute
            ? `Você foi mutado pelo administrador ${adminName || 'da sala'}.`
            : `Seu microfone foi reativado pelo administrador ${adminName || 'da sala'}.`,
          type: 'mute',
        })
      }
      const remotePlayers = useGameStore.getState().remotePlayers
      for (const [rId, rPlayer] of Object.entries(remotePlayers)) {
        const matchesTarget =
          (Boolean(targetUserId) && (rId === targetUserId || rPlayer.id === targetUserId)) ||
          (!targetUserId && Boolean(targetGameId) && (rId === targetGameId || rPlayer.id === targetGameId || rPlayer.gameId === targetGameId))
        if (matchesTarget) {
          useGameStore.getState().setRemotePlayer({
            ...rPlayer,
            isMuted: mute,
            isMutedByAdmin: mute,
          })
        }
      }
      break
    }

    case 'ADMIN_DEAFEN_PARTICIPANT': {
      if (!roomControl || (!fromHost && (!isHost || msg.senderId !== peerId))) return
      if (isHost) {
        const target = resolveModerationTarget(roomControl, peerId, msg.payload)
        if (!target) return
        Object.assign(msg.payload, target)
      }
      const { targetUserId, targetGameId, deafen, adminName } = msg.payload
      const local = useGameStore.getState().localPlayer

      const isTarget =
        (myPeerId && myPeerId === targetUserId) ||
        local.id === targetUserId ||
        (!targetUserId && Boolean(targetGameId) && (local.id === targetGameId || local.gameId === targetGameId))

      if (isTarget) {
        useMediaStore.getState().setDeafened(deafen)
        useGameStore.getState().setLocalPlayer({ isDeafened: deafen })
        useMediaStore.getState().setAdminNotice({
          message: deafen
            ? `Seu áudio foi silenciado pelo administrador ${adminName || 'da sala'}.`
            : `Seu áudio foi reativado pelo administrador ${adminName || 'da sala'}.`,
          type: 'deafen',
        })
      }
      const remotePlayers = useGameStore.getState().remotePlayers
      for (const [rId, rPlayer] of Object.entries(remotePlayers)) {
        const matchesTarget =
          (Boolean(targetUserId) && (rId === targetUserId || rPlayer.id === targetUserId)) ||
          (!targetUserId && Boolean(targetGameId) && (rId === targetGameId || rPlayer.id === targetGameId || rPlayer.gameId === targetGameId))
        if (matchesTarget) {
          useGameStore.getState().setRemotePlayer({
            ...rPlayer,
            isDeafened: deafen,
          })
        }
      }
      break
    }

    case 'SPOTIFY_JAM_SYNC': {
      const { zoneId, session } = msg.payload || {}
      if (zoneId) {
        useSpotifyJamStore.getState().syncZoneJamFromPeer(zoneId, session)
      } else if (session?.zoneId) {
        useSpotifyJamStore.getState().syncZoneJamFromPeer(session.zoneId, session)
      }
      break
    }

    case 'SPOTIFY_TRACK_SHARE': {
      const { zoneId, track } = msg.payload || {}
      if (zoneId && track) {
        useSpotifyJamStore.getState().syncTrackShareFromPeer(zoneId, track)
      }
      break
    }

    case 'SPOTIFY_DJ_STOP': {
      if ((isHost && msg.senderId !== peerId) || !receiveDjStopMessage(msg)) return
      break
    }

    case 'SPOTIFY_DJ_STATUS': {
      const { zoneId, djState } = msg.payload || {}
      if (djState && (djState.requests !== undefined || djState.requestsRevision !== undefined)) {
        if (msg.senderId !== djState.djPeerId || !validDjRequestSnapshot(djState) || djState.zoneId !== zoneId
          || !isDjMessageSource(msg, peerId, isHost)) return
      }
      if (zoneId && djState?.isDjActive && isStoppedDjSession(zoneId, djState)) return
      if (zoneId) {
        useSpotifyJamStore.getState().syncDjStateFromPeer(zoneId, djState)
      }
      break
    }

    case 'SPOTIFY_DJ_COMMAND':
    case 'SPOTIFY_DJ_COMMAND_RESULT': {
      receiveDjPlaybackMessage(msg)
      break
    }

    case 'SPOTIFY_DJ_REQUEST':
    case 'SPOTIFY_DJ_REQUEST_RESULT': {
      if (!isDjMessageSource(msg, peerId, isHost) || !receiveDjRequestMessage(msg)) return
      break
    }

    case 'SPOTIFY_DJ_SEARCH':
    case 'SPOTIFY_DJ_SEARCH_ACK':
    case 'SPOTIFY_DJ_SEARCH_RESULT': {
      if (!isDjMessageSource(msg, peerId, isHost) || !receiveDjSearchMessage(msg)) return
      break
    }

    case 'DJ_CALL_REQUEST': {
      const listenerId = msg.payload?.listenerId || msg.senderId || peerId
      if (listenerId && onDjCallRequest) {
        onDjCallRequest(listenerId)
      }
      break
    }
  }

  if (
    isHost &&
    msg.type !== 'PLAYER_JOIN' &&
    msg.type !== 'PLAYER_UPDATE' &&
    msg.type !== 'MAP_SYNC' &&
    msg.type !== 'CHANNELS_SYNC' &&
    msg.type !== 'ROOM_DETAILS_SYNC'
  ) {
    if (msg.type === 'CHAT_MESSAGE' && isDmChatMessage(msg.payload?.message)) {
      const targetPeerId = resolveDmTargetPeerId(
        msg.payload.message.recipientId,
        msg.payload.message.channelId,
        peerId,
        myPeerId
      )
      if (targetPeerId) {
        sendToTargetPeer?.(targetPeerId, msg)
      }
    } else if (msg.type === 'CHAT_MESSAGE_STATUS' && isDmStatusPayload(msg.payload)) {
      const targetPeerId = resolveDmTargetPeerId(
        msg.payload.recipientId,
        msg.payload.channelId,
        peerId,
        myPeerId
      )
      if (targetPeerId) {
        sendToTargetPeer?.(targetPeerId, msg)
      }
    } else {
      const echo = msg.type === 'ROOM_LOCK_TOGGLE' || msg.type === 'ROOM_KNOCK_REQUEST' ||
        msg.type === 'ROOM_KNOCK_RESPONSE' || msg.type === 'ADMIN_MUTE_PARTICIPANT' || msg.type === 'ADMIN_DEAFEN_PARTICIPANT'
      broadcast(msg, echo ? undefined : peerId)
    }
  }
}
