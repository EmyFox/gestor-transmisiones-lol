#Requires -Version 5.1
<#
    Detiene el watchdog de OBS FOX y, con el, API, panel y servidor de draft.
    Uso: .\tools\watchdog-stop.ps1
#>
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $root 'backend\data\runtime'
$pidFile = Join-Path $runtimeDir 'watchdog.pid'
$stopFile = Join-Path $runtimeDir 'watchdog.stop'
$statusFile = Join-Path $runtimeDir 'watchdog-status.json'

if (-not (Test-Path -LiteralPath $pidFile)) {
    Write-Host 'No hay watchdog registrado. Los servicios pueden estar detenidos.' -ForegroundColor Yellow
    exit 0
}

$watchdogPid = 0
$rawPid = Get-Content -LiteralPath $pidFile -Raw -ErrorAction SilentlyContinue
if ($rawPid) { $watchdogPid = [int]$rawPid.Trim() }

if ($watchdogPid -le 0) {
    Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
    Write-Host 'PID de watchdog invalido; archivo retirado.' -ForegroundColor Yellow
    exit 0
}

$proc = Get-Process -Id $watchdogPid -ErrorAction SilentlyContinue
if (-not $proc) {
    Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
    Write-Host 'El watchdog ya no esta corriendo.' -ForegroundColor Yellow
    exit 0
}

New-Item -ItemType File -Path $stopFile -Force | Out-Null
Write-Host "Solicitando parada limpia al watchdog (PID $watchdogPid)..." -ForegroundColor Yellow

for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Seconds 1
    if (-not (Get-Process -Id $watchdogPid -ErrorAction SilentlyContinue)) { break }
}

if (Get-Process -Id $watchdogPid -ErrorAction SilentlyContinue) {
    Write-Host 'El watchdog no respondio; forzando la parada de su arbol de procesos.' -ForegroundColor Red
    & taskkill.exe /PID $watchdogPid /T /F 2>$null | Out-Null
    Start-Sleep -Seconds 1
}

Remove-Item -LiteralPath $stopFile -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue

if (Test-Path -LiteralPath $statusFile) {
    Write-Host "Estado final: $statusFile" -ForegroundColor DarkGray
}
Write-Host 'OBS FOX detenido.' -ForegroundColor Green
