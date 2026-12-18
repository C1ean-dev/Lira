export const SESSION_ID: string =
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? (crypto as Crypto).randomUUID().slice(0, 8)
    : (crypto as Crypto).getRandomValues(new Uint32Array(1))[0].toString(36).padStart(8, '0').slice(0, 8)
