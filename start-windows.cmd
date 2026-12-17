@echo off
cd /d "%~dp0"
set "LISTEN=127.0.0.1:8765"
start "Training Log - close this window to stop" /min "%~dp0training-log.exe"
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8765/"
