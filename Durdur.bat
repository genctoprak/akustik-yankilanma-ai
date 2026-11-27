@echo off
title AkustikLab AI - Servisleri Durdur
powershell -NoProfile -ExecutionPolicy Bypass -Command "foreach ($p in @(8000, 5173)) { Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue; Write-Host ('Port ' + $p + ' durduruldu (PID: ' + $_.OwningProcess + ')') } }; Write-Host 'Islem tamamlandi.'"
pause
