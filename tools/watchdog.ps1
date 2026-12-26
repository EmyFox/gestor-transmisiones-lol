#Requires -Version 5.1
<#
    OBS FOX - vigilante de servicios.

    Arranca y vigila API (8000), panel Vite (5173) y servidor de draft (8999).
    Si un servicio muere o deja de responder, lo reinicia solo.

    Uso:
        .\tools\watchdog.ps1                 # arranca y vigila
        .\tools\watchdog.ps1 -ConRecarga     # API con --reload (desarrollo)
        .\tools\watchdog-stop.ps1            # parada limpia de todo

    Estado:  backend\data\runtime\watchdog-status.json
    Bitacora: backend\data\runtime\watchdog.log
    Parada:  crear backend\data\runtime\watchdog.stop (o usar watchdog-stop.ps1)
#>
[CmdletBinding()]
param(
    [int]$IntervaloSegundos = 5,
    [switch]$ConRecarga
)

$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $root 'backend\data\runtime'
$null = New-Item -ItemType Directory -Path $runtimeDir -Force

$watchdogLog = Join-Path $runtimeDir 'watchdog.log'
$statusFile = Join-Path $runtimeDir 'watchdog-status.json'
$pidFile = Join-Path $runtimeDir 'watchdog.pid'
$stopFile = Join-Path $runtimeDir 'watchdog.stop'

$script:watchdogLog = $watchdogLog
$script:statusFile = $statusFile

$python = Join-Path $root '.venv\Scripts\python.exe'
$npm = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
if (-not $npm) {
    $npm = 'C:\Program Files\nodejs\npm.cmd'
}

function Write-FoxLog {
    param(
        [string]$Message,
        [ValidateSet('INFO', 'WARN', 'ERROR')]
        [string]$Level = 'INFO'
    )
    $line = '{0} [{1}] {2}' -f (Get-Date).ToString('yyyy-MM-dd HH:mm:ss'), $Level, $Message
    try {
        Add-Content -LiteralPath $script:watchdogLog -Value $line -Encoding UTF8
    } catch { }
    $color = switch ($Level) {
        'WARN' { 'Yellow' }
        'ERROR' { 'Red' }
        default { 'DarkGray' }
    }
    Write-Host $line -ForegroundColor $color
}

function Rotate-Log {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path)) { return }
    try {
        $item = Get-Item -LiteralPath $Path
        if ($item.Length -gt 5MB) {
            Move-Item -LiteralPath $Path -Destination ($Path + '.1') -Force
        }
    } catch { }
}

function Test-Url {
    param(
        [string]$Url,
        [int]$TimeoutSeconds = 4
    )
    try {
        $request = [System.Net.HttpWebRequest]::Create($Url)
        $request.Method = 'GET'
        $request.Timeout = $TimeoutSeconds * 1000
        $request.ReadWriteTimeout = $TimeoutSeconds * 1000
        $request.Proxy = $null
        $request.UserAgent = 'OBS-FOX-Watchdog'
        $response = $request.GetResponse()
        $code = [int]$response.StatusCode
        $response.Close()
        return ($code -lt 500)
    } catch [System.Net.WebException] {
        if ($_.Exception.Response) {
            $code = [int]$_.Exception.Response.StatusCode
            $_.Exception.Response.Close()
            return ($code -lt 500)
        }
        return $false
    } catch {
        return $false
    }
}

function Get-ListenerPid {
    param([int]$Port)
    try {
        $conn = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction Stop | Select-Object -First 1
        if ($conn) { return [int]$conn.OwningProcess }
    } catch { }
    return 0
}

function Test-OwnerAllowed {
    param(
        [string]$Name,
        [int]$OwnerPid
    )
    if ($OwnerPid -le 0) { return $false }
    $proc = Get-Process -Id $OwnerPid -ErrorAction SilentlyContinue
    if (-not $proc) { return $false }
    $processName = $proc.ProcessName.ToLowerInvariant()
    if ($Name -eq 'backend') {
        return ($processName -like 'python*')
    }
    return ($processName -eq 'node' -or $processName -eq 'cmd')
}

function Start-FoxService {
    param([string]$Name)

    $stdout = Join-Path $runtimeDir "$Name-out.log"
    $stderr = Join-Path $runtimeDir "$Name-error.log"
    Rotate-Log $stdout
    Rotate-Log $stderr

    $options = @{
        PassThru               = $true
        WindowStyle            = 'Hidden'
        RedirectStandardOutput = $stdout
        RedirectStandardError  = $stderr
    }

    switch ($Name) {
        'backend' {
            $options.WorkingDirectory = Join-Path $root 'backend'
            $argumentList = @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000')
            if ($ConRecarga) { $argumentList += '--reload' }
            return Start-Process -FilePath $python -ArgumentList $argumentList @options
        }
        'frontend' {
            $options.WorkingDirectory = Join-Path $root 'frontend'
            return Start-Process -FilePath $npm -ArgumentList @('run', 'dev', '--', '--host', '127.0.0.1', '--port', '5173') @options
        }
        'draft' {
            $options.WorkingDirectory = Join-Path $root 'integrations\lol-pick-ban-ui\backend'
            return Start-Process -FilePath $npm -ArgumentList @('start') @options
        }
        default {
            throw "Servicio desconocido: $Name"
        }
    }
}

function Stop-FoxService {
    param($Service)

    $processIds = @()
    if ($Service.Launcher -and $Service.Launcher.Id) {
        $processIds += [int]$Service.Launcher.Id
    }
    if ($Service.Proc -and $Service.Proc.Id) {
        $processIds += [int]$Service.Proc.Id
    }
    $owner = Get-ListenerPid $Service.Port
    if ($owner -gt 0 -and (Test-OwnerAllowed $Service.Name $owner)) {
        $processIds += $owner
    }

    foreach ($processId in ($processIds | Select-Object -Unique)) {
        & taskkill.exe /PID $processId /T /F 2>$null | Out-Null
    }
    Start-Sleep -Milliseconds 800
}

function Write-Status {
    param([string]$WatchdogState)

    $serviceData = @()
    foreach ($service in $script:services) {
        $servicePid = $null
        if ($service.Proc) { $servicePid = $service.Proc.Id }
        $launcherPid = $null
        if ($service.Launcher) { $launcherPid = $service.Launcher.Id }
        $serviceData += [ordered]@{
            name        = $service.Name
            port        = $service.Port
            url         = $service.Url
            state       = $service.State
            pid         = $servicePid
            launcherPid = $launcherPid
            restarts    = $service.Restarts
            failures    = $service.Failures
            lastError   = $service.LastError
        }
    }

    $data = [ordered]@{
        updated  = (Get-Date).ToString('o')
        watchdog = [ordered]@{
            pid        = $PID
            state      = $WatchdogState
            interval   = $IntervaloSegundos
            reload     = [bool]$ConRecarga
            startedAt  = $script:watchdogStartedAt.ToString('o')
            log        = $watchdogLog
        }
        services = $serviceData
    }

    try {
        ($data | ConvertTo-Json -Depth 5) | Set-Content -LiteralPath $script:statusFile -Encoding UTF8
    } catch { }
}

$script:services = @(
    [pscustomobject]@{
        Name = 'backend'; Port = 8000; Url = 'http://127.0.0.1:8000/api/health'
        Grace = 20; Launcher = $null; Proc = $null; Failures = 0; Restarts = 0; State = 'stopped'; LastError = ''
        StartedAt = $null; Blocked = $false
    }
    [pscustomobject]@{
        Name = 'frontend'; Port = 5173; Url = 'http://127.0.0.1:5173/'
        Grace = 20; Launcher = $null; Proc = $null; Failures = 0; Restarts = 0; State = 'stopped'; LastError = ''
        StartedAt = $null; Blocked = $false
    }
    [pscustomobject]@{
        Name = 'draft'; Port = 8999; Url = 'http://127.0.0.1:8999/'
        Grace = 90; Launcher = $null; Proc = $null; Failures = 0; Restarts = 0; State = 'stopped'; LastError = ''
        StartedAt = $null; Blocked = $false
    }
)

$script:watchdogStartedAt = Get-Date
Set-Content -LiteralPath $pidFile -Value $PID -Encoding ASCII
if (Test-Path -LiteralPath $stopFile) {
    Remove-Item -LiteralPath $stopFile -Force -ErrorAction SilentlyContinue
}

Write-FoxLog "Watchdog OBS FOX iniciado (PID $PID). Intervalo ${IntervaloSegundos}s. Recarga: $([bool]$ConRecarga)."
Write-Status 'starting'

try {
    foreach ($service in $script:services) {
        $owner = Get-ListenerPid $service.Port
        if ($owner -gt 0) {
            if (Test-OwnerAllowed $service.Name $owner) {
                $service.Proc = Get-Process -Id $owner -ErrorAction SilentlyContinue
                $service.StartedAt = Get-Date
                $service.State = 'starting'
                Write-FoxLog "$($service.Name): puerto $($service.Port) ya en uso por PID $owner; se adopta sin duplicar."
            } else {
                $service.Blocked = $true
                $service.State = 'blocked'
                $service.LastError = "Puerto $($service.Port) ocupado por un proceso ajeno (PID $owner)."
                Write-FoxLog $service.LastError 'ERROR'
            }
            continue
        }

        try {
            $service.Launcher = Start-FoxService $service.Name
            $service.Proc = $service.Launcher
            $service.StartedAt = Get-Date
            $service.State = 'starting'
            Write-FoxLog "$($service.Name): iniciado PID $($service.Proc.Id) en el puerto $($service.Port)."
        } catch {
            $service.State = 'failed'
            $service.LastError = $_.Exception.Message
            Write-FoxLog "$($service.Name): no pudo arrancar: $($_.Exception.Message)" 'ERROR'
        }
    }

    while ($true) {
        Start-Sleep -Seconds $IntervaloSegundos

        if (Test-Path -LiteralPath $stopFile) {
            Remove-Item -LiteralPath $stopFile -Force -ErrorAction SilentlyContinue
            Write-FoxLog 'Parada solicitada por archivo watchdog.stop.'
            break
        }

        foreach ($service in $script:services) {
            if ($service.Blocked) { continue }

            $healthy = Test-Url $service.Url
            $owner = Get-ListenerPid $service.Port
            $age = 999
            if ($service.StartedAt) {
                $age = ((Get-Date) - $service.StartedAt).TotalSeconds
            }

            if ($healthy) {
                if ($service.State -ne 'up') {
                    Write-FoxLog "$($service.Name): operativo en $($service.Url)."
                }
                $service.State = 'up'
                $service.Failures = 0
                $service.LastError = ''
                if ($owner -gt 0) {
                    $live = Get-Process -Id $owner -ErrorAction SilentlyContinue
                    if ($live) { $service.Proc = $live }
                }
                continue
            }

            $service.Failures++
            $service.LastError = "Sin respuesta sana en $($service.Url)."

            if ($age -lt $service.Grace) {
                $service.State = 'starting'
                Write-FoxLog "$($service.Name): aun arrancando ($([int]$age)s de $($service.Grace)s)."
                continue
            }

            $processAlive = $false
            if ($service.Proc) {
                $processAlive = [bool](Get-Process -Id $service.Proc.Id -ErrorAction SilentlyContinue)
            }
            if ($owner -gt 0) { $processAlive = $true }

            $threshold = 3
            if (-not $processAlive) { $threshold = 1 }
            if ($service.Failures -lt $threshold) {
                $service.State = 'degraded'
                Write-FoxLog "$($service.Name): fallo $($service.Failures)/$threshold; se confirmara antes de reiniciar." 'WARN'
                continue
            }

            $service.Restarts++
            Write-FoxLog "$($service.Name): sin respuesta. Reinicio #$($service.Restarts) (proceso vivo: $processAlive)." 'WARN'
            $service.State = 'restarting'
            Write-Status 'running'
            Stop-FoxService $service

            try {
                $service.Launcher = Start-FoxService $service.Name
                $service.Proc = $service.Launcher
                $service.StartedAt = Get-Date
                $service.Failures = 0
                $service.State = 'starting'
                Write-FoxLog "$($service.Name): reiniciado PID $($service.Proc.Id)."
            } catch {
                $service.State = 'failed'
                $service.LastError = $_.Exception.Message
                Write-FoxLog "$($service.Name): fallo al reiniciar: $($_.Exception.Message)" 'ERROR'
            }
        }

        Write-Status 'running'
    }
} catch {
    Write-FoxLog "Error no controlado del watchdog: $($_.Exception.Message)" 'ERROR'
} finally {
    Write-FoxLog 'Deteniendo servicios de OBS FOX.'
    foreach ($service in $script:services) {
        if ($service.Blocked) { continue }
        try { Stop-FoxService $service } catch { }
        $service.State = 'stopped'
        $service.Proc = $null
        $service.Launcher = $null
    }
    Write-Status 'stopped'
    if (Test-Path -LiteralPath $pidFile) {
        $current = (Get-Content -LiteralPath $pidFile -Raw -ErrorAction SilentlyContinue)
        if ($current -and $current.Trim() -eq [string]$PID) {
            Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
        }
    }
    Write-FoxLog 'Watchdog detenido.'
}
