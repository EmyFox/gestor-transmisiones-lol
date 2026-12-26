import type { ReactNode } from 'react'

export type Tone = 'accent' | 'live' | 'preview' | 'warn' | 'idle'

/**
 * Etiqueta de estado. El color nunca va solo: siempre hay texto (y opcionalmente
 * un icono), para que funcione en daltonismo y en capturas en blanco y negro.
 */
export function StatusBadge({ tone = 'idle', children, icon }: { tone?: Tone; children: ReactNode; icon?: ReactNode }) {
  return (
    <span className={`ds-badge ds-badge--${tone}`}>
      {icon}
      {children}
    </span>
  )
}
