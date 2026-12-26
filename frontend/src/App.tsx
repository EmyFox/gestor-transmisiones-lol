import { Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  Cable,
  Camera,
  Check,
  ClipboardCheck,
  Contact,
  Copy,
  ExternalLink,
  Gamepad2,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  ListVideo,
  type LucideIcon,
  Monitor,
  Moon,
  Plug,
  Plus,
  Radio,
  RefreshCw,
  Settings2,
  Swords,
  Sun,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { Cabina, EscenasPanel, LiveRecovery } from '@/components/Cabina'
import { ReplayTable } from '@/features/replay/ReplayTable'
import { CameraCard } from '@/features/camera/CameraCard'
import { SerieCard } from '@/features/series/SerieCard'
import { JugadoresSection } from '@/features/jugadores/JugadoresSection'
import { EquiposSection } from '@/features/equipos/EquiposSection'
import { TorneoSection } from '@/features/tournament/TorneoSection'
import { EnfrentamientoSection } from '@/features/matchup/EnfrentamientoSection'
import { EscaletaSection } from '@/features/escaleta/EscaletaSection'
import { PreflightSection } from '@/features/preflight/PreflightSection'
import { HudJuegoCard, PanelGameplayCard } from '@/features/setup/gameplay'
import { ConfiguracionSection } from '@/features/setup/ConfiguracionSection'
import { ControlEscena } from '@/features/scene-context/ControlEscena'
import { useEnsayo } from '@/store/ensayo'
import { type EquipoHud } from '@/features/equipos/model'
import { CAMPO, shortName } from '@/lib/ui'
import { Button } from '@/components/ui/button'
import { Dot } from '@/components/ui/dot'
import { Tag } from '@/components/ui/tag'
import { ConfirmProvider } from '@/components/ui/confirm-provider'
import { useConfirm } from '@/components/ui/confirm-context'
import { useConnectionStore } from '@/store/connection'
import { useObsStore, type ObsState } from '@/store/obs'
import { sceneContext } from '@/lib/scene-context'
import { useRedEstado, type RedEstado, type TipoRed } from '@/lib/red'
import { pathForSection, sectionFromPath, type Section } from '@/lib/routes'

const navigation = [
  { id: 'general', label: 'Cabina', short: 'CAB', icon: LayoutDashboard, grupo: 'Operación' },
  { id: 'escaleta', label: 'Escaleta', short: 'ESC', icon: ListChecks, grupo: 'Operación' },
  { id: 'preflight', label: 'Comprobación previa', short: 'CHK', icon: ClipboardCheck, grupo: 'Operación' },
  { id: 'equipos', label: 'Equipos', short: 'EQP', icon: Users, grupo: 'Preparación' },
  { id: 'enfrentamiento', label: 'Enfrentamiento', short: 'ENF', icon: Swords, grupo: 'Preparación' },
  { id: 'jugadores', label: 'Jugadores', short: 'JUG', icon: Contact, grupo: 'Preparación' },
  { id: 'pantallas', label: 'Escenas y paneles', short: 'PNT', icon: Monitor, grupo: 'Preparación' },
  { id: 'torneo', label: 'Torneo', short: 'TOR', icon: Trophy, grupo: 'Preparación' },
  { id: 'apis', label: 'Conexiones', short: 'CON', icon: Plug, grupo: 'Sistema' },
  { id: 'config', label: 'Configuración', short: 'CFG', icon: Settings2, grupo: 'Sistema' },
] as const

/* ─────────────────── Pantallas: paneles operativos por URL ─────────────────── */

interface PanelCatalogo {
  slug: string
  titulo: string
  descripcion: string
  width: number
  height: number
  icon: LucideIcon
  acento: string
}

// Debe coincidir con PANELES en backend/app/obs.py (slug, título y tamaños).
// El icono y el acento son solo de la interfaz: le dan identidad a cada panel.
const PANELES_CATALOGO: PanelCatalogo[] = [
  { slug: 'escenas', titulo: 'Escenas', descripcion: 'Rundown y selector de previa con atajos 1-9 y 0.', width: 380, height: 720, icon: ListVideo, acento: '#ff7029' },
  { slug: 'eventos', titulo: 'Eventos / Kills', descripcion: 'Repeticiones, épica, filtros y vuelta al directo.', width: 460, height: 720, icon: Swords, acento: '#ef4444' },
  { slug: 'camara', titulo: 'Cámara', descripcion: 'Jugador en cámara automático o manual.', width: 380, height: 480, icon: Camera, acento: '#38bdf8' },
  { slug: 'serie', titulo: 'Serie', descripcion: 'Marcador al mejor de N, ganador y reinicio.', width: 560, height: 340, icon: Trophy, acento: '#f59e0b' },
  { slug: 'contexto', titulo: 'Control de escena', descripcion: 'Controles según la escena real (previa o programa).', width: 560, height: 780, icon: Settings2, acento: '#a78bfa' },
  { slug: 'enfrentamiento', titulo: 'Enfrentamiento', descripcion: 'Equipos, serie y ronda del match actual.', width: 680, height: 210, icon: Users, acento: '#34d399' },
  { slug: 'recuperacion', titulo: 'Directo / cámara', descripcion: 'Volver al directo y restaurar la cámara.', width: 560, height: 180, icon: LifeBuoy, acento: '#f43f5e' },
  { slug: 'gameplay', titulo: 'HUD del juego', descripcion: 'Interfaz de LoL y densidad de los paneles del HUD.', width: 470, height: 640, icon: Gamepad2, acento: '#2dd4bf' },
]

const panelUrl = (slug: string) => `${window.location.origin}/paneles/${slug}`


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

const RED_TONO = {
  ok: 'border-[var(--ui-prev-bd)] bg-[var(--ui-prev-bg)] text-[var(--ui-prev-ink)]',
  alerta: 'border-[var(--ui-warn-bd)] bg-[var(--ui-warn-bg)] text-[var(--ui-warn-ink)]',
  neutro: 'border-[var(--ui-idle-bd)] bg-[var(--ui-idle-bg)] text-[var(--ui-idle-ink)]',
} as const

const TIPO_RED: Record<TipoRed, string> = { ethernet: 'Ethernet', wifi: 'Wi-Fi', vpn: 'VPN', otra: 'Otra' }

const redLenta = (estado: RedEstado | null) => Boolean(estado?.internet && (estado.latencia_ms ?? 0) > 350)

function describirRed(estado: RedEstado | null, fallo: boolean) {
  if (fallo) return 'sin datos de red'
  if (!estado) return 'comprobando red'
  if (!estado.internet) return 'sin salida a internet'
  const via = estado.interfaz ? ` por ${estado.interfaz.nombre}` : ''
  return `internet disponible${via}, ${estado.latencia_ms ?? 0} ms`
}

function RedChip({
  estado,
  fallo,
  abierto,
  onClick,
  botonRef,
}: {
  estado: RedEstado | null
  fallo: boolean
  abierto: boolean
  onClick: () => void
  botonRef: React.RefObject<HTMLButtonElement | null>
}) {
  const internet = estado?.internet
  const tono = fallo || internet === false ? 'alerta' : internet ? (redLenta(estado) ? 'alerta' : 'ok') : 'neutro'
  const Icono = fallo || internet === false ? WifiOff : estado?.interfaz?.tipo === 'ethernet' ? Cable : Wifi
  const etiqueta = fallo || internet === false ? 'SIN RED' : redLenta(estado) ? 'RED LENTA' : 'RED'
  return (
    <button
      ref={botonRef}
      type="button"
      onClick={onClick}
      aria-expanded={abierto}
      aria-controls="red-detalle"
      aria-label={`Red: ${describirRed(estado, fallo)}. Ver detalle`}
      title={describirRed(estado, fallo)}
      className={`inline-flex h-[22px] items-center gap-1.5 rounded border px-1.5 font-mono text-[10px] font-black tracking-widest uppercase transition-colors hover:brightness-110 sm:px-2 ${RED_TONO[tono]}`}
    >
      <Icono className="size-3" strokeWidth={2.6} aria-hidden="true" />
      <span className="hidden sm:inline">{etiqueta}</span>
    </button>
  )
}

function RedDetalle({
  estado,
  fallo,
  consultando,
  onComprobar,
  onCerrar,
  panelRef,
}: {
  estado: RedEstado | null
  fallo: boolean
  consultando: boolean
  onComprobar: () => void
  onCerrar: () => void
  panelRef: React.RefObject<HTMLDivElement | null>
}) {
  const disponible = Boolean(estado?.internet) && !fallo
  const alerta = fallo || estado?.internet === false
  const comprobado = estado ? new Date(estado.comprobado) : null
  const hora = comprobado && !Number.isNaN(comprobado.getTime()) ? comprobado.toLocaleTimeString('es-MX', { hour12: false }) : '—'
  const detalle = fallo
    ? 'El backend no respondió. Revisa que el panel siga conectado.'
    : !estado
      ? 'Consultando la salida del equipo…'
      : estado.internet
        ? 'El equipo alcanza destinos públicos.'
        : 'Hay red local, pero no se alcanza ningún destino público.'
  const filas = estado
    ? [
        { etiqueta: 'Interfaz', valor: estado.interfaz ? `${estado.interfaz.nombre} · ${TIPO_RED[estado.interfaz.tipo]}` : 'Sin identificar' },
        { etiqueta: 'IP local', valor: estado.ip_local ?? '—' },
        ...(estado.interfaz?.velocidad_mbps ? [{ etiqueta: 'Enlace', valor: `${estado.interfaz.velocidad_mbps} Mb/s` }] : []),
        { etiqueta: 'Comprobado', valor: hora },
      ]
    : []
  return (
    <div
      ref={panelRef}
      id="red-detalle"
      role="dialog"
      aria-label="Estado de la red"
      className="absolute top-[calc(100%+6px)] right-2 z-50 w-[min(20rem,calc(100vw-1rem))] rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] p-3 shadow-2xl"
    >
      <div className="flex items-center gap-2">
        <span className={`size-2 shrink-0 rounded-full ${alerta ? 'bg-[var(--ui-warn-ink)]' : disponible ? 'bg-[var(--ui-prev-solid)]' : 'bg-[var(--ui-mute)]'}`} />
        <b className="flex-1 text-[12px] font-black tracking-wide text-[var(--ui-text)] uppercase">Red del equipo</b>
        <button type="button" onClick={onCerrar} aria-label="Cerrar estado de red" className="grid size-6 place-items-center rounded text-[var(--ui-mute)] hover:bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)]">
          <X className="size-3.5" />
        </button>
      </div>

      <p className="mt-2 text-[13px] font-bold text-[var(--ui-text)]">
        {fallo ? 'Sin datos de red' : !estado ? 'Comprobando…' : estado.internet ? 'Internet disponible' : 'Sin salida a Internet'}
        {estado?.internet && estado.latencia_ms !== null && <span className="ml-1.5 font-mono text-[11px] text-[var(--ui-mute)]">{estado.latencia_ms} ms</span>}
      </p>
      <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ui-dim)]">{detalle}</p>

      {filas.length > 0 && (
        <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 border-t border-[var(--ui-border)] pt-2.5 text-[11px]">
          {filas.map((fila) => (
            <div key={fila.etiqueta} className="contents">
              <dt className="font-mono tracking-wider text-[var(--ui-mute)] uppercase">{fila.etiqueta}</dt>
              <dd className="truncate text-right font-semibold text-[var(--ui-text)]" title={fila.valor}>{fila.valor}</dd>
            </div>
          ))}
        </dl>
      )}

      <button
        type="button"
        onClick={onComprobar}
        disabled={consultando}
        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] px-2 py-1.5 text-[11px] font-bold text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)] disabled:opacity-60"
      >
        <RefreshCw className={`size-3 ${consultando ? 'animate-spin' : ''}`} />
        Comprobar ahora
      </button>
      <p className="mt-2 font-mono text-[9px] leading-relaxed tracking-wider text-[var(--ui-mute)] uppercase">Prueba TCP a tres destinos públicos. No mide ancho de banda.</p>
    </div>
  )
}

/* ────────────────────────────── Barra superior ────────────────────────────── */

function Header({ obs }: { obs: ObsState | null }) {
  const now = useClock()
  const { api, websocket } = useConnectionStore()
  const { loading, refresh, refreshPreviews } = useObsStore()
  const { theme, toggle } = useTheme()
  const red = useRedEstado()
  const [redAbierto, setRedAbierto] = useState(false)
  const redBoton = useRef<HTMLButtonElement>(null)
  const redPanel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!redAbierto) return
    const alPulsar = (evento: MouseEvent) => {
      const objetivo = evento.target as Node
      if (redBoton.current?.contains(objetivo) || redPanel.current?.contains(objetivo)) return
      setRedAbierto(false)
    }
    const alTeclear = (evento: KeyboardEvent) => {
      if (evento.key !== 'Escape') return
      setRedAbierto(false)
      redBoton.current?.focus()
    }
    document.addEventListener('mousedown', alPulsar)
    document.addEventListener('keydown', alTeclear)
    return () => {
      document.removeEventListener('mousedown', alPulsar)
      document.removeEventListener('keydown', alTeclear)
    }
  }, [redAbierto])

  return (
    <header className="relative z-30 flex h-12 shrink-0 items-center gap-2 border-b border-[var(--ui-border)] bg-[var(--ui-surface-3)] px-2 sm:gap-3 sm:px-4">
      <div className="flex items-center gap-2.5">
        <div className="relative flex size-7 items-center justify-center rounded-md bg-[var(--ui-accent)] text-[var(--ui-accent-ink)]">
          <Radio className="size-4" strokeWidth={2.6} />
          {obs?.streaming && <span className="absolute -top-0.5 -right-0.5 size-2.5 animate-pulse rounded-full border-2 border-[var(--ui-surface-3)] bg-[var(--ui-live-solid)]" />}
        </div>
        <span className="text-[15px] font-black tracking-tight text-[var(--ui-text)]">OBS <span className="text-[var(--ui-accent)]">FOX</span></span>
        <span className="hidden font-mono text-[10px] tracking-[0.2em] text-[var(--ui-mute)] uppercase sm:inline">Show control</span>
      </div>

      <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
        <RedChip estado={red.estado} fallo={red.fallo} abierto={redAbierto} onClick={() => setRedAbierto((abierto) => !abierto)} botonRef={redBoton} />
        <Tag tone={api === 'online' ? 'pvw' : 'idle'}>API</Tag>
        <span className="hidden sm:contents"><Tag tone={websocket === 'online' ? 'pvw' : 'idle'}>WS</Tag></span>
        <Tag tone={obs?.connected ? 'pvw' : 'idle'}>OBS</Tag>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        {obs?.streaming ? <Tag tone="live"><span className="size-1.5 animate-pulse rounded-full bg-[var(--ui-live-solid)]" />ON AIR</Tag> : <Tag tone="idle">STBY</Tag>}
        {obs?.recording && <Tag tone="live">REC</Tag>}
        <span className="hidden rounded border border-[var(--ui-border)] bg-[var(--ui-surface)] px-2 py-1 font-mono text-xs font-bold text-[var(--ui-text)] tabular-nums sm:block">{clock(now)}</span>
        <Button size="sm" variant="outline" onClick={toggle} aria-label={theme === 'dark' ? 'Activar modo claro' : 'Activar modo oscuro'} title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'} className="h-7 border-[var(--ui-border-strong)] bg-[var(--ui-surface)] px-1.5 text-[var(--ui-dim)] hover:bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)] sm:px-2">
          {theme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
          <span className="hidden text-[10px] font-black tracking-widest uppercase lg:inline">{theme === 'dark' ? 'Claro' : 'Oscuro'}</span>
        </Button>
        <Button size="sm" variant="outline" onClick={() => { void refresh(); void refreshPreviews() }} disabled={loading} aria-label="Actualizar estado OBS" className="h-7 border-[var(--ui-border-strong)] bg-[var(--ui-surface)] px-1.5 text-[var(--ui-dim)] hover:bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)] sm:px-2">
          <RefreshCw className="size-3.5" />
        </Button>
      </div>

      {redAbierto && (
        <RedDetalle
          estado={red.estado}
          fallo={red.fallo}
          consultando={red.consultando}
          onComprobar={() => void red.consultar(true)}
          onCerrar={() => setRedAbierto(false)}
          panelRef={redPanel}
        />
      )}
    </header>
  )
}

/* ────────────────────────────── Riel de navegación ────────────────────────────── */

function Rail({ section, onSelect, obs }: { section: Section; onSelect: (s: Section) => void; obs: ObsState | null }) {
  return (
    <nav aria-label="Navegación principal" className="app-rail flex shrink-0 gap-1 border-b border-[var(--ui-border)] bg-[var(--ui-rail)] p-2 lg:w-[212px] lg:flex-col lg:border-r lg:border-b-0 lg:p-3">
      {navigation.map((item, indice) => {
        const Icon = item.icon
        const selected = section === item.id
        const nuevoGrupo = indice === 0 || navigation[indice - 1].grupo !== item.grupo
        return (
          <Fragment key={item.id}>
          {nuevoGrupo && <div className="mt-2 px-2 pb-1 font-mono text-[9px] tracking-[0.18em] text-[var(--ui-mute)] uppercase max-lg:hidden">{item.grupo}</div>}
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-label={item.label}
            title={item.label}
            aria-current={selected ? 'page' : undefined}
            className={`flex flex-1 items-center justify-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] font-bold transition-colors lg:flex-none lg:justify-start ${selected ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-ink)] shadow-[0_6px_20px_var(--ui-accent-soft-strong)]' : 'text-[var(--ui-dim)] hover:bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)]'}`}
          >
            <Icon className="size-4" strokeWidth={selected ? 2.5 : 2} />
            <span className="hidden xl:inline">{item.label}</span>
            <span className="xl:hidden">{item.short}</span>
          </button>
          </Fragment>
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
      if (document.hidden) return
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
  return <Cabina
    onConfig={() => onSeccion('config')}
    match={<EnfrentamientoActualCard onSeccion={onSeccion} />}
    renderQuick={control => control === 'eventos' ? <ReplayTable /> : control === 'camara' ? <CameraCard /> : <SerieCard compacto />}
    renderContext={context => <ControlEscena context={context} onSeccion={onSeccion} />}
  />
}

/** Controles de escena según el estado real de OBS; reutilizado por la Cabina y el panel /paneles/contexto. */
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
  const confirmar = useConfirm()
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
    if (!(await confirmar({ title: '¿Borrar la clave de Riot guardada?', description: 'La verificación con Riot dejará de funcionar hasta que guardes una clave nueva.', confirmLabel: 'Borrar clave', danger: true }))) return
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
function useObsRuntime() {
  const { setApi, setWebsocket } = useConnectionStore()
  const { obs, refresh } = useObsStore()
  useEffect(() => {
    let vivo = true
    let socket: WebSocket | null = null
    let reintento: number | null = null
    let latido: number | null = null
    let intentos = 0

    const comprobarApi = async () => {
      try {
        const response = await fetch('/api/health', { cache: 'no-store' })
        if (vivo) setApi(response.ok ? 'online' : 'offline')
      } catch {
        if (vivo) setApi('offline')
      }
    }

    const conectar = () => {
      if (!vivo) return
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`)
      socket = ws
      ws.onopen = () => {
        intentos = 0
        if (vivo) setWebsocket('online')
        if (latido !== null) window.clearInterval(latido)
        latido = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send('ping')
        }, 15_000)
      }
      ws.onclose = () => {
        if (latido !== null) { window.clearInterval(latido); latido = null }
        if (!vivo) return
        // El backend puede reiniciarse en plena sesión: reintenta con backoff.
        setWebsocket('offline')
        intentos += 1
        const espera = Math.min(1000 * 2 ** Math.min(intentos - 1, 4), 15_000)
        reintento = window.setTimeout(conectar, espera)
      }
      ws.onerror = () => { try { ws.close() } catch { /* ya estaba cerrado */ } }
    }

    const leer = () => {
      if (document.hidden) return
      void refresh()
      void comprobarApi()
    }

    void leer()
    conectar()
    const stateTimer = window.setInterval(() => { if (!document.hidden) void refresh() }, 2500)
    const apiTimer = window.setInterval(() => { if (!document.hidden) void comprobarApi() }, 10_000)
    const onVisibilidad = () => { if (!document.hidden) leer() }
    document.addEventListener('visibilitychange', onVisibilidad)
    return () => {
      vivo = false
      if (reintento !== null) window.clearTimeout(reintento)
      if (latido !== null) window.clearInterval(latido)
      window.clearInterval(stateTimer)
      window.clearInterval(apiTimer)
      document.removeEventListener('visibilitychange', onVisibilidad)
      socket?.close()
    }
  }, [refresh, setApi, setWebsocket])
  return obs
}

/**
 * Runtime liviano para un panel de OBS: nada de WebSocket y, salvo los paneles
 * que dependen del estado de OBS (escenas y contexto), sin sondeo continuo.
 * Cualquier sondeo se pausa mientras el panel no está visible, para que varios
 * Browser Sources no mantengan trabajo de fondo cuando no se miran.
 */
function usePanelRuntime(estadoVivo: boolean) {
  const { obs, refresh } = useObsStore()
  useEffect(() => {
    const leer = () => { if (!document.hidden) void refresh() }
    void leer()
    if (!estadoVivo) return
    const timer = window.setInterval(leer, 4000)
    const onVisibilidad = () => { if (!document.hidden) leer() }
    document.addEventListener('visibilitychange', onVisibilidad)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilidad)
    }
  }, [refresh, estadoVivo])
  return obs
}

async function fetchConLimite(url: string, init?: RequestInit, ms = 10_000): Promise<Response> {
  const control = new AbortController()
  const limite = window.setTimeout(() => control.abort(), ms)
  try {
    return await fetch(url, { ...init, signal: control.signal })
  } finally {
    window.clearTimeout(limite)
  }
}

const mensajeDeRed = (e: unknown) =>
  e instanceof DOMException && e.name === 'AbortError'
    ? 'La API no respondió en 10 s; verifica en OBS antes de repetir.'
    : e instanceof Error ? e.message : 'No se pudo contactar la API.'

function usePaneles() {
  const [estado, setEstado] = useState<Record<string, boolean>>({})
  const [escenaExiste, setEscenaExiste] = useState(false)
  const [obsConectado, setObsConectado] = useState<boolean | null>(null)
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState<string | null>(null)

  const consultar = async () => {
    try {
      const r = await fetchConLimite('/api/obs/paneles', { cache: 'no-store' })
      if (!r.ok) throw new Error()
      const datos = await r.json()
      setObsConectado(Boolean(datos.conectado))
      setEscenaExiste(Boolean(datos.escena_existe))
      const mapa: Record<string, boolean> = {}
      for (const p of (datos.paneles ?? []) as { slug: string; existe: boolean }[]) mapa[p.slug] = Boolean(p.existe)
      setEstado(mapa)
    } catch {
      setObsConectado(null)
    }
  }

  useEffect(() => { void consultar() }, [])

  const crear = async (slug: string) => {
    setOcupado(slug)
    setAviso('')
    try {
      const r = await fetchConLimite(`/api/obs/paneles/${slug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: panelUrl(slug) }),
      })
      const datos = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(datos.detail || 'No se pudo crear la fuente en OBS.')
      setAviso('Fuente lista en la escena «OBS FOX | Paneles».')
      await consultar()
    } catch (e) {
      setAviso(mensajeDeRed(e))
    } finally {
      setOcupado(null)
    }
  }

  const crearTodas = async () => {
    setOcupado('todas')
    setAviso('')
    try {
      const r = await fetchConLimite('/api/obs/paneles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urlBase: window.location.origin }),
      })
      const datos = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(datos.detail || 'No se pudieron crear las fuentes.')
      setAviso('Las fuentes quedaron listas en la escena de control.')
      await consultar()
    } catch (e) {
      setAviso(mensajeDeRed(e))
    } finally {
      setOcupado(null)
    }
  }

  return { estado, escenaExiste, obsConectado, aviso, ocupado, crear, crearTodas, consultar }
}

function PanelCard({ panel, existe, ocupado, onCrear }: { panel: PanelCatalogo; existe?: boolean; ocupado: boolean; onCrear: (slug: string) => void }) {
  const url = panelUrl(panel.slug)
  const [copiado, setCopiado] = useState(false)
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiado(true)
      window.setTimeout(() => setCopiado(false), 1500)
    } catch {
      /* el portapapeles puede estar bloqueado: la URL queda visible para copiar a mano */
    }
  }
  return (
    <article className="panel-card flex flex-col gap-3 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4" style={{ '--panel-accent': panel.acento } as React.CSSProperties}>
      <div className="flex items-start gap-2.5">
        <div className="panel-card-icon flex size-9 shrink-0 items-center justify-center rounded-lg"><panel.icon className="size-4" /></div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">{panel.titulo}</h3>
          <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--ui-dim)]">{panel.descripcion}</p>
        </div>
        {existe && <span className="shrink-0 rounded border border-[var(--ui-prev-bd)] bg-[var(--ui-prev-bg)] px-1.5 py-0.5 font-mono text-[9px] font-black tracking-widest text-[var(--ui-prev-ink)] uppercase">En OBS</span>}
      </div>
      <code className="block truncate rounded-md border border-[var(--ui-border)] bg-[var(--ui-input)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ui-dim)]" title={url}>{url}</code>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">{panel.width}×{panel.height}</span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Button variant="outline" onClick={() => void copiar()} className="h-8 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-2.5 text-[11px] font-bold text-[var(--ui-text)] hover:bg-[var(--ui-surface-3)]">
            {copiado ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copiado ? 'Copiado' : 'Copiar'}
          </Button>
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-2.5 text-[11px] font-bold text-[var(--ui-text)] hover:bg-[var(--ui-surface-3)]">
            <ExternalLink className="size-3.5" />Abrir
          </a>
          <Button disabled={ocupado} onClick={() => onCrear(panel.slug)} className="h-8 rounded-md bg-[var(--ui-accent)] px-2.5 text-[11px] font-black tracking-wide text-[var(--ui-accent-ink)] uppercase hover:brightness-110">
            <Plus className="size-3.5" />Crear en OBS
          </Button>
        </div>
      </div>
    </article>
  )
}

function PanelesAcciones({ paneles }: { paneles: ReturnType<typeof usePaneles> }) {
  return <>
    <div className="flex flex-wrap items-center gap-3">
      <Button disabled={paneles.ocupado !== null} onClick={() => void paneles.crearTodas()} className="h-10 rounded-md bg-[var(--ui-accent)] px-4 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110">
        <Plus className="size-4" />{paneles.ocupado === 'todas' ? 'Creando…' : 'Crear las 8 fuentes en OBS'}
      </Button>
      <span className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">
        {paneles.obsConectado === null ? 'API/OBS sin respuesta' : paneles.obsConectado ? (paneles.escenaExiste ? 'Escena de control detectada' : 'La escena se crea al añadir el primer panel') : 'Conecta OBS para insertarlos'}
      </span>
    </div>
    {paneles.aviso && <p className="mt-3 rounded-md bg-[var(--ui-idle-bg)] px-3 py-2 font-mono text-[11px] leading-relaxed text-[var(--ui-dim)]" role="status">{paneles.aviso}</p>}
    <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {PANELES_CATALOGO.map((panel) => (
        <PanelCard key={panel.slug} panel={panel} existe={paneles.estado[panel.slug]} ocupado={paneles.ocupado !== null} onCrear={paneles.crear} />
      ))}
    </div>
  </>
}

const PANELES_AYUDA = 'Cada botón crea o actualiza un Browser Source dentro de «OBS FOX | Paneles», una escena de control que nunca se manda a programa. En OBS se interactúan con clic derecho → «Interactuar», o abre la URL en un navegador o segunda pantalla.'

function PantallasSection() {
  const paneles = usePaneles()
  const { obs } = useObsStore()
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
      <div className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-accent)] uppercase">OBS FOX / Escenas y paneles</div>
      <h1 className="mt-1.5 text-3xl font-black text-[var(--ui-text)]">Escenas y paneles</h1>
      <p className="mt-1 max-w-3xl text-sm text-[var(--ui-dim)]">{PANELES_AYUDA}</p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <a href="/paneles" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-4 font-black tracking-wide text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]">
          <ExternalLink className="size-4" />Abrir índice de paneles
        </a>
      </div>
      <div className="mt-5">
        <PanelesAcciones paneles={paneles} />
      </div>
      <p className="mt-4 max-w-3xl font-mono text-[10px] leading-relaxed text-[var(--ui-mute)] uppercase">
        Consultar esta sección es de solo lectura: no modifica OBS. Motor {obs?.connected ? `OBS v${obs.version}` : 'sin conexión'}.
      </p>
    </div>
  )
}

function PanelesIndex() {
  const paneles = usePaneles()
  return (
    <div className="ui-app-bg flex min-h-screen flex-col text-[var(--ui-text)]">
      <header className="flex items-center gap-3 border-b border-[var(--ui-border)] bg-[var(--ui-surface-3)] px-4 py-3">
        <div className="flex size-7 items-center justify-center rounded-md bg-[var(--ui-accent)] text-[var(--ui-accent-ink)]"><Radio className="size-4" strokeWidth={2.6} /></div>
        <span className="text-[15px] font-black tracking-tight text-[var(--ui-text)]">OBS <span className="text-[var(--ui-accent)]">FOX</span></span>
        <span className="font-mono text-[10px] tracking-[0.2em] text-[var(--ui-mute)] uppercase">Pantallas</span>
        <a href="/" className="ml-auto font-mono text-[10px] font-black tracking-widest text-[var(--ui-dim)] uppercase hover:text-[var(--ui-accent)]">Cabina completa</a>
      </header>
      <main className="flex-1 p-4 sm:p-6">
        <h1 className="text-2xl font-black text-[var(--ui-text)]">Paneles de la Cabina</h1>
        <p className="mt-1 max-w-3xl text-sm text-[var(--ui-dim)]">{PANELES_AYUDA}</p>
        <div className="mt-5">
          <PanelesAcciones paneles={paneles} />
        </div>
      </main>
    </div>
  )
}

function ContextoPanel({ onSeccion }: { onSeccion: (s: Section) => void }) {
  const { obs } = useObsStore()
  const [target, setTarget] = useState<'preview' | 'program'>('program')
  const studio = Boolean(obs?.studio_mode)
  const program = obs?.program_scene || ''
  const preview = studio ? obs?.preview_scene || '' : ''
  const scene = target === 'preview' && studio ? preview : program
  const context = sceneContext(scene)
  return (
    <section className="console-context" aria-label="Controles de escena">
      <div className="console-panel-heading"><Settings2 size={17} /><h2>Control de escena</h2></div>
      <div className="console-tabs" role="group" aria-label="Escena a controlar">
        <button className={target === 'preview' && studio ? 'selected' : ''} disabled={!studio} aria-pressed={target === 'preview' && studio} onClick={() => setTarget('preview')}>Previa</button>
        <button className={target === 'program' || !studio ? 'selected' : ''} aria-pressed={target === 'program' || !studio} onClick={() => setTarget('program')}>Programa</button>
      </div>
      <div className="console-context-title"><span className={`console-context-tag ${target === 'preview' && studio ? 'pvw' : 'pgm'}`}>{target === 'preview' && studio ? 'PVW' : 'PGM'}</span><h3>{shortName(scene) || 'Sin escena'}</h3></div>
      <p className="console-help">{preview && preview === program ? 'La misma escena está en previa y programa. Los cambios afectan ambos.' : 'Los cambios se aplican a la escena compartida en OBS.'}</p>
      <div className="console-card-stack" key={context}><ControlEscena context={context} onSeccion={onSeccion} /></div>
    </section>
  )
}

function PanelShell({ slug }: { slug: string }) {
  const panel = PANELES_CATALOGO.find((p) => p.slug === slug)
  const estadoVivo = panel?.slug === 'escenas' || panel?.slug === 'contexto'
  const obs = usePanelRuntime(estadoVivo)
  const transparente = new URLSearchParams(window.location.search).get('fondo') === 'transparente'
  const [aviso, setAviso] = useState('')
  const [creando, setCreando] = useState(false)

  const crearFuente = async () => {
    if (!panel) return
    setCreando(true)
    setAviso('')
    try {
      const r = await fetch(`/api/obs/paneles/${panel.slug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: panelUrl(panel.slug) }),
      })
      const datos = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(datos.detail || 'No se pudo crear la fuente.')
      setAviso('Fuente lista en la escena «OBS FOX | Paneles».')
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo contactar la API.')
    } finally {
      setCreando(false)
    }
  }

  if (!panel) {
    return <div className={`panel-shell ${transparente ? 'is-transparent' : ''}`}><div className="panel-notice" role="alert">Panel no encontrado. <a href="/paneles">Ver todos los paneles</a></div></div>
  }

  return (
    <div className={`panel-shell ${transparente ? 'is-transparent' : ''}`} style={{ '--panel-accent': panel.acento } as React.CSSProperties}>
      <header className="panel-bar">
        <span className="panel-bar-icon"><panel.icon /></span>
        <div className="panel-bar-title"><b>{panel.titulo}</b><span>{obs?.connected ? `OBS v${obs.version}` : 'sin OBS'} · {panel.width}×{panel.height}</span></div>
        <a href="/paneles" className="panel-link" title="Índice de paneles"><ListVideo /><span className="panel-link-label">Índice</span></a>
        <button type="button" className="panel-link" disabled={creando} onClick={() => void crearFuente()} title="Crear fuente en OBS"><Plus /><span className="panel-link-label">{creando ? 'Creando…' : 'Crear en OBS'}</span></button>
      </header>
      {aviso && <p className="panel-notice" role="status">{aviso}</p>}
      <div className="panel-body">
        {panel.slug === 'escenas' ? <section className="console-rundown console-fill" aria-label="Escenas"><EscenasPanel /></section>
          : panel.slug === 'eventos' ? <ReplayTable />
          : panel.slug === 'camara' ? <div className="panel-fill"><CameraCard /></div>
          : panel.slug === 'serie' ? <div className="panel-fill"><SerieCard /></div>
          : panel.slug === 'contexto' ? <ContextoPanel onSeccion={() => { window.location.href = '/' }} />
          : panel.slug === 'enfrentamiento' ? <div className="panel-fill"><EnfrentamientoActualCard onSeccion={() => { window.location.href = '/' }} /></div>
          : panel.slug === 'recuperacion' ? <div className="panel-fill"><LiveRecovery /></div>
          : panel.slug === 'gameplay' ? <><HudJuegoCard /><PanelGameplayCard /></>
          : null}
      </div>
    </div>
  )
}

/* ────────────────────────────── App ────────────────────────────── */

// La página de estados es referencia de diseño, no operación: no viaja en el
// bundle principal de la consola.
const EstadosPage = lazy(() => import('@/components/EstadosPage').then((m) => ({ default: m.EstadosPage })))

function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/'
  const pagina = path === '/overlay' ? <main aria-label="Overlay de OBS" />
    : path === '/sistema/estados' ? <Suspense fallback={<main aria-busy="true" aria-label="Cargando estados" />}><EstadosPage /></Suspense>
    : path === '/paneles' ? <PanelesIndex />
    : path.startsWith('/paneles/') ? <PanelShell slug={decodeURIComponent(path.slice('/paneles/'.length))} />
    : <PanelCompleto />
  return <ConfirmProvider>{pagina}</ConfirmProvider>
}

function EnsayoBanner() {
  const { activo, desactivar } = useEnsayo()
  if (!activo) return null
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--ui-warn-bd)] bg-[var(--ui-warn-bg)] px-3 py-1.5 font-mono text-[10px] font-black tracking-wider text-[var(--ui-warn-ink)] uppercase">
      Ensayo en seco · órdenes bloqueadas · lecturas reales
      <button type="button" onClick={desactivar} className="ml-auto rounded border border-[var(--ui-warn-bd)] px-2 py-1">Salir de ensayo</button>
    </div>
  )
}

function PanelCompleto() {
  const [section, setSection] = useState<Section>(() => sectionFromPath(window.location.pathname) ?? 'general')
  const obs = useObsRuntime()

  // Navegación real: historial y deep links sin recargar la consola.
  const navegar = (next: Section) => {
    setSection(next)
    const ruta = pathForSection(next)
    if (window.location.pathname !== ruta) window.history.pushState({ section: next }, '', ruta)
  }

  useEffect(() => {
    const alVolver = () => setSection(sectionFromPath(window.location.pathname) ?? 'general')
    window.addEventListener('popstate', alVolver)
    return () => window.removeEventListener('popstate', alVolver)
  }, [])

  // Si se entra por un deep link, el historial debe describir esa sección.
  useEffect(() => {
    const ruta = pathForSection(section)
    if (window.location.pathname !== ruta) window.history.replaceState({ section }, '', ruta)
  }, [section])

  return (
    <div className="ui-app-bg flex min-h-screen flex-col text-[var(--ui-text)] lg:h-screen lg:min-h-0 lg:overflow-hidden">
      <Header obs={obs} />
      <div className="app-recovery"><LiveRecovery /></div>
      <EnsayoBanner />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <Rail section={section} onSelect={navegar} obs={obs} />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {section === 'general' ? (
            <Console onSeccion={navegar} />
          ) : section === 'escaleta' ? (
            <EscaletaSection />
          ) : section === 'preflight' ? (
            <PreflightSection />
          ) : section === 'equipos' ? (
            <EquiposSection />
          ) : section === 'enfrentamiento' ? (
            <EnfrentamientoSection />
          ) : section === 'jugadores' ? (
            <JugadoresSection />
          ) : section === 'apis' ? (
            <ApisSection />
          ) : section === 'pantallas' ? (
            <PantallasSection />
          ) : section === 'torneo' ? (
            <TorneoSection />
          ) : section === 'config' ? (
            <ConfiguracionSection />
          ) : (
            null
          )}
        </main>
      </div>
    </div>
  )
}

export default App
