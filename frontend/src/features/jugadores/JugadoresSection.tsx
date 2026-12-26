import { useEffect, useRef, useState } from 'react'
import { Search, Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-context'
import { CAMPO } from '@/lib/ui'
import { ROLES, ETIQUETA_ROL, normalizarSlots, type EquipoGuardado } from '@/features/equipos/model'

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

export function JugadoresSection() {
  const confirmar = useConfirm()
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
    if (!objetivo.id) return
    if (!(await confirmar({ title: `¿Borrar a ${objetivo.nick} del directorio? Las plantillas ya guardadas no cambian.`, description: 'Las plantillas y rosters ya guardados no cambian.', confirmLabel: 'Borrar jugador', danger: true }))) return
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

