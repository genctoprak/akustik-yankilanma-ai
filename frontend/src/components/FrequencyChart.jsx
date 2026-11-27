import React, { useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ReferenceArea,
} from 'recharts';
import { Activity, Waves } from 'lucide-react';

const FREQUENCIES = [125, 250, 500, 1000, 2000, 4000];

const CustomTooltip = ({ active, payload, label, unit = 's' }) => {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-950/95 p-2.5 text-xs shadow-xl backdrop-blur">
      <div className="mb-1.5 font-mono font-semibold text-slate-200">{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-slate-300">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: entry.color }}
            />
            {entry.name}
          </span>
          <span className="font-mono font-semibold text-slate-100">
            {Number(entry.value).toFixed(unit === 'dB' ? 1 : 3)} {unit}
          </span>
        </div>
      ))}
    </div>
  );
};

export default function FrequencyChart({
  analytical,
  raytracing,
  targetInfo,
  optimizationResult,
  showOptimizedCurve,
}) {
  const [selectedEdcBand, setSelectedEdcBand] = useState('1000');

  // RT60 karşılaştırma veri seti
  const rt60Data = FREQUENCIES.map((freq) => {
    const k = String(freq);
    return {
      freqLabel: `${freq} Hz`,
      sabine: analytical?.sabine?.[k] ?? null,
      eyring: analytical?.eyring?.[k] ?? null,
      raytracing: raytracing?.rt60?.[k] ?? null,
      optimized:
        showOptimizedCurve && optimizationResult?.after_raytracing?.rt60?.[k]
          ? optimizationResult.after_raytracing.rt60[k]
          : null,
    };
  });

  // Schroeder EDC veri seti (varsayılan 1000 Hz)
  const edcData =
    raytracing?.edc_curves?.[selectedEdcBand] || raytracing?.edc_1000hz || [];
  const rSquared = raytracing?.r_squared?.[selectedEdcBand];

  const targetRt = targetInfo?.target_rt60 ?? 0.6;
  const minRt = targetInfo?.min_rt60 ?? Math.max(0.15, targetRt - 0.1);
  const maxRt = targetInfo?.max_rt60 ?? targetRt + 0.1;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {/* 1. Frekans Bantlarına Göre Sabine vs. Eyring vs. Ray-Tracing */}
      <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-4 shadow-lg">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-slate-100">
              Frekansa Bağlı Yankılanma Süresi (RT60)
            </h3>
          </div>
          <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
            Hedef: {targetRt.toFixed(2)} s ({minRt.toFixed(2)}–{maxRt.toFixed(2)} s)
          </span>
        </div>

        <div className="h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rt60Data} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis
                dataKey="freqLabel"
                stroke="#94a3b8"
                tick={{ fontSize: 11, fill: '#94a3b8' }}
              />
              <YAxis
                stroke="#94a3b8"
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                unit=" s"
                domain={[0, 'auto']}
              />
              <Tooltip content={<CustomTooltip unit="s" />} />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />

              {/* Hedef RT60 referans bandı */}
              <ReferenceArea
                y1={minRt}
                y2={maxRt}
                fill="#10b981"
                fillOpacity={0.12}
                strokeOpacity={0}
              />
              <ReferenceLine
                y={targetRt}
                stroke="#10b981"
                strokeDasharray="4 4"
                strokeWidth={1.3}
                label={{
                  value: `Hedef ${targetRt}s`,
                  position: 'insideTopRight',
                  fill: '#34d399',
                  fontSize: 10,
                }}
              />

              <Line
                type="monotone"
                dataKey="sabine"
                name="Sabine"
                stroke="#f59e0b"
                strokeWidth={2}
                strokeDasharray="5 3"
                dot={{ r: 3.5, fill: '#f59e0b' }}
              />
              <Line
                type="monotone"
                dataKey="eyring"
                name="Eyring"
                stroke="#10b981"
                strokeWidth={2.2}
                dot={{ r: 3.5, fill: '#10b981' }}
              />
              <Line
                type="monotone"
                dataKey="raytracing"
                name="3B Ray-Tracing (T30)"
                stroke="#38bdf8"
                strokeWidth={2.6}
                dot={{ r: 4, fill: '#38bdf8', strokeWidth: 1, stroke: '#0f172a' }}
                activeDot={{ r: 6 }}
              />

              {showOptimizedCurve && optimizationResult && (
                <Line
                  type="monotone"
                  dataKey="optimized"
                  name="AI Optimize RT60"
                  stroke="#a78bfa"
                  strokeWidth={2.6}
                  dot={{ r: 4, fill: '#a78bfa' }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. Schroeder Enerji Sönümleme Eğrisi (EDC - dB / ms) */}
      <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-4 shadow-lg">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Waves className="h-4 w-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-slate-100">
              Schroeder Enerji Sönümleme Eğrisi (EDC)
            </h3>
          </div>

          <div className="flex items-center gap-1">
            {FREQUENCIES.map((f) => {
              const fk = String(f);
              const active = selectedEdcBand === fk;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setSelectedEdcBand(fk)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition ${
                    active
                      ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/60'
                      : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f >= 1000 ? `${f / 1000}k` : f}
                </button>
              );
            })}
          </div>
        </div>

        <div className="h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={edcData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
              <defs>
                <linearGradient id="edcGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.42} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis
                dataKey="time_ms"
                stroke="#94a3b8"
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                unit=" ms"
              />
              <YAxis
                stroke="#94a3b8"
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                domain={[-60, 0]}
                ticks={[0, -5, -15, -25, -35, -45, -60]}
                unit=" dB"
              />
              <Tooltip
                content={({ active, payload, label }) => (
                  <CustomTooltip
                    active={active}
                    payload={payload}
                    label={`${label} ms (${selectedEdcBand} Hz)`}
                    unit="dB"
                  />
                )}
              />

              {/* T30 regresyon penceresi (-5 dB .. -35 dB) */}
              <ReferenceArea y1={-35} y2={-5} fill="#f59e0b" fillOpacity={0.08} />
              <ReferenceLine
                y={-5}
                stroke="#f59e0b"
                strokeDasharray="3 3"
                label={{ value: '-5 dB', position: 'insideRight', fill: '#fbbf24', fontSize: 10 }}
              />
              <ReferenceLine
                y={-35}
                stroke="#f59e0b"
                strokeDasharray="3 3"
                label={{ value: '-35 dB (T30)', position: 'insideRight', fill: '#fbbf24', fontSize: 10 }}
              />

              <Area
                type="monotone"
                dataKey="db"
                name={`EDC (${selectedEdcBand} Hz)`}
                stroke="#38bdf8"
                strokeWidth={2.2}
                fill="url(#edcGradient)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-slate-400">
          <span>
            ISO 3382-1 T30 Regresyon Aralığı: <strong className="text-amber-300">-5 dB → -35 dB</strong>
          </span>
          {rSquared !== undefined && (
            <span>
              Doğrusallık R²: <strong className="text-emerald-300">{rSquared.toFixed(4)}</strong>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
