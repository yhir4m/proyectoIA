"""Adquisición de condiciones hidrometeorológicas en tiempo real.

Fuentes (gratuitas, sin API key):
  - Open‑Meteo Forecast: precipitación horaria observada (7 días) y pronosticada,
    humedad del suelo.
  - Open‑Meteo Flood (GloFAS v4): caudal diario del Grijalva, pronóstico a 7 días.

El caudal GloFAS de la celda más cercana no coincide en magnitud con el
caudal aforado en la estación Gaviotas, así que se usa como ANOMALÍA respecto a
su mediana mensual histórica y se aplica a la climatología del Grijalva. Si se
dispone del caudal oficial de CONAGUA, puede capturarse manualmente
(POST /api/admin/caudal) y tiene prioridad.
"""
from __future__ import annotations

import asyncio
import logging
import statistics
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import httpx

from .config import settings
from .features import CAUDAL_BASE_MENSUAL

log = logging.getLogger("frexus.hydro")
TZ = ZoneInfo("America/Mexico_City")
DIAS_PRONOSTICO = 3

# Escenarios de simulación para demostraciones y pruebas del sistema de alertas
ESCENARIOS: dict[str, dict] = {
    "lluvias_intensas": {
        "descripcion": "Tormenta tropical con lluvias intensas sobre la ciudad",
        "lluvia_24h": 60, "lluvia_72h": 110, "lluvia_7d": 170, "pronostico_lluvia_24h": 70,
        "pronostico_lluvia_72h": 130, "humedad_suelo": 0.48, "caudal_grijalva_m3s": 1900, "tendencia_caudal_24h": 150,
    },
    "frente_frio": {
        "descripcion": "Frente frío estacionario con lluvias persistentes",
        "lluvia_24h": 45, "lluvia_72h": 110, "lluvia_7d": 230, "pronostico_lluvia_24h": 55,
        "pronostico_lluvia_72h": 120, "humedad_suelo": 0.50, "caudal_grijalva_m3s": 2600, "tendencia_caudal_24h": 220,
    },
    "creciente_rio": {
        "descripcion": "Creciente del Grijalva por desfogue de presas",
        "lluvia_24h": 15, "lluvia_72h": 45, "lluvia_7d": 170, "pronostico_lluvia_24h": 20,
        "pronostico_lluvia_72h": 55, "humedad_suelo": 0.42, "caudal_grijalva_m3s": 3700, "tendencia_caudal_24h": 420,
    },
    "evento_2007": {
        "descripcion": "Condiciones similares a la inundación de 2007",
        "lluvia_24h": 180, "lluvia_72h": 390, "lluvia_7d": 540, "pronostico_lluvia_24h": 150,
        "pronostico_lluvia_72h": 300, "humedad_suelo": 0.55, "caudal_grijalva_m3s": 5200, "tendencia_caudal_24h": 600,
    },
}

ESTADO: dict = {
    "escenario": None,         # nombre del escenario de simulación activo
    "caudal_manual": None,     # {"valor": m3/s, "fecha": iso} capturado por un operador
    "climatologia_glofas": None,
    "ultimo": None,            # últimas condiciones válidas (caché)
}


async def _get_json(client: httpx.AsyncClient, url: str, params: dict) -> dict:
    for intento in range(3):
        try:
            r = await client.get(url, params=params)
            r.raise_for_status()
            return r.json()
        except (httpx.HTTPError, ValueError) as e:
            if intento == 2:
                raise
            log.warning("Reintentando %s (%s)", url, e)
            await asyncio.sleep(1.5 * (intento + 1))
    raise RuntimeError("inalcanzable")


async def _climatologia_glofas(client: httpx.AsyncClient) -> dict[int, float]:
    """Mediana mensual del caudal GloFAS (2015‑presente) para calcular anomalías."""
    if ESTADO["climatologia_glofas"]:
        return ESTADO["climatologia_glofas"]
    hoy = date.today()
    data = await _get_json(client, "https://flood-api.open-meteo.com/v1/flood", {
        "latitude": settings.rio_lat, "longitude": settings.rio_lon, "daily": "river_discharge",
        "start_date": "2015-01-01", "end_date": (hoy - timedelta(days=30)).isoformat(),
    })
    por_mes: dict[int, list[float]] = {m: [] for m in range(1, 13)}
    for t, q in zip(data["daily"]["time"], data["daily"]["river_discharge"]):
        if q is not None:
            por_mes[int(t[5:7])].append(q)
    clim = {m: statistics.median(v) for m, v in por_mes.items() if v}
    ESTADO["climatologia_glofas"] = clim
    return clim


def _sumar(serie: list, a: int, b: int) -> float:
    return float(sum(x or 0.0 for x in serie[max(a, 0):max(b, 0)]))


async def _condiciones_reales() -> dict:
    async with httpx.AsyncClient(timeout=settings.http_timeout) as client:
        meteo, flood, clim = await asyncio.gather(
            _get_json(client, "https://api.open-meteo.com/v1/forecast", {
                "latitude": settings.lat, "longitude": settings.lon,
                "hourly": "precipitation,soil_moisture_3_to_9cm",
                "past_days": 7, "forecast_days": 7, "timezone": "America/Mexico_City",
            }),
            _get_json(client, "https://flood-api.open-meteo.com/v1/flood", {
                "latitude": settings.rio_lat, "longitude": settings.rio_lon,
                "daily": "river_discharge", "past_days": 7, "forecast_days": 7,
            }),
            _climatologia_glofas(client),
        )

    h = meteo["hourly"]
    lluvia, suelo, horas = h["precipitation"], h["soil_moisture_3_to_9cm"], h["time"]
    ahora = datetime.now(TZ).replace(minute=0, second=0, microsecond=0)
    clave = ahora.strftime("%Y-%m-%dT%H:00")
    idx = horas.index(clave) if clave in horas else len(horas) // 2

    fechas_q = flood["daily"]["time"]
    caudales = [q if q is not None else 0.0 for q in flood["daily"]["river_discharge"]]
    hoy = ahora.date().isoformat()
    iq = fechas_q.index(hoy) if hoy in fechas_q else 7

    dias = []
    for d in range(DIAS_PRONOSTICO):
        t = idx + 24 * d
        fecha = (ahora + timedelta(days=d)).date()
        mes = fecha.month
        q_glofas = caudales[min(iq + d, len(caudales) - 1)]
        q_prev = caudales[max(iq + d - 1, 0)]
        ref = clim.get(mes) or (sum(clim.values()) / len(clim))
        anomalia = q_glofas / ref if ref else 1.0
        caudal = CAUDAL_BASE_MENSUAL[mes - 1] * anomalia
        tendencia = CAUDAL_BASE_MENSUAL[mes - 1] * (q_glofas - q_prev) / ref if ref else 0.0
        humedad = next((s for s in reversed(suelo[: t + 1]) if s is not None), 0.3)
        dias.append({
            "fecha": fecha.isoformat(), "mes": mes,
            "lluvia_24h": _sumar(lluvia, t - 24, t),
            "lluvia_72h": _sumar(lluvia, t - 72, t),
            "lluvia_7d": _sumar(lluvia, t - 168, t),
            "pronostico_lluvia_24h": _sumar(lluvia, t, t + 24),
            "pronostico_lluvia_72h": _sumar(lluvia, t, t + 72),
            "humedad_suelo": float(humedad),
            "caudal_grijalva_m3s": float(min(max(caudal, 250.0), 9000.0)),
            "tendencia_caudal_24h": float(tendencia),
            "anomalia_caudal": round(anomalia, 3),
        })

    lluvia_horaria = [
        {"hora": horas[i], "mm": float(lluvia[i] or 0.0)}
        for i in range(idx, min(idx + 72, len(horas)))
    ]
    return {"fuente": "Open-Meteo (pronóstico) + GloFAS (caudal)", "dias": dias, "lluvia_horaria": lluvia_horaria}


def _aplicar_manual(cond: dict) -> dict:
    manual = ESTADO["caudal_manual"]
    if not manual:
        return cond
    base = cond["dias"][0]["caudal_grijalva_m3s"] or 1.0
    for d in cond["dias"]:
        d["caudal_grijalva_m3s"] = manual["valor"] * d["caudal_grijalva_m3s"] / base
    cond["fuente"] += " · caudal capturado por operador (CONAGUA)"
    return cond


def _condiciones_escenario(nombre: str) -> dict:
    esc = ESCENARIOS[nombre]
    hoy = datetime.now(TZ).date()
    dias = []
    for d in range(DIAS_PRONOSTICO):
        f = hoy + timedelta(days=d)
        factor = [1.0, 0.95, 0.85][d]  # el evento se atenúa ligeramente
        dia = {k: (v * factor if isinstance(v, (int, float)) and k != "humedad_suelo" else v)
               for k, v in esc.items() if k != "descripcion"}
        dia.update(fecha=f.isoformat(), mes=f.month, anomalia_caudal=None)
        dias.append(dia)
    horas = [
        {"hora": (datetime.now(TZ) + timedelta(hours=i)).strftime("%Y-%m-%dT%H:00"),
         "mm": round(esc["pronostico_lluvia_24h"] / 24 * (1.6 if 6 <= i % 24 <= 14 else 0.6), 1)}
        for i in range(72)
    ]
    return {"fuente": f"SIMULACIÓN: {esc['descripcion']}", "dias": dias, "lluvia_horaria": horas}


def _climatologia_respaldo() -> dict:
    hoy = datetime.now(TZ).date()
    dias = []
    for d in range(DIAS_PRONOSTICO):
        f = hoy + timedelta(days=d)
        dias.append({
            "fecha": f.isoformat(), "mes": f.month, "lluvia_24h": 5.0, "lluvia_72h": 15.0, "lluvia_7d": 35.0,
            "pronostico_lluvia_24h": 5.0, "pronostico_lluvia_72h": 15.0, "humedad_suelo": 0.3,
            "caudal_grijalva_m3s": float(CAUDAL_BASE_MENSUAL[f.month - 1]), "tendencia_caudal_24h": 0.0,
            "anomalia_caudal": None,
        })
    return {"fuente": "Climatología (sin conexión a fuentes)", "dias": dias, "lluvia_horaria": []}


async def obtener_condiciones() -> dict:
    """Devuelve condiciones para hoy y los próximos días, con respaldo ante fallas."""
    if ESTADO["escenario"]:
        cond = _condiciones_escenario(ESTADO["escenario"])
        cond["simulacion"] = True
    else:
        try:
            cond = _aplicar_manual(await _condiciones_reales())
            ESTADO["ultimo"] = cond
        except Exception as e:  # red caída, API cambió, etc.
            log.error("No se pudieron obtener datos en vivo: %s", e)
            cond = ESTADO["ultimo"] or _climatologia_respaldo()
            cond = {**cond, "fuente": cond["fuente"] + " · datos en caché"}
        cond["simulacion"] = False
    cond["obtenido"] = datetime.now(TZ).isoformat(timespec="seconds")
    return cond
