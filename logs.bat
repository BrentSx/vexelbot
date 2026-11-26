@echo off
cd "%~dp0"
docker compose logs -f %1
