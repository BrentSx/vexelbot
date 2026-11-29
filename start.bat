@echo off
setlocal
cd "%~dp0"

echo ===================================================
echo  NEXUS - fast native start (no Docker)
echo  Uses SQLite for the DB and runs with Redis caching
echo  disabled - nothing else to install or run.
echo ===================================================

where python >nul 2>nul
if errorlevel 1 goto :no_python

where node >nul 2>nul
if errorlevel 1 goto :no_node

rem --- API setup ---
if exist "api\.env" goto :skip_api_env
echo Creating api\.env from api\.env.example (fast/SQLite defaults)...
copy /y "api\.env.example" "api\.env" >nul
:skip_api_env

if exist "api\.venv\Scripts\python.exe" goto :skip_venv
echo Creating Python virtual environment...
python -m venv "api\.venv"
:skip_venv

echo Installing/updating API dependencies (skips anything already installed)...
call "api\.venv\Scripts\python.exe" -m pip install -q --upgrade pip
call "api\.venv\Scripts\python.exe" -m pip install -q -r "api\requirements.txt"

echo Running database migrations (SQLite file: api\nexus.db)...
pushd api
call ".venv\Scripts\python.exe" -m alembic upgrade head
popd

rem --- Bot setup ---
if exist "bot\.env" goto :bot_env_ok
echo.
echo ERROR: bot\.env is missing. Copy bot\.env.example to bot\.env and set VEXEL_TOKEN first.
pause
exit /b 1
:bot_env_ok

if exist "bot\node_modules" goto :skip_npm_install
echo Installing bot dependencies (first run only, this is the slow part)...
pushd bot
call npm install
popd
:skip_npm_install

echo.
echo Closing any already-running NEXUS API/Bot windows...
taskkill /FI "WindowTitle eq NEXUS API*" /T /F >nul 2>nul
taskkill /FI "WindowTitle eq NEXUS Bot*" /T /F >nul 2>nul

echo Starting the API and bot in separate windows...
start "NEXUS API" cmd /k "cd api && .venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000"
timeout /t 3 /nobreak >nul
start "NEXUS Bot" cmd /k "cd bot && npm run dev"

echo.
echo ===================================================
echo  NEXUS is starting in two new windows (API, Bot).
echo  Close those windows (or use stop.bat) to stop it.
echo  API health check: http://localhost:8000/health
echo ===================================================
goto :eof

:no_python
echo.
echo ERROR: Python was not found on PATH. Install Python 3.11+ first.
pause
exit /b 1

:no_node
echo.
echo ERROR: Node.js was not found on PATH. Install Node 20+ first.
pause
exit /b 1
