import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Camera,
  CircleAlert,
  Clapperboard,
  Contact,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  LayoutDashboard,
  ListVideo,
  Monitor,
  Moon,
  Play,
  Plug,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Scissors,
  Search,
  Settings2,
  Sparkles,
  Square,
  Swords,
  Sun,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConnectionStore } from '@/store/connection'
import { useObsStore, type ObsState } from '@/store/obs'

type Section = 'general' | 'equipos' | 'enfrentamiento' | 'jugadores' | 'apis' | 'pantallas' | 'torneo' | 'config'

const navigation = [
  { id: 'general', label: 'Cabina', short: 'CAB', icon: LayoutDashboard },
  { id: 'equipos', label: 'Equipos', short: 'EQP', icon: Users },
  { id: 'enfrentamiento', label: 'Enfrentamiento', short: 'ENF', icon: Swords },
  { id: 'jugadores', label: 'Jugadores', short: 'JUG', icon: Contact },
  { id: 'apis', label: 'APIs', short: 'API', icon: Plug },
  { id: 'pantallas', label: 'Pantallas', short: 'PNT', icon: Monitor },
  { id: 'torneo', label: 'Torneo', short: 'TOR', icon: Trophy },
  { id: 'config', label: 'Configuración', short: 'CFG', icon: Settings2 },
] as const

/** Guion del show: fija el orden del rundown y los atajos 1–9. */
const RUNDOWN = [
  'OBS FOX | Previa',
  'OBS FOX | Draft: Picks y Bans',
  'OBS FOX | Gameplay',
  'OBS FOX | Mesa de análisis',
  'OBS FOX | Casters',
  'OBS FOX | Pausa',
  'OBS FOX | Cierre',
]

const shortName = (scene: string) => scene.replace(/^OBS FOX\s\|\s?/, '')

function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(t)
  }, [])
  return now
}

const clock = (d: Date) =>
  [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':')

function readStoredTheme(): 'dark' | 'light' {
  try {
    const saved = window.localStorage.getItem('fox-theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* almacenamiento no disponible */
  }
  // La cabina abre en oscuro por defecto; el modo claro se recuerda si se elige.
  return 'dark'
}

function useTheme() {
  const [theme, setTheme] = useState<'dark' | 'light'>(readStoredTheme)
  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light')
    document.documentElement.classList.toggle('dark', theme === 'dark')
    try {
      window.localStorage.setItem('fox-theme', theme)
    } catch {
      /* almacenamiento no disponible */
    }
  }, [theme])
  return { theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) }
}

/* ────────────────────────────── Piezas base ────────────────────────────── */

function Dot({ on, tone = 'accent', pulse }: { on: boolean; tone?: 'accent' | 'live' | 'prev'; pulse?: boolean }) {
  const color = !on
    ? 'bg-[var(--ui-mute)]'
    : tone === 'live'
      ? 'bg-[var(--ui-live-solid)] shadow-[0_0_8px_var(--ui-live-solid)]'
      : tone === 'prev'
        ? 'bg-[var(--ui-prev-solid)] shadow-[0_0_8px_var(--ui-prev-solid)]'
        : 'bg-[var(--ui-accent)] shadow-[0_0_8px_var(--ui-accent)]'
  return <span className={`size-2 shrink-0 rounded-full ${color} ${pulse && on ? 'animate-pulse' : ''}`} />
}

function Tag({ tone, children }: { tone: 'live' | 'pvw' | 'idle' | 'warn'; children: React.ReactNode }) {
  const map = {
    live: 'border-[var(--ui-live-bd)] bg-[var(--ui-live-bg)] text-[var(--ui-live-ink)]',
    pvw: 'border-[var(--ui-prev-bd)] bg-[var(--ui-prev-bg)] text-[var(--ui-prev-ink)]',
    idle: 'border-[var(--ui-idle-bd)] bg-[var(--ui-idle-bg)] text-[var(--ui-idle-ink)]',
    warn: 'border-[var(--ui-warn-bd)] bg-[var(--ui-warn-bg)] text-[var(--ui-warn-ink)]',
  } as const
  return (
    <span className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] font-black tracking-widest uppercase ${map[tone]}`}>
      {children}
    </span>
  )
}

/* ────────────────────────────── Barra superior ────────────────────────────── */

function Header({ obs }: { obs: ObsState | null }) {
  const now = useClock()
  const { api, websocket } = useConnectionStore()
  const { loading, refresh, refreshPreviews } = useObsStore()
  const { theme, toggle } = useTheme()
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-[var(--ui-border)] bg-[var(--ui-surface-3)] px-3 sm:px-4">
      <div className="flex items-center gap-2.5">
        <div className="relative flex size-7 items-center justify-center rounded-md bg-[var(--ui-accent)] text-[var(--ui-accent-ink)]">
          <Radio className="size-4" strokeWidth={2.6} />
          {obs?.streaming && <span className="absolute -top-0.5 -right-0.5 size-2.5 animate-pulse rounded-full border-2 border-[var(--ui-surface-3)] bg-[var(--ui-live-solid)]" />}
        </div>
        <span className="text-[15px] font-black tracking-tight text-[var(--ui-text)]">OBS <span className="text-[var(--ui-accent)]">FOX</span></span>
        <span className="hidden font-mono text-[10px] tracking-[0.2em] text-[var(--ui-mute)] uppercase sm:inline">Show control</span>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <Tag tone={api === 'online' ? 'pvw' : 'idle'}>API</Tag>
        <Tag tone={websocket === 'online' ? 'pvw' : 'idle'}>WS</Tag>
        <Tag tone={obs?.connected ? 'pvw' : 'idle'}>OBS</Tag>
      </div>

      <div className="flex items-center gap-2">
        {obs?.streaming ? <Tag tone="live"><span className="size-1.5 animate-pulse rounded-full bg-[var(--ui-live-solid)]" />ON AIR</Tag> : <Tag tone="idle">STBY</Tag>}
        {obs?.recording && <Tag tone="live">REC</Tag>}
        <span className="hidden rounded border border-[var(--ui-border)] bg-[var(--ui-surface)] px-2 py-1 font-mono text-xs font-bold text-[var(--ui-text)] tabular-nums sm:block">{clock(now)}</span>
        <Button size="sm" variant="outline" onClick={toggle} aria-label={theme === 'dark' ? 'Activar modo claro' : 'Activar modo oscuro'} title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'} className="h-7 border-[var(--ui-border-strong)] bg-[var(--ui-surface)] px-2 text-[var(--ui-dim)] hover:bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)]">
          {theme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
          <span className="hidden text-[10px] font-black tracking-widest uppercase lg:inline">{theme === 'dark' ? 'Claro' : 'Oscuro'}</span>
        </Button>
        <Button size="sm" variant="outline" onClick={() => { void refresh(); void refreshPreviews() }} disabled={loading} className="h-7 border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-[var(--ui-dim)] hover:bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)]">
          <RefreshCw className="size-3.5" />
        </Button>
      </div>
    </header>
  )
}

/* ────────────────────────────── Riel de navegación ────────────────────────────── */

function Rail({ section, onSelect, obs }: { section: Section; onSelect: (s: Section) => void; obs: ObsState | null }) {
  return (
    <nav aria-label="Navegación principal" className="flex shrink-0 gap-1 border-b border-[var(--ui-border)] bg-[var(--ui-rail)] p-2 lg:w-[212px] lg:flex-col lg:border-r lg:border-b-0 lg:p-3">
      {navigation.map((item) => {
        const Icon = item.icon
        const selected = section === item.id
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-current={selected ? 'page' : undefined}
            className={`flex flex-1 items-center justify-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] font-bold transition-colors lg:flex-none lg:justify-start ${selected ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-ink)] shadow-[0_6px_20px_var(--ui-accent-soft-strong)]' : 'text-[var(--ui-dim)] hover:bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)]'}`}
          >
            <Icon className="size-4" strokeWidth={selected ? 2.5 : 2} />
            <span className="hidden xl:inline">{item.label}</span>
            <span className="xl:hidden">{item.short}</span>
          </button>
        )
      })}

      <div className="mt-auto hidden rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-3)] p-3 lg:block">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] tracking-[0.16em] text-[var(--ui-mute)] uppercase">Motor</span>
          <Dot on={Boolean(obs?.connected)} />
        </div>
        <div className="mt-1 truncate text-[13px] font-bold text-[var(--ui-text)]">{obs?.connected ? `OBS v${obs.version}` : 'Sin conexión'}</div>
        <div className="mt-0.5 font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">{obs?.connected ? (obs?.studio_mode ? 'studio · pvw/pgm' : 'simple · cut') : 'ws 4455'}</div>
      </div>
    </nav>
  )
}

/* ────────────────────────────── Cabina (Panel general) ────────────────────────────── */

interface EnfrentamientoActual {
  origen: string
  torneoId: number | null
  matchId: string
  ronda: string
  bo: number
  serie: string
  victoriasAzul: number
  victoriasRojo: number
  ganador: string
  azul: EquipoHud
  rojo: EquipoHud
}

function LadoActual({ equipo, acento, alReves }: { equipo: EquipoHud; acento: string; alReves?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-2.5 ${alReves ? 'flex-row-reverse text-right' : ''}`}>
      <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
        {equipo.logo ? (
          <img src={equipo.logo} alt="" className="size-full object-cover" />
        ) : (
          <span className="font-mono text-[12px] font-black" style={{ color: acento }}>{(equipo.siglas || equipo.nombre || '?').slice(0, 3).toUpperCase()}</span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <b className="block truncate text-[15px] font-black text-[var(--ui-text)] uppercase">{equipo.nombre || 'Sin equipo'}</b>
        <span className="block truncate font-mono text-[10px] text-[var(--ui-mute)] uppercase">{equipo.entrenador ? `DT ${equipo.entrenador}` : 'Sin DT'}</span>
      </span>
    </div>
  )
}

function EnfrentamientoActualCard({ onSeccion }: { onSeccion: (s: Section) => void }) {
  const [actual, setActual] = useState<EnfrentamientoActual | null>(null)

  useEffect(() => {
    let vivo = true
    const cargar = async () => {
      try {
        const r = await fetch('/api/torneos/actual', { cache: 'no-store' })
        if (!r.ok) return
        const datos = await r.json()
        if (vivo) setActual(datos)
      } catch { /* sin datos */ }
    }
    void cargar()
    const t = window.setInterval(() => { void cargar() }, 3000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [])

  if (!actual) return null
  const esTorneo = actual.origen === 'torneo'

  return (
    <section className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] px-4 py-3">
      <div className="flex min-w-[120px] flex-col gap-1">
        <span className={`self-start rounded px-2 py-1 font-mono text-[10px] font-black tracking-widest uppercase ${esTorneo ? 'bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'bg-[var(--ui-idle-bg)] text-[var(--ui-mute)]'}`}>
          {esTorneo ? 'Torneo' : 'Sencillo'}
        </span>
        {esTorneo && actual.ronda && (
          <span className="truncate font-mono text-[10px] tracking-wider text-[var(--ui-dim)] uppercase">{actual.ronda}</span>
        )}
      </div>

      <div className="flex min-w-0 flex-[1_1_460px] items-center gap-3">
        <LadoActual equipo={actual.azul || { nombre: '', siglas: '', logo: '', color: '', entrenador: '', entrenadorFoto: '', jugadores: [] }} acento={actual.azul?.color || 'var(--ui-accent)'} />
        <div className="shrink-0 px-1 text-center">
          <div className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">Mejor de {actual.bo}</div>
          <div className="font-mono text-xl font-black tabular-nums text-[var(--ui-text)]">
            {actual.victoriasAzul} <span className="text-[var(--ui-accent)]">—</span> {actual.victoriasRojo}
          </div>
        </div>
        <LadoActual equipo={actual.rojo || { nombre: '', siglas: '', logo: '', color: '', entrenador: '', entrenadorFoto: '', jugadores: [] }} acento={actual.rojo?.color || '#ff5f5f'} alReves />
      </div>

      <Button
        variant="outline"
        onClick={() => onSeccion(esTorneo ? 'torneo' : 'enfrentamiento')}
        className="h-10 shrink-0 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-4 font-mono text-[11px] font-black tracking-wider text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]"
      >
        {esTorneo ? 'Ver cuadro' : 'Ajustar'}
      </Button>
    </section>
  )
}

function Console({ onSeccion }: { onSeccion: (s: Section) => void }) {
  const { obs, busy, loading, error, refresh, command, clearError } = useObsStore()
  const [obsPassword, setObsPassword] = useState('')
  const [repeticionProbando, setRepeticionProbando] = useState(false)
  const [repeticionAviso, setRepeticionAviso] = useState('')
  // Transición global de OBS (se recuerda en el navegador).
  const [transicionOn, setTransicionOn] = useState(() => localStorage.getItem('fox-transicion') !== '0')
  const alternarTransicion = () => setTransicionOn((v) => {
    const siguiente = !v
    localStorage.setItem('fox-transicion', siguiente ? '1' : '0')
    void command('/api/obs/transicion-modo', { animada: siguiente })
    return siguiente
  })
  const connected = Boolean(obs?.connected)
  const studio = Boolean(obs?.studio_mode)
  // Nombres directo del estado de OBS (la cabina ya no captura vista previa).
  const programScene = obs?.program_scene || ''
  const previewScene = obs?.preview_scene || programScene
  const draftReady = Boolean(obs && obs.scenes.includes(obs.draft_scene))
  const baseReady = (obs?.base_scenes ?? []).filter((s) => obs?.scenes.includes(s)).length
  const baseTotal = obs?.base_scenes.length ?? 0

  const orderedScenes = useMemo(() => {
    if (!obs) return [] as string[]
    const known = new Set(obs.scenes)
    const head = RUNDOWN.filter((s) => known.has(s))
    return [...head, ...obs.scenes.filter((s) => !RUNDOWN.includes(s))]
  }, [obs])

  const toggleOutput = (kind: 'stream' | 'record', active: boolean) => {
    const verb = active ? 'iniciar' : 'detener'
    const target = kind === 'stream' ? 'la transmisión en vivo' : 'la grabación'
    if (window.confirm(`¿Deseas ${verb} ${target} en OBS?`)) void command(`/api/obs/${kind}`, { active })
  }

  /** Repite los últimos segundos del directo para comprobar la Replay API. */
  const probarRepeticion = async () => {
    setRepeticionProbando(true)
    setRepeticionAviso('')
    try {
      const respuesta = await fetch('/api/lol/repeticion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tiempo: 0 }),
      })
      const datos = await respuesta.json()
      if (datos.ok) {
        setRepeticionAviso(`Repitiendo de ${datos.desde}s a ${datos.hasta}s con zoom ${datos.fov}.`)
      } else {
        setRepeticionAviso(datos.motivo || 'No se pudo lanzar la repetición.')
      }
    } catch {
      setRepeticionAviso('No se pudo contactar con la API local.')
    } finally {
      setRepeticionProbando(false)
    }
  }

  useEffect(() => {
    if (!connected || !studio) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      if (e.key >= '1' && e.key <= '9') {
        const scene = orderedScenes[Number(e.key) - 1]
        if (scene && !busy) void command(`/api/obs/preview-scenes/${encodeURIComponent(scene)}`)
      } else if (e.key === 'Enter') {
        if (!busy) void command('/api/obs/transition')
      } else if (e.key.toLowerCase() === 'c' && previewScene) {
        if (!busy) void command(`/api/obs/corte/${encodeURIComponent(previewScene)}`)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [connected, studio, orderedScenes, previewScene, busy, command, transicionOn])

  // Al conectar, aplica a OBS la transición elegida (recordada en el navegador).
  useEffect(() => {
    if (!connected) return
    void command('/api/obs/transicion-modo', { animada: transicionOn })
    // Solo se sincroniza al conectar; después lo controla el interruptor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected])

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 lg:flex-row lg:p-4">
      {/* Zona de video */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        {error && (
          <div role="alert" className="flex shrink-0 items-center gap-3 rounded-lg border border-[var(--ui-live-bd)] bg-[var(--ui-live-bg)] px-3 py-2 text-[13px] text-[var(--ui-live-ink)]">
            <CircleAlert className="size-4 shrink-0" /><span className="flex-1">{error}</span>
            <button type="button" className="font-bold text-[var(--ui-text)]" onClick={clearError}>Cerrar</button>
          </div>
        )}

        <EnfrentamientoActualCard onSeccion={onSeccion} />

        {!connected && !loading ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-[var(--ui-warn-bd)] bg-[var(--ui-warn-bg)] p-6">
            <form className="w-full max-w-md" onSubmit={async (e) => { e.preventDefault(); if (await command('/api/obs/connection', { password: obsPassword })) setObsPassword('') }}>
              <div className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-warn-ink)] uppercase">OBS sin conexión</div>
              <h2 className="mt-1 text-lg font-black text-[var(--ui-text)]">Conecta el motor de video</h2>
              <p className="mt-1 font-mono text-[11px] text-[var(--ui-dim)]">ws://127.0.0.1:4455 · se guarda en backend/.env y reconecta sola. Si en OBS desactivaste la autenticación, deja el campo vacío.</p>
              <input id="obs-password" type="password" autoComplete="off" value={obsPassword} onChange={(e) => setObsPassword(e.target.value)} placeholder="Contraseña de OBS WebSocket" className="mt-3 h-11 w-full rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-3 font-mono text-sm text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]" />
              <Button type="submit" disabled={busy} className="mt-3 h-11 w-full bg-[var(--ui-accent)] font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110">
                {obsPassword ? 'Conectar y guardar' : 'Conectar sin contraseña'}
              </Button>
            </form>
          </div>
        ) : (
          <>
            {/* Estado del programa (la vista previa se opera directo en OBS) */}
            <section className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl font-mono text-[13px] font-black ${obs?.streaming ? 'bg-[var(--ui-live-solid)] text-white' : 'bg-[var(--ui-accent)] text-[var(--ui-accent-ink)]'}`}>
                  {obs?.streaming ? 'AIR' : 'PGM'}
                </span>
                <div className="min-w-0">
                  <div className="font-mono text-[10px] font-black tracking-[0.2em] text-[var(--ui-mute)] uppercase">
                    {obs?.streaming ? 'Al aire ahora' : 'Programa'}
                  </div>
                  <div className="truncate text-xl font-black text-[var(--ui-text)]">{programScene ? shortName(programScene) : 'Sin escena'}</div>
                </div>
              </div>

              {studio && (
                <div className="flex min-w-0 items-center gap-2 rounded-lg border border-[var(--ui-prev-bd)] bg-[var(--ui-prev-bg)] px-3 py-2">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[var(--ui-prev-solid)] font-mono text-[10px] font-black text-white">PVW</span>
                  <span className="truncate text-[13px] font-bold text-[var(--ui-prev-ink)]">{previewScene ? shortName(previewScene) : '—'}</span>
                </div>
              )}

              <div className="ml-auto flex flex-wrap items-center gap-2">
                {obs?.streaming && <span className="rounded border border-[var(--ui-live-bd)] bg-[var(--ui-live-bg)] px-2 py-1 font-mono text-[10px] font-black tracking-widest text-[var(--ui-live-ink)] uppercase">al aire</span>}
                {obs?.recording && <span className="rounded border border-[var(--ui-live-bd)] bg-[var(--ui-live-bg)] px-2 py-1 font-mono text-[10px] font-black tracking-widest text-[var(--ui-live-ink)] uppercase">grabando</span>}
                <Button disabled={!connected || busy} onClick={() => toggleOutput('stream', !obs?.streaming)} className={`h-11 rounded-lg px-5 font-black tracking-widest uppercase ${obs?.streaming ? 'bg-[var(--ui-live-solid)] text-white hover:brightness-110' : 'bg-[var(--ui-accent)] text-[var(--ui-accent-ink)] hover:brightness-110'}`}>
                  <Radio className="size-4" />{obs?.streaming ? 'Detener' : 'Al aire'}
                </Button>
                <Button disabled={!connected || busy} variant="outline" onClick={() => toggleOutput('record', !obs?.recording)} className={`h-11 rounded-lg border-[var(--ui-border-strong)] px-5 font-black tracking-widest uppercase ${obs?.recording ? 'bg-[var(--ui-live-bg)] text-[var(--ui-live-ink)] hover:brightness-110' : 'bg-[var(--ui-surface-2)] text-[var(--ui-text)] hover:bg-[var(--ui-surface-3)]'}`}>
                  <HardDrive className="size-4" />{obs?.recording ? 'Stop' : 'Grabar'}
                </Button>
                <Button variant="outline" disabled={repeticionProbando} onClick={probarRepeticion} className="h-11 rounded-lg border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-4 font-mono text-[11px] font-black tracking-wider text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]">
                  <Clapperboard className="size-4" /> {repeticionProbando ? 'Probando…' : 'Probar repetición'}
                </Button>
              </div>
              {repeticionAviso && <p className="w-full font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{repeticionAviso}</p>}
            </section>

            {/* Barra de transición */}
            <div className="flex shrink-0 items-stretch gap-2 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-2">
              <Button disabled={!connected || busy || !previewScene} onClick={() => void command('/api/obs/transition')} className="h-14 flex-[2] rounded-lg bg-[var(--ui-accent)] text-base font-black tracking-[0.18em] text-[var(--ui-accent-ink)] uppercase hover:brightness-110">
                <ArrowLeftRight className="size-5" /> Transición a programa
              </Button>
              <Button disabled={!connected || busy || !previewScene} variant="outline" onClick={() => void command(`/api/obs/corte/${encodeURIComponent(previewScene)}`)} className="h-14 flex-1 rounded-lg border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] text-base font-black tracking-[0.18em] text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]">
                <Scissors className="size-5" /> Corte
              </Button>
              <Button disabled={!connected || busy} variant="outline" onClick={alternarTransicion} title="Cortinilla de transición global (barrido Anáhuac)" className={`h-14 rounded-lg border-[var(--ui-border-strong)] px-4 font-mono text-[11px] font-black tracking-wider uppercase ${transicionOn ? 'bg-[var(--ui-accent-soft)] text-[var(--ui-accent)] hover:brightness-110' : 'bg-[var(--ui-surface-3)] text-[var(--ui-mute)] hover:bg-[var(--ui-surface-2)]'}`}>
                <Sparkles className="size-4" /> {transicionOn ? 'Transición ON' : 'Transición OFF'}
              </Button>
              <Button disabled={!connected || busy} variant="outline" onClick={() => void command('/api/obs/studio-mode', { enabled: !studio })} className="hidden h-14 rounded-lg border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] px-5 font-mono text-xs font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)] sm:flex">
                {studio ? 'Estudio ON' : 'Estudio OFF'}
              </Button>
            </div>

            {/* Marcador de la serie, siempre a la vista */}
            <SerieCard />

            {/* Deck de escenas */}
            <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)]">
              <div className="flex items-center gap-2 px-3 pt-2.5 pb-1.5">
                <ListVideo className="size-4 text-[var(--ui-accent)]" />
                <span className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-dim)] uppercase">Escenas</span>
                <span className="rounded bg-[var(--ui-idle-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ui-mute)]">{orderedScenes.length}</span>
                <span className="ml-auto hidden font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase md:inline">1–9 previa · Enter transición · C corte</span>
              </div>
              <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-3 overflow-y-auto px-3 pb-3">
                {connected && orderedScenes.length > 0 ? orderedScenes.map((scene, i) => {
                  const isProgram = scene === programScene
                  const isPreview = studio && scene === previewScene
                  return (
                    <div key={scene} className={`flex min-h-[142px] flex-col rounded-xl border-2 p-3 transition-colors ${isProgram ? 'border-[var(--ui-live-bd)] bg-[var(--ui-live-bg)]' : isPreview ? 'border-[var(--ui-prev-bd)] bg-[var(--ui-prev-bg)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)]'}`}>
                      <div className="flex items-center gap-2.5">
                        <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-black ${isProgram ? 'bg-[var(--ui-live-solid)] text-white' : isPreview ? 'bg-[var(--ui-prev-solid)] text-white' : 'bg-[var(--ui-idle-bg)] text-[var(--ui-dim)]'}`}>{i + 1}</span>
                        <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-[var(--ui-text)]">{shortName(scene)}</span>
                      </div>
                      <div className={`mt-1.5 mb-2.5 font-mono text-[10px] font-black tracking-widest uppercase ${isProgram ? 'text-[var(--ui-live-ink)]' : isPreview ? 'text-[var(--ui-prev-ink)]' : 'text-[var(--ui-mute)]'}`}>
                        {isProgram ? '● en programa' : isPreview ? '● en previa' : '○ en espera'}
                      </div>
                      <div className="mt-auto grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy || !connected}
                          title="Poner en previa (ensayo)"
                          onClick={() => void command(`/api/obs/preview-scenes/${encodeURIComponent(scene)}`)}
                          className={`flex h-11 items-center justify-center gap-1.5 rounded-lg font-mono text-[11px] font-black tracking-wider uppercase transition-opacity disabled:opacity-40 ${isPreview ? 'bg-[var(--ui-prev-solid)] text-white' : 'bg-[var(--ui-prev-bg)] text-[var(--ui-prev-ink)] hover:opacity-80'}`}
                        >
                          <Eye className="size-4" /> Previa
                        </button>
                        <button
                          type="button"
                          disabled={busy || !connected}
                          title="Mandar al aire con la transición"
                          onClick={() => void command(`/api/obs/transicion/${encodeURIComponent(scene)}`)}
                          className={`flex h-11 items-center justify-center gap-1.5 rounded-lg font-mono text-[11px] font-black tracking-wider uppercase transition-opacity disabled:opacity-40 ${isProgram ? 'bg-[var(--ui-live-solid)] text-white' : 'bg-[var(--ui-live-bg)] text-[var(--ui-live-ink)] hover:opacity-80'}`}
                        >
                          <ArrowUp className="size-4" /> Al aire
                        </button>
                      </div>
                    </div>
                  )
                }) : (
                  <div className="w-full rounded-lg border border-dashed border-[var(--ui-border-strong)] px-4 py-6 text-center text-sm text-[var(--ui-mute)]">
                    {connected ? 'OBS todavía no tiene escenas.' : 'Conecta OBS para ver las escenas.'}
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </div>

      {/* Columna de operación */}
      <aside className="flex w-full shrink-0 flex-col gap-3 lg:w-[380px] lg:overflow-y-auto">
        {connected && obs?.password_saved && (
          <div className="flex items-center gap-2 rounded-lg border border-[var(--ui-prev-bd)] bg-[var(--ui-prev-bg)] px-3 py-2 font-mono text-[10px] tracking-wider text-[var(--ui-prev-ink)] uppercase">
            <Dot on tone="prev" />
            <span className="flex-1">Clave guardada · sobrevive reinicios</span>
            <button type="button" disabled={busy} onClick={async () => { if (window.confirm('¿Borrar la contraseña guardada?')) { await fetch('/api/obs/connection', { method: 'DELETE' }); void refresh() } }} className="font-bold underline underline-offset-2 hover:opacity-70">olvidar</button>
          </div>
        )}

        <Repeticiones />

        <AnalisisCard />

        <MesaCard />

        <HudJuegoCard />

        <PanelGameplayCard />

        <PatrociniosCard />

        <SeguidoCard />

        <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3.5">
          <div className="flex items-center gap-2 text-[12px] font-black tracking-wide text-[var(--ui-text)] uppercase"><Settings2 className="size-4 text-[var(--ui-accent)]" />Previo al aire</div>
          <Check done={connected} text="OBS conectado y clave guardada" />
          <Check done={baseTotal > 0 && baseReady === baseTotal} text="Set completo generado" />
          <Check done={draftReady} text="Escena de draft verificada" />
          <Check done={studio} text="Modo estudio activo" />
        </section>

        <section className="rounded-xl border border-[var(--ui-accent-soft-strong)] bg-[var(--ui-surface)] p-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Swords className="size-4" /></div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Draft · picks y bans</h2>
              <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Overlay de la escena de draft</p>
            </div>
            <Tag tone={draftReady ? 'pvw' : 'idle'}>{draftReady ? 'Listo' : 'Pendiente'}</Tag>
          </div>

          <div className="mt-3 flex items-center gap-2.5 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-3 py-2.5">
            <Dot on={Boolean(draftReady)} tone="prev" />
            <span className="min-w-0 flex-1 font-mono text-[10.5px] leading-snug text-[var(--ui-dim)] uppercase">
              {draftReady ? 'Escena y fuente verificadas en OBS' : 'La escena aún no existe en OBS'}
            </span>
          </div>

          <Button
            disabled={!connected || busy}
            onClick={() => void command('/api/obs/draft-scene')}
            className="mt-3 h-11 w-full rounded-md bg-[var(--ui-accent)] font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
          >
            <Plus className="size-4" />{draftReady ? 'Verificar escena' : 'Crear escena de draft'}
          </Button>
          <a
            href={obs?.draft_url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)] hover:text-[var(--ui-text)]"
          >
            Abrir overlay <ExternalLink className="size-3.5" />
          </a>
        </section>
      </aside>
    </div>
  )
}

function Check({ done, text }: { done: boolean; text: string }) {
  return (
    <div className="mt-2 flex items-center gap-2 text-[12px]">
      <span className={`flex size-4 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-black ${done ? 'border-[var(--ui-prev-bd)] bg-[var(--ui-prev-bg)] text-[var(--ui-prev-ink)]' : 'border-[var(--ui-border-strong)] text-[var(--ui-mute)]'}`}>{done ? '✓' : '·'}</span>
      <span className={done ? 'text-[var(--ui-dim)]' : 'text-[var(--ui-mute)]'}>{text}</span>
    </div>
  )
}

/* ─────────────────── Serie: marcador al mejor de N ─────────────────── */

interface SerieEstado {
  bo: number
  victoriasAzul: number
  victoriasRojo: number
  ganador: '' | 'azul' | 'rojo'
  nombreAzul: string
  nombreRojo: string
}

const OPCIONES_BO = [1, 3, 5, 7]

function SerieCard() {
  const [serie, setSerie] = useState<SerieEstado | null>(null)
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    let vivo = true
    const leer = async () => {
      try {
        const respuesta = await fetch('/api/hud', { cache: 'no-store' })
        if (!respuesta.ok) return
        const cfg = await respuesta.json()
        if (!vivo) return
        setSerie({
          bo: Number(cfg.bo) >= 1 ? Math.min(9, Number(cfg.bo)) : 3,
          victoriasAzul: Math.max(0, Number(cfg.victoriasAzul) || 0),
          victoriasRojo: Math.max(0, Number(cfg.victoriasRojo) || 0),
          ganador: cfg.ganador === 'azul' || cfg.ganador === 'rojo' ? cfg.ganador : '',
          nombreAzul: cfg.azul?.nombre || 'Equipo azul',
          nombreRojo: cfg.rojo?.nombre || 'Equipo rojo',
        })
      } catch {
        /* sin backend se conserva lo último */
      }
    }
    void leer()
    const t = window.setInterval(() => { void leer() }, 4000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [])

  const aplicar = async (cambios: Partial<Pick<SerieEstado, 'bo' | 'victoriasAzul' | 'victoriasRojo' | 'ganador'>>) => {
    setAviso('')
    setSerie((prev) => (prev ? { ...prev, ...cambios } : prev))
    try {
      const respuesta = await fetch('/api/hud/serie', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cambios),
      })
      if (!respuesta.ok) throw new Error()
    } catch {
      setAviso('No se pudo guardar el marcador.')
    }
  }

  if (!serie) {
    return (
      <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] px-3.5 py-3 font-mono text-[11px] tracking-wider text-[var(--ui-mute)] uppercase">
        Serie · cargando…
      </section>
    )
  }

  const necesarias = Math.floor(serie.bo / 2) + 1
  const auto = serie.victoriasAzul >= necesarias ? 'azul' : serie.victoriasRojo >= necesarias ? 'rojo' : ''
  const declarado = serie.ganador
  const ganador = declarado || auto
  const nombreGanador = ganador === 'azul' ? serie.nombreAzul : ganador === 'rojo' ? serie.nombreRojo : ''

  const marcador = (lado: 'azul' | 'rojo') => {
    const victorias = lado === 'azul' ? serie.victoriasAzul : serie.victoriasRojo
    const nombre = lado === 'azul' ? serie.nombreAzul : serie.nombreRojo
    const acento = lado === 'azul' ? 'var(--ui-accent)' : '#ff5f5f'
    const esGanador = ganador === lado
    const campo = lado === 'azul' ? 'victoriasAzul' : 'victoriasRojo'
    return (
      <div className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg border px-2.5 py-2 ${esGanador ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)]'}`}>
        <span className="size-2 shrink-0 rounded-full" style={{ background: acento }} />
        <span className="min-w-0 flex-1 truncate text-[13px] font-black tracking-wide text-[var(--ui-text)] uppercase">{nombre}</span>
        <button type="button" title="Quitar una victoria" onClick={() => void aplicar({ [campo]: Math.max(0, victorias - 1) })} className="grid size-8 shrink-0 place-items-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] font-mono text-base font-black text-[var(--ui-dim)] hover:text-[var(--ui-text)]">−</button>
        <span className="w-8 shrink-0 text-center font-mono text-2xl font-black tabular-nums" style={{ color: acento }}>{victorias}</span>
        <button type="button" title="Sumar una victoria" onClick={() => void aplicar({ [campo]: Math.min(9, victorias + 1) })} className="grid size-8 shrink-0 place-items-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] font-mono text-base font-black text-[var(--ui-dim)] hover:text-[var(--ui-text)]">+</button>
      </div>
    )
  }

  return (
    <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <Trophy className="size-4 text-[var(--ui-accent)]" />
          <span className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-dim)] uppercase">Serie</span>
          <span className="rounded bg-[var(--ui-idle-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ui-mute)]">al mejor de {serie.bo}</span>
        </div>
        <div className="flex items-center gap-1">
          {OPCIONES_BO.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => void aplicar({ bo: n })}
              className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-black tracking-wide uppercase ${serie.bo === n ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-mute)] hover:text-[var(--ui-text)]'}`}
            >
              BO{n}
            </button>
          ))}
          <span className="ml-1 font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">se define a {necesarias}</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Ganador</span>
          {(['', 'azul', 'rojo'] as const).map((opcion) => (
            <button
              key={opcion || 'sin'}
              type="button"
              onClick={() => void aplicar({ ganador: opcion })}
              className={`rounded-md border px-2.5 py-1 font-mono text-[10px] font-black tracking-wide uppercase ${declarado === opcion ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-mute)] hover:text-[var(--ui-text)]'}`}
            >
              {opcion === '' ? 'Sin definir' : opcion === 'azul' ? serie.nombreAzul : serie.nombreRojo}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2.5 flex flex-col gap-2 md:flex-row md:items-center">
        {marcador('azul')}
        <span className="shrink-0 text-center font-mono text-[11px] font-black tracking-widest text-[var(--ui-mute)]">VS</span>
        {marcador('rojo')}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {ganador ? (
          <span className="rounded-md border border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] px-2 py-1 font-mono text-[10px] font-black tracking-widest text-[var(--ui-accent)] uppercase">
            Ganador: {nombreGanador}{declarado ? '' : ' · por marcador'}
          </span>
        ) : (
          <span className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Sin ganador todavía</span>
        )}
        {aviso && <span className="font-mono text-[10px] text-[#ff9b9b]">{aviso}</span>}
        <button
          type="button"
          onClick={() => void aplicar({ victoriasAzul: 0, victoriasRojo: 0, ganador: '' })}
          className="ml-auto flex items-center gap-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)]"
        >
          <RotateCcw className="size-3" />Reiniciar serie
        </button>
        <span className="font-mono text-[9px] tracking-wider text-[var(--ui-mute)] uppercase">Se aplica al HUD y al cierre</span>
      </div>
    </section>
  )
}

/* ────────────────────── Repeticiones: lista de jugadas ────────────────────── */

interface Ficha {
  nombre: string
  campeon: string
  clave: string
}

interface EventoLol {
  id: number
  tipo: string
  tiempo: number
  lado?: string | null
  asesino?: Ficha
  victima?: Ficha
  dragon?: string
  etiqueta?: string
  robado?: boolean
  racha?: number
}

const TIPOS_REPETIBLES: Record<string, string> = {
  kill: 'Eliminación',
  primera_sangre: 'Primera sangre',
  multikill: 'Multikill',
  ace: 'Ace',
  dragon: 'Dragón',
  baron: 'Barón',
  herald: 'Heraldo',
  grubs: 'Crías',
  torre: 'Torre',
  inhibidor: 'Inhibidor',
}

type Grupo = 'kills' | 'epicas' | 'estructuras'

const GRUPO_DE: Record<string, Grupo> = {
  kill: 'kills', primera_sangre: 'kills', multikill: 'kills', ace: 'kills',
  dragon: 'epicas', baron: 'epicas', herald: 'epicas', grubs: 'epicas',
  torre: 'estructuras', inhibidor: 'estructuras',
}

const FILTROS: { id: 'todo' | Grupo; label: string }[] = [
  { id: 'todo', label: 'Todo' },
  { id: 'kills', label: 'Kills' },
  { id: 'epicas', label: 'Épicas' },
  { id: 'estructuras', label: 'Estructuras' },
]

const DRAGONES: Record<string, string> = {
  Fire: 'Fuego', Earth: 'Tierra', Water: 'Agua', Air: 'Aire',
  Hextech: 'Hextech', Chemtech: 'Quimtech', Elder: 'Ancestral',
}

const COLOR_DRAGON: Record<string, string> = {
  Fire: '#e5533d', Earth: '#b08968', Water: '#4aa3df', Air: '#a8d5e2',
  Hextech: '#3fd0d4', Chemtech: '#7bd389', Elder: '#9b59b6',
}

const TONO_TIPO: Record<string, string> = {
  primera_sangre: '#b91c1c', multikill: '#b45309', ace: '#b45309',
  dragon: '#e5533d', baron: '#7c3aed', herald: '#6d28d9', grubs: '#0f766e',
  torre: '#64748b', inhibidor: '#b91c1c',
}

const reloj = (segundos: number) => {
  const s = Math.max(0, Math.floor(segundos))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function tituloEvento(evento: EventoLol) {
  if (evento.tipo === 'multikill') return `${evento.etiqueta || 'Multi'} kill`
  if (evento.tipo === 'dragon') return `Dragón de ${DRAGONES[evento.dragon || ''] || 'dragón'}`
  return TIPOS_REPETIBLES[evento.tipo] || evento.tipo
}

function detalleEvento(evento: EventoLol) {
  const asesino = evento.asesino?.nombre
  const victima = evento.victima?.nombre
  if (victima) return `${asesino || '—'} ▸ ${victima}`
  if (asesino) return asesino
  return evento.lado === 'red' ? 'Equipo rojo' : evento.lado === 'blue' ? 'Equipo azul' : ''
}

/** Emoji de reserva si el icono no carga; el panel no depende de la red. */
function Cara({ clave, dd, tam = 22 }: { clave?: string; dd: string | null; tam?: number }) {
  if (!clave || !dd) return <span className="rounded bg-[var(--ui-idle-bg)]" style={{ width: tam, height: tam }} />
  return (
    <img
      src={`https://ddragon.leagueoflegends.com/cdn/${dd}/img/champion/${clave}.png`}
      alt=""
      loading="lazy"
      onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden' }}
      className="shrink-0 rounded object-cover ring-1 ring-[var(--ui-border-strong)]"
      style={{ width: tam, height: tam }}
    />
  )
}

function Repeticiones() {
  const [eventos, setEventos] = useState<EventoLol[]>([])
  const [tiempoJuego, setTiempoJuego] = useState(0)
  const [dd, setDd] = useState<string | null>(null)
  const [activa, setActiva] = useState(false)
  const [presentando, setPresentando] = useState(false)
  const [enviando, setEnviando] = useState<number | null>(null)
  const [aviso, setAviso] = useState('')
  const [hayPartida, setHayPartida] = useState(false)
  const [filtro, setFiltro] = useState<'todo' | Grupo>('todo')

  useEffect(() => {
    let vivo = true
    let firma = ''
    const leer = async () => {
      try {
        const [live, rep] = await Promise.all([
          fetch('/api/lol/live', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
          fetch('/api/lol/repeticion', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
        ])
        if (!vivo) return
        if (rep) {
          setActiva(Boolean(rep.activa))
          setPresentando(Boolean(rep.presentacion))
          if (!rep.activa && rep.motivo) setAviso(rep.motivo)
        }
        if (live) {
          setHayPartida(Boolean(live.active))
          setTiempoJuego(Number(live.gameTime) || 0)
          setDd(live.ddragon ?? null)
          const lista = ((live.eventos ?? []) as EventoLol[]).filter((e) => TIPOS_REPETIBLES[e.tipo])
          // Firma: solo se repinta si de verdad cambió la lista (evita parpadeos).
          const nueva = lista.map((e) => e.id).join(',')
          if (nueva !== firma) {
            firma = nueva
            setEventos(lista.sort((a, b) => b.tiempo - a.tiempo).slice(0, 120))
          }
        }
      } catch {
        /* sin partida se deja lo que ya había */
      }
    }
    void leer()
    const t = window.setInterval(() => { void leer() }, 1500)
    return () => { vivo = false; window.clearInterval(t) }
  }, [])

  const repetir = async (evento: EventoLol, epica = false) => {
    if (activa || presentando || enviando !== null) return
    setEnviando(evento.id)
    setAviso('')
    try {
      const respuesta = await fetch('/api/lol/repeticion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tiempo: evento.tiempo,
          asesino: evento.asesino?.nombre || '',
          campeon: evento.asesino?.campeon || '',
          clave: evento.asesino?.clave || '',
          epica,
          victima: evento.victima?.nombre || '',
          victimaCampeon: evento.victima?.campeon || '',
          victimaClave: evento.victima?.clave || '',
          tipo: evento.tipo,
          etiqueta: tituloEvento(evento),
        }),
      })
      const datos = await respuesta.json()
      setAviso(datos.ok
        ? (epica
          ? `Jugada épica: ${reloj(datos.desde)} → ${reloj(datos.hasta)}; cámara lenta (${datos.velocidad}×) solo cerca del impacto, con zoom ${datos.fov}.`
          : `Repitiendo ${reloj(datos.desde)} → ${reloj(datos.hasta)}`)
        : datos.motivo || 'No se pudo repetir.')
    } catch {
      setAviso('No se pudo contactar con la API local.')
    } finally {
      setEnviando(null)
    }
  }

  const abortar = async () => {
    setAviso('')
    try {
      const respuesta = await fetch('/api/lol/repeticion/abortar', { method: 'POST' })
      const datos = await respuesta.json()
      setAviso(datos.ok ? 'Repetición cortada. Volviendo al directo.' : datos.motivo || 'No se pudo cortar.')
    } catch {
      setAviso('No se pudo contactar con la API local.')
    }
  }

  const presentar = async (accion: 'iniciar' | 'detener') => {
    setAviso('')
    try {
      const respuesta = await fetch(`/api/lol/camara/presentacion${accion === 'detener' ? '/detener' : ''}`, {
        method: 'POST',
      })
      const datos = await respuesta.json()
      setAviso(datos.ok ? (accion === 'iniciar' ? 'Presentación azul → rojo: mostrando la aparición de ambos equipos. Vuelve sola al directo.' : 'Presentación detenida.') : datos.motivo || 'No se pudo presentar a los equipos.')
    } catch {
      setAviso('No se pudo contactar con la API local.')
    }
  }

  /** Quita secuencias de cámara viejas y devuelve el directo (desatasco). */
  const restaurarCamara = async () => {
    setAviso('')
    try {
      const respuesta = await fetch('/api/lol/camara/restaurar', { method: 'POST' })
      const datos = await respuesta.json()
      if (!datos.ok) {
        setAviso(datos.motivo || 'No se pudo restaurar la cámara.')
        return
      }
      const cam = datos.camara || {}
      setAviso(`Cámara restaurada: modo ${cam.modo || 'directo'} · fov ${cam.fov ?? '—'}. Sigue la partida normal.`)
    } catch {
      setAviso('No se pudo contactar con la API local.')
    }
  }

  const visibles = filtro === 'todo' ? eventos : eventos.filter((e) => GRUPO_DE[e.tipo] === filtro)
  const cuentas: Record<string, number> = { todo: eventos.length }
  for (const e of eventos) cuentas[GRUPO_DE[e.tipo]] = (cuentas[GRUPO_DE[e.tipo]] || 0) + 1

  return (
    // Bloque normal (sin flex ni min-h-0): dentro de una columna con scroll,
    // min-h-0 encogía la tarjeta y su contenido se desbordaba encima.
    <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3.5">
      {/* Cabecera */}
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Clapperboard className="size-4" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Repeticiones</h2>
          <p className="truncate font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">
            {hayPartida ? `min ${reloj(tiempoJuego)} · ${eventos.length} jugadas` : 'sin partida'} · 4 s antes · vuelve solo
          </p>
        </div>
        {activa && <span className="flex shrink-0 items-center gap-1.5 rounded border border-[var(--ui-live-bd)] bg-[var(--ui-live-bg)] px-2 py-1 font-mono text-[10px] font-black tracking-widest text-[var(--ui-live-ink)] uppercase"><span className="size-1.5 animate-pulse rounded-full bg-[var(--ui-live-solid)]" />en vivo</span>}
      </div>

      {activa && (
        <Button onClick={() => void abortar()} className="mt-2.5 h-11 w-full rounded-md bg-[var(--ui-live-solid)] font-black tracking-widest text-white uppercase hover:brightness-110">
          <Square className="size-4" /> Cortar y volver al directo
        </Button>
      )}

      {aviso && <p className="mt-2 rounded-md bg-[var(--ui-idle-bg)] px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{aviso}</p>}

      {/* Repetir el arranque de la partida: botón siempre visible */}
      <Button
        disabled={activa || presentando || enviando !== null}
        onClick={async () => {
          setAviso('')
          try {
            const r = await fetch('/api/lol/repeticion/inicio', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ desde: 0, duracion: 20 }),
            })
            const datos = await r.json()
            setAviso(datos.ok ? 'Repitiendo el arranque (0:00 → 0:20). Vuelve solo al directo.' : datos.motivo || 'No se pudo repetir el inicio.')
          } catch {
            setAviso('No se pudo contactar con la API local.')
          }
        }}
        className="mt-2.5 h-10 w-full rounded-md bg-[var(--ui-accent)] font-mono text-[11px] font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
      >
        <RotateCcw className="size-4" /> Repetir inicio de partida
      </Button>

      {/* Repetición épica: cámara lenta y zoom cinematográfico con empujón. */}
      <Button
        disabled={!hayPartida || activa || presentando || enviando !== null}
        onClick={() => void repetir(eventos[0] ?? { id: 0, tipo: 'kill', tiempo: 0 }, true)}
        title="La última jugada en cámara lenta, con zoom cinematográfico y empujón en el impacto"
        className="mt-2 h-10 w-full rounded-md border border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] font-mono text-[11px] font-black tracking-widest text-[var(--ui-accent)] uppercase hover:brightness-110"
      >
        <Zap className="size-4" /> Repetición épica · última jugada
      </Button>

      {/* Filtros */}
      <div className="mt-2.5 flex gap-1">
        {FILTROS.map((f) => {
          const n = cuentas[f.id] || 0
          const on = filtro === f.id
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltro(f.id)}
              className={`flex flex-1 items-center justify-center gap-1 rounded-md border px-1.5 py-1.5 font-mono text-[10px] font-black tracking-wide uppercase transition-colors ${on ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-mute)] hover:text-[var(--ui-text)]'}`}
            >
              {f.label}<span className="tabular-nums opacity-60">{n}</span>
            </button>
          )
        })}
      </div>

      {/* Lista */}
      <div className="mt-2 flex max-h-[290px] flex-col gap-1 overflow-y-auto">
        {visibles.length === 0 && (
          <p className="rounded-md border border-dashed border-[var(--ui-border-strong)] px-3 py-5 text-center text-[12px] text-[var(--ui-mute)]">
            {hayPartida ? 'Sin jugadas de este tipo todavía.' : 'Abre el cliente de LoL en partida o repetición.'}
          </p>
        )}
        {visibles.map((evento) => {
          const clave = evento.tipo === 'dragon' ? COLOR_DRAGON[evento.dragon || 'Fire'] : (TONO_TIPO[evento.tipo] || 'var(--ui-accent)')
          const destacado = evento.tipo === 'primera_sangre' || evento.tipo === 'ace' || evento.tipo === 'multikill'
          const ocupado = activa || presentando || enviando !== null
          return (
            <div key={evento.id} className="flex w-full shrink-0 items-stretch gap-1">
              <button
                type="button"
                disabled={ocupado}
                onClick={() => void repetir(evento)}
                title="Repetir esta jugada con zoom"
                className={`group flex min-w-0 flex-1 items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors disabled:opacity-55 ${destacado ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] hover:border-[var(--ui-border-strong)] hover:bg-[var(--ui-surface-3)]'}`}
              >
                <span className="w-9 shrink-0 font-mono text-[10.5px] font-black tabular-nums text-[var(--ui-dim)]">{reloj(evento.tiempo)}</span>
                <span className="w-1 shrink-0 self-stretch rounded-full" style={{ background: clave }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-bold text-[var(--ui-text)]">
                    {tituloEvento(evento)}{evento.robado ? ' · ¡robado!' : ''}
                  </span>
                  <span className="block truncate font-mono text-[9.5px] text-[var(--ui-mute)]">{detalleEvento(evento)}</span>
                </span>
                {(evento.asesino?.clave || evento.victima?.clave) && (
                  <span className="flex shrink-0 items-center gap-1">
                    <Cara clave={evento.asesino?.clave} dd={dd} />
                    {evento.victima?.clave && <><span className="font-mono text-[9px] text-[var(--ui-mute)]">▸</span><Cara clave={evento.victima?.clave} dd={dd} tam={18} /></>}
                  </span>
                )}
                <Play className="size-3.5 shrink-0 text-[var(--ui-mute)] transition-colors group-hover:text-[var(--ui-accent)]" />
              </button>
              <button
                type="button"
                disabled={ocupado}
                onClick={() => void repetir(evento, true)}
                title="Repetición épica: cámara lenta cerca de la baja, zoom y seguimiento del asesino"
                className="flex w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)] transition-opacity hover:brightness-110 disabled:opacity-40"
              >
                <Zap className="size-4" />
              </button>
            </div>
          )
        })}
      </div>

      {/* Presentación automática al inicio y prueba manual desde el panel. */}
      <div className="mt-2.5 flex items-center gap-1.5 border-t border-[var(--ui-border)] pt-2.5">
        <span className="flex-1 font-mono text-[9.5px] tracking-wider text-[var(--ui-mute)] uppercase">Presentación azul → rojo · automática al inicio</span>
        <button type="button" disabled={activa || presentando} onClick={() => void presentar('iniciar')} className="flex items-center gap-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)] disabled:opacity-40">
          <Play className="size-3" />Lanzar
        </button>
        <button type="button" disabled={!presentando} onClick={() => void presentar('detener')} className="flex items-center gap-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)] disabled:opacity-40">
          <Square className="size-3" />Parar
        </button>
        <button type="button" onClick={() => void restaurarCamara()} title="Quita secuencias de cámara viejas y devuelve el directo si la cámara se quedó atascada" className="flex items-center gap-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)]">
          <Camera className="size-3" />Restaurar cámara
        </button>
      </div>
    </section>
  )
}

/* ────────────────────────────── Torneo ────────────────────────────── */

const rondasDe = (tamano: number) => Math.max(1, Math.round(Math.log2(Math.max(2, tamano))))

const nombreRonda = (tamano: number, indice: number) => {
  const restantes = rondasDe(tamano) - indice
  const mapa: Record<number, string> = { 1: 'Final', 2: 'Semifinal', 3: 'Cuartos', 4: 'Octavos', 5: 'Ronda de 32' }
  return mapa[restantes] || `Ronda ${indice + 1}`
}

interface TorneoDraft {
  id: number
  nombre: string
  tamano: number
  equipos: (number | null)[]
  boPorRonda: number[]
}

const torneoDraftNuevo = (tamano = 8): TorneoDraft => {
  const rondas = rondasDe(tamano)
  return {
    id: 0,
    nombre: '',
    tamano,
    equipos: Array.from({ length: tamano }, () => null),
    boPorRonda: Array.from({ length: rondas }, (_, i) => (i === rondas - 1 ? 3 : 1)),
  }
}

function FilaEquipoPartido({
  equipo,
  ganador,
  jugable,
  onGanar,
}: {
  equipo: EquipoResumen | null
  ganador: number | null
  jugable: boolean
  onGanar: () => void
}) {
  if (!equipo) {
    return (
      <div className="mt-1.5 flex h-9 items-center rounded-md border border-dashed border-[var(--ui-border-strong)] px-2 font-mono text-[10px] tracking-wide text-[var(--ui-mute)] uppercase">
        Por definir
      </div>
    )
  }
  const gano = ganador === equipo.id
  return (
    <button
      type="button"
      disabled={!jugable}
      onClick={onGanar}
      className={`mt-1.5 flex h-9 w-full items-center gap-2 rounded-md border px-2 text-left ${gano ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)]'} ${jugable ? 'hover:border-[var(--ui-accent)]' : 'cursor-default'}`}
    >
      <span className="grid size-6 shrink-0 place-items-center overflow-hidden rounded border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
        {equipo.logo ? (
          <img src={equipo.logo} alt="" className="size-full object-cover" />
        ) : (
          <span className="font-mono text-[9px] font-black text-[var(--ui-mute)]">{(equipo.siglas || equipo.nombre || '?').slice(0, 2).toUpperCase()}</span>
        )}
      </span>
      <span className="min-w-0 flex-1 truncate text-[12px] font-black text-[var(--ui-text)] uppercase">{equipo.nombre}</span>
      {gano && <span className="shrink-0 font-mono text-[10px] font-black text-[var(--ui-accent)]">✓</span>}
    </button>
  )
}

function TorneoSection() {
  const [config, setConfig] = useState<Record<string, unknown> | null>(null)
  const [torneos, setTorneos] = useState<TorneoGuardado[]>([])
  const [equipos, setEquipos] = useState<EquipoGuardado[]>([])
  const [draft, setDraft] = useState<TorneoDraft | null>(null)
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'guardando' | 'guardado' | 'error'>('cargando')
  const [aviso, setAviso] = useState('')

  const cargar = async () => {
    try {
      const [rh, re, rt] = await Promise.all([
        fetch('/api/hud', { cache: 'no-store' }),
        fetch('/api/equipos', { cache: 'no-store' }),
        fetch('/api/torneos', { cache: 'no-store' }),
      ])
      if (rh.ok) setConfig(await rh.json())
      if (re.ok) {
        const d = await re.json()
        setEquipos((Array.isArray(d.equipos) ? d.equipos : []).map((e: EquipoGuardado) => ({ ...e, roster: normalizarSlots(e.roster) })))
      }
      if (rt.ok) {
        const d = await rt.json()
        setTorneos(Array.isArray(d.torneos) ? d.torneos : [])
      }
      setEstado('listo')
    } catch {
      setEstado('error')
    }
  }

  useEffect(() => { void cargar() }, [])

  const competencia = String(config?.competencia || '')
  const competenciaLogo = String(config?.competenciaLogo || '')

  const guardarCompeticion = async (siguiente: Record<string, unknown> | null = config) => {
    if (!siguiente) return
    setEstado('guardando')
    try {
      const r = await fetch('/api/hud', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(siguiente) })
      if (!r.ok) throw new Error()
      setEstado('guardado')
    } catch {
      setEstado('error')
    }
  }

  const setLogo = (url: string) => {
    if (!config) return
    const siguiente = { ...config, competenciaLogo: url }
    setConfig(siguiente)
    void guardarCompeticion(siguiente)
  }

  const resumen: EquipoResumen[] = equipos.map((e) => ({ id: e.id, nombre: e.nombre, siglas: e.siglas, logo: e.logo, color: e.color }))
  const torneoGuardado = draft?.id ? torneos.find((t) => t.id === draft.id) || null : null

  const abrirTorneo = (t: TorneoGuardado) => {
    setDraft({ id: t.id, nombre: t.nombre, tamano: t.tamano, equipos: t.equipos.map((e) => e?.id ?? null), boPorRonda: t.boPorRonda })
    setAviso('')
  }

  const cambiarTamano = (tamano: number) => {
    if (!draft) return
    const rondas = rondasDe(tamano)
    const ids = draft.equipos.filter((x): x is number => typeof x === 'number').slice(0, tamano)
    setDraft({
      ...draft,
      tamano,
      equipos: Array.from({ length: tamano }, (_, i) => ids[i] ?? null),
      boPorRonda: Array.from({ length: rondas }, (_, i) => draft.boPorRonda[i] ?? (i === rondas - 1 ? 3 : 1)),
    })
  }

  const setSlot = (indice: number, id: number | null) => {
    if (!draft) return
    setDraft({ ...draft, equipos: draft.equipos.map((v, i) => (i === indice ? id : i !== indice && v === id ? null : v)) })
  }

  const sortear = () => {
    if (!draft) return
    const ids = draft.equipos.filter((x): x is number => typeof x === 'number')
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[ids[i], ids[j]] = [ids[j], ids[i]]
    }
    setDraft({ ...draft, equipos: draft.equipos.map((_, i) => ids[i] ?? null) })
  }

  const guardarTorneo = async () => {
    if (!draft) return
    if (!draft.nombre.trim()) { setAviso('El torneo necesita un nombre.'); return }
    setEstado('guardando')
    setAviso('')
    try {
      const r = await fetch('/api/torneos', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: draft.id || undefined,
          nombre: draft.nombre,
          tamano: draft.tamano,
          equipos: draft.equipos.filter((x): x is number => typeof x === 'number'),
          boPorRonda: draft.boPorRonda,
        }),
      })
      const datos = await r.json()
      if (!r.ok || !datos.ok) throw new Error(datos?.motivo || '')
      await cargar()
      setDraft((prev) => (prev ? { ...prev, id: datos.torneo.id } : prev))
      setEstado('guardado')
    } catch {
      setEstado('error')
      setAviso('No se pudo guardar el torneo.')
    }
  }

  const borrarTorneo = async (t: TorneoGuardado) => {
    if (!window.confirm(`¿Borrar el torneo ${t.nombre}?`)) return
    await fetch(`/api/torneos/${t.id}`, { method: 'DELETE' })
    if (draft?.id === t.id) setDraft(null)
    await cargar()
  }

  const marcar = async (llave: string, ganador: number | null) => {
    if (!torneoGuardado || !ganador) return
    setEstado('guardando')
    try {
      const r = await fetch(`/api/torneos/${torneoGuardado.id}/resultado`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ llave, ganador }),
      })
      if (!r.ok) throw new Error()
      await cargar()
      setEstado('listo')
    } catch {
      setEstado('error')
      setAviso('No se pudo registrar el resultado.')
    }
  }

  const designar = async (llave: string) => {
    if (!torneoGuardado) return
    setEstado('guardando')
    setAviso('')
    try {
      const r = await fetch(`/api/torneos/${torneoGuardado.id}/actual`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ llave }),
      })
      const datos = await r.json()
      if (!r.ok || !datos.ok) throw new Error(datos?.motivo || '')
      await cargar()
      setEstado('listo')
    } catch {
      setEstado('error')
      setAviso('No se pudo designar la llave como enfrentamiento actual.')
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
      <div className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-accent)] uppercase">OBS FOX / Torneo</div>
      <h1 className="mt-1.5 text-3xl font-black text-[var(--ui-text)]">Torneo</h1>
      <p className="mt-1 max-w-2xl text-sm text-[var(--ui-dim)]">
        Competición, cuadro de eliminación simple y enfrentamiento actual de la Cabina.
      </p>

      <section className="mt-5 max-w-3xl rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Trophy className="size-4" /></div>
          <div className="flex-1">
            <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Competición</h2>
            <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Logo + nombre · cabecera del draft</p>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex w-full max-w-xs flex-col gap-2">
            <label className="block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Nombre de la copa</label>
            <input
              value={competencia}
              placeholder="Copa Anáhuac 2026"
              onChange={(e) => setConfig((prev) => (prev ? { ...prev, competencia: e.target.value } : prev))}
              className="h-11 w-full rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-3 text-sm font-bold text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
            />
            <label className="mt-3 block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Logo de la copa</label>
            <div className="flex items-center gap-2">
              <input
                value={competenciaLogo}
                placeholder="/scenes/logos/competencia.png"
                onChange={(e) => setConfig((prev) => (prev ? { ...prev, competenciaLogo: e.target.value } : prev))}
                className="h-11 min-w-0 flex-1 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-3 text-sm text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
              />
              <BotonSubir lado="competencia" onSubida={setLogo} />
            </div>
          </div>

          <div className="flex w-full max-w-xs flex-col gap-2">
            <span className="block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Vista previa</span>
            <div className="flex h-24 items-center justify-center gap-3 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-3">
              {competenciaLogo ? (
                <img src={competenciaLogo} alt="" className="max-h-16 max-w-[120px] object-contain" />
              ) : (
                <span className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">sin logo</span>
              )}
              {competencia && <span className="text-[11px] font-black tracking-[0.18em] text-[var(--ui-text)] uppercase">{competencia}</span>}
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <Button
            disabled={estado === 'guardando' || !config}
            onClick={() => void guardarCompeticion()}
            className="h-10 rounded-md bg-[var(--ui-accent)] px-4 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
          >
            Guardar competición
          </Button>
          <span className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">
            {estado === 'cargando' && 'cargando…'}
            {estado === 'guardando' && 'guardando…'}
            {estado === 'guardado' && 'guardado'}
            {estado === 'error' && 'no se pudo guardar'}
          </span>
        </div>
      </section>

      {/* Torneos */}
      <section className="mt-4 max-w-3xl rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Swords className="size-4" /></div>
          <div className="flex-1">
            <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Torneos</h2>
            <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Eliminación simple · 4/8/16 con byes</p>
          </div>
          <Button onClick={() => { setDraft(torneoDraftNuevo()); setAviso('') }} className="h-10 rounded-md bg-[var(--ui-accent)] px-4 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110">
            <Plus className="size-4" /> Nuevo torneo
          </Button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {torneos.length === 0 && <p className="font-mono text-[10px] tracking-wide text-[var(--ui-mute)] uppercase">Sin torneos todavía.</p>}
          {torneos.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => abrirTorneo(t)}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${draft?.id === t.id ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-3)]'}`}
            >
              <span className="text-[12px] font-black tracking-wide text-[var(--ui-text)] uppercase">{t.nombre}</span>
              <span className="rounded bg-[var(--ui-idle-bg)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--ui-mute)] uppercase">{t.tamano}</span>
              {t.campeon && <span className="font-mono text-[9px] text-[var(--ui-accent)] uppercase">🏆 {t.campeon.nombre}</span>}
            </button>
          ))}
        </div>

        {draft && (
          <div className="mt-4 border-t border-[var(--ui-border)] pt-4">
            <div className="flex flex-wrap items-center gap-3">
              <input
                value={draft.nombre}
                placeholder="Nombre del torneo"
                onChange={(e) => setDraft({ ...draft, nombre: e.target.value })}
                className={`${CAMPO} max-w-[280px]`}
              />
              <div className="flex items-center gap-1">
                {[4, 8, 16].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => cambiarTamano(n)}
                    className={`h-9 rounded-md border px-3 font-mono text-[11px] font-black uppercase ${draft.tamano === n ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] text-[var(--ui-dim)] hover:bg-[var(--ui-surface-3)]'}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <Button variant="outline" onClick={sortear} className="h-9 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-3 font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)]">Sortear</Button>
              {draft.id ? (
                <button type="button" onClick={() => void borrarTorneo(torneos.find((t) => t.id === draft.id) as TorneoGuardado)} className="font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase hover:text-[#ff8b8b]">borrar</button>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap gap-3">
              {draft.boPorRonda.map((bo, i) => (
                <label key={i} className="flex items-center gap-2 font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">
                  {nombreRonda(draft.tamano, i)} BO
                  <input
                    type="number"
                    min={1}
                    max={9}
                    value={bo}
                    onChange={(e) => {
                      const lista = [...draft.boPorRonda]
                      lista[i] = Math.max(1, Math.min(9, Number(e.target.value) || 1))
                      setDraft({ ...draft, boPorRonda: lista })
                    }}
                    className="h-9 w-14 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 text-center text-sm text-[var(--ui-text)] outline-none focus:border-[var(--ui-accent)]"
                  />
                </label>
              ))}
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {draft.equipos.map((id, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-6 shrink-0 text-center font-mono text-[10px] font-black text-[var(--ui-mute)]">{i + 1}</span>
                  <PickerEquipo
                    equipo={id ? (resumen.find((e) => e.id === id) ?? null) : null}
                    equipos={resumen}
                    ocupados={draft.equipos.filter((x): x is number => typeof x === 'number' && x !== id)}
                    onElegir={(e) => setSlot(i, e.id)}
                    onQuitar={() => setSlot(i, null)}
                    etiqueta={`Equipo ${i + 1}`}
                  />
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center gap-3">
              <Button disabled={estado === 'guardando'} onClick={() => void guardarTorneo()} className="h-10 rounded-md bg-[var(--ui-accent)] px-4 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110">
                {draft.id ? 'Guardar cambios' : 'Crear torneo'}
              </Button>
              <span className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">
                {draft.id && draft.id > 0 ? 'Marca ganadores en el cuadro de abajo' : 'Crea el torneo para ver el cuadro'}
              </span>
            </div>
            {aviso && <p className="mt-2 rounded-md bg-[var(--ui-idle-bg)] px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{aviso}</p>}
          </div>
        )}
      </section>

      {/* Cuadro */}
      {torneoGuardado && (
        <section className="mt-4 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">{torneoGuardado.nombre}</h2>
            <span className="rounded bg-[var(--ui-idle-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ui-mute)] uppercase">{torneoGuardado.tamano} equipos</span>
            {torneoGuardado.campeon && (
              <span className="rounded bg-[var(--ui-accent-soft)] px-2 py-0.5 font-mono text-[10px] font-black tracking-wider text-[var(--ui-accent)] uppercase">🏆 Campeón: {torneoGuardado.campeon.nombre}</span>
            )}
            <span className="ml-auto font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Clic en un equipo para marcarlo ganador · «Designar actual» lo manda a la Cabina</span>
          </div>

          <div className="mt-3 overflow-x-auto pb-2">
            <div className="flex min-w-max gap-4">
              {torneoGuardado.rondas.map((ronda) => (
                <div key={ronda.indice} className="flex w-72 flex-col gap-3">
                  <div className="font-mono text-[10px] font-black tracking-widest text-[var(--ui-dim)] uppercase">
                    {ronda.nombre} · BO{torneoGuardado.boPorRonda[ronda.indice] ?? 1}
                  </div>
                  {ronda.partidos.map((p) => (
                    <div key={p.id} className={`rounded-lg border p-2 ${p.actual ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)]'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] font-black tracking-wider text-[var(--ui-mute)] uppercase">{p.bye ? 'Bye' : `BO${p.bo}`}</span>
                        {p.actual && <span className="rounded bg-[var(--ui-accent)] px-1.5 py-0.5 font-mono text-[9px] font-black tracking-wider text-[var(--ui-accent-ink)] uppercase">En cabina</span>}
                      </div>
                      <FilaEquipoPartido equipo={p.a} ganador={p.ganador} jugable={p.jugable} onGanar={() => void marcar(p.id, p.a?.id ?? null)} />
                      <FilaEquipoPartido equipo={p.b} ganador={p.ganador} jugable={p.jugable} onGanar={() => void marcar(p.id, p.b?.id ?? null)} />
                      <div className="mt-2">
                        <button
                          type="button"
                          disabled={!p.jugable || estado === 'guardando'}
                          onClick={() => void designar(p.id)}
                          className={`h-8 w-full rounded-md border font-mono text-[10px] font-black tracking-wider uppercase ${p.actual ? 'border-[var(--ui-accent)] bg-[var(--ui-accent)] text-[var(--ui-accent-ink)]' : 'border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-dim)] hover:text-[var(--ui-text)]'} disabled:opacity-40`}
                        >
                          {p.actual ? 'Es el actual' : 'Designar actual'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}

/* ────────────────────────────── Secciones futuras ────────────────────────────── */

function FutureSection({ section }: { section: Exclude<Section, 'general' | 'equipos' | 'enfrentamiento' | 'jugadores' | 'apis' | 'config'> }) {
  const details = {
    pantallas: { title: 'Pantallas', icon: Monitor, description: 'Overlays, fuentes de navegador y vistas para OBS.' },
    torneo: { title: 'Torneo', icon: Trophy, description: 'Series, equipos, calendario y contexto competitivo.' },
  }[section]
  const Icon = details.icon
  return (
    <div className="flex min-h-0 flex-1 flex-col p-4 sm:p-6">
      <div className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-accent)] uppercase">OBS FOX / Módulos</div>
      <h1 className="mt-1.5 text-3xl font-black text-[var(--ui-text)]">{details.title}</h1>
      <p className="mt-1 max-w-xl text-sm text-[var(--ui-dim)]">{details.description}</p>
      <div className="mt-6 flex max-w-2xl flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--ui-border-strong)] bg-[var(--ui-surface)] px-6 text-center">
        <div className="flex size-14 items-center justify-center rounded-xl bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Icon className="size-6" /></div>
        <h2 className="mt-3 text-base font-black tracking-wide text-[var(--ui-text)] uppercase">Módulo en preparación</h2>
        <p className="mt-1 text-[13px] text-[var(--ui-mute)]">Se activará con datos reales del torneo.</p>
      </div>
    </div>
  )
}

/* ─────────────────── HUD del juego: ocultar interfaz de LoL ─────────────────── */

function HudJuegoCard() {
  const [estado, setEstado] = useState({ disponible: false, auto: true, oculto: false })
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')

  const consultar = async () => {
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

type PanelGameplayModo = 'compacto' | 'detalle'

function PanelGameplayCard() {
  const [modo, setModo] = useState<PanelGameplayModo>('compacto')
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'guardando' | 'error'>('cargando')
  const [aviso, setAviso] = useState('')
  const guardando = useRef(false)
  const revision = useRef(0)

  useEffect(() => {
    let vivo = true
    const consultar = async () => {
      if (guardando.current) return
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

function SeguidoCard() {
  const [nombres, setNombres] = useState<string[]>([])
  const [actual, setActual] = useState('')
  const [aviso, setAviso] = useState('')

  const consultar = async () => {
    try {
      const respuesta = await fetch('/api/lol/live')
      if (!respuesta.ok) throw new Error()
      const datos = await respuesta.json()
      const lista = datos.active
        ? [...(datos.teams?.blue?.players ?? []), ...(datos.teams?.red?.players ?? [])]
            .map((p: { name?: string }) => String(p.name || '')).filter(Boolean)
        : []
      setNombres(lista)
      setActual(String(datos.seguido || ''))
      setAviso(lista.length ? '' : 'Sin partida en curso · abre el cliente de LoL')
    } catch {
      setAviso('No se pudo leer la partida. Revisa la API local.')
    }
  }

  useEffect(() => {
    void consultar()
    const t = window.setInterval(() => { void consultar() }, 5000)
    return () => window.clearInterval(t)
  }, [])

  const fijar = async (nombre: string) => {
    setAviso('')
    try {
      const respuesta = await fetch('/api/lol/seguido', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre }),
      })
      const datos = await respuesta.json()
      if (!datos.ok) throw new Error()
      setActual(String(datos.nombre || ''))
    } catch {
      setAviso('No se pudo fijar al jugador.')
    }
  }

  return (
    <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3.5">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]">
          <Camera className="size-4" />
        </div>
        <div className="flex-1">
          <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Jugador en cámara</h2>
          <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">
            {actual ? `en el cuadro de info: ${actual}` : 'cuadro de info: destacado automático'}
          </p>
        </div>
      </div>
      {nombres.length > 0 && (
        <select
          value={actual}
          onChange={(e) => void fijar(e.target.value)}
          className="mt-3 h-9 w-full rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 text-xs font-bold text-[var(--ui-text)]"
        >
          <option value="">— destacado automático —</option>
          {nombres.map((nombre) => (
            <option key={nombre} value={nombre}>{nombre}</option>
          ))}
        </select>
      )}
      {aviso && <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{aviso}</p>}
    </section>
  )
}

/* ─────────────────── Patrocinadores: mostrar u ocultar ─────────────────── */

function PatrociniosCard() {
  const [visible, setVisible] = useState(true)
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'guardando' | 'error'>('cargando')
  const [aviso, setAviso] = useState('')

  const consultar = async () => {
    try {
      const respuesta = await fetch('/api/hud')
      if (!respuesta.ok) throw new Error()
      const datos = await respuesta.json()
      setVisible(datos.patroVisible !== false)
      setEstado('listo')
    } catch {
      setEstado('error')
    }
  }

  useEffect(() => {
    void consultar()
    const t = window.setInterval(() => { void consultar() }, 4000)
    return () => window.clearInterval(t)
  }, [])

  const cambiar = async (nuevo: boolean) => {
    setEstado('guardando')
    setAviso('')
    try {
      const respuesta = await fetch('/api/hud/patrocinios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visible: nuevo }),
      })
      const datos = await respuesta.json()
      if (!datos.ok) throw new Error()
      setVisible(nuevo)
      setEstado('listo')
    } catch {
      setEstado('error')
      setAviso('No se pudo cambiar. Revisa la API local.')
    }
  }

  return (
    <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3.5">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]">
          {visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
        </div>
        <div className="flex-1">
          <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Patrocinadores</h2>
          <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">
            {estado === 'cargando' ? 'consultando…' : visible ? 'visibles en el HUD' : 'ocultos · la lista se conserva'}
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button
          disabled={estado === 'guardando' || visible}
          onClick={() => void cambiar(true)}
          className="h-11 rounded-md bg-[var(--ui-accent)] text-[11px] font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
        >
          Mostrar
        </Button>
        <Button
          variant="outline"
          disabled={estado === 'guardando' || !visible}
          onClick={() => void cambiar(false)}
          className="h-11 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] text-[11px] font-black tracking-widest text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]"
        >
          Ocultar
        </Button>
      </div>
      <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-mute)] uppercase">
        Se aplica al HUD en unos segundos. En la sección Equipos se editan nombre, logo y rotación.
      </p>
      {aviso && <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{aviso}</p>}
    </section>
  )
}

/* ──────────────────────────── Equipos y enfrentamiento ──────────────────────────── */

interface JugadorHud {
  nombre: string
  apodo: string
  rol?: string
  pais?: string
}

interface EquipoHud {
  nombre: string
  siglas: string
  logo: string
  color: string
  entrenador: string
  entrenadorFoto: string
  jugadores: JugadorHud[]
  equipoId?: number | null
}

interface PatrocinadorHud {
  nombre: string
  logo: string
}

type FichaDirectorio = {
  id?: number
  nick: string
  nombre: string
  alias: string
  foto: string
  rol?: string
  pais?: string
  cuenta?: string
}

type Slots = {
  titulares: Record<string, FichaDirectorio | null>
  suplentes: FichaDirectorio[]
}

interface EquipoGuardado {
  id: number
  nombre: string
  siglas: string
  logo: string
  color: string
  region: string
  entrenador: string
  entrenadorFoto: string
  roster: Slots
}

interface EquipoResumen {
  id: number
  nombre: string
  siglas: string
  logo: string
  color: string
}

interface PartidoTorneo {
  id: string
  bo: number
  bye: boolean
  jugable: boolean
  actual: boolean
  a: EquipoResumen | null
  b: EquipoResumen | null
  ganador: number | null
}

interface RondaTorneo {
  indice: number
  nombre: string
  partidos: PartidoTorneo[]
}

interface TorneoGuardado {
  id: number
  nombre: string
  tamano: number
  equipos: (EquipoResumen | null)[]
  boPorRonda: number[]
  actual: string
  campeon: EquipoResumen | null
  rondas: RondaTorneo[]
}

const CAMPO =
  'h-10 w-full rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-3 text-sm text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]'

const esVideo = (url: string) => /\.(mp4|webm|ogv|ogg)(\?.*)?$/i.test(url)

const ROLES = ['TOP', 'JUN', 'MID', 'BOT', 'SUP']

const ETIQUETA_ROL: Record<string, string> = { TOP: 'Top', JUN: 'Jungla', MID: 'Mid', BOT: 'Bot', SUP: 'Soporte' }

const patroVacio = (): PatrocinadorHud[] =>
  [0, 1, 2, 3].map(() => ({ nombre: '', logo: '' }))

/* ── Plantilla: titulares por rol y banquillo ── */

const slotsVacio = (): Slots => ({
  titulares: Object.fromEntries(ROLES.map((rol) => [rol, null])) as Record<string, FichaDirectorio | null>,
  suplentes: [],
})

const equipoVacio = (): EquipoGuardado => ({
  id: 0,
  nombre: '',
  siglas: '',
  logo: '',
  color: '',
  region: '',
  entrenador: '',
  entrenadorFoto: '',
  roster: slotsVacio(),
})

const idsDeSlots = (slots: Slots): number[] =>
  [...ROLES.map((rol) => slots.titulares[rol]?.id), ...slots.suplentes.map((s) => s.id)]
    .filter((id): id is number => typeof id === 'number')

const quitarDeSlots = (slots: Slots, id?: number): Slots => {
  if (typeof id !== 'number') return slots
  const titulares = { ...slots.titulares }
  for (const rol of ROLES) if (titulares[rol]?.id === id) titulares[rol] = null
  return { titulares, suplentes: slots.suplentes.filter((s) => s.id !== id) }
}

const asignarRol = (slots: Slots, rol: string, ficha: FichaDirectorio | null): Slots => {
  const base = quitarDeSlots(slots, ficha?.id)
  return { titulares: { ...base.titulares, [rol]: ficha }, suplentes: base.suplentes }
}

const intercambiarRoles = (slots: Slots, a: string, b: string): Slots => ({
  titulares: { ...slots.titulares, [a]: slots.titulares[b] ?? null, [b]: slots.titulares[a] ?? null },
  suplentes: slots.suplentes,
})

const aBanquillo = (slots: Slots, rol: string): Slots => {
  const jugador = slots.titulares[rol]
  if (!jugador) return slots
  const suplentes = slots.suplentes.some((s) => s.id === jugador.id) ? slots.suplentes : [...slots.suplentes, jugador]
  return { titulares: { ...slots.titulares, [rol]: null }, suplentes }
}

const subirDelBanquillo = (slots: Slots, indice: number, rol: string): Slots => {
  const jugador = slots.suplentes[indice]
  if (!jugador) return slots
  const suplentes = slots.suplentes.filter((_, i) => i !== indice)
  const anterior = slots.titulares[rol] ?? null
  return {
    titulares: { ...slots.titulares, [rol]: jugador },
    suplentes: anterior ? [...suplentes, anterior] : suplentes,
  }
}

const agregarSuplente = (slots: Slots, ficha: FichaDirectorio): Slots => {
  const base = quitarDeSlots(slots, ficha.id)
  return { titulares: base.titulares, suplentes: [...base.suplentes, ficha] }
}

const rosterAIds = (roster: Slots) => ({
  titulares: Object.fromEntries(ROLES.map((rol) => [rol, roster.titulares[rol]?.id ?? null])),
  suplentes: roster.suplentes.map((s) => s.id).filter((id): id is number => typeof id === 'number'),
})

const normalizarSlots = (crudo: unknown): Slots => {
  const datos = (crudo || {}) as { titulares?: Record<string, FichaDirectorio | null>; suplentes?: FichaDirectorio[] }
  const titulares = Object.fromEntries(
    ROLES.map((rol) => [rol, datos.titulares?.[rol] ?? null]),
  ) as Record<string, FichaDirectorio | null>
  const suplentes = Array.isArray(datos.suplentes) ? datos.suplentes.filter((s) => s && s.id) : []
  return { titulares, suplentes }
}

/* Selector de jugador del directorio (por id). Se usa en plantillas y enfrentamiento. */
function PickerJugador({
  ficha,
  directorio,
  ocupados,
  onElegir,
  onQuitar,
  onCrear,
  etiqueta = 'Elegir jugador…',
}: {
  ficha: FichaDirectorio | null
  directorio: FichaDirectorio[]
  ocupados: number[]
  onElegir: (ficha: FichaDirectorio) => void
  onQuitar: () => void
  onCrear?: (nick: string) => void
  etiqueta?: string
}) {
  const [abierto, setAbierto] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const entrada = useRef<HTMLInputElement>(null)

  const abrir = () => {
    const siguiente = !abierto
    setAbierto(siguiente)
    setBusqueda('')
    if (siguiente) window.setTimeout(() => entrada.current?.focus(), 40)
  }

  const filtrados = useMemo(() => {
    const clave = busqueda.trim().toLowerCase()
    return directorio
      .filter((j) => !clave
        || j.nick.toLowerCase().includes(clave)
        || j.nombre.toLowerCase().includes(clave)
        || j.alias.toLowerCase().includes(clave))
      .slice(0, 60)
  }, [busqueda, directorio])

  const clave = busqueda.trim().toLowerCase()
  const exacto = Boolean(clave) && directorio.some((j) => j.nick.trim().toLowerCase() === clave)

  return (
    <div className="relative min-w-0 flex-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={abrir}
          className={`flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-md border px-2 text-left transition-colors ${ficha ? 'border-[var(--ui-border-strong)] bg-[var(--ui-input)]' : 'border-dashed border-[var(--ui-border-strong)] bg-transparent hover:border-[var(--ui-accent)]'}`}
        >
          {ficha ? (
            <>
              <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)]">
                {ficha.foto ? (
                  <img src={ficha.foto} alt="" className="size-full object-cover" />
                ) : (
                  <span className="font-mono text-[12px] font-black text-[var(--ui-mute)]">{(ficha.nick || '?').charAt(0).toUpperCase()}</span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[13px] font-black text-[var(--ui-text)] uppercase">{ficha.nick}</b>
                <span className="block truncate font-mono text-[10px] text-[var(--ui-dim)]">
                  {[ficha.nombre || ficha.alias, ficha.rol].filter(Boolean).join(' · ') || '—'}
                </span>
              </span>
            </>
          ) : (
            <span className="flex items-center gap-1.5 px-1 font-mono text-[11px] tracking-wide text-[var(--ui-mute)] uppercase">
              <Search className="size-3.5" />{etiqueta}
            </span>
          )}
        </button>
        {ficha && (
          <button
            type="button"
            onClick={onQuitar}
            title="Quitar"
            className="grid size-9 shrink-0 place-items-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-mute)] hover:text-[#ff8b8b]"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {abierto && <div className="fixed inset-0 z-30" onClick={() => setAbierto(false)} />}
      {abierto && (
        <div className="absolute top-full right-0 left-0 z-40 mt-1.5 overflow-hidden rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] shadow-2xl">
          <div className="flex items-center gap-2 border-b border-[var(--ui-border)] px-2.5 py-2">
            <Search className="size-3.5 shrink-0 text-[var(--ui-mute)]" />
            <input
              ref={entrada}
              value={busqueda}
              placeholder="Buscar nick, nombre o alias"
              onChange={(e) => setBusqueda(e.target.value)}
              className="h-7 min-w-0 flex-1 bg-transparent text-[13px] text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)]"
            />
          </div>
          <div className="max-h-[240px] overflow-y-auto p-1.5">
            {onCrear && clave && !exacto && (
              <button
                type="button"
                onClick={() => { onCrear(busqueda.trim()); setAbierto(false) }}
                className="flex w-full items-center gap-2 rounded-md border border-dashed border-[var(--ui-accent-soft-strong)] px-2.5 py-2 text-left hover:bg-[var(--ui-surface-3)]"
              >
                <Plus className="size-3.5 text-[var(--ui-accent)]" />
                <span className="font-mono text-[11px] font-black tracking-wide text-[var(--ui-accent)] uppercase">Crear «{busqueda.trim()}» en el directorio</span>
              </button>
            )}
            {filtrados.length === 0 && !onCrear && (
              <p className="px-2.5 py-4 text-center font-mono text-[10px] tracking-wide text-[var(--ui-mute)] uppercase">
                Sin resultados en el directorio
              </p>
            )}
            {filtrados.map((j) => {
              const usado = typeof j.id === 'number' && ocupados.includes(j.id)
              return (
                <button
                  key={j.id ?? j.nick}
                  type="button"
                  disabled={usado}
                  onClick={() => { onElegir(j); setAbierto(false) }}
                  className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left ${usado ? 'cursor-not-allowed opacity-45' : 'hover:bg-[var(--ui-surface-3)]'}`}
                >
                  <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
                    {j.foto ? (
                      <img src={j.foto} alt="" className="size-full object-cover" />
                    ) : (
                      <span className="font-mono text-[12px] font-black text-[var(--ui-mute)]">{(j.nick || '?').charAt(0).toUpperCase()}</span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[13px] font-black text-[var(--ui-text)] uppercase">{j.nick}</b>
                    <span className="block truncate font-mono text-[10px] text-[var(--ui-dim)]">
                      {[j.nombre, j.alias && `«${j.alias}»`, j.rol].filter(Boolean).join(' · ') || '—'}
                    </span>
                  </span>
                  {usado && <span className="shrink-0 font-mono text-[9px] tracking-wide text-[var(--ui-mute)] uppercase">en uso</span>}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

/* Plantilla editable: 5 titulares por rol + banquillo. Se usa en Equipos y Enfrentamiento. */
function RosterPanel({
  slots,
  directorio,
  onCambiar,
  onCrearJugador,
  nota,
}: {
  slots: Slots
  directorio: FichaDirectorio[]
  onCambiar: (slots: Slots) => void
  onCrearJugador?: (nick: string) => Promise<FichaDirectorio | null>
  nota?: string
}) {
  const [moviendo, setMoviendo] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState<number | null>(null)
  const ocupados = idsDeSlots(slots)

  const crear = onCrearJugador
    ? (nick: string) => { void onCrearJugador(nick).then((ficha) => { if (ficha) onCambiar(agregarSuplente(slots, ficha)) }) }
    : undefined

  return (
    <div>
      {ROLES.map((rol) => {
        const jugador = slots.titulares[rol] ?? null
        return (
          <div key={rol} className="mt-2 flex items-center gap-2">
            <span className="w-9 shrink-0 font-mono text-[9px] font-black tracking-wider text-[var(--ui-mute)]" title={ETIQUETA_ROL[rol]}>{rol}</span>
            <PickerJugador
              ficha={jugador}
              directorio={directorio}
              ocupados={ocupados.filter((id) => id !== jugador?.id)}
              onElegir={(ficha) => onCambiar(asignarRol(slots, rol, ficha))}
              onQuitar={() => onCambiar(asignarRol(slots, rol, null))}
            />
            {jugador && (
              <div className="relative flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  title="Mover a otro rol (intercambia)"
                  onClick={() => setMoviendo(moviendo === rol ? null : rol)}
                  className="grid size-9 place-items-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-mute)] hover:text-[var(--ui-accent)]"
                >
                  <ArrowLeftRight className="size-3.5" />
                </button>
                <button
                  type="button"
                  title="Mandar al banquillo"
                  onClick={() => onCambiar(aBanquillo(slots, rol))}
                  className="grid size-9 place-items-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-mute)] hover:text-[var(--ui-accent)]"
                >
                  <ArrowDown className="size-3.5" />
                </button>
                {moviendo === rol && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setMoviendo(null)} />
                    <div className="absolute top-full right-0 z-40 mt-1 flex gap-1 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] p-1.5 shadow-2xl">
                      {ROLES.filter((r) => r !== rol).map((destino) => (
                        <button
                          key={destino}
                          type="button"
                          onClick={() => { onCambiar(intercambiarRoles(slots, rol, destino)); setMoviendo(null) }}
                          className="rounded-md px-2 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)] hover:text-[var(--ui-text)]"
                        >
                          {destino}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )
      })}

      <div className="mt-4 border-t border-[var(--ui-border)] pt-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Suplentes</span>
          <span className="rounded bg-[var(--ui-idle-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ui-mute)]">{slots.suplentes.length}</span>
        </div>
        {slots.suplentes.length === 0 && (
          <p className="mt-2 font-mono text-[9px] tracking-wide text-[var(--ui-mute)] uppercase">Sin suplentes todavía.</p>
        )}
        {slots.suplentes.map((jugador, indice) => (
          <div key={jugador.id ?? indice} className="mt-2 flex items-center gap-2 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)] p-2">
            <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
              {jugador.foto ? (
                <img src={jugador.foto} alt="" className="size-full object-cover" />
              ) : (
                <span className="font-mono text-[12px] font-black text-[var(--ui-mute)]">{(jugador.nick || '?').charAt(0).toUpperCase()}</span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[12px] font-black text-[var(--ui-text)] uppercase">{jugador.nick}</b>
              <span className="block truncate font-mono text-[10px] text-[var(--ui-dim)]">{jugador.nombre || jugador.alias || '—'}</span>
            </span>
            <div className="relative flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                title="Subir a un rol (intercambia)"
                onClick={() => setSubiendo(subiendo === indice ? null : indice)}
                className="grid size-8 place-items-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-mute)] hover:text-[var(--ui-accent)]"
              >
                <ArrowUp className="size-3.5" />
              </button>
              <button
                type="button"
                title="Quitar del banquillo"
                onClick={() => onCambiar({ titulares: slots.titulares, suplentes: slots.suplentes.filter((_, i) => i !== indice) })}
                className="grid size-8 place-items-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-mute)] hover:text-[#ff8b8b]"
              >
                <X className="size-3.5" />
              </button>
              {subiendo === indice && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setSubiendo(null)} />
                  <div className="absolute top-full right-0 z-40 mt-1 flex gap-1 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] p-1.5 shadow-2xl">
                    {ROLES.map((destino) => (
                      <button
                        key={destino}
                        type="button"
                        onClick={() => { onCambiar(subirDelBanquillo(slots, indice, destino)); setSubiendo(null) }}
                        className="rounded-md px-2 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)] hover:text-[var(--ui-text)]"
                      >
                        {destino}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        ))}
        <div className="mt-2">
          <PickerJugador
            ficha={null}
            directorio={directorio}
            ocupados={ocupados}
            etiqueta="Añadir suplente…"
            onElegir={(ficha) => onCambiar(agregarSuplente(slots, ficha))}
            onQuitar={() => undefined}
            onCrear={crear}
          />
        </div>
        {nota && <p className="mt-2 font-mono text-[9px] leading-relaxed text-[var(--ui-mute)] uppercase">{nota}</p>}
      </div>
    </div>
  )
}

/* Selector de equipo con buscador por nombre y siglas. */
function PickerEquipo({
  equipo,
  equipos,
  ocupados,
  onElegir,
  onQuitar,
  etiqueta = 'Elegir equipo…',
}: {
  equipo: EquipoResumen | null
  equipos: EquipoResumen[]
  ocupados?: number[]
  onElegir: (equipo: EquipoResumen) => void
  onQuitar?: () => void
  etiqueta?: string
}) {
  const [abierto, setAbierto] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const entrada = useRef<HTMLInputElement>(null)
  const enUso = ocupados ?? []

  const abrir = () => {
    const siguiente = !abierto
    setAbierto(siguiente)
    setBusqueda('')
    if (siguiente) window.setTimeout(() => entrada.current?.focus(), 40)
  }

  const filtrados = useMemo(() => {
    const clave = busqueda.trim().toLowerCase()
    return equipos
      .filter((e) => !clave || e.nombre.toLowerCase().includes(clave) || (e.siglas || '').toLowerCase().includes(clave))
      .slice(0, 80)
  }, [busqueda, equipos])

  return (
    <div className="relative min-w-0 flex-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={abrir}
          className={`flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-md border px-2 text-left transition-colors ${equipo ? 'border-[var(--ui-border-strong)] bg-[var(--ui-input)]' : 'border-dashed border-[var(--ui-border-strong)] bg-transparent hover:border-[var(--ui-accent)]'}`}
        >
          {equipo ? (
            <>
              <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)]">
                {equipo.logo ? (
                  <img src={equipo.logo} alt="" className="size-full object-cover" />
                ) : (
                  <span className="font-mono text-[11px] font-black text-[var(--ui-mute)]">{(equipo.siglas || equipo.nombre || '?').slice(0, 3).toUpperCase()}</span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[13px] font-black text-[var(--ui-text)] uppercase">{equipo.nombre}</b>
                <span className="block truncate font-mono text-[10px] text-[var(--ui-dim)]">{equipo.siglas || '—'}</span>
              </span>
            </>
          ) : (
            <span className="flex items-center gap-1.5 px-1 font-mono text-[11px] tracking-wide text-[var(--ui-mute)] uppercase">
              <Search className="size-3.5" />{etiqueta}
            </span>
          )}
        </button>
        {equipo && onQuitar && (
          <button
            type="button"
            onClick={onQuitar}
            title="Quitar"
            className="grid size-9 shrink-0 place-items-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-mute)] hover:text-[#ff8b8b]"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {abierto && <div className="fixed inset-0 z-30" onClick={() => setAbierto(false)} />}
      {abierto && (
        <div className="absolute top-full right-0 left-0 z-40 mt-1.5 overflow-hidden rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] shadow-2xl">
          <div className="flex items-center gap-2 border-b border-[var(--ui-border)] px-2.5 py-2">
            <Search className="size-3.5 shrink-0 text-[var(--ui-mute)]" />
            <input
              ref={entrada}
              value={busqueda}
              placeholder="Buscar por nombre o siglas"
              onChange={(e) => setBusqueda(e.target.value)}
              className="h-7 min-w-0 flex-1 bg-transparent text-[13px] text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)]"
            />
          </div>
          <div className="max-h-[240px] overflow-y-auto p-1.5">
            {filtrados.length === 0 && (
              <p className="px-2.5 py-4 text-center font-mono text-[10px] tracking-wide text-[var(--ui-mute)] uppercase">
                {equipos.length === 0 ? 'No hay equipos todavía' : 'Sin resultados'}
              </p>
            )}
            {filtrados.map((e) => {
              const usado = enUso.includes(e.id)
              return (
                <button
                  key={e.id}
                  type="button"
                  disabled={usado}
                  onClick={() => { onElegir(e); setAbierto(false) }}
                  className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left ${usado ? 'cursor-not-allowed opacity-45' : 'hover:bg-[var(--ui-surface-3)]'}`}
                >
                  <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
                    {e.logo ? (
                      <img src={e.logo} alt="" className="size-full object-cover" />
                    ) : (
                      <span className="font-mono text-[11px] font-black text-[var(--ui-mute)]">{(e.siglas || e.nombre || '?').slice(0, 3).toUpperCase()}</span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[13px] font-black text-[var(--ui-text)] uppercase">{e.nombre}</b>
                    <span className="block truncate font-mono text-[10px] text-[var(--ui-dim)]">{e.siglas || '—'}</span>
                  </span>
                  <span className="size-2 shrink-0 rounded-full" style={{ background: e.color || 'var(--ui-accent)' }} />
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function BotonSubir({
  lado,
  formatos,
  onSubida,
}: {
  lado: 'azul' | 'rojo' | 'patro' | 'couch-azul' | 'couch-rojo' | 'competencia' | 'equipo'
  formatos?: string
  onSubida: (url: string) => void
}) {
  const entrada = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [aviso, setAviso] = useState('')

  const elegir = async (archivo: File | undefined) => {
    if (!archivo) return
    setSubiendo(true)
    setAviso('')
    try {
      const data = await new Promise<string>((resolver, rechazar) => {
        const lector = new FileReader()
        lector.onload = () => resolver(String(lector.result))
        lector.onerror = () => rechazar(new Error('lectura'))
        lector.readAsDataURL(archivo)
      })
      const respuesta = await fetch('/api/hud/archivo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lado, nombre: archivo.name, data }),
      })
      const datos = await respuesta.json()
      if (!datos.ok) throw new Error(datos.motivo || 'subida')
      onSubida(datos.url)
    } catch (error) {
      setAviso(error instanceof Error && error.message === 'lectura' ? 'No se pudo leer el archivo.' : 'No se pudo subir (máx 8 MB).')
    } finally {
      setSubiendo(false)
      if (entrada.current) entrada.current.value = ''
    }
  }

  return (
    <span className="relative inline-flex shrink-0 flex-col">
      <input
        ref={entrada}
        type="file"
        accept={formatos || 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'}
        className="hidden"
        onChange={(e) => void elegir(e.target.files?.[0])}
      />
      <Button
        type="button"
        variant="outline"
        disabled={subiendo}
        onClick={() => entrada.current?.click()}
        className="h-10 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-3 font-mono text-[10px] font-black tracking-wider text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]"
      >
        {subiendo ? 'Subiendo…' : 'Examinar…'}
      </Button>
      {aviso && <span className="absolute top-full left-0 z-10 mt-1 whitespace-nowrap font-mono text-[9px] text-[var(--ui-live-ink)]">{aviso}</span>}
    </span>
  )
}

function EquiposSection() {
  const [equipos, setEquipos] = useState<EquipoGuardado[]>([])
  const [directorio, setDirectorio] = useState<FichaDirectorio[]>([])
  const [draft, setDraft] = useState<EquipoGuardado | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [estado, setEstado] = useState<'listo' | 'guardando' | 'guardado' | 'error'>('listo')
  const [aviso, setAviso] = useState('')

  const cargarDirectorio = async () => {
    try {
      const r = await fetch('/api/jugadores', { cache: 'no-store' })
      if (!r.ok) return
      const datos = await r.json()
      setDirectorio(
        (Array.isArray(datos.jugadores) ? datos.jugadores : []).map((j: FichaDirectorio) => ({
          id: j.id,
          nick: String(j?.nick || ''),
          nombre: String(j?.nombre || ''),
          alias: String(j?.alias || ''),
          foto: String(j?.foto || ''),
          rol: String(j?.rol || ''),
          pais: String(j?.pais || ''),
          cuenta: String(j?.cuenta || ''),
        })).filter((j: FichaDirectorio) => j.nick),
      )
    } catch { /* sin directorio */ }
  }

  const cargarEquipos = async () => {
    try {
      const r = await fetch('/api/equipos', { cache: 'no-store' })
      if (!r.ok) return
      const datos = await r.json()
      setEquipos((Array.isArray(datos.equipos) ? datos.equipos : []).map((e: EquipoGuardado) => ({ ...e, roster: normalizarSlots(e.roster) })))
    } catch {
      setAviso('No se pudieron leer los equipos.')
    }
  }

  useEffect(() => {
    void cargarDirectorio()
    void cargarEquipos()
    const t = window.setInterval(() => { void cargarDirectorio() }, 8000)
    return () => window.clearInterval(t)
  }, [])

  const equiposFiltrados = useMemo(() => {
    const clave = busqueda.trim().toLowerCase()
    return equipos.filter((e) => !clave || e.nombre.toLowerCase().includes(clave) || (e.siglas || '').toLowerCase().includes(clave))
  }, [equipos, busqueda])

  const crearJugador = async (nick: string): Promise<FichaDirectorio | null> => {
    try {
      const r = await fetch('/api/jugadores', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nick }),
      })
      const datos = await r.json()
      if (!r.ok || !datos.ok) throw new Error()
      await cargarDirectorio()
      const j = datos.jugador
      return { id: j.id, nick: j.nick, nombre: j.nombre, alias: j.alias, foto: j.foto, rol: j.rol, pais: j.pais, cuenta: j.cuenta }
    } catch {
      setAviso('No se pudo crear el jugador.')
      return null
    }
  }

  const guardar = async () => {
    if (!draft) return
    if (!draft.nombre.trim()) { setAviso('El equipo necesita un nombre.'); return }
    setEstado('guardando')
    setAviso('')
    try {
      const r = await fetch('/api/equipos', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, roster: rosterAIds(draft.roster) }),
      })
      const datos = await r.json()
      if (!r.ok || !datos.ok) throw new Error(datos?.motivo || '')
      await cargarEquipos()
      setDraft({ ...datos.equipo, roster: normalizarSlots(datos.equipo.roster) })
      setEstado('guardado')
    } catch {
      setEstado('error')
      setAviso('No se pudo guardar el equipo.')
    }
  }

  const borrar = async (equipo: EquipoGuardado) => {
    if (!equipo.id || !window.confirm(`¿Borrar el equipo ${equipo.nombre || 'sin nombre'}?`)) return
    await fetch(`/api/equipos/${equipo.id}`, { method: 'DELETE' })
    if (draft?.id === equipo.id) setDraft(null)
    await cargarEquipos()
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
      <div className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-accent)] uppercase">OBS FOX / Equipos</div>
      <h1 className="mt-1.5 text-3xl font-black text-[var(--ui-text)]">Equipos</h1>
      <p className="mt-1 max-w-2xl text-sm text-[var(--ui-dim)]">
        Arma cada equipo una vez (logo, DT, titulares por rol y suplentes) y luego selecciónalo en <b className="text-[var(--ui-text)]">Enfrentamiento</b>.
      </p>

      <div className="mt-5 grid max-w-6xl gap-4 lg:grid-cols-[340px_1fr]">
        <div className="flex flex-col gap-3">
          <Button
            onClick={() => { setDraft(equipoVacio()); setAviso('') }}
            className="h-11 rounded-md bg-[var(--ui-accent)] font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
          >
            <Plus className="size-4" /> Nuevo equipo
          </Button>
          <div className="flex flex-col gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[var(--ui-mute)]" />
              <input
                value={busqueda}
                placeholder="Buscar equipo por nombre o siglas"
                onChange={(e) => setBusqueda(e.target.value)}
                className={`${CAMPO} h-9 pl-8`}
              />
            </div>
            {equipos.length === 0 && (
              <p className="rounded-lg border border-dashed border-[var(--ui-border-strong)] px-3 py-6 text-center font-mono text-[10px] tracking-wide text-[var(--ui-mute)] uppercase">
                Sin equipos todavía.
              </p>
            )}
            {equipos.length > 0 && equiposFiltrados.length === 0 && (
              <p className="rounded-lg border border-dashed border-[var(--ui-border-strong)] px-3 py-4 text-center font-mono text-[10px] tracking-wide text-[var(--ui-mute)] uppercase">
                Sin resultados para «{busqueda}».
              </p>
            )}
            {equiposFiltrados.map((equipo) => (
              <button
                key={equipo.id}
                type="button"
                onClick={() => { setDraft({ ...equipo, roster: normalizarSlots(equipo.roster) }); setAviso('') }}
                className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left ${draft?.id === equipo.id ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-3)]'}`}
              >
                <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
                  {equipo.logo ? (
                    <img src={equipo.logo} alt="" className="size-full object-cover" />
                  ) : (
                    <span className="font-mono text-[11px] font-black text-[var(--ui-mute)]">{(equipo.siglas || equipo.nombre || '?').slice(0, 3).toUpperCase()}</span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[13px] font-black text-[var(--ui-text)] uppercase">{equipo.nombre || 'Sin nombre'}</b>
                  <span className="block truncate font-mono text-[10px] text-[var(--ui-dim)]">
                    {[equipo.entrenador && `DT ${equipo.entrenador}`, `${ROLES.filter((r) => equipo.roster.titulares[r]).length}/5`, `${equipo.roster.suplentes.length} sup.`].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="size-2 shrink-0 rounded-full" style={{ background: equipo.color || 'var(--ui-accent)' }} />
              </button>
            ))}
          </div>
        </div>

        {draft ? (
          <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">{draft.id ? `Editar · ${draft.nombre}` : 'Nuevo equipo'}</h2>
              {draft.id ? (
                <button type="button" onClick={() => void borrar(draft)} className="font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase hover:text-[#ff8b8b]">borrar equipo</button>
              ) : null}
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Nombre</label>
                <input className={`mt-1.5 ${CAMPO}`} value={draft.nombre} maxLength={28} placeholder="UAX Leones" onChange={(e) => setDraft({ ...draft, nombre: e.target.value })} />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Siglas</label>
                <input className={`mt-1.5 font-mono uppercase ${CAMPO}`} value={draft.siglas} maxLength={4} placeholder="UAX" onChange={(e) => setDraft({ ...draft, siglas: e.target.value })} />
              </div>
            </div>

            <label className="mt-3 block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Logo</label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <input className={`${CAMPO} min-w-[180px] flex-1`} value={draft.logo} placeholder="/scenes/logos/equipo.png" onChange={(e) => setDraft({ ...draft, logo: e.target.value })} />
              <BotonSubir lado="equipo" onSubida={(url) => setDraft({ ...draft, logo: url })} />
              <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
                {draft.logo ? <img src={draft.logo} alt="" className="size-full object-cover" /> : <span className="font-mono text-[10px] text-[var(--ui-mute)]">—</span>}
              </span>
            </div>

            <label className="mt-3 block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Entrenador (DT)</label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <input className={`${CAMPO} min-w-[180px] flex-1`} value={draft.entrenador} maxLength={40} placeholder="Nombre del entrenador" onChange={(e) => setDraft({ ...draft, entrenador: e.target.value })} />
              <BotonSubir lado="equipo" onSubida={(url) => setDraft({ ...draft, entrenadorFoto: url })} />
              <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
                {draft.entrenadorFoto ? <img src={draft.entrenadorFoto} alt="" className="size-full object-cover" /> : <span className="font-mono text-[10px] text-[var(--ui-mute)]">—</span>}
              </span>
              {draft.entrenadorFoto && (
                <button type="button" onClick={() => setDraft({ ...draft, entrenadorFoto: '' })} className="font-mono text-[10px] font-black tracking-widest text-[var(--ui-accent)] uppercase hover:opacity-70">quitar foto</button>
              )}
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Color</label>
                <div className="mt-1.5 flex items-center gap-2.5">
                  <input type="color" value={draft.color || '#ff6b1a'} onChange={(e) => setDraft({ ...draft, color: e.target.value })} className="h-10 w-16 shrink-0 cursor-pointer rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] p-1" />
                  <span className="font-mono text-[11px] text-[var(--ui-dim)] uppercase">{draft.color || 'por defecto'}</span>
                  {draft.color && <button type="button" onClick={() => setDraft({ ...draft, color: '' })} className="font-mono text-[10px] font-black tracking-widest text-[var(--ui-accent)] uppercase hover:opacity-70">restablecer</button>}
                </div>
              </div>
              <div>
                <label className="block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Región</label>
                <input className={`mt-1.5 ${CAMPO}`} value={draft.region} maxLength={40} placeholder="CDMX · Universidad" onChange={(e) => setDraft({ ...draft, region: e.target.value })} />
              </div>
            </div>

            <div className="mt-4 border-t border-[var(--ui-border)] pt-3">
              <span className="font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Plantilla</span>
              <RosterPanel
                slots={draft.roster}
                directorio={directorio}
                onCambiar={(roster) => setDraft({ ...draft, roster })}
                onCrearJugador={crearJugador}
                nota="Titulares por rol y banquillo. Un jugador puede estar en varios equipos."
              />
            </div>

            <div className="mt-4 flex items-center gap-3">
              <Button disabled={estado === 'guardando'} onClick={() => void guardar()} className="h-11 rounded-md bg-[var(--ui-accent)] px-6 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110">Guardar equipo</Button>
              <span className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">
                {estado === 'guardando' && 'Guardando…'}
                {estado === 'guardado' && 'Guardado ✓'}
                {estado === 'error' && 'No se pudo guardar'}
              </span>
            </div>
            {aviso && <p className="mt-2 rounded-md bg-[var(--ui-idle-bg)] px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{aviso}</p>}
          </div>
        ) : (
          <div className="flex items-center justify-center rounded-xl border border-dashed border-[var(--ui-border-strong)] p-8 text-center font-mono text-[11px] tracking-wide text-[var(--ui-mute)] uppercase">
            Elige un equipo o crea uno nuevo para editar su plantilla.
          </div>
        )}
      </div>
    </div>
  )
}

/* ────────────────────────────── Enfrentamiento ────────────────────────────── */

interface LadoMatch {
  equipoId: number | null
  nombre: string
  siglas: string
  logo: string
  color: string
  entrenador: string
  entrenadorFoto: string
  slots: Slots
}

const ladoVacio = (): LadoMatch => ({
  equipoId: null,
  nombre: '',
  siglas: '',
  logo: '',
  color: '',
  entrenador: '',
  entrenadorFoto: '',
  slots: slotsVacio(),
})

const ladoDeEquipo = (equipo: EquipoGuardado | null): LadoMatch => (equipo ? {
  equipoId: equipo.id,
  nombre: equipo.nombre,
  siglas: equipo.siglas,
  logo: equipo.logo,
  color: equipo.color,
  entrenador: equipo.entrenador,
  entrenadorFoto: equipo.entrenadorFoto,
  slots: normalizarSlots(equipo.roster),
} : ladoVacio())

const hudTeamDeLado = (lado: LadoMatch): EquipoHud => ({
  nombre: lado.nombre,
  siglas: lado.siglas,
  logo: lado.logo,
  color: lado.color,
  entrenador: lado.entrenador,
  entrenadorFoto: lado.entrenadorFoto,
  equipoId: lado.equipoId,
  jugadores: ROLES.map((rol) => {
    const j = lado.slots.titulares[rol]
    return j ? { nombre: j.nombre || j.alias || j.nick, apodo: j.nick, rol, pais: j.pais || '' } : { nombre: '', apodo: '' }
  }),
})

function ColumnaMatch({
  titulo,
  acento,
  lado,
  equipos,
  equipoOcupado,
  directorio,
  onCambiar,
  onCrearJugador,
}: {
  titulo: string
  acento: string
  lado: LadoMatch
  equipos: EquipoGuardado[]
  equipoOcupado?: number | null
  directorio: FichaDirectorio[]
  onCambiar: (lado: LadoMatch) => void
  onCrearJugador: (nick: string) => Promise<FichaDirectorio | null>
}) {
  const resumen: EquipoResumen[] = equipos.map((e) => ({ id: e.id, nombre: e.nombre, siglas: e.siglas, logo: e.logo, color: e.color }))
  return (
    <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-4">
      <div className="flex items-center gap-2.5">
        <span className="size-1.5 rounded-full" style={{ background: acento }} />
        <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">{titulo}</h2>
      </div>

      <label className="mt-3 block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Equipo</label>
      <div className="mt-1.5">
        <PickerEquipo
          equipo={lado.equipoId ? { id: lado.equipoId, nombre: lado.nombre, siglas: lado.siglas, logo: lado.logo, color: lado.color } : null}
          equipos={resumen}
          ocupados={equipoOcupado ? [equipoOcupado] : []}
          onElegir={(res) => onCambiar(ladoDeEquipo(equipos.find((x) => x.id === res.id) || null))}
          onQuitar={() => onCambiar(ladoVacio())}
        />
      </div>

      <div className="mt-3 flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
          {lado.logo ? <img src={lado.logo} alt="" className="size-full object-cover" /> : <span className="font-mono text-[11px] font-black text-[var(--ui-mute)]">{(lado.siglas || lado.nombre || '?').slice(0, 3).toUpperCase()}</span>}
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[14px] font-black text-[var(--ui-text)] uppercase">{lado.nombre || 'Sin equipo'}</b>
          <span className="block truncate font-mono text-[10px] text-[var(--ui-dim)]">{lado.entrenador ? `DT ${lado.entrenador}` : 'Sin DT'}</span>
        </span>
      </div>

      <div className="mt-3 border-t border-[var(--ui-border)] pt-3">
        <RosterPanel
          slots={lado.slots}
          directorio={directorio}
          onCambiar={(slots) => onCambiar({ ...lado, slots })}
          onCrearJugador={onCrearJugador}
          nota="Clic en un jugador para moverlo de rol o al banquillo; clic en un suplente para subirlo."
        />
      </div>
    </div>
  )
}

function EnfrentamientoSection() {
  const [equipos, setEquipos] = useState<EquipoGuardado[]>([])
  const [directorio, setDirectorio] = useState<FichaDirectorio[]>([])
  const [azul, setAzul] = useState<LadoMatch>(ladoVacio)
  const [rojo, setRojo] = useState<LadoMatch>(ladoVacio)
  const [estado, setEstado] = useState<'listo' | 'guardando' | 'guardado' | 'error'>('listo')
  const [aviso, setAviso] = useState('')
  const [origenTorneo, setOrigenTorneo] = useState('')

  useEffect(() => {
    let vivo = true
    const leer = async () => {
      try {
        const r = await fetch('/api/torneos/actual', { cache: 'no-store' })
        if (!r.ok) return
        const d = await r.json()
        if (vivo) setOrigenTorneo(d.origen === 'torneo' ? String(d.ronda || 'Torneo') : '')
      } catch { /* sin datos */ }
    }
    void leer()
    const t = window.setInterval(() => { void leer() }, 4000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [])

  const cargarDirectorio = async () => {
    try {
      const r = await fetch('/api/jugadores', { cache: 'no-store' })
      if (!r.ok) return
      const datos = await r.json()
      setDirectorio((Array.isArray(datos.jugadores) ? datos.jugadores : []).map((j: FichaDirectorio) => ({
        id: j.id,
        nick: String(j?.nick || ''),
        nombre: String(j?.nombre || ''),
        alias: String(j?.alias || ''),
        foto: String(j?.foto || ''),
        rol: String(j?.rol || ''),
        pais: String(j?.pais || ''),
        cuenta: String(j?.cuenta || ''),
      })).filter((j: FichaDirectorio) => j.nick))
    } catch { /* sin directorio */ }
  }

  const cargar = async () => {
    try {
      const [re, rj, rh] = await Promise.all([
        fetch('/api/equipos', { cache: 'no-store' }),
        fetch('/api/jugadores', { cache: 'no-store' }),
        fetch('/api/hud', { cache: 'no-store' }),
      ])
      let jugadores: FichaDirectorio[] = []
      if (re.ok) {
        const datos = await re.json()
        setEquipos((Array.isArray(datos.equipos) ? datos.equipos : []).map((e: EquipoGuardado) => ({ ...e, roster: normalizarSlots(e.roster) })))
      }
      if (rj.ok) {
        const datos = await rj.json()
        jugadores = (Array.isArray(datos.jugadores) ? datos.jugadores : []).map((j: FichaDirectorio) => ({
          id: j.id, nick: String(j?.nick || ''), nombre: String(j?.nombre || ''), alias: String(j?.alias || ''),
          foto: String(j?.foto || ''), rol: String(j?.rol || ''), pais: String(j?.pais || ''), cuenta: String(j?.cuenta || ''),
        })).filter((j: FichaDirectorio) => j.nick)
        setDirectorio(jugadores)
      }
      if (rh.ok) {
        const hud = await rh.json()
        const fichaDe = (apodo: string, nombre: string, rol: string): FichaDirectorio | null => {
          const nick = String(apodo || '').trim()
          if (!nick && !nombre) return null
          const delDirectorio = jugadores.find((d) => d.nick.toLowerCase() === nick.toLowerCase())
          return delDirectorio || { nick: nick || nombre, nombre: nombre || '', alias: '', foto: '', rol }
        }
        const armarLado = (t: { nombre?: string; siglas?: string; logo?: string; color?: string; entrenador?: string; entrenadorFoto?: string; equipoId?: number | null; jugadores?: JugadorHud[] }): LadoMatch => {
          const slots = slotsVacio()
          ROLES.forEach((rol, i) => { slots.titulares[rol] = fichaDe(t.jugadores?.[i]?.apodo || '', t.jugadores?.[i]?.nombre || '', rol) })
          return {
            equipoId: t.equipoId ?? null,
            nombre: String(t.nombre || ''),
            siglas: String(t.siglas || ''),
            logo: String(t.logo || ''),
            color: String(t.color || ''),
            entrenador: String(t.entrenador || ''),
            entrenadorFoto: String(t.entrenadorFoto || ''),
            slots,
          }
        }
        setAzul(armarLado((hud.azul || {}) as never))
        setRojo(armarLado((hud.rojo || {}) as never))
      }
      setEstado('listo')
    } catch {
      setAviso('No se pudo cargar el enfrentamiento.')
    }
  }

  useEffect(() => { void cargar() }, [])

  const crearJugador = async (nick: string): Promise<FichaDirectorio | null> => {
    try {
      const r = await fetch('/api/jugadores', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nick }),
      })
      const datos = await r.json()
      if (!r.ok || !datos.ok) throw new Error()
      await cargarDirectorio()
      const j = datos.jugador
      return { id: j.id, nick: j.nick, nombre: j.nombre, alias: j.alias, foto: j.foto, rol: j.rol, pais: j.pais, cuenta: j.cuenta }
    } catch {
      setAviso('No se pudo crear el jugador.')
      return null
    }
  }

  const aplicar = async () => {
    setEstado('guardando')
    setAviso('')
    try {
      const r = await fetch('/api/hud/matchup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ azul: hudTeamDeLado(azul), rojo: hudTeamDeLado(rojo) }),
      })
      if (!r.ok) throw new Error()
      setEstado('guardado')
      setOrigenTorneo('')
    } catch {
      setEstado('error')
      setAviso('No se pudo aplicar al HUD.')
    }
  }

  const guardarEnEquipos = async () => {
    setEstado('guardando')
    setAviso('')
    try {
      for (const lado of [azul, rojo]) {
        if (!lado.equipoId) continue
        await fetch('/api/equipos', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: lado.equipoId,
            nombre: lado.nombre,
            siglas: lado.siglas,
            logo: lado.logo,
            color: lado.color,
            entrenador: lado.entrenador,
            entrenadorFoto: lado.entrenadorFoto,
            roster: rosterAIds(lado.slots),
          }),
        })
      }
      await cargar()
      setEstado('guardado')
    } catch {
      setEstado('error')
      setAviso('No se pudieron guardar los cambios en los equipos.')
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
      <div className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-accent)] uppercase">OBS FOX / Enfrentamiento</div>
      <h1 className="mt-1.5 text-3xl font-black text-[var(--ui-text)]">Enfrentamiento</h1>
      <p className="mt-1 max-w-2xl text-sm text-[var(--ui-dim)]">
        Elige los equipos ya armados y ajusta jugadores si hace falta. «Aplicar al HUD» lo que ven los overlays; «Guardar en los equipos» persiste los cambios.
      </p>

      {origenTorneo && (
        <div className="mt-4 flex max-w-6xl flex-wrap items-center gap-3 rounded-xl border border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] px-4 py-3">
          <span className="rounded bg-[var(--ui-accent)] px-2 py-0.5 font-mono text-[10px] font-black tracking-widest text-[var(--ui-accent-ink)] uppercase">Torneo</span>
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] tracking-wider text-[var(--ui-text)] uppercase">{origenTorneo}</span>
          <span className="font-mono text-[10px] tracking-wider text-[var(--ui-dim)] uppercase">Este es el enfrentamiento actual de la Cabina.</span>
          <Button variant="outline" onClick={() => void aplicar()} className="h-9 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-3 font-mono text-[10px] font-black tracking-wider text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]">
            Pasar a sencillo
          </Button>
        </div>
      )}

      <div className="mt-4 grid max-w-6xl gap-4 lg:grid-cols-2">
        <ColumnaMatch titulo="Lado azul" acento={azul.color || 'var(--ui-accent)'} lado={azul} equipos={equipos} equipoOcupado={rojo.equipoId} directorio={directorio} onCambiar={setAzul} onCrearJugador={crearJugador} />
        <ColumnaMatch titulo="Lado rojo" acento={rojo.color || '#ff5f5f'} lado={rojo} equipos={equipos} equipoOcupado={azul.equipoId} directorio={directorio} onCambiar={setRojo} onCrearJugador={crearJugador} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button disabled={estado === 'guardando'} onClick={() => void aplicar()} className="h-11 rounded-md bg-[var(--ui-accent)] px-6 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110">Aplicar al HUD</Button>
        <Button disabled={estado === 'guardando'} variant="outline" onClick={() => void guardarEnEquipos()} className="h-11 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-6 font-black tracking-widest text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]">Guardar en los equipos</Button>
        <Button variant="outline" onClick={() => { const a = azul; setAzul(rojo); setRojo(a) }} className="h-11 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-6 font-mono text-[11px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)]">Intercambiar lados</Button>
        <span className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">
          {estado === 'guardando' && 'Guardando…'}
          {estado === 'guardado' && 'Guardado ✓'}
          {estado === 'error' && 'No se pudo guardar'}
        </span>
      </div>
      {aviso && <p className="mt-2 rounded-md bg-[var(--ui-idle-bg)] px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{aviso}</p>}
    </div>
  )
}

/* Editor de patrocinadores (vive en Configuración). */
function PatrociniosEditor() {
  const [config, setConfig] = useState<Record<string, unknown> | null>(null)
  const [patros, setPatros] = useState<PatrocinadorHud[]>(patroVacio())
  const [patroSec, setPatroSec] = useState(8)
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'guardando' | 'guardado' | 'error'>('cargando')

  useEffect(() => {
    let vivo = true
    fetch('/api/hud', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((datos) => {
        if (!vivo || !datos) return
        setConfig(datos)
        const lista = Array.isArray(datos.patrocinadores) ? datos.patrocinadores : []
        setPatros(patroVacio().map((_, i) => ({ nombre: String(lista[i]?.nombre || ''), logo: String(lista[i]?.logo || '') })))
        setPatroSec(Number(datos.patroSec) >= 3 ? Number(datos.patroSec) : 8)
        setEstado('listo')
      })
      .catch(() => { if (vivo) setEstado('error') })
    return () => { vivo = false }
  }, [])

  const guardar = async () => {
    if (!config) return
    setEstado('guardando')
    try {
      const r = await fetch('/api/hud', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...config, patrocinadores: patros.filter((p) => p.nombre || p.logo), patroSec }),
      })
      if (!r.ok) throw new Error()
      setEstado('guardado')
    } catch {
      setEstado('error')
    }
  }

  const setPatro = (indice: number, valor: PatrocinadorHud) => {
    const lista = patroVacio().map((hueco, i) => patros[i] || hueco)
    lista[indice] = valor
    setPatros(lista)
  }

  return (
    <section className="mt-4 max-w-3xl rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Radio className="size-4" /></div>
          <div>
            <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Patrocinadores del HUD</h2>
            <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Panel inferior izquierdo del gameplay</p>
          </div>
        </div>
        <label className="flex items-center gap-2 font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">
          Rotación
          <input
            type="number"
            min={3}
            max={60}
            value={patroSec}
            onChange={(e) => setPatroSec(Number(e.target.value) || 8)}
            className="h-9 w-16 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 text-center text-sm text-[var(--ui-text)] outline-none focus:border-[var(--ui-accent)]"
          />
          s
        </label>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((indice) => {
          const patro = patros[indice] || { nombre: '', logo: '' }
          return (
            <div key={indice} className="flex items-center gap-2.5 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-2.5">
              <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
                {patro.logo ? (
                  esVideo(patro.logo) ? (
                    <video src={patro.logo} muted autoPlay loop playsInline className="size-full object-cover" />
                  ) : (
                    <img src={patro.logo} alt="" className="size-full object-contain" />
                  )
                ) : (
                  <span className="font-mono text-[10px] text-[var(--ui-mute)]">{indice + 1}</span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <input
                  className={`h-9 ${CAMPO}`}
                  value={patro.nombre}
                  maxLength={28}
                  placeholder={`Patrocinador ${indice + 1}`}
                  onChange={(e) => setPatro(indice, { ...patro, nombre: e.target.value })}
                />
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    className={`h-9 font-mono text-[11px] ${CAMPO}`}
                    value={patro.logo}
                    placeholder="/scenes/logos/patro.png o .mp4"
                    onChange={(e) => setPatro(indice, { ...patro, logo: e.target.value })}
                  />
                  <BotonSubir
                    lado="patro"
                    formatos="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,video/mp4,video/webm"
                    onSubida={(url) => setPatro(indice, { ...patro, logo: url })}
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button
          disabled={estado === 'guardando' || !config}
          onClick={() => void guardar()}
          className="h-10 rounded-md bg-[var(--ui-accent)] px-4 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
        >
          Guardar patrocinadores
        </Button>
        <span className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">
          {estado === 'cargando' && 'cargando…'}
          {estado === 'guardando' && 'guardando…'}
          {estado === 'guardado' && 'guardado'}
          {estado === 'error' && 'no se pudo guardar'}
        </span>
      </div>
      <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-mute)] uppercase">
        Rotan cada {patroSec} s junto al cuadro de información en vivo. Acepta imágenes o videos (mp4/webm); los vacíos se ignoran.
      </p>
    </section>
  )
}

/* ────────────────────────────── Análisis pre game ────────────────────────────── */

interface AnalisisEstado {
  fuente?: string
  actualizado?: number
  progreso?: number
  ocupado?: boolean
  aviso?: string
  draftConectado?: boolean
  tieneResultado?: boolean
}

interface CampeonOpcion {
  id: number
  nombre: string
  icono: string
}

function AnalisisCard() {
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
        <Button
          disabled={!connected || busy}
          variant="outline"
          onClick={() => void command('/api/obs/analysis-scene')}
          className="h-10 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]"
        >
          {sceneReady ? 'Verificar escena' : 'Crear escena'}
        </Button>
      </div>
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

interface AnalistaMesa {
  nombre: string
  rol: string
  foto: string
  camara: string
}

interface StatManualMesa {
  nombre: string
  valor: number
}

interface MesaConfig {
  tema: string
  mascara: string
  statsModo: 'auto' | 'manual'
  camPct: number
  statsManual: StatManualMesa[]
  analistas: AnalistaMesa[]
}

interface CamaraObs {
  nombre: string
  tipo: string
}

const MASCARAS_MESA = [
  { id: 'circulo', etiqueta: 'Círculo' },
  { id: 'hex', etiqueta: 'Hexágono' },
  { id: 'diamante', etiqueta: 'Diamante' },
  { id: 'cuadro', etiqueta: 'Cuadro' },
]

const ROLES_MESA = ['Caster', 'Analista', 'Coach', 'Invitado']

const statsManualVacios = (filas?: StatManualMesa[]): StatManualMesa[] => {
  const base = (filas || []).slice(0, 4).map((fila) => ({ nombre: fila.nombre || '', valor: Number(fila.valor) || 0 }))
  while (base.length < 4) base.push({ nombre: '', valor: 50 })
  return base
}

function MesaCard() {
  const { obs, busy, command, refresh } = useObsStore()
  const connected = Boolean(obs?.connected)
  const sceneReady = Boolean(obs && obs.scenes.includes('OBS FOX | Mesa de análisis'))
  const castersReady = Boolean(obs && obs.scenes.includes('OBS FOX | Casters'))
  const [config, setConfig] = useState<MesaConfig>({
    tema: 'Rotaciones y control de río',
    mascara: 'circulo',
    statsModo: 'auto',
    camPct: 35,
    statsManual: statsManualVacios(),
    analistas: [{ nombre: '', rol: '', foto: '', camara: '' }],
  })
  const [fuente, setFuente] = useState('')
  const [avisoApi, setAvisoApi] = useState('')
  const [directorio, setDirectorio] = useState<FichaDirectorio[]>([])
  const [camaras, setCamaras] = useState<CamaraObs[]>([])
  const [camAviso, setCamAviso] = useState('')
  const [aplicando, setAplicando] = useState(false)
  const [sucio, setSucio] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [picker, setPicker] = useState<number | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [subiendo, setSubiendo] = useState<number | null>(null)
  const cargado = useRef(false)
  const entradaFoto = useRef<HTMLInputElement>(null)
  const indiceFoto = useRef(0)

  const cargarCamaras = async () => {
    try {
      const r = await fetch('/api/mesa/camaras', { cache: 'no-store' })
      const datos = await r.json()
      setCamaras(Array.isArray(datos.camaras) ? datos.camaras : [])
      setCamAviso(String(datos.aviso || ''))
    } catch {
      setCamAviso('No se pudo consultar OBS.')
    }
  }

  useEffect(() => {
    let vivo = true
    const leer = async () => {
      try {
        const r = await fetch('/api/mesa', { cache: 'no-store' })
        if (!r.ok) return
        const datos = await r.json()
        if (!vivo) return
        setFuente(String(datos.fuente || ''))
        setAvisoApi(String(datos.aviso || ''))
        if (cargado.current) return
        const conf = datos.config || {}
        setConfig({
          tema: conf.tema || 'Rotaciones y control de río',
          mascara: conf.mascara || 'circulo',
          statsModo: conf.statsModo === 'manual' ? 'manual' : 'auto',
          camPct: Number(conf.camPct) || 35,
          statsManual: statsManualVacios(conf.statsManual),
          analistas: (Array.isArray(conf.analistas) && conf.analistas.length
            ? conf.analistas.map((a: AnalistaMesa) => ({ nombre: a.nombre || '', rol: a.rol || '', foto: a.foto || '', camara: a.camara || '' }))
            : [{ nombre: '', rol: '', foto: '', camara: '' }]
          ).slice(0, 6),
        })
        cargado.current = true
      } catch { /* sin API */ }
    }
    void leer()
    void cargarCamaras()
    const t = window.setInterval(() => { void leer() }, 5000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [])

  const abrirPicker = async (indice: number) => {
    setPicker(picker === indice ? null : indice)
    setBusqueda('')
    if (directorio.length) return
    try {
      const r = await fetch('/api/jugadores', { cache: 'no-store' })
      const datos = await r.json()
      setDirectorio(Array.isArray(datos.jugadores) ? datos.jugadores : [])
    } catch { /* sin directorio */ }
  }

  const editarAnalista = (indice: number, cambio: Partial<AnalistaMesa>) => {
    setConfig((prev) => ({ ...prev, analistas: prev.analistas.map((a, i) => (i === indice ? { ...a, ...cambio } : a)) }))
    setSucio(true)
  }

  const editarStat = (indice: number, cambio: Partial<StatManualMesa>) => {
    setConfig((prev) => ({ ...prev, statsManual: prev.statsManual.map((f, i) => (i === indice ? { ...f, ...cambio } : f)) }))
    setSucio(true)
  }

  const agregarAnalista = () => {
    if (config.analistas.length >= 6) return
    setConfig((prev) => ({ ...prev, analistas: [...prev.analistas, { nombre: '', rol: '', foto: '', camara: '' }] }))
    setSucio(true)
  }

  const quitarAnalista = (indice: number) => {
    setConfig((prev) => ({ ...prev, analistas: prev.analistas.length > 1 ? prev.analistas.filter((_, i) => i !== indice) : prev.analistas }))
    setPicker(null)
    setSucio(true)
  }

  const elegirFoto = (indice: number) => {
    indiceFoto.current = indice
    entradaFoto.current?.click()
  }

  const subirFoto = async (archivo?: File) => {
    if (!archivo) return
    const indice = indiceFoto.current
    setSubiendo(indice)
    setAviso('')
    try {
      const data = await new Promise<string>((resolver, rechazar) => {
        const lector = new FileReader()
        lector.onload = () => resolver(String(lector.result))
        lector.onerror = () => rechazar(new Error('lectura'))
        lector.readAsDataURL(archivo)
      })
      const r = await fetch('/api/jugadores/foto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nick: config.analistas[indice]?.nombre || 'analista', imagen: data }),
      })
      const datos = await r.json()
      if (!datos.ok) throw new Error(datos.motivo || 'subida')
      editarAnalista(indice, { foto: datos.foto })
    } catch {
      setAviso('No se pudo subir la foto (PNG/JPG/WEBP/GIF, máx. 6 MB).')
    } finally {
      setSubiendo(null)
      if (entradaFoto.current) entradaFoto.current.value = ''
    }
  }

  const cuerpoMesa = () => ({
    tema: config.tema,
    mascara: config.mascara,
    statsModo: config.statsModo,
    camPct: config.camPct,
    statsManual: config.statsManual.slice(0, 4),
    analistas: config.analistas.slice(0, 6).map((a) => ({ nombre: a.nombre, rol: a.rol, foto: a.foto, camara: a.camara })),
  })

  const guardar = async () => {
    setGuardando(true)
    setAviso('')
    try {
      const r = await fetch('/api/mesa', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpoMesa()),
      })
      if (!r.ok) throw new Error()
      setSucio(false)
    } catch {
      setAviso('No se guardó la mesa.')
    } finally {
      setGuardando(false)
    }
  }

  /** Guarda y coloca en OBS las cámaras asignadas a cada analista. */
  const aplicarCamaras = async () => {
    setAplicando(true)
    setAviso('')
    try {
      await fetch('/api/mesa', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpoMesa()),
      })
      const r = await fetch('/api/mesa/camaras', { method: 'POST' })
      const datos = await r.json()
      if (!r.ok) throw new Error(datos.detail || '')
      setSucio(false)
      const avisos = [...(Array.isArray(datos.avisos) ? datos.avisos : []), ...(Array.isArray(datos.casters?.avisos) ? datos.casters.avisos : [])]
      const colocadas = (Array.isArray(datos.colocadas) ? datos.colocadas.length : 0) + (Array.isArray(datos.casters?.colocadas) ? datos.casters.colocadas.length : 0)
      setAviso(avisos.length
        ? `Avisos: ${[...new Set(avisos)].join(' · ')}`
        : (colocadas ? `Cámaras colocadas en mesa y casters: ${colocadas}.` : 'No hay cámaras asignadas todavía.'))
      void cargarCamaras()
      void refresh()
    } catch {
      setAviso('No se pudieron aplicar las cámaras en OBS.')
    } finally {
      setAplicando(false)
    }
  }

  /** Crea una fuente de cámara nueva en OBS (apagada hasta asignarla). */
  const crearCamara = async () => {
    setCamAviso('')
    try {
      const r = await fetch('/api/mesa/camaras/crear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: '' }),
      })
      const datos = await r.json()
      if (!r.ok) throw new Error(datos.detail || '')
      if (!datos.ok) {
        setCamAviso(datos.motivo || 'No se pudo crear la cámara.')
        return
      }
      setCamAviso(`Creada «${datos.nombre}» · elige el dispositivo en las propiedades de esa fuente en OBS.`)
      void cargarCamaras()
      void refresh()
    } catch {
      setCamAviso('No se pudo crear la cámara en OBS.')
    }
  }

  const etiquetasFuente: Record<string, string> = { 'en vivo': 'En vivo', previa: 'Previa', manual: 'Manual', demo: 'Demo' }
  const opcionesCamara = useMemo(() => {
    const conjunto = new Set<string>()
    camaras.forEach((c) => { if (c.nombre) conjunto.add(c.nombre) })
    config.analistas.forEach((a) => { if (a.camara) conjunto.add(a.camara) })
    return Array.from(conjunto).sort((a, b) => a.localeCompare(b))
  }, [camaras, config.analistas])
  const clave = busqueda.trim().toLowerCase()
  const filtrados = directorio
    .filter((j) => !clave || j.nick.toLowerCase().includes(clave) || j.nombre.toLowerCase().includes(clave) || j.alias.toLowerCase().includes(clave))
    .slice(0, 8)

  return (
    <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Users className="size-4" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Mesa de análisis</h2>
          <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Analistas · Lectura del juego</p>
        </div>
        <Tag tone={fuente ? 'pvw' : 'idle'}>{etiquetasFuente[fuente] || 'Sin datos'}</Tag>
      </div>

      <div className="mt-3 flex items-center gap-2.5 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-3 py-2.5">
        <Dot on={Boolean(fuente)} tone="prev" pulse={fuente === 'en vivo'} />
        <span className="min-w-0 flex-1 font-mono text-[10.5px] leading-snug text-[var(--ui-dim)] uppercase">
          {aviso || avisoApi || (fuente ? `Barras: ${etiquetasFuente[fuente] || fuente}` : 'Sin partida ni análisis todavía')}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <span className="font-mono text-[9px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Analistas</span>
        <span className="rounded bg-[var(--ui-idle-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ui-mute)]">{config.analistas.length}/6</span>
        <button type="button" disabled={config.analistas.length >= 6} onClick={agregarAnalista} className="ml-auto flex items-center gap-1 font-mono text-[10px] font-black tracking-widest text-[var(--ui-accent)] uppercase hover:opacity-70 disabled:opacity-40">
          <Plus className="size-3.5" />agregar
        </button>
      </div>

      <input ref={entradaFoto} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => void subirFoto(e.target.files?.[0])} />
      <datalist id="mesa-roles">{ROLES_MESA.map((rol) => <option key={rol} value={rol} />)}</datalist>

      <div className="mt-2 flex flex-col gap-2">
        {config.analistas.map((analista, i) => (
          <div key={i} className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-2">
            <div className="flex items-start gap-2">
              <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)]">
                {analista.foto ? (
                  <img src={analista.foto} alt="" className="size-full object-cover" />
                ) : (
                  <span className="font-mono text-[12px] font-black text-[var(--ui-mute)]">{(analista.nombre || '?').charAt(0).toUpperCase()}</span>
                )}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <input
                  value={analista.nombre}
                  onChange={(e) => editarAnalista(i, { nombre: e.target.value })}
                  placeholder={`Analista ${i + 1}`}
                  className="h-8 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 text-[12px] font-bold text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
                />
                <input
                  value={analista.rol}
                  list="mesa-roles"
                  onChange={(e) => editarAnalista(i, { rol: e.target.value })}
                  placeholder="Rol (Caster, Coach…)"
                  className="h-8 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 font-mono text-[10px] text-[var(--ui-dim)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
                />
                <select
                  value={analista.camara}
                  onChange={(e) => editarAnalista(i, { camara: e.target.value })}
                  title="Cámara de OBS para este analista (varios pueden compartir una)"
                  className={`h-8 rounded-md border bg-[var(--ui-input)] px-2 font-mono text-[10px] outline-none focus:border-[var(--ui-accent)] ${analista.camara ? 'border-[var(--ui-accent-soft-strong)] text-[var(--ui-accent)]' : 'border-[var(--ui-border-strong)] text-[var(--ui-dim)]'}`}
                >
                  <option value="">Sin cámara · foto</option>
                  {opcionesCamara.map((nombre) => (
                    <option key={nombre} value={nombre}>{nombre}</option>
                  ))}
                </select>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <div className="flex gap-1">
                  <button
                    type="button"
                    title="Elegir del directorio"
                    onClick={() => void abrirPicker(i)}
                    className={`flex size-8 items-center justify-center rounded-md border ${picker === i ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-dim)] hover:text-[var(--ui-text)]'}`}
                  >
                    <Search className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Subir foto"
                    disabled={subiendo === i}
                    onClick={() => elegirFoto(i)}
                    className="flex size-8 items-center justify-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-dim)] hover:text-[var(--ui-text)] disabled:opacity-40"
                  >
                    <Upload className="size-3.5" />
                  </button>
                </div>
                <div className="flex gap-1">
                  {analista.foto && (
                    <button type="button" title="Quitar foto" onClick={() => editarAnalista(i, { foto: '' })} className="flex size-8 items-center justify-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-dim)] hover:text-[var(--ui-text)]">
                      <X className="size-3.5" />
                    </button>
                  )}
                  {config.analistas.length > 1 && (
                    <button type="button" title="Quitar analista" onClick={() => quitarAnalista(i)} className="flex size-8 items-center justify-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-live-ink)] hover:opacity-80">
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
            {picker === i && (
              <div className="mt-2 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface)] p-2">
                <input
                  autoFocus
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar jugador…"
                  className="h-8 w-full rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 font-mono text-[11px] text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
                />
                <div className="mt-1.5 flex max-h-44 flex-col gap-1 overflow-y-auto">
                  {filtrados.length ? filtrados.map((ficha) => (
                    <button
                      key={ficha.id ?? ficha.nick}
                      type="button"
                      onClick={() => { editarAnalista(i, { nombre: ficha.nick || ficha.nombre, foto: ficha.foto || '' }); setPicker(null) }}
                      className="flex items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-[var(--ui-surface-3)]"
                    >
                      <span className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)]">
                        {ficha.foto ? <img src={ficha.foto} alt="" className="size-full object-cover" /> : <span className="font-mono text-[10px] font-black text-[var(--ui-mute)]">{(ficha.nick || '?').charAt(0).toUpperCase()}</span>}
                      </span>
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-[11.5px] font-black text-[var(--ui-text)] uppercase">{ficha.nick}</b>
                        <span className="block truncate font-mono text-[9px] text-[var(--ui-mute)]">{[ficha.nombre || ficha.alias, ficha.rol].filter(Boolean).join(' · ') || '—'}</span>
                      </span>
                    </button>
                  )) : (
                    <span className="px-1.5 py-1 font-mono text-[10px] text-[var(--ui-mute)]">Sin jugadores en el directorio.</span>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[9px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Cámaras en OBS</span>
          <span className="rounded bg-[var(--ui-idle-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ui-mute)]">{camaras.length}</span>
          <button type="button" disabled={!connected} onClick={() => void cargarCamaras()} className="ml-auto font-mono text-[9px] font-black tracking-widest text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)] disabled:opacity-40">
            actualizar
          </button>
          <button type="button" disabled={!connected} onClick={() => void crearCamara()} className="font-mono text-[9px] font-black tracking-widest text-[var(--ui-accent)] uppercase hover:opacity-70 disabled:opacity-40">
            crear cámara
          </button>
        </div>
        <p className="font-mono text-[9.5px] leading-relaxed text-[var(--ui-mute)]">
          Asigna una cámara a cada analista; los que compartan la misma salen juntos en un recuadro. El bloque de cámaras vive a la derecha de la escena. Con un solo analista con cámara, el recuadro se vuelve apaisado y centrado. La escena Casters muestra solo las cámaras a pantalla completa con los nombres debajo.
        </p>
        <label className="mt-1 flex items-center gap-3">
          <span className="w-24 shrink-0 font-mono text-[9px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Ancho cámaras</span>
          <input
            type="range"
            min={25}
            max={45}
            value={config.camPct}
            onChange={(e) => { setConfig((prev) => ({ ...prev, camPct: Number(e.target.value) })); setSucio(true) }}
            className="h-2 flex-1 cursor-pointer accent-[var(--ui-accent)]"
          />
          <span className="w-9 shrink-0 text-right font-mono text-[10px] text-[var(--ui-dim)]">{config.camPct}%</span>
        </label>
        {camAviso && <p className="font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{camAviso}</p>}
      </div>

      <div className="mt-3 flex flex-col gap-1.5">
        <span className="font-mono text-[9px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Tema del segmento</span>
        <input
          value={config.tema}
          onChange={(e) => { setConfig((prev) => ({ ...prev, tema: e.target.value })); setSucio(true) }}
          placeholder="Rotaciones y control de río"
          className="h-9 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 text-[12px] font-bold text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
        />
        <div className="flex flex-wrap gap-1.5">
          {MASCARAS_MESA.map((opcion) => (
            <button
              key={opcion.id}
              type="button"
              onClick={() => { setConfig((prev) => ({ ...prev, mascara: opcion.id })); setSucio(true) }}
              className={`rounded-md border px-2 py-1 font-mono text-[10px] font-black tracking-wide uppercase ${config.mascara === opcion.id ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-dim)] hover:text-[var(--ui-text)]'}`}
            >
              {opcion.etiqueta}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <span className="font-mono text-[9px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Barras</span>
        {(['auto', 'manual'] as const).map((opcion) => (
          <button
            key={opcion}
            type="button"
            onClick={() => { setConfig((prev) => ({ ...prev, statsModo: opcion })); setSucio(true) }}
            className={`rounded-md border px-2.5 py-1 font-mono text-[10px] font-black tracking-wide uppercase ${config.statsModo === opcion ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-mute)] hover:text-[var(--ui-text)]'}`}
          >
            {opcion === 'auto' ? 'Automáticas' : 'Manuales'}
          </button>
        ))}
      </div>

      {config.statsModo === 'manual' && (
        <div className="mt-2 flex flex-col gap-1.5">
          {config.statsManual.map((fila, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                value={fila.nombre}
                onChange={(e) => editarStat(i, { nombre: e.target.value })}
                placeholder={`Barra ${i + 1}`}
                className="h-8 min-w-0 flex-1 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 font-mono text-[10px] text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
              />
              <input type="range" min={0} max={100} value={fila.valor} onChange={(e) => editarStat(i, { valor: Number(e.target.value) })} className="w-20 cursor-pointer accent-[var(--ui-accent)]" />
              <span className="w-9 shrink-0 text-right font-mono text-[10px] text-[var(--ui-dim)]">{fila.valor}%</span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button
          disabled={guardando}
          onClick={() => void guardar()}
          className="h-10 rounded-md bg-[var(--ui-accent)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
        >
          {guardando ? 'Guardando…' : sucio ? 'Guardar mesa' : 'Guardada'}
        </Button>
        <Button
          disabled={!connected || busy}
          variant="outline"
          onClick={() => void (async () => {
            await command('/api/obs/mesa-scene')
            await command('/api/obs/casters-scene')
          })()}
          className="h-10 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]"
        >
          {sceneReady && castersReady ? 'Verificar escenas' : 'Crear escenas'}
        </Button>
      </div>
      <Button
        disabled={!connected || busy || aplicando}
        variant="outline"
        onClick={() => void aplicarCamaras()}
        className="mt-2 h-10 w-full rounded-md border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-accent)] uppercase hover:brightness-105 disabled:opacity-40"
      >
        {aplicando ? 'Aplicando cámaras…' : 'Aplicar cámaras · mesa + casters'}
      </Button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <a
          href="/scenes/mesa.html"
          target="_blank"
          rel="noreferrer"
          className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)] hover:text-[var(--ui-text)]"
        >
          Mesa <ExternalLink className="size-3.5" />
        </a>
        <a
          href="/scenes/casters.html"
          target="_blank"
          rel="noreferrer"
          className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)] hover:text-[var(--ui-text)]"
        >
          Casters <ExternalLink className="size-3.5" />
        </a>
        <a
          href="/scenes/mesa.html?demo=1"
          target="_blank"
          rel="noreferrer"
          className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)] hover:text-[var(--ui-text)]"
        >
          Demo mesa <ExternalLink className="size-3.5" />
        </a>
        <a
          href="/scenes/casters.html?demo=1"
          target="_blank"
          rel="noreferrer"
          className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)] hover:text-[var(--ui-text)]"
        >
          Demo casters <ExternalLink className="size-3.5" />
        </a>
      </div>
    </section>
  )
}

function AnalisisPesosCard() {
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

interface FichaJugador {
  id?: number
  nick: string
  alias: string
  nombre: string
  foto: string
  equipo?: string
  cuenta: string
  rol: string
  pais: string
}

interface VerificacionRiot {
  cargando?: boolean
  ok?: boolean
  encontrado?: boolean
  motivo?: string
  cuenta?: string
  nivel?: number | null
  rango?: string
  icono?: string
  regionNombre?: string
}

const JUGADOR_VACIO: FichaJugador = { nick: '', alias: '', nombre: '', foto: '', cuenta: '', rol: '', pais: '' }

const PAISES = ['', 'México', 'Argentina', 'Chile', 'Colombia', 'Perú', 'España', 'Estados Unidos', 'Brasil', 'Corea del Sur', 'China', 'Otro']

function JugadoresSection() {
  const [lista, setLista] = useState<FichaJugador[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [ficha, setFicha] = useState<FichaJugador>(JUGADOR_VACIO)
  const [estado, setEstado] = useState<'listo' | 'guardando' | 'guardado' | 'error'>('listo')
  const [aviso, setAviso] = useState('')
  const [verificaciones, setVerificaciones] = useState<Record<string, VerificacionRiot>>({})
  const [busquedaRiot, setBusquedaRiot] = useState('')
  const [buscandoRiot, setBuscandoRiot] = useState(false)
  const [resultadoRiot, setResultadoRiot] = useState<VerificacionRiot | null>(null)
  const [equipos, setEquipos] = useState<EquipoGuardado[]>([])
  const entradaFotoRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let vivo = true
    const cargarEquipos = async () => {
      try {
        const r = await fetch('/api/equipos', { cache: 'no-store' })
        if (!r.ok) return
        const datos = await r.json()
        if (vivo) setEquipos((Array.isArray(datos.equipos) ? datos.equipos : []).map((e: EquipoGuardado) => ({ ...e, roster: normalizarSlots(e.roster) })))
      } catch { /* sin equipos */ }
    }
    void cargarEquipos()
    const t = window.setInterval(() => { void cargarEquipos() }, 12000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [])

  const equiposDe = (jugador: FichaJugador): string[] =>
    equipos
      .filter((e) =>
        ROLES.some((rol) => e.roster.titulares[rol]?.id === jugador.id)
        || e.roster.suplentes.some((s) => s.id === jugador.id))
      .map((e) => e.nombre)
      .filter(Boolean)

  const cargar = async (q = '') => {
    try {
      const respuesta = await fetch(`/api/jugadores${q ? `?q=${encodeURIComponent(q)}` : ''}`, { cache: 'no-store' })
      if (!respuesta.ok) throw new Error()
      const datos = await respuesta.json()
      setLista(Array.isArray(datos.jugadores) ? datos.jugadores : [])
    } catch {
      setAviso('No se pudo leer el directorio.')
    }
  }

  useEffect(() => { void cargar() }, [])
  useEffect(() => {
    const t = window.setTimeout(() => { void cargar(busqueda) }, 300)
    return () => window.clearTimeout(t)
  }, [busqueda])

  const guardar = async () => {
    if (!ficha.nick.trim()) {
      setAviso('El nick es obligatorio.')
      return
    }
    setEstado('guardando')
    setAviso('')
    try {
      const respuesta = await fetch('/api/jugadores', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ficha),
      })
      const datos = await respuesta.json()
      if (!respuesta.ok || !datos.ok) throw new Error(datos?.motivo || '')
      setEstado('guardado')
      setFicha({ ...JUGADOR_VACIO, ...datos.jugador })
      await cargar(busqueda)
    } catch {
      setEstado('error')
      setAviso('No se pudo guardar la ficha.')
    }
  }

  const borrar = async (objetivo: FichaJugador) => {
    if (!objetivo.id || !window.confirm(`¿Borrar a ${objetivo.nick} del directorio? Las plantillas ya guardadas no cambian.`)) return
    await fetch(`/api/jugadores/${objetivo.id}`, { method: 'DELETE' })
    if (ficha.id === objetivo.id) setFicha(JUGADOR_VACIO)
    await cargar(busqueda)
  }

  const verificar = async (objetivo: FichaJugador) => {
    const clave = objetivo.nick
    if (!objetivo.cuenta?.trim()) {
      setAviso(`Añade la cuenta Riot de ${objetivo.nick} (formato Nick#TAG) en la ficha y guarda para poder verificarla.`)
      return
    }
    setAviso('')
    setVerificaciones((prev) => ({ ...prev, [clave]: { cargando: true } }))
    try {
      const respuesta = await fetch('/api/riot/verificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cuenta: objetivo.cuenta }),
      })
      const datos = await respuesta.json()
      setVerificaciones((prev) => ({ ...prev, [clave]: datos }))
    } catch {
      setVerificaciones((prev) => ({ ...prev, [clave]: { ok: false, motivo: 'No se pudo contactar con la API de Riot.' } }))
    }
  }

  const usarIcono = async (objetivo: FichaJugador, icono: string) => {
    try {
      const respuesta = await fetch('/api/jugadores', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...objetivo, foto: icono }),
      })
      const datos = await respuesta.json()
      if (!respuesta.ok || !datos.ok) throw new Error()
      if (ficha.id === objetivo.id) setFicha((prev) => ({ ...prev, foto: icono }))
      await cargar(busqueda)
    } catch {
      setAviso('No se pudo guardar el icono como foto.')
    }
  }

  const subirFoto = async (archivo: File | undefined) => {
    if (!archivo) return
    setAviso('')
    try {
      const data = await new Promise<string>((resolver, rechazar) => {
        const lector = new FileReader()
        lector.onload = () => resolver(String(lector.result))
        lector.onerror = () => rechazar(new Error('lectura'))
        lector.readAsDataURL(archivo)
      })
      const respuesta = await fetch('/api/jugadores/foto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nick: ficha.nick || archivo.name, imagen: data }),
      })
      const datos = await respuesta.json()
      if (!respuesta.ok || !datos.ok) throw new Error(datos?.motivo || '')
      setFicha((prev) => ({ ...prev, foto: datos.foto }))
      setAviso('Foto subida. Pulsa Guardar para asociarla al jugador.')
    } catch {
      setAviso('No se pudo subir la imagen: usa PNG, JPG, WEBP o GIF (máx. 6 MB).')
    }
  }

  const buscarRiot = async () => {
    if (!busquedaRiot.trim()) return
    setBuscandoRiot(true)
    setResultadoRiot(null)
    setAviso('')
    try {
      const r = await fetch('/api/riot/buscar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: busquedaRiot.trim() }),
      })
      setResultadoRiot(await r.json())
    } catch {
      setResultadoRiot({ ok: false, motivo: 'No se pudo contactar con la API local.' })
    } finally {
      setBuscandoRiot(false)
    }
  }

  const usarEnFicha = (r: VerificacionRiot) => {
    const cuenta = String(r.cuenta || '')
    const nickSugerido = cuenta.includes('#') ? cuenta.split('#')[0] : (busquedaRiot.trim() || ficha.nick)
    setFicha((prev) => ({ ...prev, nick: prev.nick || nickSugerido, cuenta: cuenta || prev.cuenta, foto: prev.foto || (r.icono || '') }))
    setAviso('Datos cargados en la ficha. Pulsa Guardar para asociarlos.')
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
      <div className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-accent)] uppercase">OBS FOX / Jugadores</div>
      <h1 className="mt-1.5 text-3xl font-black text-[var(--ui-text)]">Jugadores</h1>
      <p className="mt-1 max-w-2xl text-sm text-[var(--ui-dim)]">
        Directorio por nick: nombre real, apodo y foto. La sección Equipos autocompleta los nombres con estos nicks y la presentación
        de inicio usa la foto cuando existe.
      </p>

      <section className="mt-5 max-w-5xl rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Search className="size-4" /></div>
          <div className="flex-1">
            <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Verificador de Riot</h2>
            <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Comprueba si existe por nombre o Riot ID (Nick#TAG)</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            value={busquedaRiot}
            placeholder="Nombre o Nick#TAG"
            onChange={(e) => setBusquedaRiot(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void buscarRiot() }}
            className={`${CAMPO} max-w-[280px]`}
          />
          <Button
            disabled={buscandoRiot || !busquedaRiot.trim()}
            onClick={() => void buscarRiot()}
            className="h-10 rounded-md bg-[var(--ui-accent)] px-4 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
          >
            {buscandoRiot ? 'Buscando…' : 'Verificar'}
          </Button>
        </div>
        {resultadoRiot && (
          <div className="mt-3 flex flex-wrap items-center gap-2.5 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface)] px-2.5 py-2">
            {resultadoRiot.ok ? (
              <>
                {resultadoRiot.icono && <img src={resultadoRiot.icono} alt="" className="size-10 rounded-md border border-[var(--ui-border-strong)] object-cover" />}
                <span className="min-w-0 flex-1">
                  <b className="block truncate font-mono text-[12px] font-black text-[var(--ui-text)] uppercase">{resultadoRiot.cuenta}</b>
                  <span className="block truncate font-mono text-[10px] text-[var(--ui-dim)]">
                    {[resultadoRiot.nivel ? `Nivel ${resultadoRiot.nivel}` : '', resultadoRiot.rango || 'Sin rango en solitario', resultadoRiot.regionNombre || ''].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <Button
                  variant="outline"
                  onClick={() => usarEnFicha(resultadoRiot)}
                  className="h-9 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] px-3 font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:text-[var(--ui-accent)]"
                >
                  Usar en la ficha
                </Button>
              </>
            ) : (
              <span className="font-mono text-[10.5px] text-[#ff9b9b]">{resultadoRiot.motivo || 'No se encontró.'}</span>
            )}
          </div>
        )}
        <p className="mt-2 font-mono text-[9px] tracking-wide text-[var(--ui-mute)] uppercase">Necesita la clave de Riot configurada en la sección APIs.</p>
      </section>

      <div className="mt-5 grid max-w-5xl gap-4 lg:grid-cols-[380px_1fr]">
        {/* Ficha */}
        <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">{ficha.id ? `Editar · ${ficha.nick}` : 'Nuevo jugador'}</h2>
            {ficha.id && (
              <button type="button" onClick={() => setFicha(JUGADOR_VACIO)} className="font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase hover:text-[var(--ui-text)]">
                nuevo
              </button>
            )}
          </div>
          <label className="mt-3 block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Nick</label>
          <input
            className={`mt-1.5 ${CAMPO}`}
            value={ficha.nick}
            maxLength={20}
            placeholder="Faker"
            onChange={(e) => setFicha({ ...ficha, nick: e.target.value })}
          />
          <label className="mt-3 block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Nombre real</label>
          <input
            className={`mt-1.5 ${CAMPO}`}
            value={ficha.nombre}
            maxLength={40}
            placeholder="Lee Sang-hyeok"
            onChange={(e) => setFicha({ ...ficha, nombre: e.target.value })}
          />
          <label className="mt-3 block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Apodo o alias (opcional)</label>
          <input
            className={`mt-1.5 ${CAMPO}`}
            value={ficha.alias}
            maxLength={30}
            placeholder="El Demonio"
            onChange={(e) => setFicha({ ...ficha, alias: e.target.value })}
          />
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Rol principal</label>
              <select
                className={`mt-1.5 ${CAMPO}`}
                value={ficha.rol}
                onChange={(e) => setFicha({ ...ficha, rol: e.target.value })}
              >
                <option value="">—</option>
                {ROLES.map((rol) => <option key={rol} value={rol}>{ETIQUETA_ROL[rol]}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">País</label>
              <select
                className={`mt-1.5 ${CAMPO}`}
                value={ficha.pais}
                onChange={(e) => setFicha({ ...ficha, pais: e.target.value })}
              >
                {PAISES.map((pais) => <option key={pais || 'vacio'} value={pais}>{pais || '—'}</option>)}
              </select>
            </div>
          </div>
          <label className="mt-3 block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Cuenta Riot (Nick#TAG)</label>
          <input
            className={`mt-1.5 font-mono ${CAMPO}`}
            value={ficha.cuenta}
            maxLength={40}
            placeholder="Faker#KR1"
            onChange={(e) => setFicha({ ...ficha, cuenta: e.target.value })}
          />
          <p className="mt-1.5 font-mono text-[9px] tracking-wide text-[var(--ui-mute)] uppercase">
            Con ella, la lupa del directorio verifica nivel, icono y rango contra la API de Riot.
          </p>
          <label className="mt-3 block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Foto</label>
          <div className="mt-1.5 flex items-center gap-2.5">
            <input
              className={`${CAMPO} min-w-[140px] flex-1 text-[12px]`}
              value={ficha.foto}
              placeholder="/jugadores-fotos/archivo.png"
              onChange={(e) => setFicha({ ...ficha, foto: e.target.value })}
            />
            <input
              ref={(el) => { entradaFotoRef.current = el }}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => { void subirFoto(e.target.files?.[0]); e.target.value = '' }}
            />
            <button
              type="button"
              onClick={() => entradaFotoRef.current?.click()}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] px-3 font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)]"
            >
              <Upload className="size-3.5" /> Subir
            </button>
            <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
              {ficha.foto ? <img src={ficha.foto} alt="" className="size-full object-cover" /> : <span className="font-mono text-[10px] text-[var(--ui-mute)]">—</span>}
            </span>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Button
              disabled={estado === 'guardando' || !ficha.nick.trim()}
              onClick={() => void guardar()}
              className="h-11 rounded-md bg-[var(--ui-accent)] px-6 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
            >
              Guardar
            </Button>
            <span className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">
              {estado === 'guardando' && 'Guardando…'}
              {estado === 'guardado' && 'Guardado ✓'}
              {estado === 'error' && 'No se pudo guardar'}
              {estado === 'listo' && (ficha.id ? 'Editando ficha' : 'Se crea por nick')}
            </span>
          </div>
          {aviso && <p className="mt-2 rounded-md bg-[var(--ui-idle-bg)] px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{aviso}</p>}
        </div>

        {/* Directorio */}
        <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-4">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Directorio</h2>
            <span className="rounded bg-[var(--ui-idle-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ui-mute)]">{lista.length}</span>
            <input
              className={`ml-auto h-9 max-w-[220px] ${CAMPO}`}
              value={busqueda}
              placeholder="Buscar nick, nombre o alias"
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <div className="mt-3 flex max-h-[520px] flex-col gap-2 overflow-y-auto">
            {lista.length === 0 && (
              <p className="rounded-md border border-dashed border-[var(--ui-border-strong)] px-3 py-6 text-center text-[12px] text-[var(--ui-mute)]">
                Sin jugadores todavía. Crea el primero con el formulario.
              </p>
            )}
            {lista.map((jugador) => {
              const ver = verificaciones[jugador.nick]
              return (
                <div key={jugador.id ?? jugador.nick} className={`rounded-lg border px-3 py-2 ${ficha.id === jugador.id ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface)]'}`}>
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
                      {jugador.foto ? (
                        <img src={jugador.foto} alt="" className="size-full object-cover" />
                      ) : (
                        <span className="font-mono text-[13px] font-black text-[var(--ui-mute)]">{(jugador.nick || '?').charAt(0).toUpperCase()}</span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-[14px] font-black text-[var(--ui-text)] uppercase">{jugador.nick}</b>
                      <span className="block truncate font-mono text-[10.5px] text-[var(--ui-dim)]">
                        {[jugador.nombre, jugador.alias && `«${jugador.alias}»`, jugador.cuenta].filter(Boolean).join(' · ') || '—'}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        {jugador.rol && <span className="rounded bg-[var(--ui-accent-soft)] px-1.5 py-0.5 font-mono text-[9px] font-black tracking-wide text-[var(--ui-accent)] uppercase">{ETIQUETA_ROL[jugador.rol] || jugador.rol}</span>}
                        {jugador.pais && <span className="rounded bg-[var(--ui-idle-bg)] px-1.5 py-0.5 font-mono text-[9px] tracking-wide text-[var(--ui-dim)] uppercase">{jugador.pais}</span>}
                        {equiposDe(jugador).map((nombre) => (
                          <span key={nombre} className="rounded bg-[var(--ui-idle-bg)] px-1.5 py-0.5 font-mono text-[9px] tracking-wide text-[var(--ui-mute)] uppercase">{nombre}</span>
                        ))}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={ver?.cargando}
                      onClick={() => void verificar(jugador)}
                      title={jugador.cuenta ? `Verificar ${jugador.cuenta} en la API de Riot` : 'Añade la cuenta Riot (Nick#TAG) en la ficha'}
                      className={`grid size-8 shrink-0 place-items-center rounded-md border bg-[var(--ui-surface-3)] ${jugador.cuenta ? 'border-[var(--ui-border-strong)] text-[var(--ui-dim)] hover:text-[var(--ui-accent)]' : 'border-[var(--ui-border)] text-[var(--ui-mute)] opacity-50'} disabled:opacity-40`}
                    >
                      <Search className={`size-4 ${ver?.cargando ? 'animate-pulse' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => { setFicha({ id: jugador.id, nick: jugador.nick, alias: jugador.alias, nombre: jugador.nombre, foto: jugador.foto, cuenta: jugador.cuenta || '', rol: jugador.rol || '', pais: jugador.pais || '' }); setAviso('') }}
                      className="shrink-0 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] px-2.5 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)]"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => void borrar(jugador)}
                      className="shrink-0 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] px-2 py-1 text-[var(--ui-mute)] hover:text-[#ff8b8b]"
                      title="Borrar del directorio"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>

                  {/* Resultado de la lupa: verificación contra la API de Riot */}
                  {ver && !ver.cargando && (
                    <div className="mt-2 flex flex-wrap items-center gap-2.5 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2.5 py-2">
                      {ver.ok ? (
                        <>
                          {ver.icono && <img src={ver.icono} alt="" className="size-9 rounded-md border border-[var(--ui-border-strong)] object-cover" />}
                          <span className="min-w-0 flex-1">
                            <b className="block truncate font-mono text-[11px] font-black text-[var(--ui-text)] uppercase">{ver.cuenta}</b>
                            <span className="block truncate font-mono text-[10px] text-[var(--ui-dim)]">
                              {[
                                ver.nivel ? `Nivel ${ver.nivel}` : '',
                                ver.rango || 'Sin rango en solitario',
                                ver.regionNombre || '',
                              ].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                          {ver.icono && (
                            <button
                              type="button"
                              onClick={() => void usarIcono(jugador, ver.icono as string)}
                              className="shrink-0 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] px-2.5 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-dim)] uppercase hover:text-[var(--ui-accent)]"
                            >
                              usar icono como foto
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="font-mono text-[10.5px] text-[#ff9b9b]">{ver.motivo || 'No se pudo verificar.'}</span>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ────────────────────────────── APIs ────────────────────────────── */

interface RiotConfig {
  tieneClave: boolean
  tipo: string
  pista: string
  region: string
  regionNombre: string
  plataformas: { id: string; nombre: string }[]
  archivo: string
}

function ApisSection() {
  const [config, setConfig] = useState<RiotConfig | null>(null)
  const [clave, setClave] = useState('')
  const [region, setRegion] = useState('la1')
  const [estado, setEstado] = useState<'listo' | 'guardando' | 'guardado' | 'error'>('listo')
  const [prueba, setPrueba] = useState('')
  const [probando, setProbando] = useState(false)

  const cargar = async () => {
    try {
      const respuesta = await fetch('/api/riot/config', { cache: 'no-store' })
      if (!respuesta.ok) return
      const datos: RiotConfig = await respuesta.json()
      setConfig(datos)
      setRegion(datos.region)
    } catch {
      /* sin backend se conserva lo que había */
    }
  }
  useEffect(() => { void cargar() }, [])

  const guardar = async () => {
    setEstado('guardando')
    try {
      const respuesta = await fetch('/api/riot/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: clave.trim() ? clave.trim() : undefined, region }),
      })
      const datos = await respuesta.json()
      if (!respuesta.ok || !datos.ok) throw new Error()
      setConfig(datos)
      setClave('')
      setEstado('guardado')
    } catch {
      setEstado('error')
    }
  }

  const olvidar = async () => {
    if (!window.confirm('¿Borrar la clave de Riot guardada?')) return
    await fetch('/api/riot/config', { method: 'DELETE' })
    setPrueba('')
    await cargar()
  }

  const probar = async () => {
    setProbando(true)
    setPrueba('')
    try {
      const respuesta = await fetch('/api/riot/probar', { method: 'POST' })
      const datos = await respuesta.json()
      setPrueba(datos.ok
        ? `Clave válida · ${datos.region?.toUpperCase() || ''} responde${datos.incidentes ? ` · ${datos.incidentes} incidente(s)` : ''}.`
        : datos.motivo || 'La clave no respondió.')
    } catch {
      setPrueba('No se pudo contactar con la API de Riot.')
    } finally {
      setProbando(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
      <div className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-accent)] uppercase">OBS FOX / APIs</div>
      <h1 className="mt-1.5 text-3xl font-black text-[var(--ui-text)]">Clave de Riot</h1>
      <p className="mt-1 max-w-2xl text-sm text-[var(--ui-dim)]">
        Sirve la misma clave de prueba (RGAPI-…) o de producción: con ella se verifican las cuentas registradas en
        <b> Jugadores</b> (nivel, icono y rango) usando las APIs oficiales.
      </p>

      <div className="mt-5 max-w-2xl rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-4">
        <div className="flex items-center gap-2.5">
          <Plug className="size-4 text-[var(--ui-accent)]" />
          <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Credencial</h2>
          {config?.tieneClave ? (
            <span className="ml-auto rounded border border-[var(--ui-prev-bd)] bg-[var(--ui-prev-bg)] px-2 py-0.5 font-mono text-[10px] font-black tracking-wider text-[var(--ui-prev-ink)] uppercase">
              {config.tipo === 'prueba' ? 'de prueba' : 'de producción'} · {config.pista}
            </span>
          ) : (
            <span className="ml-auto rounded border border-[var(--ui-border-strong)] px-2 py-0.5 font-mono text-[10px] font-black tracking-wider text-[var(--ui-mute)] uppercase">sin clave</span>
          )}
        </div>

        <label className="mt-3 block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">API key</label>
        <input
          type="password"
          autoComplete="off"
          className={`mt-1.5 font-mono ${CAMPO}`}
          value={clave}
          placeholder={config?.tieneClave ? 'Escribe una nueva para reemplazarla…' : 'RGAPI-… (también acepta de producción)'}
          onChange={(e) => setClave(e.target.value)}
        />

        <label className="mt-3 block font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Región</label>
        <select
          className={`mt-1.5 ${CAMPO}`}
          value={region}
          onChange={(e) => setRegion(e.target.value)}
        >
          {(config?.plataformas || [{ id: 'la1', nombre: 'LATAM Norte' }]).map((p) => (
            <option key={p.id} value={p.id}>{p.nombre} · {p.id.toUpperCase()}</option>
          ))}
        </select>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            disabled={estado === 'guardando' || (!clave.trim() && region === config?.region)}
            onClick={() => void guardar()}
            className="h-11 rounded-md bg-[var(--ui-accent)] px-6 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
          >
            Guardar
          </Button>
          <button
            type="button"
            disabled={!config?.tieneClave || probando}
            onClick={() => void probar()}
            className="flex h-11 items-center gap-2 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] px-4 font-mono text-[11px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)] disabled:opacity-40"
          >
            <RefreshCw className={`size-4 ${probando ? 'animate-spin' : ''}`} /> Probar clave
          </button>
          {config?.tieneClave && (
            <button
              type="button"
              onClick={() => void olvidar()}
              className="font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase hover:text-[#ff8b8b]"
            >
              olvidar clave
            </button>
          )}
          <span className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">
            {estado === 'guardando' && 'Guardando…'}
            {estado === 'guardado' && 'Guardado ✓'}
            {estado === 'error' && 'No se pudo guardar'}
          </span>
        </div>

        {prueba && <p className="mt-2 rounded-md bg-[var(--ui-idle-bg)] px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{prueba}</p>}

        <p className="mt-3 font-mono text-[10px] leading-relaxed text-[var(--ui-mute)] uppercase">
          Se guarda en <b>{config?.archivo || '.env'}</b> y sobrevive reinicios. La clave nunca se muestra completa; solo sus últimos 4 caracteres.
          En <b>Jugadores</b>, la <b>lupa</b> de cada ficha comprueba su cuenta Riot.
        </p>
      </div>
    </div>
  )
}

/* ────────────────────────────── Configuración ────────────────────────────── */

/* Cinta inferior de todas las escenas: redes, hashtag, patrocinador, stage… */
function CintaCard() {
  const [config, setConfig] = useState<Record<string, unknown> | null>(null)
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'guardando' | 'guardado' | 'error'>('cargando')

  useEffect(() => {
    let vivo = true
    fetch('/api/hud', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((datos) => {
        if (!vivo || !datos) return
        setConfig(datos)
        setTexto((Array.isArray(datos.cinta) ? datos.cinta : []).join('\n'))
        setEstado('listo')
      })
      .catch(() => { if (vivo) setEstado('error') })
    return () => { vivo = false }
  }, [])

  const frases = texto.split('\n').map((t) => t.trim()).filter(Boolean).slice(0, 12)

  const guardar = async () => {
    if (!config) return
    setEstado('guardando')
    try {
      const respuesta = await fetch('/api/hud', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...config, cinta: frases }),
      })
      if (!respuesta.ok) throw new Error()
      setConfig({ ...config, cinta: frases })
      setEstado('guardado')
    } catch {
      setEstado('error')
    }
  }

  return (
    <section className="mt-4 max-w-3xl rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Radio className="size-4" /></div>
        <div className="flex-1">
          <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Footer de las escenas</h2>
          <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Cinta inferior · {frases.length} frases</p>
        </div>
      </div>

      <p className="mt-3 text-[12px] leading-relaxed text-[var(--ui-dim)]">
        Una frase por línea. Se repite en bucle en la cinta inferior de <b className="text-[var(--ui-text)]">todas las escenas</b>: redes, hashtag del torneo, patrocinador, stage, ticker corto… Si lo dejas vacío, cada escena usa su texto propio.
      </p>

      <textarea
        className="mt-2.5 h-28 w-full resize-y rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-3 py-2 text-sm text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder={'@anahuac.esports\n#AnahuacEsports\nPatrocinador\nStage League of Legends'}
        spellCheck={false}
      />

      <div className="mt-2 flex items-center gap-2 overflow-hidden rounded-md bg-[var(--ui-accent)] px-3 py-2">
        <span className="truncate font-mono text-[10px] font-black tracking-[0.2em] text-[var(--ui-accent-ink)] uppercase">
          {frases.length ? frases.join('  —  ') : 'sin frases personalizadas'}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Button
          disabled={estado === 'guardando' || !config}
          onClick={() => void guardar()}
          className="h-10 rounded-md bg-[var(--ui-accent)] px-4 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
        >
          Guardar cinta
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

function ConfiguracionSection() {
  const { obs, busy, command } = useObsStore()
  const connected = Boolean(obs?.connected)
  const baseReady = (obs?.base_scenes ?? []).filter((s) => obs?.scenes.includes(s)).length
  const baseTotal = obs?.base_scenes.length ?? 0
  const programScene = obs?.program_scene || ''

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
      <div className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-accent)] uppercase">OBS FOX / Configuración</div>
      <h1 className="mt-1.5 text-3xl font-black text-[var(--ui-text)]">Configuración</h1>
      <p className="mt-1 max-w-2xl text-sm text-[var(--ui-dim)]">
        Set de escenas del evento y puesta a punto del motor de video.
      </p>

      <section className="mt-5 max-w-3xl rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Monitor className="size-4" /></div>
          <div className="flex-1">
            <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Set del evento</h2>
            <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">{baseReady}/{baseTotal} listas</p>
          </div>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded bg-[var(--ui-idle-bg)]">
          <div className="h-full rounded bg-[var(--ui-accent)] transition-all" style={{ width: `${baseTotal ? (baseReady / baseTotal) * 100 : 0}%` }} />
        </div>
        <ul className="mt-2.5 space-y-1">
          {(obs?.base_scenes ?? []).map((scene) => {
            const ready = Boolean(obs?.scenes.includes(scene))
            const live = scene === programScene
            return (
              <li key={scene} className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[12px] ${live ? 'bg-[var(--ui-live-bg)] text-[var(--ui-text)]' : 'bg-[var(--ui-idle-bg)] text-[var(--ui-dim)]'}`}>
                <Dot on={ready} tone={live ? 'live' : 'prev'} pulse={live} />
                <span className="min-w-0 flex-1 truncate font-bold">{shortName(scene)}</span>
                <span className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">{live ? 'aire' : ready ? 'ok' : '—'}</span>
              </li>
            )
          })}
        </ul>
        <Button disabled={!connected || busy} onClick={() => void command('/api/obs/base-scenes')} className="mt-3 h-11 w-full rounded-md bg-[var(--ui-accent)] font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110">
          <Plus className="size-4" />Generar set
        </Button>
        <p className="mt-3 font-mono text-[10px] leading-relaxed text-[var(--ui-mute)] uppercase">
          Crea o actualiza las escenas base en OBS con la versión más reciente de los overlays; la captura de juego se respeta.
        </p>
      </section>

      <CintaCard />
      <PatrociniosEditor />
      <AnalisisPesosCard />
    </div>
  )
}

/* ────────────────────────────── App ────────────────────────────── */

function App() {
  const [section, setSection] = useState<Section>('general')
  const { setApi, setWebsocket } = useConnectionStore()
  const { obs, refresh } = useObsStore()

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/health', { signal: controller.signal })
      .then((response) => setApi(response.ok ? 'online' : 'offline'))
      .catch(() => { if (!controller.signal.aborted) setApi('offline') })

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(`${protocol}//${window.location.host}/ws`)
    socket.onopen = () => setWebsocket('online')
    socket.onclose = () => setWebsocket('offline')
    socket.onerror = () => setWebsocket('offline')
    void refresh()
    const stateTimer = window.setInterval(() => { void refresh() }, 2500)
    return () => {
      controller.abort()
      socket.close()
      window.clearInterval(stateTimer)
    }
  }, [refresh, setApi, setWebsocket])

  if (window.location.pathname === '/overlay') return <main aria-label="Overlay de OBS" />

  return (
    <div className="ui-app-bg flex min-h-screen flex-col text-[var(--ui-text)] lg:h-screen lg:min-h-0 lg:overflow-hidden">
      <Header obs={obs} />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <Rail section={section} onSelect={setSection} obs={obs} />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {section === 'general' ? (
            <Console onSeccion={setSection} />
          ) : section === 'equipos' ? (
            <EquiposSection />
          ) : section === 'enfrentamiento' ? (
            <EnfrentamientoSection />
          ) : section === 'jugadores' ? (
            <JugadoresSection />
          ) : section === 'apis' ? (
            <ApisSection />
          ) : section === 'torneo' ? (
            <TorneoSection />
          ) : section === 'config' ? (
            <ConfiguracionSection />
          ) : (
            <FutureSection section={section} />
          )}
        </main>
      </div>
    </div>
  )
}

export default App
