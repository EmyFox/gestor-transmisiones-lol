# Campeones 3D en draft

La ficha usa Three.js para mostrar una malla con esqueleto, textura y clip idle real convertido con [Crauzer/lol2gltf](https://github.com/Crauzer/lol2gltf). Conserva el retrato del jugador, rol, hechizos y nombre. El GLB entra con fundido después del primer frame; la imagen del campeón queda como respaldo ante carga fallida, WebGL no disponible o asset no convertible. No altera escenas, preview, programa ni archivos del juego.

## Ver la simulación

Con el backend encendido, abrir:

- /draft/?demo=1 — guion automático de 60 segundos, baneos y picks en orden.
- /draft/?demo=1&paso=6 — primer pick (Aatrox).
- /draft/?demo=1&paso=19 — diez picks.
- Agregar &modelos=off para volver a las fichas 2D.

Demo no conecta al cliente League. Imágenes locales se sirven en /draft-cache/16.19.1, desde la caché existente de RCVolus. El draft real sigue usando su contrato WebSocket y los campos champion.idName/loadingImg.

## Conversión local

1. Ejecutar tools/lol2gltf/setup.ps1 (release fijada 2025-02-28-d36a532, SHA256 verificado). El ejecutable externo y los hashes no se versionan.
2. Instalar dependencias backend de pyproject.toml, que incluye cdtb.
3. LOL_GAME_DIR apunta al directorio Game de League. Valor local por defecto: D:/lol/Riot Games/League of Legends/Game. Reiniciar API tras cambiarlo.
4. Preparación manual desde la raíz: .venv/Scripts/python.exe tools/lol2gltf/prepare_champions.py Aatrox Camille Viego LeeSin Orianna Azir Kaisa Jinx Leona Thresh
5. Build del layout: npm.cmd run build dentro de integrations/lol-pick-ban-ui/layouts/layout-volu-europe.

Seleccionar un campeón consulta GET /api/champions3d/{id}. Si falta, POST /api/champions3d/{id}/prepare solicita conversión en segundo plano y se consulta su estado. Máximo dos conversiones simultáneas; selección repetida reutiliza trabajo y GLB. Estados: missing, preparing, ready, unavailable, busy. POST permite reintento explícito tras ajustar una receta. Nombres inválidos se rechazan; no se aceptan rutas proporcionadas por el navegador.

Los GLB y su metadata se guardan en backend/app/scenes/media/champions. El catalogo 16.20.1 contiene los 173 campeones oficiales, cada uno con skin base e idle original. catalog.json conserva ID oficial, key numerica, nombre y metadata del asset. Draft y analisis reutilizan los mismos archivos preparados mediante su API existente. No incluye skins alternativas ni efectos completos de habilidades. Reconvertir tras cambios del parche.

El lote se puede reanudar con .venv/Scripts/python.exe tools/lol2gltf/prepare_roster.py --retry. Su entrada es tools/lol2gltf/cache/roster.json, obtenido del JSON oficial de Data Dragon. El progreso queda en cache/roster-progress.json; el catalogo solo se genera cuando todos terminan. La instalacion local ya contenia todos los WAD necesarios: los assets se extrajeron sin modificar el juego.

lol2gltf usa GPL-3.0; ver tools/lol2gltf/LICENSE. Las mallas y texturas son de Riot Games, extraídas de la instalación local. Se conserva el conversor como proceso externo; no es un servicio de descarga de assets.

## QA

- backend: ../.venv/Scripts/python.exe -m unittest discover -s tests -p test_champions3d.py (desde backend).
- frontend: npm.cmd run build y npm.cmd run lint desde frontend.
- layout: npm.cmd run build en layout-volu-europe.
- navegador: .venv/Scripts/python.exe docs/qa/draft3d_browser.py con backend en 127.0.0.1:8001. Capturas y reporte: docs/qa/draft3d.

QA de navegador intercepta marca/directorio e impide todas las mutaciones. Usa GLB y caché reales; comprueba baneos sin 3D, picks, idle que avanza, diez modelos, desktop/mobile, reduced-motion, fallback y desactivación 2D. Evidencia de simulación únicamente: no certifica una partida real, CEF de OBS o salida al aire.

Render limitado a 30 fps por ficha y DPR 1.25; se pausa con pestaña oculta y congela idle con prefers-reduced-motion. Los recursos WebGL se liberan al cambiar el pick/desmontar.

El draft conserva el lienzo 1920x1080 y lo ajusta a la ventana sin recortar equipos. El encuadre mide geometria visible en tres poses del idle y ajusta distancia segun alto, ancho, profundidad y proporcion de la ficha. Incluye yordles, criaturas, armas y monturas sin depender de nombres de huesos. Viego conserva Default (rostro y torso) y Body (atuendo y piernas); oculta solo Wraith; Kai'Sa oculta casco y ranas.

## Correccion de materiales y splash (2026-10-08)

El splash de cada campeon aparece al 17% con mascara degradada debajo del canvas, conservando el retrato como respaldo. La conversion lee data/characters/{id}/skins/skin0.bin y extrae las texturas difusas referenciadas aunque esten fuera de skins/base. Nunca usa _tx_gm como textura de color. Orianna referenciaba assets/particles/orianna_base_tx_cm.tex; la anterior receta aplicaba por error su gloss. Viego distribuye rostro/torso en Default y atuendo/piernas en Body, cuyo material usa un shader MistBody dinamico; la revision posterior confirma que Default y Body son complementarios y ambos deben conservarse; solo Wraith se oculta. No son archivos de rostro faltantes. Los shaders de habilidades y transformaciones no se reproducen integramente mediante materiales unlit y pueden requerir recetas. El catalogo completo se convirtio el 2026-10-09; ver la validacion de roster abajo.

Medicion final del catalogo 16.20.1: 173 GLB, 241,136,820 bytes (241.14 MB / 229.97 MiB), con texturas WebP incrustadas hasta 1024 px. Carpeta final con metadata/catalogo: 241.41 MB. La cache temporal de conversion ocupa otros 985.80 MB; no se carga en las escenas. Excluye mapa, splash, otras skins y ejecutable. Esta medicion reemplaza la extrapolacion previa.

La verificacion visual final usa Chromium/ANGLE Direct3D 11 en Windows. El renderizador SwiftShader produjo timeouts por carga; la ejecucion final con D3D11 paso diez modelos, splash, idle, escritorio/movil, reduced-motion y fallback sin errores JS ni mutaciones. Capturas revisadas: draft-complete-1920.png, draft-complete-375.png, viego-detail.png y orianna-detail.png. Build de layout y frontend completados; lint: 0 errores, 12 warnings existentes; backend: 6 tests OK.

## Revision de Viego (2026-10-09)

La comparacion de geometria y render por material confirmo que Default abarca el rostro y torso superior y Body llega hasta los pies e incluye el atuendo. Ocultar Body quitaba ropa y piernas. La receta final mantiene ambas superficies y solo oculta Wraith. Evidencia: docs/qa/draft3d/viego-combined.png y nueva simulacion completa.

## Catalogo completo (2026-10-09)

El conversor resuelve materiales en BIN vinculados, normaliza DiffuseTexture/diffuse_texture y acepta overrides completos aunque no exista textura raiz (Yuumi). Para SKN 4.1 normaliza los indices locales en una copia privada compatible con lol2gltf, conservando vertices y huesos (K'Sante). Si un idle exporta sin canales, prueba otro idle original del mismo campeon (Bard). No genera animaciones artificiales ni sustituye modelos.

QA completo: .venv/Scripts/python.exe docs/qa/roster3d_browser.py. Usa el visor de analisis de produccion para cargar los 173 modelos, verificar pixeles visibles e idle que avanza; inspecciona buffers, imagenes y canales de cada GLB. Contactos y reporte en docs/qa/roster3d. Solo permite GET/HEAD local; no hace acciones OBS ni del juego. La simulacion de draft y el versus se verifican adicionalmente con draft3d_browser.py y analysis_picks_browser.py, con escritorio/movil, cambio de pick, fallback y movimiento reducido. Los materiales unlit conservan textura base; shaders dinamicos y efectos de transformacion del motor de Riot no se reproducen integralmente.

### RGB bajo mascaras alpha

Riot usa canales alpha como datos del shader en varias skins opacas. Un alphaTest forzado cortaba superficies; la compresion/resampling RGBA tambien descartaba color bajo alpha cero. Ambos visores ahora respetan alphaMode original del GLB. optimize_glb convierte a RGB antes de reducir/comprimir imagenes usadas exclusivamente por materiales OPAQUE; los materiales MASK/BLEND conservan alpha y WebP exact. La reparacion del catalogo recupero las texturas originales TEX, sin modificar vertices, esqueleto ni idle: .venv/Scripts/python.exe tools/lol2gltf/repair_roster_textures.py, seguido de prepare_roster.py --retry para actualizar catalog.json. backend/tests/test_champion_texture_export.py cubre color bajo alpha cero, transparencia explicita y geometria intacta.

Los loops de Braum, Briar, Jax, Bel'Veth y Kayn se seleccionan desde archivos nativos comprobados. Udyr usa el idle de su postura inicial, no un clip de lanzamiento. La seleccion automatica excluye ataques, transiciones y habilidades; las excepciones verificadas quedan en recipes.json.
