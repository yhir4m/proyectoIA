#!/usr/bin/env bash
# Arranca el entorno de desarrollo completo: API (puerto 8000) + app móvil (Expo).
set -euo pipefail
cd "$(dirname "$0")"
if [ ! -d .venv ]; then
  python3 -m venv .venv
  .venv/bin/pip install -q -r backend/requirements.txt -r ml/requirements.txt pytest
fi
if [ ! -f backend/app/model/modelo_riesgo.joblib ]; then
  .venv/bin/python ml/generar_datos.py && .venv/bin/python ml/entrenar.py
fi
[ -d mobile/node_modules ] || (cd mobile && npm install)
(cd backend && ADMIN_TOKEN="${ADMIN_TOKEN:-demo}" ../.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000) &
API_PID=$!
trap 'kill $API_PID 2>/dev/null' EXIT
echo "API en http://localhost:8000  (panel de operación en /, docs en /docs, token: ${ADMIN_TOKEN:-demo})"
cd mobile && npx expo start
