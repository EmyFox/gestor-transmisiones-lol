import { useCallback, useEffect, useRef, useState } from 'react'

export type TipoRed = 'ethernet' | 'wifi' | 'vpn' | 'otra'

export interface InterfazRed {
  nombre: string
  tipo: TipoRed
  descripcion: string
  velocidad_mbps: number | null
}

export interface RedEstado {
  internet: boolean
  latencia_ms: number | null
  ip_local: string | null
  interfaz: InterfazRed | null
  comprobado: string
}

const INTERVALO = 15_000

/**
 * Estado de red del equipo: se consulta al abrir, cada 15 s y al recuperar
 * visibilidad. El sondeo se pausa con la pestaña oculta.
 */
export function useRedEstado() {
  const [estado, setEstado] = useState<RedEstado | null>(null)
  const [consultando, setConsultando] = useState(false)
  const [fallo, setFallo] = useState(false)
  const peticion = useRef<AbortController | null>(null)

  const consultar = useCallback(async (forzar = false) => {
    peticion.current?.abort()
    const control = new AbortController()
    peticion.current = control
    setConsultando(true)
    try {
      const respuesta = await fetch(`/api/red${forzar ? '?forzar=1' : ''}`, { signal: control.signal })
      if (!respuesta.ok) throw new Error(`red ${respuesta.status}`)
      const datos = (await respuesta.json()) as RedEstado
      if (control.signal.aborted) return
      setEstado(datos)
      setFallo(false)
    } catch {
      if (!control.signal.aborted) setFallo(true)
    } finally {
      if (!control.signal.aborted) setConsultando(false)
    }
  }, [])

  useEffect(() => {
    const comprobar = () => {
      if (!document.hidden) void consultar()
    }
    comprobar()
    const timer = window.setInterval(comprobar, INTERVALO)
    const alCambiarVisibilidad = () => comprobar()
    const alCambiarConexion = () => comprobar()
    document.addEventListener('visibilitychange', alCambiarVisibilidad)
    window.addEventListener('online', alCambiarConexion)
    window.addEventListener('offline', alCambiarConexion)
    return () => {
      window.clearInterval(timer)
      peticion.current?.abort()
      document.removeEventListener('visibilitychange', alCambiarVisibilidad)
      window.removeEventListener('online', alCambiarConexion)
      window.removeEventListener('offline', alCambiarConexion)
    }
  }, [consultar])

  return { estado, consultando, fallo, consultar }
}
