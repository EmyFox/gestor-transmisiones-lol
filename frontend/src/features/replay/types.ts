/** Contrato de eventos de `/api/lol/live` y utilidades de presentación. */

export interface Ficha {
  nombre: string
  campeon: string
  clave: string
}

export interface EventoLol {
  id: number
  tipo: string
  tiempo: number
  lado?: string | null
  asesino?: Ficha
  victima?: Ficha
  dragon?: string
  etiqueta?: string
  robado?: boolean
  racha?: number
}

export const TIPOS_REPETIBLES: Record<string, string> = {
  kill: 'Eliminación',
  primera_sangre: 'Primera sangre',
  multikill: 'Multikill',
  ace: 'Ace',
  dragon: 'Dragón',
  baron: 'Barón',
  herald: 'Heraldo',
  grubs: 'Crías',
  torre: 'Torre',
  inhibidor: 'Inhibidor',
}

export type Grupo = 'kills' | 'epicas' | 'estructuras'

export const GRUPO_DE: Record<string, Grupo> = {
  kill: 'kills', primera_sangre: 'kills', multikill: 'kills', ace: 'kills',
  dragon: 'epicas', baron: 'epicas', herald: 'epicas', grubs: 'epicas',
  torre: 'estructuras', inhibidor: 'estructuras',
}

export const FILTROS: { id: 'todo' | Grupo; label: string }[] = [
  { id: 'todo', label: 'Todo' },
  { id: 'kills', label: 'Kills' },
  { id: 'epicas', label: 'Épicas' },
  { id: 'estructuras', label: 'Estructuras' },
]

export const DRAGONES: Record<string, string> = {
  Fire: 'Fuego', Earth: 'Tierra', Water: 'Agua', Air: 'Aire',
  Hextech: 'Hextech', Chemtech: 'Quimtech', Elder: 'Ancestral',
}

export const COLOR_DRAGON: Record<string, string> = {
  Fire: '#e5533d', Earth: '#b08968', Water: '#4aa3df', Air: '#a8d5e2',
  Hextech: '#3fd0d4', Chemtech: '#7bd389', Elder: '#9b59b6',
}

export const TONO_TIPO: Record<string, string> = {
  primera_sangre: '#b91c1c', multikill: '#b45309', ace: '#b45309',
  dragon: '#e5533d', baron: '#7c3aed', herald: '#6d28d9', grubs: '#0f766e',
  torre: '#64748b', inhibidor: '#b91c1c',
}

export const reloj = (segundos: number) => {
  const s = Math.max(0, Math.floor(segundos))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function tituloEvento(evento: EventoLol) {
  if (evento.tipo === 'multikill') return `${evento.etiqueta || 'Multi'} kill`
  if (evento.tipo === 'dragon') return `Dragón de ${DRAGONES[evento.dragon || ''] || 'dragón'}`
  return TIPOS_REPETIBLES[evento.tipo] || evento.tipo
}

export function detalleEvento(evento: EventoLol) {
  const asesino = evento.asesino?.nombre
  const victima = evento.victima?.nombre
  if (victima) return `${asesino || '—'} ▸ ${victima}`
  if (asesino) return asesino
  return evento.lado === 'red' ? 'Equipo rojo' : evento.lado === 'blue' ? 'Equipo azul' : ''
}

export function esFiltroValido(valor: unknown): valor is 'todo' | Grupo {
  return valor === 'todo' || valor === 'kills' || valor === 'epicas' || valor === 'estructuras'
}
