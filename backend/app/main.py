"""API de FREXUS — Alerta temprana de inundaciones para Villahermosa."""
from __future__ import annotations

import asyncio
import logging
import math
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

from . import db, hydro, service
from .config import BASE_DIR, settings
from .predictor import ZONAS, ZONAS_POR_ID, modelo
from .recomendaciones import CONTACTOS, RECOMENDACIONES

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_db()
    modelo()  # falla temprano si el modelo no existe o no coincide
    tarea = None
    if settings.scheduler_enabled:
        tarea = asyncio.create_task(service.ciclo_periodico(settings.eval_interval_min))
    yield
    if tarea:
        tarea.cancel()


app = FastAPI(
    title="FREXUS API",
    description="Alerta temprana de inundaciones por zona para Villahermosa, Tabasco.",
    version="1.0.0",
    lifespan=lifespan,
)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["*"], allow_headers=["*"])


def requiere_admin(x_admin_token: str = Header(default="")) -> None:
    if x_admin_token != settings.admin_token:
        raise HTTPException(401, "Token de administrador inválido")


async def _snap() -> dict:
    return await service.snapshot(max_edad_min=settings.eval_interval_min * 2)


def _resumen_zona(z: dict, snap: dict) -> dict:
    hoy = snap["pronostico"][0]["zonas"][z["id"]]
    return {
        **{k: z[k] for k in ("id", "nombre", "lat", "lon", "radio_m", "rio")},
        "nivel": hoy["nivel"], "nivel_texto": hoy["nivel_texto"], "indice": hoy["indice"],
        "pronostico": [
            {"fecha": d["fecha"], "nivel": d["zonas"][z["id"]]["nivel"], "indice": d["zonas"][z["id"]]["indice"]}
            for d in snap["pronostico"]
        ],
    }


def _meta(snap: dict) -> dict:
    return {k: snap[k] for k in ("evaluado", "fuente", "simulacion", "escenario")}


# ------------------------------------------------------------------ públicos
@app.get("/api/salud")
def salud():
    return {"ok": True}


@app.get("/api/estado")
async def estado():
    snap = await _snap()
    _, meta = modelo()
    niveles = [d["nivel"] for d in snap["pronostico"][0]["zonas"].values()]
    return {
        **_meta(snap),
        "nivel_maximo": max(niveles),
        "zonas_en_riesgo": sum(n >= 2 for n in niveles),
        "total_zonas": len(niveles),
        "dispositivos": db.contar_dispositivos(),
        "modelo": {"algoritmo": meta["algoritmo"], "entrenado": meta["entrenado"], "metricas": meta["metricas"]},
    }


@app.get("/api/zonas")
async def zonas():
    snap = await _snap()
    return {**_meta(snap), "zonas": [_resumen_zona(z, snap) for z in ZONAS]}


@app.get("/api/zonas/cercana")
async def zona_cercana(lat: float = Query(..., ge=-90, le=90), lon: float = Query(..., ge=-180, le=180)):
    def dist(z):  # haversine en metros
        p1, p2 = math.radians(lat), math.radians(z["lat"])
        dp, dl = p2 - p1, math.radians(z["lon"] - lon)
        a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
        return 6371000 * 2 * math.asin(math.sqrt(a))
    z = min(ZONAS, key=dist)
    d = dist(z)
    return {"zona_id": z["id"], "nombre": z["nombre"], "distancia_m": round(d), "dentro_cobertura": d < 5000}


@app.get("/api/zonas/{zona_id}")
async def zona_detalle(zona_id: str):
    z = ZONAS_POR_ID.get(zona_id)
    if not z:
        raise HTTPException(404, "Zona no encontrada")
    snap = await _snap()
    hoy = snap["pronostico"][0]
    pred = hoy["zonas"][zona_id]
    c = hoy["condiciones"]
    return {
        **_meta(snap),
        "zona": z,
        "prediccion": pred,
        "pronostico": [{"fecha": d["fecha"], **d["zonas"][zona_id]} for d in snap["pronostico"]],
        "condiciones": {
            "lluvia_24h": round(c["lluvia_24h"], 1),
            "lluvia_72h": round(c["lluvia_72h"], 1),
            "pronostico_lluvia_24h": round(c["pronostico_lluvia_24h"], 1),
            "pronostico_lluvia_72h": round(c["pronostico_lluvia_72h"], 1),
            "humedad_suelo": round(c["humedad_suelo"], 3),
            "caudal_grijalva_m3s": round(c["caudal_grijalva_m3s"]),
        },
        "lluvia_horaria": snap["lluvia_horaria"],
        "recomendaciones": RECOMENDACIONES[pred["nivel"]],
    }


@app.get("/api/alertas")
def listar_alertas(zonas: str | None = None, limite: int = Query(50, ge=1, le=200)):
    ids = [z for z in (zonas or "").split(",") if z]
    return {"alertas": db.listar_alertas(ids or None, limite)}


@app.get("/api/recomendaciones")
def recomendaciones():
    return {"niveles": RECOMENDACIONES, "contactos": CONTACTOS}


@app.get("/api/modelo")
def info_modelo():
    _, meta = modelo()
    return meta


class Dispositivo(BaseModel):
    token: str = Field(..., min_length=10, max_length=255)
    zonas: list[str] = Field(default_factory=list, max_length=len(ZONAS))
    umbral: int = Field(2, ge=1, le=3)
    plataforma: str | None = Field(None, max_length=20)


@app.post("/api/dispositivos")
def registrar_dispositivo(d: Dispositivo):
    invalidas = [z for z in d.zonas if z not in ZONAS_POR_ID]
    if invalidas:
        raise HTTPException(422, f"Zonas desconocidas: {invalidas}")
    db.guardar_dispositivo(d.token, d.zonas, d.umbral, d.plataforma)
    return {"ok": True}


@app.delete("/api/dispositivos/{token}")
def baja_dispositivo(token: str):
    db.eliminar_dispositivo(token)
    return {"ok": True}


# ------------------------------------------------------------------ operación
@app.post("/api/tareas/evaluar", dependencies=[Depends(requiere_admin)])
async def tarea_evaluar():
    """Para Cloud Scheduler / cron en la nube."""
    snap = await service.evaluar()
    return {**_meta(snap), "alertas_generadas": snap["alertas_generadas"]}


class Simulacion(BaseModel):
    escenario: str | None = None


@app.get("/api/admin/escenarios")
def escenarios():
    return {"activo": hydro.ESTADO["escenario"],
            "escenarios": {k: v["descripcion"] for k, v in hydro.ESCENARIOS.items()}}


@app.post("/api/admin/simulacion", dependencies=[Depends(requiere_admin)])
async def simular(s: Simulacion):
    if s.escenario and s.escenario not in hydro.ESCENARIOS:
        raise HTTPException(422, f"Escenario desconocido. Opciones: {list(hydro.ESCENARIOS)}")
    hydro.ESTADO["escenario"] = s.escenario
    snap = await service.evaluar()
    return {**_meta(snap), "alertas_generadas": snap["alertas_generadas"]}


class Caudal(BaseModel):
    valor: float | None = Field(None, gt=0, lt=20000)


@app.post("/api/admin/caudal", dependencies=[Depends(requiere_admin)])
async def caudal_manual(c: Caudal):
    """Captura del caudal oficial del Grijalva (p. ej. boletín CONAGUA, estación Gaviotas)."""
    hydro.ESTADO["caudal_manual"] = {"valor": c.valor} if c.valor else None
    snap = await service.evaluar()
    return {**_meta(snap), "alertas_generadas": snap["alertas_generadas"]}


@app.get("/", response_class=HTMLResponse)
def panel():
    return (BASE_DIR / "static/panel.html").read_text(encoding="utf-8")
