# Desarrollo y operación

## Requisitos

| Herramienta | Versión / nota |
|---|---|
| Windows | 10/11 (el puente con el cliente de LoL y OBS es de escritorio). |
| Python | 3.12 o posterior. |
| Node.js / npm | 20 o posterior (probado con Node 24). |
| OBS Studio | Con servidor WebSocket 5.x activado (Herramientas → Ajustes del servidor WebSocket). |
| League of Legends | Cliente en el mismo equipo para datos en vivo (espectador/repetición con `EnableReplayApi=1`). |
| Riot Developer API | Opcional: clave `RGAPI-…` para verificar cuentas, rango y maestría (se guarda en `backend/.env`). |

## Instalación

```powershell
# Desde la raíz del proyecto
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e .\backend

Set-Location frontend
npm ci
Set-Location ..

Set-Location integrations\lol-pick-ban-ui\backend
npm ci
npm run build
Set-Location ..\..\..

Set-Location integrations\lol-pick-ban-ui\layouts\layout-volu-europe
npm install
npm run build
Set-Location ..\..\..\..
```

El layout del draft debe estar compilado antes de arrancar la API: FastAPI lo
monta en `/draft/`.

## Arranque en desarrollo (3 terminales)

```powershell
# 1) API OBS FOX — http://127.0.0.1:8000
Set-Location backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# 2) Panel — http://127.0.0.1:5173
Set-Location frontend
npm run dev -- --host 127.0.0.1 --port 5173

# 3) Datos del draft (WebSocket :8999)
Set-Location integrations\lol-pick-ban-ui\backend
npm start
```

Abre `http://127.0.0.1:5173/`. La fuente de draft apunta a
`http://127.0.0.1:5173/draft/?backend=ws://127.0.0.1:8999`.

Para una sesión local de producción:

```powershell
.\start-production.ps1          # compila frontend y sirve todo en http://127.0.0.1:8000/
.\start-production.ps1 -SkipBuild
```

`start.ps1` arranca los servicios de desarrollo de forma conjunta. Los scripts
`tools/rendimiento.ps1`, `tools/watchdog.ps1` y `tools/watchdog-stop.ps1` son
utilidades locales de operación.

### Probar sin partida

- `GET /api/lol/demo` sirve datos de ejemplo; añade `&api=/api/lol/demo` a la URL
  de un overlay (y `&alertas=6` para reproducir alertas).
- `?demo=1` en las escenas (draft, mesa, casters, análisis…) las muestra con
  datos simulados.
- El draft incluye una grabación de muestra:
  `npm start -- --data ../recordings/tournament-draft` (no es partida en vivo).

## Variables de entorno (`backend/.env`)

Copia `backend/.env.example` a `backend/.env` y ajusta:

| Variable | Default | Descripción |
|---|---|---|
| `FOX_OBS_HOST` / `FOX_OBS_PORT` | `127.0.0.1` / `4455` | WebSocket de OBS. |
| `FOX_OBS_PASSWORD` | — | Contraseña del servidor WebSocket de OBS. |
| `FOX_DRAFT_URL` | `http://127.0.0.1:5173/draft/?backend=ws://127.0.0.1:8999` | URL de la fuente de draft. |
| `FOX_SCENES_URL` | `http://127.0.0.1:8000/scenes` | Base de los overlays. |
| `FOX_INTRO_AUTO` | `1` | Presentación azul → rojo automática al inicio de partida (`0` la apaga). |
| `FOX_SERVE_FRONTEND` | — | `1` sirve el panel compilado desde FastAPI (`start-production.ps1`). |
| `FOX_ORBITA_X_AZUL`, `FOX_ORBITA_Z_AZUL`, `FOX_ORBITA_X_ROJO`, `FOX_ORBITA_Z_ROJO` | calibradas | Coordenadas de las tomas de presentación. |
| `FOX_OBS_DATA_DIR` | `backend/data` | Carpeta de datos local (`fox_obs.db`, `hud.json`). |

El resto de ajustes finos (preview MJPEG, repetición, repetición épica, paneles,
patrocinadores, HUD automático) están documentados en
[`funciones.md`](funciones.md) con su variable `FOX_*` correspondiente.

**Secretos:** `backend/.env` está ignorado por git. La clave de Riot también se
puede guardar desde el panel (sección **APIs**) y se escribe en ese archivo;
nunca se envía al navegador ni se versiona.

## Pruebas y calidad

```powershell
# Backend: 120 pruebas (unittest) — desde backend/
..\.venv\Scripts\python.exe -m unittest discover -s tests

# Frontend — desde frontend/
npm run lint          # oxlint (0 errores; avisos de estilo React)
npm run build         # tsc -b && vite build
```

- Pruebas de backend: `backend/tests/test_*.py` (OBS pasivo, replay, jugadores,
  draft/JSON, red, tracking, campeones 3D, assets de la grieta, etc.).
- QA visual: scripts Playwright en `docs/qa/*.py` (requieren Chrome y los
  servidores levantados). Las capturas y los JSON generados no se versionan.
- Notas por función en `docs/qa/*.md`.

## Estructura del backend

| Archivo | Responsabilidad |
|---|---|
| `app/main.py` | App FastAPI, rutas `/api/*`, montaje de `/draft/`, `/scenes/`, estáticos y panel compilado. |
| `app/obs.py` | Cliente OBS WebSocket, escenas, fuentes, versiones de overlays, provisión de escenas/paneles. |
| `app/lol.py` | Live Client API → eventos (kills, dragones, objetivos, fin de partida) y demo. |
| `app/replay.py` | Replay API: repetición instantánea/épica, cámara, presentación de inicio. |
| `app/analisis.py` | Análisis pre-game (comparativa de jugadores con datos Riot/draft). |
| `app/riot.py` | Cliente Riot Developer API y configuración de la clave. |
| `app/jugadores.py` · `app/equipos.py` · `app/torneos.py` | Directorio de jugadores con fotos, equipos y torneo. |
| `app/mesa.py` | Mesa de análisis y casters (analistas, cámaras, recuadros). |
| `app/tracking.py` | Seguimiento de la partida y telemetría del HUD. |
| `app/red.py` | Estado de red del equipo para la cabecera. |
| `app/champions3d.py` | Catálogo/entrega de campeones 3D para el draft. |
| `app/database.py` | SQLite (SQLModel) en `backend/data/fox_obs.db`. |
| `app/scenes/` | Overlays HTML/CSS/JS y `logos/` (los `media/` pesados son locales). |

## Problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| El panel dice «OBS desconectado» | WebSocket apagado, puerto o contraseña incorrectos | Activa el servidor WebSocket en OBS y captura la contraseña en el panel o en `backend/.env`. |
| `/draft/` no carga | Falta compilar el layout o el backend RCVolus | Repite los pasos de `integrations/lol-pick-ban-ui` y arranca la terminal 3. |
| El HUD no muestra datos en vivo | Cliente de LoL cerrado o sin `EnableReplayApi=1` | Usa `?api=/api/lol/demo` para probar o arranca la partida en el mismo equipo. |
| No se ven campeones 3D o la grieta | Faltan GLB locales en `backend/app/scenes/media/` | Genera los assets con `tools/lol2gltf` (no versionado); si faltan, la app usa su fallback. |
| `npm run build` del frontend falla por tipos | Dependencias desactualizadas | `npm ci` en `frontend/` y reintenta. |
| Sin internet: iconos de CommunityDragon | Se piden a CDN en runtime | La app cae sola a iconos vectoriales internos. |
