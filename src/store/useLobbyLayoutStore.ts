import { create } from 'zustand'

export type LobbyLayout = 'modern' | 'classic'

const STORAGE_KEY = 'lira-lobby-layout'

function isValidLobbyLayout(val: unknown): val is LobbyLayout {
  return val === 'modern' || val === 'classic'
}

export function readStoredLobbyLayout(): LobbyLayout {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (isValidLobbyLayout(saved)) return saved
    }
  } catch {
    // Fallback to default modern layout when storage is unavailable
  }
  return 'modern'
}

function persistLobbyLayout(layout: LobbyLayout): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, layout)
    }
  } catch {
    // Switching layout still works even when storage is blocked
  }
}

export interface LobbyLayoutStoreState {
  layout: LobbyLayout
  setLayout: (layout: LobbyLayout) => void
  toggleLayout: () => void
}

export const useLobbyLayoutStore = create<LobbyLayoutStoreState>((set, get) => ({
  layout: readStoredLobbyLayout(),
  setLayout: (layout) => {
    persistLobbyLayout(layout)
    set({ layout })
  },
  toggleLayout: () => {
    const next: LobbyLayout = get().layout === 'classic' ? 'modern' : 'classic'
    persistLobbyLayout(next)
    set({ layout: next })
  },
}))
