@echo off
rem Arranca el backend de draft (RCVolus) apuntando al cliente de LoL.
rem Usa el conector alternativo porque league-connect depende de wmic.

set LEAGUE_PATH=%~1
if "%LEAGUE_PATH%"=="" set LEAGUE_PATH=D:\lol\Riot Games\League of Legends

node backend-build/app.js --experimentalConnector --leaguePath "%LEAGUE_PATH%"
