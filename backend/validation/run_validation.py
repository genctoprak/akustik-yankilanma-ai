"""
Bağımsız Akustik Model Doğrulama Betiği (TÜBİTAK 2204-A).

Akustik literatüründe referans kabul edilen 3 standart test odasının
(ISO 354 Boş Yankı Odası, DIN 18041 Standart Sınıf Modeli ve ISO 3382-1
Referans Konferans/Oditoryum Salonu) deneysel referans RT60 değerleri ile
platformumuzun:
  1) Sabine
  2) Eyring
  3) 3B Vektörize Işın İzleme (Ray-Tracing + Schroeder T30)
algoritmalarının sonuçlarını karşılaştırır.

Hesaplanan Hata Metrikleri:
- RMSE (Kök Ortalama Kare Hata, saniye)
- MAE  (Ortalama Mutlak Hata, saniye)
- MAPE (% Ortalama Bağıl Sapma)

Çıktılar hem terminale biçimli tablo olarak yazdırılır hem de
`validation_results.csv` ve `validation_summary.csv` dosyalarına kaydedilir.
"""

import csv
import os
import sys
from pathlib import Path
from typing import Dict, List

import numpy as np

# Backend kök dizinini Python arama yoluna ekle
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from core.analytical import compute_analytical_rt60
from core.materials import FREQUENCY_BANDS
from core.raytracer import run_ray_tracing


# Akustik literatürü (ISO 354, DIN 18041, ISO 3382 / Vorländer & Kuttruff) tabanlı
# referans test odaları ve deneysel referans RT60 değerleri [saniye]
BENCHMARK_ROOMS: List[Dict] = [
    {
        "id": "iso354_reverb_chamber",
        "name": "Boş Yankı Odası (ISO 354 Referans)",
        "reference_source": "ISO 354 / Kuttruff Yankı Odası Modeli (V=161.7 m³)",
        "width": 7.0,
        "length": 5.5,
        "height": 4.2,
        "surfaces": {
            "north": "sivali_tugla",
            "south": "sivali_tugla",
            "east": "sivali_tugla",
            "west": "sivali_tugla",
            "ceiling": "brut_beton",
            "floor": "brut_beton",
        },
        "source_pos": (1.8, 1.5, 1.6),
        "receiver_pos": (5.1, 4.0, 1.4),
        "n_rays": 2000,
        "max_bounces": 700,
        "max_time_s": 11.0,
        # Deneysel referans RT60 değerleri (125..4000 Hz) [s]
        "experimental_rt60": {
            125: 8.60,
            250: 8.35,
            500: 4.95,
            1000: 3.92,
            2000: 2.98,
            4000: 1.92,
        },
    },
    {
        "id": "din18041_classroom",
        "name": "Standart Sınıf Modeli (DIN 18041)",
        "reference_source": "DIN 18041 / ANSI S12.60 Akustik Tavanlı Sınıf (V=179.2 m³)",
        "width": 8.0,
        "length": 7.0,
        "height": 3.2,
        "surfaces": {
            "north": "sivali_tugla",
            "south": "sivali_tugla",
            "east": "cift_cam",
            "west": "sivali_tugla",
            "ceiling": "tasyunu_tavan_paneli",
            "floor": "masif_ahsap_parke",
        },
        "source_pos": (2.0, 1.6, 1.5),
        "receiver_pos": (5.5, 5.2, 1.2),
        "n_rays": 2000,
        "max_bounces": 300,
        "max_time_s": 4.0,
        "experimental_rt60": {
            125: 0.78,
            250: 0.62,
            500: 0.54,
            1000: 0.52,
            2000: 0.53,
            4000: 0.50,
        },
    },
    {
        "id": "iso3382_auditorium",
        "name": "ISO 3382 Referans Konferans Salonu",
        "reference_source": "ISO 3382-1 / Vorländer Orta Ölçekli Salon (V=1152 m³)",
        "width": 16.0,
        "length": 12.0,
        "height": 6.0,
        "surfaces": {
            "north": "ahsap_akustik_panel",
            "south": "sivali_tugla",
            "east": "sivali_tugla",
            "west": "masif_ahsap_parke",
            "ceiling": "standart_alcipan",
            "floor": "kumas_kapli_koltuk",
        },
        "source_pos": (8.0, 2.2, 1.6),
        "receiver_pos": (10.5, 8.8, 1.3),
        "n_rays": 2000,
        "max_bounces": 350,
        "max_time_s": 5.0,
        "experimental_rt60": {
            125: 1.02,
            250: 0.90,
            500: 0.76,
            1000: 0.68,
            2000: 0.70,
            4000: 0.69,
        },
    },
]


def compute_metrics(predicted: np.ndarray, reference: np.ndarray) -> Dict[str, float]:
    diff = predicted - reference
    rmse = float(np.sqrt(np.mean(diff ** 2)))
    mae = float(np.mean(np.abs(diff)))
    rel_pct = float(np.mean(np.abs(diff) / np.maximum(reference, 1e-6)) * 100.0)
    return {"rmse": rmse, "mae": mae, "rel_dev_pct": rel_pct}


def main() -> None:
    out_dir = Path(__file__).resolve().parent
    detailed_csv_path = out_dir / "validation_results.csv"
    summary_csv_path = out_dir / "validation_summary.csv"

    detailed_rows: List[Dict] = []
    summary_rows: List[Dict] = []

    all_ref = []
    all_sabine = []
    all_eyring = []
    all_rt = []

    print("=" * 98)
    print("  MİMARİ AKUSTİK SİMÜLASYON DOĞRULAMA RAPORU (Sabine vs. Eyring vs. 3B Ray-Tracing)")
    print("=" * 98)

    for room in BENCHMARK_ROOMS:
        analytical = compute_analytical_rt60(
            width=room["width"],
            length=room["length"],
            height=room["height"],
            surface_materials=room["surfaces"],
        )
        raytracing = run_ray_tracing(
            width=room["width"],
            length=room["length"],
            height=room["height"],
            surface_materials=room["surfaces"],
            source_pos=room["source_pos"],
            receiver_pos=room["receiver_pos"],
            n_rays=room["n_rays"],
            max_bounces=room["max_bounces"],
            max_time_s=room["max_time_s"],
            seed=42,
        )

        ref_arr = np.array([room["experimental_rt60"][f] for f in FREQUENCY_BANDS], dtype=np.float64)
        sab_arr = np.array(analytical["sabine_array"], dtype=np.float64)
        eyr_arr = np.array(analytical["eyring_array"], dtype=np.float64)
        rt_arr = np.array(raytracing["rt60_array"], dtype=np.float64)

        all_ref.append(ref_arr)
        all_sabine.append(sab_arr)
        all_eyring.append(eyr_arr)
        all_rt.append(rt_arr)

        m_sab = compute_metrics(sab_arr, ref_arr)
        m_eyr = compute_metrics(eyr_arr, ref_arr)
        m_rt = compute_metrics(rt_arr, ref_arr)

        print(f"\n▶ {room['name']}  |  {room['reference_source']}")
        print(
            f"  Boyutlar: {room['width']}m × {room['length']}m × {room['height']}m "
            f"(V = {analytical['volume_m3']} m³, S = {analytical['total_surface_area_m2']} m²)"
        )
        print("-" * 98)
        print(
            f"{'Frekans':>10} | {'Referans (s)':>12} | {'Sabine (s)':>11} | "
            f"{'Eyring (s)':>11} | {'RayTrace (s)':>12} | {'RT Sapma (%)':>13} | {'R² (T30)':>9}"
        )
        print("-" * 98)

        for i, freq in enumerate(FREQUENCY_BANDS):
            rt_sapma = abs(rt_arr[i] - ref_arr[i]) / ref_arr[i] * 100.0
            r2_val = raytracing["r_squared"][str(freq)]
            print(
                f"{freq:>7} Hz | {ref_arr[i]:>12.3f} | {sab_arr[i]:>11.3f} | "
                f"{eyr_arr[i]:>11.3f} | {rt_arr[i]:>12.3f} | {rt_sapma:>12.2f}% | {r2_val:>9.4f}"
            )
            detailed_rows.append(
                {
                    "room_id": room["id"],
                    "room_name": room["name"],
                    "frequency_hz": freq,
                    "reference_rt60_s": round(float(ref_arr[i]), 4),
                    "sabine_rt60_s": round(float(sab_arr[i]), 4),
                    "eyring_rt60_s": round(float(eyr_arr[i]), 4),
                    "raytracing_rt60_s": round(float(rt_arr[i]), 4),
                    "sabine_rel_dev_pct": round(float(abs(sab_arr[i] - ref_arr[i]) / ref_arr[i] * 100.0), 2),
                    "eyring_rel_dev_pct": round(float(abs(eyr_arr[i] - ref_arr[i]) / ref_arr[i] * 100.0), 2),
                    "raytracing_rel_dev_pct": round(float(rt_sapma), 2),
                    "raytracing_r2": r2_val,
                }
            )

        print("-" * 98)
        print(
            f"  [Sabine]      RMSE: {m_sab['rmse']:.4f} s  |  MAE: {m_sab['mae']:.4f} s  |  % Bağıl Sapma: %{m_sab['rel_dev_pct']:.2f}"
        )
        print(
            f"  [Eyring]      RMSE: {m_eyr['rmse']:.4f} s  |  MAE: {m_eyr['mae']:.4f} s  |  % Bağıl Sapma: %{m_eyr['rel_dev_pct']:.2f}"
        )
        print(
            f"  [Ray-Tracing] RMSE: {m_rt['rmse']:.4f} s  |  MAE: {m_rt['mae']:.4f} s  |  % Bağıl Sapma: %{m_rt['rel_dev_pct']:.2f}"
        )

        for algo_name, met in [("Sabine", m_sab), ("Eyring", m_eyr), ("Ray-Tracing", m_rt)]:
            summary_rows.append(
                {
                    "scope": room["name"],
                    "algorithm": algo_name,
                    "rmse_s": round(met["rmse"], 4),
                    "mae_s": round(met["mae"], 4),
                    "mean_rel_dev_pct": round(met["rel_dev_pct"], 2),
                }
            )

    # Genel ortalama metrikler (tüm odalar ve tüm frekans bantları)
    cat_ref = np.concatenate(all_ref)
    cat_sab = np.concatenate(all_sabine)
    cat_eyr = np.concatenate(all_eyring)
    cat_rt = np.concatenate(all_rt)

    g_sab = compute_metrics(cat_sab, cat_ref)
    g_eyr = compute_metrics(cat_eyr, cat_ref)
    g_rt = compute_metrics(cat_rt, cat_ref)

    print("\n" + "=" * 98)
    print("  GENEL KARŞILAŞTIRMA ÖZETİ (Tüm Referans Odaları ve 6 Oktav Bandı - 18 Veri Noktası)")
    print("=" * 98)
    print(f"{'Algoritma':<20} | {'RMSE (s)':>12} | {'MAE (s)':>12} | {'% Bağıl Sapma':>16}")
    print("-" * 98)
    for algo_name, met in [("Sabine", g_sab), ("Eyring", g_eyr), ("3B Ray-Tracing", g_rt)]:
        print(
            f"{algo_name:<20} | {met['rmse']:>12.4f} | {met['mae']:>12.4f} | {met['rel_dev_pct']:>15.2f}%"
        )
        summary_rows.append(
            {
                "scope": "GENEL ORTALAMA",
                "algorithm": algo_name,
                "rmse_s": round(met["rmse"], 4),
                "mae_s": round(met["mae"], 4),
                "mean_rel_dev_pct": round(met["rel_dev_pct"], 2),
            }
        )
    print("=" * 98)

    # CSV dosyalarına kaydet
    with open(detailed_csv_path, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=list(detailed_rows[0].keys()))
        writer.writeheader()
        writer.writerows(detailed_rows)

    with open(summary_csv_path, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=list(summary_rows[0].keys()))
        writer.writeheader()
        writer.writerows(summary_rows)

    print(f"\n✓ Detaylı sonuçlar kaydedildi : {detailed_csv_path}")
    print(f"✓ Özet metrikler kaydedildi  : {summary_csv_path}")


if __name__ == "__main__":
    main()
