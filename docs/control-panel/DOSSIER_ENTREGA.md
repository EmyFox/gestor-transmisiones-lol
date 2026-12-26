# Dossier de entrega · OBS FOX

**Estado:** prototipo con QA simulada. **No** es un piloto de broadcast validado.

Este documento acompaña a `PLAN.md` y al `REGISTRO_EJECUCION.md`. Cada
afirmación se limita a lo ejecutado; el ensayo físico con OBS/LoL/audio sigue
pendiente (CP-16).

## Qué se implementó

| Paquete | Estado | Qué existe |
|---|---|---|
| CP-00 | Listo para revisión | Baseline, fixtures y mapa de rutas/sondeos |
| CP-01 | Listo para revisión | Tokens, primitivas, `/sistema/estados`, contraste AA |
| CP-02 | Listo para revisión | Lectura pasiva de OBS, frescura, reencuadre explícito |
| CP-03 | Parcial | Shell, rutas con historial, recuperación global, borradores de torneo y mesa |
| CP-04 | Listo para revisión | Fases de orden, readback, timeout, diálogos accesibles, reserva por recurso |
| CP-05 | Listo para revisión | Escenas internas excluidas, ControlEscena extraído |
| CP-06 | Listo para revisión | Mesa de repeticiones con selección y lanzamiento explícitos |
| CP-07 | Listo para revisión | Cámara: pedido vs confirmado, caducidad, roster vigente |
| CP-08 | Parcial | Serie extraída, ganador conflictivo, reset confirmado |
| CP-09 | Parcial | Equipos, jugadores, enfrentamiento y torneo extraídos; modelo compartido |
| CP-10 | Listo para revisión | Configuración extraída, navegación agrupada, pestañas inactivas desmontadas |
| CP-11 | Listo para revisión | Escaleta con persistencia local, export/import validado |
| CP-12 | Listo para revisión | Preflight automático + humano, ensayo en seco |
| CP-13 | Parcial | Salud técnica, incidentes persistidos en el navegador; audio no disponible |
| CP-14 | Listo para revisión (estructural) | Nombres accesibles, 44 px táctil, foco, reduced motion, 375–1920 |
| CP-15 | Parcial | Fallos, carreras, doble clic, timeout y conexión sin confirmar con `/api/**` interceptado |
| CP-16 | **Pendiente de ensayo** | Requiere OBS, cliente de LoL y audio reales |
| CP-17 | Listo para revisión | Este dossier con límites explícitos |

## Qué se verificó

| Comando | Resultado |
|---|---|
| `npm run build` (frontend) | Correcto |
| `npm run lint` (oxlint) | 13 advertencias, 0 errores (línea base) |
| `python -m unittest discover -s tests` (backend) | 120 pruebas correctas |
| `docs/qa/control_panel_safety.py` | 31 comprobaciones con `/api/**` interceptado |
| `docs/qa/fallos_y_carreras.py` | 5 comprobaciones de fallos, carreras y timeout |
| `docs/qa/accesibilidad_responsive.py` | 6 comprobaciones de foco, táctil, motion y anchuras |
| `docs/qa/secretos.py` | 443 archivos revisados, 0 credenciales expuestas |
| `docs/qa/paneles_behavior.py` | 9 comprobaciones, 0 mutaciones reales |
| `docs/qa/sistema_estados.py` | 7 comprobaciones |
| `docs/qa/contrast_check.py` | 22/22 pares WCAG AA |

Ninguna prueba automatizada inició emisión, grabación, escena o partida real.
Las capturas y reportes están en `docs/qa/`.

## Demo reproducible (sin OBS ni LoL)

1. `npm install` en `frontend` y `npm run dev` (o `start.ps1` para el entorno
   completo).
2. Abrir `/sistema/estados`: botones, etiquetas, fases de orden, diálogo y temas.
3. Abrir `/`: Cabina con PGM/PVW, escenas, repeticiones, cámara y serie.
4. En Repeticiones: seleccionar una jugada (no lanza), revisar tiempo y
   participantes, y lanzar con el botón explícito.
5. En Cámara: alternar automático/manual y fijar un jugador.
6. En Serie: sumar victorias, declarar un ganador contradictorio y ver el aviso.
7. Ir a Escaleta: añadir cues, reordenar, recargar y comprobar persistencia.
8. Ir a Comprobación previa: revisar checks automáticos y humanos.
9. Activar «ensayo en seco» e intentar una orden: debe bloquearse y registrarse
   como fallo, sin llegar a OBS.
10. Navegar entre secciones con una repetición activa: la franja de recuperación
    sigue disponible y confirma el retorno.

## Límites explícitos

- **No se probó** con OBS, cliente de LoL, audio, salida real ni mesa de casters.
- La telemetría de audio no existe en OBS expuesta por la API usada: se muestra
  «No disponible», nunca un medidor ficticio.
- El «ensayo en seco» bloquea órdenes, pero **no** es un transporte fixture
  aislado ni demuestra que la emisión funcione.
- La escaleta persiste en el navegador (localStorage), no en un servidor
  compartido.
- El arbitraje multiusuario, autenticación y acceso remoto siguen bloqueados:
  requisito previo a LAN/remoto.
- Los recursos gráficos de equipos/Riot incluidos en el repositorio requieren
  revisión de procedencia y licencias antes de distribuir el paquete.

## Instalación, respaldo y reversión

- Backend: Python 3.12 con las dependencias de `backend/pyproject.toml`.
- Frontend: `npm run build` y servir `frontend/dist` con
  `FOX_SERVE_FRONTEND=1`, o usar el arranque existente (`start.ps1`).
- Respaldo: copiar la base SQLite del backend y `backend/.env`. No incluir
  credenciales en capturas, reportes ni exportaciones.
- Reversión: restaurar el commit/estado previo y la base respaldada. Los cambios
  de esta entrega están documentados por paquete en `REGISTRO_EJECUCION.md`.

## Claims que no se hacen

- No hay aprobación ni acceso de Riot Games.
- No hay validación de emisión en vivo.
- No hay métricas de mejora con técnicos: las metas de `PLAN.md` son criterios,
  no resultados medidos.
