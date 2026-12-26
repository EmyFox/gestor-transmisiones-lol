import { useEffect, useState } from 'react'
import { Plus, Swords, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-context'
import { CAMPO } from '@/lib/ui'
import { guardarBorrador, leerBorrador } from '@/lib/drafts'
import { BotonSubir, PickerEquipo } from '@/features/equipos/components'
import { normalizarSlots, type EquipoGuardado, type EquipoResumen } from '@/features/equipos/model'
import type { TorneoGuardado } from './types'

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

export function TorneoSection() {
  const confirmar = useConfirm()
  const [config, setConfig] = useState<Record<string, unknown> | null>(null)
  const [torneos, setTorneos] = useState<TorneoGuardado[]>([])
  const [equipos, setEquipos] = useState<EquipoGuardado[]>([])
  const [draft, setDraft] = useState<TorneoDraft | null>(() => leerBorrador<TorneoDraft>('torneo'))
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'guardando' | 'guardado' | 'error'>('cargando')
  const [aviso, setAviso] = useState('')

  // El borrador no se pierde al cambiar de sección ni al recargar la pestaña.
  useEffect(() => { guardarBorrador('torneo', draft) }, [draft])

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
    if (!(await confirmar({ title: `¿Borrar el torneo ${t.nombre}?`, description: 'Se quita del cuadro guardado. Esta acción no se puede deshacer.', confirmLabel: 'Borrar torneo', danger: true }))) return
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
      {draft && !draft.id && (
        <p role="status" className="mt-3 inline-flex rounded-md border border-[var(--ui-warn-bd)] bg-[var(--ui-warn-bg)] px-3 py-1.5 font-mono text-[10px] tracking-wider text-[var(--ui-warn-ink)] uppercase">
          Borrador sin guardar · se conserva al cambiar de sección y al recargar esta pestaña
        </p>
      )}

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

