@echo off
echo Stopping NEXUS API and Bot windows...
taskkill /FI "WindowTitle eq NEXUS API*" /T /F >nul 2>nul
taskkill /FI "WindowTitle eq NEXUS Bot*" /T /F >nul 2>nul
echo Done. (If a window didn't close, just close it manually.)
pause
