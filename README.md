# Gestor de transmisiones de League of Legends · OBS FOX

**Programa para gestionar transmisiones de ligas y torneos de League of Legends
con OBS Studio como motor de video.** Backend FastAPI + panel React + overlays
y escenas para Browser Source, con integración al cliente de LoL (Live Client
API, Replay API) y a la WebSocket de OBS.

**Repositorio:** `EmyFox/gestor-transmisiones-lol` · **Stack:** Python 3.12 + FastAPI + SQLite · React 19 + TypeScript + Vite · OBS WebSocket 5.x · **Licencia:** uso con permiso (ver [`LICENSE`](LICENSE))

> Proyecto no afiliado a Riot Games. League of Legends es marca de Riot Games.
> Ver [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Qué es

OBS FOX controla OBS Studio desde un panel web local pensado para la cabina de
un torneo: cabecera con estado de red, **Cabina** a pantalla completa
(multiview PVW/PGM, deck de escenas, transiciones, salida), **Equipos**,
**Jugadores**, **Torneo**, **APIs** y **Configuración**. Además sirve overlays
HTML para Browser Source: previa, pausa, HUD de gameplay con killfeed y alertas,
mesa de análisis, casters, patrocinadores, pantalla de apertura y draft de
picks y bans.

Funciona **100 % en local**: los datos viven en SQLite
(`backend/data/fox_obs.db`), las credenciales en `backend/.env` y la nube no
participa.

## Funciones destacadas

- **Control real de OBS** (WebSocket 5.x): escenas, escena en programa, emisión,
  grabación, vista previa por capturas o video MJPEG, atajos de cabina.
- **Overlays animados en `/scenes/`**: previa, gameplay, pausa, mesa de
  análisis, casters, análisis pre-game, patrocinadores, presentación de inicio y
  draft. Todos configurables por URL.
- **Datos en vivo del cliente de LoL**: Live Client API (`127.0.0.1:2999`),
  Replay API (repetición instantánea y épica), Riot Developer API (verificación
  de cuentas, rango y maestría) y la WebSocket del draft local.
- **Operación de evento**: serie al mejor de N, directorio de jugadores con
  fotos, equipos con colores, escudos y entrenador, plantillas por rol, footer
  configurable y escenas base creadas de forma idempotente.
- **Paneles operativos por URL** (`/paneles/...`) con bajo consumo, pensados
  para Browser Source a cualquier tamaño.
- **Calidad**: **120 pruebas** de backend (unittest), 29 archivos de prueba en
  `backend/tests`, frontend con `oxlint` (0 errores) y build verificado, más
  scripts de QA visual en `docs/qa/`.

La lista completa y detallada de lo que hace hoy está en
[`docs/funciones.md`](docs/funciones.md).

## Tecnología

| Capa | Stack |
|---|---|
| Backend | Python 3.12, FastAPI, Uvicorn, SQLModel + SQLite, `obsws-python`, `cdtb`, `python-dotenv` |
| Panel | React 19, TypeScript, Vite, Tailwind CSS 4, Zustand, Radix UI, Lucide, `@fontsource-variable/geist` |
| Overlays | HTML/CSS/JS ligeros servidos por FastAPI en `/scenes/`, sin build propio |
| Draft | Fork local de [RCVolus/lol-pick-ban-ui](https://github.com/RCVolus/lol-pick-ban-ui) (MIT) + layout `layout-volu-europe` |
| Datos | SQLite local, JSON en `backend/data/`, respaldos locales |
| Herramientas locales | `tools/lol2gltf/` (no versionado) para generar GLB de campeones y grieta |

## Arquitectura en 30 segundos

```text
┌──────────── Panel (React, :5173) ────────────┐      ┌──── OBS Studio ────┐
│  Cabina · Equipos · Jugadores · Torneo       │◄────►│ WebSocket 5.x      │
│  APIs · Configuración · /paneles/...         │      │ escenas + Browser  │
└──────────────────────┬───────────────────────┘      │ Sources (/scenes)  │
                       │ fetch /api/*                 └────────────────────┘
┌──────────────────────▼───────────────────────┐
│  Backend FastAPI (:8000)                     │
│  app/main.py · obs.py · lol.py · replay.py   │
│  analisis.py · riot.py · jugadores.py · …    │
│  SQLite backend/data/fox_obs.db · .env       │
└───────┬──────────────────────┬───────────────┘
        │                      │
┌───────▼────────┐   ┌─────────▼───────────────┐
│ Cliente de LoL │   │ Draft (RCVolus, :8999)  │
│ Live + Replay  │   │ /draft/ proxificado     │
└────────────────┘   └─────────────────────────┘
```

## Requisitos

- Windows 10/11, **Python 3.12+**, **Node.js 20+** y npm.
- **OBS Studio** con servidor WebSocket 5.x activado (Herramientas → Ajustes
  del servidor WebSocket).
- Para datos en vivo: cliente de League of Legends en el mismo equipo, en
  espectador/repetición con `EnableReplayApi=1` (como League Director).
- Opcional: clave de Riot Developer API (se guarda en `backend/.env` desde la
  sección **APIs**).

## Puesta en marcha

Desde la raíz del proyecto:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e .\backend
Set-Location frontend; npm ci; Set-Location ..
Set-Location integrations\lol-pick-ban-ui\backend; npm ci; npm run build; Set-Location ..\..\..
Set-Location integrations\lol-pick-ban-ui\layouts\layout-volu-europe; npm install; npm run build; Set-Location ..\..\..\..
```

Compila el layout del draft antes de arrancar la API: FastAPI lo monta en
`/draft/` al iniciar. Después abre tres terminales:

```powershell
# Terminal 1 · API OBS FOX (:8000)
Set-Location backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2 · panel (:5173)
Set-Location frontend
npm run dev -- --host 127.0.0.1 --port 5173

# Terminal 3 · datos de picks y bans del cliente de LoL (:8999)
Set-Location integrations\lol-pick-ban-ui\backend
npm start
```

Abre `http://127.0.0.1:5173/`. En OBS activa WebSocket con autenticación y
escribe la contraseña en el panel (o copia `backend/.env.example` a
`backend/.env` y define `FOX_OBS_PASSWORD`). Para una sesión de producción
local existe `start-production.ps1` (compila el panel y sirve todo desde
`http://127.0.0.1:8000/`).

## Pruebas y calidad

```powershell
# Backend: 120 pruebas (unittest)
Set-Location backend
..\.venv\Scripts\python.exe -m unittest discover -s tests

# Frontend: lint (oxlint) + build
Set-Location ..\frontend
npm run lint
npm run build
```

Los scripts de QA visual (Playwright) y sus evidencias viven en `docs/qa/`;
las capturas pesadas no se versionan. Notas de QA por función:
[`docs/qa/WORLDS_HUD.md`](docs/qa/WORLDS_HUD.md),
[`docs/qa/DRAFT_3D.md`](docs/qa/DRAFT_3D.md),
[`docs/qa/RIFT_INTRO.md`](docs/qa/RIFT_INTRO.md),
[`docs/qa/CABINA_REWORK.md`](docs/qa/CABINA_REWORK.md),
[`docs/qa/TRACKING_PRODUCTION.md`](docs/qa/TRACKING_PRODUCTION.md).

## Documentación

| Documento | Contenido |
|---|---|
| [`docs/README.md`](docs/README.md) | Índice de la documentación |
| [`docs/funciones.md`](docs/funciones.md) | Lista completa y detallada de funciones |
| [`docs/desarrollo.md`](docs/desarrollo.md) | Entorno, comandos, pruebas, variables, estructura y problemas frecuentes |
| [`docs/demo/README.md`](docs/demo/README.md) | Demo del HUD y cómo repetir capturas |
| [`docs/control-panel/`](docs/control-panel/) | Auditoría UX/UI, especificación de interfaz, plan de producto (diseño) |
| [`design-system/obs-fox-cabina/MASTER.md`](design-system/obs-fox-cabina/MASTER.md) | Invariantes de diseño de la Cabina |
| [`AGENTS.md`](AGENTS.md) | Reglas para agentes de IA que trabajen en el repo |
| [`SECURITY.md`](SECURITY.md) | Política de seguridad y secretos |
| [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) | Componentes y marcas de terceros |

## Estructura del repositorio

```text
├── backend/                 FastAPI + SQLite + integraciones (OBS, LoL, Riot)
│   ├── app/                 main.py, obs.py, lol.py, replay.py, analisis.py, riot.py,
│   │   │                    jugadores.py, equipos.py, torneos.py, tracking.py, red.py…
│   │   ├── scenes/          Overlays HTML/CSS/JS (previa, gameplay, mesa, casters…)
│   │   │   └── logos/       Escudos SVG de equipos
│   │   └── media/           (local, ignorado) clips y GLB generados
│   ├── tests/               120 pruebas unittest
│   ├── pyproject.toml       fox-obs-backend
│   ├── .env.example         variables de entorno (sin secretos)
│   └── data/                (local, ignorado) SQLite, hud.json, respaldos
├── frontend/                Panel React 19 + TS + Vite + Tailwind 4
│   └── src/                 App.tsx, components/, features/, lib/, store/
├── integrations/
│   └── lol-pick-ban-ui/     Fork de RCVolus (MIT) + layouts/layout-volu-europe
├── docs/                    funcional, QA, control-panel, demo
├── design-system/           MASTER.md de Cabina
├── tools/                   Scripts locales (lol2gltf no se versiona)
├── start.ps1 · start-production.ps1
├── AGENTS.md
└── LICENSE · SECURITY.md · THIRD_PARTY_NOTICES.md
```

## Límites conocidos

- Requiere Windows para el puente con el cliente de LoL y OBS en el mismo equipo;
  no está pensado para exponerse a internet.
- El draft depende de la integración heredada de RCVolus (dependencias antiguas);
  su build está verificado, pero conviene probarla con el cliente real antes de
  un evento.
- La Live Client API no expone oro real: el HUD usa el **valor de objetos**.
- Los clips de video de las escenas (`backend/app/scenes/media/`) y los GLB de
  campeones/grieta se generan localmente con `tools/lol2gltf` y no se versionan.
- Cloudflare Tunnel y un empaquetado Tauri están pendientes.

## Licencia

**Uso con permiso — todos los derechos reservados.** Ver [`LICENSE`](LICENSE).
El código se publica únicamente para consulta y evaluación de portafolio;
cualquier uso (comercial, institucional, interno o en producción), copia,
modificación o distribución requiere autorización previa y por escrito del
autor. Los componentes de terceros (por ejemplo `integrations/lol-pick-ban-ui`,
MIT) conservan sus propias licencias; ver [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
