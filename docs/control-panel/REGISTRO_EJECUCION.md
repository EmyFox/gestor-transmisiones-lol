# Registro de ejecución del rework

Documento operativo del integrador. `PLAN.md` y `DELEGACION_IA.md` describen el
diseño; aquí se registra **qué se ejecutó, cómo se verificó y qué queda abierto**.
No se marca un paquete como validado por tener solo build o capturas.

Fecha de esta entrada: 24 de octubre de 2026. Actualizado: 25 de octubre de 2026.

## Estado de paquetes

| Paquete | Estado | Evidencia |
|---|---|---|
| CP-00 · Baseline | **Listo para revisión** | `docs/qa/control-panel-baseline/` |
| CP-01 · Design system | **Listo para revisión** | `docs/control-panel/ESTADOS_UI.md` + `/sistema/estados` |
| CP-02 · Lectura pasiva y frescura | **Listo para revisión** | tests + QA de navegador |
| CP-03 · Shell y recuperación global | Parcial (recuperación, rutas, borrador de torneo) | QA de navegador |
| CP-04 · Órdenes y feedback | **Listo para revisión** | QA de navegador |
| CP-05 · Cabina y escenas | **Listo para revisión** (escenas internas + ControlEscena extraído) | tests + QA |
| CP-06 · Mesa de repeticiones | **Listo para revisión** | QA de navegador + panel |
| CP-07 · Cámara y observación | **Listo para revisión** | QA de navegador |
| CP-08 · Serie y control contextual | Parcial (serie extraída) | QA de navegador + panel |
| CP-09 · Equipos y jugadores | Parcial (dominios extraídos; flujo guardar/aplicar pendiente) | build + QA de navegador |
| CP-10 · Configuración y conexiones | **Listo para revisión** (ControlEscena fuera; credenciales auditadas: 0 hallazgos) | build + QA |
| CP-11 · Escaleta y sesión | **Listo para revisión** | QA de navegador |
| CP-12 · Comprobación previa | **Listo para revisión** | QA + ensayo en seco |
| CP-13 · Telemetría e incidentes | Parcial (salud OBS + bitácora; audio no disponible) | endpoint + QA |
| CP-14 · Accesibilidad y responsive | **Listo para revisión** (estructural; lector real pendiente) | `accesibilidad_responsive.py` |
| CP-15 · Regresión integrada | Parcial (fallos, carreras y timeout cubiertos) | `fallos_y_carreras.py` |
| CP-16 · Ensayo con técnicos | **Pendiente de ensayo físico** | — |
| CP-17 · Dossier | **Listo para revisión** | `DOSSIER_ENTREGA.md` |

## CP-00 · Baseline

- Baseline registrado en `docs/qa/control-panel-baseline/BASELINE.md`, con
  build/lint/test reproducibles y mapa de rutas y sondeos.
- Sin pérdida de cambios locales: no se hicieron `reset`, `clean` ni `stash`.

## CP-01 · Design system y componentes base

**Hecho**

- Catálogo `/sistema/estados` con botones (normal, primario, peligro,
  deshabilitado, foco), etiquetas, fases de orden, campo con error, diálogo de
  impacto y movimiento reducido. Carga bajo demanda; no entra en la navegación
  operativa ni en el bundle principal.
- Primitivas nuevas: `StatusBadge`, `CommandFeedback`, `Panel`, `ConfirmDialog`.
  Se aplican ya en Cabina (fases de orden y confirmación de salida).
- Contraste WCAG calculado sobre tokens reales; corregido el único par que
  fallaba (`idle-ink` en tema claro: 4.39 → 5.11).
- `MASTER.md` ampliado con las invariantes observables, sin sustituirlo.

**Evidencia:** `docs/control-panel/ESTADOS_UI.md`,
`docs/qa/sistema_estados.py` (7/7), `docs/qa/control-panel-cp01/`,
`docs/qa/contrast_check.py` (22/22 pares AA).

**Pendiente:** migrar las secciones antiguas de `App.tsx` a las primitivas;
prueba con lector de pantalla real (CP-14).

## CP-02 · Lectura pasiva, frescura y capacidades

**Comportamiento resultante**

- `GET /api/obs/state` ya **no** reencuadra cámaras. El reencuadre es la acción
  explícita `POST /api/obs/camaras/revisar` y su resultado se publica en
  `camera_review` dentro del estado.
- El estado incluye `read_at` (ISO UTC) y listas aditivas `show_scenes`,
  `internal_scenes` y `foreign_scenes`.
- El frontend guarda `updatedAt`/`failedAt` y muestra la antigüedad de la
  lectura de recuperación. Un fallo de `/api/lol/live` deja de rejuvenecer los
  datos y **deshabilita** los lanzamientos de repetición.
- Con OBS caído, el estado desconectado se cachea 8 s: varios paneles pueden
  sondear sin encolar una espera de conexión por cada lectura.
- La UI muestra `Orden aceptada` → `Orden confirmada` (o `fallida`/`desconocida`)
  tras releer OBS.

**Archivos**

- `backend/app/obs.py`: `get_state` sin efectos, `revisar_camaras`,
  `_revisar_camaras(forzar)`, `_revision_camaras`, `is_internal_scene`.
- `backend/app/main.py`: `POST /api/obs/camaras/revisar`; import.
- `backend/tests/test_obs_passive.py` (16 pruebas).
- `frontend/src/lib/freshness.ts`, `store/obs.ts`.
- `frontend/src/components/Cabina.tsx`, `ObsSetup.tsx`, `App.tsx`.

**Validación**

| Comprobación | Resultado |
|---|---|
| `python -m unittest tests.test_obs_passive` | 16/16 correctas |
| `python -m unittest discover -s tests` | 120 correctas (sin regresiones) |
| `npm run build` | correcto |
| `npm run lint` | 13 advertencias, 0 errores (sin cambios respecto al baseline) |
| `docs/qa/control_panel_safety.py` | 31 comprobaciones, 0 errores de consola |
| `docs/qa/paneles_behavior.py` | 9 comprobaciones, 0 errores, 0 mutaciones reales |

El QA de navegador verifica, con `/api/**` interceptado: escena interna oculta,
orden confirmada por relectura, repetición con datos frescos, bloqueo con datos
caídos, navegación con URL e historial, recuperación persistente fuera de Cabina,
retorno confirmado, botón Atrás y ausencia de scroll/desbordamiento a 1366×768 y
375×812. Capturas en `docs/qa/control-panel-cp02/`.

**Mutaciones reales:** ninguna. Las pruebas de navegador interceptan `/api/**`.

**Riesgos y reversión**

- El reencuadre automático de cámaras al conectar un dispositivo ya no ocurre.
  Se sustituye por el botón explícito en Configuración → Motor OBS. Si se
  quisiera automatizar, debe ser un servicio con estado visible y pruebas, no un
  efecto secundario de un GET.
- Reversión: restaurar la llamada a `_revisar_camaras` en `get_state` y eliminar
  el endpoint; el resto es aditivo.

## CP-03 · Shell y recuperación global (parcial)

**Hecho**

- `LiveRecovery` vive en el shell (`PanelCompleto`), no dentro de Cabina, y se
  mantiene al navegar, al cambiar de herramienta y con OBS desconectado.
- Confirma el retorno con la respuesta de la API (`ok` real, no optimismo) y
  muestra la antigüedad del estado de repetición.
- Navegación con historial y deep links: `/`, `/escaleta`, `/preflight`,
  `/equipos`, `/enfrentamiento`, `/jugadores`, `/apis`, `/pantallas`,
  `/torneo`, `/config`, más los alias `/conexiones` y `/escenas` y la
  referencia `/sistema/estados`.
  `history.pushState` + `popstate`; el botón Atrás del navegador restaura la
  sección anterior.
- Borrador del torneo persistido en `sessionStorage`: sobrevive a cambiar de
  sección y a recargar la pestaña, y se descarta al cerrarla.
- Borrador de Mesa y casters persistido igual: un cambio sin guardar sobrevive a
  cambiar de categoría en Configuración.
- Backend sirve esas rutas como SPA en producción (`FOX_SERVE_FRONTEND=1`).
  `/paneles/*` sigue intacto.

**Pendiente de CP-03**

- Borradores de Enfrentamiento, Equipos y Jugadores (no se aplicó para no
  arriesgar la carga desde el servidor; requiere guardas por entidad).
- Indicador de contenido temporal/confianza en la propia franja.

## CP-04 · Órdenes (parcial)

**Hecho**

- `command()` modela `sending → accepted → confirmed / failed / unknown` con
  identificador local, verifica `response.ok`, rechaza `ok:false` con HTTP 200 y
  exige relectura. Si la relectura falla, el resultado es **desconocido**, nunca
  éxito.
- Timeout de 10 s con `AbortController`: al vencer, la orden queda en
  **desconocida** (pudo aplicarse), no en fallo seguro.
- Cabina muestra la fase con `CommandFeedback`.
- Transición, corte y preparación de previa verifican el estado leído.
- Detener/iniciar transmisión y grabación usan un `<dialog>` nativo con foco
  atrapado, Escape y retorno de foco. Cancelar no emite ninguna orden
  (comprobado en QA).
- `window.confirm` eliminado de la consola: torneo, equipo, jugador, clave de
  Riot y contraseña de OBS pasan por un proveedor único de confirmación
  (`ConfirmProvider` + `useConfirm`) con el mismo diálogo accesible.
- Reserva por recurso: una orden de `obs` pendiente ya no bloquea una de `lol`
  o `hud`. La recuperación y los guardados de directorio usan `fetch` propio y
  nunca esperan a una orden OBS.

**Pendiente de CP-04**

- Precondiciones de destino/estudio en los endpoints restantes de salida
  (transmisión/grabación ya dependen de confirmación explícita en UI).
- Un documento con dos operadores simultáneos sigue fuera de alcance: el
  arbitraje real es requisito de CP-13 antes de LAN/remoto.

**Añadido de precondiciones**

- `POST /api/obs/transition` rechaza (409) sin previa, con previa igual a
  programa o con una escena interna en previa. Antes devolvía 200 sin hacer nada.
- Pruebas: `TransicionTest` (4 casos) con cliente OBS simulado.

## CP-05 · Escenas (parcial)

- Registro explícito de escenas internas en backend y frontend. `OBS FOX |
  Paneles` (y prefijos `OBS FOX | Panel`) se rechazan en previa, corte,
  transición y activación con `409`, y no aparecen en el rundown ni en los
  atajos.
- Escenas ajenas se reportan como `foreign_scenes` para clasificarlas; no se
  bloquean para no romper sets existentes.
- A 1366×768, programa/previa, transición/corte, rundown, operación rápida,
  control de escena y recuperación caben sin desplazar la página (comprobado en
  QA de navegador).

## CP-06 · Mesa de repeticiones

**Hecho**

- Extraída de `App.tsx` a `features/replay/` (`ReplayTable`, `useVivoPartida`,
  `types`). `App.tsx` pasa de 262 KB a 230 KB.
- **Seleccionar no lanza**: la fila selecciona por `id`; el detalle muestra
  tiempo, participantes y el aviso de contexto, y el lanzamiento es un botón
  explícito (normal o épica).
- La selección se valida en render: un reinicio de partida (tiempo hacia atrás,
  menos eventos o cambio de equipos) o un evento ausente la anulan.
- Los eventos nuevos no desplazan el objetivo seleccionado (selección por `id`,
  no por índice).
- Frescura real: con `/api/lol/live` caído o viejo, lanzar queda deshabilitado;
  «Cortar y volver al directo» sigue disponible.
- Filtros persistidos en `sessionStorage`: sobreviven a cambiar de herramienta.
- Fase visible: enviando → aceptada → confirmada por el estado de repetición;
  timeout de 10 s ⇒ desconocida.
- El panel `/paneles/eventos` usa el mismo componente.

**Evidencia:** `control_panel_safety.py` (6 comprobaciones nuevas de repetición),
`paneles_behavior.py` (panel de eventos), captura
`docs/qa/control-panel-cp02/cabina-replay-seleccion-1366.png`.

**Pendiente:** verificación con Replay API y cliente reales (CP-16); el estado
«en vivo» de la repetición sigue dependiendo del sondeo de 1,5 s.

## CP-07 · Cámara y observación

**Hecho**

- Extraída a `features/camera/CameraCard.tsx`.
- Distingue objetivo solicitado (`seguidoSolicitado`), cámara confirmada
  (`camara.confirmada`) y modo automático/manual. En automático no se dibuja una
  cámara confirmada.
- La confirmación caduca a los 3 s sin relectura; un cambio manual invalida
  respuestas antiguas mediante contador de revisión.
- Un fallo de lectura limpia roster y confirmación (`Sin datos de partida ·
  reintentando`) y deshabilita el selector: no se ofrece un roster viejo.
- Roster limitado a la partida vigente.

**Evidencia:** QA de navegador («manual camera targets and confirms the chosen
player»), `paneles/behavior-results.json` (contrato `lol/seguido`).

**Pendiente:** movimiento real de cámara con cliente/OBS (CP-16); no se afirma
desde fixtures.

## CP-08 · Serie y control contextual (parcial)

**Hecho**

- Extraída `SerieCard` a `features/series/`.
- Ganador por marcador y ganador declarado coexisten; si el declarado contradice
  el marcador se muestra un aviso explícito en vez de resolverlo en silencio.
- Reiniciar la serie pide confirmación con `<dialog>`; cancelar no emite nada.
- El alcance compartido se anuncia: «Se aplica al HUD y al cierre · no cambia
  escenas».
- Feedback de guardado correcto/fallido en la propia tarjeta.
- Cabina mantiene la serie en modo compacto (preparar BO y reiniciar pertenece a
  Preparación/panel), evitando controles de preparación en la operación rápida.

**Pendiente:** sincronización con el torneo y el flujo de aplicar cámaras/análisis
con feedback común (siguen en `App.tsx`); `ControlEscena` aún no está extraído.

## CP-09 · Equipos y jugadores (parcial)

**Hecho**

- Extraídos `EquiposSection`, `JugadoresSection` y los componentes compartidos de
  plantilla (`PickerJugador`, `RosterPanel`, `PickerEquipo`, `BotonSubir`) a
  `features/equipos/` y `features/jugadores/`.
- Modelo compartido en `features/equipos/model.ts`: tipos de equipo, roster,
  roles y operaciones puras (asignar, intercambiar, banquillo, normalizar). Sin
  cambios de contrato ni de IDs.
- `CAMPO` y `esVideo` pasan a `lib/ui.ts` para evitar duplicación.
- `App.tsx`: **262 KB → 125 KB**.
- `EnfrentamientoSection` y `TorneoSection` también extraídos
  (`features/matchup/`, `features/tournament/`), con tipos de torneo propios.
- El borrado de jugador usa el diálogo común y conserva la guarda de `id`.

**Validación**

- `npm run build` correcto; `npm run lint` sigue en 13 advertencias (sin
  regresión).
- QA de navegador: equipos, jugadores, enfrentamiento y torneo montan tras la
  extracción; el borrado de jugador pide confirmación sin mutar al cancelar.
- Sin pruebas funcionales nuevas de guardado/aplicación: se conserva el
  comportamiento previo, no se afirma más.

**Pendiente**

- Diferencia antes de aplicar match, separar «guardar en directorio» de
  «aplicar gráficos» y verificación móvil de formularios sin doble scroll.

## CP-11 · Escaleta y sesión

**Hecho**

- Nueva sección `/escaleta` con cues ordenables, título, tipo, duración, notas y
  estado (`pendiente`, `listo`, `en aire` como **nota**, `hecho`).
- Persistencia en `localStorage` con esquema versionado; exportación e
  importación JSON validadas (versión y forma) con confirmación de reemplazo.
- Reordenar no toca atajos de escena; avanzar o marcar un cue **no** emite
  ninguna orden ni cambia PGM. La UI lo dice de forma explícita.
- Duración total estimada y nombre de sesión.

**Validación:** QA de navegador: añadir un cue, recargar y comprobar que
persiste, con cero mutaciones.

**Límite:** la sesión vive en el navegador, no en un servidor compartido.

## CP-12 · Comprobación previa

**Hecho**

- Nueva sección `/preflight` con comprobaciones automáticas de solo lectura:
  API local, OBS/estudio, set de escenas, partida, API de repetición y salud
  técnica.
- Revisión humana separada (audio, imagen/overlays, retorno al directo) con
  estados revisado/omitido; omitir exige justificación escrita.
- Exportación del checklist sin credenciales, con incidentes de la sesión.
- **Ensayo en seco**: bloquea toda mutación a `/api/**` desde el navegador y
  muestra una franja permanente. Las lecturas siguen siendo reales; no se
  presenta como transporte fixture.

**Validación:** QA: activar ensayo con confirmación, intentar iniciar
transmisión y comprobar que la orden se bloquea y se registra como fallo, sin
mutación interceptada.

## CP-13 · Telemetría e incidentes (parcial)

**Hecho**

- `GET /api/obs/salud` devuelve salidas, reconexión, frames y métricas de motor
  con `None` cuando OBS no las expone; la UI muestra «No disponible».
- Bitácora de incidentes (fallos y resultados desconocidos, máx. 50) persistida
  en `localStorage`, exportable y vaciable con confirmación. Sobrevive a recargar
  la pestaña; comprobado en QA.
- Auditoría `secretos.py`: el valor de credenciales de `backend/.env` no aparece
  en documentación, reportes ni interfaz (443 archivos revisados, 0 hallazgos).
- Pruebas: la lectura de salud no muta OBS y no inventa métricas.

**Pendiente:** audio real y contrato de telemetría versionado.

## CP-14 · Accesibilidad y responsive (parcial)

- Sin desbordamiento horizontal a 375, 768, 1024, 1366, 1440 y 1920 en QA.
- Foco visible verificado por teclado; diálogos con Escape y retorno de foco.
- Pendiente: lector de pantalla real, zoom, alturas pequeñas y medición de
  rendimiento con varios docks.

## CP-15 · Regresión integrada (parcial)

- Scripts con interceptación total de `/api/**`: seguridad, paneles, estados y
  contraste.
- Cubre datos caídos, selección/lanzamiento, partida nueva, filtros, serie,
  cámara, navegación, recuperación, borrado y ensayo en seco.
- Cubre HTTP 200 con `ok:false`, relectura sin cambio, timeout de UI, doble clic
  y guardado de contraseña sin confirmación de OBS.
- Pendiente: matriz completa de `VALIDACION_Y_RIOT.md` con cliente real y
  artefactos ligados a un commit.

## CP-10 · Configuración y conexiones (parcial)

- Navegación agrupada en **Operación / Preparación / Sistema** en escritorio; en
  móvil se mantiene la barra horizontal sin encabezados.
- `APIs` pasa a **Conexiones** y `Pantallas` a **Escenas y paneles**. Las rutas
  anteriores siguen resolviendo (`/apis`, `/pantallas`) y se añaden alias
  `/conexiones` y `/escenas`.
- `ConfiguracionSection` y sus tarjetas (`MesaCard`, `AnalisisPesosCard`,
  `CintaCard`, `PatrociniosEditor`, `HudJuegoCard`, `PanelGameplayCard`) se
  extraen a `features/setup/`. `App.tsx` queda en **53 KB**.
- Las categorías de Configuración se montan solo cuando están activas: una
  pestaña oculta ya no mantiene sondeos ni formularios en memoria.
- `ControlEscena` y `PatrociniosCard` se extraen a `features/scene-context/`.
  `App.tsx` queda en **53 KB**.
- Pendiente: auditoría de credenciales en logs/exportaciones y mínimos de los
  docks.

## CP-14 · Accesibilidad y responsive

- `accesibilidad_responsive.py`: nombres accesibles en todos los botones,
  objetivos táctiles ≥44 px en móvil, sin desbordamiento a
  375/390/768/1024/1366/1440/1920, foco visible por teclado y movimiento
  reducido sin transiciones.
- Se corrigió el alto de pestañas de operación y navegación en móvil a 44 px.
- Límite: revisión estructural, no una prueba con NVDA/VoiceOver ni con usuarios.

## CP-15 · Regresión integrada (parcial)

- `fallos_y_carreras.py` con `/api/**` interceptado:
  - HTTP 200 con `ok:false` ⇒ fallo visible, no confirmación.
  - Orden aceptada sin cambio en la relectura ⇒ **resultado desconocido**.
  - Doble clic ⇒ una sola orden.
  - Timeout de 10 s ⇒ resultado desconocido, no éxito.
- Pendiente: artefactos ligados a un commit y el resto de la matriz de
  `VALIDACION_Y_RIOT.md`.

## CP-16 · Ensayo con técnicos

**Pendiente de ensayo físico.** No hay OBS, cliente de LoL, audio ni salida real
en este entorno. No se marca completo ni se presentan fixtures como emisión.

## CP-17 · Dossier

- `docs/control-panel/DOSSIER_ENTREGA.md`: implementado/probado/pendiente, guion
  de demo aislada, límites, respaldo/reversión y claims que no se hacen.
- Sin credenciales ni afirmaciones de aprobación de Riot.

## Pendientes inmediatos

1. CP-10: Conexiones/Configuración/Pantallas y `ControlEscena`.
2. Completar CP-08 y CP-09 (flujo guardar vs aplicar, sincronización con torneo).
3. CP-13/CP-14/CP-15: audio, lector real y matriz completa de regresión.
4. CP-16: ensayo físico con OBS/LoL; después revisar CP-17 con evidencia real.
