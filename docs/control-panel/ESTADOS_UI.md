# CP-01 · Sistema visual y estados

**Estado:** listo para revisión. Referencia viva en `/sistema/estados` (no está
en la navegación operativa y se carga bajo demanda).

## Decisiones conciliadas con el MASTER

El `MASTER` existente se conserva; se añaden invariantes observables, sin
sustituir la dirección visual (naranja/grises, Geist, Lucide, oscuro por defecto):

1. El color nunca es la única señal: todo estado lleva texto.
2. El foco visible es un contorno de 2 px con separación de 3 px, también en el
   shell y en los diálogos.
3. Objetivo táctil de 44 px en móvil; 40 px admitidos en escritorio para la
   franja de recuperación.
4. Las confirmaciones de impacto usan `<dialog>` nativo: foco atrapado, Escape y
   retorno de foco sin añadir dependencias al bundle.
5. `prefers-reduced-motion` desactiva animaciones y transiciones; no se pierde
   información porque los estados están escritos.

## Componentes

| Componente | Archivo | Uso |
|---|---|---|
| `StatusBadge` | `components/ui/status-badge.tsx` | Operación, PGM, PVW, aviso, inactivo |
| `CommandFeedback` | `components/ui/feedback.tsx` | Fase de la última orden de OBS |
| `Panel` | `components/ui/panel.tsx` | Sección con título, icono y acción |
| `ConfirmDialog` | `components/ui/confirm-dialog.tsx` | Detener salida, borrar, resetear |
| `Button` | `components/ui/button.tsx` | Ya existente; sin cambios de contrato |

Primitivas ya existentes que se reutilizan: tokens `--ui-*`, `console-button`,
`console-alert`, `console-help`, Geist y Lucide.

## Contraste efectivo (WCAG 2.1)

Calculado por `docs/qa/contrast_check.py` sobre los valores reales de
`index.css`, componiendo fondos con alfa. Salida completa:
`docs/qa/control-panel-cp01/contrast.json`.

| Par | Oscuro | Claro | Mínimo |
|---|---:|---:|---:|
| text / surface | 17.19 | 17.85 | 4.5 |
| text / surface-2 | 16.03 | 16.21 | 4.5 |
| text / bg | 18.11 | 15.38 | 4.5 |
| dim / surface | 7.37 | 7.58 | 4.5 |
| dim / surface-2 | 6.87 | 6.88 | 4.5 |
| mute / surface | 6.14 | 4.76 | 4.5 |
| accent-ink / accent | 6.66 | 4.93 | 4.5 |
| live-ink / live-bg | 11.35 | 7.12 | 4.5 |
| prev-ink / prev-bg | 12.01 | 6.81 | 4.5 |
| warn-ink / warn-bg | 10.90 | 6.38 | 4.5 |
| idle-ink / idle-bg | 6.59 | 5.11 | 4.5 |

Hallazgo corregido: en tema claro `--ui-idle-ink` (#64748b) daba 4.39:1 sobre
`idle-bg`. Se ajustó a #5a6a7d → 5.11:1. Ningún par queda por debajo de AA.

## Verificación

| Comprobación | Resultado |
|---|---|
| `python docs/qa/contrast_check.py` | 22/22 pares cumplen AA |
| `python docs/qa/sistema_estados.py` | 7/7: catálogo, foco por teclado, diálogo, Escape y retorno de foco, 1366/375 sin overflow, dos temas, sin errores de consola |
| `npm run build` | correcto; la página de estados se separa en su propio chunk |
| `npm run lint` | 13 advertencias, 0 errores (igual que baseline) |

Capturas: `docs/qa/control-panel-cp01/estados-{oscuro,claro}-1366.png` y
`estados-claro-375.png`.

## Límites

- La revisión de lector de pantalla es estructural (roles, nombres, foco), no una
  prueba con usuarios ni con NVDA/VoiceOver. Queda para CP-14.
- El contraste se calcula sobre tokens, no sobre capturas con degradados; el
  fondo radial puede reducir el contraste efectivo en los bordes de la pantalla.
