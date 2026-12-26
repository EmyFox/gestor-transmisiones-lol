/**
 * Clasificación de escenas de OBS para el show.
 *
 * `OBS FOX | Paneles` es infraestructura: aloja los paneles operativos y no debe
 * llegar a previa ni programa (ni por clic, ni por atajo, ni por endpoint).
 * El backend rechaza esas órdenes; aquí se ocultan para que ni siquiera se
 * ofrezcan como destino.
 */
const INTERNAL_PATTERNS: RegExp[] = [/^OBS FOX \| Panel/i]

export function isInternalScene(name: string): boolean {
  return INTERNAL_PATTERNS.some((patron) => patron.test(name.trim()))
}

/** Escenas que pueden prepararse o tomarse, conservando el orden recibido. */
export function showScenes(scenes: string[] | undefined | null, internal: string[] = []): string[] {
  return (scenes ?? []).filter((name) => !isInternalScene(name) && !internal.includes(name))
}

/** Escenas presentes en OBS que no son del set ni internas: requieren clasificación. */
export function foreignScenes(scenes: string[] | undefined | null, base: string[] = [], internal: string[] = []): string[] {
  const conocidas = new Set([...base, ...internal])
  return (scenes ?? []).filter((name) => !isInternalScene(name) && !conocidas.has(name))
}
