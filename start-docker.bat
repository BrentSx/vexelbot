@echo off
setlocal

echo ===================================================
echo  NEXUS - starting all services (postgres, redis,
echo  api, bot) via Docker Compose
echo ===================================================

where docker >nul 2>nul
if errorlevel 1 (
    echo.
    echo ERROR: Docker was not found on this machine.
    echo Install Docker Desktop (or Docker Engine) first: https://docs.docker.com/get-docker/
    echo.
    pause
    exit /b 1
)

if not exist "%~dp0api\.env" (
    echo.
    echo ERROR: api\.env is missing. Copy api\.env.example to api\.env and fill it in first.
    echo.
    pause
    exit /b 1
)

if not exist "%~dp0bot\.env" (
    echo.
    echo ERROR: bot\.env is missing. Copy bot\.env.example to bot\.env and set VEXEL_TOKEN first.
    echo.
    pause
    exit /b 1
)

cd "%~dp0"

echo.
echo Building and starting containers (this can take a few minutes the first time)...
docker compose up -d --build
if errorlevel 1 (
    echo.
    echo ERROR: docker compose failed to start. See the output above.
    pause
    exit /b 1
)

echo.
echo Running database migrations...
docker compose exec api alembic upgrade head
if errorlevel 1 (
    echo.
    echo WARNING: migrations failed to run automatically. Run this manually once the API container is up:
    echo   docker compose exec api alembic upgrade head
)

echo.
echo ===================================================
echo  NEXUS is up.
echo    API:  http://localhost:8000/health
echo    Logs: docker compose logs -f
echo    Stop: stop.bat
echo ===================================================
pause
