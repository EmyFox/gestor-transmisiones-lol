# Política de seguridad

**OBS FOX** opera la cabina de una transmisión desde una red local: habla con
OBS Studio (WebSocket), con el cliente de League of Legends (Live Client API /
Replay API) y, si se configura, con la API de Riot. Este documento resume lo que
nunca debe salir del equipo.

## Lo que NUNCA se publica en Git

- `backend/.env` (contraseña de OBS, `FOX_*`, clave de Riot) — ignorado.
- Claves de Riot (`RGAPI-…`): viven solo en `backend/.env` o se capturan en la
  sección **APIs** del panel; nunca se muestran completas ni se envían al
  navegador.
- `backend/data/` (SQLite `fox_obs.db`, `hud.json`, respaldos), `backend/backups/`,
  logs, `.db`, `.sqlite*`.
- `.venv/`, `node_modules/`, `dist/`, `tools/lol2gltf/` (binario GPL y assets
  extraídos) y `backend/app/scenes/media/` (clips/GLB generados localmente).
- Capturas de QA y material de difusión local que puedan incluir datos reales.

Antes de cada commit:

```powershell
git status --ignored
git diff --cached --stat
```

## Secretos y credenciales

- **OBS:** la contraseña del servidor WebSocket puede guardarse en el panel
  (se escribe en `backend/.env` de ese equipo) o definirse como
  `FOX_OBS_PASSWORD`. No se almacena en SQLite ni en el navegador.
- **Riot:** las claves de desarrollo duran 24 horas; las de producción deben
  guardarse solo en `backend/.env` y rotarse si se exponen.
- La API local escucha en `127.0.0.1` por defecto. **No la expongas a internet**
  (ni el draft ni los puertos 8000/8999/5173).

## Datos y terceros

- Los datos de jugadores (nombre, cuenta Riot, foto) se guardan en SQLite local;
  usa solo datos de personas que participen en el evento y ten su permiso.
- Las fotos y logos se sirven desde `backend/app/scenes/`; no subas material
  confidencial a repositorios públicos.
- Las peticiones a CommunityDragon/Riot salen del equipo al usar iconos o la
  API; no se envía información de la cabina a otros servicios.

## Reportar un problema

No abras issues públicos con secretos ni datos personales. Reporta por el canal
interno indicando qué se expuso, dónde y cuándo; rota las credenciales afectadas.
