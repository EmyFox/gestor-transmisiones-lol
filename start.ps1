#Requires -Version 5.1
<#
    Arranca OBS FOX completo: API, panel y servidor de draft.
    Uso:  .\start.ps1               (modo trabajo, con recarga automática)
          .\start.ps1 -Produccion   (modo evento, sin recarga: nada reinicia la API)
    Detén todo con la tecla Q en esta ventana o cerrando las tres ventanas.
#>

param(
    [switch]$Produccion
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
if ($Produccion) {
    & (Join-Path $root 'start-production.ps1')
    return
}
$python = Join-Path $root ".venv\Scripts\python.exe"

Write-Host "OBS FOX" -ForegroundColor DarkYellow
Write-Host "Raiz: $root" -ForegroundColor DarkGray

if (-not (Test-Path -LiteralPath $python)) {
    Write-Host "No se encontro el entorno virtual en .venv" -ForegroundColor Red
    Write-Host "Crealo con: python -m venv .venv" -ForegroundColor Yellow
    Write-Host "           .\.venv\Scripts\python.exe -m pip install -e .\backend" -ForegroundColor Yellow
    exit 1
}

# En produccion la API no vigila archivos: un guardado a medias no puede
# reiniciar el backend en pleno draft.
$recarga = if ($Produccion) { "" } else { " --reload" }
$backendCmd  = "Set-Location -LiteralPath '$root\backend'; & '$python' -m uvicorn app.main:app --host 127.0.0.1 --port 8000$recarga"
$frontendCmd = "Set-Location -LiteralPath '$root\frontend'; npm run dev -- --host 127.0.0.1 --port 5173"
$draftCmd    = "Set-Location -LiteralPath '$root\integrations\lol-pick-ban-ui\backend'; npm start"

if ($Produccion) {
    Write-Host "Modo produccion: la API arranca sin --reload." -ForegroundColor Cyan
}

Write-Host "Abriendo API OBS FOX        (http://127.0.0.1:8000) ..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit","-Command",$backendCmd

Write-Host "Abriendo Panel              (http://127.0.0.1:5173) ..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit","-Command",$frontendCmd

Write-Host "Abriendo Servidor de draft  (ws://127.0.0.1:8999) ..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit","-Command",$draftCmd

Start-Sleep -Seconds 4
Write-Host ""
Write-Host "Listo. Abre http://127.0.0.1:5173/ en el navegador." -ForegroundColor Green
Write-Host "Cada servicio corre en su propia ventana; cierralas para detenerlo." -ForegroundColor DarkGray
