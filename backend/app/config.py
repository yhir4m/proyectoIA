"""Configuración por variables de entorno (12‑factor, apta para la nube)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


def _bool(v: str | None, default: bool) -> bool:
    return default if v is None else v.strip().lower() in {"1", "true", "yes", "si", "sí"}


@dataclass(frozen=True)
class Settings:
    # Base de datos: SQLite local por defecto; en la nube use Postgres
    # (p. ej. Supabase, Neon o Cloud SQL): postgresql+psycopg://user:pass@host/db
    database_url: str = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR.parent / 'frexus.db'}")
    # Evaluación periódica interna. En Cloud Run conviene desactivarla y usar
    # Cloud Scheduler llamando a POST /api/tareas/evaluar.
    scheduler_enabled: bool = _bool(os.getenv("SCHEDULER_ENABLED"), True)
    eval_interval_min: int = int(os.getenv("EVAL_INTERVAL_MIN", "30"))
    # Token para endpoints administrativos y de tareas programadas
    admin_token: str = os.getenv("ADMIN_TOKEN", "cambia-este-token")
    # Expo Push (token de acceso opcional si se activa "enhanced security")
    expo_access_token: str | None = os.getenv("EXPO_ACCESS_TOKEN") or None
    push_enabled: bool = _bool(os.getenv("PUSH_ENABLED"), True)
    # Fuentes de datos
    lat: float = float(os.getenv("CIUDAD_LAT", "17.9895"))
    lon: float = float(os.getenv("CIUDAD_LON", "-92.9300"))
    rio_lat: float = float(os.getenv("RIO_LAT", "18.025"))   # celda GloFAS del Grijalva
    rio_lon: float = float(os.getenv("RIO_LON", "-92.925"))
    http_timeout: float = float(os.getenv("HTTP_TIMEOUT", "20"))
    cors_origins: list[str] = field(
        default_factory=lambda: os.getenv("CORS_ORIGINS", "*").split(",")
    )


settings = Settings()
