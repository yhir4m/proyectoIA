"""Envío de notificaciones push mediante el servicio de Expo (FCM/APNs)."""
from __future__ import annotations

import logging

import httpx

from . import db
from .config import settings

log = logging.getLogger("frexus.push")
EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
LOTE = 100  # máximo de mensajes por solicitud según Expo


async def enviar(tokens: list[str], titulo: str, cuerpo: str, datos: dict, urgente: bool) -> int:
    """Envía la notificación y devuelve cuántas fueron aceptadas."""
    tokens = [t for t in tokens if t.startswith(("ExponentPushToken[", "ExpoPushToken["))]
    if not tokens or not settings.push_enabled:
        return 0
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if settings.expo_access_token:
        headers["Authorization"] = f"Bearer {settings.expo_access_token}"

    aceptadas = 0
    async with httpx.AsyncClient(timeout=settings.http_timeout) as client:
        for i in range(0, len(tokens), LOTE):
            lote = tokens[i : i + LOTE]
            mensajes = [{
                "to": t, "title": titulo, "body": cuerpo, "data": datos, "sound": "default",
                "priority": "high" if urgente else "default",
                "channelId": "alertas-criticas" if urgente else "alertas",
                "ttl": 6 * 3600,
            } for t in lote]
            try:
                r = await client.post(EXPO_PUSH_URL, json=mensajes, headers=headers)
                r.raise_for_status()
                tickets = r.json().get("data", [])
            except httpx.HTTPError as e:
                log.error("Error enviando lote push: %s", e)
                continue
            for token, ticket in zip(lote, tickets):
                if ticket.get("status") == "ok":
                    aceptadas += 1
                elif ticket.get("details", {}).get("error") == "DeviceNotRegistered":
                    log.info("Token dado de baja: %s", token)
                    db.eliminar_dispositivo(token)
                else:
                    log.warning("Push rechazado: %s", ticket.get("message"))
    return aceptadas
