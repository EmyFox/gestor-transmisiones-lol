import { useEffect, useState } from 'react'
import { Radio } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CAMPO, esVideo } from '@/lib/ui'
import { BotonSubir } from '@/features/equipos/components'
import { patroVacio, type PatrocinadorHud } from '@/features/equipos/model'

export function PatrociniosEditor() {
  const [config, setConfig] = useState<Record<string, unknown> | null>(null)
  const [patros, setPatros] = useState<PatrocinadorHud[]>(patroVacio())
  const [patroSec, setPatroSec] = useState(8)
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'guardando' | 'guardado' | 'error'>('cargando')

  useEffect(() => {
    let vivo = true
    fetch('/api/hud', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((datos) => {
        if (!vivo || !datos) return
        setConfig(datos)
        const lista = Array.isArray(datos.patrocinadores) ? datos.patrocinadores : []
        setPatros(patroVacio().map((_, i) => ({ nombre: String(lista[i]?.nombre || ''), logo: String(lista[i]?.logo || '') })))
        setPatroSec(Number(datos.patroSec) >= 3 ? Number(datos.patroSec) : 8)
        setEstado('listo')
      })
      .catch(() => { if (vivo) setEstado('error') })
    return () => { vivo = false }
  }, [])

  const guardar = async () => {
    if (!config) return
    setEstado('guardando')
    try {
      const r = await fetch('/api/hud', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...config, patrocinadores: patros.filter((p) => p.nombre || p.logo), patroSec }),
      })
      if (!r.ok) throw new Error()
      setEstado('guardado')
    } catch {
      setEstado('error')
    }
  }

  const setPatro = (indice: number, valor: PatrocinadorHud) => {
    const lista = patroVacio().map((hueco, i) => patros[i] || hueco)
    lista[indice] = valor
    setPatros(lista)
  }

  return (
    <section className="mt-4 max-w-3xl rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Radio className="size-4" /></div>
          <div>
            <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Patrocinadores del HUD</h2>
            <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Panel inferior izquierdo del gameplay</p>
          </div>
        </div>
        <label className="flex items-center gap-2 font-mono text-[10px] font-black tracking-widest text-[var(--ui-mute)] uppercase">
          Rotación
          <input
            type="number"
            min={3}
            max={60}
            value={patroSec}
            onChange={(e) => setPatroSec(Number(e.target.value) || 8)}
            className="h-9 w-16 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 text-center text-sm text-[var(--ui-text)] outline-none focus:border-[var(--ui-accent)]"
          />
          s
        </label>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((indice) => {
          const patro = patros[indice] || { nombre: '', logo: '' }
          return (
            <div key={indice} className="flex items-center gap-2.5 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-2.5">
              <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)]">
                {patro.logo ? (
                  esVideo(patro.logo) ? (
                    <video src={patro.logo} muted autoPlay loop playsInline className="size-full object-cover" />
                  ) : (
                    <img src={patro.logo} alt="" className="size-full object-contain" />
                  )
                ) : (
                  <span className="font-mono text-[10px] text-[var(--ui-mute)]">{indice + 1}</span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <input
                  className={`h-9 ${CAMPO}`}
                  value={patro.nombre}
                  maxLength={28}
                  placeholder={`Patrocinador ${indice + 1}`}
                  onChange={(e) => setPatro(indice, { ...patro, nombre: e.target.value })}
                />
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    className={`h-9 font-mono text-[11px] ${CAMPO}`}
                    value={patro.logo}
                    placeholder="/scenes/logos/patro.png o .mp4"
                    onChange={(e) => setPatro(indice, { ...patro, logo: e.target.value })}
                  />
                  <BotonSubir
                    lado="patro"
                    formatos="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,video/mp4,video/webm"
                    onSubida={(url) => setPatro(indice, { ...patro, logo: url })}
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button
          disabled={estado === 'guardando' || !config}
          onClick={() => void guardar()}
          className="h-10 rounded-md bg-[var(--ui-accent)] px-4 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
        >
          Guardar patrocinadores
        </Button>
        <span className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">
          {estado === 'cargando' && 'cargando…'}
          {estado === 'guardando' && 'guardando…'}
          {estado === 'guardado' && 'guardado'}
          {estado === 'error' && 'no se pudo guardar'}
        </span>
      </div>
      <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-mute)] uppercase">
        Rotan cada {patroSec} s junto al cuadro de información en vivo. Acepta imágenes o videos (mp4/webm); los vacíos se ignoran.
      </p>
    </section>
  )
}

/* ────────────────────────────── Análisis pre game ────────────────────────────── */


export function CintaCard() {
  const [config, setConfig] = useState<Record<string, unknown> | null>(null)
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'guardando' | 'guardado' | 'error'>('cargando')

  useEffect(() => {
    let vivo = true
    fetch('/api/hud', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((datos) => {
        if (!vivo || !datos) return
        setConfig(datos)
        setTexto((Array.isArray(datos.cinta) ? datos.cinta : []).join('\n'))
        setEstado('listo')
      })
      .catch(() => { if (vivo) setEstado('error') })
    return () => { vivo = false }
  }, [])

  const frases = texto.split('\n').map((t) => t.trim()).filter(Boolean).slice(0, 12)

  const guardar = async () => {
    if (!config) return
    setEstado('guardando')
    try {
      const respuesta = await fetch('/api/hud', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...config, cinta: frases }),
      })
      if (!respuesta.ok) throw new Error()
      setConfig({ ...config, cinta: frases })
      setEstado('guardado')
    } catch {
      setEstado('error')
    }
  }

  return (
    <section className="mt-4 max-w-3xl rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"><Radio className="size-4" /></div>
        <div className="flex-1">
          <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Footer de las escenas</h2>
          <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">Cinta inferior · {frases.length} frases</p>
        </div>
      </div>

      <p className="mt-3 text-[12px] leading-relaxed text-[var(--ui-dim)]">
        Una frase por línea. Se repite en bucle en la cinta inferior de <b className="text-[var(--ui-text)]">todas las escenas</b>: redes, hashtag del torneo, patrocinador, stage, ticker corto… Si lo dejas vacío, cada escena usa su texto propio.
      </p>

      <textarea
        className="mt-2.5 h-28 w-full resize-y rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-3 py-2 text-sm text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder={'@anahuac.esports\n#AnahuacEsports\nPatrocinador\nStage League of Legends'}
        spellCheck={false}
      />

      <div className="mt-2 flex items-center gap-2 overflow-hidden rounded-md bg-[var(--ui-accent)] px-3 py-2">
        <span className="truncate font-mono text-[10px] font-black tracking-[0.2em] text-[var(--ui-accent-ink)] uppercase">
          {frases.length ? frases.join('  —  ') : 'sin frases personalizadas'}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Button
          disabled={estado === 'guardando' || !config}
          onClick={() => void guardar()}
          className="h-10 rounded-md bg-[var(--ui-accent)] px-4 font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
        >
          Guardar cinta
        </Button>
        <span className="font-mono text-[10px] tracking-widest text-[var(--ui-mute)] uppercase">
          {estado === 'cargando' && 'cargando…'}
          {estado === 'guardando' && 'guardando…'}
          {estado === 'guardado' && 'guardado'}
          {estado === 'error' && 'no se pudo guardar'}
        </span>
      </div>
    </section>
  )
}

