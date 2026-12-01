"""Ciclo de evaluación: datos → modelo → cambios de nivel → alertas → push."""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone

from . import db, hydro
from .notifier import enviar
from .predictor import ZONAS, ZONAS_POR_ID, predecir_dia
from .recomendaciones import mensaje_alerta

log = logging.getLogger("frexus.service")
SNAPSHOT: dict = {}
_lock = asyncio.Lock()


def debe_alertar(nivel: int, anterior: int) -> bool:
    """Se alerta cuando el riesgo sube a Moderado o más, o cuando baja desde Alto o más."""
    return (nivel > anterior and nivel >= 1) or (nivel < anterior and anterior >= 2)


async def evaluar(notificar: bool = True) -> dict:
    async with _lock:
        cond = await hydro.obtener_condiciones()
        pronostico = [
            {"fecha": d["fecha"], "condiciones": d, "zonas": predecir_dia(d)}
            for d in cond["dias"]
        ]
        niveles = {z["id"]: pronostico[0]["zonas"][z["id"]]["nivel"] for z in ZONAS}
        previos = db.niveles_previos()
        simulacion = bool(cond.get("simulacion") or SNAPSHOT.get("simulacion"))

        nuevas = []
        for zona_id, nivel in niveles.items():
            anterior = previos.get(zona_id, 0)
            if not debe_alertar(nivel, anterior):
                continue
            nombre = ZONAS_POR_ID[zona_id]["nombre"]
            titulo, cuerpo = mensaje_alerta(nombre, nivel, anterior)
            if simulacion:
                titulo = "[SIMULACRO] " + titulo
            alerta_id = db.crear_alerta(zona_id, nivel, anterior, titulo, cuerpo, simulacion)
            enviadas = 0
            if notificar:
                # Al bajar el riesgo se avisa a quienes recibieron la alerta previa
                tokens = db.dispositivos_para(zona_id, max(nivel, anterior))
                enviadas = await enviar(
                    tokens, titulo, cuerpo,
                    {"zona_id": zona_id, "nivel": nivel, "alerta_id": alerta_id},
                    urgente=nivel >= 2,
                )
                db.marcar_enviadas(alerta_id, enviadas)
            nuevas.append({"zona_id": zona_id, "nivel": nivel, "anterior": anterior, "enviadas": enviadas})
            log.info("Alerta %s: %s %s→%s (%s push)", alerta_id, zona_id, anterior, nivel, enviadas)

        db.guardar_niveles(niveles)
        SNAPSHOT.clear()
        SNAPSHOT.update({
            "evaluado": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "fuente": cond["fuente"],
            "simulacion": bool(cond.get("simulacion")),
            "escenario": hydro.ESTADO["escenario"],
            "pronostico": pronostico,
            "lluvia_horaria": cond.get("lluvia_horaria", []),
            "alertas_generadas": nuevas,
        })
        return SNAPSHOT


async def snapshot(max_edad_min: int) -> dict:
    if SNAPSHOT:
        edad = datetime.now(timezone.utc) - datetime.fromisoformat(SNAPSHOT["evaluado"])
        if edad.total_seconds() < max_edad_min * 60:
            return SNAPSHOT
    return await evaluar()


async def ciclo_periodico(intervalo_min: int) -> None:
    while True:
        try:
            await evaluar()
        except Exception:
            log.exception("Fallo en la evaluación periódica")
        await asyncio.sleep(intervalo_min * 60)
