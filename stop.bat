@echo off
cd "%~dp0"
echo Stopping NEXUS containers...
docker compose down
pause
