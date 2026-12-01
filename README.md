# FREXUS — Alerta temprana de inundaciones para Villahermosa

Aplicación móvil que estima el **riesgo de inundación por zona** de Villahermosa, Tabasco,
con un modelo de aprendizaje automático y servicios en la nube. Envía **notificaciones
automáticas** cuando el riesgo de la zona del usuario aumenta.

```
 Open‑Meteo (lluvia, humedad suelo)  ┐
 GloFAS (caudal Grijalva)            ├─► API FastAPI (nube) ──► Modelo ML ──► Riesgo por zona
 Caudal CONAGUA (captura manual)     ┘        │   cada 30 min                       │
                                              ▼                                     ▼
                                    Postgres/SQLite                   ¿subió el nivel? ─► Expo Push ─► FCM / APNs
                                              ▲                                                         │
                         App móvil Expo (mapa, mi zona, alertas, guía) ◄────────────────────────────────┘
```

## Estructura

| Carpeta | Contenido |
|---|---|
| `ml/` | Generación de datos históricos, entrenamiento y evaluación del modelo |
| `backend/` | API REST (FastAPI), inferencia, adquisición de datos, notificaciones, panel de operación |
| `mobile/` | App Expo / React Native (iOS y Android) |
| `render.yaml`, `backend/Dockerfile`, `docker-compose.yml` | Despliegue en la nube |

## Correspondencia con los objetivos

### 1. Modelo predictivo con datos hidrometeorológicos (`ml/`)
- **Variables (16):** lluvia observada 24 h/72 h/7 días, pronóstico 24 h/72 h, humedad del suelo,
  caudal del río y su tendencia, elevación, distancia al río, capacidad de drenaje, historial de
  inundaciones, cercanía a laguna, río (Grijalva/Carrizal) y estacionalidad.
  Están definidas en un solo lugar, `backend/app/features.py`, que comparten el entrenamiento y la API.
- **Salida:** nivel de riesgo para las próximas 24 h (Bajo, Moderado, Alto, Muy alto), con
  probabilidades y un índice 0‑100. Además da el pronóstico a +1 y +2 días.
- **Validación temporal:** entrena con 2000–2019 y prueba con 2020–2025, sin fuga de información del futuro.
  Compara Random Forest con HistGradientBoosting y elige el de mejor F1 macro.
- **Resultados (conjunto de prueba, HistGradientBoosting):**

  | Métrica | Valor |
  |---|---|
  | F1 macro | 0.75 |
  | Recall de riesgo Alto + Muy alto (eventos peligrosos detectados) | 0.91 |
  | Precisión / recall "Muy alto" | 0.94 / 0.92 |

  El reporte completo y la matriz de confusión están en `ml/reportes/reporte_evaluacion.txt`.
  La importancia de cada variable está en `backend/app/model/modelo_meta.json`.

> ⚠️ **Sobre los datos.** El conjunto incluido (`ml/generar_datos.py`) es **sintético con base física**.
> Reproduce la climatología de Villahermosa (temporada de lluvias, frentes fríos y ciclones), la respuesta
> del Grijalva y las descargas de presa. También incluye eventos tipo 2007 y 2020. Sirve para construir y
> validar todo el sistema. Para resultados con validez operativa, sustitúyelo por datos reales con las
> mismas columnas y reentrena:
> - Lluvia diaria: CONAGUA/SMN (CLICOM) u Open‑Meteo Historical (ERA5)
> - Caudales: CONAGUA BANDAS (estaciones Gaviotas, Porvenir, González)
> - Etiquetas de inundación: Protección Civil Tabasco / Atlas de Riesgo municipal
>
> `python ml/entrenar.py --csv mis_datos_reales.csv`
>
> Las coordenadas y atributos de las 15 zonas (`backend/app/data/zonas.json`) son aproximados.

### 2. Interfaces enfocadas en la claridad (`mobile/`)
- **Mapa de riesgo:** círculos por zona con colores de semáforo, leyenda fija, resumen
  ("3 de 15 zonas con riesgo alto") y una tarjeta con el estado de *tu* zona.
- **Mi zona:** se detecta por GPS o se elige de una lista. Muestra un nivel grande con ícono y frase de acción,
  y el pronóstico a 3 días.
- **Detalle de zona:** "Qué hacer ahora" en pasos numerados, botón al 911 desde riesgo Alto,
  "¿Por qué este nivel?" en lenguaje llano, probabilidades del modelo, gráfica de lluvia a 72 h y condiciones actuales.
- **Alertas:** historial filtrable que indica si el riesgo sube o baja.
- **Qué hacer:** guía por nivel, mochila de emergencia y explicación del sistema. Funciona sin conexión.
- **Accesibilidad:** el nivel nunca se comunica solo con color (siempre lleva ícono y texto), el texto es grande
  y los elementos tienen etiquetas para lectores de pantalla.
- **Resiliencia:** si no hay conexión, se muestra el último mapa guardado con un aviso. Durante un simulacro,
  un aviso visible indica que los datos no son reales.

### 3. Notificaciones automáticas en tiempo real
- La API reevalúa cada 30 min. Cuando el nivel de una zona **sube** (a Moderado o más) o **baja** desde Alto,
  registra una alerta y envía push por **Expo Push Service** (FCM en Android, APNs en iOS) a los dispositivos
  que siguen esa zona y cuyo umbral se alcanzó.
- En Android se usan dos canales: `alertas` y `alertas-criticas` (importancia máxima para Alto y Muy alto).
- Al tocar la notificación se abre el detalle de la zona.
- Los tokens inválidos (`DeviceNotRegistered`) se eliminan automáticamente.
- **Respaldo:** si el dispositivo no tiene push remoto (p. ej. Expo Go en Android), la app genera una
  notificación local al detectar el aumento de riesgo durante su actualización periódica.

## Ejecución local

Requisitos: Python 3.11+, Node 20+.

```bash
./iniciar.sh          # crea el entorno, entrena si hace falta, levanta la API (8000) y Expo
```

O paso a paso:

```bash
python3 -m venv .venv && .venv/bin/pip install -r backend/requirements.txt -r ml/requirements.txt pytest
.venv/bin/python ml/generar_datos.py      # 142 mil registros (2000–2025 × 15 zonas)
.venv/bin/python ml/entrenar.py           # entrena, evalúa y exporta a backend/app/model/
cd backend && ADMIN_TOKEN=demo ../.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
cd mobile && npm install && npx expo start   # escanea el QR con Expo Go
```

En desarrollo, la app encuentra sola la API en `http://<IP-de-tu-PC>:8000`.

- **Panel de operación:** http://localhost:8000. Desde ahí se activan simulacros (lluvias intensas,
  frente frío, creciente del río, evento tipo 2007) y se captura el caudal oficial de CONAGUA.
- **Documentación interactiva de la API:** http://localhost:8000/docs
- **Pruebas:** `cd backend && ../.venv/bin/python -m pytest -q` (14 pruebas)

### Probar las notificaciones
1. En la app, sigue una zona (p. ej. Gaviotas Sur).
2. En el panel, escribe el token (`demo`) y aplica el escenario **"Tormenta tropical con lluvias intensas"**.
3. Llega la alerta push (development build) o la alerta local al refrescar la app (Expo Go).
4. Vuelve a "Datos reales" para terminar el simulacro. Llegará el aviso de que el riesgo disminuyó.

## Despliegue en la nube

### API
**Render (gratis):** sube el repositorio a GitHub y crea un *Blueprint* con `render.yaml`.
Eso crea la API (Docker) y una base Postgres, y genera un `ADMIN_TOKEN`.

**Google Cloud Run:**
```bash
cd backend
gcloud run deploy frexus-api --source . --region us-central1 --allow-unauthenticated \
  --set-env-vars DATABASE_URL=postgresql+psycopg://...,ADMIN_TOKEN=...,SCHEDULER_ENABLED=false
# Cloud Run suspende la CPU cuando no hay peticiones: dispara la evaluación con Cloud Scheduler
gcloud scheduler jobs create http frexus-evaluar --schedule="*/30 * * * *" \
  --uri=https://<url>/api/tareas/evaluar --http-method=POST --headers=X-Admin-Token=...
```

La base de datos puede ser cualquier Postgres (Supabase, Neon, Cloud SQL) a través de `DATABASE_URL`.

| Variable | Descripción | Predeterminado |
|---|---|---|
| `DATABASE_URL` | SQLAlchemy URL | SQLite local |
| `ADMIN_TOKEN` | Protege `/api/admin/*` y `/api/tareas/*` | `cambia-este-token` |
| `SCHEDULER_ENABLED` | Evaluación periódica interna | `true` |
| `EVAL_INTERVAL_MIN` | Minutos entre evaluaciones | `30` |
| `EXPO_ACCESS_TOKEN` | Si activas la seguridad avanzada de Expo Push | — |
| `PUSH_ENABLED` | Desactiva el envío real (pruebas) | `true` |

### App móvil
```bash
cd mobile
npx eas-cli@latest login && npx eas-cli@latest init     # genera el projectId (EAS_PROJECT_ID)
npx eas-cli@latest credentials                          # FCM V1 (Android) / APNs (iOS) para push
EXPO_PUBLIC_API_URL=https://<tu-api> npx eas-cli@latest build --profile preview --platform android   # APK
```
Revisa `mobile/.env.example`. Para builds de Android, el mapa requiere `GOOGLE_MAPS_API_KEY`
(Maps SDK for Android). En Expo Go no se necesita.

> En **Expo Go para Android** no hay push remoto desde SDK 53 (por eso existe el respaldo local).
> Para probar push real usa un *development build*: `npx eas-cli@latest build --profile development`.

## API principal

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/zonas` | Riesgo actual y pronóstico a 3 días de todas las zonas |
| GET | `/api/zonas/{id}` | Detalle: probabilidades, factores, condiciones, lluvia horaria, recomendaciones |
| GET | `/api/zonas/cercana?lat=&lon=` | Zona más cercana a una ubicación |
| GET | `/api/alertas?zonas=a,b` | Historial de alertas |
| POST | `/api/dispositivos` | Registra token push, zonas y umbral |
| POST | `/api/tareas/evaluar` 🔒 | Evaluación + notificaciones (para cron) |
| POST | `/api/admin/simulacion` 🔒 | Activa o desactiva un simulacro |
| POST | `/api/admin/caudal` 🔒 | Captura el caudal oficial del Grijalva |

---
*Herramienta de apoyo con fines académicos. No sustituye los avisos oficiales de Protección Civil, CONAGUA ni el SMN.*
