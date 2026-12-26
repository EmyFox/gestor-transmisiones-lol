# Rework de cabina — 3 de octubre de 2026

Implementado con la skill incluida en `.agents/skills/ui-ux-pro-max` y el contrato
de diseño de `design-system/obs-fox-cabina/MASTER.md`.

## Resultado

- Escenas compactas en orden de realización; un clic prepara previa.
- Programa y previa separados, transición y corte fijos, salidas en el rundown.
- Eventos/kills, cámara y marcador como herramientas rápidas independientes.
- Controles de escena elegidos por estado real de OBS y selector Previa/Programa.
- Preparación organizada por categorías en Configuración, preservando borradores
  al cambiar de categoría. Los borradores todavía requieren guardar antes de
  salir de Configuración o recargar el navegador.
- Creación de escenas, contraseñas, cámaras, analistas, picks manuales, identidad,
  formato BO y reinicio de serie fuera del escritorio operacional.
- Recuperación de cámara/directo disponible al cambiar de herramienta, controles
  de inicio/presentación plegados, sin doble envío de cámara o marcador.
- Atajos protegidos al escribir, usar botones/enlaces o combinar modificadores.
- Colores semánticos, contraste de botones naranja, foco y movimiento reducido.

## Evidencia

Build TypeScript/Vite correcto. Lint termina sin errores; conserva 11 advertencias
en componentes existentes (efectos de estado, Date.now y exportación Fast Refresh).

Revisión renderizada con OBS 32.1.2 conectado, sin modificar escenas/salidas:
1440×900, 1366×768, 1024×768, 768×1024 y 375×812. Sin desbordamiento horizontal ni
errores JavaScript. Inspección visual de capturas de escritorio/móvil y modo claro.

Pruebas de interacción con mutaciones interceptadas en el navegador: contexto de
las diez escenas, separación programa/previa, reproducción de kill seleccionado,
contrato del selector compacto/detallado, selección real de jugador, transición,
corte, atajos, borrador de mesa, retorno al directo desde otra herramienta, modo
estudio apagado y desconexión. Ver `cabina/behavior-results.json` y
`cabina/visual-results.json` para resultados y solicitudes exactas.

La API de LoL no reportó partida activa en la revisión final. No se certificó
la cámara física del juego, una repetición real ni una transmisión al aire.
Los cambios backend y de overlays presentes antes del rework se conservaron.

## Repetir QA

Con el panel en 127.0.0.1:5173 y API en 127.0.0.1:8000:

```powershell
.\.venv\Scripts\python.exe docs/qa/cabina_visual.py
.\.venv\Scripts\python.exe docs/qa/cabina_behavior.py
```

La prueba visual solo navega la interfaz; la segunda intercepta todas las
mutaciones de API para no accionar OBS/LoL real.
