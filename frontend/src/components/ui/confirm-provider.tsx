import { useCallback, useRef, useState, type ReactNode } from 'react'
import { ConfirmDialog } from './confirm-dialog'
import { ConfirmContext, type ConfirmOptions } from './confirm-context'

/**
 * Confirmaciones de impacto mediante un único diálogo accesible.
 *
 * Uso: `if (!(await confirmar({...}))) return`. Evita `window.confirm`, que no
 * se puede estilar, no respeta el foco de la consola y bloquea el hilo.
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [solicitud, setSolicitud] = useState<{ opciones: ConfirmOptions } | null>(null)
  const pendiente = useRef<((valor: boolean) => void) | null>(null)

  const confirmar = useCallback((opciones: ConfirmOptions) => new Promise<boolean>((resolver) => {
    // Si otra confirmación estaba abierta, se cancela en vez de quedar colgada.
    pendiente.current?.(false)
    pendiente.current = resolver
    setSolicitud({ opciones })
  }), [])

  const cerrar = (valor: boolean) => {
    const resolver = pendiente.current
    pendiente.current = null
    setSolicitud(null)
    resolver?.(valor)
  }

  return (
    <ConfirmContext.Provider value={confirmar}>
      {children}
      <ConfirmDialog
        open={solicitud !== null}
        title={solicitud?.opciones.title ?? ''}
        description={solicitud?.opciones.description ?? ''}
        confirmLabel={solicitud?.opciones.confirmLabel}
        cancelLabel={solicitud?.opciones.cancelLabel}
        danger={solicitud?.opciones.danger}
        onConfirm={() => cerrar(true)}
        onOpenChange={(abierto) => { if (!abierto) cerrar(false) }}
      />
    </ConfirmContext.Provider>
  )
}
