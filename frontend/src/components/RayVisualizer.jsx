import React, { useMemo } from 'react';
import * as THREE from 'three';

/**
 * Backend (x, y, z) -> Three.js (tx, ty, tz) koordinat dönüşümü
 * x in [0, W] -> tx = x - W/2
 * y in [0, L] -> tz = L/2 - y
 * z in [0, H] -> ty = z
 */
function toThreeCoords([x, y, z], width, length) {
  return [x - width / 2, z, length / 2 - y];
}

/**
 * Enerji değerine (0..1) göre renk ve parlaklık geçişi:
 * Yüksek enerji: parlak camgöbeği / altın sarısı -> Orta: turuncu -> Düşük: soluk koyu mavi/mor
 */
function energyToRGB(energy) {
  const e = Math.max(0, Math.min(1, energy));
  const c = new THREE.Color();
  if (e > 0.65) {
    // Parlak cyan (#38bdf8) -> parlak amber/altın (#fde047)
    const t = (e - 0.65) / 0.35;
    c.setRGB(
      0.22 + 0.77 * t,
      0.74 + 0.14 * t,
      0.97 - 0.69 * t
    );
  } else if (e > 0.25) {
    // Turuncu/mercan (#fb923c) -> cyan (#38bdf8)
    const t = (e - 0.25) / 0.40;
    c.setRGB(
      0.95 - 0.73 * t,
      0.45 + 0.29 * t,
      0.22 + 0.75 * t
    );
  } else {
    // Düşük enerjide koyu arka planla kaynaşarak soluklaş
    const t = e / 0.25;
    c.setRGB(
      0.12 + 0.83 * t,
      0.16 + 0.29 * t,
      0.32 - 0.10 * t
    );
  }
  // Enerji azaldıkça parlaklığı (intensity) düşürerek soluklaşma efekti ver
  const brightness = 0.22 + 0.78 * Math.pow(e, 0.55);
  return [c.r * brightness, c.g * brightness, c.b * brightness];
}

export default function RayVisualizer({ rayPaths = [], width, length, visible = true }) {
  const { lineGeometry, pointGeometry } = useMemo(() => {
    if (!rayPaths || rayPaths.length === 0) {
      return { lineGeometry: null, pointGeometry: null };
    }

    const positions = [];
    const colors = [];
    const bouncePositions = [];
    const bounceColors = [];

    for (const path of rayPaths) {
      if (!path || path.length < 2) continue;

      for (let i = 0; i < path.length - 1; i++) {
        const p0 = toThreeCoords(path[i].pos, width, length);
        const p1 = toThreeCoords(path[i + 1].pos, width, length);

        const e0 = path[i].energy ?? 1.0;
        const e1 = path[i + 1].energy ?? e0 * 0.7;

        const rgb0 = energyToRGB(e0);
        const rgb1 = energyToRGB(e1);

        positions.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
        colors.push(rgb0[0], rgb0[1], rgb0[2], rgb1[0], rgb1[1], rgb1[2]);

        // Duvar çarpma noktalarını (i >= 0 -> p1) küçük parlak noktalar olarak kaydet
        if (i < path.length - 1) {
          bouncePositions.push(p1[0], p1[1], p1[2]);
          bounceColors.push(rgb1[0], rgb1[1], rgb1[2]);
        }
      }
    }

    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    lGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.Float32BufferAttribute(bouncePositions, 3));
    pGeo.setAttribute('color', new THREE.Float32BufferAttribute(bounceColors, 3));

    return { lineGeometry: lGeo, pointGeometry: pGeo };
  }, [rayPaths, width, length]);

  if (!visible || !lineGeometry) return null;

  return (
    <group name="acoustic-ray-visualizer">
      <lineSegments geometry={lineGeometry}>
        <lineBasicMaterial
          vertexColors
          transparent
          opacity={0.78}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </lineSegments>

      {pointGeometry && (
        <points geometry={pointGeometry}>
          <pointsMaterial
            vertexColors
            size={0.11}
            sizeAttenuation
            transparent
            opacity={0.85}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </points>
      )}
    </group>
  );
}
