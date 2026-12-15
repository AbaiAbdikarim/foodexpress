@echo off
setlocal
cd /d "%~dp0"
where docker >nul 2>nul
if errorlevel 1 (
  echo Docker Desktop is not installed or unavailable. See README.md for the non-Docker setup.
  pause
  exit /b 1
)
docker info >nul 2>nul
if errorlevel 1 (
  echo Start Docker Desktop, wait until it is ready, then open this file again.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup-env.ps1"
if errorlevel 1 (
  echo Could not create .env. See the error above.
  pause
  exit /b 1
)
echo Open http://localhost:3000 when the app is ready. Press Ctrl+C to stop.
docker compose up --build
if errorlevel 1 pause
