# Documentación — OBS FOX

Índice de la documentación. El punto de entrada es [`../README.md`](../README.md).

| Documento | Para qué sirve |
|---|---|
| [`funciones.md`](funciones.md) | **Lista completa de funciones** (lo que hace hoy, con detalle de overlays, parámetros y operación) |
| [`desarrollo.md`](desarrollo.md) | Entorno, instalación, arranque, pruebas, variables, estructura y problemas frecuentes |
| [`demo/README.md`](demo/README.md) | Demo del HUD y cómo repetir capturas |
| [`qa/`](qa/) | Notas de QA por función (solo `.md`; capturas y scripts pesados son locales): `WORLDS_HUD`, `DRAFT_3D`, `RIFT_INTRO`, `CABINA_REWORK`, `TRACKING_PRODUCTION`… |
| [`control-panel/`](control-panel/) | Auditoría UX/UI, especificación de interfaz, delegación, maqueta y `PLAN_PRODUCTO.md` (diseño, 10/2026) |
| [`../design-system/obs-fox-cabina/MASTER.md`](../design-system/obs-fox-cabina/MASTER.md) | Invariantes de diseño de la Cabina (leer antes de tocarla) |
| [`../AGENTS.md`](../AGENTS.md) | Reglas para agentes de IA |
| [`../SECURITY.md`](../SECURITY.md) | Política de seguridad y secretos |
| [`../THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) | Terceros, licencias y marcas |

## Cómo se organiza el código

- **`backend/`** — API local FastAPI (`app/main.py`), clientes OBS/LoL/Riot
  (`obs.py`, `lol.py`, `replay.py`, `riot.py`), análisis y seguimiento
  (`analisis.py`, `tracking.py`), directorio de jugadores/equipos/torneo,
  SQLite y overlays en `app/scenes/`. Pruebas en `backend/tests/` (unittest).
- **`frontend/`** — panel React 19 + TypeScript + Vite + Tailwind 4. Estado en
  `src/store/`, lógica en `src/lib/`, secciones en `src/features/` y componentes
  de cabina en `src/components/`.
- **`integrations/lol-pick-ban-ui/`** — fork de RCVolus/lol-pick-ban-ui (MIT)
  con el layout propio `layouts/layout-volu-europe` (picks/bans + campeones 3D).
- **`docs/`** — esta documentación.
- **`tools/`** — scripts locales de operación; `tools/lol2gltf/` no se versiona.
