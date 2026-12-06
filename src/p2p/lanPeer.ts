import Peer, { SocketEventType, type PeerOptions } from 'peerjs'
import type { LanTransport } from './lanProtocol'

export function createLanPeer(id: string, options: PeerOptions, endpoint?: LanTransport): Peer {
  const bridge = typeof window === 'undefined' ? undefined : window.electronAPI?.openLanSignaling
  if (!bridge) throw new Error('Use o Lira desktop para entrar por rede local ou IPv6.')
  const openSocket = bridge

  class LanPeer extends Peer {
    _createServerConnection(): Peer['socket'] {
      // PeerJS owns negotiation and events. Only socket I/O moves to Electron,
      // so the certificate pin applies to this connection alone.
      const socket: Peer['socket'] = Reflect.get(Peer.prototype, '_createServerConnection').call(this)
      let transport: ReturnType<typeof openSocket> | undefined
      socket.start = (peerId, token) => {
        if (transport) return
        const connection = openSocket({ type: 'open', id: peerId, token, endpoint }, event => {
          if (transport !== connection) return
          if (event.type === 'close' || event.type === 'error') {
            socket.close()
            socket.emit(SocketEventType.Disconnected)
            return
          }
          if (event.type === 'message') {
            try {
              const message = JSON.parse(event.data)
              if (endpoint && message.src === endpoint.signalingPeerId) message.src = endpoint.hostPeerId
              socket.emit(SocketEventType.Message, message)
            } catch { /* Discard malformed signaling. */ }
          }
        })
        transport = connection
      }
      socket.send = message => {
        const outgoing = endpoint && message.dst === endpoint.hostPeerId ? { ...message, dst: endpoint.signalingPeerId } : message
        transport?.send(JSON.stringify(outgoing))
      }
      socket.close = () => { transport?.close(); transport = undefined }
      return socket
    }
  }
  return new LanPeer(id, options)
}
