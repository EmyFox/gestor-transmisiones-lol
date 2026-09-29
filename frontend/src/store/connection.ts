import { create } from 'zustand'

type ConnectionStatus = 'comprobando' | 'online' | 'offline'

interface ConnectionState {
  api: ConnectionStatus
  websocket: ConnectionStatus
  setApi: (status: ConnectionStatus) => void
  setWebsocket: (status: ConnectionStatus) => void
}

export const useConnectionStore = create<ConnectionState>()((set) => ({
  api: 'comprobando',
  websocket: 'comprobando',
  setApi: (api) => set({ api }),
  setWebsocket: (websocket) => set({ websocket }),
}))
