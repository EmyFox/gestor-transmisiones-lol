import { useEffect, useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-context'
import { CAMPO } from '@/lib/ui'
import { BotonSubir, RosterPanel } from './components'
import {
  ROLES,
  equipoVacio,
  normalizarSlots,
  rosterAIds,
  type EquipoGuardado,
  type FichaDirectorio,
} from './model'

export function EquiposSection() {
  const confirmar = useConfirm()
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
    if (!equipo.id) return
    if (!(await confirmar({ title: `¿Borrar el equipo ${equipo.nombre || 'sin nombre'}?`, description: 'Se elimina del directorio de equipos. Las plantillas guardadas en el HUD no cambian.', confirmLabel: 'Borrar equipo', danger: true }))) return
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

