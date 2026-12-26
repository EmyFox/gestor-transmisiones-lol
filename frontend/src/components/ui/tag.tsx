import type { ReactNode } from 'react'

export function Tag({ tone, children }: { tone: 'live' | 'pvw' | 'idle' | 'warn'; children: ReactNode }) {
  const map = {
    live: 'border-[var(--ui-live-bd)] bg-[var(--ui-live-bg)] text-[var(--ui-live-ink)]',
    pvw: 'border-[var(--ui-prev-bd)] bg-[var(--ui-prev-bg)] text-[var(--ui-prev-ink)]',
    idle: 'border-[var(--ui-idle-bd)] bg-[var(--ui-idle-bg)] text-[var(--ui-idle-ink)]',
    warn: 'border-[var(--ui-warn-bd)] bg-[var(--ui-warn-bg)] text-[var(--ui-warn-ink)]',
  } as const
  return (
    <span className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] font-black tracking-widest uppercase ${map[tone]}`}>
      {children}
    </span>
  )
}

/* ────────────────────────────── Red del equipo ────────────────────────────── */

