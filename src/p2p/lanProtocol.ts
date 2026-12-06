export const LAN_FINGERPRINT = /^[a-f0-9]{64}$/
export const LAN_CERTIFICATE = /^[a-zA-Z0-9_-]{256,2048}$/
export const SIGNALING_PEER_ID = /^[a-zA-Z0-9_-]{1,180}$/
export const RANDOM_HOST_PEER_ID = /^lira-([A-Z0-9][A-Z0-9_-]{0,99})-s-[a-f0-9]{32}-host$/

export function createHostPeerId(room: string): string {
  return `lira-${room}-s-${crypto.randomUUID().replace(/-/g, '')}-host`
}

export interface LanTransport {
  host: string
  port: number
  certificate: string
  admissionKey: string
  signalingPeerId: string
  hostPeerId: string
}

export interface LanRegistration {
  port: number
  certificate: string
  key: string
}

export interface LanSignalingConfig {
  port: number
  addresses: string[]
  certificate?: string
  admissionKey?: string
}

export type LanSocketEvent = { type: 'message'; data: string } | { type: 'close' | 'error' }

export type LanSocketCommand =
  | { type: 'open'; id: string; token: string; endpoint?: LanTransport }
  | { type: 'send'; data: string }
  | { type: 'close' }
