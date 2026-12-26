import { useState } from 'react'
import { Monitor, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dot } from '@/components/ui/dot'
import { useObsStore } from '@/store/obs'
import { shortName } from '@/lib/ui'
import { ObsSetup } from '@/components/ObsSetup'
import { SerieCard } from '@/features/series/SerieCard'
import { HudJuegoCard, PanelGameplayCard } from './gameplay'
import { MesaCard } from './mesa'
import { AnalisisCard, AnalisisPesosCard } from './analysis'
import { CintaCard, PatrociniosEditor } from './identity'

export function ConfiguracionSection() {
  const [categoria, setCategoria] = useState('obs')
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

      <div className="console-tabs console-config-tabs" role="group" aria-label="Categorías de configuración">{[
        ['obs', 'Conexión y escenas'], ['gameplay', 'Gameplay'], ['mesa', 'Mesa y casters'], ['analisis', 'Análisis'], ['identidad', 'Cinta y patrocinadores'], ['serie', 'Serie'],
      ].map(([id, label]) => <button key={id} aria-pressed={categoria === id} className={categoria === id ? 'selected' : ''} onClick={() => setCategoria(id)}>{label}</button>)}</div>
      <div className="console-config-content">
      {categoria === 'obs' && <div className="console-config-panel">
      <ObsSetup />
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

      <section className="console-setup"><h2>Escena de draft</h2><button className="console-button" disabled={!connected || busy} onClick={() => void command('/api/obs/draft-scene')}>Crear o verificar draft</button></section>
      </div>}
      {categoria === 'gameplay' && <div className="console-config-panel"><HudJuegoCard /><PanelGameplayCard /></div>}
      {categoria === 'mesa' && <div className="console-config-panel"><MesaCard /></div>}
      {categoria === 'analisis' && <div className="console-config-panel"><AnalisisCard configuracion /><AnalisisPesosCard /></div>}
      {categoria === 'identidad' && <div className="console-config-panel"><CintaCard /><PatrociniosEditor /></div>}
      {categoria === 'serie' && <div className="console-config-panel"><SerieCard /></div>}
      </div>
    </div>
  )
}

/* ─────────────────── Pantallas: paneles operativos por URL ─────────────────── */

/** Sondeo compartido (salud, WebSocket y estado OBS) para el panel completo y cada panel. */
