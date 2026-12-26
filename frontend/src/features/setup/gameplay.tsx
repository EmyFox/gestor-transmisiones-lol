import { useEffect, useRef, useState } from 'react'
import { Eye, Monitor } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function HudJuegoCard() {
  const [estado, setEstado] = useState({ disponible: false, auto: true, oculto: false })
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')

  const consultar = async () => {
    if (document.hidden) return
    try {
      const respuesta = await fetch('/api/lol/interfaz')
      if (!respuesta.ok) throw new Error()
      const datos = await respuesta.json()
      const interfaz = datos.interfaz || {}
      setEstado({
        disponible: Boolean(datos.disponible),
        auto: Boolean(datos.auto),
        oculto: Boolean(datos.disponible) && interfaz.interfaceAll === false && interfaz.interfaceMinimap === true,
      })
    } catch {
      setEstado((previo) => ({ ...previo, disponible: false }))
    }
  }

  useEffect(() => {
    void consultar()
    const t = window.setInterval(() => { void consultar() }, 3000)
    return () => window.clearInterval(t)
  }, [])

  const accion = async (modo: 'hud' | 'todo') => {
    setOcupado(true)
    setAviso('')
    try {
      const respuesta = await fetch('/api/lol/interfaz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: modo }),
      })
      const datos = await respuesta.json()
      if (!datos.ok) setAviso(datos.motivo || 'No se pudo aplicar.')
    } catch {
      setAviso('No se pudo contactar con la API local.')
    } finally {
      setOcupado(false)
      void consultar()
    }
  }

  return (
    <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3.5">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Eye className="size-4" /></div>
        <div className="flex-1">
          <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">HUD del juego</h2>
          <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">
            {!estado.disponible ? 'cliente sin replay api' : estado.oculto ? 'oculto · mapa y cámara' : 'visible'}
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button
          disabled={!estado.disponible || ocupado}
          onClick={() => void accion('hud')}
          className="h-11 rounded-md bg-[var(--ui-accent)] text-[11px] font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
        >
          Ocultar
        </Button>
        <Button
          variant="outline"
          disabled={!estado.disponible || ocupado}
          onClick={() => void accion('todo')}
          className="h-11 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] text-[11px] font-black tracking-widest text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]"
        >
          Mostrar todo
        </Button>
      </div>
      <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-mute)] uppercase">
        {estado.auto ? 'Automático: se oculta al empezar la partida y vuelve al terminar.' : 'Automático en pausa: se reactiva al volver a ocultar.'}
      </p>
      {aviso && <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{aviso}</p>}
    </section>
  )
}

/* ─────────────────── Jugador en cámara ─────────────────── */

export type PanelGameplayModo = 'compacto' | 'detalle'

export function PanelGameplayCard() {
  const [modo, setModo] = useState<PanelGameplayModo>('compacto')
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'guardando' | 'error'>('cargando')
  const [aviso, setAviso] = useState('')
  const guardando = useRef(false)
  const revision = useRef(0)

  useEffect(() => {
    let vivo = true
    const consultar = async () => {
      if (guardando.current || document.hidden) return
      const consulta = revision.current
      try {
        const respuesta = await fetch('/api/hud', { cache: 'no-store' })
        if (!respuesta.ok) throw new Error()
        const datos = await respuesta.json()
        if (!vivo || guardando.current || consulta !== revision.current) return
        setModo(datos.panelModo === 'detalle' ? 'detalle' : 'compacto')
        setEstado('listo')
        setAviso('')
      } catch {
        if (vivo && !guardando.current && consulta === revision.current) {
          setEstado('error')
          setAviso('No se pudo consultar el modo del HUD.')
        }
      }
    }
    void consultar()
    const timer = window.setInterval(() => { void consultar() }, 4000)
    return () => { vivo = false; window.clearInterval(timer) }
  }, [])

  const cambiar = async (siguiente: PanelGameplayModo) => {
    if (guardando.current || estado !== 'listo' || siguiente === modo) return
    guardando.current = true
    revision.current += 1
    setEstado('guardando')
    setAviso('')
    try {
      const respuesta = await fetch('/api/hud/panel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo: siguiente }),
      })
      const datos = await respuesta.json()
      if (!respuesta.ok || !datos.ok || datos.modo !== siguiente) throw new Error()
      setModo(siguiente)
      setEstado('listo')
    } catch {
      setEstado('error')
      setAviso('No se pudo cambiar el modo. Revisa la API local.')
    } finally {
      guardando.current = false
    }
  }

  return (
    <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3.5">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Monitor className="size-4" /></div>
        <div className="flex-1">
          <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Paneles del Gameplay</h2>
          <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">
            {estado === 'cargando' ? 'consultando…' : estado === 'guardando' ? 'aplicando…' : `modo ${modo}`}
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Modo de paneles del Gameplay">
        {(['compacto', 'detalle'] as const).map((opcion) => (
          <Button
            key={opcion}
            type="button"
            aria-pressed={modo === opcion}
            disabled={estado !== 'listo'}
            onClick={() => void cambiar(opcion)}
            variant={modo === opcion ? 'default' : 'outline'}
            className={`h-11 rounded-md text-[11px] font-black tracking-widest uppercase ${modo === opcion ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-ink)] hover:brightness-110' : 'border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] text-[var(--ui-text)] hover:bg-[var(--ui-surface-3)]'}`}
          >
            {opcion === 'compacto' ? 'Compacto' : 'Detallado'}
          </Button>
        ))}
      </div>
      <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-mute)] uppercase">
        Compacto deja más mapa visible. Detallado muestra las estadísticas de los equipos. Se aplica al HUD en unos segundos.
      </p>
      {aviso && <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{aviso}</p>}
    </section>
  )
}


/* ─────────────────── Patrocinadores: mostrar u ocultar ─────────────────── */

