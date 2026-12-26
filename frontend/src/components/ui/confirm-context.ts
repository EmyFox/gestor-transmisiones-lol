import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

export interface ConfirmOptions {
  title: string
  description: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

export type Confirmar = (opciones: ConfirmOptions) => Promise<boolean>

export const ConfirmContext = createContext<Confirmar>(async () => false)

/** `if (!(await confirmar({...}))) return` — reemplaza a `window.confirm`. */
export const useConfirm = () => useContext(ConfirmContext)
