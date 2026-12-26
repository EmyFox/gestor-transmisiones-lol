import { useEffect, useRef, useState } from 'react'
import { RotateCcw, Trophy } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'

interface SerieEstado {
  bo: number
  victoriasAzul: number
  victoriasRojo: number
  ganador: '' | 'azul' | 'rojo'
  nombreAzul: string
  nombreRojo: string
}

const OPCIONES_BO = [1, 3, 5, 7]

/**
 * Serie al mejor de N (CP-08).
 *
 * Cambiar BO o victorias afecta al HUD y al cierre: se dice explícitamente, no
 * se cambian escenas. Un ganador declarado que contradice el marcador se
 * muestra como conflicto en vez de resolverse en silencio. Reiniciar pide
 * confirmación porque borra el marcador en pantalla.
 */
export function SerieCard({ compacto = false }: { compacto?: boolean }) {
  const [serie, setSerie] = useState<SerieEstado | null>(null)
  const [aviso, setAviso] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [confirmarReset, setConfirmarReset] = useState(false)
  const guardandoRef = useRef(false)
  const revision = useRef(0)

  useEffect(() => {
    let vivo = true
    const leer = async () => {
      if (guardandoRef.current || document.hidden) return
      const consulta = revision.current
      try {
        const respuesta = await fetch('/api/hud', { cache: 'no-store' })
        if (!respuesta.ok) return
        const cfg = await respuesta.json()
        if (!vivo || guardandoRef.current || consulta !== revision.current) return
        setSerie({
          bo: Number(cfg.bo) >= 1 ? Math.min(9, Number(cfg.bo)) : 3,
          victoriasAzul: Math.max(0, Number(cfg.victoriasAzul) || 0),
          victoriasRojo: Math.max(0, Number(cfg.victoriasRojo) || 0),
          ganador: cfg.ganador === 'azul' || cfg.ganador === 'rojo' ? cfg.ganador : '',
          nombreAzul: cfg.azul?.nombre || 'Equipo azul',
          nombreRojo: cfg.rojo?.nombre || 'Equipo rojo',
        })
      } catch {
        // Sin lectura no se inventa un marcador nuevo: se conserva el último.
      }
    }
    void leer()
    const t = window.setInterval(() => { void leer() }, 4000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [])

  const aplicar = async (cambios: Partial<Pick<SerieEstado, 'bo' | 'victoriasAzul' | 'victoriasRojo' | 'ganador'>>) => {
    if (guardandoRef.current) return
    guardandoRef.current = true
    revision.current += 1
    setGuardando(true)
    setAviso('Guardando marcador…')
    try {
      const respuesta = await fetch('/api/hud/serie', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cambios),
      })
      if (!respuesta.ok) throw new Error()
      setSerie((prev) => (prev ? { ...prev, ...cambios } : prev))
      setAviso('Marcador actualizado en el HUD.')
    } catch {
      setAviso('No se pudo guardar el marcador.')
    } finally {
      guardandoRef.current = false
      setGuardando(false)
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
  const conflicto = Boolean(declarado && auto && declarado !== auto)
  // El ganador declarado manda, pero un conflicto con el marcador se advierte.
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
        <button type="button" disabled={guardando} title="Quitar una victoria" aria-label={`Quitar una victoria a ${nombre}`} onClick={() => void aplicar({ [campo]: Math.max(0, victorias - 1) })} className="grid size-8 shrink-0 place-items-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] font-mono text-base font-black text-[var(--ui-dim)] hover:text-[var(--ui-text)]">−</button>
        <span className="w-8 shrink-0 text-center font-mono text-2xl font-black tabular-nums" style={{ color: acento }}>{victorias}</span>
        <button type="button" disabled={guardando} title="Sumar una victoria" aria-label={`Sumar una victoria a ${nombre}`} onClick={() => void aplicar({ [campo]: Math.min(9, victorias + 1) })} className="grid size-8 shrink-0 place-items-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] font-mono text-base font-black text-[var(--ui-dim)] hover:text-[var(--ui-text)]">+</button>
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
        {!compacto && <div className="flex items-center gap-1">
          {OPCIONES_BO.map((n) => (
            <button
              key={n}
              type="button" disabled={guardando}
              aria-pressed={serie.bo === n}
              onClick={() => void aplicar({ bo: n })}
              className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-black tracking-wide uppercase ${serie.bo === n ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-mute)] hover:text-[var(--ui-text)]'}`}
            >
              BO{n}
            </button>
          ))}
          <span className="ml-1 font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">se define a {necesarias}</span>
        </div>}
        <details className="ml-auto console-series-winner"><summary>Declarar ganador</summary><div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Ganador</span>
          {(['', 'azul', 'rojo'] as const).map((opcion) => (
            <button
              key={opcion || 'sin'}
              type="button" disabled={guardando}
              aria-pressed={declarado === opcion}
              onClick={() => void aplicar({ ganador: opcion })}
              className={`rounded-md border px-2.5 py-1 font-mono text-[10px] font-black tracking-wide uppercase ${declarado === opcion ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-mute)] hover:text-[var(--ui-text)]'}`}
            >
              {opcion === '' ? 'Sin definir' : opcion === 'azul' ? serie.nombreAzul : serie.nombreRojo}
            </button>
          ))}
        </div></details>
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
        {conflicto && (
          <span role="alert" className="rounded border border-[var(--ui-warn-bd)] bg-[var(--ui-warn-bg)] px-2 py-1 font-mono text-[10px] text-[var(--ui-warn-ink)]">
            El ganador declarado no coincide con el marcador.
          </span>
        )}
        {aviso && <span role="status" aria-live="polite" className="font-mono text-[10px] text-[var(--ui-dim)]">{aviso}</span>}
        {!compacto && <button
          type="button" disabled={guardando}
          onClick={() => setConfirmarReset(true)}
          className="ml-auto flex items-center gap-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)]"
        >
          <RotateCcw className="size-3" />Reiniciar serie
        </button>}
        <span className="font-mono text-[9px] tracking-wider text-[var(--ui-mute)] uppercase">Se aplica al HUD · no cambia escenas</span>
      </div>

      <ConfirmDialog
        open={confirmarReset}
        title="¿Reiniciar la serie?"
        description="El marcador vuelve a 0–0 y se borra el ganador declarado en el HUD. Las escenas, el cierre y la emisión no cambian."
        confirmLabel="Reiniciar serie"
        danger
        busy={guardando}
        onConfirm={() => { setConfirmarReset(false); void aplicar({ victoriasAzul: 0, victoriasRojo: 0, ganador: '' }) }}
        onOpenChange={setConfirmarReset}
      />
    </section>
  )
}
