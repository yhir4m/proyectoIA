"""Genera un conjunto de datos histórico hidrometeorológico para Villahermosa.

IMPORTANTE: los datos son SINTÉTICOS pero con base física. Reproducen la
climatología de Villahermosa (≈2,200 mm/año, temporada de lluvias jun–nov,
frentes fríos oct–ene), la respuesta del río Grijalva (incluidas descargas de
la presa Peñitas) y eventos extremos tipo 2007 y 2020. Sirven para construir y
validar el pipeline. Para un uso real, sustitúyalos por datos de:
  - CONAGUA / SMN: estaciones climatológicas (lluvia diaria) — base CLICOM
  - CONAGUA BANDAS: estaciones hidrométricas (Gaviotas, Porvenir, González)
  - Open‑Meteo Historical API (ERA5) para lluvia y humedad de suelo
  - Atlas de Riesgo de Villahermosa / Protección Civil Tabasco (etiquetas)
con el mismo esquema de columnas (ver features.FEATURES y la columna 'riesgo').

Uso:  python ml/generar_datos.py  ->  ml/data/historico_villahermosa.csv
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.features import CAUDAL_BASE_MENSUAL, FACTOR_CAUDAL_RIO, build_features  # noqa: E402

RNG = np.random.default_rng(42)
ZONAS = json.loads((ROOT / "backend/app/data/zonas.json").read_text())["zonas"]
OUT = ROOT / "ml/data/historico_villahermosa.csv"

# Climatología mensual aproximada (Villahermosa): prob. de día lluvioso y mm medios por día lluvioso
P_LLUVIA = [0.30, 0.22, 0.18, 0.15, 0.25, 0.55, 0.60, 0.62, 0.72, 0.68, 0.48, 0.38]
MM_DIA = [8, 7, 6, 7, 10, 15, 13, 14, 18, 18, 14, 11]
Q_BASE = CAUDAL_BASE_MENSUAL


def simular_clima(fechas: pd.DatetimeIndex) -> pd.DataFrame:
    n = len(fechas)
    mes = fechas.month.values - 1
    lluvia = np.where(
        RNG.random(n) < np.take(P_LLUVIA, mes),
        RNG.gamma(0.8, np.take(MM_DIA, mes) / 0.8),
        0.0,
    )

    # Eventos extremos: ciclones (jun–oct) y frentes fríos (oct–ene)
    for i, f in enumerate(fechas):
        m = f.month
        if m in (6, 7, 8, 9, 10) and RNG.random() < 0.006:
            dur = RNG.integers(2, 5)
            lluvia[i : i + dur] += RNG.gamma(3, 30, size=len(lluvia[i : i + dur]))
        if m in (10, 11, 12, 1) and RNG.random() < 0.010:
            dur = RNG.integers(2, 6)
            lluvia[i : i + dur] += RNG.gamma(2.5, 22, size=len(lluvia[i : i + dur]))

    # Eventos históricos inyectados (aprox.): oct‑nov 2007 y oct‑nov 2020
    for inicio, dias, mm in [("2007-10-28", 5, 110), ("2020-10-30", 7, 85), ("2020-11-05", 4, 70)]:
        idx = fechas.get_indexer(pd.date_range(inicio, periods=dias))
        idx = idx[idx >= 0]
        lluvia[idx] += RNG.normal(mm, mm * 0.2, size=len(idx)).clip(20)

    s = pd.Series(lluvia, index=fechas)

    # Humedad del suelo: modelo de cubeta simple
    hum = np.zeros(n)
    h = 0.25
    for i in range(n):
        h = h + lluvia[i] * 0.0035 - (h - 0.08) * 0.06
        h = float(np.clip(h, 0.06, 0.55))
        hum[i] = h

    # Lluvia en la cuenca alta (más extensa, correlacionada con la local)
    cuenca = s.rolling(5, min_periods=1).mean() * RNG.normal(1.6, 0.25, n).clip(0.8)
    resp = cuenca.ewm(halflife=6).mean().values  # respuesta lenta de la cuenca

    # Descargas de presa Peñitas tras lluvias intensas acumuladas
    presa = np.zeros(n)
    lluvia_15d = s.rolling(15, min_periods=1).sum().values
    for i in range(n):
        if lluvia_15d[i] > 380 and RNG.random() < 0.35:
            presa[i : i + RNG.integers(3, 10)] += RNG.uniform(400, 1600)
    for inicio, dias, q in [("2007-10-29", 12, 2200), ("2020-11-01", 15, 1800)]:
        idx = fechas.get_indexer(pd.date_range(inicio, periods=dias))
        presa[idx[idx >= 0]] += q

    caudal = np.take(Q_BASE, mes) + resp * 55 + presa + RNG.normal(0, 60, n)
    caudal = pd.Series(caudal.clip(300), index=fechas).rolling(2, min_periods=1).mean()

    df = pd.DataFrame({"lluvia": s, "humedad_suelo": hum, "caudal": caudal.values}, index=fechas)
    df["lluvia_24h"] = df["lluvia"]
    df["lluvia_72h"] = df["lluvia"].rolling(3, min_periods=1).sum()
    df["lluvia_7d"] = df["lluvia"].rolling(7, min_periods=1).sum()
    futura_24 = df["lluvia"].shift(-1).fillna(0)
    futura_72 = df["lluvia"][::-1].rolling(3, min_periods=1).sum()[::-1].shift(-1).fillna(0)
    # El pronóstico tiene error multiplicativo (los pronósticos no son perfectos)
    df["pronostico_lluvia_24h"] = (futura_24 * RNG.lognormal(0, 0.35, n)).round(1)
    df["pronostico_lluvia_72h"] = (futura_72 * RNG.lognormal(0, 0.30, n)).round(1)
    df["lluvia_real_24h_siguiente"] = futura_24
    df["caudal_siguiente"] = df["caudal"].shift(-1).bfill()
    df["tendencia_caudal_24h"] = df["caudal"].diff().fillna(0)
    return df


def etiquetar(row: dict, lluvia_sig: float, caudal_sig: float, factor_rio: float) -> int:
    """Nivel de riesgo para las próximas 24 h (0=Bajo … 3=Muy alto).

    Combina inundación pluvial (lluvia que excede la capacidad de drenaje)
    y fluvial (desbordamiento del río según elevación y distancia).
    """
    drenaje_mm = 15 + 110 * row["capacidad_drenaje"]
    lluvia_efectiva = 0.7 * lluvia_sig + 0.35 * row["lluvia_24h"] + 0.12 * row["lluvia_72h"]
    pluvial = max(0.0, lluvia_efectiva * (0.6 + row["humedad_suelo"] * 1.6) - drenaje_mm) / 40
    pluvial *= 1.3 if row["cerca_laguna"] else 1.0
    # Las zonas bajas acumulan el escurrimiento de las zonas altas vecinas
    pluvial *= float(np.clip(1 + (6 - row["elevacion_m"]) * 0.12, 0.6, 1.5))

    # Umbral de desbordamiento en el río de la zona; el Carrizal está regulado
    # por El Macayo, por lo que su umbral relativo es algo mayor (×1.08).
    umbral = (1500 + 260 * row["elevacion_m"] + 0.55 * row["dist_rio_m"]) * factor_rio
    umbral *= 1.08 if row["rio_carrizal"] else 1.0
    fluvial = max(0.0, caudal_sig - umbral) / (650 * factor_rio)

    score = pluvial + fluvial + 0.06 * row["inundaciones_hist"] * (pluvial + fluvial > 0.1)
    score += RNG.normal(0, 0.08)
    return int(np.digitize(score, [0.35, 0.95, 1.8]))


def main() -> None:
    fechas = pd.date_range("2000-01-01", "2025-12-31", freq="D")
    clima = simular_clima(fechas)
    filas = []
    for fecha, c in clima.iterrows():
        hidro = {
            "lluvia_24h": c.lluvia_24h,
            "lluvia_72h": c.lluvia_72h,
            "lluvia_7d": c.lluvia_7d,
            "pronostico_lluvia_24h": c.pronostico_lluvia_24h,
            "pronostico_lluvia_72h": c.pronostico_lluvia_72h,
            "humedad_suelo": c.humedad_suelo,
            "caudal_grijalva_m3s": c.caudal,
            "tendencia_caudal_24h": c.tendencia_caudal_24h,
        }
        for z in ZONAS:
            row = build_features(z, hidro, fecha.month)
            factor = FACTOR_CAUDAL_RIO.get(z["rio"], 1.0)
            row["riesgo"] = etiquetar(row, c.lluvia_real_24h_siguiente, c.caudal_siguiente * factor, factor)
            row["fecha"] = fecha.date().isoformat()
            row["zona_id"] = z["id"]
            filas.append(row)

    df = pd.DataFrame(filas)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT, index=False)
    print(f"Guardado {OUT} — {len(df):,} filas")
    print("Distribución de riesgo:\n", df["riesgo"].value_counts(normalize=True).sort_index().round(4))


if __name__ == "__main__":
    main()
