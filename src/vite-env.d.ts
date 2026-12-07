/// <reference types="vite/client" />

interface Window {
  electronAPI?: import('../electron/preload').IElectronAPI
}

declare module 'virtual:lira-individual-library' { const exists: boolean; export default exists }

declare module 'virtual:lira-asset-atlases' {
  const xmlFileNames: string[]
  export default xmlFileNames
}

interface ImportMetaEnv {
  readonly VITE_TURN_CREDENTIALS_URL?: string
  readonly VITE_METERED_TURN_CREDENTIALS_URL?: string
  readonly VITE_ACCOUNT_SYNC_URL?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

declare module '@jitsi/rnnoise-wasm/dist/rnnoise-sync.js' {
  const createRNNWasmModuleSync: <TModule extends object = Record<string, unknown>>(options?: TModule) => TModule
  export default createRNNWasmModuleSync
}
