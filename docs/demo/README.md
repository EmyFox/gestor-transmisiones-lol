# Demo del HUD in game

Con la API local en marcha, abre [hud-demo.html](hud-demo.html) en el navegador. La página superpone una **captura transparente** del HUD sobre un campo abstracto creado sólo para revisar contraste. Sus botones alternan el fondo, la visibilidad y los paneles compacto/detallado. «Abrir HUD solo» lleva al overlay en vivo.

URL directa del overlay con datos de prueba:

```text
http://127.0.0.1:8000/scenes/gameplay.html?api=/api/lol/demo&repeticion=0&alertas=0
```

Añade `&panel=detalle` para ver todas las estadísticas de los paneles laterales.

## Repetir las capturas

Desde la raíz del proyecto, en PowerShell:

```powershell
$env:PYTHONPATH = Join-Path $env:TEMP 'fox-hud-playwright'
python -m pip install --target $env:PYTHONPATH playwright
python -m playwright install chromium
python docs\demo\capture_hud.py --base-url http://127.0.0.1:8000 --output docs\demo\hud-compact-1920x1080.png
python docs\demo\capture_hud.py --base-url http://127.0.0.1:8000 --panel detalle --output docs\demo\hud-compact-detail-1920x1080.png
python docs\demo\capture_hud.py --replay-preview --output docs\demo\hud-replay-1920x1080.png
python docs\demo\capture_hud.py --base-url http://127.0.0.1:8000 --width 1280 --height 720 --output docs\demo\hud-compact-1280x720.png
python docs\demo\capture_hud.py --base-url http://127.0.0.1:8000 --composite --output docs\demo\hud-demo-composite-1920x1080.png
```

`--base-url` lee la configuración actual de equipos y patrocinadores, sin cambiarla. Si omites ese argumento, el capturador inicia una API con base de datos temporal. El fondo de la composición **no es una imagen ni una captura del juego**; la comprobación final en OBS requiere una partida real.
