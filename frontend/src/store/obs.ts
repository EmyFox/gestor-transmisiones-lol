import { create } from 'zustand'

export interface ObsState {
  connected: boolean
  configured: boolean
  password_saved: boolean
  version: string
  scenes: string[]
  program_scene: string
  preview_scene: string
  studio_mode: boolean
  streaming: boolean
  recording: boolean
  draft_scene: string
  draft_url: string
  base_scenes: string[]
  /** Escenas de show presentes en OBS (aditivo). */
  show_scenes?: string[]
  /** Escenas de control que nunca deben ir a programa (aditivo). */
  internal_scenes?: string[]
  /** Escenas ajenas al set que requieren clasificaciÃ³n (aditivo). */
  foreign_scenes?: string[]
  /** Marca de lectura del servidor, ISO UTC (aditivo). */
  read_at?: string
  camera_review?: { at: string | null; ok: boolean | null; colocadas: number; detail: string }
}

export interface StudioPreviews {
  program: string
  preview: string
  program_scene: string
  preview_scene: string
  studio_mode: boolean
}

/** Fases de una orden: nunca se presenta una respuesta perdida como Ã©xito. */
export type CommandPhase = 'sending' | 'accepted' | 'confirmed' | 'failed' | 'unknown'

const CLAVE_INCIDENTES = 'fox-incidentes:v1'

const guardarIncidentes = (lista: Incidente[]) => {
  try { localStorage.setItem(CLAVE_INCIDENTES, JSON.stringify(lista.slice(0, 50))) } catch { /* sin almacenamiento */ }
}

const leerIncidentes = (): Incidente[] => {
  try {
    const crudo = localStorage.getItem(CLAVE_INCIDENTES)
    const datos = crudo ? JSON.parse(crudo) : []
    if (!Array.isArray(datos)) return []
    return datos.filter((i) => i && typeof i.detalle === 'string').slice(0, 50)
  } catch {
    return []
  }
}

const registrarIncidente = (previos: Incidente[], origen: string, detalle: string): Incidente[] => {
  const lista = [{ at: Date.now(), origen, detalle }, ...previos].slice(0, 50)
  guardarIncidentes(lista)
  return lista
}

export interface Incidente {
  at: number
  origen: string
  detalle: string
}

export interface CommandStatus {
  id: number
  path: string
  phase: CommandPhase
  detail: string
  at: number
}

interface ObsStore {
  obs: ObsState | null
  preview: string | null
  previews: StudioPreviews | null
  loading: boolean
  busy: boolean
  error: string | null
  /** RecepciÃ³n local de la Ãºltima lectura correcta; permite mostrar antigÃ¼edad. */
  updatedAt: number | null
  /** RecepciÃ³n local del Ãºltimo fallo de lectura. */
  failedAt: number | null
  /** Lectura del servidor (`read_at`), separada de la recepciÃ³n local. */
  serverReadAt: string | null
  /** Estado de la Ãºltima orden enviada a OBS. */
  lastCommand: CommandStatus | null
  incidentes: Incidente[]
  /** Vista previa como video (MJPEG) en lugar de capturas fijas. */
  video: boolean
  setVideo: (video: boolean) => void
  refresh: () => Promise<void>
  refreshPreview: () => Promise<void>
  refreshPreviews: () => Promise<void>
  /**
   * EnvÃ­a una orden y confirma el resultado con una relectura de OBS.
   * `verificar` permite exigir que el estado leÃ­do refleje el cambio.
   *
   * Devuelve la fase final: solo `confirmed` es Ã©xito. `unknown` significa que
   * la orden pudo aplicarse y no se debe presentar como hecha ni repetirla a
   * ciegas; `failed` es un rechazo seguro.
   */
  command: (path: string, body?: object, verificar?: (obs: ObsState) => boolean) => Promise<CommandPhase>
  clearError: () => void
  limpiarIncidentes: () => void
}

const readError = async (response: Response) => {
  try {
    const data = await response.json()
    return typeof data.detail === 'string' ? data.detail : `Error HTTP ${response.status}`
  } catch {
    return `Error HTTP ${response.status}`
  }
}

// Lectura compartida: si una captura tarda mÃ¡s que el intervalo, los llamadores
// esperan la misma promesa en vez de leer un estado viejo o apilar peticiones.
let refrescoEstado: Promise<void> | null = null
let refrescandoVistas = false
let contadorOrdenes = 0
// Reserva por recurso: una orden OBS pendiente no bloquea una de la partida.
const ordenesEnCurso = new Set<string>()

/** Precarga la imagen para que el cambio no produzca parpadeo. */
const precargar = (src: string) =>
  new Promise<void>((resolve) => {
    if (!src) return resolve()
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve()
    img.onerror = () => resolve()
    img.src = src
    if (img.complete) resolve()
  })

export const useObsStore = create<ObsStore>()((set, get) => ({
  obs: null,
  preview: null,
  previews: null,
  loading: true,
  busy: false,
  error: null,
  updatedAt: null,
  failedAt: null,
  serverReadAt: null,
  lastCommand: null,
  incidentes: leerIncidentes(),
  video: true,
  setVideo: (video) => set({ video }),
  refresh: () => {
    if (!refrescoEstado) {
      refrescoEstado = (async () => {
        const control = new AbortController()
        const limite = window.setTimeout(() => control.abort(), 15_000)
        try {
          const response = await fetch('/api/obs/state', { signal: control.signal })
          if (!response.ok) throw new Error(await readError(response))
          const obs = (await response.json()) as ObsState & { read_at?: string }
          // No se borra el Ãºltimo cuadro al cambiar de escena: evita el parpadeo
          // y el hueco en blanco entre capturas.
          set((prev) => ({
            obs,
            loading: false,
            updatedAt: Date.now(),
            failedAt: null,
            serverReadAt: typeof obs.read_at === 'string' ? obs.read_at : null,
            preview: obs.connected ? prev.preview : null,
            previews: obs.connected ? prev.previews : null,
            // Un fallo de lectura se retira al recuperar; un fallo de orden se
            // conserva hasta que el operador lo cierre.
            error: prev.error === 'No se pudo consultar la API local.' ? null : prev.error,
          }))
        } catch {
          // Un fallo de lectura no se disfraza de estado vÃ¡lido: se retira el
          // estado para que ninguna acciÃ³n dependiente quede habilitada.
          set({
            obs: null,
            preview: null,
            previews: null,
            loading: false,
            failedAt: Date.now(),
            error: 'No se pudo consultar la API local.',
          })
        } finally {
          window.clearTimeout(limite)
        }
      })().finally(() => { refrescoEstado = null })
    }
    return refrescoEstado
  },
  refreshPreview: async () => {
    // Mantiene compatibilidad: si hay modo estudio usa el endpoint doble.
    await get().refreshPreviews()
  },
  refreshPreviews: async () => {
    // Con el video activo no hace falta capturar imÃ¡genes fijas: el stream ya
    // muestra el cuadro en vivo y asÃ­ no compiten por OBS.
    if (get().video) return
    if (!get().obs?.connected || refrescandoVistas) return
    refrescandoVistas = true
    const control = new AbortController()
    const limite = window.setTimeout(() => control.abort(), 15_000)
    try {
      const response = await fetch('/api/obs/studio-previews', { signal: control.signal })
      if (!response.ok) return
      const data = (await response.json()) as StudioPreviews
      // Se decodifican antes de mostrarlas: el cambio de cuadro no parpadea.
      await Promise.all([precargar(data.program), precargar(data.preview)])
      set({ previews: data, preview: data.program || get().preview })
    } catch {
      // A failed screenshot should not disable scene and output controls.
    } finally {
      window.clearTimeout(limite)
      refrescandoVistas = false
    }
  },
  command: async (path, body, verificar) => {
    const recurso = path.split('/').filter(Boolean)[1] ?? path
    if (ordenesEnCurso.has(recurso)) return 'failed'
    ordenesEnCurso.add(recurso)
    const id = ++contadorOrdenes
    // Si habÃ­a una lectura en curso, pudo empezar antes de esta orden: tras
    // esperarla se fuerza otra para confirmar con estado posterior al POST.
    const lecturaPrevia = refrescoEstado
    const ahora = Date.now()
    // Varias Ã³rdenes de recursos distintos pueden solaparse: el feedback visible
    // se queda con la mÃ¡s reciente y no lo pisa una respuesta vieja.
    const publicar = (phase: CommandPhase, detail: string) => set((prev) => ({
      lastCommand: (prev.lastCommand?.id ?? 0) > id
        ? prev.lastCommand
        : { id, path, phase, detail, at: Date.now() },
    }))
    set({
      busy: true,
      error: null,
      lastCommand: { id, path, phase: 'sending', detail: 'Enviandoâ€¦', at: ahora },
    })
    try {
      // Tiempo mÃ¡ximo: si la API no responde, la orden queda en resultado
      // desconocido (pudo aplicarse), nunca en Ã©xito ni en fallo seguro.
      const control = new AbortController()
      const limite = window.setTimeout(() => control.abort(), 10_000)
      let datos: { ok?: boolean; motivo?: string } | null = null
      try {
        const response = await fetch(path, {
          method: 'POST',
          headers: body ? { 'Content-Type': 'application/json' } : undefined,
          body: body ? JSON.stringify(body) : undefined,
          signal: control.signal,
        })
        if (!response.ok) throw new Error(await readError(response))
        // Un 200 con `ok:false` es un fallo funcional, no un Ã©xito.
        try { datos = await response.json() } catch { datos = null }
      } finally {
        window.clearTimeout(limite)
      }
      if (datos && datos.ok === false) throw new Error(datos.motivo || 'La orden fue rechazada.')
      publicar('accepted', 'Aceptada; confirmando con OBSâ€¦')
      await get().refresh()
      if (lecturaPrevia) await get().refresh()
      await get().refreshPreviews()
      const estado = get().obs
      if (!estado?.connected) {
        // La orden pudo aplicarse, pero no hay relectura: resultado desconocido.
        publicar('unknown', 'OBS no confirmÃ³ el cambio; verifica en OBS.')
        return 'unknown'
      }
      if (verificar && !verificar(estado)) {
        publicar('unknown', 'OBS aceptÃ³ la orden pero el estado no coincide.')
        return 'unknown'
      }
      publicar('confirmed', 'Confirmada por OBS.')
      return 'confirmed'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        const detalle = 'La API no respondiÃ³ en 10 s; la orden pudo aplicarse. Verifica en OBS antes de repetirla.'
        set((prev) => ({
          error: detalle,
          lastCommand: (prev.lastCommand?.id ?? 0) > id
            ? prev.lastCommand
            : { id, path, phase: 'unknown', detail: detalle, at: Date.now() },
          incidentes: registrarIncidente(prev.incidentes, path, detalle),
        }))
        return 'unknown'
      }
      const detalle = error instanceof Error ? error.message : 'La operaciÃ³n fallÃ³.'
      set((prev) => ({
        error: detalle,
        lastCommand: (prev.lastCommand?.id ?? 0) > id
          ? prev.lastCommand
          : { id, path, phase: 'failed', detail: detalle, at: Date.now() },
        incidentes: registrarIncidente(prev.incidentes, path, detalle),
      }))
      return 'failed'
    } finally {
      ordenesEnCurso.delete(recurso)
      set({ busy: ordenesEnCurso.size > 0 })
    }
  },
  clearError: () => set({ error: null }),
  limpiarIncidentes: () => { try { localStorage.removeItem(CLAVE_INCIDENTES) } catch { /* sin almacenamiento */ } set({ incidentes: [] }) },
}))
