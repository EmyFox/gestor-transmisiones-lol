> **Nota de archivo (26/12/2026):** este documento es el plan de producto del 24/10/2026. El rework del panel descrito aquí se implementó después (Cabina, Estados, ObsSetup, componentes UI, etc.); el estado actual de funciones está en [`../funciones.md`](../funciones.md). Se conserva como registro de diseño y auditoría.

# OBS FOX — Plan de producto y rework del panel de control

**Versión:** 1.0 · **Fecha:** 24 de octubre de 2026 · **Estado:** listo para delegar implementación.

**Objetivo:** convertir el panel en una consola profesional para técnicos de transmisión de League of Legends, demostrable ante Riot Games y operable bajo presión. La calidad se medirá por claridad, control, recuperación y evidencia, además de acabado visual.

Este paquete entrega auditoría, especificación, maqueta y plan de ejecución. **El rework del producto aún no está implementado.** La maqueta es independiente y todos sus datos son simulados. No se operó OBS, una emisión ni el cliente de LoL para realizar esta auditoría.

## 1. Decisión de producto

Hacer un **rework amplio del frontend por etapas**, conservando las integraciones y los contratos actuales. La base ya resuelve escenas, cámara, repeticiones, equipos y torneo. Lo que falta es organizar esas capacidades como una herramienta consistente de realización, con estados confiables y mecanismos de operación y diagnóstico comunes.

No conviene empezar por reemplazar toda la aplicación ni por añadir efectos visuales. Primero se estabilizan lectura, recuperación y órdenes; después se reconstruye la composición del panel sobre esa base. Los overlays del público quedan fuera del rework visual inicial.

La dirección propuesta conserva OBS FOX, naranja/grises, Geist, Lucide, modo oscuro y modo claro. Mejora densidad, legibilidad y jerarquía; evita copiar interfaces o marcas de Riot.

## 2. Paquete de trabajo

| Documento | Uso |
|---|---|
| [Auditoría UX/UI](AUDITORIA_UX_UI.md) | Problemas, gravedad, evidencia y qué conservar |
| [Especificación de interfaz](ESPECIFICACION_UI.md) | Arquitectura, pantallas, componentes, estados y comportamiento |
| [Delegación a IA](DELEGACION_IA.md) | Paquetes CP-00 a CP-17, archivos, dependencias y aceptación |
| [Validación y presentación](VALIDACION_Y_RIOT.md) | Matriz QA, pruebas operativas, hitos y pendientes del sistema |
| [Maqueta navegable](prototipo.html) | Dirección visual e interacciones locales; sin conexión a servicios |
| [Fuentes y evidencia](FUENTES_Y_EVIDENCIA.md) | Referencias oficiales, límites y reproducción de la auditoría |
| [Reporte de auditoría](../qa/control-panel-audit-20261024/report.json) | 32 capturas, métricas y escenarios de fallo simulados |

Orden de lectura para una IA nueva: `AGENTS.md` → skill del proyecto → `design-system/obs-fox-cabina/MASTER.md` → este plan → auditoría → especificación → paquete asignado.

La especificación es una **propuesta de evolución** del MASTER actual. No sustituir el MASTER ni sus invariantes silenciosamente. CP-01 debe reconciliar y documentar los cambios antes de integrar la nueva UI.

## 3. Diagnóstico ejecutivo

### Problemas prioritarios comprobados

1. **Lectura con efectos sobre OBS.** `GET /api/obs/state` llama a `get_state()` y este a `_revisar_camaras()`, que puede recolocar cámaras. Abrir el panel no garantiza observación pasiva.
2. **Recuperación fuera del alcance.** Con una repetición simulada activa, `Volver al directo` existe en Cabina y desaparece al navegar a Configuración.
3. **Datos antiguos siguen habilitando acciones.** Tras respuestas 503 repetidas de `/api/lol/live`, la última jugada y su botón de repetición continúan habilitados.
4. **Escenas internas mezcladas con el show.** Una fixture que incluye `OBS FOX | Paneles` la ofrece como destino de previa. La descripción de Pantallas afirma que esa escena no se manda a programa, pero el selector no impone esa separación.
5. **Demasiado desplazamiento para operar.** A 1366×768, Cabina tiene un área interna de 720 px con 1163 px de contenido en la fixture. En móvil de 375 px, el documento mide 1836 px; cámara, serie y contexto compiten por espacio y navegación.
6. **Feedback fragmentado.** Hay confirmaciones nativas, mensajes locales, estados optimistas y un bloqueo global de comandos. Falta un contrato común para solicitado, confirmado, fallido y resultado desconocido.

### Lo que se conserva

- Programa y previa provenientes de OBS; seleccionar un contexto no cambia escenas.
- Preparar en previa separado de transición y corte.
- Protección actual de escritura y activación nativa frente a atajos.
- Bloqueo de take/cut sin estudio o con programa igual a previa.
- Recuperación independiente de la pestaña rápida dentro de Cabina.
- Preparación fuera de Cabina y paneles operativos por URL.
- Confirmación real de cámara y caducidad de esa confirmación.
- Trabajo existente de equipos, directorio, torneo, draft y overlays.

## 4. Usuarios y tareas que ordenan el diseño

Hipótesis inicial: una persona puede operar toda la cabina; las responsabilidades pueden repartirse en un ensayo. No se han realizado entrevistas ni pruebas con técnicos en esta entrega.

| Responsabilidad | Necesidad principal | Flujo crítico |
|---|---|---|
| Realización | Saber qué sale y qué sigue | Preparar → revisar → transición/corte → confirmar programa |
| Observación/cámara | Distinguir objetivo pedido y cámara real | Automática/manual → jugador → confirmación → restaurar |
| Repeticiones | Elegir el evento correcto y recuperar el directo | Seleccionar → revisar tiempo/impacto → lanzar → volver |
| Gráficos/resultados | Actualizar contenido sin equivocarse de alcance | Ver destino → editar → revisar diferencia → aplicar → confirmar |
| Ingeniería | Saber qué dependencia falló | Estado → antigüedad → incidencia → procedimiento → recuperación |

Estos son perfiles de trabajo, **no permisos multiusuario ya existentes**.

## 5. Arquitectura propuesta

### Estructura permanente

- **Barra global de estado:** entorno, OBS, datos de partida, emisión/grabación y acceso a incidentes. Detalle técnico bajo demanda.
- **Navegación:** Operación / Preparación / Sistema, con nombres completos y rutas recuperables.
- **Cabina:** estado PGM/PVW y transición; escenas; jugadas; control contextual. Cámara y serie accesibles con una interacción, sin desplazamiento de página en el escritorio principal.
- **Barra global de recuperación:** permanece al navegar, al cambiar de herramienta y con OBS desconectado. Distingue volver al tiempo del juego, restaurar cámara y cambiar escena de OBS.
- **Centro de órdenes e incidentes:** estado de la última orden, errores accionables y registro de sesión.

### Navegación de destino

| Grupo | Pantallas | Migración de lo existente |
|---|---|---|
| Operación | Cabina, Escaleta, Estado e incidentes | Cabina actual + funciones nuevas claramente identificadas |
| Preparación | Enfrentamiento, Equipos, Jugadores, Torneo, Escenas y paneles | Conserva las entidades y URLs operativas actuales |
| Sistema | Conexiones, Configuración | APIs pasa a Conexiones; Pantallas a Escenas y paneles |

No ocultar escenarios, eventos, cámara o serie al cambiar contexto. No construir una segunda consola de video como requisito inicial: se utiliza el multiview real de OBS. Una vista de video futura debe tener presupuesto de rendimiento y aceptación propia.

## 6. Orden de ejecución

| Etapa | Paquetes | Resultado verificable |
|---|---|---|
| E0. Base y contratos | CP-00, CP-01 | Checkout preservado, fixtures, tokens y responsabilidades de archivos fijadas |
| E1. Seguridad de operación | CP-02, CP-03, CP-04 | Lectura pasiva, frescura, recuperación global y órdenes rastreables |
| E2. Nueva Cabina | CP-05, CP-06, CP-07, CP-08 | Escenas, repetición, cámara, serie y contexto en una composición estable |
| E3. Preparación profesional | CP-09, CP-10, CP-11, CP-12 | Flujos consistentes, escaleta y comprobación previa al show |
| E4. Calidad y diagnóstico | CP-13, CP-14, CP-15 | Telemetría, accesibilidad, responsive y regresión con evidencia |
| E5. Ensayo y dossier | CP-16, CP-17 | Ensayo físico documentado y demostración honesta para evaluación |

**Cadena principal de dependencias:** CP-00 → CP-02 → CP-03 → CP-04 → CP-05 → CP-15 → CP-16 → CP-17. No es una estimación de duración: CP-15 exige también los paquetes paralelos indicados en Delegación.

CP-01 puede avanzar tras CP-00 mientras se definen contratos de E1. Las funcionalidades específicas de E2 dependen del shell y de esos contratos. CP-13 puede avanzar tras CP-02 sin bloquear los prototipos visuales; sí condiciona qué telemetría se puede presentar como real.

**No lanzar 18 IA contra los mismos archivos.** La tabla de propiedad y las olas exactas están en Delegación. El integrador es el único que modifica `App.tsx`, los tokens globales y la composición final durante trabajo paralelo.

## 7. Hitos y puertas de salida

| Hito | Requisito | Qué permite afirmar |
|---|---|---|
| H0 · Diseño definido | Auditoría, especificación, maqueta, tareas y preguntas abiertas | Existe un plan profesional revisable. **Es el hito de esta entrega.** |
| H1 · UI implementada | E1/E2 integradas, build/lint y QA con fixtures | Funciona el panel en escenarios simulados |
| H2 · Demostración repetible | E3/E4, demo aislada, guion y recuperación simulada | Puede presentarse un prototipo funcional con límites visibles |
| H3 · Piloto operativo | Ensayo real completo, prueba de fallos y registro audiovisual | Se validó una configuración concreta de OBS/LoL/equipo |
| H4 · Paquete de evaluación | Dossier, permisos y dependencias revisados, evidencia H2/H3 | Está preparado para solicitar evaluación; no implica aprobación de Riot |

Para H1 no basta con una captura bonita. Para H3 no bastan una respuesta HTTP, un build ni una fixture. Los defectos de E1 son bloqueantes para una operación profesional; escaleta avanzada, distribución remota y empaquetado se priorizan según el alcance del piloto.

## 8. Criterios de éxito del rework

Metas propuestas de aceptación; no son resultados medidos con usuarios:

- En 1366×768: PGM, PVW, transición, acceso a escenas, eventos, cámara, serie y recuperación disponibles sin desplazar toda Cabina.
- En 375/390 px: PGM/PVW y recuperación persistentes; herramientas con nombres claros, controles táctiles de 44 px y sin scroll horizontal del documento.
- Ninguna navegación, montaje o selección de contexto dispara órdenes de broadcast.
- Toda acción crítica muestra destino y fase; jamás presenta una respuesta perdida como éxito confirmado.
- Un fallo de LoL no deshabilita controles independientes de OBS, ni un fallo de OBS oculta recuperación del juego.
- La UI muestra cuándo se leyó cada dependencia y deja de habilitar acciones que requieren datos caducados.
- Ninguna escena interna puede llegar a programa por los controles de show, incluidos atajos.
- Cero cambios de escena/salida/cámara reales en QA automatizada; mutaciones interceptadas y verificadas.
- Cero errores nuevos de consola, cero errores de lint y sin nuevas advertencias sin justificar. La base de esta auditoría tiene **13 advertencias**.
- El ensayo con técnicos mide tiempo, errores, comprensión y recuperación; no se inventan porcentajes de mejora.

## 9. Pendientes del sistema y prioridad

| Prioridad | Pendiente | Resolución / condición |
|---|---|---|
| P0 | Lecturas que pueden recolocar cámaras | CP-02; separar corrección explícita/automatización identificada de consultas |
| P0 | Recuperación global y frescura | CP-03/04; no ocultar capacidades independientes |
| P0 | Confirmación de órdenes y escenas internas | CP-04/05; backend también impone precondiciones |
| P1 | Estado de salidas, audio y salud técnica | CP-13; si falta API, mostrar No disponible y procedimiento en OBS |
| P1 | Inicio de sesión operativa / comprobación previa | CP-12; comprobaciones automáticas separadas de revisión humana |
| P1 | Guardados consistentes y cambios al aire | CP-08/09/10; diferencias, alcance, errores y cambios sin guardar |
| P1 | Escaleta y registro de incidentes | CP-11/13; persistencia y recuperación tras recarga |
| P1 | Cámara/replay y retorno con cliente real | CP-16; especialmente movimiento automático y cámara tras replay |
| P1 | Compatibilidad de versiones y dependencias heredadas | CP-16/17; matriz probada, RCVolus y recursos con inventario |
| P1 condicionado | Autenticación y exclusión entre operadores | Obligatorio antes de LAN/remoto/múltiples operadores; no basta un selector visual de rol |
| P2 | Instalador, actualizaciones y restauración | Después del piloto local; Tauri u otra opción requiere decisión propia |
| P2 | Mezcla avanzada, clips externos y automatización de show | Diseñar tras validar requisitos; no prometer capacidades actuales |
| P2 | Integración Tournament API / distribución pública | Validar necesidad y acceso con Riot; el torneo local no prueba esa integración |

## 10. Decisiones tomadas y asuntos que requieren evidencia

**Tomado:** priorizar consola local para un operador; compatibilidad con paneles existentes; rework incremental; estado real como autoridad; confirmación explícita para acciones con gran impacto; sin confirmaciones repetitivas para cada corte normal; demo aislada; marca OBS FOX propia.

**A validar con un ensayo:** reparto de técnicos; resolución real del puesto; uso de teclado/controlador; latencia tolerable; necesidad de video dentro del panel; destino/plataforma y audio; cómo se produce una repetición sin perder cobertura de la partida; necesidad de red remota.

La arquitectura queda preparada para esos ajustes. El plan no depende de obtener esas respuestas para comenzar CP-00 a CP-10. CP-16 convierte las hipótesis en evidencia y CP-17 limita el discurso a lo demostrado.

## 11. Cómo delegar

Copiar el prompt común de [Delegación](DELEGACION_IA.md), añadir un solo paquete y sus dependencias cumplidas. Exigir entrega con archivos, cambios, validación, riesgos y pendientes. El integrador revisa el diff y ejecuta la matriz pertinente antes de marcar el paquete completo.

Estado inicial de todos los paquetes de implementación: **pendiente**. Esta auditoría no certifica su ejecución.

## 12. Evidencia de esta entrega

- Auditoría del código actual y revisión visual de capturas de Cabina, preparación y secciones del panel.
- 32 capturas automatizadas: 1920, 1440, 1366, 1024, 768, 390 y 375 px según pantalla.
- Sin desbordamiento horizontal del documento ni errores de JavaScript en los escenarios ejecutados.
- Escenarios de repetición activa, fallo de datos, misma escena, estudio desactivado y OBS desconectado, todos simulados.
- API y WebSocket de aplicación interceptados; sin conexiones a OBS/backend/juego y sin mutaciones de transmisión.
- Build de frontend correcto y lint sin errores, con 13 advertencias previas al rework.
- Maqueta independiente: 12 capturas adicionales, siete comprobaciones de navegación/estado y enlaces relativos del paquete válidos. Sin solicitudes de red ni errores de JavaScript.

Los detalles de cobertura, limitaciones y reproducción están en [Fuentes y evidencia](FUENTES_Y_EVIDENCIA.md).
