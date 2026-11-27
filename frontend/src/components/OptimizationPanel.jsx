import React from 'react';
import {
  Sparkles,
  Cpu,
  TrendingDown,
  Layers,
  CheckCircle2,
  Coins,
  RotateCcw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  YAxis,
  XAxis,
  Tooltip,
} from 'recharts';

const SURFACE_LABELS = {
  north: 'Kuzey Duvarı',
  south: 'Güney Duvarı',
  east: 'Doğu Duvarı',
  west: 'Batı Duvarı',
  ceiling: 'Tavan',
};

export default function OptimizationPanel({
  roomTargets = [],
  selectedRoomType,
  onSelectRoomType,
  customTargetRt60,
  onChangeCustomTarget,
  onRunOptimize,
  isOptimizing,
  optimizationResult,
  showOptimizedPanels,
  onToggleOptimizedPanels,
  onClearOptimization,
}) {
  const activePreset = roomTargets.find((r) => r.id === selectedRoomType);

  return (
    <div className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-4 shadow-lg">
      {/* Başlık ve Kontroller */}
      <div className="flex flex-col justify-between gap-3 border-b border-slate-800 pb-4 lg:flex-row lg:items-center">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 rounded-lg bg-violet-500/15 p-2 text-violet-300 ring-1 ring-violet-500/30">
            <Cpu className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Yapay Zeka Destekli Genetik Algoritma (GA) Akustik Optimizasyonu
            </h3>
            <p className="text-xs text-slate-400">
              6 oktav bandındaki RT60 hatasını ve toplam panel maliyetini eşzamanlı minimize eder.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedRoomType}
            onChange={(e) => {
              onSelectRoomType(e.target.value);
              onChangeCustomTarget('');
            }}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-100 focus:border-violet-500 focus:outline-none"
          >
            {roomTargets.map((rt) => (
              <option key={rt.id} value={rt.id}>
                {rt.name} (Hedef: {rt.target_rt60.toFixed(2)} s)
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5">
            <span className="text-[11px] text-slate-400">Özel Hedef (s):</span>
            <input
              type="number"
              min="0.20"
              max="3.00"
              step="0.05"
              placeholder={activePreset ? activePreset.target_rt60.toFixed(2) : '0.60'}
              value={customTargetRt60}
              onChange={(e) => onChangeCustomTarget(e.target.value)}
              className="w-14 bg-transparent font-mono text-xs text-cyan-300 placeholder-slate-600 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={isOptimizing}
            onClick={onRunOptimize}
            className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-900/30 transition hover:from-violet-500 hover:to-cyan-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Sparkles className={`h-3.5 w-3.5 ${isOptimizing ? 'animate-spin' : ''}`} />
            {isOptimizing ? 'GA Çalışıyor...' : 'Akustik Optimizasyonu Başlat'}
          </button>

          {optimizationResult && (
            <button
              type="button"
              onClick={onClearOptimization}
              className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-400 hover:text-slate-200"
              title="Optimizasyon katmanını temizle"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mekan Standart Bilgisi */}
      {activePreset && !optimizationResult && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs text-slate-400">
          <span>
            <strong className="text-slate-200">{activePreset.name}:</strong> {activePreset.description}
          </span>
          <span className="font-mono text-[11px] text-cyan-400">
            Standart: {activePreset.standard}
          </span>
        </div>
      )}

      {/* Optimizasyon Sonuç Kartları */}
      {optimizationResult && (
        <div className="mt-4 space-y-4">
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                {optimizationResult.recommendation_note}
              </span>
              <button
                type="button"
                onClick={onToggleOptimizedPanels}
                className="shrink-0 rounded-md border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/30"
              >
                {showOptimizedPanels ? '3B Panelleri Gizle' : '3B Odada Göster'}
              </button>
            </div>
          </div>

          {/* 4 Ana Mühendislik Kartı */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {/* Önerilen Panel */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
              <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                <span>Önerilen Panel Türü</span>
                <span
                  className="h-3 w-3 rounded-sm ring-1 ring-white/20"
                  style={{ backgroundColor: optimizationResult.recommended_panel.color }}
                />
              </div>
              <div className="text-sm font-bold text-slate-100">
                {optimizationResult.recommended_panel.name}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-400">
                1kHz α = {optimizationResult.recommended_panel.absorption['1000']} •{' '}
                {optimizationResult.recommended_panel.cost_per_m2} TL/m²
              </div>
            </div>

            {/* Kaplanacak Alan & Maliyet */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
              <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                <span>Toplam Panel Alanı</span>
                <Layers className="h-3.5 w-3.5 text-cyan-400" />
              </div>
              <div className="font-mono text-lg font-bold text-cyan-300">
                {optimizationResult.total_panel_area_m2} m²
              </div>
              <div className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-slate-400">
                <Coins className="h-3 w-3 text-amber-400" />
                Tahmini: {optimizationResult.estimated_cost_tl.toLocaleString('tr-TR')} TL
              </div>
            </div>

            {/* Öncesi vs Sonrası RT60 */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
              <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                <span>Orta Frekans RT60 (500–1kHz)</span>
                <TrendingDown className="h-3.5 w-3.5 text-violet-400" />
              </div>
              <div className="flex items-baseline gap-2 font-mono">
                <span className="text-sm text-slate-400 line-through">
                  {optimizationResult.metrics.before_mid_rt60_s} s
                </span>
                <span className="text-slate-500">→</span>
                <span className="text-lg font-bold text-violet-300">
                  {optimizationResult.metrics.after_mid_rt60_s} s
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                Hedef: {optimizationResult.target_rt60} s
              </div>
            </div>

            {/* İyileşme Yüzdesi */}
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/25 p-3">
              <div className="mb-1 text-[11px] text-emerald-300/80">
                Akustik Hata İyileşme Oranı
              </div>
              <div className="font-mono text-2xl font-extrabold text-emerald-400">
                %{optimizationResult.metrics.improvement_pct}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-emerald-200/70">
                Sapma: %{optimizationResult.metrics.before_error_pct} → %
                {optimizationResult.metrics.after_error_pct}
              </div>
            </div>
          </div>

          {/* Alt Detay: Yüzey Dağılımı + GA Yakınsama Grafiği */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 lg:col-span-2">
              <div className="mb-2.5 text-xs font-semibold text-slate-200">
                Yüzey Bazlı Optimum Panel Yerleşim Planı
              </div>
              <div className="space-y-2">
                {optimizationResult.surface_breakdown.map((item) => (
                  <div key={item.surface} className="grid grid-cols-12 items-center gap-2 text-xs">
                    <span className="col-span-3 text-slate-300">
                      {SURFACE_LABELS[item.surface] || item.surface}
                    </span>
                    <div className="col-span-6 h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, item.coverage_pct)}%`,
                          backgroundColor: optimizationResult.recommended_panel.color,
                        }}
                      />
                    </div>
                    <span className="col-span-3 text-right font-mono text-[11px] text-slate-300">
                      %{item.coverage_pct} ({item.panel_area_m2} m²)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* GA Yakınsama Eğrisi */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>GA Yakınsama (Fitness)</span>
                <span className="font-mono text-[10px] text-violet-300">
                  Loss: {optimizationResult.metrics.best_fitness_loss}
                </span>
              </div>
              <div className="h-[115px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={optimizationResult.convergence_history}>
                    <XAxis dataKey="generation" hide />
                    <YAxis domain={['auto', 'auto']} hide />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#020617',
                        borderColor: '#334155',
                        fontSize: '11px',
                      }}
                      formatter={(val) => [Number(val).toFixed(4), 'Amaç Kaybı']}
                      labelFormatter={(g) => `Nesil #${g}`}
                    />
                    <Line
                      type="monotone"
                      dataKey="best_loss"
                      stroke="#a78bfa"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
