"""
NumPy ile Vektörize Edilmiş 3B Geometrik Akustik Işın İzleme (Ray-Tracing) Motoru.

Özellikler:
- Fibonacci küresi dağılımı ile izotropik ışın üretimi (varsayılan N = 1500)
- 6 oktav bandı (125 Hz – 4000 Hz) eşzamanlı enerji takibi
- ISO 9613-1 hava zayıflatması ve yüzeye bağlı yutma + Lambertian saçılım modeli
- Alıcı küresi (r = 0.5 m) kesişim tespiti ve enerji histogramı
- Schroeder Geriye Dönük İntegrasyonu ile Enerji Sönümleme Eğrisi (EDC)
- ISO 3382-1 uyarınca -5 dB ile -35 dB arası doğrusal regresyon (T30 -> RT60)
- 3B görselleştirme için örnek 40 ışının ilk 5 yansıma koordinatları
"""

import math
from typing import Dict, List, Optional, Tuple

import numpy as np
from scipy.stats import linregress

from .analytical import (
    compute_effective_surface_alphas,
    get_air_absorption_vector,
)
from .materials import FREQUENCY_BANDS, SURFACE_NAMES, get_material

# Yüzey indeks sırası:
# 0: west (x = 0)
# 1: east (x = W)
# 2: south (y = 0)
# 3: north (y = L)
# 4: floor (z = 0)
# 5: ceiling (z = H)
RAY_SURFACE_ORDER = ["west", "east", "south", "north", "floor", "ceiling"]

SURFACE_NORMALS = np.array(
    [
        [1.0, 0.0, 0.0],   # west -> +x
        [-1.0, 0.0, 0.0],  # east -> -x
        [0.0, 1.0, 0.0],   # south -> +y
        [0.0, -1.0, 0.0],  # north -> -y
        [0.0, 0.0, 1.0],   # floor -> +z
        [0.0, 0.0, -1.0],  # ceiling -> -z
    ],
    dtype=np.float64,
)


def generate_fibonacci_sphere_rays(n_rays: int) -> np.ndarray:
    """
    Fibonacci küresi algoritması ile birim küre üzerinde homojen dağılmış
    N adet birim yön vektörü (N, 3) üretir.
    """
    indices = np.arange(n_rays, dtype=np.float64) + 0.5
    z = 1.0 - 2.0 * indices / n_rays
    radius = np.sqrt(np.maximum(0.0, 1.0 - z * z))
    golden_angle = math.pi * (3.0 - math.sqrt(5.0))
    theta = golden_angle * indices

    x = np.cos(theta) * radius
    y = np.sin(theta) * radius
    dirs = np.stack((x, y, z), axis=-1)
    norms = np.linalg.norm(dirs, axis=1, keepdims=True)
    return dirs / np.maximum(norms, 1e-12)


def _sample_lambertian_hemisphere(normals: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """
    Verilen yüzey iç normalleri (M, 3) için kosinüs ağırlıklı (Lambertian)
    dağınık yansıma birim vektörleri (M, 3) üretir.
    """
    m = normals.shape[0]
    u1 = rng.random(m)
    u2 = rng.random(m)

    r = np.sqrt(u1)
    phi = 2.0 * math.pi * u2
    local_x = r * np.cos(phi)
    local_y = r * np.sin(phi)
    local_z = np.sqrt(np.maximum(0.0, 1.0 - u1))

    # Normal vektörüne dik ortonormal taban (t1, t2, n) oluştur
    helper = np.zeros_like(normals)
    use_x = np.abs(normals[:, 0]) < 0.9
    helper[use_x, 0] = 1.0
    helper[~use_x, 1] = 1.0

    t1 = np.cross(normals, helper)
    t1 /= np.maximum(np.linalg.norm(t1, axis=1, keepdims=True), 1e-12)
    t2 = np.cross(normals, t1)

    dirs = (
        local_x[:, None] * t1
        + local_y[:, None] * t2
        + local_z[:, None] * normals
    )
    dirs /= np.maximum(np.linalg.norm(dirs, axis=1, keepdims=True), 1e-12)
    return dirs


def _compute_schroeder_edc_and_rt60(
    energy_bins: np.ndarray,
    bin_dt: float,
) -> Tuple[np.ndarray, float, float]:
    """
    Tek bir frekans bandı için enerji histogramından Schroeder Geriye Dönük İntegrasyonu
    ile EDC [dB] ve -5 dB ile -35 dB doğrusal regresyonu üzerinden RT60 (T30) hesaplar.

    Dönüş: (edc_db, rt60_seconds, r_squared)
    """
    total_energy = float(np.sum(energy_bins))
    if total_energy <= 1e-30:
        return np.full_like(energy_bins, -60.0), 0.1, 0.0

    # Geriye dönük kümülatif toplam: EDC(t) = integral_{t}^{inf} h^2(tau) dtau
    edc_linear = np.cumsum(energy_bins[::-1])[::-1]
    edc_norm = edc_linear / max(float(edc_linear[0]), 1e-30)

    with np.errstate(divide="ignore"):
        edc_db = 10.0 * np.log10(np.maximum(edc_norm, 1e-12))

    times = np.arange(len(energy_bins), dtype=np.float64) * bin_dt

    # ISO 3382-1: T30 aralığı (-5 dB .. -35 dB)
    mask = (edc_db <= -5.0) & (edc_db >= -35.0)
    if np.count_nonzero(mask) < 5:
        # Çok uzun yankılanmada dinamik aralık yetmezse T20 (-5 .. -25 dB) veya mevcut aralık
        mask = (edc_db <= -5.0) & (edc_db >= -25.0)
    if np.count_nonzero(mask) < 4:
        mask = (edc_db <= -2.0) & (edc_db >= -45.0)

    if np.count_nonzero(mask) < 3:
        return edc_db, 0.15, 0.0

    t_fit = times[mask]
    y_fit = edc_db[mask]

    res = linregress(t_fit, y_fit)
    slope = float(res.slope)  # dB / s (negatif olmalı)
    r_sq = float(res.rvalue ** 2) if not math.isnan(res.rvalue) else 0.0

    if slope >= -1e-4:
        rt60 = 10.0
    else:
        rt60 = -60.0 / slope

    rt60 = float(np.clip(rt60, 0.05, 12.0))
    return edc_db, rt60, r_sq


def run_ray_tracing(
    width: float,
    length: float,
    height: float,
    surface_materials: Dict[str, str],
    source_pos: Tuple[float, float, float],
    receiver_pos: Tuple[float, float, float],
    n_rays: int = 1500,
    receiver_radius: float = 0.5,
    max_bounces: int = 350,
    max_time_s: float = 6.5,
    bin_dt_s: float = 0.005,
    panel_coverages: Optional[Dict[str, float]] = None,
    panel_material_id: Optional[str] = None,
    scattering_override: Optional[float] = None,
    ambient_scattering: float = 0.30,
    temp_c: float = 20.0,
    rel_humidity: float = 50.0,
    sample_ray_count: int = 40,
    sample_max_bounces: int = 5,
    seed: int = 42,
) -> Dict:
    """
    3B geometrik ışın izleme simülasyonunu yürütür.

    Koordinat sistemi:
    - x in [0, width]   (west=0, east=width)
    - y in [0, length]  (south=0, north=length)
    - z in [0, height]  (floor=0, ceiling=height)
    """
    rng = np.random.default_rng(seed)
    c_sound = 331.3 + 0.606 * temp_c
    bounds = np.array([width, length, height], dtype=np.float64)

    # Kaynak ve alıcıyı oda içine güvenli şekilde sınırla
    margin = 0.15
    src = np.clip(np.array(source_pos, dtype=np.float64), margin, bounds - margin)
    rec = np.clip(np.array(receiver_pos, dtype=np.float64), margin, bounds - margin)

    # Yüzey yutma ve saçılım matrislerini (6 yüzey x 6 frekans) hazırla
    eff_alphas_dict = compute_effective_surface_alphas(
        surface_materials=surface_materials,
        panel_coverages=panel_coverages,
        panel_material_id=panel_material_id,
    )
    surface_reflectivity = np.zeros((6, len(FREQUENCY_BANDS)), dtype=np.float64)
    surface_scattering = np.zeros(6, dtype=np.float64)

    for idx, surf_name in enumerate(RAY_SURFACE_ORDER):
        surface_reflectivity[idx] = 1.0 - eff_alphas_dict[surf_name]
        if scattering_override is not None:
            surface_scattering[idx] = float(np.clip(scattering_override, 0.0, 1.0))
        else:
            mat_id = surface_materials.get(surf_name, "sivali_tugla")
            base_s = get_material(mat_id)["scattering"]
            if panel_coverages and panel_material_id:
                cov = float(np.clip(panel_coverages.get(surf_name, 0.0), 0.0, 1.0))
                panel_s = get_material(panel_material_id)["scattering"]
                mat_s = (1.0 - cov) * base_s + cov * panel_s
            else:
                mat_s = base_s
            # Kenar kırınımı ve oda içi donatı saçılımını malzeme saçılımı ile birleştir
            surface_scattering[idx] = float(
                np.clip(1.0 - (1.0 - mat_s) * (1.0 - ambient_scattering), 0.0, 0.95)
            )

    m_air = get_air_absorption_vector(temp_c=temp_c, rel_humidity=rel_humidity)

    # Işın başlangıç durumları
    n_rays = int(np.clip(n_rays, 200, 10000))
    dirs = generate_fibonacci_sphere_rays(n_rays)
    pos = np.tile(src, (n_rays, 1))
    energies = np.full((n_rays, len(FREQUENCY_BANDS)), 1.0 / n_rays, dtype=np.float64)
    dist_traveled = np.zeros(n_rays, dtype=np.float64)
    active_ids = np.arange(n_rays, dtype=np.int32)

    # Histogram hazırlığı
    n_bins = int(math.ceil(max_time_s / bin_dt_s)) + 1
    hist_energies = np.zeros((len(FREQUENCY_BANDS), n_bins), dtype=np.float64)
    total_hits = 0

    # 3B görselleştirme için örnek 40 ışını seç
    n_sample = min(sample_ray_count, n_rays)
    sample_indices = np.linspace(0, n_rays - 1, n_sample, dtype=np.int32)
    sample_lookup = {int(ray_id): i for i, ray_id in enumerate(sample_indices)}
    sample_paths: List[List[Dict]] = [
        [{"pos": [round(float(src[0]), 3), round(float(src[1]), 3), round(float(src[2]), 3)], "energy": 1.0}]
        for _ in range(n_sample)
    ]

    r_sq = receiver_radius * receiver_radius
    max_dist = max_time_s * c_sound
    min_energy_threshold = (1.0 / n_rays) * 1e-7

    # Direkt ses katkısı (kaynak-alıcı mesafesi için deterministik güvenlik)
    direct_vec = rec - src
    direct_dist = float(np.linalg.norm(direct_vec))
    if direct_dist > 1e-4:
        direct_time = direct_dist / c_sound
        direct_bin = int(direct_time / bin_dt_s)
        if 0 <= direct_bin < n_bins:
            # Alıcı küresinin göreceği katı açı oranı: (pi * R^2) / (4 * pi * d^2)
            solid_angle_frac = min(0.25, r_sq / (4.0 * max(direct_dist * direct_dist, r_sq)))
            direct_e = solid_angle_frac * np.exp(-m_air * direct_dist)
            hist_energies[:, direct_bin] += direct_e

    # Ana ışın izleme döngüsü (vektörize)
    for bounce in range(max_bounces):
        if len(active_ids) == 0:
            break

        # 1. Oda kutusu (AABB) kesişimi: 3 eksende duvar mesafeleri
        eps = 1e-12
        t_axis = np.full((len(active_ids), 3), np.inf, dtype=np.float64)
        surf_axis = np.zeros((len(active_ids), 3), dtype=np.int32)

        for ax in range(3):
            d_ax = dirs[:, ax]
            pos_mask = d_ax > eps
            neg_mask = d_ax < -eps

            t_axis[pos_mask, ax] = (bounds[ax] - pos[pos_mask, ax]) / d_ax[pos_mask]
            surf_axis[pos_mask, ax] = 2 * ax + 1  # east(1), north(3), ceiling(5)

            t_axis[neg_mask, ax] = (0.0 - pos[neg_mask, ax]) / d_ax[neg_mask]
            surf_axis[neg_mask, ax] = 2 * ax      # west(0), south(2), floor(4)

        hit_axis = np.argmin(t_axis, axis=1)
        row_idx = np.arange(len(active_ids))
        t_hit = np.maximum(t_axis[row_idx, hit_axis], 1e-6)
        hit_surface = surf_axis[row_idx, hit_axis]

        # 2. Alıcı küresi kesişim testi (bounce >= 1 için veya direkt ışın dışındaki geçişler)
        # Direkt ses analitik katı açı ile eklendiği için bounce >= 1'de küre tespiti çift sayımı önler.
        if bounce >= 1:
            oc = rec[None, :] - pos
            t_proj = np.einsum("ij,ij->i", oc, dirs)
            in_seg = (t_proj > 0.0) & (t_proj < t_hit)
            if np.any(in_seg):
                oc_sq = np.einsum("ij,ij->i", oc[in_seg], oc[in_seg])
                perp_sq = oc_sq - t_proj[in_seg] ** 2
                hit_rec_sub = perp_sq <= r_sq

                if np.any(hit_rec_sub):
                    seg_indices = np.flatnonzero(in_seg)[hit_rec_sub]
                    arr_dist = dist_traveled[seg_indices] + t_proj[seg_indices]
                    arr_time = arr_dist / c_sound
                    bin_idx = (arr_time / bin_dt_s).astype(np.int32)
                    valid_bin = (bin_idx >= 0) & (bin_idx < n_bins)

                    if np.any(valid_bin):
                        valid_rays = seg_indices[valid_bin]
                        valid_bins = bin_idx[valid_bin]
                        seg_dist = t_proj[valid_rays]
                        # Alıcıya ulaşan enerji (mevcut segmentin hava zayıflatması dahil)
                        air_att = np.exp(-seg_dist[:, None] * m_air[None, :])
                        e_rec = energies[valid_rays] * air_att
                        for f_idx in range(len(FREQUENCY_BANDS)):
                            np.add.at(hist_energies[f_idx], valid_bins, e_rec[:, f_idx])
                        total_hits += int(len(valid_rays))

        # 3. Duvar çarpma noktasına ilerle
        new_pos = pos + t_hit[:, None] * dirs
        new_dist = dist_traveled + t_hit

        # Segment boyunca hava yutumu + duvar yansıma kaybı
        air_loss = np.exp(-t_hit[:, None] * m_air[None, :])
        new_energies = energies * air_loss * surface_reflectivity[hit_surface]

        # 4. İlk 5 yansıma için örnek ışın yollarını kaydet (1000 Hz enerji oranı ile)
        if bounce < sample_max_bounces:
            for local_i, ray_id in enumerate(active_ids):
                s_idx = sample_lookup.get(int(ray_id))
                if s_idx is not None:
                    e_norm_1k = float(new_energies[local_i, 3] * n_rays)
                    p_hit = new_pos[local_i]
                    sample_paths[s_idx].append(
                        {
                            "pos": [
                                round(float(p_hit[0]), 3),
                                round(float(p_hit[1]), 3),
                                round(float(p_hit[2]), 3),
                            ],
                            "energy": round(max(0.0, min(1.0, e_norm_1k)), 4),
                        }
                    )

        # 5. Yansıma yönünü hesapla (Speküler + stokastik Lambertian saçılım)
        normals = SURFACE_NORMALS[hit_surface]
        # Speküler yansıma
        new_dirs = dirs.copy()
        new_dirs[row_idx, hit_axis] *= -1.0

        # Saçılım olasılığına göre dağınık (Lambertian) yansıma uygula
        scat_probs = surface_scattering[hit_surface]
        diffuse_mask = rng.random(len(active_ids)) < scat_probs
        if np.any(diffuse_mask):
            new_dirs[diffuse_mask] = _sample_lambertian_hemisphere(normals[diffuse_mask], rng)

        # Sayısal olarak duvarın içine girmeyi önlemek için minik iç öteleme
        new_pos = np.clip(new_pos + normals * 1e-5, 1e-5, bounds - 1e-5)

        # 6. Enerjisi tükenen veya zaman sınırını aşan ışınları ele
        alive = (np.max(new_energies, axis=1) > min_energy_threshold) & (new_dist < max_dist)
        active_ids = active_ids[alive]
        pos = new_pos[alive]
        dirs = new_dirs[alive]
        energies = new_energies[alive]
        dist_traveled = new_dist[alive]

    # Schroeder Geriye Dönük İntegrasyonu ve T30 -> RT60 hesaplaması
    rt60_dict: Dict[str, float] = {}
    rt60_array: List[float] = []
    r_squared_dict: Dict[str, float] = {}
    edc_curves: Dict[str, List[Dict[str, float]]] = {}

    # 1000 Hz RT60'a göre grafik zaman penceresi belirle
    edc_db_all: List[np.ndarray] = []
    for f_idx, freq in enumerate(FREQUENCY_BANDS):
        edc_db, rt60_val, r_sq = _compute_schroeder_edc_and_rt60(hist_energies[f_idx], bin_dt_s)
        edc_db_all.append(edc_db)
        rt60_dict[str(freq)] = round(rt60_val, 3)
        rt60_array.append(round(rt60_val, 4))
        r_squared_dict[str(freq)] = round(r_sq, 4)

    # EDC grafiklerini arayüz için temiz örneklenmiş (ms, dB) listesine dönüştür
    # -60 dB altına düşen veya 1.25 * max(RT60) sonrasını kırp
    rt60_1k = rt60_dict["1000"]
    max_plot_s = min(max_time_s, max(0.6, rt60_1k * 1.25))
    max_plot_bin = min(n_bins - 1, int(max_plot_s / bin_dt_s))
    step = max(1, max_plot_bin // 120)

    for f_idx, freq in enumerate(FREQUENCY_BANDS):
        edc_db = edc_db_all[f_idx]
        points: List[Dict[str, float]] = []
        for b in range(0, max_plot_bin + 1, step):
            val_db = float(max(-65.0, edc_db[b]))
            points.append(
                {
                    "time_ms": round(b * bin_dt_s * 1000.0, 1),
                    "db": round(val_db, 2),
                }
            )
            if val_db <= -60.0 and b > 10:
                break
        edc_curves[str(freq)] = points

    return {
        "frequencies": FREQUENCY_BANDS,
        "rt60": rt60_dict,
        "rt60_array": rt60_array,
        "r_squared": r_squared_dict,
        "edc_1000hz": edc_curves["1000"],
        "edc_curves": edc_curves,
        "ray_paths": sample_paths,
        "stats": {
            "n_rays": n_rays,
            "receiver_radius_m": receiver_radius,
            "total_receiver_hits": total_hits,
            "bin_dt_ms": round(bin_dt_s * 1000.0, 2),
            "source_pos": [round(float(x), 3) for x in src],
            "receiver_pos": [round(float(x), 3) for x in rec],
        },
    }
