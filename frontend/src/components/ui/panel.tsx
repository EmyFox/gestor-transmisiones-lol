import type { ReactNode } from 'react'

/** Contenedor de sección con jerarquía consistente (título, icono y acción). */
export function Panel({ title, icon, aside, children, className = '' }: {
  title: string
  icon?: ReactNode
  aside?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`ds-panel ${className}`.trim()}>
      <div className="ds-panel-head">
        {icon}
        <h2>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}
