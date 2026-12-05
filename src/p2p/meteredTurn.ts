import { createTurnCredentialsClient } from './turnCredentialsClient'

export const DEFAULT_METERED_TURN_CREDENTIALS_URL = 'https://p01--lira--tj9yvq5j5cgs.code.run/turn/metered-credentials'

export const createMeteredTurnClient = createTurnCredentialsClient

export const loadMeteredIceServers = createTurnCredentialsClient([
  import.meta.env.VITE_METERED_TURN_CREDENTIALS_URL || '',
  DEFAULT_METERED_TURN_CREDENTIALS_URL,
])
