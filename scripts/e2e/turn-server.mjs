import { createHash, createHmac } from 'node:crypto'
import { createServer } from 'node:net'

// Minimal TURN server over TCP for the system E2E harness.
//
// Both Electron peers live on this machine and the harness strips external
// ICE servers, so connectivity used to depend on host-candidate UDP checks
// hairpinning to the machine's own interface address. That UDP path is not
// guaranteed: sandboxed VMs may reject UDP outright (send EPERM) and CI
// runners may drop hairpin checks, leaving ICE in `checking` until it fails
// ~15s later and the join dies on its 30s transport timeout. A relay
// candidate served over TCP loopback removes that dependency: allocation,
// permissions, channels and the media/data relay all travel over the TCP
// control connection, and allocations on this server relay to each other
// internally (hairpin) without touching UDP.
//
// This implements only what Chromium's TURN client needs for relay
// candidates between allocations on the same server: Allocate, Refresh,
// CreatePermission, ChannelBind, Send/Data indications and ChannelData.
// Long-term credentials (e2e/e2e, injected by local-system.mjs) are
// honoured with MESSAGE-INTEGRITY on every response: Chromium signs
// CreatePermission/ChannelBind/Refresh requests and silently drops
// unsigned success responses, retransmitting with backoff until the
// allocation is declared dead ~40s later and ICE disconnects.

const MAGIC_COOKIE = 0x2112a442
const METHOD_ALLOCATE = 0x003
const METHOD_REFRESH = 0x004
const METHOD_SEND = 0x006
const METHOD_DATA = 0x007
const METHOD_CREATE_PERMISSION = 0x008
const METHOD_CHANNEL_BIND = 0x009
const CLASS_REQUEST = 0x000
const CLASS_INDICATION = 0x010
const CLASS_SUCCESS = 0x100
const CLASS_ERROR = 0x110
const ATTR_USERNAME = 0x0006
const ATTR_MESSAGE_INTEGRITY = 0x0008
const ATTR_ERROR_CODE = 0x0009
const ATTR_REALM = 0x0014
const ATTR_NONCE = 0x0015
const ATTR_XOR_PEER_ADDRESS = 0x0012
const ATTR_DATA = 0x0013
const ATTR_XOR_RELAYED_ADDRESS = 0x0016
const ATTR_LIFETIME = 0x000d
const ATTR_XOR_MAPPED_ADDRESS = 0x0020
const ATTR_CHANNEL_NUMBER = 0x000c
const ATTR_REQUESTED_TRANSPORT = 0x0019
const ATTR_SOFTWARE = 0x8022
const ATTR_FINGERPRINT = 0x8028

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return (crc ^ 0xffffffff) >>> 0
}

function xorAddress(ip, port, transactionId) {
  const parts = ip.split('.').map(Number)
  const value = Buffer.alloc(8)
  value[1] = 0x01 // IPv4 family
  value.writeUInt16BE(port ^ (MAGIC_COOKIE >>> 16), 2)
  const cookie = Buffer.alloc(4)
  cookie.writeUInt32BE(MAGIC_COOKIE)
  for (let i = 0; i < 4; i++) value[4 + i] = parts[i] ^ cookie[i]
  return value
}

function parseXorAddress(value) {
  if (!value || value.length < 8 || value[1] !== 0x01) return null
  const cookie = Buffer.alloc(4)
  cookie.writeUInt32BE(MAGIC_COOKIE)
  const ip = [0, 1, 2, 3].map(i => value[4 + i] ^ cookie[i]).join('.')
  return { ip, port: value.readUInt16BE(2) ^ (MAGIC_COOKIE >>> 16) }
}

function attribute(type, value) {
  const padding = (4 - (value.length % 4)) % 4
  const header = Buffer.alloc(4)
  header.writeUInt16BE(type, 0)
  header.writeUInt16BE(value.length, 2)
  return Buffer.concat([header, value, Buffer.alloc(padding)])
}

const REALM = 'lira-e2e'
const NONCE = 'lira-e2e-nonce'
const PASSWORD = 'e2e'

function integrityKey(username) {
  return createHash('md5').update(`${username}:${REALM}:${PASSWORD}`).digest()
}

function stunMessage(type, transactionId, attributes, username) {
  const body = Buffer.concat(attributes)
  const header = Buffer.alloc(20)
  header.writeUInt16BE(type, 0)
  // MESSAGE-INTEGRITY (24 bytes) when signed, plus FINGERPRINT (8).
  header.writeUInt16BE(body.length + (username ? 24 : 0) + 8, 2)
  header.writeUInt32BE(MAGIC_COOKIE, 4)
  transactionId.copy(header, 8)
  let message = Buffer.concat([header, body])
  if (username) {
    // HMAC over the message up to the integrity attribute, with the
    // length field covering that attribute but not the fingerprint.
    const signedHeader = Buffer.from(header)
    signedHeader.writeUInt16BE(body.length + 24, 2)
    const mac = createHmac('sha1', integrityKey(username))
      .update(Buffer.concat([signedHeader, body]))
      .digest()
    message = Buffer.concat([message, attribute(ATTR_MESSAGE_INTEGRITY, mac)])
  }
  const fingerprint = Buffer.alloc(4)
  fingerprint.writeUInt32BE((crc32(message) ^ 0x5354554e) >>> 0)
  return Buffer.concat([message, attribute(ATTR_FINGERPRINT, fingerprint)])
}

function parseAttributes(buffer) {
  const attributes = new Map()
  let offset = 0
  while (offset + 4 <= buffer.length) {
    const type = buffer.readUInt16BE(offset)
    const length = buffer.readUInt16BE(offset + 2)
    const value = buffer.subarray(offset + 4, offset + 4 + length)
    if (!attributes.has(type)) attributes.set(type, [])
    attributes.get(type).push(value)
    offset += 4 + length + ((4 - (length % 4)) % 4)
  }
  return attributes
}

export async function startTurnServer() {
  const allocations = new Map() // relayed port -> allocation
  let nextPort = 49152
  const sockets = new Set()

  const server = createServer(socket => {
    sockets.add(socket)
    socket.setNoDelay(true)
    const allocation = {
      socket,
      relayedPort: nextPort++,
      channels: new Map(), // channel number -> peer relayed port
      channelByPeer: new Map(), // peer relayed port -> channel number
    }
    allocations.set(allocation.relayedPort, allocation)
    let buffer = Buffer.alloc(0)

    const deliver = (fromAllocation, data) => {
      const channel = allocation.channelByPeer.get(fromAllocation.relayedPort)
      if (channel !== undefined) {
        const frame = Buffer.alloc(4 + data.length)
        frame.writeUInt16BE(channel, 0)
        frame.writeUInt16BE(data.length, 2)
        data.copy(frame, 4)
        const padding = (4 - (data.length % 4)) % 4
        socket.write(padding ? Buffer.concat([frame, Buffer.alloc(padding)]) : frame)
        return
      }
      const transactionId = Buffer.alloc(12)
      socket.write(stunMessage(METHOD_DATA | CLASS_INDICATION, transactionId, [
        attribute(ATTR_XOR_PEER_ADDRESS, xorAddress('127.0.0.1', fromAllocation.relayedPort, transactionId)),
        attribute(ATTR_DATA, data),
      ]))
    }
    allocation.deliver = deliver

    const forward = (peerPort, data) => {
      const target = allocations.get(peerPort)
      if (target && target !== allocation) target.deliver(allocation, data)
    }

    const handleStun = message => {
      const type = message.readUInt16BE(0)
      if (process.env.LIRA_E2E_TURN_DEBUG) console.log(`[turn] ${Date.now()} port=${allocation.relayedPort} type=0x${type.toString(16)} len=${message.length}`)
      const method = type & 0x3eef
      const messageClass = type & 0x0110
      const transactionId = message.subarray(8, 20)
      const attributes = parseAttributes(message.subarray(20))
      const first = attr => attributes.get(attr)?.[0]

      if (method === METHOD_SEND && messageClass === CLASS_INDICATION) {
        const peer = parseXorAddress(first(ATTR_XOR_PEER_ADDRESS))
        const data = first(ATTR_DATA)
        if (peer && data && peer.ip === '127.0.0.1') forward(peer.port, data)
        return
      }
      if (messageClass !== CLASS_REQUEST) return

      const username = first(ATTR_USERNAME)?.toString()
      const success = extra => socket.write(stunMessage(method | CLASS_SUCCESS, transactionId, [
        ...extra,
        attribute(ATTR_SOFTWARE, Buffer.from('lira-e2e-turn')),
      ], username))
      if (!username || !first(ATTR_MESSAGE_INTEGRITY)) {
        // Challenge: Chromium retries signed with the harness credentials.
        const errorCode = Buffer.concat([Buffer.from([0, 0, 4, 1]), Buffer.from('Unauthorized')])
        socket.write(stunMessage(method | CLASS_ERROR, transactionId, [
          attribute(ATTR_ERROR_CODE, errorCode),
          attribute(ATTR_REALM, Buffer.from(REALM)),
          attribute(ATTR_NONCE, Buffer.from(NONCE)),
          attribute(ATTR_SOFTWARE, Buffer.from('lira-e2e-turn')),
        ]))
        return
      }

      if (method === METHOD_ALLOCATE) {
        const lifetime = Buffer.alloc(4)
        lifetime.writeUInt32BE(600)
        success([
          attribute(ATTR_XOR_RELAYED_ADDRESS, xorAddress('127.0.0.1', allocation.relayedPort, transactionId)),
          attribute(ATTR_XOR_MAPPED_ADDRESS, xorAddress('127.0.0.1', socket.remotePort || 0, transactionId)),
          attribute(ATTR_LIFETIME, lifetime),
        ])
      } else if (method === METHOD_REFRESH) {
        const lifetime = Buffer.alloc(4)
        lifetime.writeUInt32BE(600)
        success([attribute(ATTR_LIFETIME, lifetime)])
      } else if (method === METHOD_CREATE_PERMISSION) {
        success([])
      } else if (method === METHOD_CHANNEL_BIND) {
        const channelValue = first(ATTR_CHANNEL_NUMBER)
        const peer = parseXorAddress(first(ATTR_XOR_PEER_ADDRESS))
        if (channelValue && peer) {
          const channel = channelValue.readUInt16BE(0)
          const previousPeer = allocation.channels.get(channel)
          if (previousPeer !== undefined && previousPeer !== peer.port) {
            allocation.channelByPeer.delete(previousPeer)
          }
          allocation.channels.set(channel, peer.port)
          allocation.channelByPeer.set(peer.port, channel)
        }
        success([])
      }
    }

    socket.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk])
      for (;;) {
        if (buffer.length < 4) return
        const firstByte = buffer[0]
        if ((firstByte & 0xc0) === 0x40) {
          // ChannelData frame.
          const length = buffer.readUInt16BE(2)
          const frameLength = 4 + length + ((4 - (length % 4)) % 4)
          if (buffer.length < frameLength) return
          const channel = buffer.readUInt16BE(0)
          const data = buffer.subarray(4, 4 + length)
          const peerPort = allocation.channels.get(channel)
          if (peerPort !== undefined) forward(peerPort, Buffer.from(data))
          buffer = buffer.subarray(frameLength)
        } else if ((firstByte & 0xc0) === 0x00) {
          if (buffer.length < 20) return
          const length = buffer.readUInt16BE(2)
          if (buffer.length < 20 + length) return
          handleStun(buffer.subarray(0, 20 + length))
          buffer = buffer.subarray(20 + length)
        } else {
          socket.destroy()
          return
        }
      }
    })
    const cleanup = () => {
      if (process.env.LIRA_E2E_TURN_DEBUG) console.log(`[turn] ${Date.now()} close port=${allocation.relayedPort}`)
      sockets.delete(socket)
      if (allocations.get(allocation.relayedPort) === allocation) allocations.delete(allocation.relayedPort)
    }
    socket.on('close', cleanup)
    socket.on('error', cleanup)
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  return {
    port: server.address().port,
    async close() {
      for (const socket of sockets) socket.destroy()
      await new Promise(resolve => server.close(resolve))
    },
  }
}
