import { useState } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, Radio, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CommandFeedback } from '@/components/ui/feedback'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Panel } from '@/components/ui/panel'
import { StatusBadge } from '@/components/ui/status-badge'
import type { CommandPhase, CommandStatus } from '@/store/obs'

const FASES: CommandPhase[] = ['sending', 'accepted', 'confirmed', 'failed', 'unknown']

const estado = (phase: CommandPhase): CommandStatus => ({
  id: 1,
  path: '/api/obs/demo',
  phase,
  detail: phase === 'failed' ? 'OBS rechazó la orden.' : phase === 'unknown' ? 'OBS no confirmó el cambio; verifica en OBS.' : 'Demostración.',
  at: Date.now(),
})

/**
 * Catálogo de estados del sistema visual. No forma parte de la navegación
 * operativa: es la referencia para revisar foco, contraste y feedback sin
 * conectarse a OBS ni a la partida.
 */
export function EstadosPage() {
  const [claro, setClaro] = useState(() => document.documentElement.classList.contains('light'))
  const [dialogo, setDialogo] = useState(false)
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState('')

  const alternarTema = () => {
    const siguiente = !claro
    document.documentElement.classList.toggle('light', siguiente)
    setClaro(siguiente)
  }

  return <main className="ds-page">
    <header className="ds-page-head">
      <a className="console-button" href="/"><ArrowLeft size={16} /> Volver a Cabina</a>
      <div>
        <p className="console-eyebrow">Sistema visual</p>
        <h1>Estados de componentes</h1>
      </div>
      <Button variant="outline" onClick={alternarTema} className="h-10 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface)] px-3 font-mono text-[11px] font-black tracking-wider uppercase">
        {claro ? 'Ver oscuro' : 'Ver claro'}
      </Button>
    </header>

    <p className="console-help ds-page-intro">
      Referencia de CP-01: estados normal, hover, foco, deshabilitado y error. El color
      nunca es la única señal. Esta página no consulta OBS, LoL ni la API local.
    </p>

    <div className="ds-grid">
      <Panel title="Botones" icon={<Radio size={17} />} aside={<StatusBadge tone="idle">interacción</StatusBadge>}>
        <div className="ds-row">
          <button type="button" className="console-button">Normal</button>
          <button type="button" className="console-button primary">Primario</button>
          <button type="button" className="console-button danger">Detener</button>
          <button type="button" className="console-button" disabled>Deshabilitado</button>
        </div>
        <p className="console-help">Objetivo táctil mínimo: 44 px de alto. El foco visible usa un contorno de 2 px con separación de 3 px.</p>
        <button type="button" className="console-button ds-focus-demo">Foco visible (demostración)</button>
      </Panel>

      <Panel title="Etiquetas de estado" icon={<CheckCircle2 size={17} />}>
        <div className="ds-row">
          <StatusBadge tone="accent">Operación</StatusBadge>
          <StatusBadge tone="live">PGM / al aire</StatusBadge>
          <StatusBadge tone="preview">PVW</StatusBadge>
          <StatusBadge tone="warn">Datos viejos</StatusBadge>
          <StatusBadge tone="idle">Sin conexión</StatusBadge>
        </div>
        <p className="console-help">Cada estado lleva texto; el color solo refuerza.</p>
      </Panel>

      <Panel title="Feedback de órdenes" icon={<Loader2 size={17} />}>
        <div className="ds-stack">
          {FASES.map((fase) => <CommandFeedback key={fase} status={estado(fase)} />)}
        </div>
        <p className="console-help">«Desconocida» es un resultado propio: la orden pudo aplicarse y no se pudo releer.</p>
      </Panel>

      <Panel title="Campos y error" icon={<XCircle size={17} />}>
        <div className="ds-field">
          <label htmlFor="ds-nombre">Nombre del equipo</label>
          <input
            id="ds-nombre"
            value={nombre}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'ds-nombre-error' : 'ds-nombre-help'}
            onChange={(event) => { setNombre(event.target.value); if (error) setError('') }}
          />
          <p id="ds-nombre-help" className="console-help">Visible en el HUD y en la previa.</p>
          {error && <p id="ds-nombre-error" className="ds-field-error" role="alert">{error}</p>}
          <button type="button" className="console-button" onClick={() => setError(nombre.trim() ? '' : 'El nombre no puede quedar vacío.')}>Validar</button>
        </div>
      </Panel>

      <Panel title="Confirmación de impacto" icon={<AlertTriangle size={17} />}>
        <p className="console-help">Detener salida, borrar o resetear piden confirmación con foco gestionado. Cortar una escena no la pide.</p>
        <button type="button" className="console-button danger" onClick={() => setDialogo(true)}>Detener transmisión (demostración)</button>
        <ConfirmDialog
          open={dialogo}
          title="¿Detener la transmisión en vivo?"
          description="El público deja de recibir imagen. La grabación y las escenas no se detienen."
          confirmLabel="Detener transmisión"
          danger
          onConfirm={() => setDialogo(false)}
          onOpenChange={setDialogo}
        />
      </Panel>

      <Panel title="Movimiento reducido" icon={<CheckCircle2 size={17} />}>
        <p className="console-help">Con <code>prefers-reduced-motion</code>, animaciones y transiciones se desactivan. No se pierde información: los estados siguen escritos.</p>
        <StatusBadge tone="warn">Sin animación</StatusBadge>
      </Panel>
    </div>
  </main>
}
