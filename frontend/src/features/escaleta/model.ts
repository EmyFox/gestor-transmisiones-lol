/** Escaleta de sesión: cues ordenados, sin relación con roster ni resultados. */

export type EstadoCue = 'pendiente' | 'listo' | 'al-aire' | 'hecho'

export interface Cue {
  id: string
  titulo: string
  tipo: string
  duracionSeg: number
  notas: string
  estado: EstadoCue
}

export interface EscaletaDoc {
  version: number
  nombre: string
  actualizado: string
  cues: Cue[]
}

export const ESQUEMA = 1
const CLAVE = 'fox-escaleta'

export const nuevoId = () =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
    ? crypto.randomUUID()
    : `cue-${Date.now()}-${Math.random().toString(16).slice(2)}`

export const cueVacio = (): Cue => ({
  id: nuevoId(),
  titulo: '',
  tipo: 'Escena',
  duracionSeg: 60,
  notas: '',
  estado: 'pendiente',
})

export const documentoVacio = (): EscaletaDoc => ({
  version: ESQUEMA,
  nombre: 'Sesión sin nombre',
  actualizado: new Date().toISOString(),
  cues: [],
})

function normalizarCue(crudo: unknown): Cue | null {
  if (!crudo || typeof crudo !== 'object') return null
  const c = crudo as Partial<Cue>
  if (typeof c.titulo !== 'string') return null
  const estados: EstadoCue[] = ['pendiente', 'listo', 'al-aire', 'hecho']
  return {
    id: typeof c.id === 'string' && c.id ? c.id : nuevoId(),
    titulo: c.titulo,
    tipo: typeof c.tipo === 'string' ? c.tipo : 'Escena',
    duracionSeg: Math.max(0, Math.min(24 * 3600, Number(c.duracionSeg) || 0)),
    notas: typeof c.notas === 'string' ? c.notas : '',
    estado: estados.includes(c.estado as EstadoCue) ? (c.estado as EstadoCue) : 'pendiente',
  }
}

/** Valida un documento importado. Devuelve el documento o un error legible. */
export function validarDocumento(crudo: unknown): { doc: EscaletaDoc } | { error: string } {
  if (!crudo || typeof crudo !== 'object') return { error: 'El archivo no contiene un objeto JSON válido.' }
  const datos = crudo as Partial<EscaletaDoc>
  if (datos.version !== ESQUEMA) return { error: `Versión de esquema no soportada: ${String(datos.version ?? 'sin versión')}.` }
  if (!Array.isArray(datos.cues)) return { error: 'Falta la lista de cues.' }
  const cues = datos.cues.map(normalizarCue)
  if (cues.some((c) => c === null)) return { error: 'Hay cues con forma inválida.' }
  const lista = cues.filter((c): c is Cue => c !== null)
  if (new Set(lista.map((c) => c.id)).size !== lista.length) return { error: 'La escaleta tiene identificadores repetidos.' }
  return {
    doc: {
      version: ESQUEMA,
      nombre: typeof datos.nombre === 'string' ? datos.nombre : 'Sesión importada',
      actualizado: new Date().toISOString(),
      cues: lista,
    },
  }
}

export function leerEscaleta(): EscaletaDoc {
  try {
    const crudo = localStorage.getItem(CLAVE)
    if (!crudo) return documentoVacio()
    const validado = validarDocumento(JSON.parse(crudo))
    return 'doc' in validado ? validado.doc : documentoVacio()
  } catch {
    return documentoVacio()
  }
}

export function guardarEscaleta(doc: EscaletaDoc): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ ...doc, actualizado: new Date().toISOString() }))
  } catch {
    // Sin almacenamiento: la sesión vive en memoria.
  }
}

export const duracionTotal = (cues: Cue[]) => cues.reduce((total, cue) => total + Math.max(0, cue.duracionSeg), 0)

export function reloj(segundos: number): string {
  const s = Math.max(0, Math.round(segundos))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
