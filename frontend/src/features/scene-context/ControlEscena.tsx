import { ExternalLink, Monitor } from 'lucide-react'
import { useObsStore } from '@/store/obs'
import { MesaOnAir } from '@/components/ObsSetup'
import { HudJuegoCard, PanelGameplayCard } from '@/features/setup/gameplay'
import { AnalisisCard } from '@/features/setup/analysis'
import { PatrociniosCard } from './PatrociniosCard'
import type { SceneContext } from '@/lib/scene-context'
import type { Section } from '@/lib/routes'

export function ControlEscena({ context, onSeccion }: { context: SceneContext; onSeccion: (s: Section) => void }) {
  const { obs } = useObsStore()
  if (context === 'gameplay') return <><HudJuegoCard /><PanelGameplayCard /><PatrociniosCard /></>
  if (context === 'analisis') return <AnalisisCard />
  if (context === 'mesa' || context === 'casters') return <MesaOnAir casters={context === 'casters'} />
  if (context === 'draft') return <section className="console-setup"><h2>Picks y bans</h2><p className="console-help">El draft recibe los picks del cliente. Gestiona los equipos desde Enfrentamiento.</p><button className="console-button" onClick={() => onSeccion('enfrentamiento')}>Abrir enfrentamiento</button>{obs?.draft_url && <a className="console-button" href={obs.draft_url} target="_blank" rel="noreferrer">Abrir overlay de draft <ExternalLink size={15} /></a>}</section>
  if (context === 'previa' || context === 'despedida') return <PatrociniosCard />
  return <section className="console-empty"><Monitor size={24} /><h2>Escena lista para realización</h2><p>Opera esta escena desde el selector y la transición. Sus textos y recursos se preparan en Configuración.</p></section>
}

/* ─────────────────── Serie: marcador al mejor de N ─────────────────── */


/* ────────────────────────────── Torneo ────────────────────────────── */

