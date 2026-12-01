"""Pruebas de la API (sin red: usan escenarios de simulación y push desactivado)."""
import os
import tempfile

os.environ["DATABASE_URL"] = f"sqlite:///{tempfile.mkdtemp()}/test.db"
os.environ["SCHEDULER_ENABLED"] = "0"
os.environ["PUSH_ENABLED"] = "0"
os.environ["ADMIN_TOKEN"] = "secreto"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import hydro  # noqa: E402
from app.main import app  # noqa: E402
from app.predictor import predecir_dia  # noqa: E402
from app.service import debe_alertar  # noqa: E402

ADMIN = {"X-Admin-Token": "secreto"}


@pytest.fixture()
def client():
    hydro.ESTADO["escenario"] = "creciente_rio"  # evita llamadas de red
    with TestClient(app) as c:
        yield c
    hydro.ESTADO["escenario"] = None


def _hidro(**kw):
    base = dict(lluvia_24h=0, lluvia_72h=0, lluvia_7d=5, pronostico_lluvia_24h=0, pronostico_lluvia_72h=0,
                humedad_suelo=0.2, caudal_grijalva_m3s=800, tendencia_caudal_24h=0, mes=3)
    return {**base, **kw}


def test_condiciones_secas_riesgo_bajo():
    pred = predecir_dia(_hidro())
    assert all(p["nivel"] == 0 for p in pred.values())


def test_evento_extremo_riesgo_muy_alto():
    pred = predecir_dia({**{k: v for k, v in hydro.ESCENARIOS["evento_2007"].items() if k != "descripcion"}, "mes": 10})
    assert sum(p["nivel"] == 3 for p in pred.values()) >= 12


def test_zonas_bajas_mas_riesgo_que_altas():
    pred = predecir_dia({**{k: v for k, v in hydro.ESCENARIOS["lluvias_intensas"].items() if k != "descripcion"}, "mes": 9})
    assert pred["buenavista"]["indice"] > pred["tabasco-2000"]["indice"]
    assert pred["gaviotas-sur"]["nivel"] >= 2


def test_probabilidades_suman_uno():
    for p in predecir_dia(_hidro(pronostico_lluvia_24h=40)).values():
        assert abs(sum(p["probabilidades"].values()) - 1) < 1e-3  # redondeo a 4 decimales


@pytest.mark.parametrize("nivel,anterior,esperado", [
    (1, 0, True), (3, 1, True), (0, 0, False), (2, 2, False), (1, 3, True), (0, 1, False),
])
def test_reglas_de_alerta(nivel, anterior, esperado):
    assert debe_alertar(nivel, anterior) is esperado


def test_endpoints_publicos(client):
    z = client.get("/api/zonas").json()
    assert z["simulacion"] is True and len(z["zonas"]) == 15
    assert len(z["zonas"][0]["pronostico"]) == 3
    d = client.get("/api/zonas/centro").json()
    assert d["recomendaciones"]["acciones"] and d["prediccion"]["factores"]
    assert client.get("/api/zonas/no-existe").status_code == 404
    c = client.get("/api/zonas/cercana", params={"lat": 17.966, "lon": -92.9085}).json()
    assert c["zona_id"] == "gaviotas-sur"


def test_registro_dispositivo(client):
    ok = {"token": "ExponentPushToken[abc123456]", "zonas": ["centro"], "umbral": 2}
    assert client.post("/api/dispositivos", json=ok).status_code == 200
    assert client.post("/api/dispositivos", json={**ok, "zonas": ["x"]}).status_code == 422
    assert client.post("/api/dispositivos", json={**ok, "umbral": 7}).status_code == 422


def test_admin_requiere_token(client):
    assert client.post("/api/admin/simulacion", json={"escenario": "frente_frio"}).status_code == 401
    r = client.post("/api/admin/simulacion", json={"escenario": "frente_frio"}, headers=ADMIN)
    assert r.status_code == 200 and r.json()["escenario"] == "frente_frio"
    assert client.post("/api/admin/simulacion", json={"escenario": "x"}, headers=ADMIN).status_code == 422


def test_simulacro_genera_alertas_marcadas(client):
    client.post("/api/admin/simulacion", json={"escenario": "evento_2007"}, headers=ADMIN)
    alertas = client.get("/api/alertas").json()["alertas"]
    assert alertas and all(a["simulacion"] for a in alertas)
    assert alertas[0]["titulo"].startswith("[SIMULACRO]")
