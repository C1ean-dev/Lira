import { afterEach, expect, it, vi } from 'vitest'
import { GStreamerReceiver } from '../../media/gstreamerReceiver'

const session = 'a87cdfd3-1d62-447c-a155-50348760fe30'
const offer = 'm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=rtpmap:96 H264/90000\r\na=fmtp:96 profile-level-id=42042a\r\n'

function setup(answer = offer, options?: import('../../media/gstreamerReceiver').GStreamerReceiverOptions) {
  vi.useFakeTimers()
  let frames = 0
  let received = 0
  let packets = 0
  const peer = {
    remoteDescription: null as RTCSessionDescriptionInit | null,
    localDescription: null as RTCSessionDescriptionInit | null,
    setRemoteDescription: vi.fn(async (description: RTCSessionDescriptionInit) => { peer.remoteDescription = description }),
    setLocalDescription: vi.fn(async (description: RTCSessionDescriptionInit) => { peer.localDescription = description }),
    createAnswer: vi.fn(async () => ({ type: 'answer', sdp: answer })),
    addIceCandidate: vi.fn(async () => {}),
    getStats: vi.fn(async () => new Map([['inbound', {
      type: 'inbound-rtp', kind: 'video', framesDecoded: frames, framesReceived: received, packetsReceived: packets,
    }]])),
    close: vi.fn(), ontrack: null as null | ((event: { track: MediaStreamTrack }) => void),
  }
  vi.stubGlobal('RTCPeerConnection', function () { return peer })
  vi.stubGlobal('MediaStream', class {
    constructor(private tracks: MediaStreamTrack[]) {}
    getVideoTracks() { return this.tracks }
  })
  const track = Object.assign(new EventTarget(), { kind: 'video', stop: vi.fn() }) as unknown as MediaStreamTrack
  const send = vi.fn()
  const ready = vi.fn()
  const failed = vi.fn()
  const receiver = new GStreamerReceiver(session, {}, send, ready, failed, undefined, options)
  return {
    receiver, peer, track, send, ready, failed,
    decoded: (count: number) => { frames = count },
    rx: (framesCount: number, packetsCount = framesCount * 2) => { received = framesCount; packets = packetsCount },
  }
}

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('answers after normalizing the AMF offer, buffers early ICE, and activates reception only once after decoding', async () => {
  const { receiver, peer, track, send, ready, failed, decoded } = setup()
  const candidate = { candidate: 'candidate:1', sdpMLineIndex: 0 }
  receiver.receive({ kind: 'ice', session, candidate })
  receiver.receive({ kind: 'sdp', session, description: { type: 'offer', sdp: offer } })
  await vi.advanceTimersByTimeAsync(0)
  expect(peer.setRemoteDescription).toHaveBeenCalledWith({ type: 'offer', sdp: offer.replace('42042a', '42002a') })
  expect(peer.addIceCandidate).toHaveBeenCalledWith(candidate)
  expect(send).toHaveBeenCalledWith({ kind: 'sdp', session, description: { type: 'answer', sdp: offer } })
  peer.ontrack?.({ track })
  await vi.advanceTimersByTimeAsync(500)
  expect(ready).not.toHaveBeenCalled()
  decoded(60)
  await vi.advanceTimersByTimeAsync(500)
  decoded(0)
  await vi.advanceTimersByTimeAsync(500)
  decoded(30)
  await vi.advanceTimersByTimeAsync(500)
  expect(ready).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(8000)
  expect(failed).toHaveBeenCalledOnce()
  expect(peer.close).toHaveBeenCalledOnce()
})

it('fails instead of sending a rejected H.264 answer', async () => {
  const { receiver, send, ready, failed } = setup(offer.replace('m=video 9', 'm=video 0'))
  receiver.receive({ kind: 'sdp', session, description: { type: 'offer', sdp: offer } })
  await vi.advanceTimersByTimeAsync(0)
  expect(send).not.toHaveBeenCalled()
  expect(ready).not.toHaveBeenCalled()
  expect(failed).toHaveBeenCalledOnce()
})

it('keeps presenter preview alive after delivery while encoded frames keep arriving and reports stall stats when both stop', async () => {
  const onStall = vi.fn()
  const { receiver, peer, track, ready, failed, decoded, rx } = setup(offer, {
    allowReceivedAfterDelivery: true,
    onStall,
  })
  receiver.receive({ kind: 'sdp', session, description: { type: 'offer', sdp: offer } })
  await vi.advanceTimersByTimeAsync(0)
  peer.ontrack?.({ track })
  decoded(10)
  rx(10, 40)
  await vi.advanceTimersByTimeAsync(500)
  expect(ready).toHaveBeenCalledOnce()

  // Simulate hidden/occluded preview: framesDecoded pauses at 10 while GStreamer keeps sending frames.
  for (let i = 1; i <= 20; i++) {
    rx(10 + i * 30, 40 + i * 120)
    await vi.advanceTimersByTimeAsync(500)
  }
  expect(failed).not.toHaveBeenCalled()
  expect(onStall).not.toHaveBeenCalled()

  // Once both framesDecoded and framesReceived stop advancing for 8s, report stall stats and fail.
  await vi.advanceTimersByTimeAsync(8000)
  expect(failed).toHaveBeenCalledOnce()
  expect(onStall).toHaveBeenCalledWith(expect.objectContaining({
    delivered: true,
    framesDecoded: 10,
    framesReceived: 610,
    packetsReceived: 2440,
  }))
})
