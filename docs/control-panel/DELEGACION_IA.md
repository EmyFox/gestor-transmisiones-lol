# Paquetes de implementación para IA

Todos los paquetes siguientes están **pendientes**. Los roles son asignaciones recomendadas para ejecución futura; no representan agentes que ya hayan implementado el rework.

Tamaño M indica un módulo acotado con integración; L indica varios flujos o capas y conviene dividirlo en entregas internas. Son tamaños relativos, no horas ni fechas prometidas. Tras CP-00, estimar cada paquete con el código y la capacidad de ejecución disponibles; mantener CP-16 condicionado al entorno físico.

## Reglas de coordinación

1. Un integrador conserva el baseline del checkout, incluidas modificaciones y archivos sin seguimiento existentes. No usar reset/clean ni una rama que omita cambios locales necesarios.
2. Antes de empezar un paquete, verificar sus dependencias y contratos; no suponer que una propuesta de este documento ya existe.
3. Cada agente recibe un solo paquete y archivos asignados. Cambios compartidos se entregan al integrador como petición concreta, no se editan simultáneamente.
4. PR/entrega pequeña por paquete o subpaso. No hacer un big bang que sustituya todos los dominios a la vez.
5. El integrador integra, verifica y actualiza estado en un registro de ejecución nuevo. Estos documentos siguen describiendo el diseño aprobado/propuesto, no inventan resultados.

### Propiedad de archivos

| Propietario | Archivos |
|---|---|
| Integrador | `App.tsx`, entrada/routing, `index.css`, registro de features, `MASTER.md`, dependencias |
| Estado/contratos | `store/*`, adaptadores y transportes; backend de lectura/órdenes con reserva exclusiva por paquete |
| Operación | Módulos nuevos `features/replay`, `features/camera`, `features/series`, `features/scene-context` |
| Preparación | `features/teams`, `players`, `matchup`, `tournament`, `setup` |
| QA | `docs/qa`, fixtures, reportes y pruebas; no corrige código de otro agente sin coordinación |

Estructura de carpetas propuesta, no existente: `app/`, `features/`, `components/console/`, `lib/api/`, `lib/runtime/`, `test/fixtures/`. No añadir librerías globales por preferencia individual. React 19, TypeScript, Zustand, Tailwind, Radix y Lucide ya existen.

### Olas permitidas

| Ola | Trabajo | Punto de integración |
|---|---|---|
| A | CP-00 | Baseline y mapa de propiedad |
| B | CP-01 y CP-02 en archivos separados | Tokens + contrato de dependencia congelados |
| C | CP-03; luego CP-04 | Shell global y transporte estable |
| D | CP-05; CP-13 en backend reservado | Registro de escenas y slots de módulos |
| E | CP-06, CP-07, CP-08 por módulo | El integrador conecta exports sin ediciones concurrentes de App |
| F | CP-09 y CP-10 por dominio; CP-11 separado | Formularios y persistencia de preparación |
| G | CP-12, CP-14 | Preflight + validación responsive/accesible |
| H | CP-15 → CP-16 → CP-17 | Regresión → ensayo real → dossier |

Si dos paquetes necesitan `main.py`/`obs.py`, reservarlos secuencialmente o entregar patches al propietario. La posibilidad de trabajo paralelo no justifica colisiones.

## Prompt común, listo para copiar

```text
Trabaja en OBS FOX. Ejecuta únicamente el paquete [CP-XX] del documento
docs/control-panel/DELEGACION_IA.md. Lee AGENTS.md, la skill UI/UX local,
design-system/obs-fox-cabina/MASTER.md, PLAN.md y la especificación de interfaz.

Respeta el checkout actual y las dependencias comprobadas del paquete.
Antes de editar, enumera archivos propios y contratos que consumes.
Cabina opera; preparación pertenece a Configuración. PGM/PVW reales mandan.
Navegar, montar y elegir contexto no debe mutar OBS, escenas ni cámara.
Conserva acceso global a recuperación, escenas, eventos, cámara y serie.
Preserva APIs y URLs existentes. No conectes fixtures al transporte real.
Intercepta TODAS las mutaciones y el WS de aplicación para QA automatizada.
No inicies emisión, grabación, escena o juego real como prueba automática.
Si falta un contrato, identifica su propietario y documenta el bloqueo concreto;
no dibujes datos falsos como reales ni sustituyas un error por éxito.

Implementa y verifica el paquete completo. Entrega: archivos cambiados, propósito,
contratos, comandos y resultados de validación, capturas desktop/móvil cuando
aplique, riesgos, dependencias pendientes y reversión. No marques completo por
tener solo build, capturas o mocks cuando se exige ensayo real.
```

## CP-00 — Baseline y extracción segura

**Responsable:** integrador. **Depende:** ninguno. **Tamaño orientativo:** M.

- Inspeccionar status/diffs, identificar archivos nuevos existentes y registrar baseline sin copiar secretos o bases de datos al dossier.
- Mapear componentes, endpoints, timers y rutas, incluyendo panels. Fijar convenciones de módulo y puntos de extensión.
- Crear entorno QA completamente aislado con fixture normal/fallo/replay/estudio apagado; usar la auditoría actual como referencia, no como cobertura completa.
- Extraer tipos/adaptadores compartidos necesarios antes de repartir cambios de `App.tsx`.

**Archivos:** documentación de baseline, fixtures y estructura nueva; App solo por integrador.

**Aceptación:** build/lint reproducibles, lista de advertencias, ninguna pérdida de cambios existentes; fixtures no pueden alcanzar backend real aunque falte un handler. **Evidencia:** diff, log y prueba de bloqueo de red.

## CP-01 — Design system y componentes base

**Responsable:** diseño/frontend. **Depende:** CP-00. **Tamaño:** M.

- Conciliar MASTER y especificación; registrar decisiones nuevas sin borrar invariantes.
- Tokens oscuro/claro, tipografía, espaciado, botones, badges, paneles, foco, diálogo y feedback. Reutilizar primitivas disponibles.
- Calcular contraste por pares efectivos; establecer estados normal/hover/foco/disabled/error y reduced motion.

**Archivos:** tokens y componentes nuevos; integrador aplica cambios globales. **Aceptación:** página de estados con capturas a 1366/375, contraste documentado, labels y foco verificables. **Evidencia:** matriz de componentes y decisiones del MASTER.

## CP-02 — Lectura pasiva, frescura y capacidades

**Responsable:** estado/backend. **Depende:** CP-00. **Tamaño:** L.

- Separar `_revisar_camaras` de `get_state`. Preservar corrección útil mediante acción explícita o servicio automático con estado visible, pruebas y alcance, sin disfrazarlo de GET.
- Adaptador de dependencias con timestamps de origen/recepción, timeout, cancelación y descarte de respuestas viejas. Evitar peticiones superpuestas y polling de categorías ocultas.
- Reconexión con backoff si se mantiene WS; documentar que el canal actual es ready/pong. No exigir un bus nuevo para empezar la UI.
- Publicar contrato opcional de capacidades para OBS, live, replay, LCU/draft y Riot; definir condiciones fresh/stale/offline/unavailable.

**Archivos:** `store/obs.ts`, `store/connection.ts`, runtime nuevo, `obs.py`, `main.py` con reserva exclusiva.

**Aceptación:** mocks del cliente OBS demuestran cero setters/creación al consultar estado; datos antiguos no se rejuvenecen con caché; fallos independientes no contaminan otras capacidades; los GET conservan su contrato existente. **Evidencia:** tests de lectura, secuencias temporales y contrato versionado.

## CP-03 — Shell, rutas y recuperación global

**Responsable:** integrador/frontend. **Depende:** CP-01, CP-02. **Tamaño:** L.

- AppShell con rutas/historial y grupos de navegación propuestos. Preservar paths de panels/overlays.
- Mover recovery fuera del árbol de Cabina. Mostrar contenido temporal, confianza y feedback de retorno; acciones de tiempo/cámara/escena claramente separadas.
- Persistencia al navegar, recargar y abrir preparación; gestionar borradores sin bloquear recuperación.

**Archivos:** entrada/routing, AppShell, RecoveryBar; `App.tsx` por integrador.

**Aceptación:** con replay activo navegar por todas las secciones conserva recovery; con OBS caído y Replay API disponible se puede pedir retorno; ninguna navegación genera mutaciones; deep links/back funcionan. **Evidencia:** trazas de requests y video/capturas desktop/móvil simuladas.

## CP-04 — Órdenes, precondiciones y feedback

**Responsable:** estado/backend. **Depende:** CP-02, CP-03. **Tamaño:** L.

- Modelar sending/accepted/confirmed/failed/unknown con identificador local y relación a sesión; no presentarlo como identificador duradero del servidor si no lo es.
- Verificar `response.ok`, errores funcionales y readback. Snapshot fallido tras ack deja resultado desconocido.
- Bloqueos por recurso, timeout y recuperación prioritaria. No bloquear directorios o retorno por una orden OBS ajena.
- Diseñar precondiciones aditivas para destino/estudio/revisión; rechazar carreras comprobables en backend sin romper clientes actuales.
- Diálogos para detener salida, borrar y resetear, con foco correcto y resultado confirmado. Cortar normalmente sigue siendo una acción directa protegida.

**Aceptación:** doble clic, timeout antes/después de aplicación, 400/500, JSON inválido y cambio externo de PVW cubiertos; sin reintentos automáticos de mutaciones; recovery no queda detrás de una cola bloqueada. **Evidencia:** matriz de órdenes/payloads y pruebas de reconciliación.

## CP-05 — Cabina, escenas y acciones de realización

**Responsable:** integrador/frontend. **Depende:** CP-01, CP-03, CP-04. **Tamaño:** L.

- Nueva composición con SignalStrip, SceneRundown, slots de herramientas, contexto, cámara/serie y recovery global.
- Registro explícito de escenas de show. Excluir escena interna Paneles en UI, atajos y backend. Escenas ajenas requieren clasificación.
- Orden/atajos estables; guardas de estudio/misma escena/confianza y protección ampliada de controles/diálogos.
- Mantener una ruta clara de preparar/tomar Gameplay, distinta de retorno temporal de replay.

**Aceptación:** acciones esenciales disponibles en 1366×768 sin scroll de página; seleccionar contexto no emite orden; números preparan y Enter/C solo actúan con precondiciones válidas; la escena interna no llega a programa por ningún endpoint de show protegido. **Evidencia:** capturas, trazas y pruebas de carrera. Backend reservado mediante CP-04.

## CP-06 — Mesa de repeticiones

**Responsable:** frontend de replay. **Depende:** CP-04, CP-05. **Tamaño:** L.

- Selección estable por sesión/evento; filas no lanzan directamente. Lanzamiento normal/cinemático explícito con tiempo y participantes.
- Frescura y capacidad reales; cambio de partida invalida selección; nuevas jugadas no desplazan el objetivo bajo el cursor.
- Estados de replay/retorno coherentes y recovery independiente; conservar filtros al cambiar herramienta.

**Archivos:** extraer `Repeticiones` y tipos a `features/replay`; no editar App directamente.

**Aceptación:** 503 repetido deshabilita nuevos lanzamientos, mantiene contexto y permite recuperación independiente; evento correcto en payload después de reordenación; retorno se confirma, no se supone. **Evidencia:** fixture de 120 eventos, evento nuevo bajo interacción, partida nueva y timeout.

## CP-07 — Cámara y observación

**Responsable:** frontend de cámara. **Depende:** CP-04, CP-05. **Tamaño:** M.

- Extraer SeguidoCard, mantener caducidad de confirmación, objetivo solicitado y modo automático/manual claramente diferenciados.
- Roster solo de partida vigente, estados unavailable/stale; resumen persistente y restauración accesible.
- Distinguir seguimiento manual, automático nativo y jugador destacado; mostrar límites de confirmación.

**Aceptación:** cambio manual no lo pisa una respuesta antigua; confirmación caduca; auto=true no dibuja cámara confirmada; no se reclama movimiento real desde fixtures. **Evidencia:** pruebas de orden temporal y capturas.

## CP-08 — Serie y control contextual

**Responsable:** frontend de resultados/contexto. **Depende:** CP-04, CP-05. **Tamaño:** L.

- Extraer SerieCard y ControlEscena con resumen fijo y editor accesible.
- Validar BO/resultados/ganador, correcciones y sincronización con torneo; conservar API parcial.
- Alcance compartido explícito; Previa/Programa siguen escena real y no activan escenas al inspeccionar.
- Preparación/reset fuera de operación rápida; errores de aplicar cámaras y análisis usan feedback común.

**Aceptación:** límites y ganador conflictivo cubiertos; cambiar contexto emite cero comandos; edición compartida advierte cuando puede tocar programa; ganador de gráficos no se registra automáticamente como resultado oficial sin acción explícita. **Evidencia:** casos de BO1/3/5/7 y corrección de resultado.

## CP-09 — Enfrentamiento, equipos y jugadores

**Responsable:** frontend de preparación. **Depende:** CP-01, CP-03, CP-04. **Tamaño:** L.

- Extraer dominios sin alterar IDs, roster por rol, suplentes, fotos ni entidades locales.
- Labels, búsqueda, selección y feedback consistentes; estado de borrador preservado.
- Diferencias antes de aplicar match; separar guardar en directorio de aplicar gráficos; mostrar programa afectado.
- Mantener información real ausente como ausente; datos sintéticos exclusivamente en fixtures.

**Aceptación:** seleccionar/editar/guardar/aplicar con error, éxito y cambio de sección; no se sobrescribe borrador por polling; móvil sin doble scroll de formularios ni controles solo por hover. **Evidencia:** fixtures pobladas, nombres largos, fotos faltantes y errores de upload, sin tocar la DB real.

## CP-10 — Configuración, conexiones, torneo y paneles

**Responsable:** frontend de setup. **Depende:** CP-01, CP-03, CP-04. **Tamaño:** L; dividir por dominio después de fijar componentes comunes.

- Conexiones describe OBS / Riot Web API / LCU / Live Client / Replay con sus dependencias reales.
- Rutas por categoría, formulario y guardado uniforme, polling solo de contenido activo.
- Distinguir generar/verificar/aplicar escenas con impacto. Configuración de cámaras avisa cambios sobre mesa/casters.
- Torneo conserva eliminación simple y flujos de resultados; no introducir formatos aparentes sin motor.
- Paneles operativos conservan URLs; separar público/operación, mínimos de tamaño y expandir.

**Aceptación:** rutas anteriores siguen resolviendo; credenciales no aparecen en logs/exports; tabs ocultas no mantienen sondeos innecesarios; confirmar acciones de impacto; UI operable a 375 px y mínimos publicados de docks. **Evidencia:** pruebas de navegación/requests, datos largos y ausencia de secretos.

## CP-11 — Escaleta y sesión persistente

**Responsable:** full stack por dominio. **Depende:** CP-03, CP-04, CP-05. **Tamaño:** L.

- Modelo de sesión/cues, orden, notas, duración estimada y estados; almacenamiento separado de datos de roster/resultados.
- Separar inspeccionar cue, preparar escena y tomar programa. Estado actual de cue no se confunde con PGM.
- Persistir recarga y permitir exportación/importación sanitizada con versión de esquema y validación.

**Aceptación:** recargar conserva sesión; reordenar no cambia hotkeys de escenas; avanzar cue no hace take; JSON inválido/import de otra versión no pisa sesión. **Evidencia:** pruebas de persistencia/migración y fixture de show completo.

## CP-12 — Comprobación previa y modo ensayo

**Responsable:** frontend/runtime. **Depende:** CP-02, CP-03, CP-09, CP-10, CP-11. **Tamaño:** M.

- Checklist con comprobación automática + revisión humana + pendiente/omitido justificado.
- Identificar versión/configuración/sesión ensayadas. Audio, imagen y retorno requieren revisión humana.
- Modo ensayo debe usar transporte fixture aislado, indicador permanente y corte de red al backend real; nunca un fallback silencioso.

**Aceptación:** pasar ensayo no marca listo el entorno real; falta de OBS/audio no se convierte en verde; ningún cambio de modo dispara órdenes. **Evidencia:** prueba de aislamiento y checklist exportado sin datos sensibles.

## CP-13 — Telemetría, incidentes y límite de acceso

**Responsable:** backend/ingeniería con frontend propio. **Depende:** CP-02, CP-04. **Tamaño:** L.

- Contrato nuevo separado para salidas/salud cuando OBS exponga datos: duración, estado de reconexión, frames y audio disponible, con unidades/origen/timestamp.
- Paneles read-only primero; si no existe nivel de audio, No disponible y procedimiento OBS, sin medidor ficticio.
- Bitácora de órdenes/incidentes y exportación sanitizada; límite/rotación de almacenamiento.
- Documentar binding local. Antes de permitir LAN/remoto, implementar autenticación/autorización y protección de mutaciones/WS; arbitraje real si hay varios operadores. No asumir que contraseña OBS o CORS resuelven esto.

**Aceptación:** métricas ausentes no se muestran como cero; caída/recuperación genera incidente agrupado; acknowledge no lo resuelve; export sin secretos. Acceso remoto permanece bloqueado hasta su gate específico. **Evidencia:** contrato de telemetría, pruebas de red y ejemplo sanitizado.

## CP-14 — Accesibilidad, responsive y rendimiento de UI

**Responsable:** especialista QA/frontend. **Depende:** CP-01, CP-05 a CP-10. **Tamaño:** L.

- Verificar teclado, foco, lectores de pantalla, contraste efectivo, labels y estados anunciados sin leer todo el polling.
- 375/390/768/1024/1366/1440/1920, alturas pequeñas, zoom, texto largo y temas.
- Medir sondeos, renders, memoria/CPU de UI y varios docks con contexto de equipo documentado. Evitar suscripción de toda la consola al reloj de un segundo.

**Aceptación:** sin foco oculto ni overflow de documento; acciones frecuentes 44 px en táctil; reduced motion; diálogos no ceden atajos globales; sin tráfico duplicado oculto. Pruebas automáticas complementadas por revisión humana. **Evidencia:** informe de accesibilidad y perfiles antes/después con condiciones.

## CP-15 — Regresión integrada y fallos

**Responsable:** QA independiente de implementación. **Depende:** CP-05 a CP-14. **Tamaño:** L.

- Ejecutar matriz de Validación; integrar scripts existentes con sus interceptores completos. No ejecutar ciegamente scripts antiguos contra servicios conectados.
- Cubrir carreras, doble clic, fallo funcional con HTTP200, 503, datos viejos, reconexión, pérdida de respuesta y cambio de partida.
- Build/lint desde frontend; backend tests relevantes, sin importar módulos con startup real no aislado.

**Aceptación:** artefactos ligados al commit/estado integrado, cero mutaciones reales, ninguna P0/P1 de alcance del piloto abierta sin resolución/limitación explícita. **Evidencia:** reportes, screenshots, trazas y lista de excepciones.

## CP-16 — Ensayo con técnicos y OBS/LoL reales

**Responsable:** técnico operador + QA. **Depende:** CP-15 y entorno de ensayo disponible. **Tamaño:** L, condicionado por equipamiento.

- Sesión no pública con versiones y configuración identificadas. Guion completo, medición de tareas e interrupciones controladas.
- Verificar imagen/audio reales, transición, replay, retorno temporal, cámara manual/automática y recuperación tras fallo.
- Observar cobertura de la partida durante replay, salida grabada, restauración y operación desde OBS como alternativa.

**Aceptación:** evidencia audiovisual y acta por caso; fallos abren incidencias y se repiten tras corrección. Si no hay cliente/OBS/audio disponibles, estado Pendiente de ensayo, nunca completo. **Evidencia:** tabla de tareas/errores/tiempos, video y responsables.

## CP-17 — Dossier y entrega para evaluación

**Responsable:** producto/documentación e integrador. **Depende:** CP-12, CP-13, CP-15; CP-16 para afirmar piloto validado. **Tamaño:** M.

- Actualizar README y matriz implementado/probado/pendiente. Documentar instalación, versiones, backup, rollback y operación de emergencia.
- Guion de demo, capturas limpias, capacidades, métricas medidas, límites de integraciones y procedencia/licencias de recursos.
- Revisar requisitos vigentes del Developer Portal para el alcance concreto; preparar información sobre uso de APIs, dependencias y seguridad. No solicitar acceso ni presentar como aprobado sin autorización/evidencia.
- Si CP-16 falta, el dossier dice Prototipo con QA simulada, no piloto de broadcast.

**Aceptación:** una persona ajena reproduce la demo aislada siguiendo la documentación; cada claim enlaza a una prueba; no hay credenciales ni promesas de aprobación. **Evidencia:** paquete final y revisión cruzada de claims.

## Plantilla de entrega de cada paquete

```markdown
Paquete: CP-XX
Estado: pendiente / en curso / listo para revisión / validado
Baseline y dependencias verificadas:
Archivos y contratos modificados:
Comportamiento resultante:
Validación y evidencia (comando, fecha, entorno):
Mutaciones reales realizadas: ninguna / detalle de ensayo autorizado
Limitaciones y pendientes:
Riesgos y reversión:
Revisión del integrador:
```

No confundir listo para revisión con validado ni probado en fixture con probado en OBS/LoL.
