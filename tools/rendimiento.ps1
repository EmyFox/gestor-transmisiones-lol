#Requires -Version 5.1
<#
    OBS FOX - ajustes de rendimiento para el equipo de transmision.

    No requiere administrador, no cierra programas y no toca OBS por dentro.
    - Quita la captura en segundo plano de Xbox (Game DVR).
    - Fija OBS y el ejecutable del juego a la GPU de alto rendimiento.
    - OBS: prioridad AboveNormal.
    - Lobby y lanzadores de LoL: prioridad BelowNormal.
    - League of Legends.exe: AboveNormal cuando este abierto.
    - Nunca toca vgc (Vanguard).

    Uso:
        .\tools\rendimiento.ps1
        .\tools\rendimiento.ps1 -Restaurar
#>
[CmdletBinding()]
param(
    [switch]$Restaurar
)

$ErrorActionPreference = 'Continue'

$obsExe = 'C:\Program Files\obs-studio\bin\64bit\obs64.exe'
$lolExe = 'D:\lol\Riot Games\League of Legends\Game\League of Legends.exe'
$gpuKey = 'HKCU:\Software\Microsoft\DirectX\UserGpuPreferences'
$dvrKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\GameDVR'
$lolClientProcesses = @('LeagueClient', 'LeagueClientUx', 'LeagueClientUxRender', 'Riot Client', 'RiotClientServices')

function Set-FoxPriority {
    param(
        [string]$Name,
        [string]$Priority
    )
    $processes = Get-Process -Name $Name -ErrorAction SilentlyContinue
    foreach ($process in $processes) {
        try {
            if ($process.PriorityClass -ne $Priority) {
                $process.PriorityClass = $Priority
            }
        } catch { }
    }
    return @($processes).Count
}

if ($Restaurar) {
    Set-ItemProperty -Path 'HKCU:\System\GameConfigStore' -Name GameDVR_Enabled -Value 1 -Type DWord
    if (Test-Path $dvrKey) {
        Remove-ItemProperty -Path $dvrKey -Name AppCaptureEnabled -ErrorAction SilentlyContinue
        Remove-ItemProperty -Path $dvrKey -Name HistoricalCaptureEnabled -ErrorAction SilentlyContinue
    }
    if (Test-Path $gpuKey) {
        foreach ($app in @($obsExe, $lolExe)) {
            Remove-ItemProperty -Path $gpuKey -Name $app -ErrorAction SilentlyContinue
        }
    }
    $null = Set-FoxPriority -Name 'obs64' -Priority 'Normal'
    foreach ($name in $lolClientProcesses) { $null = Set-FoxPriority -Name $name -Priority 'Normal' }
    $null = Set-FoxPriority -Name 'League of Legends' -Priority 'Normal'
    Write-Host 'Ajustes de rendimiento revertidos.' -ForegroundColor Yellow
    exit 0
}

# 1) Game DVR fuera: evita grabar en segundo plano mientras se juega o transmite.
Set-ItemProperty -Path 'HKCU:\System\GameConfigStore' -Name GameDVR_Enabled -Value 0 -Type DWord
New-Item -Path $dvrKey -Force | Out-Null
Set-ItemProperty -Path $dvrKey -Name AppCaptureEnabled -Value 0 -Type DWord
Set-ItemProperty -Path $dvrKey -Name HistoricalCaptureEnabled -Value 0 -Type DWord

# 2) GPU de alto rendimiento para OBS y el juego (se aplica al siguiente arranque).
if (-not (Test-Path $gpuKey)) { New-Item -Path $gpuKey -Force | Out-Null }
foreach ($app in @($obsExe, $lolExe)) {
    if (Test-Path -LiteralPath $app) {
        Set-ItemProperty -Path $gpuKey -Name $app -Value 'GpuPreference=2;' -Type String
    }
}

# 3) Prioridades: OBS por encima, lobby por debajo, juego por encima.
$obsCount = Set-FoxPriority -Name 'obs64' -Priority 'AboveNormal'
foreach ($name in $lolClientProcesses) { $null = Set-FoxPriority -Name $name -Priority 'BelowNormal' }
$gameCount = Set-FoxPriority -Name 'League of Legends' -Priority 'AboveNormal'

$activePlan = (powercfg /getactivescheme) -join ' '
if ($activePlan -match '6fecc5ae-f350-48a5-b669-b472cb895ccf') {
    $plan = 'Alto rendimiento'
} elseif ($activePlan -match '8181986d-5886-402f-ba4d-2ce14cdec04c') {
    $plan = 'Maximo rendimiento'
} elseif ($activePlan -match '381b4222-f694-41f0-9685-ff5bb260df2e') {
    $plan = 'Equilibrado'
} elseif ($activePlan -match '64a64f24-65b9-4b56-befd-5ec1eaced9b3') {
    $plan = 'Ahorro de energia'
} else {
    $plan = 'Otro (revisar powercfg /getactivescheme)'
}
$mem = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory
$freeMb = [math]::Round($mem.AvailableMBytes)
$gameBar = Get-ItemProperty 'HKCU:\Software\Microsoft\GameBar' -ErrorAction SilentlyContinue

Write-Host ''
Write-Host 'OBS FOX | RENDIMIENTO' -ForegroundColor DarkYellow
Write-Host "Game DVR: apagado"
Write-Host "GPU alto rendimiento: OBS y League of Legends"
Write-Host "OBS: $obsCount proceso(s) en AboveNormal"
Write-Host "Juego: $gameCount proceso(s) en AboveNormal"
Write-Host "Lobby/lanzadores LoL: BelowNormal"
Write-Host "Modo juego Windows: $(if ($gameBar.AutoGameModeEnabled -eq 1) { 'activado' } else { 'desactivado' })"
Write-Host "Plan de energia activo: $plan"
Write-Host "RAM disponible: $freeMb MB"
if ($freeMb -lt 1500) {
    Write-Host 'Aviso: queda poca RAM. Para entrar a partida, cierra VS Code y pestanas de Chrome que no uses.' -ForegroundColor Yellow
}
Write-Host ''
