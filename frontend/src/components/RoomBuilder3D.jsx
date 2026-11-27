import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Grid, Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { Eye, EyeOff, Layers, Sparkles, Box } from 'lucide-react';
import RayVisualizer from './RayVisualizer.jsx';

/**
 * Seçilen mimari malzeme için bellekte prosedürel doku (CanvasTexture) üretir.
 * Böylece harici dosya gerektirmeden her malzeme değişimi 3B sahnede anında hissedilir.
 */
function createMaterialTexture(materialId, baseColor = '#64748b') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  if (materialId === 'brut_beton') {
    // Kalıp derzleri ve ince beton tanecikleri
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 650; i++) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(15,23,42,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 126, 126);
    ctx.strokeRect(129, 1, 126, 126);
    ctx.strokeRect(1, 129, 126, 126);
    ctx.strokeRect(129, 129, 126, 126);
  } else if (materialId === 'sivali_tugla') {
    // Hafif tuğla / sıva dokusu
    ctx.strokeStyle = 'rgba(15,23,42,0.18)';
    ctx.lineWidth = 1.5;
    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
      const offset = (row % 2) * 32;
      for (let col = 0; col < 5; col++) {
        ctx.beginPath();
        ctx.moveTo(col * 64 + offset, y);
        ctx.lineTo(col * 64 + offset, y + 32);
        ctx.stroke();
      }
    }
  } else if (materialId === 'cift_cam') {
    // Çapraz cam yansıma çizgileri ve doğrama
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, 'rgba(224,242,254,0.38)');
    grad.addColorStop(0.5, 'rgba(56,189,248,0.15)');
    grad.addColorStop(1, 'rgba(224,242,254,0.32)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(148,163,184,0.65)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 250, 250);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.stroke();
  } else if (materialId === 'masif_ahsap_parke' || materialId === 'ahsap_akustik_panel') {
    // Ahşap parke / çıta çizgileri
    const step = materialId === 'ahsap_akustik_panel' ? 16 : 32;
    for (let x = 0; x < 256; x += step) {
      ctx.fillStyle = x % (step * 2) === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(x, 0, step - 2, 256);
      ctx.fillStyle = 'rgba(15,23,42,0.45)';
      ctx.fillRect(x + step - 2, 0, 2, 256);
    }
  } else if (materialId === 'delikli_alcipan') {
    // Perfore akustik delikler
    ctx.fillStyle = 'rgba(15,23,42,0.55)';
    for (let y = 12; y < 256; y += 20) {
      for (let x = 12; x < 256; x += 20) {
        ctx.beginPath();
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (materialId === 'akustik_melamin_sunger') {
    // Piramit akustik sünger deseni
    const cell = 32;
    for (let y = 0; y < 256; y += cell) {
      for (let x = 0; x < 256; x += cell) {
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + cell, y);
        ctx.lineTo(x + cell / 2, y + cell / 2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.moveTo(x, y + cell);
        ctx.lineTo(x + cell, y + cell);
        ctx.lineTo(x + cell / 2, y + cell / 2);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (materialId === 'tasyunu_tavan_paneli') {
    // 60x60 asma tavan karoları
    ctx.strokeStyle = 'rgba(15,23,42,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 124);
    ctx.strokeRect(130, 2, 124, 124);
    ctx.strokeRect(2, 130, 124, 124);
    ctx.strokeRect(130, 130, 124, 124);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 400; i++) {
      ctx.fillRect((i * 59) % 256, (i * 97) % 256, 2, 2);
    }
  } else if (materialId === 'perde') {
    // Dikey perde pileleri
    for (let x = 0; x < 256; x += 24) {
      const grad = ctx.createLinearGradient(x, 0, x + 24, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0.28)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.12)');
      grad.addColorStop(1, 'rgba(0,0,0,0.28)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 24, 256);
    }
  } else if (materialId === 'hali' || materialId === 'kumas_kapli_koltuk') {
    // Kumaş / halı örgü dokusu
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 0; y < 256; y += 8) {
      for (let x = (y % 16 === 0 ? 0 : 4); x < 256; x += 8) {
        ctx.fillRect(x, y, 4, 4);
      }
    }
    if (materialId === 'kumas_kapli_koltuk') {
      ctx.strokeStyle = 'rgba(15,23,42,0.45)';
      ctx.lineWidth = 3;
      for (let y = 32; y < 256; y += 48) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Ses kaynağı (Kırmızı Küre) + nabız atan akustik dalga halkası
 */
function SourceMarker({ position }) {
  const ringRef = useRef();
  useFrame(({ clock }) => {
    if (!ringRef.current) return;
    const t = (clock.getElapsedTime() * 1.1) % 1;
    const scale = 0.5 + t * 1.8;
    ringRef.current.scale.set(scale, scale, scale);
    ringRef.current.material.opacity = (1 - t) * 0.65;
  });

  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[0.22, 24, 24]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive="#ef4444"
          emissiveIntensity={0.85}
          roughness={0.2}
        />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.26, 0.31, 32]} />
        <meshBasicMaterial color="#f87171" transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>
      <Html position={[0, 0.42, 0]} center distanceFactor={14}>
        <div className="pointer-events-none whitespace-nowrap rounded bg-red-950/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-200 ring-1 ring-red-500/50">
          Kaynak (S)
        </div>
      </Html>
    </group>
  );
}

/**
 * Dinleyici / Mikrofon (Mavi Küre) + r = 0.5m alıcı tespit küresi kafesi
 */
function ReceiverMarker({ position, receiverRadius = 0.5 }) {
  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[0.20, 24, 24]} />
        <meshStandardMaterial
          color="#3b82f6"
          emissive="#2563eb"
          emissiveIntensity={0.85}
          roughness={0.2}
        />
      </mesh>
      <mesh>
        <sphereGeometry args={[receiverRadius, 18, 18]} />
        <meshBasicMaterial color="#60a5fa" wireframe transparent opacity={0.22} />
      </mesh>
      <Html position={[0, 0.55, 0]} center distanceFactor={14}>
        <div className="pointer-events-none whitespace-nowrap rounded bg-blue-950/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-200 ring-1 ring-blue-500/50">
          Alıcı (R)
        </div>
      </Html>
    </group>
  );
}

/**
 * Genetik Algoritma sonucu önerilen akustik panelleri ilgili duvar ve tavan yüzeylerine 3B yerleştirir.
 */
function OptimizedPanels3D({ width, length, height, panelCoverages, panelInfo, visible }) {
  const panelTexture = useMemo(() => {
    if (!panelInfo) return null;
    return createMaterialTexture(panelInfo.id, panelInfo.color || '#10b981');
  }, [panelInfo]);

  if (!visible || !panelCoverages || !panelInfo) return null;

  const thickness = 0.06;
  const inset = 0.035;

  const surfaceConfigs = [
    {
      key: 'north',
      w: width,
      h: height,
      pos: [0, height / 2, -length / 2 + inset],
      rot: [0, 0, 0],
    },
    {
      key: 'south',
      w: width,
      h: height,
      pos: [0, height / 2, length / 2 - inset],
      rot: [0, Math.PI, 0],
    },
    {
      key: 'west',
      w: length,
      h: height,
      pos: [-width / 2 + inset, height / 2, 0],
      rot: [0, Math.PI / 2, 0],
    },
    {
      key: 'east',
      w: length,
      h: height,
      pos: [width / 2 - inset, height / 2, 0],
      rot: [0, -Math.PI / 2, 0],
    },
    {
      key: 'ceiling',
      w: width,
      h: length,
      pos: [0, height - inset, 0],
      rot: [Math.PI / 2, 0, 0],
    },
  ];

  return (
    <group name="optimized-acoustic-panels">
      {surfaceConfigs.map(({ key, w, h, pos, rot }) => {
        const cov = panelCoverages[key] || 0;
        if (cov < 0.03) return null;

        // Alan oranı = cov olacak şekilde düzenli panel ızgarası (ör. 3x2 veya 2x2)
        const scaleFactor = Math.sqrt(Math.min(cov, 0.88));
        const totalPW = w * scaleFactor;
        const totalPH = h * scaleFactor;

        const cols = totalPW > 5 ? 3 : 2;
        const rows = totalPH > 3.2 ? 2 : 1;
        const gap = 0.14;
        const tileW = Math.max(0.3, (totalPW - gap * (cols - 1)) / cols);
        const tileH = Math.max(0.3, (totalPH - gap * (rows - 1)) / rows);

        const tiles = [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const ox = (c - (cols - 1) / 2) * (tileW + gap);
            const oy = (r - (rows - 1) / 2) * (tileH + gap);
            tiles.push({ ox, oy, id: `${key}-${r}-${c}` });
          }
        }

        return (
          <group key={key} position={pos} rotation={rot}>
            {tiles.map((tile) => (
              <mesh key={tile.id} position={[tile.ox, tile.oy, thickness / 2]}>
                <boxGeometry args={[tileW, tileH, thickness]} />
                <meshStandardMaterial
                  map={panelTexture}
                  color={panelInfo.color}
                  roughness={0.75}
                  emissive={panelInfo.color}
                  emissiveIntensity={0.14}
                />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

/**
 * Oda 6 Yüzeyi + Kenar Çerçevesi
 */
function RoomBox({ width, length, height, surfaces, materialsMap, cutawayMode }) {
  const surfaceDefs = [
    { key: 'floor', size: [width, length], pos: [0, 0, 0], rot: [-Math.PI / 2, 0, 0], isFloor: true },
    { key: 'ceiling', size: [width, length], pos: [0, height, 0], rot: [Math.PI / 2, 0, 0] },
    { key: 'north', size: [width, height], pos: [0, height / 2, -length / 2], rot: [0, 0, 0] },
    { key: 'south', size: [width, height], pos: [0, height / 2, length / 2], rot: [0, Math.PI, 0] },
    { key: 'west', size: [length, height], pos: [-width / 2, height / 2, 0], rot: [0, Math.PI / 2, 0] },
    { key: 'east', size: [length, height], pos: [width / 2, height / 2, 0], rot: [0, -Math.PI / 2, 0] },
  ];

  // Her seçili malzeme için önbellekli prosedürel doku oluştur
  const textures = useMemo(() => {
    const map = {};
    Object.entries(surfaces).forEach(([surfKey, matId]) => {
      const mat = materialsMap?.[matId];
      map[surfKey] = createMaterialTexture(matId, mat?.color || '#64748b');
    });
    return map;
  }, [surfaces, materialsMap]);

  // Oda dış çerçeve çizgileri (12 kenar)
  const hw = width / 2;
  const hl = length / 2;
  const edgeSegments = [
    [[-hw, 0, -hl], [hw, 0, -hl]],
    [[hw, 0, -hl], [hw, 0, hl]],
    [[hw, 0, hl], [-hw, 0, hl]],
    [[-hw, 0, hl], [-hw, 0, -hl]],
    [[-hw, height, -hl], [hw, height, -hl]],
    [[hw, height, -hl], [hw, height, hl]],
    [[hw, height, hl], [-hw, height, hl]],
    [[-hw, height, hl], [-hw, height, -hl]],
    [[-hw, 0, -hl], [-hw, height, -hl]],
    [[hw, 0, -hl], [hw, height, -hl]],
    [[hw, 0, hl], [hw, height, hl]],
    [[-hw, 0, hl], [-hw, height, hl]],
  ];

  return (
    <group name="room-shell">
      {surfaceDefs.map((s) => {
        const matId = surfaces[s.key];
        const matInfo = materialsMap?.[matId] || { color: '#64748b', roughness: 0.75, metalness: 0.05 };
        const isGlass = matId === 'cift_cam';

        return (
          <mesh key={s.key} position={s.pos} rotation={s.rot} receiveShadow>
            <planeGeometry args={s.size} />
            <meshStandardMaterial
              map={textures[s.key]}
              color={matInfo.color}
              roughness={matInfo.roughness ?? 0.75}
              metalness={matInfo.metalness ?? 0.05}
              side={cutawayMode && !s.isFloor ? THREE.FrontSide : THREE.DoubleSide}
              transparent={!cutawayMode || isGlass}
              opacity={isGlass ? 0.45 : cutawayMode ? 0.94 : s.isFloor ? 0.92 : 0.34}
              depthWrite={s.isFloor || (cutawayMode && !isGlass)}
            />
          </mesh>
        );
      })}

      {/* 12 kenar mühendislik kafes çizgileri */}
      {edgeSegments.map((pts, idx) => (
        <Line
          key={idx}
          points={pts}
          color="#38bdf8"
          lineWidth={1.25}
          transparent
          opacity={0.55}
        />
      ))}

      {/* Yön işaretçileri (Kuzey / Güney / Doğu / Batı) */}
      <Html position={[0, 0.12, -hl - 0.55]} center distanceFactor={16}>
        <span className="pointer-events-none font-mono text-[10px] font-bold tracking-wider text-cyan-400/80">
          KUZEY (-Z)
        </span>
      </Html>
      <Html position={[0, 0.12, hl + 0.55]} center distanceFactor={16}>
        <span className="pointer-events-none font-mono text-[10px] font-bold tracking-wider text-slate-400/80">
          GÜNEY (+Z)
        </span>
      </Html>
      <Html position={[hw + 0.65, 0.12, 0]} center distanceFactor={16}>
        <span className="pointer-events-none font-mono text-[10px] font-bold tracking-wider text-slate-400/80">
          DOĞU (+X)
        </span>
      </Html>
      <Html position={[-hw - 0.65, 0.12, 0]} center distanceFactor={16}>
        <span className="pointer-events-none font-mono text-[10px] font-bold tracking-wider text-slate-400/80">
          BATI (-X)
        </span>
      </Html>
    </group>
  );
}

export default function RoomBuilder3D({
  width,
  length,
  height,
  surfaces,
  materialsMap,
  sourcePos,
  receiverPos,
  rayPaths,
  showRays,
  onToggleRays,
  optimizationResult,
  showOptimizedPanels,
  onToggleOptimizedPanels,
  analytical,
}) {
  const [cutawayMode, setCutawayMode] = useState(true);

  const srcThree = [sourcePos[0] - width / 2, sourcePos[2], length / 2 - sourcePos[1]];
  const recThree = [receiverPos[0] - width / 2, receiverPos[2], length / 2 - receiverPos[1]];

  const camDist = Math.max(width, length, height) * 1.45;

  return (
    <div className="relative h-[470px] w-full overflow-hidden rounded-xl border border-slate-800/90 bg-[#070d1a] shadow-2xl">
      {/* Üst HUD Kontrol Şeridi */}
      <div className="pointer-events-none absolute left-3 right-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-slate-700/70 bg-slate-900/85 px-3 py-1.5 backdrop-blur-md">
          <Box className="h-4 w-4 text-cyan-400" />
          <span className="text-xs font-semibold tracking-wide text-slate-200">
            3B Akustik Oda Sahnesi
          </span>
          <span className="font-mono text-[11px] text-cyan-400">
            {width.toFixed(1)}×{length.toFixed(1)}×{height.toFixed(1)} m
          </span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleRays}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              showRays
                ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 bg-slate-900/80 text-slate-400 hover:text-slate-200'
            }`}
          >
            {showRays ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            Işınları Göster
          </button>

          <button
            type="button"
            onClick={() => setCutawayMode((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              cutawayMode
                ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                : 'border-slate-700 bg-slate-900/80 text-slate-400 hover:text-slate-200'
            }`}
            title="Ön duvarları otomatik gizleyerek oda içini net gösterir"
          >
            <Layers className="h-3.5 w-3.5" />
            {cutawayMode ? 'Akıllı Kesit' : 'Yarı Saydam'}
          </button>

          {optimizationResult && (
            <button
              type="button"
              onClick={onToggleOptimizedPanels}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                showOptimizedPanels
                  ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-700 bg-slate-900/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Panelleri ({optimizationResult.total_panel_area_m2} m²)
            </button>
          )}
        </div>
      </div>

      {/* Alt Fizik Telemetri HUD */}
      {analytical && (
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-800/90 bg-slate-950/80 px-3 py-1.5 font-mono text-[11px] text-slate-300 backdrop-blur-md">
            <span>
              Hacim: <strong className="text-cyan-300">{analytical.volume_m3} m³</strong>
            </span>
            <span className="text-slate-600">|</span>
            <span>
              Yüzey: <strong className="text-cyan-300">{analytical.total_surface_area_m2} m²</strong>
            </span>
            <span className="text-slate-600">|</span>
            <span>
              Ort. Serbest Yol: <strong className="text-emerald-300">{analytical.mean_free_path_m} m</strong>
            </span>
            <span className="text-slate-600">|</span>
            <span>
              Schroeder f_s: <strong className="text-amber-300">{analytical.schroeder_frequency_hz} Hz</strong>
            </span>
          </div>

          <div className="hidden items-center gap-3 rounded-lg border border-slate-800/90 bg-slate-950/80 px-2.5 py-1 text-[10px] text-slate-400 backdrop-blur-md sm:flex">
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-red-500" /> Kaynak
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-blue-500" /> Alıcı (r=0.5m)
            </span>
            <span className="text-slate-500">• Döndürmek için sürükle / Yakınlaştır</span>
          </div>
        </div>
      )}

      {/* Three.js Canvas */}
      <Canvas
        camera={{ position: [camDist * 0.72, camDist * 0.62, camDist * 0.85], fov: 44, near: 0.1, far: 300 }}
        dpr={[1, 2]}
      >
        <color attach="background" args={['#070d1a']} />
        <ambientLight intensity={0.75} />
        <directionalLight position={[12, 20, 14]} intensity={1.15} />
        <directionalLight position={[-10, 12, -10]} intensity={0.45} color="#93c5fd" />
        <pointLight position={[0, height * 0.8, 0]} intensity={0.55} color="#e0f2fe" />

        <Grid
          position={[0, -0.02, 0]}
          args={[60, 60]}
          cellSize={1}
          cellThickness={0.5}
          cellColor="#1e293b"
          sectionSize={5}
          sectionThickness={1}
          sectionColor="#334155"
          fadeDistance={42}
          fadeStrength={1.5}
        />

        <RoomBox
          width={width}
          length={length}
          height={height}
          surfaces={surfaces}
          materialsMap={materialsMap}
          cutawayMode={cutawayMode}
        />

        <OptimizedPanels3D
          width={width}
          length={length}
          height={height}
          panelCoverages={optimizationResult?.panel_coverages}
          panelInfo={optimizationResult?.recommended_panel}
          visible={showOptimizedPanels}
        />

        <SourceMarker position={srcThree} />
        <ReceiverMarker position={recThree} receiverRadius={0.5} />

        <RayVisualizer
          rayPaths={rayPaths}
          width={width}
          length={length}
          visible={showRays}
        />

        <OrbitControls
          target={[0, height * 0.45, 0]}
          enableDamping
          dampingFactor={0.07}
          minDistance={3}
          maxDistance={65}
        />
      </Canvas>
    </div>
  );
}
