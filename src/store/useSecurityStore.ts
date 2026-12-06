import { create } from 'zustand'
import type { E2EESas } from '../crypto/sessionManager'
import { findFriendKey } from '../utils/userId'

export type PeerSecurityStatus =
  | 'pending'
  | 'encrypted'
  | 'verified'
  | 'key_changed'
  | 'mitm_blocked'
  | 'legacy'

export interface PeerSecurityState {
  peerId: string
  status: PeerSecurityStatus
  fingerprint?: string
  publicKey?: string
  sas?: E2EESas
  dtlsBound?: boolean
  mediaEncrypted?: boolean
  callDtlsVerified?: boolean
  reason?: string
  updatedAt: number
}

export interface SecurityAlert {
  id: string
  peerId: string
  reason: string
  message: string
  timestamp: number
}

export interface RejectedKnockAttempt {
  id: string
  peerId: string
  messageType: 'ROOM_KNOCK_REQUEST' | 'ROOM_KNOCK_RESPONSE'
  reason: string
  zoneId?: string
  requesterId?: string
  requestId?: string
  timestamp: number
}

export interface SecurityInspectionTarget {
  peerId: string
  displayName?: string
  candidateIds?: string[]
}

const PEER_STATUS_PRIORITY: Record<PeerSecurityStatus, number> = {
  mitm_blocked: 6,
  key_changed: 5,
  verified: 4,
  encrypted: 3,
  legacy: 2,
  pending: 1,
}

/**
 * Resolves the highest-priority PeerSecurityState across multiple possible identifiers
 * for a participant (ephemeral peerId, persistent gameId/u-id, friend key).
 */
export function resolvePeerSecurity(
  peers: Record<string, PeerSecurityState>,
  candidateIds: Array<string | undefined | null>
): PeerSecurityState | null {
  let best: PeerSecurityState | null = null
  for (const id of candidateIds) {
    if (!id) continue
    const entry = peers[id]
    if (!entry) continue
    if (!best || PEER_STATUS_PRIORITY[entry.status] > PEER_STATUS_PRIORITY[best.status]) {
      best = entry
    }
  }
  return best
}

export interface AggregatedCallSecurity {
  status: PeerSecurityStatus | 'idle'
  mediaEncryptedCount: number
  totalPeers: number
  primaryPeer: SecurityInspectionTarget | null
  lowIntegrityPeers: Array<{ peerId: string; displayName: string; reason?: string }>
}

/**
 * Aggregates security posture across a set of call or room participants.
 */
export function aggregatePeersSecurity(
  peers: Record<string, PeerSecurityState>,
  targets: Array<{ id: string; gameId?: string; name?: string }>,
  requireEncryptedMedia = false,
): AggregatedCallSecurity {
  if (targets.length === 0) {
    return {
      status: 'idle',
      mediaEncryptedCount: 0,
      totalPeers: 0,
      primaryPeer: null,
      lowIntegrityPeers: [],
    }
  }

  let hasMitmBlocked = false
  let hasKeyChanged = false
  let hasLegacy = false
  let allVerified = true
  let allEncryptedOrVerified = true
  let mediaEncryptedCount = 0
  let urgentTarget: SecurityInspectionTarget | null = null
  const lowIntegrityPeers: Array<{ peerId: string; displayName: string; reason?: string }> = []
  const firstTarget: SecurityInspectionTarget = {
    peerId: targets[0].id,
    displayName: targets[0].name,
    candidateIds: targets[0].gameId ? [targets[0].id, targets[0].gameId] : [targets[0].id],
  }

  for (const target of targets) {
    const candidateIds = target.gameId ? [target.id, target.gameId] : [target.id]
    const resolved = resolvePeerSecurity(peers, candidateIds)
    const status = resolved?.status ?? 'pending'
    if (peers[target.id]?.mediaEncrypted) {
      mediaEncryptedCount++
    }
    let addedLowIntegrity = false
    if (status === 'mitm_blocked') {
      hasMitmBlocked = true
      urgentTarget = { peerId: resolved?.peerId || target.id, displayName: target.name, candidateIds }
      lowIntegrityPeers.push({
        peerId: resolved?.peerId || target.id,
        displayName: target.name || target.id,
        reason: resolved?.reason,
      })
      addedLowIntegrity = true
    } else if (status === 'key_changed') {
      if (!hasMitmBlocked) {
        hasKeyChanged = true
        urgentTarget = { peerId: resolved?.peerId || target.id, displayName: target.name, candidateIds }
      }
      lowIntegrityPeers.push({
        peerId: resolved?.peerId || target.id,
        displayName: target.name || target.id,
        reason: resolved?.reason,
      })
      addedLowIntegrity = true
    } else if (status === 'legacy') {
      if (!hasMitmBlocked && !hasKeyChanged) {
        hasLegacy = true
        if (!urgentTarget) {
          urgentTarget = { peerId: resolved?.peerId || target.id, displayName: target.name, candidateIds }
        }
      }
      lowIntegrityPeers.push({
        peerId: resolved?.peerId || target.id,
        displayName: target.name || target.id,
        reason: resolved?.reason,
      })
      addedLowIntegrity = true
    }
    if (!addedLowIntegrity && requireEncryptedMedia && resolved && resolved.mediaEncrypted === false && resolved.reason) {
      lowIntegrityPeers.push({
        peerId: resolved.peerId || target.id,
        displayName: target.name || target.id,
        reason: resolved.reason,
      })
    }
    if (status !== 'verified') allVerified = false
    if (status !== 'verified' && status !== 'encrypted') allEncryptedOrVerified = false
  }

  let status: PeerSecurityStatus | 'idle'
  if (hasMitmBlocked) status = 'mitm_blocked'
  else if (hasKeyChanged) status = 'key_changed'
  else if (hasLegacy) status = 'legacy'
  else if (requireEncryptedMedia && mediaEncryptedCount !== targets.length) status = 'pending'
  else if (allVerified) status = 'verified'
  else if (allEncryptedOrVerified) status = 'encrypted'
  else status = 'pending'

  return {
    status,
    mediaEncryptedCount,
    totalPeers: targets.length,
    primaryPeer: urgentTarget || firstTarget,
    lowIntegrityPeers,
  }
}

export interface SecurityPeerContext {
  remotePlayers: Record<string, { id: string; gameId?: string; name?: string }>
  friends: string[]
  friendProfiles: Record<string, { id?: string; actualUserId?: string; gameId?: string; name?: string }>
}

export interface DeduplicatedSecurityPeer {
  primary: PeerSecurityState
  peerIds: string[]
  candidateIds: string[]
  label: string
  dtlsBound: boolean
  mediaEncrypted: boolean
  callDtlsVerified: boolean
}

interface SecurityPeerGroup {
  entries: PeerSecurityState[]
  fingerprints: Set<string>
  publicKeys: Set<string>
  personKeys: Set<string>
  candidateIds: Set<string>
  resolvedName: string | null
}

function hasKeyConflict(
  group: SecurityPeerGroup,
  fingerprints: Iterable<string>,
  publicKeys: Iterable<string>
): boolean {
  if (group.fingerprints.size > 0) {
    for (const fp of fingerprints) {
      if (!group.fingerprints.has(fp)) return true
    }
  }
  if (group.publicKeys.size > 0) {
    for (const pk of publicKeys) {
      if (!group.publicKeys.has(pk)) return true
    }
  }
  return false
}

function pickBetterPeerEntry(
  a: PeerSecurityState,
  b: PeerSecurityState,
  activeRoomPeerIds: Set<string>
): PeerSecurityState {
  const score = (e: PeerSecurityState): [number, number, number, number, number, number] => [
    PEER_STATUS_PRIORITY[e.status],
    (e.callDtlsVerified ? 2 : 0) + (e.mediaEncrypted ? 1 : 0),
    activeRoomPeerIds.has(e.peerId) ? 1 : 0,
    e.sas ? 1 : 0,
    e.dtlsBound ? 1 : 0,
    e.updatedAt,
  ]
  const sa = score(a)
  const sb = score(b)
  for (let i = 0; i < sa.length; i++) {
    if (sb[i] !== sa[i]) return sb[i] > sa[i] ? b : a
  }
  return a
}

function mergeIntoGroup(target: SecurityPeerGroup, source: SecurityPeerGroup): void {
  target.entries.push(...source.entries)
  for (const fp of source.fingerprints) target.fingerprints.add(fp)
  for (const pk of source.publicKeys) target.publicKeys.add(pk)
  for (const pk of source.personKeys) target.personKeys.add(pk)
  for (const cid of source.candidateIds) target.candidateIds.add(cid)
  if (!target.resolvedName && source.resolvedName) {
    target.resolvedName = source.resolvedName
  }
}

/**
 * Groups security peer entries belonging to the same person on the same PC
 * (same cryptographic key or linked room/friend participant without conflicting keys),
 * while keeping distinct PCs / changed keys separate and disambiguated.
 */
export function deduplicateSecurityPeers(
  peers: Record<string, PeerSecurityState>,
  ctx: SecurityPeerContext
): DeduplicatedSecurityPeer[] {
  const remotePlayerList = Object.values(ctx.remotePlayers)
  const activeRoomPeerIds = new Set(Object.keys(ctx.remotePlayers))
  const groups: SecurityPeerGroup[] = []

  for (const entry of Object.values(peers)) {
    const rp =
      ctx.remotePlayers[entry.peerId] ||
      remotePlayerList.find((p) => p.gameId === entry.peerId)
    const fKey = findFriendKey(ctx.friends, ctx.friendProfiles, [entry.peerId, rp?.id, rp?.gameId])
    const fp = fKey ? ctx.friendProfiles[fKey] : undefined
    const linkedRp =
      rp ||
      (fKey
        ? remotePlayerList.find((p) =>
            [fKey, fp?.id, fp?.actualUserId, fp?.gameId].some(
              (id) => Boolean(id) && (p.id === id || p.gameId === id)
            )
          )
        : undefined)

    const candidateIds = Array.from(
      new Set(
        [entry.peerId, linkedRp?.id, linkedRp?.gameId, fKey, fp?.id, fp?.actualUserId, fp?.gameId].filter(
          (id): id is string => Boolean(id)
        )
      )
    )

    const personKey = fKey
      ? `friend:${fKey}`
      : linkedRp?.gameId
      ? `user:${linkedRp.gameId}`
      : linkedRp?.id
      ? `player:${linkedRp.id}`
      : null
    const resolvedName = linkedRp?.name || fp?.name || null

    const entryFps = entry.fingerprint ? [entry.fingerprint] : []
    const entryPks = entry.publicKey ? [entry.publicKey] : []

    const matchingIndices: number[] = []
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i]
      if (hasKeyConflict(g, entryFps, entryPks)) continue
      const sameKey =
        Boolean(entry.fingerprint && g.fingerprints.has(entry.fingerprint)) ||
        Boolean(entry.publicKey && g.publicKeys.has(entry.publicKey))
      const samePerson = Boolean(personKey && g.personKeys.has(personKey))
      if (sameKey || samePerson) {
        matchingIndices.push(i)
      }
    }

    const itemGroup: SecurityPeerGroup = {
      entries: [entry],
      fingerprints: new Set(entryFps),
      publicKeys: new Set(entryPks),
      personKeys: new Set(personKey ? [personKey] : []),
      candidateIds: new Set(candidateIds),
      resolvedName,
    }

    if (matchingIndices.length === 0) {
      groups.push(itemGroup)
    } else {
      const target = groups[matchingIndices[0]]
      mergeIntoGroup(target, itemGroup)
      for (let i = matchingIndices.length - 1; i >= 1; i--) {
        const idx = matchingIndices[i]
        const other = groups[idx]
        if (!hasKeyConflict(target, other.fingerprints, other.publicKeys)) {
          mergeIntoGroup(target, other)
          groups.splice(idx, 1)
        }
      }
    }
  }

  const results: DeduplicatedSecurityPeer[] = groups.map((group) => {
    let primary = group.entries[0]
    for (let i = 1; i < group.entries.length; i++) {
      primary = pickBetterPeerEntry(primary, group.entries[i], activeRoomPeerIds)
    }
    return {
      primary,
      peerIds: group.entries.map((e) => e.peerId),
      candidateIds: Array.from(group.candidateIds),
      label: group.resolvedName || primary.peerId.slice(0, 12),
      dtlsBound: group.entries.some((e) => Boolean(e.dtlsBound)),
      mediaEncrypted: group.entries.some((e) => Boolean(e.mediaEncrypted)),
      callDtlsVerified: group.entries.some((e) => Boolean(e.callDtlsVerified)),
    }
  })

  const labelCounts = new Map<string, number>()
  for (const r of results) {
    labelCounts.set(r.label, (labelCounts.get(r.label) || 0) + 1)
  }
  for (const r of results) {
    if ((labelCounts.get(r.label) || 0) > 1 && r.primary.fingerprint) {
      r.label = `${r.label} (${r.primary.fingerprint.slice(0, 4).toUpperCase()})`
    }
  }

  return results
}

interface SecurityStore {
  localPublicKey: string | null
  localFingerprint: string | null
  peers: Record<string, PeerSecurityState>
  alerts: SecurityAlert[]
  knockRejections: RejectedKnockAttempt[]
  inspectionTarget: SecurityInspectionTarget | null

  setLocalIdentity: (publicKey: string, fingerprint: string) => void
  setPeerSecurity: (peerId: string, state: Omit<PeerSecurityState, 'peerId' | 'updatedAt'>) => void
  updatePeerMediaSecurity: (
    peerId: string,
    patch: { mediaEncrypted?: boolean; callDtlsVerified?: boolean }
  ) => void
  recordAlert: (alert: Omit<SecurityAlert, 'id' | 'timestamp'>) => void
  recordKnockRejection: (attempt: Omit<RejectedKnockAttempt, 'id' | 'timestamp'>) => void
  dismissAlert: (id: string) => void
  clearAlertsForPeer: (peerId: string) => void
  openInspection: (target: SecurityInspectionTarget) => void
  closeInspection: () => void
  clearPeer: (peerId: string) => void
  clearRoomPeers: () => void
  reset: () => void
}

export const useSecurityStore = create<SecurityStore>((set) => ({
  localPublicKey: null,
  localFingerprint: null,
  peers: {},
  alerts: [],
  knockRejections: [],
  inspectionTarget: null,

  setLocalIdentity: (localPublicKey, localFingerprint) =>
    set({ localPublicKey, localFingerprint }),

  setPeerSecurity: (peerId, next) =>
    set((state) => ({
      peers: {
        ...state.peers,
        [peerId]: {
          ...state.peers[peerId],
          peerId,
          ...next,
          updatedAt: Date.now(),
        },
      },
    })),

  updatePeerMediaSecurity: (peerId, patch) =>
    set((state) => {
      const existing = state.peers[peerId]
      if (!existing) {
        return {
          peers: {
            ...state.peers,
            [peerId]: {
              peerId,
              status: 'pending',
              ...patch,
              updatedAt: Date.now(),
            },
          },
        }
      }
      return {
        peers: {
          ...state.peers,
          [peerId]: {
            ...existing,
            ...patch,
            updatedAt: Date.now(),
          },
        },
      }
    }),

  recordAlert: (alert) =>
    set((state) => {
      const now = Date.now()
      const existingIdx = state.alerts.findIndex(
        (a) => a.peerId === alert.peerId && a.reason === alert.reason
      )
      if (existingIdx !== -1) {
        const existing = state.alerts[existingIdx]
        const remaining = state.alerts.filter((_, idx) => idx !== existingIdx)
        return {
          alerts: [
            ...remaining.slice(-19),
            {
              ...existing,
              message: alert.message,
              timestamp: now,
            },
          ],
        }
      }
      return {
        alerts: [
          ...state.alerts.slice(-19),
          {
            id: `sec-${now}-${Math.random().toString(36).slice(2, 8)}`,
            ...alert,
            timestamp: now,
          },
        ],
      }
    }),

  recordKnockRejection: (attempt) =>
    set((state) => {
      const now = Date.now()
      return {
        knockRejections: [
          ...state.knockRejections.slice(-49),
          {
            id: `knock-rej-${now}-${Math.random().toString(36).slice(2, 8)}`,
            ...attempt,
            timestamp: now,
          },
        ],
      }
    }),

  dismissAlert: (id) =>
    set((state) => ({
      alerts: state.alerts.filter((a) => a.id !== id),
    })),

  clearAlertsForPeer: (peerId) =>
    set((state) => ({
      alerts: state.alerts.filter((a) => a.peerId !== peerId),
    })),

  openInspection: (target) => set({ inspectionTarget: target }),

  closeInspection: () => set({ inspectionTarget: null }),

  clearPeer: (peerId) =>
    set((state) => {
      if (!(peerId in state.peers)) return state
      const next = { ...state.peers }
      delete next[peerId]
      return { peers: next }
    }),

  clearRoomPeers: () =>
    set((state) => {
      const next: Record<string, PeerSecurityState> = {}
      for (const [id, entry] of Object.entries(state.peers)) {
        if (id.startsWith('u-')) {
          next[id] = entry
        }
      }
      return { peers: next }
    }),

  reset: () =>
    set({
      localPublicKey: null,
      localFingerprint: null,
      peers: {},
      alerts: [],
      knockRejections: [],
      inspectionTarget: null,
    }),
}))
