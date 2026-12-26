import { useEffect, useMemo, useRef, useState } from 'react'
import { ExternalLink, Plus, Search, Trash2, Upload, Users, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dot } from '@/components/ui/dot'
import { Tag } from '@/components/ui/tag'
import { useObsStore } from '@/store/obs'
import { guardarBorrador, leerBorrador } from '@/lib/drafts'
import type { FichaDirectorio } from '@/features/equipos/model'

export interface AnalistaMesa {
  nombre: string
  rol: string
  foto: string
  camara: string
}

export interface StatManualMesa {
  nombre: string
  valor: number
}

export interface MesaConfig {
  tema: string
  mascara: string
  statsModo: 'auto' | 'manual'
  camPct: number
  statsManual: StatManualMesa[]
  analistas: AnalistaMesa[]
}

export interface CamaraObs {
  nombre: string
  tipo: string
}

const MASCARAS_MESA = [
  { id: 'circulo', etiqueta: 'Círculo' },
  { id: 'hex', etiqueta: 'Hexágono' },
  { id: 'diamante', etiqueta: 'Diamante' },
  { id: 'cuadro', etiqueta: 'Cuadro' },
]

const ROLES_MESA = ['Caster', 'Analista', 'Coach', 'Invitado']

const statsManualVacios = (filas?: StatManualMesa[]): StatManualMesa[] => {
  const base = (filas || []).slice(0, 4).map((fila) => ({ nombre: fila.nombre || '', valor: Number(fila.valor) || 0 }))
  while (base.length < 4) base.push({ nombre: '', valor: 50 })
  return base
}

export function MesaCard() {
  const { obs, busy, command, refresh } = useObsStore()
  const connected = Boolean(obs?.connected)
  const sceneReady = Boolean(obs && obs.scenes.includes('OBS FOX | Mesa de análisis'))
  const castersReady = Boolean(obs && obs.scenes.includes('OBS FOX | Casters'))
  const [borrador] = useState<MesaConfig | null>(() => leerBorrador<MesaConfig>('mesa'))
  const [config, setConfig] = useState<MesaConfig>(() => borrador ?? {
    tema: 'Rotaciones y control de río',
    mascara: 'circulo',
    statsModo: 'auto',
    camPct: 35,
    statsManual: statsManualVacios(),
    analistas: [{ nombre: '', rol: '', foto: '', camara: '' }],
  })
  const [fuente, setFuente] = useState('')
  const [avisoApi, setAvisoApi] = useState('')
  const [directorio, setDirectorio] = useState<FichaDirectorio[]>([])
  const [camaras, setCamaras] = useState<CamaraObs[]>([])
  const [camAviso, setCamAviso] = useState('')
  const [aplicando, setAplicando] = useState(false)
  const [sucio, setSucio] = useState(Boolean(borrador))
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [picker, setPicker] = useState<number | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [subiendo, setSubiendo] = useState<number | null>(null)
  const cargado = useRef(Boolean(borrador))
  const entradaFoto = useRef<HTMLInputElement>(null)
  const indiceFoto = useRef(0)

  // Un cambio sin guardar sobrevive a cambiar de categoría en Configuración.
  useEffect(() => { guardarBorrador('mesa', sucio ? config : null) }, [config, sucio])

  const cargarCamaras = async () => {
    try {
      const r = await fetch('/api/mesa/camaras', { cache: 'no-store' })
      const datos = await r.json()
      setCamaras(Array.isArray(datos.camaras) ? datos.camaras : [])
      setCamAviso(String(datos.aviso || ''))
    } catch {
      setCamAviso('No se pudo consultar OBS.')
    }
  }

  useEffect(() => {
    let vivo = true
    const leer = async () => {
      try {
        const r = await fetch('/api/mesa', { cache: 'no-store' })
        if (!r.ok) return
        const datos = await r.json()
        if (!vivo) return
        setFuente(String(datos.fuente || ''))
        setAvisoApi(String(datos.aviso || ''))
        if (cargado.current) return
        const conf = datos.config || {}
        setConfig({
          tema: conf.tema || 'Rotaciones y control de río',
          mascara: conf.mascara || 'circulo',
          statsModo: conf.statsModo === 'manual' ? 'manual' : 'auto',
          camPct: Number(conf.camPct) || 35,
          statsManual: statsManualVacios(conf.statsManual),
          analistas: (Array.isArray(conf.analistas) && conf.analistas.length
            ? conf.analistas.map((a: AnalistaMesa) => ({ nombre: a.nombre || '', rol: a.rol || '', foto: a.foto || '', camara: a.camara || '' }))
            : [{ nombre: '', rol: '', foto: '', camara: '' }]
          ).slice(0, 6),
        })
        cargado.current = true
      } catch { /* sin API */ }
    }
    void leer()
    void cargarCamaras()
    const t = window.setInterval(() => { void leer() }, 5000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [])

  const abrirPicker = async (indice: number) => {
    setPicker(picker === indice ? null : indice)
    setBusqueda('')
    if (directorio.length) return
    try {
      const r = await fetch('/api/jugadores', { cache: 'no-store' })
      const datos = await r.json()
      setDirectorio(Array.isArray(datos.jugadores) ? datos.jugadores : [])
    } catch { /* sin directorio */ }
  }

  const editarAnalista = (indice: number, cambio: Partial<AnalistaMesa>) => {
    setConfig((prev) => ({ ...prev, analistas: prev.analistas.map((a, i) => (i === indice ? { ...a, ...cambio } : a)) }))
    setSucio(true)
  }

  const editarStat = (indice: number, cambio: Partial<StatManualMesa>) => {
    setConfig((prev) => ({ ...prev, statsManual: prev.statsManual.map((f, i) => (i === indice ? { ...f, ...cambio } : f)) }))
    setSucio(true)
  }

  const agregarAnalista = () => {
    if (config.analistas.length >= 6) return
    setConfig((prev) => ({ ...prev, analistas: [...prev.analistas, { nombre: '', rol: '', foto: '', camara: '' }] }))
    setSucio(true)
  }

  const quitarAnalista = (indice: number) => {
    setConfig((prev) => ({ ...prev, analistas: prev.analistas.length > 1 ? prev.analistas.filter((_, i) => i !== indice) : prev.analistas }))
    setPicker(null)
    setSucio(true)
  }

  const elegirFoto = (indice: number) => {
    indiceFoto.current = indice
    entradaFoto.current?.click()
  }

  const subirFoto = async (archivo?: File) => {
    if (!archivo) return
    const indice = indiceFoto.current
    setSubiendo(indice)
    setAviso('')
    try {
      const data = await new Promise<string>((resolver, rechazar) => {
        const lector = new FileReader()
        lector.onload = () => resolver(String(lector.result))
        lector.onerror = () => rechazar(new Error('lectura'))
        lector.readAsDataURL(archivo)
      })
      const r = await fetch('/api/jugadores/foto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nick: config.analistas[indice]?.nombre || 'analista', imagen: data }),
      })
      const datos = await r.json()
      if (!datos.ok) throw new Error(datos.motivo || 'subida')
      editarAnalista(indice, { foto: datos.foto })
    } catch {
      setAviso('No se pudo subir la foto (PNG/JPG/WEBP/GIF, máx. 6 MB).')
    } finally {
      setSubiendo(null)
      if (entradaFoto.current) entradaFoto.current.value = ''
    }
  }

  const cuerpoMesa = () => ({
    tema: config.tema,
    mascara: config.mascara,
    statsModo: config.statsModo,
    camPct: config.camPct,
    statsManual: config.statsManual.slice(0, 4),
    analistas: config.analistas.slice(0, 6).map((a) => ({ nombre: a.nombre, rol: a.rol, foto: a.foto, camara: a.camara })),
  })

  const guardar = async () => {
    setGuardando(true)
    setAviso('')
    try {
      const r = await fetch('/api/mesa', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpoMesa()),
      })
      if (!r.ok) throw new Error()
      setSucio(false)
    } catch {
      setAviso('No se guardó la mesa.')
    } finally {
      setGuardando(false)
    }
  }

  /** Guarda y coloca en OBS las cámaras asignadas a cada analista. */
  const aplicarCamaras = async () => {
    setAplicando(true)
    setAviso('')
    try {
      await fetch('/api/mesa', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpoMesa()),
      })
      const r = await fetch('/api/mesa/camaras', { method: 'POST' })
      const datos = await r.json()
      if (!r.ok) throw new Error(datos.detail || '')
      setSucio(false)
      const avisos = [...(Array.isArray(datos.avisos) ? datos.avisos : []), ...(Array.isArray(datos.casters?.avisos) ? datos.casters.avisos : [])]
      const colocadas = (Array.isArray(datos.colocadas) ? datos.colocadas.length : 0) + (Array.isArray(datos.casters?.colocadas) ? datos.casters.colocadas.length : 0)
      setAviso(avisos.length
        ? `Avisos: ${[...new Set(avisos)].join(' · ')}`
        : (colocadas ? `Cámaras colocadas en mesa y casters: ${colocadas}.` : 'No hay cámaras asignadas todavía.'))
      void cargarCamaras()
      void refresh()
    } catch {
      setAviso('No se pudieron aplicar las cámaras en OBS.')
    } finally {
      setAplicando(false)
    }
  }

  /** Crea una fuente de cámara nueva en OBS (apagada hasta asignarla). */
  const crearCamara = async () => {
    setCamAviso('')
    try {
      const r = await fetch('/api/mesa/camaras/crear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: '' }),
      })
      const datos = await r.json()
      if (!r.ok) throw new Error(datos.detail || '')
      if (!datos.ok) {
        setCamAviso(datos.motivo || 'No se pudo crear la cámara.')
        return
      }
      setCamAviso(`Creada «${datos.nombre}» · elige el dispositivo en las propiedades de esa fuente en OBS.`)
      void cargarCamaras()
      void refresh()
    } catch {
      setCamAviso('No se pudo crear la cámara en OBS.')
    }
  }

  const etiquetasFuente: Record<string, string> = { 'en vivo': 'En vivo', previa: 'Previa', manual: 'Manual', demo: 'Demo' }
  const opcionesCamara = useMemo(() => {
    const conjunto = new Set<string>()
    camaras.forEach((c) => { if (c.nombre) conjunto.add(c.nombre) })
    config.analistas.forEach((a) => { if (a.camara) conjunto.add(a.camara) })
    return Array.from(conjunto).sort((a, b) => a.localeCompare(b))
  }, [camaras, config.analistas])
  const clave = busqueda.trim().toLowerCase()
  const filtrados = directorio
    .filter((j) => !clave || j.nick.toLowerCase().includes(clave) || j.nombre.toLowerCase().includes(clave) || j.alias.toLowerCase().includes(clave))
    .slice(0, 8)

  return (
    <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Users className="size-4" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Mesa de análisis</h2>
          <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Analistas · Lectura del juego</p>
        </div>
        <Tag tone={fuente ? 'pvw' : 'idle'}>{etiquetasFuente[fuente] || 'Sin datos'}</Tag>
      </div>

      <div className="mt-3 flex items-center gap-2.5 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-3 py-2.5">
        <Dot on={Boolean(fuente)} tone="prev" pulse={fuente === 'en vivo'} />
        <span className="min-w-0 flex-1 font-mono text-[10.5px] leading-snug text-[var(--ui-dim)] uppercase">
          {aviso || avisoApi || (fuente ? `Barras: ${etiquetasFuente[fuente] || fuente}` : 'Sin partida ni análisis todavía')}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <span className="font-mono text-[9px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Analistas</span>
        <span className="rounded bg-[var(--ui-idle-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ui-mute)]">{config.analistas.length}/6</span>
        <button type="button" disabled={config.analistas.length >= 6} onClick={agregarAnalista} className="ml-auto flex items-center gap-1 font-mono text-[10px] font-black tracking-widest text-[var(--ui-accent)] uppercase hover:opacity-70 disabled:opacity-40">
          <Plus className="size-3.5" />agregar
        </button>
      </div>

      <input ref={entradaFoto} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => void subirFoto(e.target.files?.[0])} />
      <datalist id="mesa-roles">{ROLES_MESA.map((rol) => <option key={rol} value={rol} />)}</datalist>

      <div className="mt-2 flex flex-col gap-2">
        {config.analistas.map((analista, i) => (
          <div key={i} className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-2">
            <div className="flex items-start gap-2">
              <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)]">
                {analista.foto ? (
                  <img src={analista.foto} alt="" className="size-full object-cover" />
                ) : (
                  <span className="font-mono text-[12px] font-black text-[var(--ui-mute)]">{(analista.nombre || '?').charAt(0).toUpperCase()}</span>
                )}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <input
                  value={analista.nombre}
                  onChange={(e) => editarAnalista(i, { nombre: e.target.value })}
                  placeholder={`Analista ${i + 1}`}
                  className="h-8 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 text-[12px] font-bold text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
                />
                <input
                  value={analista.rol}
                  list="mesa-roles"
                  onChange={(e) => editarAnalista(i, { rol: e.target.value })}
                  placeholder="Rol (Caster, Coach…)"
                  className="h-8 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 font-mono text-[10px] text-[var(--ui-dim)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
                />
                <select
                  value={analista.camara}
                  onChange={(e) => editarAnalista(i, { camara: e.target.value })}
                  title="Cámara de OBS para este analista (varios pueden compartir una)"
                  className={`h-8 rounded-md border bg-[var(--ui-input)] px-2 font-mono text-[10px] outline-none focus:border-[var(--ui-accent)] ${analista.camara ? 'border-[var(--ui-accent-soft-strong)] text-[var(--ui-accent)]' : 'border-[var(--ui-border-strong)] text-[var(--ui-dim)]'}`}
                >
                  <option value="">Sin cámara · foto</option>
                  {opcionesCamara.map((nombre) => (
                    <option key={nombre} value={nombre}>{nombre}</option>
                  ))}
                </select>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <div className="flex gap-1">
                  <button
                    type="button"
                    title="Elegir del directorio"
                    onClick={() => void abrirPicker(i)}
                    className={`flex size-8 items-center justify-center rounded-md border ${picker === i ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-dim)] hover:text-[var(--ui-text)]'}`}
                  >
                    <Search className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Subir foto"
                    disabled={subiendo === i}
                    onClick={() => elegirFoto(i)}
                    className="flex size-8 items-center justify-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-dim)] hover:text-[var(--ui-text)] disabled:opacity-40"
                  >
                    <Upload className="size-3.5" />
                  </button>
                </div>
                <div className="flex gap-1">
                  {analista.foto && (
                    <button type="button" title="Quitar foto" onClick={() => editarAnalista(i, { foto: '' })} className="flex size-8 items-center justify-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-dim)] hover:text-[var(--ui-text)]">
                      <X className="size-3.5" />
                    </button>
                  )}
                  {config.analistas.length > 1 && (
                    <button type="button" title="Quitar analista" onClick={() => quitarAnalista(i)} className="flex size-8 items-center justify-center rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)] text-[var(--ui-live-ink)] hover:opacity-80">
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
            {picker === i && (
              <div className="mt-2 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface)] p-2">
                <input
                  autoFocus
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar jugador…"
                  className="h-8 w-full rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 font-mono text-[11px] text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
                />
                <div className="mt-1.5 flex max-h-44 flex-col gap-1 overflow-y-auto">
                  {filtrados.length ? filtrados.map((ficha) => (
                    <button
                      key={ficha.id ?? ficha.nick}
                      type="button"
                      onClick={() => { editarAnalista(i, { nombre: ficha.nick || ficha.nombre, foto: ficha.foto || '' }); setPicker(null) }}
                      className="flex items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-[var(--ui-surface-3)]"
                    >
                      <span className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-3)]">
                        {ficha.foto ? <img src={ficha.foto} alt="" className="size-full object-cover" /> : <span className="font-mono text-[10px] font-black text-[var(--ui-mute)]">{(ficha.nick || '?').charAt(0).toUpperCase()}</span>}
                      </span>
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-[11.5px] font-black text-[var(--ui-text)] uppercase">{ficha.nick}</b>
                        <span className="block truncate font-mono text-[9px] text-[var(--ui-mute)]">{[ficha.nombre || ficha.alias, ficha.rol].filter(Boolean).join(' · ') || '—'}</span>
                      </span>
                    </button>
                  )) : (
                    <span className="px-1.5 py-1 font-mono text-[10px] text-[var(--ui-mute)]">Sin jugadores en el directorio.</span>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[9px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Cámaras en OBS</span>
          <span className="rounded bg-[var(--ui-idle-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ui-mute)]">{camaras.length}</span>
          <button type="button" disabled={!connected} onClick={() => void cargarCamaras()} className="ml-auto font-mono text-[9px] font-black tracking-widest text-[var(--ui-dim)] uppercase hover:text-[var(--ui-text)] disabled:opacity-40">
            actualizar
          </button>
          <button type="button" disabled={!connected} onClick={() => void crearCamara()} className="font-mono text-[9px] font-black tracking-widest text-[var(--ui-accent)] uppercase hover:opacity-70 disabled:opacity-40">
            crear cámara
          </button>
        </div>
        <p className="font-mono text-[9.5px] leading-relaxed text-[var(--ui-mute)]">
          Asigna una cámara a cada analista; los que compartan la misma salen juntos en un recuadro. El bloque de cámaras vive a la derecha de la escena. Con un solo analista con cámara, el recuadro se vuelve apaisado y centrado. La escena Casters muestra solo las cámaras a pantalla completa con los nombres debajo.
        </p>
        <label className="mt-1 flex items-center gap-3">
          <span className="w-24 shrink-0 font-mono text-[9px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Ancho cámaras</span>
          <input
            type="range"
            min={25}
            max={45}
            value={config.camPct}
            onChange={(e) => { setConfig((prev) => ({ ...prev, camPct: Number(e.target.value) })); setSucio(true) }}
            className="h-2 flex-1 cursor-pointer accent-[var(--ui-accent)]"
          />
          <span className="w-9 shrink-0 text-right font-mono text-[10px] text-[var(--ui-dim)]">{config.camPct}%</span>
        </label>
        {camAviso && <p className="font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{camAviso}</p>}
      </div>

      <div className="mt-3 flex flex-col gap-1.5">
        <span className="font-mono text-[9px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Tema del segmento</span>
        <input
          value={config.tema}
          onChange={(e) => { setConfig((prev) => ({ ...prev, tema: e.target.value })); setSucio(true) }}
          placeholder="Rotaciones y control de río"
          className="h-9 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 text-[12px] font-bold text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
        />
        <div className="flex flex-wrap gap-1.5">
          {MASCARAS_MESA.map((opcion) => (
            <button
              key={opcion.id}
              type="button"
              onClick={() => { setConfig((prev) => ({ ...prev, mascara: opcion.id })); setSucio(true) }}
              className={`rounded-md border px-2 py-1 font-mono text-[10px] font-black tracking-wide uppercase ${config.mascara === opcion.id ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-dim)] hover:text-[var(--ui-text)]'}`}
            >
              {opcion.etiqueta}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <span className="font-mono text-[9px] font-black tracking-widest text-[var(--ui-mute)] uppercase">Barras</span>
        {(['auto', 'manual'] as const).map((opcion) => (
          <button
            key={opcion}
            type="button"
            onClick={() => { setConfig((prev) => ({ ...prev, statsModo: opcion })); setSucio(true) }}
            className={`rounded-md border px-2.5 py-1 font-mono text-[10px] font-black tracking-wide uppercase ${config.statsModo === opcion ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-mute)] hover:text-[var(--ui-text)]'}`}
          >
            {opcion === 'auto' ? 'Automáticas' : 'Manuales'}
          </button>
        ))}
      </div>

      {config.statsModo === 'manual' && (
        <div className="mt-2 flex flex-col gap-1.5">
          {config.statsManual.map((fila, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                value={fila.nombre}
                onChange={(e) => editarStat(i, { nombre: e.target.value })}
                placeholder={`Barra ${i + 1}`}
                className="h-8 min-w-0 flex-1 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 font-mono text-[10px] text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
              />
              <input type="range" min={0} max={100} value={fila.valor} onChange={(e) => editarStat(i, { valor: Number(e.target.value) })} className="w-20 cursor-pointer accent-[var(--ui-accent)]" />
              <span className="w-9 shrink-0 text-right font-mono text-[10px] text-[var(--ui-dim)]">{fila.valor}%</span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button
          disabled={guardando}
          onClick={() => void guardar()}
          className="h-10 rounded-md bg-[var(--ui-accent)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
        >
          {guardando ? 'Guardando…' : sucio ? 'Guardar mesa' : 'Guardada'}
        </Button>
        <Button
          disabled={!connected || busy}
          variant="outline"
          onClick={() => void (async () => {
            await command('/api/obs/mesa-scene')
            await command('/api/obs/casters-scene')
          })()}
          className="h-10 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]"
        >
          {sceneReady && castersReady ? 'Verificar escenas' : 'Crear escenas'}
        </Button>
      </div>
      <Button
        disabled={!connected || busy || aplicando}
        variant="outline"
        onClick={() => void aplicarCamaras()}
        className="mt-2 h-10 w-full rounded-md border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-accent)] uppercase hover:brightness-105 disabled:opacity-40"
      >
        {aplicando ? 'Aplicando cámaras…' : 'Aplicar cámaras · mesa + casters'}
      </Button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <a
          href="/scenes/mesa.html"
          target="_blank"
          rel="noreferrer"
          className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)] hover:text-[var(--ui-text)]"
        >
          Mesa <ExternalLink className="size-3.5" />
        </a>
        <a
          href="/scenes/casters.html"
          target="_blank"
          rel="noreferrer"
          className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)] hover:text-[var(--ui-text)]"
        >
          Casters <ExternalLink className="size-3.5" />
        </a>
        <a
          href="/scenes/mesa.html?demo=1"
          target="_blank"
          rel="noreferrer"
          className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)] hover:text-[var(--ui-text)]"
        >
          Demo mesa <ExternalLink className="size-3.5" />
        </a>
        <a
          href="/scenes/casters.html?demo=1"
          target="_blank"
          rel="noreferrer"
          className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] font-mono text-[10px] font-black tracking-wider text-[var(--ui-dim)] uppercase hover:bg-[var(--ui-surface-3)] hover:text-[var(--ui-text)]"
        >
          Demo casters <ExternalLink className="size-3.5" />
        </a>
      </div>
    </section>
  )
}

