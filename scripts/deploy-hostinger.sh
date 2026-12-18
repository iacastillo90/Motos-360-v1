#!/usr/bin/env bash
# Despliega el sitio en Hostinger (motos360.cl) por SSH + rsync.
#
# Uso:
#   ./scripts/deploy-hostinger.sh             # build + subir
#   ./scripts/deploy-hostinger.sh --prueba    # build + mostrar qué se subiría, sin subir nada
#   ./scripts/deploy-hostinger.sh --limpiar   # además borra en el servidor archivos que ya no están en dist/
#   ./scripts/deploy-hostinger.sh --sin-build # sube el dist/ actual sin volver a compilar
#
# Variables que se pueden sobrescribir al llamar el script:
#   HOSTINGER_PORT=65002 ./scripts/deploy-hostinger.sh
#
# No guarda contraseñas: usa tu clave SSH (recomendado) o te pide la contraseña al conectar.
set -euo pipefail

HOST="${HOSTINGER_HOST:-br-asc-web806.main-hosting.eu}"
USUARIO="${HOSTINGER_USER:-u126572341}"
PUERTO="${HOSTINGER_PORT:-65002}"   # CONFIRMAR: puerto exacto en hPanel → Websites → Manage site → SSH Access
DESTINO="${HOSTINGER_PATH:-/home/u126572341/domains/motos360.cl/public_html}"

PRUEBA=0; LIMPIAR=0; BUILD=1
for arg in "$@"; do
  case "$arg" in
    --prueba)    PRUEBA=1 ;;
    --limpiar)   LIMPIAR=1 ;;
    --sin-build) BUILD=0 ;;
    -h|--help)   sed -n 2,14p "$0"; exit 0 ;;
    *) echo "Opción desconocida: $arg" >&2; exit 1 ;;
  esac
done

cd "$(dirname "$0")/.."

command -v rsync >/dev/null || { echo "Falta rsync. En macOS viene instalado; en Windows usa WSL o Git Bash con rsync." >&2; exit 1; }

if [ "$BUILD" = 1 ]; then
  echo "▶ Revisando tipos (npm run lint)…"
  npm run lint
  echo "▶ Compilando (npm run build)…"
  npm run build
fi

[ -f dist/index.html ] || { echo "No existe dist/index.html. Ejecuta npm run build." >&2; exit 1; }
[ -f dist/.htaccess ]  || { echo "Falta dist/.htaccess (debería venir de public/.htaccess)." >&2; exit 1; }

OPCIONES=(-avz --human-readable --exclude='.DS_Store' --exclude='*.map' --exclude='.env*')
[ "$PRUEBA" = 1 ]  && OPCIONES+=(--dry-run)
# --limpiar borra en el servidor lo que no está en dist/, pero nunca .well-known (validación de SSL)
[ "$LIMPIAR" = 1 ] && OPCIONES+=(--delete --filter='protect .well-known/')

echo "▶ Subiendo dist/ → ${USUARIO}@${HOST}:${DESTINO} (puerto ${PUERTO})"
[ "$PRUEBA" = 1 ] && echo "  (modo prueba: no se cambia nada en el servidor)"

rsync "${OPCIONES[@]}" -e "ssh -p ${PUERTO}" dist/ "${USUARIO}@${HOST}:${DESTINO}/"

echo "✔ Listo. Revisa https://motos360.cl (si no ves cambios, recarga con Ctrl+Shift+R)."
