"""
Mimari Akustik Malzeme Kütüphanesi ve Mekan Hedef Profilleri.

6 standart oktav bandı (125, 250, 500, 1000, 2000, 4000 Hz) için
literatür (Cox & D'Antonio, Kuttruff, Everest & Pohlmann, ISO 354)
tabanlı gerçekçi ses yutma katsayıları (alpha).
"""

from typing import Dict, List, TypedDict

FREQUENCY_BANDS: List[int] = [125, 250, 500, 1000, 2000, 4000]
SURFACE_NAMES: List[str] = ["north", "south", "east", "west", "ceiling", "floor"]
TREATABLE_SURFACES: List[str] = ["north", "south", "east", "west", "ceiling"]


class MaterialInfo(TypedDict):
    id: str
    name: str
    category: str
    description: str
    absorption: Dict[int, float]
    color: str
    roughness: float
    metalness: float
    cost_per_m2: float  # TL / m^2 (göreceli mühendislik maliyeti)
    is_treatment_panel: bool
    scattering: float  # Varsayılan yüzey saçılım katsayısı


MATERIALS: Dict[str, MaterialInfo] = {
    "brut_beton": {
        "id": "brut_beton",
        "name": "Brüt Beton",
        "category": "Yapısal",
        "description": "Düzgün kalıplı, boyasız sert beton yüzey. Düşük ses yutumu sağlar.",
        "absorption": {125: 0.01, 250: 0.01, 500: 0.02, 1000: 0.02, 2000: 0.02, 4000: 0.03},
        "color": "#6b7280",
        "roughness": 0.85,
        "metalness": 0.05,
        "cost_per_m2": 0.0,
        "is_treatment_panel": False,
        "scattering": 0.10,
    },
    "sivali_tugla": {
        "id": "sivali_tugla",
        "name": "Sıvalı Tuğla",
        "category": "Yapısal",
        "description": "Çimento-kireç sıvalı ve boyalı klasik tuğla duvar.",
        "absorption": {125: 0.02, 250: 0.02, 500: 0.03, 1000: 0.04, 2000: 0.05, 4000: 0.05},
        "color": "#9ca3af",
        "roughness": 0.78,
        "metalness": 0.02,
        "cost_per_m2": 0.0,
        "is_treatment_panel": False,
        "scattering": 0.12,
    },
    "cift_cam": {
        "id": "cift_cam",
        "name": "Çift Cam",
        "category": "Yapısal",
        "description": "4+12+4 mm ısıcam pencere yüzeyi. Alçak frekansta panel rezonansı ile kısmen yutucudur.",
        "absorption": {125: 0.10, 250: 0.07, 500: 0.05, 1000: 0.03, 2000: 0.02, 4000: 0.02},
        "color": "#38bdf8",
        "roughness": 0.12,
        "metalness": 0.25,
        "cost_per_m2": 0.0,
        "is_treatment_panel": False,
        "scattering": 0.05,
    },
    "masif_ahsap_parke": {
        "id": "masif_ahsap_parke",
        "name": "Masif Ahşap Parke",
        "category": "Zemin / Kaplama",
        "description": "Hava boşluklu veya şap üzeri masif ahşap kaplama.",
        "absorption": {125: 0.15, 250: 0.11, 500: 0.10, 1000: 0.07, 2000: 0.06, 4000: 0.07},
        "color": "#925c37",
        "roughness": 0.55,
        "metalness": 0.05,
        "cost_per_m2": 0.0,
        "is_treatment_panel": False,
        "scattering": 0.15,
    },
    "hali": {
        "id": "hali",
        "name": "Halı (Kalın Keçeli)",
        "category": "Zemin / Kaplama",
        "description": "Keçe tabanlı kalın duvar-duvara halı. Orta ve yüksek frekanslarda etkili yutum.",
        "absorption": {125: 0.08, 250: 0.24, 500: 0.57, 1000: 0.69, 2000: 0.71, 4000: 0.73},
        "color": "#475569",
        "roughness": 0.95,
        "metalness": 0.0,
        "cost_per_m2": 650.0,
        "is_treatment_panel": False,
        "scattering": 0.25,
    },
    "akustik_melamin_sunger": {
        "id": "akustik_melamin_sunger",
        "name": "Akustik Melamin Sünger",
        "category": "Akustik Panel",
        "description": "50 mm açık hücreli melamin akustik köpük panel. Yüksek orta-üst frekans yutumu.",
        "absorption": {125: 0.20, 250: 0.55, 500: 0.85, 1000: 0.95, 2000: 0.95, 4000: 0.92},
        "color": "#0ea5e9",
        "roughness": 0.92,
        "metalness": 0.0,
        "cost_per_m2": 850.0,
        "is_treatment_panel": True,
        "scattering": 0.35,
    },
    "delikli_alcipan": {
        "id": "delikli_alcipan",
        "name": "Delikli Alçıpan",
        "category": "Akustik Panel",
        "description": "Mineral yün arkalıklı perfore akustik alçıpan (Helmholtz rezonatör etkili).",
        "absorption": {125: 0.35, 250: 0.60, 500: 0.75, 1000: 0.65, 2000: 0.50, 4000: 0.45},
        "color": "#a78bfa",
        "roughness": 0.70,
        "metalness": 0.0,
        "cost_per_m2": 1100.0,
        "is_treatment_panel": True,
        "scattering": 0.30,
    },
    "tasyunu_tavan_paneli": {
        "id": "tasyunu_tavan_paneli",
        "name": "Taşyünü Tavan Paneli",
        "category": "Akustik Panel",
        "description": "40 mm yoğun taşyünü asma akustik panel (200 mm plenum boşluklu). Geniş bantlı yutum.",
        "absorption": {125: 0.45, 250: 0.70, 500: 0.85, 1000: 0.90, 2000: 0.85, 4000: 0.80},
        "color": "#10b981",
        "roughness": 0.88,
        "metalness": 0.0,
        "cost_per_m2": 950.0,
        "is_treatment_panel": True,
        "scattering": 0.30,
    },
    "kumas_kapli_koltuk": {
        "id": "kumas_kapli_koltuk",
        "name": "Kumaş Kaplı Koltuk (Seyirci Alanı)",
        "category": "Mobilya / Donatı",
        "description": "Orta yoğunluklu kumaş döşemeli oditoryum/konferans koltuk alanı.",
        "absorption": {125: 0.44, 250: 0.60, 500: 0.77, 1000: 0.89, 2000: 0.82, 4000: 0.70},
        "color": "#be123c",
        "roughness": 0.90,
        "metalness": 0.0,
        "cost_per_m2": 0.0,
        "is_treatment_panel": False,
        "scattering": 0.45,
    },
    "perde": {
        "id": "perde",
        "name": "Ağır Akustik Perde",
        "category": "Akustik Panel",
        "description": "Duvara 15 cm mesafede pileli ağır kadife akustik perde.",
        "absorption": {125: 0.14, 250: 0.35, 500: 0.55, 1000: 0.72, 2000: 0.70, 4000: 0.65},
        "color": "#f59e0b",
        "roughness": 0.92,
        "metalness": 0.0,
        "cost_per_m2": 720.0,
        "is_treatment_panel": True,
        "scattering": 0.35,
    },
    "ahsap_akustik_panel": {
        "id": "ahsap_akustik_panel",
        "name": "Ahşap Çıtalı Akustik Panel",
        "category": "Akustik Panel",
        "description": "Akustik keçe tabanlı dekoratif ahşap çıtalı duvar paneli. Dengeli orta frekans yutumu.",
        "absorption": {125: 0.25, 250: 0.50, 500: 0.75, 1000: 0.80, 2000: 0.70, 4000: 0.60},
        "color": "#d97706",
        "roughness": 0.65,
        "metalness": 0.05,
        "cost_per_m2": 1350.0,
        "is_treatment_panel": True,
        "scattering": 0.40,
    },
    "standart_alcipan": {
        "id": "standart_alcipan",
        "name": "Standart Boyalı Alçıpan",
        "category": "Yapısal",
        "description": "12.5 mm metal karkas üzerine standart alçıpan bölme duvar.",
        "absorption": {125: 0.29, 250: 0.10, 500: 0.05, 1000: 0.04, 2000: 0.07, 4000: 0.09},
        "color": "#cbd5e1",
        "roughness": 0.72,
        "metalness": 0.0,
        "cost_per_m2": 0.0,
        "is_treatment_panel": False,
        "scattering": 0.10,
    },
}


ROOM_TARGETS: Dict[str, Dict] = {
    "sinif": {
        "id": "sinif",
        "name": "Sınıf / Derslik",
        "target_rt60": 0.60,
        "min_rt60": 0.50,
        "max_rt60": 0.70,
        "standard": "DIN 18041 / ANSI S12.60",
        "description": "Konuşma anlaşılırlığı (STI) için optimize edilmiş eğitim mekanı.",
    },
    "konferans_salonu": {
        "id": "konferans_salonu",
        "name": "Konferans Salonu",
        "target_rt60": 0.90,
        "min_rt60": 0.80,
        "max_rt60": 1.05,
        "standard": "ISO 3382-1",
        "description": "Geniş izleyici kitlesi için net konuşma ve sunum akustiği.",
    },
    "kayit_studyosu": {
        "id": "kayit_studyosu",
        "name": "Kayıt Stüdyosu",
        "target_rt60": 0.35,
        "min_rt60": 0.25,
        "max_rt60": 0.45,
        "standard": "EBU Tech 3276 / ITU-R BS.1116",
        "description": "Yüksek sönümlü, erken yansımaları kontrollü profesyonel kayıt/miksaj odası.",
    },
    "spor_salonu": {
        "id": "spor_salonu",
        "name": "Kapalı Spor Salonu",
        "target_rt60": 1.50,
        "min_rt60": 1.30,
        "max_rt60": 1.70,
        "standard": "DIN 18041 (Grup B)",
        "description": "Büyük hacimli spor alanlarında gürültü ve uğultu kontrolü.",
    },
    "ofis": {
        "id": "ofis",
        "name": "Açık Ofis / Çalışma Alanı",
        "target_rt60": 0.50,
        "min_rt60": 0.40,
        "max_rt60": 0.60,
        "standard": "ISO 3382-3",
        "description": "Ses mahremiyeti ve dikkat dağınıklığını önleyen ofis akustiği.",
    },
    "konser_salonu": {
        "id": "konser_salonu",
        "name": "Oda Müziği / Konser Salonu",
        "target_rt60": 1.40,
        "min_rt60": 1.25,
        "max_rt60": 1.60,
        "standard": "Beranek / ISO 3382-1",
        "description": "Zengin tını ve sıcak yankılanma sunan akustik müzik mekanı.",
    },
}


def get_material(material_id: str) -> MaterialInfo:
    if material_id not in MATERIALS:
        raise ValueError(f"Bilinmeyen malzeme kimliği: '{material_id}'")
    return MATERIALS[material_id]


def get_treatment_panels() -> List[MaterialInfo]:
    return [m for m in MATERIALS.values() if m["is_treatment_panel"]]


def get_absorption_vector(material_id: str) -> List[float]:
    mat = get_material(material_id)
    return [mat["absorption"][f] for f in FREQUENCY_BANDS]
