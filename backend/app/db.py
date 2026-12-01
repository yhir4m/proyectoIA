"""Persistencia con SQLAlchemy Core: SQLite en local, Postgres en la nube."""
from __future__ import annotations

import json
from datetime import datetime, timezone

from sqlalchemy import (
    Column, DateTime, Integer, MetaData, String, Table, Text, create_engine,
    delete, insert, select, update,
)

from .config import settings

metadata = MetaData()

dispositivos = Table(
    "dispositivos", metadata,
    Column("token", String(255), primary_key=True),
    Column("zonas", Text, nullable=False, default="[]"),   # JSON: ids de zonas seguidas
    Column("umbral", Integer, nullable=False, default=2),  # nivel mínimo para notificar
    Column("plataforma", String(20)),
    Column("actualizado", DateTime(timezone=True)),
)

estado_zona = Table(
    "estado_zona", metadata,
    Column("zona_id", String(64), primary_key=True),
    Column("nivel", Integer, nullable=False),
    Column("actualizado", DateTime(timezone=True)),
)

alertas = Table(
    "alertas", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("zona_id", String(64), index=True, nullable=False),
    Column("nivel", Integer, nullable=False),
    Column("nivel_anterior", Integer, nullable=False),
    Column("titulo", String(200), nullable=False),
    Column("mensaje", Text, nullable=False),
    Column("simulacion", Integer, nullable=False, default=0),
    Column("enviadas", Integer, nullable=False, default=0),
    Column("creado", DateTime(timezone=True), index=True),
)

_connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=_connect_args, pool_pre_ping=True)


def ahora() -> datetime:
    return datetime.now(timezone.utc)


def init_db() -> None:
    metadata.create_all(engine)


# ---------- dispositivos ----------
def guardar_dispositivo(token: str, zonas: list[str], umbral: int, plataforma: str | None) -> None:
    datos = {"zonas": json.dumps(zonas), "umbral": umbral, "plataforma": plataforma, "actualizado": ahora()}
    with engine.begin() as c:
        existe = c.execute(select(dispositivos.c.token).where(dispositivos.c.token == token)).first()
        if existe:
            c.execute(update(dispositivos).where(dispositivos.c.token == token).values(**datos))
        else:
            c.execute(insert(dispositivos).values(token=token, **datos))


def eliminar_dispositivo(token: str) -> None:
    with engine.begin() as c:
        c.execute(delete(dispositivos).where(dispositivos.c.token == token))


def dispositivos_para(zona_id: str, nivel: int) -> list[str]:
    with engine.connect() as c:
        filas = c.execute(select(dispositivos.c.token, dispositivos.c.zonas, dispositivos.c.umbral)).all()
    return [t for t, z, u in filas if nivel >= u and zona_id in json.loads(z or "[]")]


def contar_dispositivos() -> int:
    with engine.connect() as c:
        return len(c.execute(select(dispositivos.c.token)).all())


# ---------- estado ----------
def niveles_previos() -> dict[str, int]:
    with engine.connect() as c:
        return {z: n for z, n in c.execute(select(estado_zona.c.zona_id, estado_zona.c.nivel)).all()}


def guardar_niveles(niveles: dict[str, int]) -> None:
    with engine.begin() as c:
        previos = {z for (z,) in c.execute(select(estado_zona.c.zona_id)).all()}
        for z, n in niveles.items():
            if z in previos:
                c.execute(update(estado_zona).where(estado_zona.c.zona_id == z).values(nivel=n, actualizado=ahora()))
            else:
                c.execute(insert(estado_zona).values(zona_id=z, nivel=n, actualizado=ahora()))


# ---------- alertas ----------
def crear_alerta(zona_id: str, nivel: int, anterior: int, titulo: str, mensaje: str, simulacion: bool) -> int:
    with engine.begin() as c:
        r = c.execute(insert(alertas).values(
            zona_id=zona_id, nivel=nivel, nivel_anterior=anterior, titulo=titulo,
            mensaje=mensaje, simulacion=int(simulacion), enviadas=0, creado=ahora(),
        ))
        return int(r.inserted_primary_key[0])


def marcar_enviadas(alerta_id: int, n: int) -> None:
    with engine.begin() as c:
        c.execute(update(alertas).where(alertas.c.id == alerta_id).values(enviadas=n))


def listar_alertas(zonas: list[str] | None = None, limite: int = 50) -> list[dict]:
    q = select(alertas).order_by(alertas.c.creado.desc(), alertas.c.id.desc()).limit(limite)
    if zonas:
        q = q.where(alertas.c.zona_id.in_(zonas))
    with engine.connect() as c:
        filas = c.execute(q).mappings().all()
    out = []
    for f in filas:
        d = dict(f)
        creado = d["creado"]
        if creado is not None and creado.tzinfo is None:  # SQLite pierde la zona horaria
            creado = creado.replace(tzinfo=timezone.utc)
        d["creado"] = creado.isoformat() if creado else None
        d["simulacion"] = bool(d["simulacion"])
        out.append(d)
    return out
