import { createTurnCredentialsClient } from './turnCredentialsClient'

export const DEFAULT_TURN_CREDENTIALS_URL = 'https://p01--lira--tj9yvq5j5cgs.code.run/turn/credentials'

export const createCloudflareTurnClient = createTurnCredentialsClient

export const loadCloudflareIceServers = createTurnCredentialsClient([
  import.meta.env.VITE_TURN_CREDENTIALS_URL || '',
  DEFAULT_TURN_CREDENTIALS_URL,
])
