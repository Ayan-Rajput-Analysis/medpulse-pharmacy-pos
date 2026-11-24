@echo off
title MedPulse Counter Desktop POS Launcher
echo ========================================================
echo   MedPulse Medical Store Counter Desktop POS (Phase 2)
echo   Starting Native Windows Counter App Window...
echo ========================================================

set "APP_URL=http://localhost:3000/desktop"

:: Check if localhost:3000 is already running; if not, start Next.js server in background
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:3000/api/pos/state' -UseBasicParsing -TimeoutSec 2; exit 0 } catch { exit 1 }"
if %errorlevel% neq 0 (
  echo Starting MedPulse local POS server on port 3000...
  start "MedPulse POS Server" /min cmd /c "set PATH=C:\Program Files\nodejs;%PATH% && cd /d "%~dp0" && npm.cmd run start -- -p 3000"
  timeout /t 3 /nobreak >nul
)

:: Launch in Native Windows Standalone Application Window Mode (Edge or Chrome)
where msedge >nul 2>nul
if %errorlevel% equ 0 (
  start "" msedge --app="%APP_URL%" --window-size=1500,920
  exit /b 0
)

if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" (
  start "" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app="%APP_URL%" --window-size=1500,920
  exit /b 0
)

if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
  start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --app="%APP_URL%" --window-size=1500,920
  exit /b 0
)

start "" "%APP_URL%"
