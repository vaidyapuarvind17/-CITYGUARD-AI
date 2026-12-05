@echo off
title CITYGUARD AI Launcher

cd /d "%~dp0"

echo =================================
echo       CITYGUARD AI
echo     Preparing Demo...
echo =================================

echo Skipping automatic reset. Existing complaints are preserved.

echo Starting CITYGUARD AI...

start "" cmd /c "timeout /t 3 /nobreak >nul & start http://127.0.0.1:5000"

py app.py

pause