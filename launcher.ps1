param(
    [switch]$TestOnly
)

$ErrorActionPreference = "Stop"

$root = $PSScriptRoot
$backendDir = Join-Path $root "backend"
$frontendDir = Join-Path $root "frontend"
$logDir = Join-Path $root "logs"
$venvPython = Join-Path $backendDir ".venv\Scripts\python.exe"
$viteBin = Join-Path $frontendDir "node_modules\vite\bin\vite.js"

if (-not (Test-Path $logDir)) {
    New-Item -ItemType Directory -Path $logDir | Out-Null
}

$backendOutLog = Join-Path $logDir "backend.out.log"
$backendErrLog = Join-Path $logDir "backend.err.log"
$frontendOutLog = Join-Path $logDir "frontend.out.log"
$frontendErrLog = Join-Path $logDir "frontend.err.log"

Clear-Host
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "   AkustikLab AI - Mimari Akustik RT60 & Optimizasyon Platformu" -ForegroundColor White
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host ""

function Stop-PortProcess([int]$Port) {
    try {
        $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
        foreach ($c in $conns) {
            if ($c.OwningProcess -gt 0) {
                Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
            }
        }
    } catch {
        # Eski Windows surumleri icin sessiz gecis
    }
}

function Test-UrlReady([string]$Url) {
    try {
        $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
        return ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 400)
    } catch {
        return $false
    }
}

# 1. Backend kurulum kontrolu
if (-not (Test-Path $venvPython)) {
    Write-Host "[1/4] Python sanal ortami bulunamadi, kuruluyor..." -ForegroundColor Yellow
    Push-Location $backendDir
    python -m venv .venv
    & $venvPython -m pip install -r requirements.txt
    Pop-Location
}

# 2. Frontend kurulum kontrolu
if (-not (Test-Path $viteBin)) {
    Write-Host "[1/4] Frontend paketleri bulunamadi, npm install calistiriliyor..." -ForegroundColor Yellow
    Push-Location $frontendDir
    npm install
    Pop-Location
}

# 3. Onceki kalinti surecleri temizle
Write-Host "[1/4] Portlar kontrol ediliyor (8000 ve 5173)..." -ForegroundColor Gray
Stop-PortProcess 8000
Stop-PortProcess 5173
Start-Sleep -Milliseconds 400

# 4. Backend (FastAPI) baslat
Write-Host "[2/4] Backend API (FastAPI) baslatiliyor..." -ForegroundColor Cyan
$backendProc = Start-Process `
    -FilePath $venvPython `
    -ArgumentList "-u", "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory $backendDir `
    -RedirectStandardOutput $backendOutLog `
    -RedirectStandardError $backendErrLog `
    -WindowStyle Hidden `
    -PassThru

# 5. Frontend (Vite / React) baslat
Write-Host "[3/4] Frontend Arayuzu (React + Three.js) baslatiliyor..." -ForegroundColor Cyan
$frontendProc = Start-Process `
    -FilePath "node" `
    -ArgumentList "node_modules\vite\bin\vite.js", "--host", "127.0.0.1", "--port", "5173", "--strictPort" `
    -WorkingDirectory $frontendDir `
    -RedirectStandardOutput $frontendOutLog `
    -RedirectStandardError $frontendErrLog `
    -WindowStyle Hidden `
    -PassThru

# 6. Her iki sunucunun hazir olmasini bekle
Write-Host "[4/4] Sunucularin hazir olmasi bekleniyor..." -ForegroundColor Yellow
$backendReady = $false
$frontendReady = $false

for ($i = 0; $i -lt 45; $i++) {
    if ($backendProc.HasExited) {
        Write-Host ""
        Write-Host "[HATA] Backend baslatilamadi! Hata kaydi:" -ForegroundColor Red
        if (Test-Path $backendErrLog) { Get-Content $backendErrLog }
        Stop-Process -Id $frontendProc.Id -Force -ErrorAction SilentlyContinue
        exit 1
    }
    if ($frontendProc.HasExited) {
        Write-Host ""
        Write-Host "[HATA] Frontend baslatilamadi! Hata kaydi:" -ForegroundColor Red
        if (Test-Path $frontendErrLog) { Get-Content $frontendErrLog }
        Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
        exit 1
    }

    if (-not $backendReady) {
        $backendReady = Test-UrlReady "http://127.0.0.1:8000/health"
    }
    if (-not $frontendReady) {
        $frontendReady = Test-UrlReady "http://127.0.0.1:5173"
    }

    if ($backendReady -and $frontendReady) {
        break
    }
    Start-Sleep -Milliseconds 500
}

if (-not ($backendReady -and $frontendReady)) {
    Write-Host ""
    Write-Host "[HATA] Sunucular zaman asimina ugradi." -ForegroundColor Red
    Write-Host "Backend Hazir: $backendReady | Frontend Hazir: $frontendReady" -ForegroundColor Yellow
    if (Test-Path $backendErrLog) { Get-Content $backendErrLog -Tail 20 }
    if (Test-Path $frontendErrLog) { Get-Content $frontendErrLog -Tail 20 }
    Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $frontendProc.Id -Force -ErrorAction SilentlyContinue
    exit 1
}

# 7. Tarayiciyi otomatik ac
Write-Host ""
Write-Host "=================================================================" -ForegroundColor Green
Write-Host "  SISTEM HAZIR! Tarayici otomatik olarak aciliyor..." -ForegroundColor Green
Write-Host "=================================================================" -ForegroundColor Green
Write-Host "  Uygulama Adresi : http://127.0.0.1:5173" -ForegroundColor White
Write-Host "  API Dokumani    : http://127.0.0.1:8000/docs" -ForegroundColor Gray
Write-Host "  Log Klasoru     : $logDir" -ForegroundColor Gray
Write-Host ""
Write-Host "  NOT: Uygulamayi kullanirken bu pencereyi acik birakin." -ForegroundColor Yellow
Write-Host "  Sunuculari guvenle kapatmak icin ENTER tusuna basin." -ForegroundColor Yellow
Write-Host "=================================================================" -ForegroundColor Green

if ($TestOnly) {
    Write-Host "TEST OK: Backend (8000) ve Frontend (5173) basariyla ayaga kalkti!" -ForegroundColor Green
    Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $frontendProc.Id -Force -ErrorAction SilentlyContinue
    Stop-PortProcess 8000
    Stop-PortProcess 5173
    exit 0
}

Start-Process "http://127.0.0.1:5173"

try {
    Read-Host "Kapatmak icin ENTER"
} finally {
    Write-Host ""
    Write-Host "Sunucular kapatiliyor..." -ForegroundColor Yellow
    Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $frontendProc.Id -Force -ErrorAction SilentlyContinue
    Stop-PortProcess 8000
    Stop-PortProcess 5173
    Write-Host "Tum servisler temiz sekilde kapatildi." -ForegroundColor Green
}
