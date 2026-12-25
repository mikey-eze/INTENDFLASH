@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 24 from https://nodejs.org/ before starting. & pause & exit /b 1)
node local.mjs
if errorlevel 1 pause
