#!/usr/bin/env bash
# Compila la tienda para STAGING (staging.motos360.cl) en tu computador. NO sube nada.
# Tarea 8.1 · guía: docs/STAGING.md
#
# Uso:
#   ./scripts/build-staging.sh
#   VITE_API_URL=https://api-staging.motos360.cl ./scripts/build-staging.sh
#   PRERENDER_API_URL=http://localhost:4000 ./scripts/build-staging.sh   # dibujar con una API local
#
# Lee apps/web/.env.staging si existe (copia de apps/web/.env.staging.example). Fuerza VITE_AMBIENTE=staging
# (noindex en todo, robots.txt que bloquea todo, sin sitemap) y revisa el resultado en apps/web/dist.
# Igual que el build de producción, dibuja las páginas con los datos de la API: la API de staging
# (o PRERENDER_API_URL) tiene que estar respondiendo.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f apps/web/.env.staging ]; then
  echo "▶ Leyendo apps/web/.env.staging"
  set -a; . apps/web/.env.staging; set +a
fi

export VITE_AMBIENTE=staging
export VITE_API_URL="${VITE_API_URL:-https://api-staging.motos360.cl}"
export PRERENDER_REQUERIDO=1
VITE_API_URL="${VITE_API_URL%/}"

case "$VITE_API_URL" in
  https://api.motos360.cl|https://motos360.cl*|https://www.motos360.cl*)
    echo "VITE_API_URL apunta a producción ($VITE_API_URL). Staging usa su propia API (https://api-staging.motos360.cl)." >&2; exit 1 ;;
  https://*) ;;
  *) echo "VITE_API_URL debe empezar con https:// (la tienda de staging se sirve por HTTPS)." >&2; exit 1 ;;
esac

echo "▶ Revisando tipos (npm run lint)…"
npm run lint -w @motos360/web
echo "▶ Compilando la tienda de STAGING contra ${VITE_API_URL}${PRERENDER_API_URL:+ (datos del build: $PRERENDER_API_URL)}…"
npm run build -w @motos360/web

DIST=apps/web/dist
fallas=0
revisar() { if eval "$2"; then echo "  ✔ $1"; else echo "  ✘ $1" >&2; fallas=$((fallas + 1)); fi; }
echo "▶ Revisando el noindex de staging en $DIST"
revisar "index.html con noindex"           "grep -q '<meta name=\"robots\" content=\"noindex, nofollow\"' $DIST/index.html"
revisar "ninguna página sin noindex"       "! grep -rL --include='*.html' 'content=\"noindex, nofollow\"' $DIST/index.html $DIST/404.html $DIST/_paginas | grep -q ."
revisar "robots.txt bloquea todo"          "grep -qx 'Disallow: /' $DIST/robots.txt && ! grep -qi '^Sitemap:' $DIST/robots.txt"
revisar "sin sitemap.xml"                  "[ ! -e $DIST/sitemap.xml ]"
revisar ".htaccess con X-Robots-Tag"       "grep -q 'X-Robots-Tag \"noindex, nofollow\"' $DIST/.htaccess"
revisar "el sitio apunta a la API de staging" "grep -q '<meta name=\"motos360:api\" content=\"${VITE_API_URL}\"' $DIST/index.html"
[ "$fallas" = 0 ] || { echo "El build de staging no quedó bien ($fallas revisiones fallidas). No lo subas." >&2; exit 1; }

echo "✔ Listo: $DIST quedó compilado para staging. No se subió nada."
echo "  Para publicarlo en staging.motos360.cl, sigue docs/STAGING.md (paso 5; necesita el visto bueno del dueño)."
echo "  Ojo: este dist/ NO sirve para producción. Antes de publicar motos360.cl, vuelve a compilar sin VITE_AMBIENTE."
