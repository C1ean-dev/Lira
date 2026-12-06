import { describe, expect, it } from 'vitest'
import { buildIceServers, parseIceServers } from '../../p2p/rtcIceServers'

describe('call ICE servers', () => {
  it('uses discovery servers without embedded TURN credentials', () => {
    expect(buildIceServers()).toEqual([
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' },
    ])
  })

  it('parses valid dynamic STUN/TURN server lists from credential endpoints', () => {
    const urls = [
      'turn:global.relay.metered.ca:80',
      'turn:global.relay.metered.ca:80?transport=tcp',
      'turn:global.relay.metered.ca:443',
      'turns:global.relay.metered.ca:443?transport=tcp',
    ]
    expect(parseIceServers([
      { urls: 'stun:stun.relay.metered.ca:80' },
      { urls, username: 'ephemeral-user', credential: 'ephemeral-password' },
    ])).toEqual([
      { urls: 'stun:stun.relay.metered.ca:80' },
      { urls, username: 'ephemeral-user', credential: 'ephemeral-password' },
    ])
  })

  it.each([
    null,
    'not-an-array',
    [{ urls: 'turn:relay.example.com:3478' }],
    [{ urls: 'turn:relay.example.com:3478', username: 'user' }],
    [{ urls: 'https://relay.example.com', username: 'user', credential: 'password' }],
    [{ urls: 'turn:', username: 'user', credential: 'password' }],
    [{ urls: ['turn:relay.example.com:3478', 'https://bad.example.com'], username: 'user', credential: 'password' }],
  ])('rejects invalid or incomplete dynamic ICE entries: %j', input => {
    expect(parseIceServers(input)).toEqual([])
  })
})
