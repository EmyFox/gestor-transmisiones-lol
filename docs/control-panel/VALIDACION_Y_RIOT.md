# Validación, piloto y presentación para evaluación

Este documento define trabajo futuro. La entrega del 24/10/2026 solo valida la auditoría y la maqueta; no valida el rework implementado ni un evento real.

## 1. Niveles de evidencia

| Nivel | Entorno | Demuestra | No demuestra |
|---|---|---|---|
| L0 | Código/contratos | Estructura y comportamiento previsto | Imagen o comportamiento real |
| L1 | Navegador con fixtures y mutaciones interceptadas | UI, flujos y fallos definidos por fixture | Conexión o imagen OBS/LoL |
| L2 | Servicios reales, lectura pasiva comprobada | Estado de conexión y consultas | Emisión, cámara o retorno visual |
| L3 | Ensayo físico privado y grabado | Operación en configuración identificada | Compatibilidad universal o aprobación externa |
| L4 | Evaluación externa | Solo lo que conste en su respuesta formal | Capacidades fuera del alcance evaluado |

**Condición antes de L2:** corregir F01. El endpoint actual de estado puede modificar transforms de cámara; no llamarlo read-only sin corregir/verificar esa propiedad.

## 2. Matriz de pruebas de aceptación

Todos los casos automáticos usan un transporte aislado, cubren GET y mutaciones y bloquean el WS de aplicación. No basta interceptar únicamente POST de OBS: hay PUT/DELETE, acciones de LoL y provisión de escenas.

| Caso | Preparación | Resultado esperado | Nivel / paquete |
|---|---|---|---|
| T01 · Montaje/navegación | Abrir todas las rutas y categorías | Cero mutaciones; GET de estado sin setters | L0/L1 · CP-02/03 |
| T02 · Preparar/tomar | PGM Gameplay, PVW Análisis, estudio activo | Preparar cambia solo PVW; take confirma destino real | L1; luego L3 · CP-04/05 |
| T03 · Estudio/misma escena | Estudio apagado o PGM=PVW | Take/cut bloqueados con razón accesible | L1 · CP-05 |
| T04 · Atajos | Inputs, IME, select, menús, diálogos y botones | Escribir y activar controles no dispara escenas; modificadores intactos | L1 · CP-05/14 |
| T05 · Escena interna | OBS devuelve Paneles y escenas ajenas | Internas fuera de show; API rechaza destinos no permitidos | L0/L1 · CP-05 |
| T06 · Carrera de PVW | Otro cliente cambia previa antes de ejecutar | Rechazo/reconciliación; no se confirma otro destino como el pedido | L1 · CP-04 |
| T07 · Orden incierta | Aplicación ocurre, respuesta se pierde | Desconocido → consulta; ningún reintento automático | L1 · CP-04 |
| T08 · Replay por evento | 120 eventos y evento nuevo durante selección | ID/sesión y tiempo correctos; selección inmóvil | L1 · CP-06 |
| T09 · Replay sin datos | Live deja de responder o devuelve caché antigua | Nuevos replays bloqueados por frescura; motivo visible | L1 · CP-02/06 |
| T10 · Recuperación global | Replay activo; navegar por todas las secciones | Retorno accesible; borrador intacto; sin cambio OBS implícito | L1; luego L3 · CP-03 |
| T11 · Caídas independientes | OBS perdido, Replay disponible y viceversa | Solo capacidades dependientes se bloquean | L1 · CP-02/03 |
| T12 · Cámara | Respuesta antigua después de cambio manual | No pisa intención nueva; En cámara solo con confirmación fresca | L1; luego L3 · CP-07 |
| T13 · Cambio de partida | Nueva sesión con IDs/timestamps coincidentes | No reusar evento/roster anterior | L1 · CP-06/07 |
| T14 · Resultados | BO1/3/5/7; ganador manual/automático conflictivo | Validación y corrección explícita, alcance claro | L1 · CP-08 |
| T15 · Datos compartidos | PGM y PVW comparten configuración | Advertencia de alcance; cambiar pestaña no muta | L1 · CP-08 |
| T16 · Guardados | Escribir y recibir polling; error HTTP200 funcional | Borrador preservado, error visible, sin Guardado falso | L1 · CP-09/10 |
| T17 · Recuperar sesión | Recarga, importar JSON inválido y versión anterior | Sesión válida conservada; migración o rechazo sin pérdida | L1 · CP-11 |
| T18 · Paneles/docks | Todos los slugs y tamaños operativos definidos | Sin clipping; expandir si tamaño no permite operación | L1 y CEF en L3 · CP-10/14 |
| T19 · Accesibilidad | Teclado, lector, temas, reduced motion, zoom | Foco/labels/contraste/status correctos sin avisos repetidos por polling | L1 + revisión humana · CP-14 |
| T20 · Rendimiento | Show con listas largas y varios docks | Métricas medidas en equipo descrito; sin crecimiento continuo por fugas | L1/L3 · CP-14/16 |
| T21 · Audio/salida | OBS real con señal y grabación de prueba | Audio/video inspeccionados; sin medidores ficticios ni pérdidas silenciadas | L3 · CP-13/16 |
| T22 · Acceso | Intentos sin permisos y origen no autorizado | Mutaciones/WS protegidos antes de LAN/remoto | Prueba aislada · CP-13 |
| T23 · Reconexión | Reiniciar API/OBS durante orden pendiente | Snapshot fresco, sin repetir cola vieja ni declarar STBY confirmado sin lectura | L1; luego L3 · CP-04/16 |
| T24 · Reversión | Retirar nueva UI y restaurar datos de prueba | API/URLs anteriores funcionan; datos preservados | L1/L3 · CP-15/17 |

## 3. Métricas y objetivos

Medir al menos con dos técnicos cuando estén disponibles: uno familiarizado con el sistema y otro que siga el runbook. Si solo participa uno, informar ese límite. Comparar tareas equivalentes en baseline y rework; registrar asistencia y errores. No extrapolar de una muestra pequeña a todos los operadores.

| Tarea | Meta inicial propuesta | Cómo comprobar |
|---|---|---|
| Identificar PGM/PVW y streaming | Respuesta correcta sin navegar | Pregunta durante tarea, no solo lectura posterior |
| Preparar y tomar una escena | Sin cortes accidentales ni confusión de destino | Log de comandos + grabación |
| Recuperación en replay | Control localizable inmediatamente en cualquier sección | Medir tiempo hasta localizar/solicitar; confirmar luego retorno real |
| Cambio manual de cámara | Solicitado/confirmado comprendidos | Explicación del técnico y comparación con imagen |
| Aplicar un match | Distinguir guardado de directorio y gráfico al aire | Tarea de corregir roster con error de guardado inducido |
| Resolver incidencia | Dependencia y siguiente paso reconocibles | Caso controlado con runbook |

Tiempo máximo aceptable de retorno y latencia de órdenes se acuerda tras medir el entorno de replay/OBS. No confundir tiempo de encontrar el botón con tiempo de recuperación del juego.

## 4. Ensayo operativo propuesto

Usar sesión privada, salida de prueba o grabación local; identificar responsable de OBS, versiones, patch de LoL, resolución/escala y recursos del equipo. El entorno del ensayo y cualquier emisión pública deben estar claramente diferenciados.

1. **Preparación:** backup de configuración/datos pertinentes, comprobar controles manuales en OBS, ruta de recuperación y responsabilidades de audio.
2. **Preflight:** conexión, escenas de show, fuentes/cámaras, equipos, roster, logos, patrocinadores, audio y salida. Cada revisión tiene hora y responsable.
3. **Inicio:** carga → previa → casters → draft → análisis → gameplay, validando imagen y datos reales.
4. **Operación:** eventos, cambio de cámara, edición de resultado, pausa y retorno. Comprobar qué ve la audiencia al hacer replay.
5. **Fallo controlado:** perder API/OBS/cliente por separado; observar UI, ruta manual, órdenes inciertas y recuperación. Una persona controla la inyección; otra opera.
6. **Replay/cámara:** verificar posición/tiempo del cliente, movimiento automático visible, objetivo manual y restauración. No aprobar cámara automática por recibir auto=true.
7. **Cierre:** serie/resultados → despedida → detener grabación/salida con confirmación. Revisar archivo grabado y audio, no solo el panel.
8. **Acta:** casos aprobados/fallidos, tiempos, incidencias, recursos, limitaciones y cambios requeridos. Repetir casos fallidos después de corregir.

## 5. Presentación ante Riot: contenido del dossier

Se recomienda demostrar un caso de uso concreto: producción local de un evento comunitario/universitario, técnicos destinatarios, tareas resueltas y evidencia disponible. Es una propuesta de posicionamiento, no una categoría de aprobación concedida por Riot.

Guion de 8–10 minutos propuesto:

| Tramo | Demostración |
|---|---|
| 0–1 min | Problema del técnico y alcance del producto |
| 1–3 min | Preparar escena, confirmar PVW, tomar programa y mostrar evidencia |
| 3–5 min | Seleccionar jugada, replay, regreso y cámara |
| 5–6 min | Corrección de match/serie con alcance y confirmación |
| 6–8 min | Fallo controlado, datos caducados y recuperación |
| 8–10 min | Arquitectura, uso de APIs, pruebas, límites y siguiente piloto |

Si el ensayo real no se ha completado, mostrar una demo aislada con etiqueta permanente. Separar video de ensayo real de la maqueta; no editar ambos como si fueran la misma prueba.

El paquete debe contener:

- Ficha de producto, usuario y flujo; capturas legibles con datos de prueba.
- Matriz de capacidades: implementado, probado en fixture, probado en OBS/LoL, pendiente.
- Arquitectura y uso exacto de Riot Web API, League Client, Live Client, Replay, OBS y RCVolus.
- Versiones/patch/equipo probados, pruebas reproducibles, acta y problemas conocidos.
- Inventario de recursos y dependencias, procedencia y condiciones aplicables; marcas y fotos autorizadas para el material de presentación.
- Configuración local, acceso, tratamiento de credenciales, exportaciones y recuperación.
- Roadmap con impacto y dependencias; solicitud concreta de evaluación o acceso si corresponde.

## 6. Hechos oficiales y decisiones internas

El Developer Portal describe registro de producto y solicitud de acceso de producción. Preparar una UI o una presentación no constituye aprobación. Las condiciones de claves y distribución se revisan según el alcance real del producto. [Riot Developer Portal](https://developer.riotgames.com/docs/portal).

Riot distingue Web APIs, League Client API, Live Client Data API y Replay API. La documentación advierte del soporte limitado del servicio League Client y describe Replay para cámara/reproducción. Inventariar qué usa OBS FOX y validar compatibilidad tras cambios es parte del dossier técnico. [Documentación oficial de LoL](https://developer.riotgames.com/docs/lol).

Estos requisitos externos no deben confundirse con nuestras puertas internas H0–H4. No se promete plazo de revisión, acceso Tournament API, clave de producción, asociación, aprobación ni certificación de Riot. Cualquier requisito vigente debe comprobarse nuevamente al preparar una solicitud efectiva.

## 7. Bloqueos reales y trabajo que puede avanzar

| Pendiente externo | Qué bloquea | Trabajo independiente |
|---|---|---|
| Disponibilidad de técnico/OBS/cliente/audio | CP-16 y claim de ensayo real | Contratos, frontend, fixtures y dossier de prototipo |
| Datos definitivos del evento | Configuración final de show | Plantillas y ensayo con datos sintéticos etiquetados |
| Decisión de uso local/LAN/remoto | Diseño final de acceso y arbitraje | Consola local y contratos de identidad/capacidades |
| Accesos de Riot si se necesitan | Función/API condicionada por ese acceso | UI de indisponibilidad, documentación y flujos locales existentes |
| Evidencia/licencias de recursos de presentación | Uso de esos recursos en el dossier | Marca propia y material de prueba autorizado |

La falta de un pendiente externo no justifica dejar sin terminar trabajo independiente ni fingir su aprobación.
