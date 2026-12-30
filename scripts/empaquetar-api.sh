#!/usr/bin/env bash
# Arma motos360-api.zip para subir la API a la app Node.js de Hostinger (api.motos360.cl).
# El zip trae package.json (solo dependencias de producción) y dist/ ya compilado.
# Ver docs/DESPLIEGUE.md, paso 3.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v zip >/dev/null || { echo "Falta el comando zip." >&2; exit 1; }

echo "▶ Revisando tipos y pruebas de la API…"
npm run lint -w @motos360/api
echo "▶ Compilando…"
npm run build:deploy -w @motos360/api

rm -f motos360-api.zip
(cd apps/api/deploy && zip -qr ../../../motos360-api.zip package.json dist)
echo "✔ Listo: motos360-api.zip ($(du -h motos360-api.zip | cut -f1)). Súbelo en hPanel → la app Node.js de api.motos360.cl."
