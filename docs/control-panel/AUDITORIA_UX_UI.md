# Auditoría UX/UI del panel OBS FOX

Fecha: 2026-10-24. Revisión experta de código y renderizado con fixtures. No es una investigación con técnicos ni una certificación de broadcast.

## Alcance y método

Se revisaron `App.tsx`, `Cabina.tsx`, `ObsSetup.tsx`, stores, clasificación de escenas, CSS, API de control y scripts QA existentes. Se ejecutó una auditoría aislada contra Vite en el puerto 5184: todas las rutas `/api/**` y el WebSocket de aplicación se interceptaron. Los directorios vacíos son fixtures deliberadas; **no describen los equipos o jugadores reales almacenados**.

La revisión recorre orientación, preparación de escena, transición, operación de eventos/cámara/serie, cambios de contexto, preparación, fallos y recuperación. Las prioridades expresan impacto operativo y probabilidad inferida; no provienen de estadísticas de incidentes.

**P0:** resolver antes del piloto de operación profesional. **P1:** necesario para consolidar la experiencia o un alcance específico. **P2:** mejora posterior. Evidencia `R` = render/prueba simulada, `C` = código, `H` = hipótesis pendiente de usuarios.

## Evaluación general

El aspecto actual es coherente y supera una colección improvisada de formularios: identidad clara, PGM/PVW reconocibles, controles contextuales y separación de preparación. La distancia hacia una consola profesional está en la continuidad operacional. El técnico necesita conservar orientación y recuperación mientras cambia de tarea, y distinguir un estado confirmado de uno que dejó de actualizarse.

Un rework cosmético preservaría los problemas más relevantes. Se recomienda reconstruir shell, estado de dependencias, feedback y composición; reutilizar funcionalidades, entidades y contratos que ya aportan valor.

## Hallazgos trazables

| ID | Nivel / evidencia | Observación y consecuencia | Cambio propuesto / paquete |
|---|---|---|---|
| F01 | P0 · C | `obs.get_state()` llama `_revisar_camaras`; ante dimensiones nuevas puede llamar `_colocar_camara` y modificar transforms. Una consulta puede alterar mesa/casters. | Hacer pasiva la lectura y declarar la automatización por separado. CP-02 |
| F02 | P0 · R/C | Con replay activo, salir de Cabina desmonta `LiveRecovery`; Configuración no contiene Volver al directo. | Recovery en shell global, independiente de navegación y busy de OBS. CP-03 |
| F03 | P0 · R/C | Repeticiones conserva `hayPartida` y eventos cuando falla live; tras 503 el botón de última jugada sigue habilitado. | Frescura por dependencia, eventos identificados y precondiciones de replay. CP-02/06 |
| F04 | P0 · R/C | `EscenasPanel` concatena las escenas no incluidas en RUNDOWN. Ofrece la escena interna `OBS FOX | Paneles` si OBS la devuelve. | Registro de escenas de show y protección en frontend/backend. CP-05 |
| F05 | P0 · C | `command()` considera éxito un HTTP correcto, consulta estado y devuelve true aunque `refresh()` capture internamente un fallo. No representa resultado desconocido. | Separar ack de confirmación y reconciliar sin repetir órdenes automáticamente. CP-04 |
| F06 | P1 · R/C | Cabina desplaza todo su contenido; recuperación y switcher no son sticky dentro de ella. A 1366×768 la fixture ocupa 1163 px en un contenedor de 720 px. | Shell persistente y scroll localizado de listas, presupuesto de altura. CP-03/05 |
| F07 | P1 · R | En 375 px la fixture mide 1836 px de documento. Eventos y contexto quedan lejos de la cabecera. | Vistas compactas por tarea, dock de herramientas, PGM/PVW y recovery persistentes. CP-14 |
| F08 | P1 · R/C | Cámara y serie comparten selector con eventos y desmontan la tarjeta anterior. No hay un resumen operativo común de las tres. | Acceso fijo con resumen de cámara/serie y conservación de selección/filtros. CP-05/07/08 |
| F09 | P1 · R/C | En replay activo, la tarjeta dice `EN VIVO`, mientras Cabina dice Repetición activa y header ON AIR. Mezcla salida de streaming y tiempo del contenido. | Estados separados: Emisión activa / Contenido: repetición / Reloj de juego. CP-03/06 |
| F10 | P1 · C | API se comprueba una vez; WS abre sin reconexión ni consumo de estado. Backend WS envía ready/pong; estado OBS llega por polling. | Estado de cada canal y frescura; evitar que WS verde sugiera telemetría de escenas. CP-02 |
| F11 | P1 · C | `ObsState` solo expone booleanos de stream/record. No contiene duración, frames perdidos, congestión ni niveles de audio. | Telemetría separada y capacidad explícita; panel no debe dibujar métricas inventadas. CP-13 |
| F12 | P1 · R/C | Hay uso intensivo de textos de 9–11 px, mayúsculas y tracking. Se contaron 55 elementos de texto menores a 12 px en Cabina fixture. | 14–16 px para contenido operativo; 12 px solo metadatos secundarios. CP-01/14 |
| F13 | P1 · R | 38 controles renderizados de Cabina 1366 tienen alguna dimensión menor a 44 px. Esto incluye controles secundarios; el conteo por sí solo no demuestra incumplimiento WCAG. | Meta interna táctil 44×44; evaluar por separado WCAG 2.5.8, excepciones y espaciado. CP-14 |
| F14 | P1 · C/R | La fila de evento lanza replay directamente; la lista se reordena al recibir eventos. Un clic no incluye revisión explícita del evento/destino. | Selección estable por ID y lanzamiento explícito; sin mover la selección al llegar otro evento. CP-06 |
| F15 | P1 · C | Serie permite sumar hasta 9 sin depender de BO; ganador automático y declarado pueden divergir. El frontend no explica todos esos estados. | Validar reglas y correcciones, explicar ganador manual/por resultados y confirmar cambios al aire. CP-08 |
| F16 | P1 · C/R | Enfrentamiento distingue aplicar al HUD y guardar equipos mediante explicación, con dos alcances distintos. Es fácil guardar en un lugar y esperar cambios en otro. | Diferencias visibles, destino y estados Guardado en directorio / Aplicado a gráficos. CP-09 |
| F17 | P1 · C | `PanelCompleto` guarda sección en `useState`; recargar vuelve a Cabina y no existen enlaces directos a categorías de preparación. | Rutas navegables, historial, deep links y borradores conscientes. CP-03/10 |
| F18 | P1 · C/R | Confirmaciones nativas y mensajes locales varían entre módulos. Algunas respuestas fallidas no se verifican igual, p. ej. refresco de análisis. | Command feedback y formularios consistentes, errores junto a la acción. CP-04/10 |
| F19 | P1 · C | Configuración conserva categorías visitadas montadas y sus sondeos pueden continuar ocultos. No todos consultan `document.hidden` ni categoría activa. | Suscripciones compartidas y pausa por visibilidad de panel; medir peticiones/CPU. CP-02/10 |
| F20 | P1 · C | `App.tsx` contiene más de 5300 líneas y concentra CRUD, runtime, navegación, panels y operación. | Extraer por dominio con adaptadores; un integrador controla App y CSS global. CP-00/05/09/10 |
| F21 | P1 · C | La API inspeccionada no muestra una capa de autorización de operadores. Contraseña OBS no equivale a autorización del panel. | Alcance local por defecto; control real de acceso antes de LAN/remoto. CP-13/17 |
| F22 | P1 · C | README conserva un apartado que afirma que jugadores/torneo/Riot no existen, aunque hay UI y rutas para ellos. | Matriz de capacidades actualizada, rutas y límites verificables. CP-17 |
| F23 | P1 · H | El diseño presupone un flujo por tarjetas; no hay evidencia reciente de tiempos, errores o comprensión con técnicos. | Ensayo con tareas y observación, sin puntuaciones de usabilidad inventadas. CP-16 |
| F24 | P2 · C/H | RUNDOWN es una ordenación fija de escenas, no una escaleta con cues, duración, notas o progreso. | Escaleta persistente sin auto-cut implícito. CP-11 |

Los hallazgos P0 de interfaz no se han corregido en el producto en esta entrega: están documentados y asignados.

## Revisión por pantalla

| Pantalla | Conservar | Intervención |
|---|---|---|
| Cabina | PGM/PVW, contextualidad, nombres de escenas | Reducir cabeceras repetidas, asegurar permanencia de controles y estado |
| Eventos | Tiempos, tipos, filtros, evento real en payload | Selección previa, frescura, cola revisable y semántica replay/directo |
| Cámara | Solicitado vs confirmado y caducidad | Resumen persistente, disponibilidad por capacidad, modo manual visible |
| Serie | API parcial que limita los campos cambiados | Corregir reglas y presentar impacto sobre gráficos/resultados |
| Enfrentamiento | Dos lados y cinco roles reconocibles | Flujo revisar/aplicar con diferencia y cambios sin guardar |
| Equipos/Jugadores | Entidades reutilizables y búsqueda | Editor consistente, labels, borradores y confirmaciones contextualizadas |
| Torneo | Eliminación simple y conexión con match actual | Separar configurar torneo de operar resultados; formato soportado visible |
| Configuración | Categorías y preparación fuera de Cabina | Rutas directas, estados de guardado y aplicar a escena con alcance visible |
| APIs | Clave en backend, región | Renombrar Conexiones y explicar Riot Web API / LCU / datos de juego / Replay |
| Pantallas | Paneles independientes y provisión específica | Diferenciar panel operativo de overlay para audiencia y escena interna |

## Evaluación de principios de interacción

- **Visibilidad:** buena identificación de escenas; falta antigüedad y confirmación transversal.
- **Prevención:** take/cut y atajos ya tienen protecciones; faltan escenas internas, eventos caducados y alcance de edición.
- **Recuperación:** disponible en Cabina, incompleta entre secciones; falta distinguir retorno temporal, cámara y escena.
- **Reconocimiento:** nombres completos ayudan en escritorio; abreviaturas CAB/EQP/ENF y menús con scroll requieren mejor orientación en móvil.
- **Consistencia:** colores globales existen; tamaños, mensajes y patrones de guardado todavía cambian por módulo.
- **Carga cognitiva:** el exceso de etiquetas pequeñas y contenedores anidados debilita la prioridad real de los comandos.
- **Control del usuario:** preservar preparación explícita y evitar automatizaciones ocultas al montar, consultar o cambiar de herramienta.

## Evidencia visual inicial

- [Cabina 1366](../qa/control-panel-audit-20261024/cabina-1366.png)
- [Cabina 375](../qa/control-panel-audit-20261024/cabina-375.png)
- [Repetición activa](../qa/control-panel-audit-20261024/replay-active-1366.png)
- [Datos de partida fallando](../qa/control-panel-audit-20261024/stale-live-1366.png)
- [Configuración de mesa](../qa/control-panel-audit-20261024/config-mesa-1366.png)
- [Enfrentamiento](../qa/control-panel-audit-20261024/match-1366.png)
- [Paneles](../qa/control-panel-audit-20261024/pantallas-1366.png)

El reporte JSON contiene dimensiones y controles medidos. Los conteos de texto incluyen elementos anidados y los controles medidos pueden quedar fuera del viewport dentro de un área de scroll; son indicadores de revisión, no resultados automáticos de conformidad.

## Qué no se concluye

No se ha medido contraste de todas las combinaciones, auditado completamente con lector de pantalla, probado CEF real, rendimiento sostenido con LoL/OBS, permisos de red desplegados, seguridad completa ni exactitud de cámara automática en una partida. No se afirma que el sistema sea apto para un evento o esté aprobado por Riot. Los gates de validación especifican cómo cerrar cada pendiente.
