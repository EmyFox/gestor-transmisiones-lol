import type { CommandStatus } from '@/store/obs'

const TEXTO = {
  sending: 'Enviando orden a OBS…',
  accepted: 'Orden aceptada; confirmando con una relectura…',
  confirmed: 'Orden confirmada por OBS.',
  failed: 'Orden fallida',
  unknown: 'Resultado desconocido',
} as const

/**
 * Fase de la última orden. Nunca presenta un resultado incierto como éxito:
 * `unknown` es un estado propio, no un fallo silencioso.
 */
export function CommandFeedback({ status }: { status: CommandStatus | null }) {
  if (!status) return null
  const detalle = status.phase === 'failed' || status.phase === 'unknown' ? `: ${status.detail}` : ''
  return (
    <p className={`console-command is-${status.phase}`} role="status" aria-live="polite">
      {TEXTO[status.phase]}{detalle}
    </p>
  )
}
