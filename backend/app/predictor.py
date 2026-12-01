"""Carga el modelo entrenado y calcula el riesgo por zona."""
from __future__ import annotations

import json
from functools import lru_cache

import joblib
import numpy as np

from .config import BASE_DIR
from .features import FEATURES, NIVELES, build_features, vector

ZONAS: list[dict] = json.loads((BASE_DIR / "data/zonas.json").read_text(encoding="utf-8"))["zonas"]
ZONAS_POR_ID = {z["id"]: z for z in ZONAS}


@lru_cache(maxsize=1)
def modelo():
    m = joblib.load(BASE_DIR / "model/modelo_riesgo.joblib")
    meta = json.loads((BASE_DIR / "model/modelo_meta.json").read_text(encoding="utf-8"))
    if meta["features"] != FEATURES:
        raise RuntimeError("El modelo fue entrenado con otras variables; reentrene con ml/entrenar.py")
    return m, meta


def predecir_dia(hidro: dict) -> dict[str, dict]:
    """Riesgo de todas las zonas para un día de condiciones."""
    m, _ = modelo()
    filas = [build_features(z, hidro, hidro["mes"]) for z in ZONAS]
    X = np.array([vector(f) for f in filas])
    proba = m.predict_proba(X)
    clases = list(m.classes_)
    out = {}
    for z, f, p in zip(ZONAS, filas, proba):
        probs = [0.0] * len(NIVELES)
        for c, v in zip(clases, p):
            probs[int(c)] = float(v)
        nivel = int(np.argmax(probs))
        # Índice continuo 0‑100 (valor esperado del nivel), útil para gráficas
        indice = round(100 * sum(i * v for i, v in enumerate(probs)) / (len(NIVELES) - 1), 1)
        out[z["id"]] = {
            "nivel": nivel,
            "nivel_texto": NIVELES[nivel],
            "indice": indice,
            "probabilidades": {NIVELES[i]: round(v, 4) for i, v in enumerate(probs)},
            "factores": factores_principales(f),
        }
    return out


def factores_principales(f: dict) -> list[str]:
    """Explicación legible de por qué una zona tiene su nivel de riesgo."""
    r = []
    if f["pronostico_lluvia_24h"] >= 50:
        r.append(f"Lluvia fuerte pronosticada ({f['pronostico_lluvia_24h']:.0f} mm en 24 h)")
    elif f["pronostico_lluvia_24h"] >= 20:
        r.append(f"Lluvia moderada pronosticada ({f['pronostico_lluvia_24h']:.0f} mm en 24 h)")
    if f["lluvia_72h"] >= 80:
        r.append(f"Lluvia acumulada alta ({f['lluvia_72h']:.0f} mm en 72 h)")
    if f["humedad_suelo"] >= 0.45:
        r.append("Suelo saturado: poca capacidad de absorción")
    umbral_rio = 1900 if not f["rio_carrizal"] else 900
    if f["caudal_rio_m3s"] >= umbral_rio:
        rio = "Carrizal" if f["rio_carrizal"] else "Grijalva"
        r.append(f"Caudal elevado del río {rio} ({f['caudal_rio_m3s']:.0f} m³/s)")
    if f["tendencia_caudal_24h"] > 150:
        r.append("El nivel del río va en aumento")
    if f["elevacion_m"] <= 4.5:
        r.append("Zona baja, históricamente vulnerable")
    if f["capacidad_drenaje"] <= 0.35:
        r.append("Capacidad de drenaje limitada")
    return r or ["Condiciones hidrometeorológicas normales"]
