export function Dot({ on, tone = 'accent', pulse }: { on: boolean; tone?: 'accent' | 'live' | 'prev'; pulse?: boolean }) {
  const color = !on
    ? 'bg-[var(--ui-mute)]'
    : tone === 'live'
      ? 'bg-[var(--ui-live-solid)] shadow-[0_0_8px_var(--ui-live-solid)]'
      : tone === 'prev'
        ? 'bg-[var(--ui-prev-solid)] shadow-[0_0_8px_var(--ui-prev-solid)]'
        : 'bg-[var(--ui-accent)] shadow-[0_0_8px_var(--ui-accent)]'
  return <span className={`size-2 shrink-0 rounded-full ${color} ${pulse && on ? 'animate-pulse' : ''}`} />
}

