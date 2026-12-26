# Grieta 3D en previa y presentacion (2026-10-09)

La pantalla de espera y el velo de la presentacion de equipos usan el mapa base
Map11 y las seis caras del skybox original de la instalacion local. El recorrido
es un arco lento y continuo, sin cortes ni saltos de reinicio. Conserva marca,
cuenta regresiva, nombres y contrato de la presentacion existente.

En gameplay el mapa solo se ve en las fases entrada/corte/salida. Las otras
fases conservan el feed del juego; fuera de la intro el velo es transparente y
la camara WebGL se pausa. No cambia escenas de OBS ni la camara de la partida.
La previa muestra el fondo continuamente. Respeta prefers-reduced-motion y
la pestaña oculta. Un fallo de carga deja el fondo legible de respaldo.

## Vistas locales

- `/scenes/previa.html?min=5`: pantalla de espera.
- `/scenes/gameplay.html?intro=demo`: ciclo simulado de presentacion.
- `/scenes/gameplay.html?intro=demo&fase=corte`: vista fija de ambos equipos.
- `/scenes/rift-preview.html`: recorrido 3D limpio.
- `/scenes/analisis.html?demo=1&solo=general`: analisis con otra toma desde el lado opuesto del mapa.
- `/scenes/analisis.html?demo=1&solo=TOP`: ficha individual con el mismo fondo.
- `/scenes/rift-preview.html?view=analysis`: toma del analisis sin paneles.
- `&rift=off`: desactivar el fondo 3D sin alterar la cuenta o la presentacion.

## Preparacion reproducible

Ejecutar `.venv/Scripts/python.exe tools/lol2gltf/prepare_rift.py` desde la raiz,
con las dependencias y ejecutable externo descritos en DRAFT_3D.md. Lee
LOL_GAME_DIR (valor local por defecto D:/lol/Riot Games/League of Legends/Game).
Solo extrae geometria, materiales y 217 texturas referenciadas. El conversor
[lol2gltf](https://github.com/Crauzer/lol2gltf) necesita rutas de textura como
strings; el script normaliza los hashes del BIN en una copia temporal privada.
Los archivos del juego no se modifican.

El GLB conserva geometria y optimiza las imagenes con EXT_texture_webp. Resultado
local: 77,521,372 bytes, frente a 336,641,920 antes de optimizar; las seis caras
del cielo ocupan 295,054 bytes. Se selecciona una sola capa de terreno para
evitar variantes elementales superpuestas. El fallback del material VertexDeform
perdia DiffuseTexture; el visor restaura sru_brush.tex con material unlit.
La vegetacion usa un tinte verde fijo como aproximacion al grass tint del shader; no reproduce el shader de viento del juego. Esta es una vista
del escenario estatico, no una simulacion de sus objetos o efectos en partida.

Three.js 0.170 se sirve localmente desde scenes/media/vendor con su licencia.
GLTFLoader y BufferGeometryUtils usan imports relativos para funcionar sin CDN.
El render limita a 30 fps y DPR 1.25. El contexto y recursos se liberan al salir.

Las 22 torres se extraen por separado con
`.venv/Scripts/python.exe tools/lol2gltf/prepare_structures.py`. Usa las skins
intactas azul/roja 0/3 y las matrices originales de base.materials.bin. Oculta
etapas de dano, escombros y piezas rotas; conserva las telas de la torre roja.
Las instancias tienen esqueletos independientes y comparten geometria/texturas.
Los dos GLB agregan 3,485,776 bytes (aprox. 3.5 MB). Un asset de torre ausente
deja disponible el terreno y el contenido. No se reproduce combate ni destruccion.
Analisis ajusta su composicion 1920x1080 al viewport y usa paneles oscuros para
mantener legibles las estadisticas sobre el mapa; conserva la opcion de tema claro.

`.venv/Scripts/python.exe docs/qa/rift_analysis_browser.py` verifica ambas tomas,
22 torres, vistas general/TOP, escritorio/movil, movimiento reducido y fallback
de torre. Intercepta los datos con analysis-demo.json, ejemplo obtenido mediante
GET del modo demo. Capturas y reporte: docs/qa/rift-analysis. Sin operaciones OBS.

## Rework del analisis individual

La ficha por carril usa dos campeones con idle en una composicion abierta sobre
la Grieta. Identidad, rango, WR, KDA, CS/min, maestria e historial V/D quedan en
los laterales; indice/ventaja al centro y cuatro metricas comparables abajo.
El fondo es mas visible y su camara orbita de forma continua, sin fin de recorrido
ni frenada para invertir el sentido. Conserva la velocidad angular actual y los
cambios suaves de altura y distancia. Movimiento reducido congela camara e idles.

analysis-champions.js resuelve el ID canonico del icono del pick que llega en
analisis.carriles[].azul/rojo.campeon. El backend existente toma ese dato del
snapshot de draft; no se cambia su contrato. Lee /api/champions3d/{id}, solicita
preparacion local solo si falta el modelo y espera el resultado. Mantiene las
recetas de materiales (Viego: Default y Body visibles; Wraith oculto). Sin pick
o modelo disponible, la ficha conserva identidad/estadisticas y muestra el pick
como respaldo. Cada cambio de carril/pick libera el canvas, mixer y recursos.

`.venv/Scripts/python.exe docs/qa/analysis_picks_browser.py` simula foco y picks
de draft en los cinco carriles con diez GLB reales, verifica avance de idle,
repick sin cambiar timestamp de analisis, preparacion POST interceptada,
fallback, movimiento reducido, desktop/mobile y retorno a general. Reporte y
capturas: docs/qa/analysis-picks. El flujo real dentro de OBS/CEF y una partida
activa requieren verificacion aparte; estas pruebas no operan OBS ni el draft.

## Recorrido continuo

`.venv/Scripts/python.exe docs/qa/rift_orbit_browser.py` inspecciona seis puntos
del reloj de animacion: inicio, cuatro cuartos de vuelta y segundo 600. Cada
punto se renderiza y se comprueba que el reloj y la posicion continuan avanzando,
con 22 torres cargadas y sin errores JavaScript. Capturas y reporte:
docs/qa/rift-orbit. El tiempo inicial se sustituye solo en la respuesta del
navegador aislado; no altera el archivo de produccion. Es un muestreo de tiempos
simulados, no una prueba de diez minutos transcurridos ni una verificacion CEF.

Lectura local del 2026-10-09: /api/health informa servicio y base de datos OK;
/api/obs/state informa connected=false. No se conecto, corto ni cambio una escena.

## Evidencia

`.venv/Scripts/python.exe docs/qa/rift_intro_browser.py` usa Chromium/D3D11 en
Windows, bloquea mutaciones e intercepta datos de torneo/partida. Verifica ambas
pantallas a 1920x1080, 1366x768 y 375x812, skybox de seis caras, avance de camara,
movimiento reducido, pausa y transparencia de intro inactiva, y fallback.
Reporte y capturas: docs/qa/rift-intro. Los tests backend test_rift_assets.py
validan limites de buffers GLB, imagenes WebP y las seis caras del cubemap.

El draft se verifico nuevamente con Default y Body de Viego visibles y solo
Wraith oculto. Build del layout y frontend pasaron; lint mantiene 12 warnings
existentes, sin errores. Estas pruebas son de navegador/simulacion; no certifican
rendimiento del CEF de OBS ni una emision real.

## Estructuras y objetos faltantes (2026-10-09)

La conversion inicial de MapGeo incluia terreno, no los objetos colocados del motor. El primer complemento filtraba solo 22 torres de carril. prepare_structures.py ahora audita las entradas name/transform de base.materials.bin y exporta ademas los 6 inhibidores, 2 nexos intactos (skins SRU 2 azul/3 rojo), 2 defensas de fuente, 2 tiendas y 72 props ambientales (estandartes, fauna y decoracion). Sus matrices originales se aplican fuera del nodo reflejado de MapGeo. Las matrices de LevelProp ya incluyen su escala, evitando duplicar skinScale en tiendas. Total: 106 colocaciones fisicas, ninguna omitida. structures.json conserva models/placements de torres y agrega objects/objectPlacements/audit.

QA: .venv/Scripts/python.exe docs/qa/rift_structures_browser.py. Render de ambas bases, closeup de ambos nexos y movil; capturas/reporte en docs/qa/rift-structures. Overrides de camara solo en respuestas de QA, sin cambiar recorridos ni velocidad de produccion. Backend test_rift_assets comprueba cantidades, materiales, matrices, assets y ausencia de omisiones. El mismo mountRift actualiza espera, intro y analisis.

La auditoria separa elementos fisicos de marcadores de navegacion/spawn, emisores de audio y particulas. El fondo sigue siendo una escena ambiental: no simula minions, monstruos de campamentos, dragones/Baron, estados de partida ni VFX completos del motor de Riot (agua, rayos, escudos o glows). Los props pequenos usan pose estatica original. Las caras traseras de terreno periferico pueden mostrar huecos del MapGeo orientado a la camara de juego; no se afirma una reproduccion integral del motor.
