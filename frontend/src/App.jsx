import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Radio,
  Sliders,
  Play,
  Volume2,
  Mic,
  AlertTriangle,
  Layers,
  Gauge,
  Thermometer,
  RefreshCw,
} from 'lucide-react';
import { fetchMaterials, runOptimization, runSimulation } from './api.js';
import RoomBuilder3D from './components/RoomBuilder3D.jsx';
import FrequencyChart from './components/FrequencyChart.jsx';
import OptimizationPanel from './components/OptimizationPanel.jsx';

const SURFACE_META = [
  { key: 'north', label: 'Kuzey Duvarı (-Z)' },
  { key: 'south', label: 'Güney Duvarı (+Z)' },
  { key: 'east', label: 'Doğu Duvarı (+X)' },
  { key: 'west', label: 'Batı Duvarı (-X)' },
  { key: 'ceiling', label: 'Tavan (+Y)' },
  { key: 'floor', label: 'Zemin (0)' },
];

const QUICK_PRESETS = [
  {
    id: 'beton_oda',
    label: 'Boş Beton Oda',
    dims: { width: 8.0, length: 10.0, height: 3.6 },
    surfaces: {
      north: 'brut_beton',
      south: 'brut_beton',
      east: 'cift_cam',
      west: 'brut_beton',
      ceiling: 'brut_beton',
      floor: 'brut_beton',
    },
    roomType: 'sinif',
  },
  {
    id: 'standart_sinif',
    label: 'Standart Sınıf',
    dims: { width: 8.0, length: 7.0, height: 3.2 },
    surfaces: {
      north: 'sivali_tugla',
      south: 'sivali_tugla',
      east: 'cift_cam',
      west: 'sivali_tugla',
      ceiling: 'brut_beton',
      floor: 'masif_ahsap_parke',
    },
    roomType: 'sinif',
  },
  {
    id: 'konferans',
    label: 'Konferans Salonu',
    dims: { width: 14.0, length: 18.0, height: 5.5 },
    surfaces: {
      north: 'sivali_tugla',
      south: 'sivali_tugla',
      east: 'perde',
      west: 'sivali_tugla',
      ceiling: 'brut_beton',
      floor: 'kumas_kapli_koltuk',
    },
    roomType: 'konferans_salonu',
  },
  {
    id: 'studyo',
    label: 'Kayıt Stüdyosu',
    dims: { width: 5.0, length: 6.0, height: 3.0 },
    surfaces: {
      north: 'akustik_melamin_sunger',
      south: 'ahsap_akustik_panel',
      east: 'delikli_alcipan',
      west: 'delikli_alcipan',
      ceiling: 'tasyunu_tavan_paneli',
      floor: 'hali',
    },
    roomType: 'kayit_studyosu',
  },
];

export default function App() {
  // Malzeme ve referans kataloğu
  const [materials, setMaterials] = useState([]);
  const [materialsMap, setMaterialsMap] = useState({});
  const [roomTargets, setRoomTargets] = useState([]);

  // Oda geometrisi ve yüzeyler
  const [width, setWidth] = useState(8.0);
  const [length, setLength] = useState(10.0);
  const [height, setHeight] = useState(3.5);
  const [surfaces, setSurfaces] = useState({
    north: 'sivali_tugla',
    south: 'sivali_tugla',
    east: 'cift_cam',
    west: 'sivali_tugla',
    ceiling: 'brut_beton',
    floor: 'masif_ahsap_parke',
  });

  // Ses kaynağı (kırmızı) ve alıcı/mikrofon (mavi) koordinatları [x, y, z]
  const [sourcePos, setSourcePos] = useState([2.0, 2.5, 1.5]);
  const [receiverPos, setReceiverPos] = useState([6.0, 7.5, 1.2]);

  // Simülasyon parametreleri
  const [nRays, setNRays] = useState(1500);
  const [tempC, setTempC] = useState(20);
  const [relHumidity, setRelHumidity] = useState(50);
  const [showRays, setShowRays] = useState(true);

  // API durumları
  const [simResult, setSimResult] = useState(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [backendStatus, setBackendStatus] = useState('connecting'); // connecting | online | error
  const [errorMsg, setErrorMsg] = useState('');

  // Optimizasyon durumları
  const [selectedRoomType, setSelectedRoomType] = useState('sinif');
  const [customTargetRt60, setCustomTargetRt60] = useState('');
  const [optimizationResult, setOptimizationResult] = useState(null);
  const [showOptimizedPanels, setShowOptimizedPanels] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);

  const debounceRef = useRef(null);

  // Oda boyutları küçüldüğünde kaynak/alıcı koordinatlarını güvenli sınırda tut
  useEffect(() => {
    setSourcePos(([x, y, z]) => [
      Math.min(Math.max(0.3, x), Math.max(0.4, width - 0.3)),
      Math.min(Math.max(0.3, y), Math.max(0.4, length - 0.3)),
      Math.min(Math.max(0.3, z), Math.max(0.4, height - 0.3)),
    ]);
    setReceiverPos(([x, y, z]) => [
      Math.min(Math.max(0.3, x), Math.max(0.4, width - 0.3)),
      Math.min(Math.max(0.3, y), Math.max(0.4, length - 0.3)),
      Math.min(Math.max(0.3, z), Math.max(0.4, height - 0.3)),
    ]);
  }, [width, length, height]);

  // Başlangıçta malzeme kataloğunu çek
  useEffect(() => {
    let active = true;
    fetchMaterials()
      .then((data) => {
        if (!active) return;
        setMaterials(data.materials || []);
        setMaterialsMap(data.materials_map || {});
        setRoomTargets(data.room_targets || []);
        setBackendStatus('online');
      })
      .catch((err) => {
        if (!active) return;
        setBackendStatus('error');
        setErrorMsg(
          `Backend sunucusuna bağlanılamadı (http://127.0.0.1:8000). Lütfen FastAPI sunucusunu başlatın. (${err.message})`
        );
      });
    return () => {
      active = false;
    };
  }, []);

  // Simülasyonu çalıştır
  const executeSimulation = useCallback(async () => {
    setIsSimulating(true);
    setErrorMsg('');
    try {
      const data = await runSimulation({
        width,
        length,
        height,
        surfaces,
        source_pos: sourcePos,
        receiver_pos: receiverPos,
        n_rays: nRays,
        temp_c: tempC,
        rel_humidity: relHumidity,
      });
      setSimResult(data);
      setBackendStatus('online');
    } catch (err) {
      setBackendStatus('error');
      setErrorMsg(`Simülasyon hatası: ${err.message}`);
    } finally {
      setIsSimulating(false);
    }
  }, [width, length, height, surfaces, sourcePos, receiverPos, nRays, tempC, relHumidity]);

  // Parametreler değiştikçe kısa gecikmeli (debounced) canlı simülasyon
  useEffect(() => {
    if (backendStatus === 'error' && materials.length === 0) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      executeSimulation();
    }, 260);
    return () => clearTimeout(debounceRef.current);
  }, [executeSimulation, backendStatus, materials.length]);

  // Genetik Algoritma Optimizasyonu
  const handleOptimize = async () => {
    setIsOptimizing(true);
    setErrorMsg('');
    try {
      const customVal = parseFloat(customTargetRt60);
      const data = await runOptimization({
        width,
        length,
        height,
        surfaces,
        room_type: selectedRoomType,
        custom_target_rt60: !Number.isNaN(customVal) && customVal >= 0.2 ? customVal : null,
        source_pos: sourcePos,
        receiver_pos: receiverPos,
        temp_c: tempC,
        rel_humidity: relHumidity,
      });
      setOptimizationResult(data);
      setShowOptimizedPanels(true);
    } catch (err) {
      setErrorMsg(`Optimizasyon hatası: ${err.message}`);
    } finally {
      setIsOptimizing(false);
    }
  };

  const applyQuickPreset = (preset) => {
    setWidth(preset.dims.width);
    setLength(preset.dims.length);
    setHeight(preset.dims.height);
    setSurfaces(preset.surfaces);
    setSelectedRoomType(preset.roomType);
    setSourcePos([
      Number((preset.dims.width * 0.25).toFixed(1)),
      Number((preset.dims.length * 0.25).toFixed(1)),
      1.5,
    ]);
    setReceiverPos([
      Number((preset.dims.width * 0.72).toFixed(1)),
      Number((preset.dims.length * 0.72).toFixed(1)),
      1.2,
    ]);
    setOptimizationResult(null);
    setShowOptimizedPanels(false);
  };

  const activeTargetInfo = useMemo(() => {
    const preset = roomTargets.find((r) => r.id === selectedRoomType);
    const customVal = parseFloat(customTargetRt60);
    if (!Number.isNaN(customVal) && customVal >= 0.2) {
      return {
        target_rt60: customVal,
        min_rt60: Math.max(0.15, customVal - 0.1),
        max_rt60: customVal + 0.1,
      };
    }
    return preset || { target_rt60: 0.6, min_rt60: 0.5, max_rt60: 0.7 };
  }, [roomTargets, selectedRoomType, customTargetRt60]);

  const analytical = simResult?.analytical;
  const raytracing = simResult?.raytracing;

  return (
    <div className="min-h-screen bg-[#060b16] text-slate-100">
      {/* Üst Mühendislik Başlık Çubuğu */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 px-4 py-2.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-indigo-600 shadow-lg shadow-cyan-500/20">
              <Radio className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold tracking-tight text-white sm:text-base">
                  AkustikLab AI — Mimari Akustik RT60 & Işın İzleme Platformu
                </h1>
                <span className="hidden rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-300 ring-1 ring-cyan-500/30 md:inline">
                  TÜBİTAK 2204-A
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Sabine • Eyring • 3B Vektörize Ray-Tracing (Schroeder T30) • Genetik Algoritma Optimizasyonu
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Hazır Oda Şablonları */}
            <div className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 p-1 lg:flex">
              {QUICK_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyQuickPreset(p)}
                  className="rounded-md px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 hover:text-cyan-300"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Sunucu Durumu */}
            <div
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] ${
                backendStatus === 'online'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : backendStatus === 'error'
                  ? 'border-red-500/40 bg-red-500/10 text-red-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  backendStatus === 'online'
                    ? 'bg-emerald-400'
                    : backendStatus === 'error'
                    ? 'bg-red-400'
                    : 'animate-pulse bg-amber-400'
                }`}
              />
              {backendStatus === 'online'
                ? 'FastAPI Aktif'
                : backendStatus === 'error'
                ? 'API Bağlantı Yok'
                : 'Bağlanıyor...'}
            </div>
          </div>
        </div>
      </header>

      {/* Hata Bildirimi */}
      {errorMsg && (
        <div className="mx-auto max-w-[1800px] px-4 pt-3">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2 text-xs text-red-200">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
              {errorMsg}
            </span>
            <button
              type="button"
              onClick={executeSimulation}
              className="flex items-center gap-1 rounded bg-red-500/20 px-2 py-1 text-[11px] font-semibold text-red-100 hover:bg-red-500/30"
            >
              <RefreshCw className="h-3 w-3" /> Yeniden Dene
            </button>
          </div>
        </div>
      )}

      {/* Ana Çalışma Alanı: Sol Kontrol Paneli + Orta/Sağ 3B Sahne ve Grafikler */}
      <main className="mx-auto grid max-w-[1800px] grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* SOL KONTROL PANELİ */}
        <aside className="space-y-4 lg:col-span-3">
          {/* 1. Oda Boyutları */}
          <section className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-4 shadow-lg">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
                <Sliders className="h-3.5 w-3.5 text-cyan-400" /> Oda Boyutları
              </h2>
              <span className="font-mono text-[11px] text-cyan-400">
                {(width * length * height).toFixed(1)} m³
              </span>
            </div>

            <div className="space-y-3">
              {[
                { label: 'Genişlik (X)', val: width, set: setWidth, min: 3, max: 30, step: 0.5 },
                { label: 'Uzunluk (Y)', val: length, set: setLength, min: 3, max: 35, step: 0.5 },
                { label: 'Yükseklik (Z)', val: height, set: setHeight, min: 2.2, max: 14, step: 0.1 },
              ].map((d) => (
                <div key={d.label}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-slate-300">{d.label}</span>
                    <span className="font-mono font-semibold text-cyan-300">{d.val.toFixed(1)} m</span>
                  </div>
                  <input
                    type="range"
                    className="eng-slider"
                    min={d.min}
                    max={d.max}
                    step={d.step}
                    value={d.val}
                    onChange={(e) => {
                      d.set(parseFloat(e.target.value));
                      setOptimizationResult(null);
                      setShowOptimizedPanels(false);
                    }}
                  />
                </div>
              ))}
            </div>
          </section>

          {/* 2. Yüzey Malzemeleri (6 Yüzey) */}
          <section className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-4 shadow-lg">
            <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
              <Layers className="h-3.5 w-3.5 text-emerald-400" /> Yüzey Malzemeleri (6 Yüzey)
            </h2>

            <div className="space-y-2.5">
              {SURFACE_META.map(({ key, label }) => {
                const matId = surfaces[key];
                const mat = materialsMap[matId];
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 font-medium text-slate-300">
                        <span
                          className="h-2.5 w-2.5 rounded-sm ring-1 ring-white/25"
                          style={{ backgroundColor: mat?.color || '#64748b' }}
                        />
                        {label}
                      </span>
                      {mat && (
                        <span className="font-mono text-[10px] text-slate-400">
                          α(1k): {mat.absorption['1000']}
                        </span>
                      )}
                    </div>
                    <select
                      value={matId}
                      onChange={(e) => {
                        setSurfaces((prev) => ({ ...prev, [key]: e.target.value }));
                        setOptimizationResult(null);
                        setShowOptimizedPanels(false);
                      }}
                      className="w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
                    >
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.category})
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. Kaynak (Kırmızı) & Alıcı/Mikrofon (Mavi) Konumu */}
          <section className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-4 shadow-lg">
            <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
              <Volume2 className="h-3.5 w-3.5 text-red-400" /> Kaynak & Alıcı Konumu
            </h2>

            {/* Kaynak */}
            <div className="mb-3 rounded-lg border border-red-500/20 bg-red-950/15 p-2.5">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-red-300">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-red-500" /> Ses Kaynağı (S)
                </span>
                <span className="font-mono text-[10px]">
                  ({sourcePos[0].toFixed(1)}, {sourcePos[1].toFixed(1)}, {sourcePos[2].toFixed(1)})
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {['X', 'Y', 'Z'].map((axis, idx) => {
                  const maxVal = idx === 0 ? width - 0.3 : idx === 1 ? length - 0.3 : height - 0.3;
                  return (
                    <div key={`src-${axis}`}>
                      <div className="flex justify-between font-mono text-[10px] text-slate-400">
                        <span>{axis}</span>
                        <span>{sourcePos[idx].toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        className="eng-slider eng-slider-red"
                        min={0.3}
                        max={Math.max(0.5, maxVal)}
                        step={0.1}
                        value={sourcePos[idx]}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          setSourcePos((prev) => prev.map((p, i) => (i === idx ? v : p)));
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Alıcı */}
            <div className="rounded-lg border border-blue-500/20 bg-blue-950/15 p-2.5">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-blue-300">
                <span className="flex items-center gap-1.5">
                  <Mic className="h-3 w-3 text-blue-400" /> Dinleyici / Mikrofon (R)
                </span>
                <span className="font-mono text-[10px]">
                  ({receiverPos[0].toFixed(1)}, {receiverPos[1].toFixed(1)}, {receiverPos[2].toFixed(1)})
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {['X', 'Y', 'Z'].map((axis, idx) => {
                  const maxVal = idx === 0 ? width - 0.3 : idx === 1 ? length - 0.3 : height - 0.3;
                  return (
                    <div key={`rec-${axis}`}>
                      <div className="flex justify-between font-mono text-[10px] text-slate-400">
                        <span>{axis}</span>
                        <span>{receiverPos[idx].toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        className="eng-slider eng-slider-blue"
                        min={0.3}
                        max={Math.max(0.5, maxVal)}
                        step={0.1}
                        value={receiverPos[idx]}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          setReceiverPos((prev) => prev.map((p, i) => (i === idx ? v : p)));
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 4. Işın İzleme & Ortam Koşulları */}
          <section className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-4 shadow-lg">
            <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
              <Thermometer className="h-3.5 w-3.5 text-amber-400" /> Simülasyon & Ortam
            </h2>

            <div className="space-y-3">
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-300">Fibonacci Işın Sayısı (N)</span>
                  <span className="font-mono font-semibold text-cyan-300">{nRays}</span>
                </div>
                <input
                  type="range"
                  className="eng-slider"
                  min={500}
                  max={3500}
                  step={250}
                  value={nRays}
                  onChange={(e) => setNRays(parseInt(e.target.value, 10))}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-1 flex justify-between text-[11px]">
                    <span className="text-slate-400">Sıcaklık</span>
                    <span className="font-mono text-amber-300">{tempC} °C</span>
                  </div>
                  <input
                    type="range"
                    className="eng-slider"
                    min={10}
                    max={35}
                    step={1}
                    value={tempC}
                    onChange={(e) => setTempC(parseInt(e.target.value, 10))}
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[11px]">
                    <span className="text-slate-400">Bağıl Nem</span>
                    <span className="font-mono text-sky-300">%{relHumidity}</span>
                  </div>
                  <input
                    type="range"
                    className="eng-slider"
                    min={20}
                    max={85}
                    step={5}
                    value={relHumidity}
                    onChange={(e) => setRelHumidity(parseInt(e.target.value, 10))}
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={isSimulating}
                onClick={executeSimulation}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-cyan-500 disabled:opacity-60"
              >
                <Play className="h-3.5 w-3.5" />
                {isSimulating ? 'Hesaplanıyor...' : 'Simülasyonu Yeniden Çalıştır'}
              </button>
            </div>
          </section>
        </aside>

        {/* ORTA & SAĞ/ALT SAHNE VE ANALİZ BÖLÜMÜ */}
        <section className="space-y-4 lg:col-span-9">
          {/* KPI Özet Şeridi (1000 Hz RT60 ve Oda Modları) */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Sabine RT60 (1 kHz)</span>
                <Gauge className="h-3.5 w-3.5 text-amber-400" />
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-amber-400">
                {analytical ? `${analytical.sabine['1000'].toFixed(3)} s` : '—'}
              </div>
              <div className="font-mono text-[10px] text-slate-500">
                Ort. α = {analytical ? analytical.mean_alpha['1000'] : '—'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Eyring RT60 (1 kHz)</span>
                <Gauge className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-400">
                {analytical ? `${analytical.eyring['1000'].toFixed(3)} s` : '—'}
              </div>
              <div className="font-mono text-[10px] text-slate-500">
                Hava Yutumu: ISO 9613-1
              </div>
            </div>

            <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-3">
              <div className="flex items-center justify-between text-[11px] text-cyan-200/80">
                <span>3B Ray-Tracing (1 kHz)</span>
                <Radio className="h-3.5 w-3.5 text-cyan-400" />
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-cyan-300">
                {raytracing ? `${raytracing.rt60['1000'].toFixed(3)} s` : '—'}
              </div>
              <div className="font-mono text-[10px] text-cyan-200/60">
                {raytracing
                  ? `${raytracing.stats.total_receiver_hits.toLocaleString('tr-TR')} alıcı kesişimi`
                  : 'Bekleniyor...'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-3">
              <div className="text-[11px] text-slate-400">İlk Eksenel Oda Modları</div>
              <div className="mt-1.5 space-y-0.5 font-mono text-[11px] text-slate-200">
                {analytical ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-500">f(1,0,0) X:</span>
                      <span className="text-indigo-300">{analytical.axial_modes_hz.f_100_width} Hz</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">f(0,1,0) Y:</span>
                      <span className="text-indigo-300">{analytical.axial_modes_hz.f_010_length} Hz</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">f(0,0,1) Z:</span>
                      <span className="text-indigo-300">{analytical.axial_modes_hz.f_001_height} Hz</span>
                    </div>
                  </>
                ) : (
                  '—'
                )}
              </div>
            </div>
          </div>

          {/* İnteraktif 3B Oda Sahnesi */}
          <RoomBuilder3D
            width={width}
            length={length}
            height={height}
            surfaces={surfaces}
            materialsMap={materialsMap}
            sourcePos={sourcePos}
            receiverPos={receiverPos}
            rayPaths={raytracing?.ray_paths || []}
            showRays={showRays}
            onToggleRays={() => setShowRays((v) => !v)}
            optimizationResult={optimizationResult}
            showOptimizedPanels={showOptimizedPanels}
            onToggleOptimizedPanels={() => setShowOptimizedPanels((v) => !v)}
            analytical={analytical}
          />

          {/* Analiz Grafikleri (RT60 + Schroeder EDC) */}
          <FrequencyChart
            analytical={analytical}
            raytracing={raytracing}
            targetInfo={activeTargetInfo}
            optimizationResult={optimizationResult}
            showOptimizedCurve={showOptimizedPanels}
          />

          {/* Yapay Zeka Optimizasyon Paneli */}
          <OptimizationPanel
            roomTargets={roomTargets}
            selectedRoomType={selectedRoomType}
            onSelectRoomType={setSelectedRoomType}
            customTargetRt60={customTargetRt60}
            onChangeCustomTarget={setCustomTargetRt60}
            onRunOptimize={handleOptimize}
            isOptimizing={isOptimizing}
            optimizationResult={optimizationResult}
            showOptimizedPanels={showOptimizedPanels}
            onToggleOptimizedPanels={() => setShowOptimizedPanels((v) => !v)}
            onClearOptimization={() => {
              setOptimizationResult(null);
              setShowOptimizedPanels(false);
            }}
          />
        </section>
      </main>
    </div>
  );
}
