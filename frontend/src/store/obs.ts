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
}

export interface StudioPreviews {
  program: string
  preview: string
  program_scene: string
  preview_scene: string
  studio_mode: boolean
}

interface ObsStore {
  obs: ObsState | null
  preview: string | null
  previews: StudioPreviews | null
  loading: boolean
  busy: boolean
  error: string | null
  /** Vista previa como video (MJPEG) en lugar de capturas fijas. */
  video: boolean
  setVideo: (video: boolean) => void
  refresh: () => Promise<void>
  refreshPreview: () => Promise<void>
  refreshPreviews: () => Promise<void>
  command: (path: string, body?: object) => Promise<boolean>
  clearError: () => void
}

const readError = async (response: Response) => {
  try {
    const data = await response.json()
    return typeof data.detail === 'string' ? data.detail : `Error HTTP ${response.status}`
  } catch {
    return `Error HTTP ${response.status}`
  }
}

// Evita peticiones encimadas: si una captura tarda más que el intervalo,
// la siguiente espera en vez de apilarse y llegar desordenada.
let refrescandoEstado = false
let refrescandoVistas = false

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
  video: true,
  setVideo: (video) => set({ video }),
  refresh: async () => {
    if (refrescandoEstado) return
    refrescandoEstado = true
    try {
      const response = await fetch('/api/obs/state')
      if (!response.ok) throw new Error(await readError(response))
      const obs = (await response.json()) as ObsState
      // No se borra el último cuadro al cambiar de escena: evita el parpadeo
      // y el hueco en blanco entre capturas.
      set({
        obs,
        loading: false,
        preview: obs.connected ? get().preview : null,
        previews: obs.connected ? get().previews : null,
      })
    } catch {
      set({ obs: null, preview: null, previews: null, loading: false, error: 'No se pudo consultar la API local.' })
    } finally {
      refrescandoEstado = false
    }
  },
  refreshPreview: async () => {
    // Mantiene compatibilidad: si hay modo estudio usa el endpoint doble.
    await get().refreshPreviews()
  },
  refreshPreviews: async () => {
    // Con el video activo no hace falta capturar imágenes fijas: el stream ya
    // muestra el cuadro en vivo y así no compiten por OBS.
    if (get().video) return
    if (!get().obs?.connected || refrescandoVistas) return
    refrescandoVistas = true
    try {
      const response = await fetch('/api/obs/studio-previews')
      if (!response.ok) return
      const data = (await response.json()) as StudioPreviews
      // Se decodifican antes de mostrarlas: el cambio de cuadro no parpadea.
      await Promise.all([precargar(data.program), precargar(data.preview)])
      set({ previews: data, preview: data.program || get().preview })
    } catch {
      // A failed screenshot should not disable scene and output controls.
    } finally {
      refrescandoVistas = false
    }
  },
  command: async (path, body) => {
    if (get().busy) return false
    set({ busy: true, error: null })
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      })
      if (!response.ok) throw new Error(await readError(response))
      await get().refresh()
      await get().refreshPreviews()
      return true
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'La operación falló.' })
      return false
    } finally {
      set({ busy: false })
    }
  },
  clearError: () => set({ error: null }),
}))
