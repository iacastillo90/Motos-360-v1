#!/usr/bin/env bash
# Despliega la tienda (apps/web) en Hostinger (motos360.cl) por SSH + rsync.
# La API va aparte, como app Node.js en api.motos360.cl (ver docs/DESPLIEGUE.md).
#
# Uso (VITE_API_URL es obligatorio: queda fijo en el sitio compilado):
#   VITE_API_URL=https://api.motos360.cl ./scripts/deploy-hostinger.sh             # build + subir
#   ... --prueba    # build + mostrar qué se subiría, sin subir nada
#   ... --limpiar   # además borra en el servidor archivos que ya no están en dist/ (los de _paginas/ se borran siempre)
#   ... --sin-build # sube el dist/ actual sin volver a compilar
#
# El build dibuja cada página con los datos de la API (scripts/prerender.mjs), así que la API debe
# estar encendida. Si desde tu computador se llega a ella por otra dirección, usa PRERENDER_API_URL.
#
# Variables que se pueden sobrescribir al llamar el script:
#   HOSTINGER_PORT=65002 ./scripts/deploy-hostinger.sh
#   PRERENDER_API_URL=http://localhost:4000 ...   # leer los datos de una API local durante el build
#
# Staging (staging.motos360.cl, docs/STAGING.md): se compila aparte con ./scripts/build-staging.sh y se sube con
#   HOSTINGER_PATH=<carpeta del sitio de staging> ./scripts/deploy-hostinger.sh --sin-build
# El script no deja subir un build de staging (noindex) a producción ni uno de producción a staging.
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
    -h|--help)   sed -n 2,22p "$0"; exit 0 ;;
    *) echo "Opción desconocida: $arg" >&2; exit 1 ;;
  esac
done

cd "$(dirname "$0")/.."

command -v rsync >/dev/null || { echo "Falta rsync. En macOS viene instalado; en Windows usa WSL o Git Bash con rsync." >&2; exit 1; }

DIST=apps/web/dist
# ¿El destino es el sitio de staging? (su carpeta lleva "staging" en la ruta)
case "$DESTINO" in *staging*) DESTINO_STAGING=1 ;; *) DESTINO_STAGING=0 ;; esac

if [ "$BUILD" = 1 ]; then
  [ "$DESTINO_STAGING" = 0 ] || { echo "Para staging compila con ./scripts/build-staging.sh y sube con --sin-build (docs/STAGING.md)." >&2; exit 1; }
  [ -n "${VITE_API_URL:-}" ] || { echo "Falta VITE_API_URL (por ejemplo VITE_API_URL=https://api.motos360.cl)." >&2; exit 1; }
  case "$VITE_API_URL" in https://*) ;; *) echo "VITE_API_URL debe empezar con https:// en producción." >&2; exit 1 ;; esac
  echo "▶ Revisando tipos (npm run lint)…"
  npm run lint -w @motos360/web
  echo "▶ Compilando la tienda contra ${VITE_API_URL} (dibuja las páginas con los datos de la API)…"
  # VITE_AMBIENTE vacía: aunque el .env diga staging, producción nunca sale con noindex
  VITE_API_URL="$VITE_API_URL" VITE_AMBIENTE= PRERENDER_REQUERIDO=1 npm run build -w @motos360/web
fi

[ -f "$DIST/index.html" ] || { echo "No existe $DIST/index.html. Compila la tienda primero." >&2; exit 1; }
[ -f "$DIST/.htaccess" ]  || { echo "Falta $DIST/.htaccess (debería venir de apps/web/public/.htaccess)." >&2; exit 1; }
# El .htaccess sirve las páginas dibujadas en el build: sin ellas el sitio no funcionaría en Hostinger
[ -f "$DIST/spa.html" ] && [ -d "$DIST/_paginas" ] && ! grep -q '# @' "$DIST/.htaccess" \
  || { echo "Faltan las páginas dibujadas (dist/_paginas). Compila con la API encendida: PRERENDER_REQUERIDO=1 npm run build -w @motos360/web" >&2; exit 1; }

# Un build de staging lleva noindex en todo (X-Robots-Tag en el .htaccess): nunca a producción, y al revés
if grep -q 'X-Robots-Tag' "$DIST/.htaccess"; then DIST_STAGING=1; else DIST_STAGING=0; fi
if [ "$DIST_STAGING" = 1 ] && [ "$DESTINO_STAGING" = 0 ]; then
  echo "$DIST es un build de STAGING (noindex) y el destino es producción ($DESTINO). Compila de nuevo sin VITE_AMBIENTE." >&2; exit 1
fi
if [ "$DIST_STAGING" = 0 ] && [ "$DESTINO_STAGING" = 1 ]; then
  echo "$DIST es un build de producción y el destino es staging ($DESTINO). Compila con ./scripts/build-staging.sh." >&2; exit 1
fi

OPCIONES=(-avz --human-readable --exclude='.DS_Store' --exclude='*.map' --exclude='.env*')
[ "$PRUEBA" = 1 ]  && OPCIONES+=(--dry-run)
# --limpiar borra en el servidor lo que no está en dist/, pero nunca .well-known (validación de SSL)
[ "$LIMPIAR" = 1 ] && OPCIONES+=(--delete --filter='protect .well-known/')

echo "▶ Subiendo $DIST/ → ${USUARIO}@${HOST}:${DESTINO} (puerto ${PUERTO})"
[ "$PRUEBA" = 1 ] && echo "  (modo prueba: no se cambia nada en el servidor)"

rsync "${OPCIONES[@]}" -e "ssh -p ${PUERTO}" "$DIST/" "${USUARIO}@${HOST}:${DESTINO}/"

# Las páginas dibujadas que ya no están en el build se borran siempre, y solo en esa carpeta: si quedan, un producto
# que el dueño ocultó se sigue viendo con su precio antiguo. Con --limpiar ya se borraron arriba.
if [ "$LIMPIAR" = 0 ]; then
  echo "▶ Quitando del servidor las páginas viejas de _paginas/"
  rsync "${OPCIONES[@]}" --delete -e "ssh -p ${PUERTO}" "$DIST/_paginas/" "${USUARIO}@${HOST}:${DESTINO}/_paginas/"
fi

if [ "$DESTINO_STAGING" = 1 ]; then SITIO=https://staging.motos360.cl; else SITIO=https://motos360.cl; fi
echo "✔ Listo. Revisa ${SITIO} (si no ves cambios, recarga con Ctrl+Shift+R)."
