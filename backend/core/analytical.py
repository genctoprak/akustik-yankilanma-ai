"""
Analitik Mimari Akustik Hesaplama Motoru (Sabine, Eyring, ISO 9613-1 Hava Yutumu).
"""

import math
from typing import Dict, List, Optional

import numpy as np

from .materials import (
    FREQUENCY_BANDS,
    MATERIALS,
    SURFACE_NAMES,
    get_absorption_vector,
    get_material,
)

SPEED_OF_SOUND_20C = 343.2  # m/s


def compute_air_absorption_m(
    freq_hz: float,
    temp_c: float = 20.0,
    rel_humidity: float = 50.0,
    pressure_kpa: float = 101.325,
) -> float:
    """
    ISO 9613-1 standardına göre havanın ses şiddeti zayıflatma katsayısı m(f) [m^-1].

    I(x) = I_0 * exp(-m * x) ilişkisinde kullanılan yoğunluk katsayısıdır.
    Sabine ve Eyring denklemlerindeki hacimsel yutum terimi 4 * m * V şeklindedir.
    """
    t_kelvin = temp_c + 273.15
    t0 = 293.15  # Referans 20 C
    t01 = 273.16  # Suyun üçlü noktası
    p_ratio = pressure_kpa / 101.325

    # Doygunluk buhar basıncı oranı (ISO 9613-1 Denklem B.3)
    c_sat = -6.8346 * ((t01 / t_kelvin) ** 1.261) + 4.6151
    p_sat_ratio = 10.0 ** c_sat
    h = rel_humidity * p_sat_ratio / p_ratio  # Molar su buharı konsantrasyonu (%)

    # Oksijen ve azot gevşeme frekansları
    fr_o = p_ratio * (24.0 + 4.04e4 * h * (0.02 + h) / (0.391 + h))
    fr_n = (
        p_ratio
        * ((t_kelvin / t0) ** -0.5)
        * (9.0 + 280.0 * h * math.exp(-4.170 * (((t_kelvin / t0) ** (-1.0 / 3.0)) - 1.0)))
    )

    f2 = freq_hz * freq_hz
    t_ratio = t_kelvin / t0

    # ISO 9613-1 zayıflatma katsayısı [dB/m]
    alpha_db_per_m = 8.686 * f2 * (
        1.84e-11 * (1.0 / p_ratio) * (t_ratio ** 0.5)
        + (t_ratio ** -2.5)
        * (
            0.01275 * math.exp(-2239.1 / t_kelvin) / (fr_o + f2 / fr_o)
            + 0.1068 * math.exp(-3352.0 / t_kelvin) / (fr_n + f2 / fr_n)
        )
    )

    # dB/m -> şiddet zayıflatma katsayısı m [m^-1] = alpha_dB / (10 * log10(e))
    m_intensity = alpha_db_per_m / (10.0 * math.log10(math.e))
    return float(m_intensity)


def get_air_absorption_vector(
    temp_c: float = 20.0,
    rel_humidity: float = 50.0,
) -> np.ndarray:
    """6 oktav bandı için hava yutma katsayı vektörü m(f) [m^-1]."""
    return np.array(
        [compute_air_absorption_m(f, temp_c=temp_c, rel_humidity=rel_humidity) for f in FREQUENCY_BANDS],
        dtype=np.float64,
    )


def compute_surface_areas(width: float, length: float, height: float) -> Dict[str, float]:
    """
    Oda yüzey alanlarını hesaplar [m^2].
    Koordinat sistemi: X -> width (Doğu-Batı), Y -> length (Güney-Kuzey), Z -> height (Zemin-Tavan).
    """
    return {
        "north": width * height,
        "south": width * height,
        "east": length * height,
        "west": length * height,
        "ceiling": width * length,
        "floor": width * length,
    }


def compute_effective_surface_alphas(
    surface_materials: Dict[str, str],
    panel_coverages: Optional[Dict[str, float]] = None,
    panel_material_id: Optional[str] = None,
) -> Dict[str, np.ndarray]:
    """
    Her bir yüzey için (varsa eklenen akustik panel kaplama oranını dahil ederek)
    6 frekans bandındaki etkin yutma katsayısını hesaplar.

    alpha_eff = (1 - p) * alpha_base + p * alpha_panel
    """
    panel_alpha = (
        np.array(get_absorption_vector(panel_material_id), dtype=np.float64)
        if panel_material_id
        else None
    )

    effective: Dict[str, np.ndarray] = {}
    for surf in SURFACE_NAMES:
        mat_id = surface_materials.get(surf, "sivali_tugla")
        base_alpha = np.array(get_absorption_vector(mat_id), dtype=np.float64)

        coverage = 0.0
        if panel_coverages and panel_alpha is not None:
            coverage = float(np.clip(panel_coverages.get(surf, 0.0), 0.0, 1.0))

        if coverage > 0.0 and panel_alpha is not None:
            eff = (1.0 - coverage) * base_alpha + coverage * panel_alpha
        else:
            eff = base_alpha

        effective[surf] = np.clip(eff, 0.001, 0.999)

    return effective


def compute_analytical_rt60(
    width: float,
    length: float,
    height: float,
    surface_materials: Dict[str, str],
    panel_coverages: Optional[Dict[str, float]] = None,
    panel_material_id: Optional[str] = None,
    temp_c: float = 20.0,
    rel_humidity: float = 50.0,
) -> Dict:
    """
    Sabine ve Eyring denklemleri ile 6 oktav bandında RT60 ve temel oda akustik parametrelerini hesaplar.
    """
    volume = width * length * height
    areas = compute_surface_areas(width, length, height)
    total_area = sum(areas.values())
    mean_free_path = 4.0 * volume / total_area

    # Sıcaklığa bağlı ses hızı: c = 331.3 + 0.606 * T
    c_sound = 331.3 + 0.606 * temp_c
    # Sabit katsayı: (4 * ln(10^6)) / c = 55.262 / c (~0.1610 s/m at 20C)
    k_const = (4.0 * math.log(1e6)) / c_sound

    eff_alphas = compute_effective_surface_alphas(
        surface_materials=surface_materials,
        panel_coverages=panel_coverages,
        panel_material_id=panel_material_id,
    )

    # Toplam eşdeğer yutma alanı A(f) = sum(S_i * alpha_i(f)) [Sabin / m^2]
    total_absorption = np.zeros(len(FREQUENCY_BANDS), dtype=np.float64)
    for surf in SURFACE_NAMES:
        total_absorption += areas[surf] * eff_alphas[surf]

    mean_alpha = np.clip(total_absorption / total_area, 1e-5, 0.9995)
    m_air = get_air_absorption_vector(temp_c=temp_c, rel_humidity=rel_humidity)
    air_term = 4.0 * m_air * volume

    # Sabine: RT60 = k * V / (A + 4mV)
    sabine_denom = np.maximum(total_absorption + air_term, 1e-6)
    rt60_sabine = (k_const * volume) / sabine_denom

    # Eyring: RT60 = k * V / (-S * ln(1 - alpha_bar) + 4mV)
    eyring_surface_term = -total_area * np.log(1.0 - mean_alpha)
    eyring_denom = np.maximum(eyring_surface_term + air_term, 1e-6)
    rt60_eyring = (k_const * volume) / eyring_denom

    # Orta frekans ortalaması (500 Hz ve 1000 Hz)
    mid_rt60_eyring = float(0.5 * (rt60_eyring[2] + rt60_eyring[3]))
    # Schroeder kesim frekansı: f_s = 2000 * sqrt(RT60 / V)
    schroeder_freq = 2000.0 * math.sqrt(max(mid_rt60_eyring, 0.05) / max(volume, 1.0))

    # İlk eksenel oda modları (1,0,0), (0,1,0), (0,0,1)
    axial_modes = {
        "f_100_width": round(c_sound / (2.0 * width), 2),
        "f_010_length": round(c_sound / (2.0 * length), 2),
        "f_001_height": round(c_sound / (2.0 * height), 2),
    }

    return {
        "frequencies": FREQUENCY_BANDS,
        "volume_m3": round(volume, 2),
        "total_surface_area_m2": round(total_area, 2),
        "surface_areas_m2": {k: round(v, 2) for k, v in areas.items()},
        "mean_free_path_m": round(mean_free_path, 3),
        "speed_of_sound_m_s": round(c_sound, 2),
        "schroeder_frequency_hz": round(schroeder_freq, 1),
        "axial_modes_hz": axial_modes,
        "air_absorption_m": {str(f): round(float(m_air[i]), 6) for i, f in enumerate(FREQUENCY_BANDS)},
        "mean_alpha": {str(f): round(float(mean_alpha[i]), 4) for i, f in enumerate(FREQUENCY_BANDS)},
        "total_absorption_m2": {
            str(f): round(float(total_absorption[i]), 3) for i, f in enumerate(FREQUENCY_BANDS)
        },
        "sabine": {str(f): round(float(rt60_sabine[i]), 3) for i, f in enumerate(FREQUENCY_BANDS)},
        "eyring": {str(f): round(float(rt60_eyring[i]), 3) for i, f in enumerate(FREQUENCY_BANDS)},
        "sabine_array": [round(float(x), 4) for x in rt60_sabine],
        "eyring_array": [round(float(x), 4) for x in rt60_eyring],
    }


def compute_eyring_array_fast(
    volume: float,
    areas_arr: np.ndarray,
    total_area: float,
    base_alphas_matrix: np.ndarray,
    panel_alpha_vec: np.ndarray,
    coverages_5: np.ndarray,
    air_term: np.ndarray,
    k_const: float = 0.16102,
) -> np.ndarray:
    """
    Genetik Algoritma amaç fonksiyonu için yüksek hızlı vektörize Eyring RT60 hesaplayıcısı.

    areas_arr: shape (6,) -> [north, south, east, west, ceiling, floor]
    base_alphas_matrix: shape (6, 6) -> (surface, freq)
    panel_alpha_vec: shape (6,) -> (freq,)
    coverages_5: shape (5,) -> [north, south, east, west, ceiling]
    """
    cov_6 = np.zeros(6, dtype=np.float64)
    cov_6[:5] = coverages_5
    eff_alphas = (1.0 - cov_6[:, None]) * base_alphas_matrix + cov_6[:, None] * panel_alpha_vec[None, :]
    total_abs = areas_arr @ eff_alphas  # shape (6,)
    mean_alpha = np.clip(total_abs / total_area, 1e-5, 0.9995)
    denom = np.maximum(-total_area * np.log(1.0 - mean_alpha) + air_term, 1e-6)
    return (k_const * volume) / denom
