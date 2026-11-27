"""
Genetik Algoritma (GA) Tabanlı Mimari Akustik Panel Optimizasyon Motoru.

Kullanıcının seçtiği mekan hedefine (Sınıf, Konferans Salonu, Kayıt Stüdyosu,
Spor Salonu vb.) ulaşmak için duvar ve tavan yüzeylerine eklenecek en uygun
akustik panel türünü ve yüzey kaplama yüzdelerini optimize eder.

Amaç Fonksiyonu:
- 6 frekans bandında hedef RT60'a göre ağırlıklı bağıl karesel hata (RMSE)
- Toplam akustik panel alanı ve tahmini maliyet cezası
"""

from typing import Dict, List, Optional, Tuple

import numpy as np

from .analytical import (
    compute_analytical_rt60,
    compute_eyring_array_fast,
    compute_surface_areas,
    get_air_absorption_vector,
)
from .materials import (
    FREQUENCY_BANDS,
    ROOM_TARGETS,
    SURFACE_NAMES,
    TREATABLE_SURFACES,
    get_absorption_vector,
    get_treatment_panels,
)
from .raytracer import run_ray_tracing

# 6 oktav bandı için algısal ağırlıklar (500-2000 Hz konuşma/müzik çekirdeği biraz daha yüksek)
BAND_WEIGHTS = np.array([0.8, 1.0, 1.3, 1.4, 1.2, 0.9], dtype=np.float64)
BAND_WEIGHTS /= np.sum(BAND_WEIGHTS)


def run_genetic_optimization(
    width: float,
    length: float,
    height: float,
    surface_materials: Dict[str, str],
    room_type: str = "sinif",
    custom_target_rt60: Optional[float] = None,
    source_pos: Optional[Tuple[float, float, float]] = None,
    receiver_pos: Optional[Tuple[float, float, float]] = None,
    population_size: int = 60,
    generations: int = 75,
    max_surface_coverage: float = 0.85,
    temp_c: float = 20.0,
    rel_humidity: float = 50.0,
    seed: int = 42,
) -> Dict:
    """
    Duvar ve tavan yüzeyleri için en uygun akustik panel türünü ve
    yüzey kaplama oranlarını Genetik Algoritma ile optimize eder.
    """
    rng = np.random.default_rng(seed)

    # Hedef RT60 belirleme
    if room_type in ROOM_TARGETS:
        target_info = ROOM_TARGETS[room_type]
        target_rt60 = float(custom_target_rt60) if custom_target_rt60 else float(target_info["target_rt60"])
        room_type_name = target_info["name"]
    else:
        target_rt60 = float(custom_target_rt60) if custom_target_rt60 else 0.60
        room_type_name = "Özel Mekan Hedefi"

    target_rt60 = float(np.clip(target_rt60, 0.2, 3.0))
    target_vec = np.full(len(FREQUENCY_BANDS), target_rt60, dtype=np.float64)

    # Geometri ve ön hesaplamalar
    volume = width * length * height
    areas_dict = compute_surface_areas(width, length, height)
    areas_arr = np.array([areas_dict[s] for s in SURFACE_NAMES], dtype=np.float64)
    treatable_areas = areas_arr[:5]  # north, south, east, west, ceiling
    total_area = float(np.sum(areas_arr))
    total_treatable_area = float(np.sum(treatable_areas))

    c_sound = 331.3 + 0.606 * temp_c
    k_const = (4.0 * np.log(1e6)) / c_sound
    m_air = get_air_absorption_vector(temp_c=temp_c, rel_humidity=rel_humidity)
    air_term = 4.0 * m_air * volume

    base_alphas_matrix = np.array(
        [get_absorption_vector(surface_materials.get(s, "sivali_tugla")) for s in SURFACE_NAMES],
        dtype=np.float64,
    )

    panels = get_treatment_panels()
    n_panels = len(panels)
    panel_alpha_matrix = np.array(
        [[p["absorption"][f] for f in FREQUENCY_BANDS] for p in panels],
        dtype=np.float64,
    )
    panel_costs = np.array([p["cost_per_m2"] for p in panels], dtype=np.float64)
    max_panel_cost = float(np.max(panel_costs))

    # Optimizasyon öncesi analiz
    before_analytical = compute_analytical_rt60(
        width=width,
        length=length,
        height=height,
        surface_materials=surface_materials,
        temp_c=temp_c,
        rel_humidity=rel_humidity,
    )
    before_eyring = np.array(before_analytical["eyring_array"], dtype=np.float64)
    before_error_pct = float(np.mean(np.abs(before_eyring - target_vec) / target_vec) * 100.0)

    # Amaç fonksiyonu (minimize edilecek)
    def evaluate_individual(panel_idx: int, coverages: np.ndarray) -> Tuple[float, np.ndarray]:
        rt60_vec = compute_eyring_array_fast(
            volume=volume,
            areas_arr=areas_arr,
            total_area=total_area,
            base_alphas_matrix=base_alphas_matrix,
            panel_alpha_vec=panel_alpha_matrix[panel_idx],
            coverages_5=coverages,
            air_term=air_term,
            k_const=k_const,
        )
        # 6 frekans bandında ağırlıklı bağıl karesel hata
        rel_err = (rt60_vec - target_vec) / target_vec
        rt60_loss = float(np.sqrt(np.sum(BAND_WEIGHTS * (rel_err ** 2))))

        # Alan ve maliyet ceza terimi (daha az panel ve daha ekonomik çözümü teşvik eder)
        used_area = float(np.dot(coverages, treatable_areas))
        area_ratio = used_area / max(total_treatable_area, 1.0)
        cost_ratio = (used_area * panel_costs[panel_idx]) / max(total_treatable_area * max_panel_cost, 1.0)

        # Mimari estetik / denge: çok küçük anlamsız kaplamaları (<%5) bastır
        tiny_penalty = 0.005 * float(np.sum((coverages > 0.001) & (coverages < 0.05)))

        total_loss = rt60_loss + 0.085 * area_ratio + 0.045 * cost_ratio + tiny_penalty
        return total_loss, rt60_vec

    # Başlangıç popülasyonu: (panel_idx, 5 yüzey kaplama oranı)
    pop_panels = rng.integers(0, n_panels, size=population_size)
    pop_covs = rng.uniform(0.0, max_surface_coverage, size=(population_size, 5))
    # Popülasyonun bir kısmını düşük kaplama (seyrek) ve sıfır kaplama ile başlat
    pop_covs[0] = 0.0
    for i in range(1, min(10, population_size)):
        pop_covs[i] *= 0.25

    convergence_history: List[Dict[str, float]] = []
    best_loss = float("inf")
    best_panel_idx = 0
    best_covs = np.zeros(5, dtype=np.float64)

    elitism_count = max(2, population_size // 12)

    for gen in range(generations):
        losses = np.zeros(population_size, dtype=np.float64)
        for i in range(population_size):
            loss_i, _ = evaluate_individual(int(pop_panels[i]), pop_covs[i])
            losses[i] = loss_i

        order = np.argsort(losses)
        gen_best_loss = float(losses[order[0]])
        gen_mean_loss = float(np.mean(losses))

        if gen_best_loss < best_loss:
            best_loss = gen_best_loss
            best_panel_idx = int(pop_panels[order[0]])
            best_covs = pop_covs[order[0]].copy()

        if gen % 3 == 0 or gen == generations - 1:
            convergence_history.append(
                {
                    "generation": gen + 1,
                    "best_loss": round(best_loss, 5),
                    "mean_loss": round(gen_mean_loss, 5),
                }
            )

        # Yeni nesil oluşturma
        new_panels = np.zeros(population_size, dtype=np.int64)
        new_covs = np.zeros((population_size, 5), dtype=np.float64)

        # Elitizm
        for e in range(elitism_count):
            new_panels[e] = pop_panels[order[e]]
            new_covs[e] = pop_covs[order[e]]

        # Turnuva seçimi + Çaprazlama + Mutasyon
        mutation_scale = 0.14 * (1.0 - 0.65 * (gen / max(generations - 1, 1)))
        for idx in range(elitism_count, population_size):
            # 3'lü turnuva seçimi (ebeveyn 1 ve 2)
            t1 = rng.integers(0, population_size, size=3)
            p1 = t1[np.argmin(losses[t1])]
            t2 = rng.integers(0, population_size, size=3)
            p2 = t2[np.argmin(losses[t2])]

            # Panel türü çaprazlama
            child_panel = int(pop_panels[p1] if rng.random() < 0.5 else pop_panels[p2])

            # Ağırlıklı doğrusal çaprazlama (BLX benzeri)
            alpha_blend = rng.uniform(-0.1, 1.1, size=5)
            child_cov = alpha_blend * pop_covs[p1] + (1.0 - alpha_blend) * pop_covs[p2]

            # Mutasyon
            if rng.random() < 0.15:
                child_panel = int(rng.integers(0, n_panels))

            mut_mask = rng.random(5) < 0.35
            if np.any(mut_mask):
                child_cov[mut_mask] += rng.normal(0.0, mutation_scale, size=int(np.sum(mut_mask)))

            # Sıfırlama mutasyonu (gereksiz duvarlarda paneli tamamen kaldırmayı kolaylaştırır)
            zero_mask = rng.random(5) < 0.08
            child_cov[zero_mask] = 0.0

            child_cov = np.clip(child_cov, 0.0, max_surface_coverage)
            new_panels[idx] = child_panel
            new_covs[idx] = child_cov

        pop_panels = new_panels
        pop_covs = new_covs

    # Çok küçük kaplamaları (%3 altı) temizle ve %1 adımına yuvarla
    best_covs = np.where(best_covs < 0.03, 0.0, np.round(best_covs, 2))
    best_panel = panels[best_panel_idx]
    panel_coverages_dict = {
        surf: float(best_covs[i]) for i, surf in enumerate(TREATABLE_SURFACES)
    }

    # Optimizasyon sonrası detaylı analitik ve ışın izleme doğrulaması
    after_analytical = compute_analytical_rt60(
        width=width,
        length=length,
        height=height,
        surface_materials=surface_materials,
        panel_coverages=panel_coverages_dict,
        panel_material_id=best_panel["id"],
        temp_c=temp_c,
        rel_humidity=rel_humidity,
    )

    src = source_pos or (width * 0.25, length * 0.25, min(1.5, height * 0.5))
    rec = receiver_pos or (width * 0.72, length * 0.72, min(1.2, height * 0.45))

    after_raytracing = run_ray_tracing(
        width=width,
        length=length,
        height=height,
        surface_materials=surface_materials,
        source_pos=src,
        receiver_pos=rec,
        n_rays=1200,
        panel_coverages=panel_coverages_dict,
        panel_material_id=best_panel["id"],
        temp_c=temp_c,
        rel_humidity=rel_humidity,
        seed=seed,
    )

    after_eyring = np.array(after_analytical["eyring_array"], dtype=np.float64)
    after_error_pct = float(np.mean(np.abs(after_eyring - target_vec) / target_vec) * 100.0)

    # İyileşme yüzdesi (hedefe yaklaşma oranı)
    if before_error_pct > 1e-3:
        improvement_pct = max(0.0, (before_error_pct - after_error_pct) / before_error_pct * 100.0)
    else:
        improvement_pct = 0.0

    # Yüzey bazlı panel alanları ve maliyet
    surface_breakdown = []
    total_panel_area_m2 = 0.0
    for i, surf in enumerate(TREATABLE_SURFACES):
        cov = float(best_covs[i])
        s_area = float(areas_dict[surf])
        p_area = cov * s_area
        total_panel_area_m2 += p_area
        surface_breakdown.append(
            {
                "surface": surf,
                "surface_area_m2": round(s_area, 2),
                "coverage_pct": round(cov * 100.0, 1),
                "panel_area_m2": round(p_area, 2),
            }
        )

    estimated_cost = total_panel_area_m2 * float(best_panel["cost_per_m2"])
    before_mid_rt60 = float(0.5 * (before_eyring[2] + before_eyring[3]))
    after_mid_rt60 = float(0.5 * (after_eyring[2] + after_eyring[3]))

    # Bilgilendirme mesajı
    if total_panel_area_m2 < 0.1:
        if before_mid_rt60 < target_rt60:
            recommendation_note = (
                "Mevcut oda hedef RT60 değerinden zaten daha sönümlü (kuru) durumda. "
                "Ek yutucu panel önerilmez; canlılığı artırmak için yansıtıcı yüzey veya ahşap difüzör tercih edilebilir."
            )
        else:
            recommendation_note = "Mevcut oda akustik hedefe çok yakın; ek akustik kaplama gerekmiyor."
    else:
        recommendation_note = (
            f"Hedef {target_rt60:.2f} s yankılanma süresi için '{best_panel['name']}' panelinden "
            f"toplam {total_panel_area_m2:.1f} m² uygulanması önerilir."
        )

    return {
        "room_type": room_type,
        "room_type_name": room_type_name,
        "target_rt60": round(target_rt60, 3),
        "recommended_panel": {
            "id": best_panel["id"],
            "name": best_panel["name"],
            "color": best_panel["color"],
            "description": best_panel["description"],
            "cost_per_m2": best_panel["cost_per_m2"],
            "absorption": best_panel["absorption"],
        },
        "panel_coverages": panel_coverages_dict,
        "surface_breakdown": surface_breakdown,
        "total_panel_area_m2": round(total_panel_area_m2, 2),
        "estimated_cost_tl": round(estimated_cost, 0),
        "metrics": {
            "before_mid_rt60_s": round(before_mid_rt60, 3),
            "after_mid_rt60_s": round(after_mid_rt60, 3),
            "before_error_pct": round(before_error_pct, 1),
            "after_error_pct": round(after_error_pct, 1),
            "improvement_pct": round(improvement_pct, 1),
            "best_fitness_loss": round(best_loss, 5),
        },
        "recommendation_note": recommendation_note,
        "before_analytical": before_analytical,
        "after_analytical": after_analytical,
        "after_raytracing": after_raytracing,
        "convergence_history": convergence_history,
    }
