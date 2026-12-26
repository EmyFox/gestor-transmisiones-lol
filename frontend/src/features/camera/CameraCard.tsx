import { useEffect, useRef, useState } from 'react'
import { Camera } from 'lucide-react'

/**
 * Cámara / jugador seguido (CP-07).
 *
 * Distingue explícitamente:
 * - objetivo solicitado (`seguidoSolicitado`),
 * - cámara realmente confirmada por el cliente (`camara.confirmada`),
 * - modo automático nativo de LoL frente a seguimiento manual.
 *
 * La confirmación caduca: no se dibuja una cámara confirmada indefinidamente.
 * En modo automático no se afirma que una cámara esté fijada.
 */
export function CameraCard() {
  const [nombres, setNombres] = useState<string[]>([])
  const [actual, setActual] = useState('')
  const [auto, setAuto] = useState(true)
  const [confirmado, setConfirmado] = useState('')
  const confirmacionAt = useRef(0)
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [sinDatos, setSinDatos] = useState(false)
  const ocupadoRef = useRef(false)
  const revision = useRef(0)

  const consultar = async () => {
    if (ocupadoRef.current || document.hidden) return
    const consulta = revision.current
    try {
      const respuesta = await fetch('/api/lol/live', { cache: 'no-store' })
      if (!respuesta.ok) throw new Error()
      const datos = await respuesta.json()
      if (ocupadoRef.current || consulta !== revision.current) return
      const lista = datos.active
        ? [...(datos.teams?.blue?.players ?? []), ...(datos.teams?.red?.players ?? [])]
            .map((p: { name?: string }) => String(p.name || '')).filter(Boolean)
        : []
      setNombres(lista)
      setActual(String(datos.seguidoSolicitado || ''))
      setConfirmado(datos.camara?.confirmada === true ? String(datos.camara.nombre || '') : '')
      confirmacionAt.current = performance.now()
      setAuto(datos.seguidoAuto !== false)
      setSinDatos(false)
      setAviso(lista.length ? String(datos.seguimientoMotivo || '') : 'Sin partida en curso · abre el cliente de LoL')
    } catch {
      // Sin lectura válida no se conserva un roster ni una cámara confirmada.
      setNombres([])
      setActual('')
      setConfirmado('')
      setSinDatos(true)
      setAviso('No se pudo leer la partida. Revisa la API local.')
    }
  }

  useEffect(() => {
    void consultar()
    const t = window.setInterval(() => { void consultar() }, 1000)
    // La confirmación es un dato con caducidad, no un estado permanente.
    const caducidad = window.setInterval(() => {
      if (performance.now() - confirmacionAt.current > 3000) setConfirmado('')
    }, 500)
    return () => { window.clearInterval(t); window.clearInterval(caducidad) }
  }, [])

  const fijar = async (nombre: string) => {
    if (ocupadoRef.current) return
    ocupadoRef.current = true
    revision.current += 1
    setOcupado(true)
    setAviso('')
    try {
      const respuesta = await fetch('/api/lol/seguido', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre }),
      })
      const datos = await respuesta.json()
      if (!datos.ok) throw new Error(datos.motivo || 'No se confirmó el seguimiento.')
      setAuto(datos.auto !== false)
      setActual(String(datos.nombre || ''))
      setConfirmado(datos.camara?.confirmada === true ? String(datos.camara.nombre || '') : '')
      confirmacionAt.current = performance.now()
      const cam = datos.camara || {}
      if (cam.ok === false) setAviso(cam.motivo || 'La cámara no se pudo fijar.')
    } catch (error) {
      setConfirmado('')
      setAviso(error instanceof Error ? error.message : 'No se pudo fijar al jugador.')
    } finally { ocupadoRef.current = false; setOcupado(false) }
  }

  const cambiarAuto = async (siguiente: boolean) => {
    if (ocupadoRef.current) return
    ocupadoRef.current = true
    revision.current += 1
    setOcupado(true)
    setAviso('')
    try {
      const respuesta = await fetch('/api/lol/seguido', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ auto: siguiente }),
      })
      const datos = await respuesta.json()
      if (!datos.ok) throw new Error(datos.motivo || 'No se confirmó el modo de cámara.')
      setAuto(datos.auto !== false)
      setActual(String(datos.nombre || ''))
      // En automático manda el cliente: no se dibuja una cámara confirmada.
      setConfirmado(siguiente ? '' : (datos.camara?.confirmada === true ? String(datos.camara.nombre || '') : ''))
      confirmacionAt.current = performance.now()
      const cam = datos.camara || {}
      if (cam.ok === false && siguiente) setAviso(cam.motivo || 'No se pudo soltar la cámara.')
    } catch (error) {
      setConfirmado('')
      setAviso(error instanceof Error ? error.message : 'No se pudo cambiar el modo.')
    } finally { ocupadoRef.current = false; setOcupado(false) }
  }

  const estadoCamara = auto
    ? 'Automático · cámara dirigida por LoL'
    : confirmado
      ? `Manual · siguiendo a ${confirmado} · confirmado`
      : 'Manual · seguimiento sin confirmar'

  return (
    <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3.5">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]">
          <Camera className="size-4" />
        </div>
        <div className="flex-1">
          <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Jugador en cámara</h2>
          <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">
            {sinDatos ? 'Sin datos de partida · reintentando' : estadoCamara}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Modo del jugador en cámara">
        {([true, false] as const).map((opcion) => (
          <button
            key={opcion ? 'auto' : 'manual'}
            type="button"
            disabled={ocupado}
            aria-pressed={auto === opcion}
            onClick={() => void cambiarAuto(opcion)}
            className={`h-9 rounded-md border font-mono text-[10px] font-black tracking-wider uppercase ${auto === opcion ? 'border-[var(--ui-accent-soft-strong)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-dim)] hover:text-[var(--ui-text)]'}`}
          >
            {opcion ? 'Automático' : 'Manual'}
          </button>
        ))}
      </div>

      <p className="console-help">Automático deja que LoL dirija la cámara. Manual mantiene al jugador que elijas.</p>
      {!auto && (nombres.length > 0 ? (
        <select
          disabled={ocupado || sinDatos}
          value={actual}
          aria-label="Jugador en cámara"
          onChange={(e) => void fijar(e.target.value)}
          className="mt-2 h-9 w-full rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 text-xs font-bold text-[var(--ui-text)]"
        >
          <option value="">— sin fijar —</option>
          {nombres.map((nombre) => (
            <option key={nombre} value={nombre}>{nombre}</option>
          ))}
        </select>
      ) : (
        <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-mute)] uppercase">Sin partida en curso para elegir jugador.</p>
      ))}
      {!auto && nombres.length > 0 && (
        <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-mute)] uppercase">
          Al elegir, la cámara del cliente se pega al jugador. «Sin fijar» la suelta.
        </p>
      )}
      {ocupado && <p role="status" className="console-help">Aplicando cámara…</p>}
      {aviso && <p role="status" aria-live="polite" className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{aviso}</p>}
    </section>
  )
}
