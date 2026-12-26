import { useEffect, useState } from 'react'
import { Camera, Clapperboard, Play, RotateCcw, Square, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ageLabel } from '@/lib/freshness'
import { guardarBorrador, leerBorrador } from '@/lib/drafts'
import { useVivoPartida } from './useVivoPartida'
import {
  COLOR_DRAGON,
  detalleEvento,
  esFiltroValido,
  FILTROS,
  GRUPO_DE,
  reloj,
  tituloEvento,
  TONO_TIPO,
  type EventoLol,
  type Grupo,
} from './types'

type Fase = 'idle' | 'sending' | 'accepted' | 'confirmed' | 'failed' | 'unknown'

const TEXTO_FASE: Partial<Record<Fase, string>> = {
  sending: 'Enviando la orden…',
  accepted: 'Aceptada; confirmando con el estado de repetición…',
  confirmed: 'Repetición confirmada por la API.',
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
      className="pn-face shrink-0 rounded object-cover ring-1 ring-[var(--ui-border-strong)]"
      style={{ width: tam, height: tam }}
    />
  )
}

/**
 * Mesa de repeticiones (CP-06).
 *
 * Seleccionar una fila no lanza nada: primero se revisa tiempo y participantes,
 * y el lanzamiento es una acción explícita. Con datos viejos no se lanza.
 */
export function ReplayTable() {
  const vivo = useVivoPartida()
  const [filtro, setFiltro] = useState<'todo' | Grupo>(() => {
    const guardado = leerBorrador<unknown>('replay-filtro')
    return esFiltroValido(guardado) ? guardado : 'todo'
  })
  const [seleccion, setSeleccion] = useState<{ id: number; partida: number } | null>(null)
  const [fase, setFase] = useState<Fase>('idle')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState<string | null>(null)

  // Los filtros sobreviven a cambiar de herramienta o de sección.
  useEffect(() => { guardarBorrador('replay-filtro', filtro) }, [filtro])

  const datosVigentes = vivo.freshness === 'fresh'
  const ocupado = enviando !== null || vivo.activa || vivo.presentando
  // La selección se valida en render: otra partida o un evento ausente la anulan
  // sin efectos ni estados intermedios.
  const seleccionado = seleccion && seleccion.partida === vivo.partida
    ? vivo.eventos.find((evento) => evento.id === seleccion.id) ?? null
    : null
  // La confirmación se deriva del estado real de repetición.
  const faseVisible: Fase = fase === 'accepted' && vivo.activa ? 'confirmed' : fase

  const pedir = async (url: string, init: RequestInit = {}) => {
    const control = new AbortController()
    const limite = window.setTimeout(() => control.abort(), 10_000)
    try {
      const respuesta = await fetch(url, { ...init, signal: control.signal })
      let datos: { ok?: boolean; motivo?: string; detail?: string; [clave: string]: unknown } | null = null
      try { datos = await respuesta.json() } catch { datos = null }
      if (!respuesta.ok) throw new Error(datos?.detail || datos?.motivo || `Error HTTP ${respuesta.status}`)
      if (datos && datos.ok === false) throw new Error(datos.motivo || 'La orden fue rechazada.')
      return datos ?? {}
    } finally {
      window.clearTimeout(limite)
    }
  }

  const repetir = async (evento: EventoLol, epica = false) => {
    if (!datosVigentes || ocupado) return
    const clave = `${evento.id}${epica ? '-epica' : ''}`
    setEnviando(clave)
    setFase('sending')
    setAviso(`Enviando ${epica ? 'repetición épica' : 'repetición'} de ${tituloEvento(evento)} en ${reloj(evento.tiempo)}…`)
    try {
      const datos = await pedir('/api/lol/repeticion', {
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
      setFase('accepted')
      setAviso(epica
        ? `Jugada épica: ${reloj(Number(datos.desde) || evento.tiempo)} → ${reloj(Number(datos.hasta) || evento.tiempo)}; cámara lenta solo cerca del impacto.`
        : `Repitiendo ${reloj(Number(datos.desde) || evento.tiempo)} → ${reloj(Number(datos.hasta) || evento.tiempo)}. Vuelve solo al directo.`)
    } catch (error) {
      const abortado = error instanceof DOMException && error.name === 'AbortError'
      setFase(abortado ? 'unknown' : 'failed')
      setAviso(abortado
        ? 'La API no respondió en 10 s; la repetición pudo iniciarse. Usa «Cortar y volver al directo» si hace falta.'
        : error instanceof Error ? error.message : 'No se pudo contactar con la API local.')
    } finally {
      setEnviando(null)
    }
  }

  const detener = async () => {
    setEnviando('detener'); setFase('sending'); setAviso('Solicitando volver al directo…')
    try {
      await pedir('/api/lol/repeticion/abortar', { method: 'POST' })
      setFase('confirmed'); setAviso('Regreso al directo confirmado por la API.')
    } catch (error) {
      setFase('failed'); setAviso(error instanceof Error ? error.message : 'No se pudo cortar la repetición.')
    } finally {
      setEnviando(null)
    }
  }

  const inicio = async () => {
    if (!datosVigentes || ocupado) return
    setEnviando('inicio'); setFase('sending'); setAviso('Enviando repetición del arranque (0:00 → 0:20)…')
    try {
      await pedir('/api/lol/repeticion/inicio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ desde: 0, duracion: 20 }),
      })
      setFase('accepted'); setAviso('Arranque repetido (0:00 → 0:20). Vuelve solo al directo.')
    } catch (error) {
      setFase('failed'); setAviso(error instanceof Error ? error.message : 'No se pudo repetir el inicio.')
    } finally {
      setEnviando(null)
    }
  }

  const presentar = async (accion: 'iniciar' | 'detener') => {
    setAviso(''); setFase('sending')
    try {
      await pedir(`/api/lol/camara/presentacion${accion === 'detener' ? '/detener' : ''}`, { method: 'POST' })
      setFase('confirmed')
      setAviso(accion === 'iniciar' ? 'Presentación azul → rojo. Vuelve sola al directo.' : 'Presentación detenida.')
    } catch (error) {
      setFase('failed'); setAviso(error instanceof Error ? error.message : 'No se pudo presentar a los equipos.')
    }
  }

  const restaurarCamara = async () => {
    setAviso(''); setFase('sending')
    try {
      const datos = await pedir('/api/lol/camara/restaurar', { method: 'POST' })
      const camara = (datos.camara ?? {}) as { modo?: string; fov?: number }
      setFase('confirmed')
      setAviso(`Cámara restaurada: modo ${camara.modo || 'directo'} · fov ${camara.fov ?? '—'}.`)
    } catch (error) {
      setFase('failed'); setAviso(error instanceof Error ? error.message : 'No se pudo restaurar la cámara.')
    }
  }

  const visibles = filtro === 'todo' ? vivo.eventos : vivo.eventos.filter((evento) => GRUPO_DE[evento.tipo] === filtro)
  const cuentas: Record<string, number> = { todo: vivo.eventos.length }
  for (const evento of vivo.eventos) cuentas[GRUPO_DE[evento.tipo]] = (cuentas[GRUPO_DE[evento.tipo]] || 0) + 1

  return (
    <section className="console-fill rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3.5">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Clapperboard className="size-4" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Repeticiones</h2>
          <p className="truncate font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">
            {vivo.hayPartida ? `min ${reloj(vivo.tiempoJuego)} · ${vivo.eventos.length} jugadas` : 'sin partida'} · {datosVigentes ? 'al día' : `${vivo.freshness === 'offline' ? 'sin conexión' : 'desactualizado'} · ${ageLabel(vivo.liveAt)}`}
          </p>
        </div>
        {vivo.activa && <span className="flex shrink-0 items-center gap-1.5 rounded border border-[var(--ui-live-bd)] bg-[var(--ui-live-bg)] px-2 py-1 font-mono text-[10px] font-black tracking-widest text-[var(--ui-live-ink)] uppercase"><span className="size-1.5 animate-pulse rounded-full bg-[var(--ui-live-solid)]" />en vivo</span>}
      </div>

      {!datosVigentes && (
        <p role="status" className="mt-2 rounded-md border border-[var(--ui-warn-bd)] bg-[var(--ui-warn-bg)] px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-[var(--ui-warn-ink)]">
          Lectura de partida {vivo.freshness === 'offline' ? 'sin conexión' : 'desactualizada'} ({ageLabel(vivo.liveAt)}). Repeticiones bloqueadas hasta recuperar los datos; «Cortar y volver al directo» sigue disponible.
        </p>
      )}

      {vivo.activa && (
        <Button onClick={() => void detener()} disabled={enviando !== null} className="mt-2.5 h-11 w-full rounded-md bg-[var(--ui-live-solid)] font-black tracking-widest text-white uppercase hover:brightness-110">
          <Square className="size-4" /> Cortar y volver al directo
        </Button>
      )}

      {(faseVisible !== 'idle' || aviso || vivo.motivo) && (
        <p className={`mt-2 rounded-md px-2.5 py-1.5 font-mono text-[10px] leading-relaxed ${faseVisible === 'idle' ? 'bg-[var(--ui-idle-bg)] text-[var(--ui-dim)]' : `console-command is-${faseVisible}`}`} role="status">
          {TEXTO_FASE[faseVisible] ? `${TEXTO_FASE[faseVisible]} ` : ''}{aviso || vivo.motivo}
        </p>
      )}

      <Button
        disabled={!datosVigentes || !vivo.hayPartida || vivo.eventos.length === 0 || ocupado}
        onClick={() => void repetir(vivo.eventos[0], true)}
        title="La última jugada en cámara lenta, con zoom cinematográfico y empujón en el impacto"
        className="mt-2 h-10 w-full rounded-md border border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] font-mono text-[11px] font-black tracking-widest text-[var(--ui-accent)] uppercase hover:brightness-110"
      >
        <Zap className="size-4" /> Repetición épica · última jugada
      </Button>

      <div className="mt-2.5 flex gap-1">
        {FILTROS.map((opcion) => {
          const total = cuentas[opcion.id] || 0
          const activo = filtro === opcion.id
          return (
            <button
              key={opcion.id}
              type="button"
              onClick={() => setFiltro(opcion.id)}
              aria-pressed={activo}
              className={`flex min-h-9 flex-1 items-center justify-center gap-1 rounded-md border px-1.5 py-1.5 font-mono text-[10px] font-black tracking-wide uppercase transition-colors ${activo ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-mute)] hover:text-[var(--ui-text)]'}`}
            >
              {opcion.label}<span className="tabular-nums opacity-60">{total}</span>
            </button>
          )
        })}
      </div>

      {/* Revisión antes de lanzar: seleccionar no emite ninguna orden. */}
      <div className={`mt-2 rounded-lg border px-2.5 py-2 ${seleccionado ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)]' : 'border-dashed border-[var(--ui-border-strong)]'}`} aria-live="polite">
        {seleccionado ? (
          <>
            <p className="font-mono text-[9px] tracking-widest text-[var(--ui-mute)] uppercase">Objetivo seleccionado · {reloj(seleccionado.tiempo)}</p>
            <p className="mt-0.5 truncate text-[12px] font-bold text-[var(--ui-text)]">{tituloEvento(seleccionado)}</p>
            <p className="truncate font-mono text-[9.5px] text-[var(--ui-dim)]">{detalleEvento(seleccionado)} · 4 s de contexto · vuelve solo</p>
            <div className="mt-1.5 flex gap-1.5">
              <button type="button" className="console-button primary flex-1" disabled={!datosVigentes || ocupado} onClick={() => void repetir(seleccionado)}>
                <Play size={14} /> Repetir jugada
              </button>
              <button type="button" className="console-button flex-1" disabled={!datosVigentes || ocupado} onClick={() => void repetir(seleccionado, true)}>
                <Zap size={14} /> Épica
              </button>
            </div>
          </>
        ) : (
          <p className="font-mono text-[10px] leading-relaxed text-[var(--ui-mute)]">Selecciona una jugada para revisar tiempo y participantes antes de lanzarla.</p>
        )}
      </div>

      <div className="console-fill-list mt-2 flex max-h-[290px] flex-col gap-1 overflow-y-auto" aria-label="Jugadas recientes">
        {visibles.length === 0 && (
          <p className="rounded-md border border-dashed border-[var(--ui-border-strong)] px-3 py-5 text-center text-[12px] text-[var(--ui-mute)]">
            {vivo.hayPartida ? 'Sin jugadas de este tipo todavía.' : 'Abre el cliente de LoL en partida o repetición.'}
          </p>
        )}
        {visibles.map((evento) => {
          const clave = evento.tipo === 'dragon' ? COLOR_DRAGON[evento.dragon || 'Fire'] : (TONO_TIPO[evento.tipo] || 'var(--ui-accent)')
          const destacado = evento.tipo === 'primera_sangre' || evento.tipo === 'ace' || evento.tipo === 'multikill'
          const elegido = seleccionado?.id === evento.id
          return (
            <button
              key={evento.id}
              type="button"
              aria-pressed={elegido}
              aria-label={`Revisar ${tituloEvento(evento)} en ${reloj(evento.tiempo)}`}
              onClick={() => setSeleccion({ id: evento.id, partida: vivo.partida })}
              className={`group flex w-full shrink-0 items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${elegido ? 'border-[var(--ui-accent)] bg-[var(--ui-surface-3)]' : destacado ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] hover:border-[var(--ui-border-strong)] hover:bg-[var(--ui-surface-3)]'}`}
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
                  <Cara clave={evento.asesino?.clave} dd={vivo.dd} />
                  {evento.victima?.clave && <><span className="font-mono text-[9px] text-[var(--ui-mute)]">▸</span><Cara clave={evento.victima?.clave} dd={vivo.dd} tam={18} /></>}
                </span>
              )}
              <Play className={`size-3.5 shrink-0 ${elegido ? 'text-[var(--ui-accent)]' : 'text-[var(--ui-mute)]'}`} />
            </button>
          )
        })}
      </div>

      <details className="console-replay-extra"><summary>Inicio y presentación de equipos</summary>
        <Button
          disabled={!datosVigentes || !vivo.hayPartida || ocupado}
          onClick={() => void inicio()}
          className="mt-2.5 h-10 w-full rounded-md bg-[var(--ui-accent)] font-mono text-[11px] font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
        >
          <RotateCcw className="size-4" /> Repetir inicio de partida
        </Button>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--ui-border)] pt-2.5">
          <span className="flex-1 font-mono text-[9.5px] tracking-wider text-[var(--ui-mute)] uppercase">Presentación azul → rojo · automática al inicio</span>
          <button type="button" disabled={!datosVigentes || !vivo.hayPartida || ocupado} onClick={() => void presentar('iniciar')} className="flex items-center gap-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)] disabled:opacity-40">
            <Play className="size-3" />Lanzar
          </button>
          <button type="button" disabled={!vivo.presentando} onClick={() => void presentar('detener')} className="flex items-center gap-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)] disabled:opacity-40">
            <Square className="size-3" />Parar
          </button>
          <button type="button" onClick={() => void restaurarCamara()} title="Quita secuencias de cámara viejas y devuelve el directo si la cámara se quedó atascada" className="flex items-center gap-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 py-1 font-mono text-[10px] font-black tracking-wide text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)]">
            <Camera className="size-3" />Restaurar cámara
          </button>
        </div>
      </details>
    </section>
  )
}
