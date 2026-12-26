/** Tipos del cuadro de torneo (CP-09). */

import type { EquipoResumen } from '@/features/equipos/model'

export interface PartidoTorneo {
  id: string
  bo: number
  bye: boolean
  jugable: boolean
  actual: boolean
  a: EquipoResumen | null
  b: EquipoResumen | null
  ganador: number | null
}

export interface RondaTorneo {
  indice: number
  nombre: string
  partidos: PartidoTorneo[]
}

export interface TorneoGuardado {
  id: number
  nombre: string
  tamano: number
  equipos: (EquipoResumen | null)[]
  boPorRonda: number[]
  actual: string
  campeon: EquipoResumen | null
  rondas: RondaTorneo[]
}

