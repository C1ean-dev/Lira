// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import {
  useSecurityStore,
  deduplicateSecurityPeers,
  type PeerSecurityState,
} from '../../store/useSecurityStore'
import { useGameStore } from '../../store/useGameStore'
import { SafetyNumberModal } from '../../components/security/SafetyNumberModal'

const originalGame = useGameStore.getState()

describe('SafetyNumberModal and deduplicateSecurityPeers', () => {
  beforeEach(() => {
    cleanup()
    useSecurityStore.getState().reset()
    useGameStore.setState(originalGame)
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    useSecurityStore.getState().reset()
    useGameStore.setState(originalGame)
  })

  describe('deduplicateSecurityPeers unit tests', () => {
    it('merges a friend DM entry (u-...) and room peer entry (lira-...) sharing the same PC fingerprint/publicKey and chooses active call entry as primary', () => {
      const peers: Record<string, PeerSecurityState> = {
        'u-wtfspeed000000000001': {
          peerId: 'u-wtfspeed000000000001',
          status: 'encrypted',
          publicKey: 'pub-wtf-pc1',
          fingerprint: 'aaaa1111'.repeat(8),
          sas: { code: '11111 22222 33333 44444 55555 66666', emojis: ['🛡️', '🍀', '🔥', '🍉'] },
          dtlsBound: true,
          updatedAt: 1000,
        },
        'lira-ROOM-wtf': {
          peerId: 'lira-ROOM-wtf',
          status: 'encrypted',
          publicKey: 'pub-wtf-pc1',
          fingerprint: 'aaaa1111'.repeat(8),
          sas: { code: '16680 47238 51058 58599 10356 61241', emojis: ['🛡️', '🍀', '🔥', '🍉'] },
          dtlsBound: true,
          mediaEncrypted: true,
          callDtlsVerified: true,
          updatedAt: 2000,
        },
      }

      const result = deduplicateSecurityPeers(peers, {
        remotePlayers: {
          'lira-ROOM-wtf': { id: 'lira-ROOM-wtf', gameId: 'u-wtfspeed000000000001', name: 'WTF speed' },
        },
        friends: ['u-wtfspeed000000000001'],
        friendProfiles: {
          'u-wtfspeed000000000001': {
            id: 'u-wtfspeed000000000001',
            actualUserId: 'u-wtfspeed000000000001',
            name: 'WTF speed',
          },
        },
      })

      expect(result).toHaveLength(1)
      expect(result[0].primary.peerId).toBe('lira-ROOM-wtf')
      expect(result[0].label).toBe('WTF speed')
      expect(result[0].peerIds).toEqual(
        expect.arrayContaining(['u-wtfspeed000000000001', 'lira-ROOM-wtf'])
      )
      expect(result[0].candidateIds).toEqual(
        expect.arrayContaining(['u-wtfspeed000000000001', 'lira-ROOM-wtf'])
      )
      expect(result[0].dtlsBound).toBe(true)
      expect(result[0].mediaEncrypted).toBe(true)
      expect(result[0].callDtlsVerified).toBe(true)
    })

    it('merges multiple room peer entries sharing the exact same fingerprint even if one is not linked via gameId', () => {
      const fp = 'cccc3333'.repeat(8)
      const peers: Record<string, PeerSecurityState> = {
        'lira-ROOM-clean-stale': {
          peerId: 'lira-ROOM-clean-stale',
          status: 'encrypted',
          publicKey: 'pub-clean-pc1',
          fingerprint: fp,
          dtlsBound: true,
          updatedAt: 1000,
        },
        'lira-ROOM-clean-active': {
          peerId: 'lira-ROOM-clean-active',
          status: 'encrypted',
          publicKey: 'pub-clean-pc1',
          fingerprint: fp,
          dtlsBound: true,
          mediaEncrypted: true,
          updatedAt: 2000,
        },
      }

      const result = deduplicateSecurityPeers(peers, {
        remotePlayers: {
          'lira-ROOM-clean-active': { id: 'lira-ROOM-clean-active', name: 'clean #3' },
        },
        friends: [],
        friendProfiles: {},
      })

      expect(result).toHaveLength(1)
      expect(result[0].primary.peerId).toBe('lira-ROOM-clean-active')
      expect(result[0].label).toBe('clean #3')
      expect(result[0].peerIds).toEqual(
        expect.arrayContaining(['lira-ROOM-clean-stale', 'lira-ROOM-clean-active'])
      )
    })

    it('merges a pending room peer entry (no key yet) with an encrypted friend entry for the same person', () => {
      const peers: Record<string, PeerSecurityState> = {
        'lira-ROOM-ann': {
          peerId: 'lira-ROOM-ann',
          status: 'pending',
          updatedAt: 2000,
        },
        'u-ann00000000000000001': {
          peerId: 'u-ann00000000000000001',
          status: 'encrypted',
          publicKey: 'pub-ann',
          fingerprint: 'dddd4444'.repeat(8),
          sas: { code: '99999 88888 77777 66666 55555 44444', emojis: ['🔑', '🛡️', '🌙', '⭐'] },
          updatedAt: 1000,
        },
      }

      const result = deduplicateSecurityPeers(peers, {
        remotePlayers: {
          'lira-ROOM-ann': { id: 'lira-ROOM-ann', gameId: 'u-ann00000000000000001', name: 'Ann' },
        },
        friends: ['u-ann00000000000000001'],
        friendProfiles: {
          'u-ann00000000000000001': {
            id: 'u-ann00000000000000001',
            actualUserId: 'u-ann00000000000000001',
            name: 'Ann',
          },
        },
      })

      expect(result).toHaveLength(1)
      expect(result[0].primary.peerId).toBe('u-ann00000000000000001')
      expect(result[0].label).toBe('Ann')
      expect(result[0].peerIds).toEqual(
        expect.arrayContaining(['lira-ROOM-ann', 'u-ann00000000000000001'])
      )
    })

    it('does NOT merge two entries for the same person with different fingerprints and disambiguates labels', () => {
      const peers: Record<string, PeerSecurityState> = {
        'u-bob00000000000000001': {
          peerId: 'u-bob00000000000000001',
          status: 'encrypted',
          publicKey: 'pub-bob-pc1',
          fingerprint: 'aaaa1111'.repeat(8),
          updatedAt: 1000,
        },
        'lira-ROOM-bob-pc2': {
          peerId: 'lira-ROOM-bob-pc2',
          status: 'encrypted',
          publicKey: 'pub-bob-pc2',
          fingerprint: 'bbbb2222'.repeat(8),
          updatedAt: 2000,
        },
      }

      const result = deduplicateSecurityPeers(peers, {
        remotePlayers: {
          'lira-ROOM-bob-pc2': { id: 'lira-ROOM-bob-pc2', gameId: 'u-bob00000000000000001', name: 'Bob' },
        },
        friends: ['u-bob00000000000000001'],
        friendProfiles: {
          'u-bob00000000000000001': {
            id: 'u-bob00000000000000001',
            actualUserId: 'u-bob00000000000000001',
            name: 'Bob',
          },
        },
      })

      expect(result).toHaveLength(2)
      expect(result.map((r) => r.label)).toEqual(['Bob (AAAA)', 'Bob (BBBB)'])
    })

    it('preserves higher-priority security alert status as primary within a same-PC group', () => {
      const fp = 'eeee5555'.repeat(8)
      const peers: Record<string, PeerSecurityState> = {
        'u-eve00000000000000001': {
          peerId: 'u-eve00000000000000001',
          status: 'encrypted',
          publicKey: 'pub-eve',
          fingerprint: fp,
          updatedAt: 1000,
        },
        'lira-ROOM-eve': {
          peerId: 'lira-ROOM-eve',
          status: 'mitm_blocked',
          publicKey: 'pub-eve',
          fingerprint: fp,
          mediaEncrypted: false,
          reason: 'DTLS mismatch',
          updatedAt: 2000,
        },
      }

      const result = deduplicateSecurityPeers(peers, {
        remotePlayers: {
          'lira-ROOM-eve': { id: 'lira-ROOM-eve', gameId: 'u-eve00000000000000001', name: 'Eve' },
        },
        friends: ['u-eve00000000000000001'],
        friendProfiles: {
          'u-eve00000000000000001': { id: 'u-eve00000000000000001', name: 'Eve' },
        },
      })

      expect(result).toHaveLength(1)
      expect(result[0].primary.status).toBe('mitm_blocked')
      expect(result[0].primary.peerId).toBe('lira-ROOM-eve')
    })
  })

  describe('SafetyNumberModal integration tests', () => {
    it('renders exactly 4 unique pills in the screenshot scenario with zero duplicates', () => {
      useGameStore.setState({
        friends: ['u-aravon00000000000001', 'u-wtfspeed000000000001', 'u-ann00000000000000001'],
        friendProfiles: {
          'u-aravon00000000000001': { id: 'u-aravon00000000000001', actualUserId: 'u-aravon00000000000001', name: 'Aravon' },
          'u-wtfspeed000000000001': { id: 'u-wtfspeed000000000001', actualUserId: 'u-wtfspeed000000000001', name: 'WTF speed' },
          'u-ann00000000000000001': { id: 'u-ann00000000000000001', actualUserId: 'u-ann00000000000000001', name: 'Ann' },
        },
        remotePlayers: {
          'lira-ROOM-aravon': { ...originalGame.localPlayer, id: 'lira-ROOM-aravon', gameId: 'u-aravon00000000000001', name: 'Aravon' },
          'lira-ROOM-wtf': { ...originalGame.localPlayer, id: 'lira-ROOM-wtf', gameId: 'u-wtfspeed000000000001', name: 'WTF speed' },
          'lira-ROOM-ann': { ...originalGame.localPlayer, id: 'lira-ROOM-ann', gameId: 'u-ann00000000000000001', name: 'Ann' },
          'lira-ROOM-clean3': { ...originalGame.localPlayer, id: 'lira-ROOM-clean3', name: 'clean #3' },
        },
      })

      useSecurityStore.setState({
        localPublicKey: 'local-pub',
        localFingerprint: '0000'.repeat(16),
        peers: {
          'lira-ROOM-aravon': {
            peerId: 'lira-ROOM-aravon',
            status: 'encrypted',
            publicKey: 'pub-aravon',
            fingerprint: '1111'.repeat(16),
            updatedAt: 1000,
          },
          'u-wtfspeed000000000001': {
            peerId: 'u-wtfspeed000000000001',
            status: 'encrypted',
            publicKey: 'pub-wtf',
            fingerprint: '2222'.repeat(16),
            updatedAt: 1000,
          },
          'u-ann00000000000000001': {
            peerId: 'u-ann00000000000000001',
            status: 'encrypted',
            publicKey: 'pub-ann',
            fingerprint: '3333'.repeat(16),
            updatedAt: 1000,
          },
          'lira-ROOM-wtf': {
            peerId: 'lira-ROOM-wtf',
            status: 'encrypted',
            publicKey: 'pub-wtf',
            fingerprint: '2222'.repeat(16),
            mediaEncrypted: true,
            callDtlsVerified: true,
            updatedAt: 2000,
          },
          'lira-ROOM-ann': {
            peerId: 'lira-ROOM-ann',
            status: 'encrypted',
            publicKey: 'pub-ann',
            fingerprint: '3333'.repeat(16),
            updatedAt: 2000,
          },
          'lira-ROOM-clean3-old': {
            peerId: 'lira-ROOM-clean3-old',
            status: 'encrypted',
            publicKey: 'pub-clean3',
            fingerprint: '4444'.repeat(16),
            updatedAt: 1000,
          },
          'lira-ROOM-clean3': {
            peerId: 'lira-ROOM-clean3',
            status: 'encrypted',
            publicKey: 'pub-clean3',
            fingerprint: '4444'.repeat(16),
            updatedAt: 2000,
          },
        },
        inspectionTarget: { peerId: 'lira-ROOM-wtf', displayName: 'WTF speed' },
      })

      render(<SafetyNumberModal />)

      expect(screen.getAllByRole('button', { name: 'Aravon' })).toHaveLength(1)
      expect(screen.getAllByRole('button', { name: 'WTF speed' })).toHaveLength(1)
      expect(screen.getAllByRole('button', { name: 'Ann' })).toHaveLength(1)
      expect(screen.getAllByRole('button', { name: 'clean #3' })).toHaveLength(1)
    })

    it('hides the pill switcher bar when only 1 person exists across both u- and lira- entries on the same PC', () => {
      useGameStore.setState({
        friends: ['u-wtf00000000000000001'],
        friendProfiles: {
          'u-wtf00000000000000001': { id: 'u-wtf00000000000000001', actualUserId: 'u-wtf00000000000000001', name: 'WTF speed' },
        },
        remotePlayers: {
          'lira-ROOM-wtf': { ...originalGame.localPlayer, id: 'lira-ROOM-wtf', gameId: 'u-wtf00000000000000001', name: 'WTF speed' },
        },
      })

      useSecurityStore.setState({
        localPublicKey: 'local-pub',
        localFingerprint: '0000'.repeat(16),
        peers: {
          'u-wtf00000000000000001': {
            peerId: 'u-wtf00000000000000001',
            status: 'encrypted',
            publicKey: 'pub-wtf',
            fingerprint: '2222'.repeat(16),
            updatedAt: 1000,
          },
          'lira-ROOM-wtf': {
            peerId: 'lira-ROOM-wtf',
            status: 'encrypted',
            publicKey: 'pub-wtf',
            fingerprint: '2222'.repeat(16),
            updatedAt: 2000,
          },
        },
        inspectionTarget: { peerId: 'lira-ROOM-wtf', displayName: 'WTF speed' },
      })

      render(<SafetyNumberModal />)
      expect(screen.queryByRole('button', { name: 'WTF speed' })).toBeNull()
    })

    it('clicking a deduplicated pill preserves candidateIds, merges call chips, and verifies/unverifies both entries and friend profile', () => {
      useGameStore.setState({
        friends: ['u-wtf00000000000000001', 'u-aravon00000000000001'],
        friendProfiles: {
          'u-wtf00000000000000001': {
            id: 'u-wtf00000000000000001',
            actualUserId: 'u-wtf00000000000000001',
            name: 'WTF speed',
            identityKey: 'pub-wtf',
            identityKeyFingerprint: '2222'.repeat(16),
            identityKeyVerified: false,
          },
          'u-aravon00000000000001': {
            id: 'u-aravon00000000000001',
            actualUserId: 'u-aravon00000000000001',
            name: 'Aravon',
          },
        },
        remotePlayers: {
          'lira-ROOM-aravon': { ...originalGame.localPlayer, id: 'lira-ROOM-aravon', gameId: 'u-aravon00000000000001', name: 'Aravon' },
          'lira-ROOM-wtf': { ...originalGame.localPlayer, id: 'lira-ROOM-wtf', gameId: 'u-wtf00000000000000001', name: 'WTF speed' },
        },
      })

      useSecurityStore.setState({
        localPublicKey: 'local-pub',
        localFingerprint: '0000'.repeat(16),
        peers: {
          'lira-ROOM-aravon': {
            peerId: 'lira-ROOM-aravon',
            status: 'encrypted',
            publicKey: 'pub-aravon',
            fingerprint: '1111'.repeat(16),
            updatedAt: 1000,
          },
          'u-wtf00000000000000001': {
            peerId: 'u-wtf00000000000000001',
            status: 'encrypted',
            publicKey: 'pub-wtf',
            fingerprint: '2222'.repeat(16),
            dtlsBound: true,
            updatedAt: 1000,
          },
          'lira-ROOM-wtf': {
            peerId: 'lira-ROOM-wtf',
            status: 'encrypted',
            publicKey: 'pub-wtf',
            fingerprint: '2222'.repeat(16),
            sas: { code: '16680 47238 51058 58599 10356 61241', emojis: ['🛡️', '🍀', '🔥', '🍉'] },
            mediaEncrypted: true,
            callDtlsVerified: true,
            updatedAt: 2000,
          },
        },
        inspectionTarget: { peerId: 'lira-ROOM-aravon', displayName: 'Aravon' },
      })

      render(<SafetyNumberModal />)

      fireEvent.click(screen.getByRole('button', { name: 'WTF speed' }))

      expect(useSecurityStore.getState().inspectionTarget?.candidateIds).toEqual(
        expect.arrayContaining(['u-wtf00000000000000001', 'lira-ROOM-wtf'])
      )
      expect(screen.getByText('DTLS autenticado')).toBeTruthy()
      expect(screen.getByText('Mídia SFrame E2EE')).toBeTruthy()
      expect(screen.getByText('Chamada DTLS verificada')).toBeTruthy()

      fireEvent.click(screen.getByRole('button', { name: 'Marcar como Verificado' }))

      expect(useSecurityStore.getState().peers['u-wtf00000000000000001'].status).toBe('verified')
      expect(useSecurityStore.getState().peers['lira-ROOM-wtf'].status).toBe('verified')
      expect(useGameStore.getState().friendProfiles['u-wtf00000000000000001'].identityKeyVerified).toBe(true)

      fireEvent.click(screen.getByRole('button', { name: 'Remover verificação' }))

      expect(useSecurityStore.getState().peers['u-wtf00000000000000001'].status).toBe('encrypted')
      expect(useSecurityStore.getState().peers['lira-ROOM-wtf'].status).toBe('encrypted')
      expect(useGameStore.getState().friendProfiles['u-wtf00000000000000001'].identityKeyVerified).toBe(false)
    })

    it('opening SafetyNumberModal with only the room peerId still resolves the linked same-PC friend and verifies both entries', () => {
      useGameStore.setState({
        friends: ['u-wtf00000000000000001'],
        friendProfiles: {
          'u-wtf00000000000000001': {
            id: 'u-wtf00000000000000001',
            actualUserId: 'u-wtf00000000000000001',
            name: 'WTF speed',
            identityKey: 'pub-wtf',
            identityKeyFingerprint: '2222'.repeat(16),
            identityKeyVerified: false,
          },
        },
        remotePlayers: {
          'lira-ROOM-wtf': { ...originalGame.localPlayer, id: 'lira-ROOM-wtf', gameId: 'u-wtf00000000000000001', name: 'WTF speed' },
        },
      })

      useSecurityStore.setState({
        localPublicKey: 'local-pub',
        localFingerprint: '0000'.repeat(16),
        peers: {
          'u-wtf00000000000000001': {
            peerId: 'u-wtf00000000000000001',
            status: 'encrypted',
            publicKey: 'pub-wtf',
            fingerprint: '2222'.repeat(16),
            updatedAt: 1000,
          },
          'lira-ROOM-wtf': {
            peerId: 'lira-ROOM-wtf',
            status: 'encrypted',
            publicKey: 'pub-wtf',
            fingerprint: '2222'.repeat(16),
            updatedAt: 2000,
          },
        },
        inspectionTarget: { peerId: 'lira-ROOM-wtf', displayName: 'WTF speed' },
      })

      render(<SafetyNumberModal />)

      fireEvent.click(screen.getByRole('button', { name: 'Marcar como Verificado' }))

      expect(useSecurityStore.getState().peers['u-wtf00000000000000001'].status).toBe('verified')
      expect(useSecurityStore.getState().peers['lira-ROOM-wtf'].status).toBe('verified')
      expect(useGameStore.getState().friendProfiles['u-wtf00000000000000001'].identityKeyVerified).toBe(true)
    })

    it('renders two disambiguated pills when the same friend uses two different PCs and verifying PC 1 does not mark PC 2 as verified', () => {
      useGameStore.setState({
        friends: ['u-bob00000000000000001'],
        friendProfiles: {
          'u-bob00000000000000001': {
            id: 'u-bob00000000000000001',
            actualUserId: 'u-bob00000000000000001',
            name: 'Bob',
            identityKey: 'pub-bob-pc1',
            identityKeyFingerprint: '1111'.repeat(16),
            identityKeyVerified: false,
          },
        },
        remotePlayers: {
          'lira-ROOM-bob-pc2': { ...originalGame.localPlayer, id: 'lira-ROOM-bob-pc2', gameId: 'u-bob00000000000000001', name: 'Bob' },
        },
      })

      useSecurityStore.setState({
        localPublicKey: 'local-pub',
        localFingerprint: '0000'.repeat(16),
        peers: {
          'u-bob00000000000000001': {
            peerId: 'u-bob00000000000000001',
            status: 'encrypted',
            publicKey: 'pub-bob-pc1',
            fingerprint: '1111'.repeat(16),
            updatedAt: 1000,
          },
          'lira-ROOM-bob-pc2': {
            peerId: 'lira-ROOM-bob-pc2',
            status: 'encrypted',
            publicKey: 'pub-bob-pc2',
            fingerprint: '2222'.repeat(16),
            updatedAt: 2000,
          },
        },
        inspectionTarget: { peerId: 'u-bob00000000000000001', displayName: 'Bob' },
      })

      render(<SafetyNumberModal />)

      expect(screen.getByRole('button', { name: 'Bob (1111)' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Bob (2222)' })).toBeTruthy()

      fireEvent.click(screen.getByRole('button', { name: 'Marcar como Verificado' }))

      expect(useSecurityStore.getState().peers['u-bob00000000000000001'].status).toBe('verified')
      expect(useSecurityStore.getState().peers['lira-ROOM-bob-pc2'].status).toBe('encrypted')

      fireEvent.click(screen.getByRole('button', { name: 'Bob (2222)' }))
      expect(screen.getByText('Criptografado Ponta a Ponta (TOFU)')).toBeTruthy()
      expect(screen.queryByText('Identidade Verificada')).toBeNull()
    })
  })
})
