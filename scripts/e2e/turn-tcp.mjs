// Servidor TURN/TCP mínimo do harness E2E (opt-in LIRA_E2E_TURN_TCP=1):
// ambientes sem UDP (ex.: VM local, EPERM até em loopback) não conectam o
// P2P direto; o relay encaminha entre alocações do próprio servidor via
// TCP, sem nunca enviar UDP. Suficiente p/ dois clientes locais com
// iceTransportPolicy=relay. No CI (UDP loopback ok) não é usado.
import net from 'node:net'
import crypto from 'node:crypto'

const MAGIC = 0x2112a442
let nextPort = 41000
const allocations = new Map() // relayPort -> alloc {socket, channels:Map(num->peerPort), peerChannels:Map(peerPort->num)}

function attr(type, value) {
  const pad = (4 - (value.length % 4)) % 4
  const buf = Buffer.alloc(4 + value.length + pad)
  buf.writeUInt16BE(type, 0); buf.writeUInt16BE(value.length, 2); value.copy(buf, 4)
  return buf
}
function xorAddr(ip, port, tid) {
  const parts = ip.split('.').map(Number)
  const buf = Buffer.alloc(8)
  buf[1] = 0x01
  buf.writeUInt16BE(port ^ (MAGIC >> 16), 2)
  const x = ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) ^ MAGIC
  buf.writeUInt32BE(x >>> 0, 4)
  return buf
}
function parseAttrs(msg) {
  const attrs = []
  let off = 20
  const len = msg.readUInt16BE(2)
  while (off + 4 <= 20 + len) {
    const type = msg.readUInt16BE(off), alen = msg.readUInt16BE(off + 2)
    attrs.push({ type, value: msg.subarray(off + 4, off + 4 + alen) })
    off += 4 + alen + ((4 - (alen % 4)) % 4)
  }
  return attrs
}
function decodeXorAddr(value) {
  const port = value.readUInt16BE(2) ^ (MAGIC >> 16)
  const x = (value.readUInt32BE(4) ^ MAGIC) >>> 0
  const ip = [(x >> 24) & 255, (x >> 16) & 255, (x >> 8) & 255, x & 255].join('.')
  return { ip, port }
}
const crcTable = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
let currentAuth = null
function response(reqType, tid, attrs, error = false) {
  const method = reqType & 0x3eef
  const type = error ? (method | 0x0110) : (method | 0x0100)
  let body = Buffer.concat(attrs)
  const head = Buffer.alloc(20)
  head.writeUInt16BE(type, 0); head.writeUInt32BE(MAGIC, 4)
  tid.copy(head, 8)
  if (currentAuth && !error) {
    head.writeUInt16BE(body.length + 24, 2)
    const mac = crypto.createHmac('sha1', currentAuth).update(Buffer.concat([head, body])).digest()
    body = Buffer.concat([body, attr(0x0008, mac)])
  }
  head.writeUInt16BE(body.length + 8, 2)
  const fp = Buffer.alloc(4); fp.writeUInt32BE((crc32(Buffer.concat([head, body])) ^ 0x5354554e) >>> 0)
  body = Buffer.concat([body, attr(0x8028, fp)])
  head.writeUInt16BE(body.length, 2)
  return Buffer.concat([head, body])
}
function errorAttr(code, reason) {
  const buf = Buffer.alloc(4 + reason.length)
  buf[2] = Math.floor(code / 100); buf[3] = code % 100
  buf.write(reason, 4)
  return attr(0x0009, buf)
}

export function startTurn(port = 3478) {
  const server = net.createServer(socket => {
    socket.setNoDelay(true)
    let buffer = Buffer.alloc(0)
    let alloc = null
    const send = buf => { if (!socket.destroyed) socket.write(buf) }
    socket.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk])
      while (buffer.length >= 4) {
        const first = buffer[0]
        if ((first & 0xc0) === 0x40) { // ChannelData
          const len = buffer.readUInt16BE(2)
          const frameLen = 4 + len + ((4 - (len % 4)) % 4)
          if (buffer.length < frameLen) break
          const channel = buffer.readUInt16BE(0)
          const data = buffer.subarray(4, 4 + len)
          buffer = buffer.subarray(frameLen)
          if (alloc) {
            const peerPort = alloc.channels.get(channel)
            const peer = peerPort && allocations.get(peerPort)
            if (peer) deliver(peer, alloc.relayPort, data)
          }
          continue
        }
        const len = buffer.readUInt16BE(2)
        if (buffer.length < 20 + len) break
        const msg = buffer.subarray(0, 20 + len)
        buffer = buffer.subarray(20 + len)
        handle(msg)
      }
    })
    function deliver(peerAlloc, fromPort, data) {
      const channel = peerAlloc.peerChannels.get(fromPort)
      if (channel) {
        const pad = (4 - (data.length % 4)) % 4
        const frame = Buffer.alloc(4 + data.length + pad)
        frame.writeUInt16BE(channel, 0); frame.writeUInt16BE(data.length, 2); data.copy(frame, 4)
        if (!peerAlloc.socket.destroyed) peerAlloc.socket.write(frame)
      } else {
        // Data indication
        const tid = crypto.randomBytes(12)
        const head = Buffer.alloc(20)
        head.writeUInt16BE(0x0007 | 0x0010, 0) // Data indication (method 0x007, class indication)
        const body = Buffer.concat([attr(0x0012, xorAddr('127.0.0.1', fromPort, tid)), attr(0x0013, Buffer.from(data))])
        head.writeUInt16BE(body.length, 2); head.writeUInt32BE(MAGIC, 4); tid.copy(head, 8)
        if (!peerAlloc.socket.destroyed) peerAlloc.socket.write(Buffer.concat([head, body]))
      }
    }
    function handle(msg) { if (process.env.TURN_DEBUG) console.log('TURN msg type=0x'+msg.readUInt16BE(0).toString(16)+' len='+msg.readUInt16BE(2))
      const type = msg.readUInt16BE(0)
      const method = type & 0x3eef
      const cls = type & 0x0110
      const tid = msg.subarray(8, 20)
      const attrs = parseAttrs(msg)
      const get = t => attrs.find(a => a.type === t)?.value
      const uname = get(0x0006)?.toString(), realm = get(0x0014)?.toString() || 'lira-e2e'
      currentAuth = uname ? crypto.createHash('md5').update(`${uname}:${realm}:e2e`).digest() : null
      if (method === 0x001) { // Binding
        send(response(type, tid, [attr(0x0020, xorAddr('127.0.0.1', socket.remotePort || 0, tid))]))
        return
      }
      if (method === 0x003) { // Allocate
        if (!get(0x0006)) { // sem username -> 401 com realm/nonce
          send(response(type, tid, [
            errorAttr(401, 'Unauthorized'),
            attr(0x0014, Buffer.from('lira-e2e')),
            attr(0x0015, Buffer.from(crypto.randomBytes(12).toString('hex'))),
          ], true))
          return
        }
        if (!alloc) {
          const relayPort = nextPort++
          alloc = { socket, relayPort, channels: new Map(), peerChannels: new Map() }
          allocations.set(relayPort, alloc)
          socket.on('close', () => allocations.delete(relayPort))
        }
        const lifetime = Buffer.alloc(4); lifetime.writeUInt32BE(600)
        send(response(type, tid, [
          attr(0x0016, xorAddr('127.0.0.1', alloc.relayPort, tid)),
          attr(0x0020, xorAddr('127.0.0.1', socket.remotePort || 0, tid)),
          attr(0x000d, lifetime),
        ]))
        return
      }
      if (method === 0x004) { // Refresh
        const lifetime = Buffer.alloc(4); lifetime.writeUInt32BE(600)
        send(response(type, tid, [attr(0x000d, lifetime)]))
        return
      }
      if (method === 0x008) { // CreatePermission
        send(response(type, tid, []))
        return
      }
      if (method === 0x009) { // ChannelBind
        const chanVal = get(0x000c), peerVal = get(0x0012)
        if (alloc && chanVal && peerVal) {
          const channel = chanVal.readUInt16BE(0)
          const peer = decodeXorAddr(peerVal)
          alloc.channels.set(channel, peer.port)
          alloc.peerChannels.set(peer.port, channel)
        }
        send(response(type, tid, []))
        return
      }
      if (method === 0x006 && cls === 0x0010) { // Send indication
        const peerVal = get(0x0012), data = get(0x0013)
        if (alloc && peerVal && data) {
          const peer = decodeXorAddr(peerVal)
          const target = allocations.get(peer.port)
          if (target) deliver(target, alloc.relayPort, data)
        }
        return
      }
      // desconhecido: sucesso vazio p/ não travar
      if (cls === 0) send(response(type, tid, []))
    }
    socket.on('error', () => {})
  })
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve(server)))
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startTurn(Number(process.argv[2] || 3478)).then(() => console.log('turn-tcp ouvindo'))
}
