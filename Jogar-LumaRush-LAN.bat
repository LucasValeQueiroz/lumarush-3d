@echo off
title LumaRush 3D - Servidor Local & LAN
cd /d "%~dp0"
echo.
echo  =============================================
echo     LumaRush 3D - LUMAIRAM (Local + LAN)
echo  =============================================
echo.
start "" http://localhost:4173
node server\lanServer.mjs 4173
pause
