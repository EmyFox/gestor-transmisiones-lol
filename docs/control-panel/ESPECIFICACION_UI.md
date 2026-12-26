# Especificación de interfaz — consola OBS FOX

Estado: diseño propuesto para implementación. Rige junto con `AGENTS.md` y el MASTER existente; CP-01 registra la conciliación. Ninguna capacidad nueva descrita aquí se debe mostrar como conectada antes de existir su contrato y prueba.

## 1. Modelo mental

El técnico debe poder responder de un vistazo: **qué está en programa, qué está preparado, qué operación está en curso y cómo recuperar el directo**.

Separar cuatro dimensiones que hoy pueden confundirse:

| Dimensión | Ejemplos | Autoridad |
|---|---|---|
| Transporte de salida | Emisión activa, grabación activa, reconectando | Estado confirmado de OBS |
| Composición | Programa Gameplay; previa Pausa | Escenas reales de OBS |
| Contenido temporal | Juego en curso, repetición, presentación | Estado de replay/cámara confirmado |
| Confianza | Actualizado hace 1 s, datos caducados, sin conexión | Lecturas y timestamps por dependencia |

ON AIR no significa que el juego esté en tiempo directo. PGM no significa que exista una transmisión activa. Una cámara solicitada no significa que esté confirmada. Una respuesta HTTP no prueba la imagen que recibió la audiencia.

## 2. Composición de escritorio

Objetivo principal: 1366×768 a escala del navegador 100%, con verificación adicional a 125/150% y zoom 200% con reflow.

```text
┌ Marca · entorno ─ OBS / datos / confianza ─ emisión / REC ─ incidentes ┐
│ Navegación │ Enfrentamiento · serie · segmento · reloj de juego       │
│            ├ Programa real ───── Previa real ───── Transición / Corte │
│ Operación  ├ Escenas ─────────── Jugadas ────────── Control de escena │
│ Preparación│ lista con scroll   filtros / lista     PVW / PGM         │
│ Sistema    │ PGM / PVW / cue     selección fija     alcance visible   │
│            │ preparar           revisar / lanzar   controles útiles  │
│            ├ Cámara: modo / solicitado / confirmado · acceso a serie │
├ Estado de contenido · última orden ─ Volver al directo / restaurar ──┤
```

- Barra global de 48–56 px. Navegación de 176–192 px con nombres legibles; colapsable por elección del usuario, nunca solo por ancho si caben etiquetas.
- Área de trabajo con padding de 12–16 px. Presupuesto aproximado: match 48–56, switcher 80–96, workspace flexible, recovery 56–72. Ajustar por altura disponible y tamaños de texto, sin recortar contenido.
- Escenas 200–224 px; jugadas usa espacio flexible; contexto 300–360 px. A ancho intermedio se repliega contexto en panel accesible, manteniendo escenas y acciones principales.
- Solo listas de escenas y eventos hacen scroll interno en la vista principal. No anidar tres scrolls para alcanzar un botón crítico. Guardar `scroll-padding` para el foco.
- Recovery pertenece al shell, fuera del contenido que se desmonta al navegar.
- No crear otra pareja de previews de video como prerrequisito. OBS conserva la inspección de imagen; indicación visible de esa responsabilidad.
- La maqueta ilustra jerarquía, no determina por sí sola todos los píxeles ni reemplaza los estados de esta especificación.

## 3. Responsive y uso táctil

| Área disponible | Comportamiento |
|---|---|
| ≥1440 px | Tres columnas, nombres completos, cámara y serie resumidas |
| 1200–1439 px | Tres columnas si caben los mínimos; contexto compacto y scroll exclusivo de listas |
| 1024–1199 px | Escenas + herramienta; contexto en drawer con destino siempre visible |
| 768–1023 px | Una herramienta principal, selector de escenas accesible, recuperación fija |
| 375/390 px | PGM/PVW compactos, selector de tarea, una lista/formulario por vista; recovery y accesos esenciales persistentes |
| Dock de OBS | Layout por ancho **y alto del contenedor**, sin depender solo del viewport global |

En móvil usar máximo cinco accesos principales: Escenas, Eventos, Cámara, Serie y Más. Contexto se accede desde el destino de escena y Más; no esconder operaciones esenciales detrás de abreviaturas. Un drawer debe tener título, cierre, foco atrapado/restaurado y destino visible. No tapar teclado ni contenido enfocado con recovery; respetar safe areas.

Los paneles `/paneles/*` conservan URL y contratos. Tamaños microscópicos pueden servir como indicadores; no prometer operación táctil segura a 120×80 con todos los controles. Definir mínimo operativo por panel y ofrecer Expandir cuando se supera el límite. Reflow sin desbordamiento no prueba usabilidad.

## 4. Sistema visual

| Token propuesto | Valor inicial | Uso |
|---|---|---|
| `--ui-bg` | `#0b0e12` | Fondo de consola |
| `--ui-surface` | `#11161c` | Panel principal |
| `--ui-surface-2` | `#182029` | Filas/controles secundarios |
| `--ui-border-strong` | `#465361` | Límites interactivos |
| `--ui-text` | `#f2f5f7` | Texto principal |
| `--ui-dim` | `#b6c1cc` | Texto secundario |
| `--ui-accent` | `#ff7a32` | Acción/selección FOX |
| `--ui-accent-ink` | `#201006` | Texto en naranja |
| `--ui-live-ink` | `#ffb4b4` | Programa / salida |
| `--ui-prev-ink` | `#9be8c6` | Previa |
| `--ui-warning` | `#ffd08a` | Precaución/datos antiguos |
| `--ui-focus` | `#94cfff` | Foco visible |

Son valores de partida: CP-01 calcula las combinaciones reales, incluidas transparencias, antes de declararlas accesibles. Mantener tokens claros equivalentes y preferencia de tema actual. No insertar colores arbitrarios por tarjeta ni introducir una nueva fuente remota.

- Geist existente para texto. Monoespaciada solo para tiempo, atajos, IDs y cifras.
- Escala: 12 metadatos / 14 controles / 16 contenido relevante / 20 título de panel / 24–28 título de pantalla. Evitar 9–10 px para información operativa.
- Mayúsculas solo para etiquetas breves PGM/PVW/REC; frases y botones en redacción natural.
- Espaciado 4/8/12/16/24/32. Radios 6–10. Sin sombras luminosas constantes ni glassmorphism.
- PGM rojo, PVW verde y selección naranja, siempre con texto/forma adicional. Advertencia ámbar. Reservar rojo de acción para impacto crítico, sin convertir toda la consola en alarma.
- Controles frecuentes y táctiles 44×44 px; secundarios compactos de escritorio requieren revisión de tamaño/espacio y foco.
- Transiciones de 120–180 ms solo para feedback; respetar reduced motion. No hacer animaciones de entrada en cada sondeo ni desplazar filas bajo el cursor.
- WCAG objetivo: AA, contraste de texto normal 4.5:1 y controles/indicadores significativos 3:1; foco visible y no totalmente oculto. Meta interna: foco completamente visible y targets táctiles de 44 px. No confundir esas metas más exigentes con el mínimo AA.

## 5. Componentes y contratos de UI

| Componente | Responsabilidad | No debe hacer |
|---|---|---|
| `AppShell` | Rutas, navegación, entorno y persistencia de recovery | Disparar comandos al montar |
| `SignalStrip` | PGM/PVW reales, destino y guardas de take/cut | Inferir streaming por nombre de escena |
| `DependencyStatus` | Capacidad, frescura, última lectura y recuperación | Convertir fallo en cero/false confirmado |
| `CommandFeedback` | Solicitado/confirmado/fallido/desconocido | Afirmar éxito por optimismo |
| `SceneRundown` | Escenas de show, preparación, atajos estables | Ofrecer escenas internas o cortar al seleccionar |
| `ReplayDesk` | Lista estable, selección y lanzamiento explícito | Lanzar una nueva fila por reordenación |
| `CameraControl` | Modo, objetivo pedido y cámara confirmada | Equiparar auto=true con movimiento comprobado |
| `SeriesControl` | Resultado parcial validado y alcance visible | Cambiar formato o reset accidentalmente |
| `ContextInspector` | Controles del PGM/PVW real | Simular staging aislado sobre config compartida |
| `RecoveryBar` | Acciones separadas y retorno verificable | Cambiar a Gameplay de forma implícita |
| `FormState` | Borrador, cambios, validación y confirmación de guardado | Sobrescribir lo escrito con polling |
| `Preflight` | Comprobaciones y revisiones humanas | Marcar todo listo por detectar conexión |

Rutas propuestas: `/cabina`, `/escaleta`, `/estado`, `/preparacion/enfrentamiento`, `/preparacion/equipos`, `/preparacion/jugadores`, `/preparacion/torneo`, `/preparacion/escenas`, `/sistema/conexiones`, `/sistema/configuracion/:categoria`. `/` redirige a Cabina. Preservar `/paneles`, `/paneles/:slug`, `/overlay`, `/draft/` y URLs de overlays.

## 6. Contrato transversal de datos

Estado propuesto de cada dependencia, independiente del JSON público existente:

```ts
type Freshness = 'loading' | 'fresh' | 'stale' | 'offline' | 'unavailable'
type DependencySnapshot<T> = {
  data: T | null
  receivedAt: number | null
  sourceUpdatedAt?: number
  freshness: Freshness
  error?: string
}
type CommandPhase = 'idle' | 'sending' | 'accepted' | 'confirmed'
  | 'failed' | 'unknown'
```

`receivedAt` prueba recepción, no frescura de la fuente. Si el backend sirve caché, necesita timestamp de captura/origen. No reiniciar la frescura solo porque el HTTP respondió 200 con datos antiguos.

Umbrales iniciales configurables para ensayar: OBS stale >5 s, live/cámara stale >3 s, directorio sin requisito de tiempo real. Son hipótesis de diseño sobre los sondeos existentes; CP-02/16 mide y ajusta. Un resultado desconocido requiere reconciliar; no reintentar automáticamente una orden con efectos.

El estado de API, OBS, LCU/draft, Live Client, Replay API y Riot Web API se presenta por separado. Pérdida de uno no convierte los demás en offline. El WS actual no es un bus de eventos de OBS; hasta implementar otro contrato debe describirse como canal local.

## 7. Escenas y transición

1. Seleccionar escena prepara PVW mediante el contrato actual. Mostrar `Preparando…`; PVW cambia cuando llega el estado real.
2. Mantener el contexto Previa/Programa independiente de la selección de escena. Ningún cambio de pestaña o contexto llama a transición/corte.
3. Habilitar take/cut solo con OBS confirmado, fresco, estudio activo, previa válida distinta a programa y sin una orden de transición pendiente.
4. Mostrar escena destino en la acción o su descripción accesible. Guardar destino y revisión al iniciar la orden.
5. Si otro operador cambia PVW entre lectura y ejecución, el backend rechaza una precondición inválida o devuelve el destino realmente aplicado. Una guarda de frontend sola no elimina la carrera.
6. Escenas internas quedan excluidas. Escenas ajenas se clasifican explícitamente en preparación; no agregarlas todas como escenas del show.
7. Atajos numéricos pertenecen al orden de show estable. No reasignarlos por filtros o nuevos elementos. Mantener protección de inputs, contenteditable, controles nativos, combobox, listbox, menús y diálogos; probar composición IME, modificadores y repetición.
8. Cortes normales no piden modal cada vez. Detener emisión, resetear resultados y aplicar modificaciones destructivas sí requieren revisión de impacto.

## 8. Repeticiones

- Click en fila **selecciona**, botón explícito lanza. Selección por `(partida/sesión, eventoId)`, no índice ni solo timestamp.
- Mostrar tipo, participantes, tiempo del juego y estado de disponibilidad. Revisar duración/intervalo recibido; no prometer zoom o movimiento si no se pudo confirmar.
- Nuevo evento entra sin mover selección ni el objetivo bajo el cursor. Ofrecer `Nuevas jugadas` si el usuario está revisando anteriores.
- Estados: sin partida → lista → evento seleccionado → solicitando → activa → retorno solicitado → directo confirmado; fallido/desconocido son caminos separados.
- Durante replay/presentación bloquear lanzamientos incompatibles, conservar selección y hacer recovery visible globalmente.
- Datos de live caducados deshabilitan nuevos replays que dependan de ellos. La recuperación sigue disponible si Replay API responde, incluso con OBS perdido.
- El retorno temporal no cambia la escena de OBS. Si se necesita mandar Gameplay a programa, es una orden de realización distinta con destino visible.
- Diferenciar cliente espectador/replay, directo temporal y emisión al público. Validar en ensayo que el método de repetición no deje sin cobertura del juego al operador.

## 9. Cámara, serie y contexto

**Cámara:** modo automático/manual, objetivo solicitado, confirmación, antigüedad y motivo de indisponibilidad. No poner `En cámara` a datos de un jugador destacado. Restaurar expone su efecto y confirma estado posterior. Cambio de herramienta no reinicia objetivo ni selección.

**Serie:** marcador y BO visibles siempre como resumen; editor accesible con una interacción. Guardado parcial por API actual. Revisar límite de victorias y ganador manual contra el formato. Correcciones deliberadas con motivo opcional y registro; reset y formato en preparación. Diferenciar marcador de gráficos de resultado oficial del torneo.

**Contexto:** título PGM/PVW + escena real. Aviso persistente si la config es compartida con el programa. El selector PVW no crea una copia aislada de HUD/mesa. Etiquetar acciones según `Afecta a gráficos compartidos` o `Aplica cámaras en OBS` cuando corresponda.

Gameplay muestra ajustes operativos; mesa/casters muestran segmento y cámaras preparadas; análisis muestra diapositiva/rotación; draft muestra disponibilidad y fuente; previa/pausa muestran estado disponible. No inventar temporizadores editables para escenas que solo admiten parámetros URL hasta implementar su contrato.

## 10. Preparación

- Checklist de conexión → escenas → equipos/rosters → cámaras → gráficos → salidas/audio → ensayo. Se puede navegar libremente y volver a Cabina.
- Formularios: labels visibles, ayuda breve, error junto al campo, resumen de cambios y estados Sin cambios / Sin guardar / Guardando / Guardado confirmado / No guardado.
- Polling no pisa borradores. Al cambiar de sección con cambios, ofrecer Guardar / Descartar / Seguir editando. Recuperación global permanece utilizable sin perder el borrador.
- Enfrentamiento separa `Guardar en directorio` de `Aplicar a gráficos`; muestra azul/rojo y cinco roles completos antes de aplicar.
- Crear/verificar escenas muestra diferencia prevista y si la escena afectada está en programa. No presentar una sincronización con efectos como lectura de solo consulta.
- Conexiones explica qué depende de una clave Riot y qué depende del cliente local. No mostrar claves completas, tokens, contraseñas ni datos sensibles en capturas o exportaciones.
- Escenas y paneles separa overlays públicos y controles privados. La escena interna no es una protección de acceso por sí misma.

## 11. Escaleta, preflight e incidentes

Escaleta inicial: cue, título, escena asociada, duración estimada, notas y estado pendiente/actual/hecho/omitido. Seleccionar cue inspecciona; `Preparar escena` es otra acción; avanzar cue nunca toma programa automáticamente. Persistir sesión y orden; actual cue se distingue de escena realmente al aire.

Preflight: resultado automático con timestamp, revisión humana con responsable y pendientes explícitos. Confirmar audio, encuadre, logos, contenido de patrocinio y retorno visual requiere revisión humana aunque exista API.

Incidentes: gravedad, dependencia, momento, síntoma y siguiente acción. Agrupar repeticiones del mismo fallo. Acknowledge silencia aviso sin convertirlo en resuelto. Exportación sanitizada. No depender solo de un toast que desaparece.

## 12. Casos de fallo y política de interfaz

| Caso | Se bloquea | Se conserva / muestra |
|---|---|---|
| OBS perdido | Escenas, take/cut y salidas OBS | Recovery de juego si tiene capacidad, preparación y último estado marcado no confirmado |
| LoL live perdido | Nuevos eventos/cámara que requieren roster vivo | Escenas OBS, serie manual validada, estado de replay independiente |
| Replay API ausente | Replay/cámara no soportados | Razón y preparación; no spinner infinito |
| API local caída | Nuevas órdenes del panel | Procedimiento para operar OBS/cliente directamente; estado previo como no confirmado |
| Petición enviada, respuesta perdida | Repetir misma acción ciegamente | Resultado desconocido, consulta de reconciliación y evidencia |
| Imagen no disponible | Afirmaciones de verificación visual | Estado de control separado de monitoreo de imagen |
| Reconexión | Automatismos y replay de cola vieja | Snapshot fresco, borradores, selección y estado de órdenes pendientes |
| Cambio de partida | Usar evento/roster de sesión anterior | Vaciar selección incompatible y conservar historial identificado |

## 13. Contratos existentes y extensiones propuestas

Conservar: `/api/obs/state`, `preview-scenes/{name}`, `transition`, `corte/{name}`, `studio-mode`, `stream`, `record`; `/api/lol/live`, `repeticion`, `repeticion/abortar`, `camara/restaurar`, `camara/presentacion/detener`, `seguido`; `/api/hud`, `hud/serie`, `hud/matchup`, `mesa`, `analisis/*`, `equipos`, `jugadores`, `torneos/*`, `obs/paneles*`.

**Propuestas pendientes de CP-02/04/11/13, no rutas actuales:** metadatos de captura y capacidades; precondiciones de órdenes; `/api/obs/telemetry` para salud de salidas/audio disponible; persistencia de escaleta y sesión; eventos/bitácora. Las adiciones deben ser opcionales o endpoints nuevos, versionados en un documento de contrato. No cambiar significado o obligatoriedad de campos actuales sin migración.

Cada capacidad sin backend tiene estado No disponible. Se permite un adaptador fixture en modo ensayo aislado, claramente etiquetado y sin posibilidad de caer al transporte real.
