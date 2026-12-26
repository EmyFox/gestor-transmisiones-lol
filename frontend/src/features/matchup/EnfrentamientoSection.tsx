import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { PickerEquipo, RosterPanel } from '@/features/equipos/components'
import {
  ROLES,
  slotsVacio,
  normalizarSlots,
  rosterAIds,
  type EquipoGuardado,
  type EquipoResumen,
  type JugadorHud,
  type EquipoHud,
  type FichaDirectorio,
  type Slots,
} from '@/features/equipos/model'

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

export function EnfrentamientoSection() {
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
