import { afterEach, expect, it, vi } from 'vitest'
import { SocketEventType, util } from 'peerjs'
import { createPeerInstance } from '../../p2p/PeerManager'
import type { LanSocketEvent } from '../../p2p/lanProtocol'
import { lanProof } from './lanFixture'

afterEach(() => vi.unstubAllGlobals())

it('uses the native TLS transport for IPv6 and translates only the invited signaling ID', () => {
  const send = vi.fn(), close = vi.fn()
  const open = vi.fn((_request: unknown, _listener: (event: LanSocketEvent) => void) => ({ send, close }))
  const browserSocket = vi.fn()
  vi.stubGlobal('window', { electronAPI: { openLanSignaling: open } })
  vi.stubGlobal('WebSocket', browserSocket)
  const support = util.supports.data
  util.supports.data = true
  const endpoint = { ...lanProof, host: '[2001:db8::20]', port: 9002 }
  const peer = createPeerInstance('lira-ROOM-peer-test', { tier: 'local', endpoint })
  try {
    expect(browserSocket).not.toHaveBeenCalled()
    expect(open).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: peer.id, endpoint }), expect.any(Function))
    expect(peer.options.secure).toBe(true)
    const remote = { type: 'CANDIDATE', dst: endpoint.hostPeerId, payload: { connectionId: 'dc_1' } }
    peer.socket.send(remote)
    expect(JSON.parse(send.mock.calls[0][0])).toEqual({ ...remote, dst: endpoint.signalingPeerId })
    const receive = vi.fn()
    peer.socket.on(SocketEventType.Message, receive)
    open.mock.calls[0][1]({ type: 'message', data: JSON.stringify({ type: 'EXPIRE', src: endpoint.signalingPeerId }) })
    expect(receive).toHaveBeenCalledWith({ type: 'EXPIRE', src: endpoint.hostPeerId })
  } finally { peer.destroy(); util.supports.data = support }
  expect(close).toHaveBeenCalledOnce()
})
