#Requires -Version 5.1
param([switch]$SkipBuild)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$pythonPath = Join-Path $projectRoot '.venv/Scripts/python.exe'
if (-not $SkipBuild) {
    & npm.cmd --prefix (Join-Path $projectRoot 'frontend') run build
    if ($LASTEXITCODE -ne 0) { throw 'La compilación falló; producción no se inició.' }
}
if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'frontend/dist/index.html'))) { throw 'Falta frontend/dist. Compila el panel primero.' }
if (Get-NetTCPConnection -State Listen -LocalPort 8000 -ErrorAction SilentlyContinue) { throw 'El puerto 8000 ya está ocupado. Revisa el servicio existente antes de reemplazarlo.' }
$logDirectory = Join-Path $projectRoot 'backend/data/runtime'
New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
$env:FOX_SERVE_FRONTEND = '1'
$server = Start-Process -FilePath $pythonPath -ArgumentList '-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8000' -WorkingDirectory (Join-Path $projectRoot 'backend') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDirectory 'production-out.log') -RedirectStandardError (Join-Path $logDirectory 'production-error.log') -PassThru
Set-Content -LiteralPath (Join-Path $logDirectory 'production.pid') -Value $server.Id
Write-Output "OBS FOX producción: http://127.0.0.1:8000/ (PID $($server.Id))"
