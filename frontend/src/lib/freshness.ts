/**
 * Antigüedad de los datos de una dependencia.
 *
 * Regla de operación: una acción que depende de datos viejos no se habilita.
 * La UI debe poder decir cuándo se leyó cada fuente y distinguir «sin datos»
 * (nunca llegó) de «caducado» (llegó, pero ya no es confiable).
 */
export type Freshness = 'fresh' | 'stale' | 'offline' | 'unavailable'

/** Tiempos máximos razonables para cada sondeo del panel (ms). */
export const FRESHNESS_TTL = {
  obs: 6_000,
  live: 5_000,
  replay: 8_000,
  serie: 12_000,
  torneo: 10_000,
} as const

/** `readAt` es el instante de recepción local, no el del servidor. */
export function freshnessOf(readAt: number | null, ttl: number, now = Date.now()): Freshness {
  if (readAt === null) return 'unavailable'
  const edad = now - readAt
  if (edad < 0) return 'fresh'
  return edad <= ttl ? 'fresh' : 'stale'
}

export function ageLabel(readAt: number | null, now = Date.now()): string {
  if (readAt === null) return 'sin datos'
  const segundos = Math.max(0, Math.round((now - readAt) / 1000))
  if (segundos < 2) return 'ahora'
  if (segundos < 60) return `hace ${segundos} s`
  const minutos = Math.round(segundos / 60)
  return `hace ${minutos} min`
}

/** Solo `fresh` permite acciones que ordenan algo en OBS, la partida o la salida. */
export function canAct(freshness: Freshness): boolean {
  return freshness === 'fresh'
}

export function freshnessLabel(freshness: Freshness): string {
  if (freshness === 'fresh') return 'al día'
  if (freshness === 'stale') return 'desactualizado'
  if (freshness === 'offline') return 'sin conexión'
  return 'no disponible'
}
