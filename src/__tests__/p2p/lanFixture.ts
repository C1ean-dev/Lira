import { createEphemeralIdentityForTests } from '../../crypto/identityStore'
import { signLanInvitation } from '../../p2p/directInvite'

export const lanProof = {
  port: 9000, certificate: 'c'.repeat(512), admissionKey: 'a'.repeat(64),
  hostPeerId: 'lira-ROOM-host', signalingPeerId: `lira-ROOM-s-${'b'.repeat(32)}-host`,
  identityKey: 'd'.repeat(87), signature: 'e'.repeat(86),
}

export async function signedLanProof(port = lanProof.port) {
  const { signature, identityKey, ...proof } = lanProof
  const identity = await createEphemeralIdentityForTests()
  return signLanInvitation('ROOM', { ...proof, port }, identity)
}
