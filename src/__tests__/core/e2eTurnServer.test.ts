import { createHash, createHmac } from 'node:crypto'
import { connect, type Socket } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM harness module without type declarations
import { startTurnServer } from '../../../scripts/e2e/turn-server.mjs'

// The two-user E2E suite used to depend on host-candidate UDP checks
// hairpinning to the machine's own interface address. Where that UDP path
// is dropped (sandboxed VM, some CI runners) ICE never connected and the
// join step stalled until its transport timeout. The harness now offers a
// TURN relay candidate over TCP loopback; this guards the relay itself.

const MAGIC_COOKIE = 0x2112a442

function attribute(type: number, value: Buffer) {
  const padding = (4 - (value.length % 4)) % 4
  const header = Buffer.alloc(4)
  header.writeUInt16BE(type, 0)
  header.writeUInt16BE(value.length, 2)
  return Buffer.concat([header, value, Buffer.alloc(padding)])
}

const REALM = 'lira-e2e'

function stunMessage(type: number, attributes: Buffer[], signed = false) {
  const body = Buffer.concat(attributes)
  const header = Buffer.alloc(20)
  header.writeUInt16BE(type, 0)
  header.writeUInt16BE(body.length + (signed ? 24 : 0), 2)
  header.writeUInt32BE(MAGIC_COOKIE, 4)
  if (!signed) return Buffer.concat([header, body])
  const key = createHash('md5').update(`e2e:${REALM}:e2e`).digest()
  const mac = createHmac('sha1', key).update(Buffer.concat([header, body])).digest()
  return Buffer.concat([header, body, attribute(0x0008, mac)])
}

function authAttributes() {
  return [
    attribute(0x0006, Buffer.from('e2e')),
    attribute(0x0014, Buffer.from(REALM)),
    attribute(0x0015, Buffer.from('lira-e2e-nonce')),
  ]
}

function parseAttributes(message: Buffer) {
  const attributes = new Map<number, Buffer>()
  let offset = 20
  const end = 20 + message.readUInt16BE(2)
  while (offset + 4 <= end) {
    const type = message.readUInt16BE(offset)
    const length = message.readUInt16BE(offset + 2)
    attributes.set(type, message.subarray(offset + 4, offset + 4 + length))
    offset += 4 + length + ((4 - (length % 4)) % 4)
  }
  return attributes
}

function xorPeerAddress(port: number) {
  const value = Buffer.alloc(8)
  value[1] = 0x01
  value.writeUInt16BE(port ^ (MAGIC_COOKIE >>> 16), 2)
  const cookie = Buffer.alloc(4)
  cookie.writeUInt32BE(MAGIC_COOKIE)
  ;[127, 0, 0, 1].forEach((byte, index) => { value[4 + index] = byte ^ cookie[index] })
  return value
}

describe('E2E harness TURN relay', () => {
  let turn: { port: number; close: () => Promise<void> } | undefined
  const sockets: Socket[] = []

  afterEach(async () => {
    for (const socket of sockets.splice(0)) socket.destroy()
    await turn?.close()
    turn = undefined
  })

  async function allocate() {
    const socket = connect(turn!.port, '127.0.0.1')
    sockets.push(socket)
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve)
      socket.once('error', reject)
    })
    let buffer = Buffer.alloc(0)
    const waiters: Array<() => void> = []
    socket.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk])
      for (const wake of waiters.splice(0)) wake()
    })
    const waitFor = async (predicate: (data: Buffer) => boolean) => {
      const deadline = Date.now() + 5000
      while (!predicate(buffer)) {
        if (Date.now() > deadline) throw new Error(`timeout, received: ${buffer.toString('hex')}`)
        await new Promise<void>(resolve => { waiters.push(resolve); setTimeout(resolve, 50) })
      }
      return buffer
    }
    // Unauthenticated Allocate is challenged (401 + realm/nonce), like a
    // real TURN server; Chromium then retries signed and expects signed
    // responses -- unsigned ones are dropped and retransmitted until the
    // allocation dies ~40s later, disconnecting ICE mid-suite.
    socket.write(stunMessage(0x0003, [attribute(0x0019, Buffer.from([17, 0, 0, 0]))]))
    const challenge = await waitFor(data => data.length >= 20 && data.length >= 20 + data.readUInt16BE(2))
    expect(challenge.readUInt16BE(0)).toBe(0x0113)
    const challengeAttrs = parseAttributes(challenge)
    expect(challengeAttrs.get(0x0014)?.toString()).toBe(REALM)
    expect(challengeAttrs.has(0x0015)).toBe(true)
    buffer = buffer.subarray(20 + challenge.readUInt16BE(2))

    socket.write(stunMessage(0x0003, [
      attribute(0x0019, Buffer.from([17, 0, 0, 0])),
      ...authAttributes(),
    ], true))
    const response = await waitFor(data => data.length >= 20 && data.length >= 20 + data.readUInt16BE(2))
    expect(response.readUInt16BE(0)).toBe(0x0103)
    const responseAttrs = parseAttributes(response)
    expect(responseAttrs.has(0x0008)).toBe(true) // MESSAGE-INTEGRITY
    const relayed = responseAttrs.get(0x0016)!
    const relayedPort = relayed.readUInt16BE(2) ^ (MAGIC_COOKIE >>> 16)
    expect(relayedPort).toBeGreaterThan(0)
    buffer = buffer.subarray(20 + response.readUInt16BE(2))
    return { socket, relayedPort, waitFor, takeBuffer: () => { const taken = buffer; buffer = Buffer.alloc(0); return taken } }
  }

  it('relays ChannelData between two allocations over TCP', async () => {
    turn = await startTurnServer()
    const first = await allocate()
    const second = await allocate()
    expect(second.relayedPort).not.toBe(first.relayedPort)

    const channel = Buffer.alloc(4)
    channel.writeUInt16BE(0x4000, 0)
    first.socket.write(stunMessage(0x0009, [
      attribute(0x000c, channel),
      attribute(0x0012, xorPeerAddress(second.relayedPort)),
      ...authAttributes(),
    ], true))
    const bindResponse = await first.waitFor(data => data.length >= 20 && data.length >= 20 + data.readUInt16BE(2))
    expect(bindResponse.readUInt16BE(0)).toBe(0x0109)
    expect(parseAttributes(bindResponse).has(0x0008)).toBe(true)
    first.takeBuffer()

    const payload = Buffer.from('hello-turn-relay')
    const frame = Buffer.alloc(4 + payload.length)
    frame.writeUInt16BE(0x4000, 0)
    frame.writeUInt16BE(payload.length, 2)
    payload.copy(frame, 4)
    first.socket.write(Buffer.concat([frame, Buffer.alloc((4 - (payload.length % 4)) % 4)]))

    const received = await second.waitFor(data => data.includes(payload))
    expect(received.includes(payload)).toBe(true)
  })
})
