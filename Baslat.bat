@echo off
title AkustikLab AI - Tek Tikla Baslatici
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0launcher.ps1"
if errorlevel 1 (
    echo.
    echo [HATA] Baslatma sirasinda bir sorun olustu.
    pause
)
