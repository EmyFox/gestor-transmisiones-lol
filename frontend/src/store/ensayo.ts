import { create } from 'zustand'

/**
 * Modo ensayo en seco.
 *
 * Bloquea TODA mutación a `/api/**` (POST/PUT/DELETE/PATCH) desde el navegador.
 * Las lecturas siguen siendo reales: no es un transporte fixture, y la UI debe
 * decirlo así. No hay fallback silencioso: si está activo, la orden falla con un
 * mensaje explícito.
 */
type FetchOriginal = typeof fetch

let original: FetchOriginal | null = null

const esMutacion = (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof entrada === 'string'
    ? entrada
    : entrada instanceof URL
      ? entrada.href
      : entrada.url
  const metodo = (init?.method || (entrada instanceof Request ? entrada.method : 'GET')).toUpperCase()
  return url.includes('/api/') && !['GET', 'HEAD', 'OPTIONS'].includes(metodo)
}

const fetchVigilado: typeof fetch = async (entrada, init) => {
  if (esMutacion(entrada, init)) {
    throw new Error('Modo ensayo en seco: las órdenes de emisión están bloqueadas.')
  }
  return (original ?? window.fetch)(entrada, init)
}

interface EnsayoState {
  activo: boolean
  activar: () => void
  desactivar: () => void
}

export const useEnsayo = create<EnsayoState>()((set) => ({
  activo: false,
  activar: () => {
    if (!original && typeof window !== 'undefined') {
      original = window.fetch
      window.fetch = fetchVigilado
    }
    set({ activo: true })
  },
  desactivar: () => {
    if (original) {
      window.fetch = original
      original = null
    }
    set({ activo: false })
  },
}))
