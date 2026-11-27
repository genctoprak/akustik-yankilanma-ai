@echo off
chcp 65001 >nul
title AkustikLab AI - Dogrulama Betigi (ISO 354 / DIN 18041 / ISO 3382)
"%~dp0backend\.venv\Scripts\python.exe" "%~dp0backend\validation\run_validation.py"
echo.
pause
