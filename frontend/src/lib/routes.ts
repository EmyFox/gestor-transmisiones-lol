/** Rutas de la consola: navegación real, con historial y deep links. */

export type Section =
  | 'general'
  | 'escaleta'
  | 'preflight'
  | 'equipos'
  | 'enfrentamiento'
  | 'jugadores'
  | 'apis'
  | 'pantallas'
  | 'torneo'
  | 'config'

export const SECTION_PATHS: Record<Section, string> = {
  general: '/',
  escaleta: '/escaleta',
  preflight: '/preflight',
  equipos: '/equipos',
  enfrentamiento: '/enfrentamiento',
  jugadores: '/jugadores',
  apis: '/apis',
  pantallas: '/pantallas',
  torneo: '/torneo',
  config: '/config',
}

export const SECTION_NAMES: Record<Section, string> = {
  general: 'Cabina',
  escaleta: 'Escaleta',
  preflight: 'Comprobación previa',
  equipos: 'Equipos',
  enfrentamiento: 'Enfrentamiento',
  jugadores: 'Jugadores',
  apis: 'Conexiones',
  pantallas: 'Escenas y paneles',
  torneo: 'Torneo',
  config: 'Configuración',
}

const POR_RUTA = new Map(
  (Object.entries(SECTION_PATHS) as [Section, string][]).map(([seccion, ruta]) => [ruta, seccion]),
)

// Alias heredados: conservan URLs anteriores sin duplicar secciones.
POR_RUTA.set('/conexiones', 'apis')
POR_RUTA.set('/escenas', 'pantallas')

/** Acepta `/equipos/` además de `/equipos`. */
export function sectionFromPath(pathname: string): Section | null {
  const ruta = pathname.replace(/\/+$/, '') || '/'
  return POR_RUTA.get(ruta) ?? null
}

export function pathForSection(section: Section): string {
  return SECTION_PATHS[section]
}
