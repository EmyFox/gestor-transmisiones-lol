import { useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowLeftRight, ArrowUp, Plus, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  ROLES,
  ETIQUETA_ROL,
  idsDeSlots,
  agregarSuplente,
  asignarRol,
  aBanquillo,
  intercambiarRoles,
  subirDelBanquillo,
  type EquipoResumen,
  type FichaDirectorio,
  type Slots,
} from './model'

/* Selector de jugador del directorio (por id). Se usa en plantillas y enfrentamiento. */
export function PickerJugador({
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
export function RosterPanel({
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
export function PickerEquipo({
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

export function BotonSubir({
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

