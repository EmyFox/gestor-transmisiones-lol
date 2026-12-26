import { useEffect, useRef, useState } from 'react'
import { freshnessOf, FRESHNESS_TTL, type Freshness } from '@/lib/freshness'
import { TIPOS_REPETIBLES, type EventoLol } from './types'

interface EquiposLive {
  teams?: { blue?: { players?: { name?: string }[] }; red?: { players?: { name?: string }[] } }
  gameTime?: number
  totalEventos?: number
  ddragon?: string | null
  active?: boolean
  eventos?: EventoLol[]
}

interface EstadoRepeticion {
  activa?: boolean
  presentacion?: boolean
  motivo?: string
}

export interface VivoPartida {
  eventos: EventoLol[]
  tiempoJuego: number
  dd: string | null
  hayPartida: boolean
  activa: boolean
  presentando: boolean
  liveAt: number | null
  liveFailed: boolean
  freshness: Freshness
  /** Generación de partida: cambia al reiniciarse o al cambiar los equipos. */
  partida: number
  motivo: string
}

/**
 * Lectura de partida y repetición para la mesa de repeticiones.
 *
 * Reglas:
 * - Un fallo o una lectura vieja no rejuvenece datos (frescura explícita).
 * - Los eventos se identifican por `id`, no por posición.
 * - Un reinicio de partida (tiempo hacia atrás o menos eventos) incrementa
 *   `partida`, para invalidar la selección en curso.
 */
export function useVivoPartida(): VivoPartida {
  const [eventos, setEventos] = useState<EventoLol[]>([])
  const [tiempoJuego, setTiempoJuego] = useState(0)
  const [dd, setDd] = useState<string | null>(null)
  const [hayPartida, setHayPartida] = useState(false)
  const [activa, setActiva] = useState(false)
  const [presentando, setPresentando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [liveAt, setLiveAt] = useState<number | null>(null)
  const [liveFailed, setLiveFailed] = useState(false)
  const [partida, setPartida] = useState(0)
  const firma = useRef('')
  const anterior = useRef<{ equipos: string; tiempo: number; total: number } | null>(null)

  useEffect(() => {
    let vivo = true
    let enVuelo = false

    const leer = async () => {
      if (enVuelo || document.hidden) return
      enVuelo = true
      try {
        const [live, rep] = await Promise.all([
          fetch('/api/lol/live', { cache: 'no-store' }).then((r) => (r.ok ? (r.json() as Promise<EquiposLive>) : null)),
          fetch('/api/lol/repeticion', { cache: 'no-store' }).then((r) => (r.ok ? (r.json() as Promise<EstadoRepeticion>) : null)),
        ])
        if (!vivo) return
        if (rep) {
          setActiva(Boolean(rep.activa))
          setPresentando(Boolean(rep.presentacion))
          if (!rep.activa && rep.motivo) setMotivo(rep.motivo)
        }
        if (!live) {
          // Sin respuesta válida no se rejuvenece nada.
          setLiveFailed(true)
          return
        }

        const lista = (live.eventos ?? []).filter((e) => TIPOS_REPETIBLES[e.tipo])
        const equipos = [...(live.teams?.blue?.players ?? []), ...(live.teams?.red?.players ?? [])]
          .map((p) => p?.name ?? '')
          .join('|')
        const total = Number(live.totalEventos) || lista.length
        const tiempo = Number(live.gameTime) || 0
        const previo = anterior.current
        if (previo && (previo.equipos !== equipos || tiempo + 30 < previo.tiempo || total < previo.total)) {
          // Otra partida: la selección anterior deja de ser válida.
          setPartida((n) => n + 1)
        }
        anterior.current = { equipos, tiempo, total }

        setLiveAt(Date.now())
        setLiveFailed(false)
        setHayPartida(Boolean(live.active))
        setTiempoJuego(tiempo)
        setDd(live.ddragon ?? null)

        // Solo se repinta si la lista cambió de verdad (evita parpadeos).
        const nueva = lista.map((e) => e.id).join(',')
        if (nueva !== firma.current) {
          firma.current = nueva
          setEventos(lista.sort((a, b) => b.tiempo - a.tiempo).slice(0, 120))
        }
      } catch {
        if (vivo) setLiveFailed(true)
      } finally {
        enVuelo = false
      }
    }

    void leer()
    const timer = window.setInterval(() => { void leer() }, 1500)
    return () => { vivo = false; window.clearInterval(timer) }
  }, [])

  return {
    eventos,
    tiempoJuego,
    dd,
    hayPartida,
    activa,
    presentando,
    liveAt,
    liveFailed,
    freshness: liveFailed ? 'offline' : freshnessOf(liveAt, FRESHNESS_TTL.live),
    partida,
    motivo,
  }
}
