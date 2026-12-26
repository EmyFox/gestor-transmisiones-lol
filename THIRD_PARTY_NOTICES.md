# Terceros, licencias y marcas

OBS FOX es un proyecto propio (ver [`LICENSE`](LICENSE)), pero se apoya en
componentes y servicios de terceros. Este archivo los lista para que la
atribución quede clara si el repositorio se hace público.

## Código de terceros incluido en el repositorio

### RCVolus/lol-pick-ban-ui — MIT

- **Ubicación:** `integrations/lol-pick-ban-ui/`
- **Origen:** <https://github.com/RCVolus/lol-pick-ban-ui>
- **Commit base:** `6ee10241fdea37c17d5d5ff38115c00689ce2fc7`
- **Licencia:** MIT — Copyright (c) 2020 Riot Community Volunteers
  (el texto completo está en `integrations/lol-pick-ban-ui/LICENSE`).
- **Modificaciones locales:** adaptación de `node-sass` a `sass`, título/logo
  de OBS FOX, nombres neutros y marcadores desactivados, y el layout propio
  `integrations/lol-pick-ban-ui/layouts/layout-volu-europe` (tema y overlay de
  draft de OBS FOX).
- El aviso MIT original se conserva dentro de esa carpeta; los términos de la
  licencia de OBS FOX **no** sustituyen esa licencia.

## Herramientas de terceros NO incluidas en el repositorio

### lol2gltf — GPL-3.0

- Utilidad local para convertir modelos del cliente de LoL a GLB, en
  `tools/lol2gltf/` (no versionada: binario, caché y assets extraídos).
- Licencia GPL-3.0 (ver `tools/lol2gltf/LICENSE`, local). No forma parte del
  código distribuido de OBS FOX; se usa como herramienta separada para generar
  assets locales.
- Scripts propios de apoyo: `tools/lol2gltf/prepare_*.py`, `repair_*.py`,
  `recipes.json`, `setup.ps1`.

## Dependencias de código abierto (no copiadas al repositorio)

- **Backend (Python):** FastAPI, Uvicorn, SQLModel/SQLAlchemy, pydantic,
  obsws-python, cdtb, python-dotenv, Pillow, entre otras (licencias MIT/BSD/
  Apache-2.0/LGPL según cada paquete).
- **Frontend (Node):** React, Vite, TypeScript, Tailwind CSS, Radix UI,
  Zustand, Lucide, `@fontsource-variable/geist` (MIT/ISC/Apache-2.0 según cada
  paquete). Consulta `frontend/package-lock.json`.
- **Draft:** Node/sass y dependencias del proyecto RCVolus; ver
  `integrations/lol-pick-ban-ui/**/package.json`.

## Marcas y activos de Riot Games / League of Legends

- **League of Legends**, sus campeones, iconos, objetos, mapas y demás activos
  son propiedad de **Riot Games, Inc.**
- OBS FOX **no está afiliado, patrocinado ni respaldado por Riot Games**.
- Este repositorio **no redistribuye** modelos 3D, clips ni texturas del juego:
  los GLB de campeones/grieta y los videos de escenas se generan localmente en
  `backend/app/scenes/media/` (ignorado por git) con `tools/lol2gltf`.
- Los iconos de monstruos/objetos se consultan en runtime desde
  [CommunityDragon](https://www.communitydragon.org/) (proyecto comunitario, no
  oficial de Riot) con fallback a iconos vectoriales internos.
- El uso de las APIs locales del cliente y de la Riot Developer API se rige por
  los términos de Riot Games; cada operador del evento es responsable de
  cumplirlos.

## OBS Studio

- OBS Studio es software libre (GPL-2.0) de la OBS Project. OBS FOX solo se
  conecta a él por su servidor WebSocket; no distribuye OBS Studio.
