/** Modelo compartido de equipos, plantillas y roster (CP-09). */

export interface JugadorHud {
  nombre: string
  apodo: string
  rol?: string
  pais?: string
}

export interface EquipoHud {
  nombre: string
  siglas: string
  logo: string
  color: string
  entrenador: string
  entrenadorFoto: string
  jugadores: JugadorHud[]
  equipoId?: number | null
}

export interface PatrocinadorHud {
  nombre: string
  logo: string
}

export type FichaDirectorio = {
  id?: number
  nick: string
  nombre: string
  alias: string
  foto: string
  rol?: string
  pais?: string
  cuenta?: string
}

export type Slots = {
  titulares: Record<string, FichaDirectorio | null>
  suplentes: FichaDirectorio[]
}

export interface EquipoGuardado {
  id: number
  nombre: string
  siglas: string
  logo: string
  color: string
  region: string
  entrenador: string
  entrenadorFoto: string
  roster: Slots
}

export interface EquipoResumen {
  id: number
  nombre: string
  siglas: string
  logo: string
  color: string
}


export const ROLES = ['TOP', 'JUN', 'MID', 'BOT', 'SUP']

export const ETIQUETA_ROL: Record<string, string> = { TOP: 'Top', JUN: 'Jungla', MID: 'Mid', BOT: 'Bot', SUP: 'Soporte' }

export const patroVacio = (): PatrocinadorHud[] =>
  [0, 1, 2, 3].map(() => ({ nombre: '', logo: '' }))

/* ── Plantilla: titulares por rol y banquillo ── */

export const slotsVacio = (): Slots => ({
  titulares: Object.fromEntries(ROLES.map((rol) => [rol, null])) as Record<string, FichaDirectorio | null>,
  suplentes: [],
})

export const equipoVacio = (): EquipoGuardado => ({
  id: 0,
  nombre: '',
  siglas: '',
  logo: '',
  color: '',
  region: '',
  entrenador: '',
  entrenadorFoto: '',
  roster: slotsVacio(),
})

export const idsDeSlots = (slots: Slots): number[] =>
  [...ROLES.map((rol) => slots.titulares[rol]?.id), ...slots.suplentes.map((s) => s.id)]
    .filter((id): id is number => typeof id === 'number')

export const quitarDeSlots = (slots: Slots, id?: number): Slots => {
  if (typeof id !== 'number') return slots
  const titulares = { ...slots.titulares }
  for (const rol of ROLES) if (titulares[rol]?.id === id) titulares[rol] = null
  return { titulares, suplentes: slots.suplentes.filter((s) => s.id !== id) }
}

export const asignarRol = (slots: Slots, rol: string, ficha: FichaDirectorio | null): Slots => {
  const base = quitarDeSlots(slots, ficha?.id)
  return { titulares: { ...base.titulares, [rol]: ficha }, suplentes: base.suplentes }
}

export const intercambiarRoles = (slots: Slots, a: string, b: string): Slots => ({
  titulares: { ...slots.titulares, [a]: slots.titulares[b] ?? null, [b]: slots.titulares[a] ?? null },
  suplentes: slots.suplentes,
})

export const aBanquillo = (slots: Slots, rol: string): Slots => {
  const jugador = slots.titulares[rol]
  if (!jugador) return slots
  const suplentes = slots.suplentes.some((s) => s.id === jugador.id) ? slots.suplentes : [...slots.suplentes, jugador]
  return { titulares: { ...slots.titulares, [rol]: null }, suplentes }
}

export const subirDelBanquillo = (slots: Slots, indice: number, rol: string): Slots => {
  const jugador = slots.suplentes[indice]
  if (!jugador) return slots
  const suplentes = slots.suplentes.filter((_, i) => i !== indice)
  const anterior = slots.titulares[rol] ?? null
  return {
    titulares: { ...slots.titulares, [rol]: jugador },
    suplentes: anterior ? [...suplentes, anterior] : suplentes,
  }
}

export const agregarSuplente = (slots: Slots, ficha: FichaDirectorio): Slots => {
  const base = quitarDeSlots(slots, ficha.id)
  return { titulares: base.titulares, suplentes: [...base.suplentes, ficha] }
}

export const rosterAIds = (roster: Slots) => ({
  titulares: Object.fromEntries(ROLES.map((rol) => [rol, roster.titulares[rol]?.id ?? null])),
  suplentes: roster.suplentes.map((s) => s.id).filter((id): id is number => typeof id === 'number'),
})

export const normalizarSlots = (crudo: unknown): Slots => {
  const datos = (crudo || {}) as { titulares?: Record<string, FichaDirectorio | null>; suplentes?: FichaDirectorio[] }
  const titulares = Object.fromEntries(
    ROLES.map((rol) => [rol, datos.titulares?.[rol] ?? null]),
  ) as Record<string, FichaDirectorio | null>
  const suplentes = Array.isArray(datos.suplentes) ? datos.suplentes.filter((s) => s && s.id) : []
  return { titulares, suplentes }
}

