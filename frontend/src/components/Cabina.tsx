import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ArrowLeftRight, Camera, CircleAlert, Eye, ListVideo, Radio, Scissors, Settings2, Swords, Trophy } from 'lucide-react'
import { useObsStore } from '@/store/obs'
import { sceneContext, type SceneContext } from '@/lib/scene-context'
import { showScenes } from '@/lib/scenes'
import { ageLabel } from '@/lib/freshness'
import { CommandFeedback } from '@/components/ui/feedback'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'

export type QuickControl = 'eventos' | 'camara' | 'serie'
const RUNDOWN = ['Pantalla de carga', 'Previa', 'Draft: Picks y Bans', 'Análisis pre game', 'Gameplay', 'Mesa de análisis', 'Casters', 'Pausa', 'Problemas técnicos', 'Despedida'].map(name => `OBS FOX | ${name}`)
const short = (name: string) => name.replace(/^OBS FOX\s*\|\s*/, '')

/** Lista de escenas reutilizable por la Cabina y por el panel /paneles/escenas. */
export function EscenasPanel({ shortcuts = true, onPreparar }: { shortcuts?: boolean; onPreparar?: () => void }) {
  const { obs, busy, command } = useObsStore()
  const connected = Boolean(obs?.connected)
  const studio = Boolean(obs?.studio_mode)
  const program = obs?.program_scene || ''
  const preview = studio ? obs?.preview_scene || '' : ''
  const ordered = useMemo(() => {
    // Las escenas internas (paneles) nunca son destino de previa ni atajo.
    const scenes = showScenes(obs?.scenes, obs?.internal_scenes)
    return [...RUNDOWN.filter(s => scenes.includes(s)), ...scenes.filter(s => !RUNDOWN.includes(s))]
  }, [obs?.scenes, obs?.internal_scenes])

  // Fuera de la Cabina, el panel de escenas atiende sus propios atajos numéricos.
  useEffect(() => {
    if (!shortcuts || !connected || !studio) return
    const onKey = (event: KeyboardEvent) => {
      const element = event.target as HTMLElement | null
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || element?.closest('input, textarea, select, button, a, summary, [contenteditable="true"], [role="tab"]')) return
      if (busy) return
      if (/^[0-9]$/.test(event.key)) {
        const next = ordered[event.key === '0' ? 9 : Number(event.key) - 1]
        if (next) { event.preventDefault(); void command(`/api/obs/preview-scenes/${encodeURIComponent(next)}`, undefined, (o) => o.preview_scene === next) }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shortcuts, connected, studio, busy, ordered, command])

  return <>
    <div className="console-panel-heading"><ListVideo size={17} /><h2>Escenas</h2><span>{ordered.length}</span></div>
    <p className="console-help">{studio ? 'Selecciona para preparar en previa.' : 'Activa estudio para habilitar la previa.'}</p>
    <div className="console-scene-list">{ordered.map((name, index) => {
      const pgm = name === program, pvw = studio && name === preview
      return <button key={name} className={`console-scene ${pgm ? 'is-program' : ''} ${pvw ? 'is-preview' : ''}`} disabled={busy || !studio} onClick={() => { onPreparar?.(); void command(`/api/obs/preview-scenes/${encodeURIComponent(name)}`, undefined, (o) => o.preview_scene === name) }} aria-label={`Preparar ${short(name)} en previa${pgm ? ', en programa' : ''}${pvw ? ', en previa' : ''}`} aria-pressed={pvw}>
        <kbd>{index < 10 ? (index + 1) % 10 : '—'}</kbd><span className="console-scene-name">{short(name)}<span className="console-scene-status">{pgm && 'PGM'}{pgm && pvw && ' · '}{pvw && 'PVW'}</span></span><Eye size={15} />
      </button>
    })}</div>
    {!ordered.length && <p className="console-help">No hay escenas. Genera el set desde Configuración.</p>}
    <details className="console-shortcuts"><summary>Atajos de realización</summary><p>1–9 y 0: previa · Enter: transición · C: corte. Los atajos se pausan al escribir o usar controles.</p></details>
  </>
}

export function Cabina({ match, renderQuick, renderContext, onConfig }: {
  match: ReactNode
  renderQuick: (control: QuickControl) => ReactNode
  renderContext: (context: SceneContext) => ReactNode
  onConfig: () => void
}) {
  const { obs, loading, busy, error, command, clearError, lastCommand } = useObsStore()
  const [target, setTarget] = useState<'preview' | 'program'>('preview')
  const [quick, setQuick] = useState<QuickControl>('eventos')
  const [salidaPendiente, setSalidaPendiente] = useState<'stream' | 'record' | null>(null)
  const connected = Boolean(obs?.connected)
  const studio = Boolean(obs?.studio_mode)
  const program = obs?.program_scene || ''
  const preview = studio ? obs?.preview_scene || '' : ''
  const scene = target === 'preview' && studio ? preview : program
  const context = sceneContext(scene)
  const ordered = useMemo(() => {
    const scenes = showScenes(obs?.scenes, obs?.internal_scenes)
    return [...RUNDOWN.filter(s => scenes.includes(s)), ...scenes.filter(s => !RUNDOWN.includes(s))]
  }, [obs?.scenes, obs?.internal_scenes])
  const canTake = connected && studio && Boolean(preview) && preview !== program && !busy

  useEffect(() => {
    if (!connected || !studio) return
    const onKey = (event: KeyboardEvent) => {
      const element = event.target as HTMLElement | null
      // Native control activation, typing and system shortcuts always win.
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || element?.closest('input, textarea, select, button, a, summary, [contenteditable="true"], [role="tab"]')) return
      if (busy) return
      if (/^[0-9]$/.test(event.key)) {
        const next = ordered[event.key === '0' ? 9 : Number(event.key) - 1]
        if (next) { event.preventDefault(); void command(`/api/obs/preview-scenes/${encodeURIComponent(next)}`, undefined, (o) => o.preview_scene === next) }
      } else if (canTake && event.key === 'Enter') {
        event.preventDefault(); void command('/api/obs/transition', undefined, (o) => o.program_scene === preview)
      } else if (canTake && event.key.toLowerCase() === 'c') {
        event.preventDefault(); void command(`/api/obs/corte/${encodeURIComponent(preview)}`, undefined, (o) => o.program_scene === preview)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [connected, studio, busy, ordered, canTake, command, preview])

  const output = (kind: 'stream' | 'record') => setSalidaPendiente(kind)
  const saliendo = salidaPendiente === 'stream' ? Boolean(obs?.streaming) : Boolean(obs?.recording)

  return <div className="cabina">
    <div className="cabina-heading"><div><p className="console-eyebrow">Control de realización</p><h1>Cabina</h1></div><button className="console-button" onClick={onConfig}><Settings2 size={16} /> Configuración</button></div>
    {error && <div className="console-alert" role="alert"><CircleAlert size={18} /><span>{error}</span><button onClick={clearError}>Cerrar</button></div>}
    <CommandFeedback status={lastCommand} />
    <section className="console-switcher" aria-label="Programa y vista previa">
      <div className="console-signal program"><span className="console-eyebrow">{obs?.streaming ? 'Al aire · programa' : 'Programa · sin transmisión'}</span><strong>{connected ? short(program) || 'Sin escena' : loading ? 'Consultando OBS…' : 'OBS desconectado'}</strong></div>
      <div className="console-signal preview"><span className="console-eyebrow">Vista previa</span><strong>{connected ? studio ? short(preview) || 'Sin escena' : 'Modo estudio desactivado' : 'Sin conexión'}</strong></div>
      <div className="console-take"><button className="console-button primary" disabled={!canTake} onClick={() => void command('/api/obs/transition', undefined, (o) => o.program_scene === preview)}><ArrowLeftRight size={18} /> Transición <kbd>↵</kbd></button><button className="console-button" disabled={!canTake} onClick={() => void command(`/api/obs/corte/${encodeURIComponent(preview)}`, undefined, (o) => o.program_scene === preview)}><Scissors size={16} /> Corte <kbd>C</kbd></button></div>
    </section>
    {!connected ? <section className="console-empty"><Radio size={28} /><h2>{loading ? 'Consultando el motor de video' : 'Conecta OBS para operar'}</h2><p>La conexión y preparación del set están en Configuración.</p><button className="console-button primary" onClick={onConfig}>Abrir conexión OBS</button></section> : <>
      {!studio && <div className="console-alert"><CircleAlert size={18} /><span>Activa modo estudio para preparar escenas antes de pasarlas a programa.</span><button className="console-button" disabled={busy} onClick={() => void command('/api/obs/studio-mode', { enabled: true })}>Activar estudio</button></div>}
      <div className="cabina-workspace">
        <section className="console-rundown" aria-label="Escenas">
          <EscenasPanel shortcuts={false} onPreparar={() => setTarget('preview')} />
          <div className="console-output"><button className={`console-button ${obs?.streaming ? 'danger' : ''}`} disabled={busy} onClick={() => output('stream')}><Radio size={16} />{obs?.streaming ? 'Detener transmisión' : 'Iniciar transmisión'}</button><button className="console-button" disabled={busy} onClick={() => output('record')}><span className={`record-dot ${obs?.recording ? 'recording' : ''}`} />{obs?.recording ? 'Detener grabación' : 'Grabar'}</button></div>
        </section>
        <div className="console-desk">
          <div className="console-match">{match}</div>
          <div className="console-controls">
            <section className="console-quick" aria-label="Operación rápida">
              <div className="console-panel-heading"><Swords size={17} /><h2>Operación rápida</h2></div>
              <div className="console-tabs" role="group" aria-label="Controles rápidos">{([{ id: 'eventos', label: 'Eventos / kills', icon: Swords }, { id: 'camara', label: 'Cámara', icon: Camera }, { id: 'serie', label: 'Serie', icon: Trophy }] as const).map(item => <button key={item.id} className={quick === item.id ? 'selected' : ''} aria-pressed={quick === item.id} onClick={() => setQuick(item.id)}><item.icon size={15} />{item.label}</button>)}</div>
              <div className="console-card-stack">{renderQuick(quick)}</div>
            </section>
            <section className="console-context" aria-label="Controles de escena">
              <div className="console-panel-heading"><Settings2 size={17} /><h2>Control de escena</h2></div>
              <div className="console-tabs" role="group" aria-label="Escena a controlar"><button className={target === 'preview' && studio ? 'selected' : ''} disabled={!studio} aria-pressed={target === 'preview' && studio} onClick={() => setTarget('preview')}>Previa</button><button className={target === 'program' || !studio ? 'selected' : ''} aria-pressed={target === 'program' || !studio} onClick={() => setTarget('program')}>Programa</button></div>
              <div className="console-context-title"><span className={`console-context-tag ${target === 'preview' && studio ? 'pvw' : 'pgm'}`}>{target === 'preview' && studio ? 'PVW' : 'PGM'}</span><h3>{short(scene) || 'Sin escena'}</h3></div>
              <p className="console-help">{preview && preview === program ? 'La misma escena está en previa y programa. Los cambios afectan ambos.' : 'Los cambios se aplican a la escena compartida en OBS.'}</p>
              <div className="console-card-stack" key={context}>{renderContext(context)}</div>
              <button className="console-settings-link" onClick={onConfig}><Settings2 size={14} /> Preparación y ajustes de escenas</button>
            </section>
          </div>
        </div>
      </div>
    </>}
    <ConfirmDialog
      open={salidaPendiente !== null}
      title={salidaPendiente === 'stream'
        ? (obs?.streaming ? '¿Detener la transmisión en vivo?' : '¿Iniciar la transmisión en vivo?')
        : (obs?.recording ? '¿Detener la grabación?' : '¿Iniciar la grabación?')}
      description="OBS aplica la orden al instante. El programa, la previa y las escenas no cambian."
      confirmLabel={saliendo ? 'Detener' : 'Iniciar'}
      danger={saliendo}
      busy={busy}
      onConfirm={() => {
        const kind = salidaPendiente
        setSalidaPendiente(null)
        if (kind === 'stream') void command('/api/obs/stream', { active: !obs?.streaming })
        if (kind === 'record') void command('/api/obs/record', { active: !obs?.recording })
      }}
      onOpenChange={(open) => { if (!open) setSalidaPendiente(null) }}
    />
  </div>
}

/** Available even when the operator leaves the replay or camera tab. */
export function LiveRecovery() {
  const [active, setActive] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [readAt, setReadAt] = useState<number | null>(null)
  const [readFailed, setReadFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const leer = useCallback(async () => {
    try {
      const r = await fetch('/api/lol/repeticion', { cache: 'no-store' })
      if (!r.ok) { setReadFailed(true); return }
      const data = await r.json()
      setActive(Boolean(data.activa))
      setPresenting(Boolean(data.presentacion))
      setReadAt(Date.now())
      setReadFailed(false)
    } catch {
      // El estado es opcional; la recuperación sigue disponible aunque falle.
      setReadFailed(true)
    }
  }, [])

  useEffect(() => {
    let alive = true
    const tick = () => { if (alive && !document.hidden) void leer() }
    tick()
    const timer = window.setInterval(tick, 2000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [leer])

  const recover = async (path: string) => {
    if (busy) return
    setBusy(true); setNotice('')
    try {
      const r = await fetch(path, { method: 'POST' })
      let data: { ok?: boolean; motivo?: string } | null = null
      try { data = await r.json() } catch { data = null }
      if (!r.ok || !data?.ok) throw new Error(data?.motivo || `Error HTTP ${r.status}`)
      setNotice('Regreso al directo confirmado por la API.')
      setActive(false); setPresenting(false)
      await leer()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'No se pudo contactar la API.')
    } finally {
      setBusy(false)
    }
  }

  const estado = active ? 'Repetición activa' : presenting ? 'Presentación de equipos activa' : 'Acceso rápido a cámara y directo'
  const lectura = readFailed ? 'estado no disponible' : readAt === null ? 'leyendo…' : `leído ${ageLabel(readAt)}`

  return <div className="console-recovery">
    <span className="console-help">{estado} · {lectura}</span>
    {(active || presenting) && <button className="console-button danger" disabled={busy} onClick={() => void recover(active ? '/api/lol/repeticion/abortar' : '/api/lol/camara/presentacion/detener')}>Volver al directo</button>}
    <button className="console-button" disabled={busy} onClick={() => void recover('/api/lol/camara/restaurar')}><Camera size={16} />Restaurar cámara</button>
    {readFailed && <button className="console-button" disabled={busy} onClick={() => void leer()}>Reintentar estado</button>}
    {notice && <span role="status" className="console-help">{notice}</span>}
  </div>
}
