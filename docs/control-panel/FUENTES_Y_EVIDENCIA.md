# Fuentes y evidencia de la auditoría

Revisión: 2026-10-24. Las recomendaciones son decisiones de diseño de OBS FOX; las fuentes oficiales se usan para fundamentar aspectos concretos, no para atribuirles aprobación del producto.

## Fuentes primarias

| Fuente | Uso acotado |
|---|---|
| [OBS Studio Overview — Studio Mode](https://obsproject.com/kb/OBS-Studio-Overview#studio-mode) | Separar preparación en previa de transición a programa; revisar fuentes compartidas |
| [Protocolo obs-websocket 5.x](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md) | Referencia para estados, eventos, solicitudes y telemetría; no supone que OBS FOX ya implemente todos ellos |
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/) | Contraste, teclado, foco, tamaños y mensajes; la meta táctil interna de 44 px no se presenta como mínimo AA universal |
| [React — useEffect](https://react.dev/reference/react/useEffect#connecting-to-an-external-system) | Limpieza de suscripciones/timers; referencia de implementación recomendada por la skill local |
| [Riot Developer Portal](https://developer.riotgames.com/docs/portal) | Registro, tipos de acceso y seguridad de claves al definir el alcance de evaluación |
| [League of Legends — documentación](https://developer.riotgames.com/docs/lol) | Diferencias entre APIs, soporte de League Client y capacidades documentadas de Replay/Live Client |

Se consultaron las páginas oficiales de OBS, protocolo OBS, WCAG y Riot durante esta auditoría. La referencia React proviene de la skill local y no se utilizó para afirmar cambios específicos de versión.

## Guía de diseño local

- `.agents/skills/ui-ux-pro-max/SKILL.md` y `design-system/obs-fox-cabina/MASTER.md` leídos antes del diseño.
- Consulta `broadcast operations dashboard dark --design-system --density 7`: coincide el patrón de consola de estado. Se descartan glassmorphism, fuentes remotas y propuestas de landing por no encajar con la operación.
- Consulta `keyboard focus destructive confirmation --domain ux`: coincide con confirmaciones de impacto y foco. Diferencia explícita entre foco AA y meta mejorada.
- Consulta React inicial sin resultados; reintento `subscriptions rerender --stack react` produjo guía verificada de limpieza de efectos. No se persistió un resultado vacío como design system.
- El MASTER actual se conserva. La nueva especificación es una propuesta a conciliar por CP-01.

## Mapa de evidencia del checkout

| Evidencia | Localización / símbolo |
|---|---|
| Montaje de secciones, rutas y runtime | `frontend/src/App.tsx`: `PanelCompleto`, `App`, `useObsRuntime`, `ConfiguracionSection` |
| Replay y conservación de datos tras fallos | `App.tsx`: `Repeticiones`, efecto `leer` y `repetir` |
| Cámara y confirmación | `App.tsx`: `SeguidoCard`, `confirmacionAt`, `revision` |
| Serie y guardado optimista | `App.tsx`: `SerieCard`, `aplicar`, cálculo de `ganador` |
| Recuperación y escenas | `frontend/src/components/Cabina.tsx`: `LiveRecovery`, `EscenasPanel`, `RUNDOWN` |
| Contrato de comandos | `frontend/src/store/obs.ts`: `command`, `refresh`, `ObsState` |
| Contexto real | `frontend/src/lib/scene-context.ts`: `sceneContext` |
| Lectura con efecto de cámara | `backend/app/obs.py`: `get_state`, `_revisar_camaras`, `_colocar_camara` |
| Rutas de control y WS | `backend/app/main.py`: `/api/obs/*`, `/api/lol/*`, `websocket_status` |
| Layout y tamaño | `frontend/src/index.css`: `.cabina`, `.console-*`, `.panel-shell` |

Preferir símbolos a números de línea para que las referencias sigan siendo localizables tras extraer módulos. La auditoría refleja este checkout, que contiene modificaciones previas ajenas a esta entrega.

## Auditoría ejecutada

Script nuevo: [control_panel_audit.py](../qa/control_panel_audit.py).

Datos: [report.json](../qa/control-panel-audit-20261024/report.json). Capturas en el mismo directorio.

Resultados:

- 32 capturas de pantallas/estados; cero errores de JavaScript en la ejecución.
- Cero capturas con `scrollWidth` del documento superior al viewport.
- Cero mutaciones solicitadas por las navegaciones de esta auditoría; el interceptor de mutaciones permanece instalado para bloquear cualquiera.
- Cero rutas de fixture desconocidas. Recursos externos bloqueados; imágenes ausentes en estas fixtures no son defectos atribuidos al producto.
- Hallazgos reproducidos: escena interna preparable, live con 503 que conserva replay habilitado, recovery que desaparece fuera de Cabina; guarda de misma escena correcta.
- Build correcto: [build.log](../qa/control-panel-audit-20261024/build.log).
- Lint exit 0 con 13 advertencias: [lint.log](../qa/control-panel-audit-20261024/lint.log). No se modificó código de producción para ocultarlas.

Los handlers de error/recuperación del backend y las operaciones físicas no se ejecutaron: la prueba evalúa la UI bajo respuestas simuladas. No reemplaza una suite de regresión del rework.

### Reproducción

Desde la raíz, iniciar un Vite dedicado en otra terminal:

```powershell
Set-Location frontend
npm.cmd run dev -- --host 127.0.0.1 --port 5184 --strictPort
```

Desde la raíz en una segunda terminal:

```powershell
.\.venv\Scripts\python.exe docs/qa/control_panel_audit.py
```

No hace falta arrancar FastAPI, OBS ni LoL. El script instala interceptores antes de navegar. No usar los scripts antiguos como prueba conectada sin revisar primero si sus GET pueden tener efectos y si interceptan todos los transportes.

Build y lint desde frontend:

```powershell
npm.cmd run build
npm.cmd run lint
```

## Maqueta

[prototipo.html](prototipo.html) es HTML/CSS/JS independiente sin fetch, WebSocket ni servicios. Simula PGM/PVW, selección de jugada, replay/retorno, pérdida de datos, desconexión y navegación a preparación. No modifica el producto ni sus datos.

Sus capturas y verificaciones se guardan en `docs/qa/control-panel-audit-20261024/prototype-*`. La maqueta cubre jerarquía y algunas interacciones; el contrato completo de implementación es `ESPECIFICACION_UI.md`, incluidas cámara, serie, formularios y permisos que aún no están implementados en la maqueta.

Verificación ejecutada: [prototype-report.json](../qa/control-panel-audit-20261024/prototype-report.json), 12 capturas, siete comprobaciones, sin errores JavaScript, sin requests de red y sin enlaces relativos rotos en los seis documentos Markdown. [Script de verificación](../qa/control_panel_plan_verify.py).

```powershell
.\.venv\Scripts\python.exe docs/qa/control_panel_plan_verify.py
```

Revisión visual realizada sobre las capturas de escritorio/móvil y preparación durante replay. No se afirma conformidad completa de accesibilidad de la maqueta.
