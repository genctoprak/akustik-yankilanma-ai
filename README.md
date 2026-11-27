# AkustikLab AI — Mimari Akustik Yankılanma (RT60) Simülatörü ve Yapay Zeka Optimizasyon Platformu

TÜBİTAK 2204-A Lise Öğrencileri Araştırma Projeleri Yarışması (Fizik / Yazılım) kapsamında geliştirilmiş; **Sabine**, **Eyring** ve **NumPy Vektörize 3B Geometrik Işın İzleme (Ray-Tracing + Schroeder T30)** yöntemleriyle oda akustiğini simüle eden ve **Genetik Algoritma (GA)** ile en uygun akustik panel yerleşimini optimize eden tam yığın (Full-Stack) web uygulaması.

## Proje Mimarisi

```text
Akustik Yankılanma/
├── backend/
│   ├── core/
│   │   ├── materials.py       # 12 yapı malzemesi, 6 oktav bandı alpha katsayıları & mekan hedefleri
│   │   ├── analytical.py      # ISO 9613-1 hava yutumu, Sabine & Eyring RT60, Schroeder frekansı, oda modları
│   │   ├── raytracer.py       # Fibonacci küresi ışın üretimi, 3B vektörize ışın izleme, Schroeder EDC & T30
│   │   └── optimizer.py       # 6 bant RT60 hatası + panel alan/maliyet minimizasyonu yapan Genetik Algoritma
│   ├── validation/
│   │   ├── run_validation.py  # ISO 354, DIN 18041 ve ISO 3382 referans odaları doğrulama betiği
│   │   ├── validation_results.csv
│   │   └── validation_summary.csv
│   ├── main.py                # CORS aktif FastAPI sunucusu (/materials, /simulate, /optimize)
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── RoomBuilder3D.jsx       # Three.js / R3F interaktif 3B oda, malzeme dokuları & panel yerleşimi
    │   │   ├── RayVisualizer.jsx       # Enerji sönümlemeli 40 ışın × 5 yansıma 3B çizimi
    │   │   ├── FrequencyChart.jsx      # Sabine/Eyring/Ray-Tracing RT60 ve Schroeder EDC grafikleri
    │   │   └── OptimizationPanel.jsx   # Genetik Algoritma kontrol, iyileşme kartları ve yakınsama grafiği
    │   ├── api.js
    │   └── App.jsx
    └── package.json
```

## Kurulum ve Çalıştırma

### 1. Backend (Python / FastAPI)
```bash
cd backend
python -m venv .venv
# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

### 2. Bağımsız Akustik Doğrulama Betiği
```bash
cd backend
python validation/run_validation.py
```

### 3. Frontend (React / Vite / Three.js)
```bash
cd frontend
npm install
npm run dev
```

Tarayıcıda `http://localhost:5173` adresini açarak uygulamayı kullanabilirsiniz.
