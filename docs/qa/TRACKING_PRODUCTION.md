# Seguimiento de cámara — producción local

## Corrección

La selección del panel (`seguidoSolicitado`) se separa de la cámara confirmada
(`camara.confirmada` y `seguido`). El HUD y la cabina únicamente afirman seguimiento
con lectura reciente del cliente, cámara adjunta, identidad única en la partida y
sin una secuencia de posición/rotación que controle la cámara. Un error de red
retira la confirmación; no se reutiliza la selección manual como prueba.

Las identidades se resuelven por nombre, Riot ID, alias del cliente y campeón
único. Los campeones duplicados no seleccionan arbitrariamente a una persona.
La selección manual fallida responde `ok: false`. Liberar cámara también exige
comprobar que el cliente la liberó.

Automático enfoca cuatro segundos al autor de una kill nueva y reciente; ignora
el historial al conectar/rebobinar. Respeta modo manual, repetición, órbita y
presentación. Recupera la cámara anterior al terminar, salvo que el operador ya
la haya cambiado. Las repeticiones vigilan que el seguimiento del autor continúe;
la selección y las alternativas se validan contra los jugadores de la partida.

## Despliegue aplicado

- Panel compilado y API servidos juntos en http://127.0.0.1:8000/.
- `start-production.ps1` / `start.ps1 -Produccion`: servidor sin autoreload, oculto,
  con logs en `backend/data/runtime`.
- Fuente Gameplay de OBS actualizada a `gameplay.html?v=59`, con lectura posterior
  de sus ajustes. Se conserva la captura de juego y el estado de programa/salida.
- OBS 32.1.2 conectado; sin transmisión ni grabación durante esta revisión.

## Verificación y límites

63 pruebas backend correctas, build correcto y cinco pruebas de navegador sobre
seguimiento confirmado/no confirmado, pérdida de conexión y etiquetas del HUD y
cabina. Los datos de esas pruebas de navegador son fixtures aislados.

Comprobación real independiente: selección manual de **DemoGM** en una repetición
pausada. La Replay API devolvió `selectionName: DemoGM`, `cameraAttached: true`,
`cameraMode: top`; `/api/lol/live` confirmó el mismo jugador. Ver el recibo en
`tracking/production-verification.json`.

El cliente se desconectó antes de la prueba física de seguimiento automático
tras la kill/repetición. No se declara esa prueba real como aprobada. El enfoque
automático, restauración, prioridad manual y fallos están probados con mocks;
`tracking_live.py` permite completar el ensayo con el cliente disponible.

La preferencia automática puede prepararse sin cliente, pero no afirma que exista
una cámara activa. Las credenciales y snapshots completos permanecen en los datos
locales ignorados por Git, fuera de la documentación pública.
