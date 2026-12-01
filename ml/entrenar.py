"""Entrena y evalúa el modelo de riesgo de inundación por zona.

- División temporal: entrenamiento 2000–2019, prueba 2020–2025 (sin fuga de
  información del futuro, como ocurriría con una división aleatoria).
- Compara Random Forest vs. Histogram Gradient Boosting y conserva el de mejor
  F1 macro (métrica adecuada para clases desbalanceadas).
- Exporta el modelo a backend/app/model/ para que la API lo sirva.

Uso:  python ml/entrenar.py [--csv ruta.csv]
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    f1_score,
    recall_score,
)
from sklearn.utils.class_weight import compute_sample_weight

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.features import FEATURES, NIVELES  # noqa: E402

MODEL_DIR = ROOT / "backend/app/model"
REPORT_DIR = ROOT / "ml/reportes"


def cargar(csv: Path) -> pd.DataFrame:
    df = pd.read_csv(csv, parse_dates=["fecha"])
    faltantes = [c for c in FEATURES + ["riesgo"] if c not in df.columns]
    if faltantes:
        raise SystemExit(f"Columnas faltantes en {csv}: {faltantes}")
    return df


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", type=Path, default=ROOT / "ml/data/historico_villahermosa.csv")
    ap.add_argument("--corte", default="2020-01-01", help="fecha de inicio del conjunto de prueba")
    args = ap.parse_args()

    df = cargar(args.csv)
    train = df[df.fecha < args.corte]
    test = df[df.fecha >= args.corte]
    X_tr, y_tr = train[FEATURES].values, train["riesgo"].values
    X_te, y_te = test[FEATURES].values, test["riesgo"].values
    print(f"Entrenamiento: {len(train):,} filas | Prueba: {len(test):,} filas")

    pesos = compute_sample_weight("balanced", y_tr)
    candidatos = {
        "HistGradientBoosting": HistGradientBoostingClassifier(
            max_iter=400, learning_rate=0.06, max_leaf_nodes=31,
            l2_regularization=1.0, early_stopping=True, random_state=0,
        ),
        "RandomForest": RandomForestClassifier(
            n_estimators=300, min_samples_leaf=3, n_jobs=-1,
            class_weight="balanced_subsample", random_state=0,
        ),
    }

    resultados = {}
    for nombre, modelo in candidatos.items():
        if nombre == "HistGradientBoosting":
            modelo.fit(X_tr, y_tr, sample_weight=pesos)
        else:
            modelo.fit(X_tr, y_tr)
        pred = modelo.predict(X_te)
        f1 = f1_score(y_te, pred, average="macro")
        # Recall de riesgo Alto/Muy alto: lo crítico en alerta temprana es no omitir eventos
        rec_alto = recall_score(y_te >= 2, pred >= 2)
        resultados[nombre] = {"modelo": modelo, "pred": pred, "f1_macro": f1, "recall_alto": rec_alto}
        print(f"{nombre:22s} F1 macro={f1:.3f}  recall(Alto+)={rec_alto:.3f}")

    mejor = max(resultados, key=lambda k: resultados[k]["f1_macro"])
    modelo, pred = resultados[mejor]["modelo"], resultados[mejor]["pred"]
    print(f"\nModelo seleccionado: {mejor}\n")
    reporte_txt = classification_report(y_te, pred, target_names=NIVELES, digits=3)
    print(reporte_txt)
    cm = confusion_matrix(y_te, pred, labels=[0, 1, 2, 3])
    print("Matriz de confusión (filas=real, columnas=predicho):\n", cm)

    # Importancia por permutación en una muestra del conjunto de prueba
    idx = np.random.default_rng(0).choice(len(X_te), size=min(8000, len(X_te)), replace=False)
    imp = permutation_importance(modelo, X_te[idx], y_te[idx], scoring="f1_macro", n_repeats=5, random_state=0)
    importancias = sorted(zip(FEATURES, imp.importances_mean.round(4).tolist()), key=lambda t: -t[1])
    print("\nImportancia de variables:")
    for f, v in importancias:
        print(f"  {f:24s} {v:+.4f}")

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(modelo, MODEL_DIR / "modelo_riesgo.joblib", compress=3)
    meta = {
        "algoritmo": mejor,
        "features": FEATURES,
        "niveles": NIVELES,
        "entrenado": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "sklearn": sklearn.__version__,
        "datos": str(args.csv.relative_to(ROOT)) if args.csv.is_relative_to(ROOT) else str(args.csv),
        "corte_prueba": args.corte,
        "metricas": {
            k: {"f1_macro": round(v["f1_macro"], 4), "recall_alto": round(v["recall_alto"], 4)}
            for k, v in resultados.items()
        },
        "matriz_confusion": cm.tolist(),
        "importancia_variables": importancias,
    }
    (MODEL_DIR / "modelo_meta.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False))
    (REPORT_DIR / "reporte_evaluacion.txt").write_text(
        f"Modelo: {mejor}\n\n{reporte_txt}\nMatriz de confusión:\n{cm}\n\nImportancias:\n"
        + "\n".join(f"{f}: {v}" for f, v in importancias)
    )
    print(f"\nModelo guardado en {MODEL_DIR}")


if __name__ == "__main__":
    main()
