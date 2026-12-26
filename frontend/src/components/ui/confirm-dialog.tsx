import { useEffect, useId, useRef, type ReactNode } from 'react'

/**
 * Confirmación para acciones de gran impacto (detener salida, borrar, resetear).
 *
 * Usa `<dialog>` nativo: el navegador aporta foco atrapado, Escape y top layer
 * sin sumar peso al bundle. El corte normal de escena no pasa por aquí.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger = false,
  busy = false,
  onConfirm,
  onOpenChange,
}: {
  open: boolean
  title: string
  description: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onOpenChange: (open: boolean) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const tituloId = useId()
  const descripcionId = useId()

  useEffect(() => {
    const dialogo = ref.current
    if (!dialogo) return
    if (open && !dialogo.open) dialogo.showModal()
    if (!open && dialogo.open) dialogo.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="ds-dialog"
      aria-labelledby={tituloId}
      aria-describedby={descripcionId}
      onCancel={(event) => { event.preventDefault(); onOpenChange(false) }}
      onClose={() => { if (open) onOpenChange(false) }}
    >
      <h2 id={tituloId} className="ds-dialog-title">{title}</h2>
      <p id={descripcionId} className="ds-dialog-description">{description}</p>
      <div className="ds-dialog-actions">
        <button type="button" className="console-button" disabled={busy} onClick={() => onOpenChange(false)}>{cancelLabel}</button>
        <button type="button" className={`console-button ${danger ? 'danger' : 'primary'}`} disabled={busy} onClick={onConfirm}>
          {busy ? 'Ejecutando…' : confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
