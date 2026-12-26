/**
 * Borradores de preparación por sesión de pestaña.
 *
 * Se guardan en `sessionStorage`, no en la base de datos: no son resultados ni
 * configuración aplicada. Un borrador sobrevive a cambiar de sección y a
 * recargar la pestaña, y desaparece al cerrarla.
 */
const PREFIJO = 'fox-borrador:'

export function leerBorrador<T>(clave: string): T | null {
  try {
    const crudo = sessionStorage.getItem(PREFIJO + clave)
    return crudo ? (JSON.parse(crudo) as T) : null
  } catch {
    return null
  }
}

export function guardarBorrador(clave: string, valor: unknown | null): void {
  try {
    if (valor === null) sessionStorage.removeItem(PREFIJO + clave)
    else sessionStorage.setItem(PREFIJO + clave, JSON.stringify(valor))
  } catch {
    // Sin almacenamiento (modo privado agresivo): el borrador vive en memoria.
  }
}
