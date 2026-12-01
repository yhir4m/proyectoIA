"""Ingeniería de características compartida por el entrenamiento (ml/) y la API (backend/).

Mantener una sola definición garantiza que el modelo reciba en producción
exactamente las mismas variables, en el mismo orden, con las que fue entrenado.
"""
from __future__ import annotations

import math
from typing import Mapping

# Variables hidrometeorológicas dinámicas (cambian con el tiempo)
DYNAMIC_FEATURES = [
    "lluvia_24h",              # mm observados últimas 24 h
    "lluvia_72h",              # mm observados últimas 72 h
    "lluvia_7d",               # mm observados últimos 7 días
    "pronostico_lluvia_24h",   # mm pronosticados próximas 24 h
    "pronostico_lluvia_72h",   # mm pronosticados próximas 72 h
    "humedad_suelo",           # m3/m3 (0.05 – 0.55)
    "caudal_rio_m3s",          # caudal estimado del río que afecta a la zona
    "tendencia_caudal_24h",    # cambio de caudal en 24 h (m3/s)
]

# Variables estáticas de la zona (vulnerabilidad física)
STATIC_FEATURES = [
    "elevacion_m",
    "dist_rio_m",
    "capacidad_drenaje",
    "inundaciones_hist",
    "cerca_laguna",
    "rio_carrizal",          # 1 si la zona depende del río Carrizal
]

TEMPORAL_FEATURES = ["mes_sin", "mes_cos"]

FEATURES = DYNAMIC_FEATURES + STATIC_FEATURES + TEMPORAL_FEATURES

# El Carrizal es un brazo del Mezcalapa-Grijalva regulado por la estructura
# de control "El Macayo"; se aproxima como fracción del caudal principal.
FACTOR_CAUDAL_RIO = {"Grijalva": 1.0, "Carrizal": 0.45}

NIVELES = ["Bajo", "Moderado", "Alto", "Muy alto"]

# Caudal base (climatológico) aproximado del Grijalva en Villahermosa, m3/s, ene..dic
CAUDAL_BASE_MENSUAL = [900, 800, 700, 650, 650, 800, 950, 1050, 1300, 1450, 1300, 1050]


def caudal_para_zona(caudal_grijalva: float, rio: str) -> float:
    return caudal_grijalva * FACTOR_CAUDAL_RIO.get(rio, 1.0)


def build_features(zona: Mapping, hidro: Mapping, mes: int) -> dict:
    """Construye el vector de características para una zona.

    `hidro` contiene las variables dinámicas a nivel cuenca/ciudad; el caudal
    se recibe para el Grijalva y se ajusta al río que afecta a la zona.
    """
    factor = FACTOR_CAUDAL_RIO.get(zona["rio"], 1.0)
    row = {
        "lluvia_24h": float(hidro["lluvia_24h"]),
        "lluvia_72h": float(hidro["lluvia_72h"]),
        "lluvia_7d": float(hidro["lluvia_7d"]),
        "pronostico_lluvia_24h": float(hidro["pronostico_lluvia_24h"]),
        "pronostico_lluvia_72h": float(hidro["pronostico_lluvia_72h"]),
        "humedad_suelo": float(hidro["humedad_suelo"]),
        "caudal_rio_m3s": float(hidro["caudal_grijalva_m3s"]) * factor,
        "tendencia_caudal_24h": float(hidro["tendencia_caudal_24h"]) * factor,
        "elevacion_m": float(zona["elevacion_m"]),
        "dist_rio_m": float(zona["dist_rio_m"]),
        "capacidad_drenaje": float(zona["capacidad_drenaje"]),
        "inundaciones_hist": float(zona["inundaciones_hist"]),
        "cerca_laguna": float(zona["cerca_laguna"]),
        "rio_carrizal": 1.0 if zona["rio"] == "Carrizal" else 0.0,
        "mes_sin": math.sin(2 * math.pi * mes / 12),
        "mes_cos": math.cos(2 * math.pi * mes / 12),
    }
    return row


def vector(row: Mapping) -> list[float]:
    return [row[f] for f in FEATURES]
