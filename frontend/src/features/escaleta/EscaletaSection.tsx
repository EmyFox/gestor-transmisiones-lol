import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Download, ListChecks, Plus, Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-context'
import { CAMPO } from '@/lib/ui'
import {
  cueVacio,
  duracionTotal,
  guardarEscaleta,
  leerEscaleta,
  reloj,
  validarDocumento,
  type Cue,
  type EstadoCue,
  type EscaletaDoc,
} from './model'

const TIPOS = ['Escena', 'Comentario', 'Repetición', 'Publicidad', 'Pausa', 'Otro']

const ESTADOS: { id: EstadoCue; label: string }[] = [
  { id: 'pendiente', label: 'Pendiente' },
  { id: 'listo', label: 'Listo' },
  { id: 'al-aire', label: 'En aire (nota)' },
  { id: 'hecho', label: 'Hecho' },
]

const CLASE_ESTADO: Record<EstadoCue, string> = {
  pendiente: 'border-[var(--ui-border)] bg-[var(--ui-idle-bg)] text-[var(--ui-mute)]',
  listo: 'border-[var(--ui-prev-bd)] bg-[var(--ui-prev-bg)] text-[var(--ui-prev-ink)]',
  'al-aire': 'border-[var(--ui-live-bd)] bg-[var(--ui-live-bg)] text-[var(--ui-live-ink)]',
  hecho: 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-dim)]',
}

/**
 * Escaleta de la sesión (CP-11).
 *
 * Organiza el show y persiste en el navegador. **No emite órdenes**: avanzar un
 * cue, marcarlo listo o «en aire» no cambia escena, previa ni programa. El
 * estado «en aire» es una anotación de la escaleta, no el PGM de OBS.
 */
export function EscaletaSection() {
  const confirmar = useConfirm()
  const [doc, setDoc] = useState<EscaletaDoc>(() => leerEscaleta())
  const [aviso, setAviso] = useState('')
  const [importando, setImportando] = useState(false)
  const archivo = useRef<HTMLInputElement>(null)

  useEffect(() => { guardarEscaleta(doc) }, [doc])

  const actualizar = (cambios: Partial<EscaletaDoc>) => setDoc((prev) => ({ ...prev, ...cambios }))
  const actualizarCue = (id: string, cambios: Partial<Cue>) =>
    setDoc((prev) => ({ ...prev, cues: prev.cues.map((cue) => cue.id === id ? { ...cue, ...cambios } : cue) }))

  const agregar = (indice?: number) => {
    const cue = cueVacio()
    setDoc((prev) => {
      const cues = [...prev.cues]
      cues.splice(indice ?? cues.length, 0, cue)
      return { ...prev, cues }
    })
    setAviso('Cue añadido. Edita título y duración; no se envió nada a OBS.')
  }

  const mover = (indice: number, delta: number) => {
    setDoc((prev) => {
      const destino = indice + delta
      if (destino < 0 || destino >= prev.cues.length) return prev
      const cues = [...prev.cues]
      ;[cues[indice], cues[destino]] = [cues[destino], cues[indice]]
      return { ...prev, cues }
    })
  }

  const borrar = async (cue: Cue) => {
    if (!(await confirmar({
      title: `¿Quitar «${cue.titulo || 'cue sin título'}» de la escaleta?`,
      description: 'Solo se elimina de esta sesión de escaleta. No afecta a OBS, al roster ni a resultados.',
      confirmLabel: 'Quitar cue',
      danger: true,
    }))) return
    setDoc((prev) => ({ ...prev, cues: prev.cues.filter((c) => c.id !== cue.id) }))
  }

  const exportar = () => {
    const datos = JSON.stringify({ ...doc, actualizado: new Date().toISOString() }, null, 2)
    const blob = new Blob([datos], { type: 'application/json' })
    const enlace = document.createElement('a')
    enlace.href = URL.createObjectURL(blob)
    enlace.download = `escaleta-${new Date().toISOString().slice(0, 10)}.json`
    enlace.click()
    URL.revokeObjectURL(enlace.href)
    setAviso('Escaleta exportada. Revisa que no incluya datos que no quieras compartir.')
  }

  const importar = async (archivoElegido: File | undefined) => {
    if (!archivoElegido) return
    setAviso('')
    try {
      const texto = await archivoElegido.text()
      const resultado = validarDocumento(JSON.parse(texto))
      if ('error' in resultado) { setAviso(resultado.error); return }
      if (!(await confirmar({
        title: '¿Reemplazar la escaleta actual?',
        description: `El archivo trae ${resultado.doc.cues.length} cues. La escaleta actual de esta sesión se descarta.`,
        confirmLabel: 'Importar y reemplazar',
        danger: true,
      }))) return
      setDoc(resultado.doc)
      setAviso('Escaleta importada y validada.')
    } catch {
      setAviso('No se pudo leer el archivo JSON.')
    } finally {
      setImportando(false)
      if (archivo.current) archivo.current.value = ''
    }
  }

  const total = duracionTotal(doc.cues)

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
      <div className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-accent)] uppercase">OBS FOX / Operación</div>
      <h1 className="mt-1.5 text-3xl font-black text-[var(--ui-text)]">Escaleta</h1>
      <p className="mt-1 max-w-2xl text-sm text-[var(--ui-dim)]">
        Orden del show y notas de sesión. Organizar la escaleta no cambia escenas ni emite órdenes.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          aria-label="Nombre de la sesión"
          value={doc.nombre}
          onChange={(e) => actualizar({ nombre: e.target.value })}
          className={`${CAMPO} max-w-xs`}
        />
        <span className="rounded border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 py-1 font-mono text-[10px] tracking-wider text-[var(--ui-dim)] uppercase">
          {doc.cues.length} cues · {reloj(total)} estimado
        </span>
        <Button onClick={() => agregar()} className="h-10 rounded-md bg-[var(--ui-accent)] px-3 font-mono text-[11px] font-black tracking-wider text-[var(--ui-accent-ink)] uppercase">
          <Plus className="size-4" /> Añadir cue
        </Button>
        <Button variant="outline" onClick={exportar} className="h-10 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-3 font-mono text-[11px] font-black tracking-wider uppercase">
          <Download className="size-4" /> Exportar
        </Button>
        <Button variant="outline" onClick={() => { setImportando(true); archivo.current?.click() }} className="h-10 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-3 font-mono text-[11px] font-black tracking-wider uppercase">
          <Upload className="size-4" /> Importar
        </Button>
        <input ref={archivo} type="file" accept="application/json" className="hidden" onChange={(e) => void importar(e.target.files?.[0])} />
      </div>

      {aviso && <p role="status" aria-live="polite" className="mt-3 max-w-3xl rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-3 py-2 text-[12px] text-[var(--ui-dim)]">{aviso}</p>}
      {importando && <p className="mt-2 font-mono text-[10px] text-[var(--ui-mute)] uppercase">Selecciona un JSON exportado por esta escaleta…</p>}

      <div className="mt-4 flex max-w-4xl flex-col gap-2">
        {doc.cues.length === 0 && (
          <div className="rounded-xl border border-dashed border-[var(--ui-border-strong)] p-6 text-center text-sm text-[var(--ui-mute)]">
            Sin cues todavía. Añade el primero; la escaleta se guarda en este navegador.
          </div>
        )}
        {doc.cues.map((cue, indice) => (
          <div key={cue.id} className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="grid size-8 place-items-center rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] font-mono text-[11px] font-black text-[var(--ui-dim)]">{indice + 1}</span>
              <input
                aria-label={`Título del cue ${indice + 1}`}
                value={cue.titulo}
                placeholder="Título del cue"
                onChange={(e) => actualizarCue(cue.id, { titulo: e.target.value })}
                className={`${CAMPO} min-w-[180px] flex-1`}
              />
              <select
                aria-label={`Tipo del cue ${indice + 1}`}
                value={cue.tipo}
                onChange={(e) => actualizarCue(cue.id, { tipo: e.target.value })}
                className="h-10 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 text-xs font-bold text-[var(--ui-text)]"
              >
                {TIPOS.map((tipo) => <option key={tipo} value={tipo}>{tipo}</option>)}
              </select>
              <input
                aria-label={`Duración en segundos del cue ${indice + 1}`}
                type="number"
                min={0}
                value={cue.duracionSeg}
                onChange={(e) => actualizarCue(cue.id, { duracionSeg: Number(e.target.value) })}
                className="h-10 w-24 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 font-mono text-xs text-[var(--ui-text)]"
              />
              <span className={`rounded border px-2 py-1 font-mono text-[10px] font-black tracking-wider uppercase ${CLASE_ESTADO[cue.estado]}`}>{cue.estado}</span>
              <div className="flex items-center gap-1">
                <button type="button" aria-label={`Subir cue ${indice + 1}`} disabled={indice === 0} onClick={() => mover(indice, -1)} className="grid size-8 place-items-center rounded border border-[var(--ui-border)] text-[var(--ui-dim)] hover:text-[var(--ui-text)] disabled:opacity-40"><ChevronUp className="size-3.5" /></button>
                <button type="button" aria-label={`Bajar cue ${indice + 1}`} disabled={indice === doc.cues.length - 1} onClick={() => mover(indice, 1)} className="grid size-8 place-items-center rounded border border-[var(--ui-border)] text-[var(--ui-dim)] hover:text-[var(--ui-text)] disabled:opacity-40"><ChevronDown className="size-3.5" /></button>
                <button type="button" aria-label={`Quitar cue ${indice + 1}`} onClick={() => void borrar(cue)} className="grid size-8 place-items-center rounded border border-[var(--ui-border)] text-[var(--ui-dim)] hover:text-[#ff8b8b]"><Trash2 className="size-3.5" /></button>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <textarea
                aria-label={`Notas del cue ${indice + 1}`}
                value={cue.notas}
                placeholder="Notas para el operador (no se envían a OBS)"
                rows={1}
                onChange={(e) => actualizarCue(cue.id, { notas: e.target.value })}
                className="min-h-10 min-w-[220px] flex-1 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 py-2 text-xs text-[var(--ui-text)]"
              />
              <div className="flex flex-wrap gap-1" role="group" aria-label={`Estado del cue ${indice + 1}`}>
                {ESTADOS.map((estado) => (
                  <button
                    key={estado.id}
                    type="button"
                    aria-pressed={cue.estado === estado.id}
                    onClick={() => actualizarCue(cue.id, { estado: estado.id })}
                    className={`rounded border px-2 py-1 font-mono text-[10px] font-black tracking-wide uppercase ${cue.estado === estado.id ? CLASE_ESTADO[estado.id] : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-mute)] hover:text-[var(--ui-text)]'}`}
                  >
                    {estado.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))}
        {doc.cues.length > 0 && (
          <p className="flex items-center gap-2 font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">
            <ListChecks className="size-3.5" /> Guardado en este navegador · «en aire» es una nota, no el PGM de OBS
          </p>
        )}
      </div>
    </div>
  )
}
