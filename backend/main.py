"""
Akustik Yankılanma (RT60) Simülatörü & Yapay Zeka Optimizasyon API Sunucusu.
"""

from typing import Dict, Optional, Tuple

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from core.analytical import compute_analytical_rt60
from core.materials import FREQUENCY_BANDS, MATERIALS, ROOM_TARGETS, SURFACE_NAMES
from core.optimizer import run_genetic_optimization
from core.raytracer import run_ray_tracing

app = FastAPI(
    title="Akustik Yankılanma & Yapay Zeka Optimizasyon API",
    description="TÜBİTAK 2204-A Mimari Akustik Simülasyon (Sabine, Eyring, 3B Ray-Tracing) ve Genetik Algoritma Optimizasyon Sunucusu",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SurfaceMaterialsModel(BaseModel):
    north: str = Field(default="sivali_tugla")
    south: str = Field(default="sivali_tugla")
    east: str = Field(default="cift_cam")
    west: str = Field(default="sivali_tugla")
    ceiling: str = Field(default="brut_beton")
    floor: str = Field(default="masif_ahsap_parke")

    def to_dict(self) -> Dict[str, str]:
        return {
            "north": self.north,
            "south": self.south,
            "east": self.east,
            "west": self.west,
            "ceiling": self.ceiling,
            "floor": self.floor,
        }


class SimulateRequest(BaseModel):
    width: float = Field(default=8.0, ge=2.0, le=50.0, description="Oda genişliği X [m]")
    length: float = Field(default=10.0, ge=2.0, le=60.0, description="Oda uzunluğu Y [m]")
    height: float = Field(default=3.5, ge=2.0, le=20.0, description="Oda yüksekliği Z [m]")
    surfaces: SurfaceMaterialsModel = Field(default_factory=SurfaceMaterialsModel)
    source_pos: Tuple[float, float, float] = Field(default=(2.0, 2.5, 1.5))
    receiver_pos: Tuple[float, float, float] = Field(default=(6.0, 7.5, 1.2))
    n_rays: int = Field(default=1500, ge=300, le=5000)
    receiver_radius: float = Field(default=0.5, ge=0.2, le=1.5)
    temp_c: float = Field(default=20.0, ge=5.0, le=40.0)
    rel_humidity: float = Field(default=50.0, ge=15.0, le=90.0)
    panel_coverages: Optional[Dict[str, float]] = None
    panel_material_id: Optional[str] = None


class OptimizeRequest(BaseModel):
    width: float = Field(default=8.0, ge=2.0, le=50.0)
    length: float = Field(default=10.0, ge=2.0, le=60.0)
    height: float = Field(default=3.5, ge=2.0, le=20.0)
    surfaces: SurfaceMaterialsModel = Field(default_factory=SurfaceMaterialsModel)
    room_type: str = Field(default="sinif")
    custom_target_rt60: Optional[float] = Field(default=None, ge=0.2, le=3.0)
    source_pos: Optional[Tuple[float, float, float]] = None
    receiver_pos: Optional[Tuple[float, float, float]] = None
    temp_c: float = Field(default=20.0, ge=5.0, le=40.0)
    rel_humidity: float = Field(default=50.0, ge=15.0, le=90.0)


def _validate_materials(surfaces_dict: Dict[str, str], panel_id: Optional[str] = None) -> None:
    for surf in SURFACE_NAMES:
        mat_id = surfaces_dict.get(surf)
        if mat_id not in MATERIALS:
            raise HTTPException(status_code=400, detail=f"Geçersiz malzeme '{mat_id}' ({surf})")
    if panel_id is not None and panel_id not in MATERIALS:
        raise HTTPException(status_code=400, detail=f"Geçersiz akustik panel '{panel_id}'")


@app.get("/health")
def health_check():
    return {"status": "ok", "engine": "acoustic-rt60-platform", "version": "1.0.0"}


@app.get("/materials")
def list_materials():
    """Tüm yapı malzemelerini, oktav bantlarını ve mekan hedef profillerini döndürür."""
    return {
        "frequencies": FREQUENCY_BANDS,
        "surfaces": SURFACE_NAMES,
        "materials": list(MATERIALS.values()),
        "materials_map": MATERIALS,
        "room_targets": list(ROOM_TARGETS.values()),
    }


@app.post("/simulate")
def simulate_room(req: SimulateRequest):
    """Sabine, Eyring ve 3B Vektörize Işın İzleme simülasyonunu çalıştırır."""
    surfaces_dict = req.surfaces.to_dict()
    _validate_materials(surfaces_dict, req.panel_material_id)

    analytical = compute_analytical_rt60(
        width=req.width,
        length=req.length,
        height=req.height,
        surface_materials=surfaces_dict,
        panel_coverages=req.panel_coverages,
        panel_material_id=req.panel_material_id,
        temp_c=req.temp_c,
        rel_humidity=req.rel_humidity,
    )

    raytracing = run_ray_tracing(
        width=req.width,
        length=req.length,
        height=req.height,
        surface_materials=surfaces_dict,
        source_pos=req.source_pos,
        receiver_pos=req.receiver_pos,
        n_rays=req.n_rays,
        receiver_radius=req.receiver_radius,
        panel_coverages=req.panel_coverages,
        panel_material_id=req.panel_material_id,
        temp_c=req.temp_c,
        rel_humidity=req.rel_humidity,
    )

    return {
        "room": {
            "width": req.width,
            "length": req.length,
            "height": req.height,
            "surfaces": surfaces_dict,
        },
        "analytical": analytical,
        "raytracing": raytracing,
    }


@app.post("/optimize")
def optimize_room(req: OptimizeRequest):
    """Genetik Algoritma ile mekan amacına uygun akustik panel optimizasyonu yapar."""
    surfaces_dict = req.surfaces.to_dict()
    _validate_materials(surfaces_dict)

    result = run_genetic_optimization(
        width=req.width,
        length=req.length,
        height=req.height,
        surface_materials=surfaces_dict,
        room_type=req.room_type,
        custom_target_rt60=req.custom_target_rt60,
        source_pos=req.source_pos,
        receiver_pos=req.receiver_pos,
        temp_c=req.temp_c,
        rel_humidity=req.rel_humidity,
    )
    return result
