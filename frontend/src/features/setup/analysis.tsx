import { useEffect, useState } from 'react'
import { ExternalLink, Swords } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dot } from '@/components/ui/dot'
import { Tag } from '@/components/ui/tag'
import { useObsStore } from '@/store/obs'
import { ROLES } from '@/features/equipos/model'

export interface AnalisisEstado {
  fuente?: string
  actualizado?: number
  progreso?: number
  ocupado?: boolean
  aviso?: string
  draftConectado?: boolean
  tieneResultado?: boolean
}

export interface CampeonOpcion {
  id: number
  nombre: string
  icono: string
}

export function AnalisisCard({ configuracion = false }: { configuracion?: boolean }) {
  const { obs, busy, command, refresh } = useObsStore()
  const connected = Boolean(obs?.connected)
  const sceneReady = Boolean(obs && obs.scenes.includes('OBS FOX | Análisis pre game'))
  const [estado, setEstado] = useState<AnalisisEstado>({})
  const [modo, setModo] = useState<'auto' | 'manual'>('auto')
  const [manual, setManual] = useState<{ azul: Record<string, number | null>; rojo: Record<string, number | null> }>({ azul: {}, rojo: {} })
  const [campeones, setCampeones] = useState<CampeonOpcion[]>([])
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [vista, setVista] = useState('TOP')
  const [auto, setAuto] = useState(false)
  const [tema, setTema] = useState<'oscuro' | 'claro'>('oscuro')

  useEffect(() => {
    let vivo = true
    const leerEstado = async () => {
      try {
        const r = await fetch('/api/analisis/estado', { cache: 'no-store' })
        if (!r.ok) return
        const datos = await r.json()
        if (vivo) setEstado(datos)
      } catch { /* sin datos */ }
    }
    const leerOpciones = async () => {
      try {
        const r = await fetch('/api/analisis/opciones', { cache: 'no-store' })
        if (!r.ok) return
        const datos = await r.json()
        if (!vivo) return
        setCampeones(Array.isArray(datos.campeones) ? datos.campeones : [])
        setModo(datos.modo === 'manual' ? 'manual' : 'auto')
        setManual({ azul: (datos.manual || {}).azul || {}, rojo: (datos.manual || {}).rojo || {} })
      } catch { /* sin opciones */ }
    }
    void leerEstado()
    void leerOpciones()
    const t = window.setInterval(() => { void leerEstado() }, 4000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [])

  const refrescar = async () => {
    setAviso('')
    try {
      await fetch('/api/analisis/refrescar', { method: 'POST' })
    } catch {
      setAviso('No se pudo pedir el análisis.')
    }
  }

  const guardarPicks = async (siguienteModo = modo) => {
    setGuardando(true)
    setAviso('')
    try {
      const r = await fetch('/api/analisis/picks', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo: siguienteModo, manual }),
      })
      if (!r.ok) throw new Error()
    } catch {
      setAviso('No se guardaron los picks manuales.')
    } finally {
      setGuardando(false)
    }
  }

  const cambiarModo = (nuevo: 'auto' | 'manual') => {
    setModo(nuevo)
    void guardarPicks(nuevo)
  }

  const setCampeon = (lado: 'azul' | 'rojo', rol: string, valor: string) => {
    setManual((prev) => ({ ...prev, [lado]: { ...prev[lado], [rol]: valor ? Number(valor) : null } }))
  }

  const fijarVista = async (siguienteVista: string, siguienteAuto = auto, siguienteTema = tema) => {
    setVista(siguienteVista)
    setAuto(siguienteAuto)
    setTema(siguienteTema)
    setAviso('')
    try {
      const r = await fetch('/api/analisis/foco', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vista: siguienteVista, auto: siguienteAuto, seg: 20, tema: siguienteTema }),
      })
      if (!r.ok) throw new Error()
      void refresh()
    } catch {
      setAviso('No se pudo cambiar la diapositiva en OBS.')
    }
  }

  const siguiente = () => {
    const orden = ['TOP', 'JUN', 'MID', 'BOT', 'SUP', 'general']
    const actual = Math.max(0, orden.indexOf(vista))
    void fijarVista(orden[(actual + 1) % orden.length], false)
  }

  const hace = (marca?: number) => {
    if (!marca) return 'sin datos'
    const segundos = Math.max(0, Math.round(Date.now() / 1000 - marca))
    if (segundos < 60) return `hace ${segundos} s`
    return `hace ${Math.round(segundos / 60)} min`
  }

  return (
    <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Swords className="size-4" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Análisis pre game</h2>
          <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Comparativa por carril · Riot</p>
        </div>
        <Tag tone={estado.ocupado ? 'warn' : estado.fuente ? 'pvw' : 'idle'}>
          {estado.ocupado ? `${Math.round((estado.progreso || 0) * 100)}%` : estado.fuente || 'Sin datos'}
        </Tag>
      </div>

      <div className="mt-3 flex items-center gap-2.5 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-3 py-2.5">
        <Dot on={Boolean(estado.tieneResultado)} tone="prev" pulse={Boolean(estado.ocupado)} />
        <span className="min-w-0 flex-1 font-mono text-[10.5px] leading-snug text-[var(--ui-dim)] uppercase">
          {estado.aviso || (estado.tieneResultado ? `Actualizado ${hace(estado.actualizado)}` : 'Esperando picks del draft')}
        </span>
        {estado.draftConectado && <span className="shrink-0 font-mono text-[9px] tracking-wider text-[var(--ui-mute)] uppercase">draft ws</span>}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button disabled={busy} onClick={() => void refrescar()} className="h-10 rounded-md bg-[var(--ui-accent)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-accent-ink)] uppercase hover:brightness-110">
          Actualizar
        </Button>
        {configuracion && <Button
          disabled={!connected || busy}
          variant="outline"
          onClick={() => void command('/api/obs/analysis-scene')}
          className="h-10 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]"
        >
          {sceneReady ? 'Verificar escena' : 'Crear escena'}
        </Button>}
      </div>
      {configuracion && <>
      <a
        href="/scenes/analisis.html"
        target="_blank"
        rel="noreferrer"
        className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)] hover:text-[var(--ui-text)]"
      >
        Abrir overlay <ExternalLink className="size-3.5" />
      </a>

      <div className="mt-3 flex items-center gap-2">
        <span className="font-mono text-[9px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Picks</span>
        {(['auto', 'manual'] as const).map((opcion) => (
          <button
            key={opcion}
            type="button"
            disabled={guardando}
            onClick={() => cambiarModo(opcion)}
            className={`rounded-md border px-2.5 py-1 font-mono text-[10px] font-black tracking-wide uppercase ${modo === opcion ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-mute)] hover:text-[var(--ui-text)]'}`}
          >
            {opcion === 'auto' ? 'Draft/Live' : 'Manual'}
          </button>
        ))}
        {modo === 'manual' && (
          <button type="button" disabled={guardando} onClick={() => void guardarPicks()} className="ml-auto font-mono text-[10px] font-black tracking-widest text-[var(--ui-accent)] uppercase hover:opacity-70">
            guardar
          </button>
        )}
      </div>

      {modo === 'manual' && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(['azul', 'rojo'] as const).map((lado) => (
            <div key={lado} className="flex flex-col gap-1.5">
              <span className={`font-mono text-[9px] font-black tracking-widest uppercase ${lado === 'azul' ? 'text-[#57a5ff]' : 'text-[#ff5f5f]'}`}>{lado}</span>
              {ROLES.map((rol) => (
                <select
                  key={rol}
                  value={manual[lado]?.[rol] ?? ''}
                  onChange={(e) => setCampeon(lado, rol, e.target.value)}
                  className="h-8 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 font-mono text-[10px] text-[var(--ui-text)] outline-none focus:border-[var(--ui-accent)]"
                >
                  <option value="">{rol} —</option>
                  {campeones.map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre}</option>
                  ))}
                </select>
              ))}
            </div>
          ))}
        </div>
      )}

      </>}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="w-full font-mono text-[9px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Presentación</span>
        {(['general', ...ROLES] as const).map((opcion) => (
          <button
            key={opcion}
            type="button"
            disabled={!connected}
            onClick={() => void fijarVista(opcion, false)}
            className={`rounded-md border px-2 py-1 font-mono text-[10px] font-black tracking-wide uppercase disabled:opacity-40 ${!auto && vista === opcion ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-dim)] hover:text-[var(--ui-text)]'}`}
          >
            {opcion === 'general' ? 'General' : opcion}
          </button>
        ))}
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <button
          type="button"
          disabled={!connected}
          onClick={() => void fijarVista(vista, true)}
          className={`rounded-md border px-2 py-1 font-mono text-[10px] font-black tracking-wide uppercase disabled:opacity-40 ${auto ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-dim)] hover:text-[var(--ui-text)]'}`}
        >
          Auto 20 s
        </button>
        <button
          type="button"
          disabled={!connected}
          onClick={siguiente}
          className="rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] px-2 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-2)] disabled:opacity-40"
        >
          Siguiente
        </button>
        <button
          type="button"
          disabled={!connected}
          onClick={() => void fijarVista(vista, auto, tema === 'claro' ? 'oscuro' : 'claro')}
          className={`rounded-md border px-2 py-1 font-mono text-[10px] font-black tracking-wide uppercase disabled:opacity-40 ${tema === 'claro' ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] text-[var(--ui-dim)] hover:text-[var(--ui-text)]'}`}
        >
          {tema === 'claro' ? 'Claro' : 'Oscuro'}
        </button>
        <span className="ml-auto font-mono text-[9px] tracking-wider text-[var(--ui-mute)] uppercase">
          {auto ? 'auto' : vista === 'general' ? 'general' : vista}
        </span>
      </div>

      {aviso && <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{aviso}</p>}
    </section>
  )
}

/* ────────────────────────────── Mesa de análisis ────────────────────────────── */


export function AnalisisPesosCard() {
  const [pesos, setPesos] = useState({ rango: 0.45, forma: 0.30, maestria: 0.25 })
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'guardando' | 'guardado' | 'error'>('cargando')

  useEffect(() => {
    let vivo = true
    fetch('/api/analisis/pesos', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((datos) => {
        if (!vivo || !datos) return
        setPesos({ rango: Number(datos.rango ?? 0.45), forma: Number(datos.forma ?? 0.3), maestria: Number(datos.maestria ?? 0.25) })
        setEstado('listo')
      })
      .catch(() => { if (vivo) setEstado('error') })
    return () => { vivo = false }
  }, [])

  const guardar = async () => {
    setEstado('guardando')
    try {
      const r = await fetch('/api/analisis/pesos', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pesos) })
      if (!r.ok) throw new Error()
      setEstado('guardado')
    } catch {
      setEstado('error')
    }
  }

  const filas = [
    { clave: 'rango' as const, etiqueta: 'Rango' },
    { clave: 'forma' as const, etiqueta: 'Forma reciente' },
    { clave: 'maestria' as const, etiqueta: 'Maestría' },
  ]

  return (
    <section className="mt-4 max-w-3xl rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Swords className="size-4" /></div>
        <div className="flex-1">
          <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Análisis pre game · pesos</h2>
          <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Cómo pesa cada eje en la ventaja por carril</p>
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {filas.map((fila) => (
          <label key={fila.clave} className="flex items-center gap-3">
            <span className="w-32 shrink-0 font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">{fila.etiqueta}</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(pesos[fila.clave] * 100)}
              onChange={(e) => setPesos({ ...pesos, [fila.clave]: Number(e.target.value) / 100 })}
              className="h-2 flex-1 cursor-pointer accent-[var(--ui-accent)]"
            />
            <span className="w-12 shrink-0 text-right font-mono text-[11px] text-[var(--ui-dim)]">{Math.round(pesos[fila.clave] * 100)}%</span>
          </label>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button disabled={estado === 'guardando'} onClick={() => void guardar()} className="h-10 rounded-md bg-[var(--ui-accent)] px-4 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110">
          Guardar pesos
        </Button>
        <span className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">
          {estado === 'cargando' && 'cargando…'}
          {estado === 'guardando' && 'guardando…'}
          {estado === 'guardado' && 'guardado'}
          {estado === 'error' && 'no se pudo guardar'}
        </span>
      </div>
    </section>
  )
}

/* ────────────────────────────── Jugadores ────────────────────────────── */

