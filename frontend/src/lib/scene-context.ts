export type SceneContext = 'gameplay' | 'analisis' | 'mesa' | 'casters' | 'draft' | 'previa' | 'pausa' | 'carga' | 'tecnico' | 'despedida' | 'otro'

/** Only the actual OBS program/preview scene determines contextual controls. */
export function sceneContext(scene: string): SceneContext {
  const name = scene.replace(/^OBS FOX\s*\|\s*/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (name === 'gameplay') return 'gameplay'
  if (name === 'analisis pre game') return 'analisis'
  if (name === 'mesa de analisis') return 'mesa'
  if (name === 'casters') return 'casters'
  if (name.startsWith('draft:')) return 'draft'
  if (name === 'previa') return 'previa'
  if (name === 'pausa') return 'pausa'
  if (name === 'pantalla de carga') return 'carga'
  if (name === 'problemas tecnicos') return 'tecnico'
  if (name === 'despedida') return 'despedida'
  return 'otro'
}
