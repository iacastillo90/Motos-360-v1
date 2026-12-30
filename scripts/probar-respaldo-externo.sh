#!/usr/bin/env bash
# Prueba de punta a punta de respaldo-externo.sh (tarea 8.3) sin Google Drive y sin credenciales:
# el remoto es un rclone crypt sobre una carpeta temporal, igual que en el workflow es un crypt sobre Drive.
# Ver docs/RESPALDOS.md, "Respaldo diario a Google Drive".
#
#   docker compose up -d mongo && npm ci
#   scripts/probar-respaldo-externo.sh
#
# Carga el catálogo de ejemplo y una foto en una base nueva del MongoDB LOCAL, respalda con
# respaldo-mongo.sh, sube con respaldo-externo.sh, revisa que en la carpeta "remota" no se lea nada
# (contenido y nombres cifrados), prueba la poda con respaldos falsos viejos, baja el último, lo
# restaura con restaurar-mongo.sh en otra base nueva y compara. Al final borra SOLO sus bases y carpetas.
# shellcheck disable=SC2015 # ok y mal siempre devuelven 0.
set -euo pipefail
cd "$(dirname "$0")/.."
RAIZ="$(pwd)"

command -v rclone >/dev/null || { echo "Falta rclone (https://rclone.org/install/)." >&2; exit 1; }
if [[ -z "${MONGO_HERRAMIENTAS_DOCKER:-}" ]] && ! command -v mongodump >/dev/null; then
  export MONGO_HERRAMIENTAS_DOCKER=mongo
fi

URI_LOCAL='mongodb://localhost:27017'
TS="$(date -u +%Y%m%d%H%M%S)"
ORIGEN="externo_prueba_origen_$TS"
DESTINO="externo_prueba_$TS"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/probar-externo.XXXXXX")"
fallos=0
ok() { printf '  ✔ %s\n' "$*"; }
mal() { printf '  ✘ %s\n' "$*"; fallos=$((fallos + 1)); }

borrar_bases() {
  for b in "$ORIGEN" "$DESTINO"; do
    [[ "$b" == externo_prueba_*"$TS" ]] || continue
    MONGO_URI_CONTEO="$URI_LOCAL" node --input-type=module -e "
      import { createRequire } from 'node:module';
      const { MongoClient } = createRequire('$RAIZ/noop.js')('mongodb');
      const c = new MongoClient(process.env.MONGO_URI_CONTEO, { serverSelectionTimeoutMS: 5000 });
      await c.connect(); try { await c.db(process.argv[1]).dropDatabase(); } finally { await c.close(); }
    " "$b" 2>/dev/null || true
  done
}
trap 'borrar_bases; rm -rf "$TMP"' EXIT

export RCLONE_CONFIG=/dev/null
# Remoto de prueba: crypt sobre una carpeta local, configurado solo con variables (como en el workflow).
mkdir -p "$TMP/drive"
export RCLONE_CONFIG_PRUEBADRIVE_TYPE=alias
export RCLONE_CONFIG_PRUEBADRIVE_REMOTE="$TMP/drive"
export RCLONE_CONFIG_PRUEBA_TYPE=crypt
export RCLONE_CONFIG_PRUEBA_REMOTE=pruebadrive:motos360-respaldos
RCLONE_CONFIG_PRUEBA_PASSWORD="$(rclone obscure "clave-de-prueba-$TS")"
RCLONE_CONFIG_PRUEBA_PASSWORD2="$(rclone obscure "sal-de-prueba-$TS")"
export RCLONE_CONFIG_PRUEBA_PASSWORD RCLONE_CONFIG_PRUEBA_PASSWORD2
export RESPALDO_REMOTO=prueba:

echo "▶ Base de origen $ORIGEN (seed y una foto)…"
for b in "$ORIGEN" "$DESTINO"; do
  n="$(MONGO_URI_CONTEO="$URI_LOCAL" node scripts/mongo-conteos.mjs colecciones "$b")"
  [[ "$n" == 0 ]] || { echo "La base $b ya existe; no sigo." >&2; exit 1; }
done
MONGODB_URI="$URI_LOCAL/$ORIGEN" npm run -s seed -w @motos360/api >"$TMP/seed.log" 2>&1 || { cat "$TMP/seed.log"; exit 1; }
MONGO_URI_CONTEO="$URI_LOCAL" node --input-type=module -e "
  import { createRequire } from 'node:module';
  const require = createRequire('$RAIZ/noop.js');
  const { MongoClient, GridFSBucket } = require('mongodb');
  const c = new MongoClient(process.env.MONGO_URI_CONTEO); await c.connect();
  try {
    const b = new GridFSBucket(c.db(process.argv[1]), { bucketName: 'fotos' });
    await new Promise((ok, mal) => b.openUploadStream('foto.webp').on('finish', ok).on('error', mal).end(require('node:crypto').randomBytes(600 * 1024)));
  } finally { await c.close(); }
" "$ORIGEN"

echo "▶ Respaldo local…"
MONGODB_URI="$URI_LOCAL/$ORIGEN" scripts/respaldo-mongo.sh --destino "$TMP/local" --retencion 0 2>"$TMP/respaldo.log" || { cat "$TMP/respaldo.log"; exit 1; }
ARCHIVO="$(find "$TMP/local" -name 'respaldo-*.archive.gz' -printf '%f\n')"
[[ -n "$ARCHIVO" ]] && ok "respaldo creado: $ARCHIVO" || mal "no se creó el respaldo"

echo "▶ Respaldos falsos en el remoto para la poda…"
viejo1="respaldo-$ORIGEN-$(date -u -d '-40 days' +%Y%m%d)-070000"
viejo2="respaldo-$ORIGEN-$(date -u -d '-35 days' +%Y%m%d)-070000"
reciente="respaldo-$ORIGEN-$(date -u -d '-5 days' +%Y%m%d)-070000"
otra_base="respaldo-otra_base-$(date -u -d '-60 days' +%Y%m%d)-070000"
for f in "$viejo1" "$viejo2" "$reciente" "$otra_base"; do
  printf 'falso' >"$TMP/$f.archive.gz"; printf '{}' >"$TMP/$f.json"
  rclone copyto "$TMP/$f.archive.gz" "prueba:$f.archive.gz"
  rclone copyto "$TMP/$f.json" "prueba:$f.json"
done

echo "▶ Subir con retención de 30 días y mínimo 2…"
scripts/respaldo-externo.sh subir --origen "$TMP/local" --retencion 30 --minimo 2 2>"$TMP/subir.log" || { cat "$TMP/subir.log"; exit 1; }
cat "$TMP/subir.log"
remoto="$(rclone lsf prueba:)"
grep -qx "$ARCHIVO" <<<"$remoto" && ok "el respaldo nuevo está en el remoto" || mal "no está el respaldo nuevo"
grep -qx "$reciente.archive.gz" <<<"$remoto" && ok "se mantiene el de hace 5 días" || mal "se borró el de hace 5 días"
grep -q "$viejo1" <<<"$remoto" && mal "no se borró el de hace 40 días" || ok "se borró el de hace 40 días (y su .json)"
grep -q "$viejo2" <<<"$remoto" && mal "no se borró el de hace 35 días" || ok "se borró el de hace 35 días"
grep -qx "$otra_base.archive.gz" <<<"$remoto" && ok "no toca respaldos de otra base" || mal "borró un respaldo de otra base"

echo "▶ Mínimo de copias: con retención 1 día y mínimo 3 no baja de 3…"
scripts/respaldo-externo.sh subir --origen "$TMP/local" --retencion 1 --minimo 3 2>/dev/null
n="$(rclone lsf prueba: | grep -c "^respaldo-$ORIGEN-.*\.archive\.gz$" || true)"
[[ "$n" == 2 ]] && ok "quedan las 2 que había (nunca menos que el mínimo)" || mal "quedaron $n"

echo "▶ Lo que queda en la carpeta \"remota\" va cifrado…"
if grep -rqa "motos360\|productos\|respaldo-" "$TMP/drive" || find "$TMP/drive" -name 'respaldo-*' | grep -q .; then
  mal "se lee texto o nombres sin cifrar en la carpeta remota"
else
  ok "ni nombres ni contenido legibles"
fi

echo "▶ Bajar el último y restaurar en $DESTINO…"
BAJADO="$(scripts/respaldo-externo.sh bajar-ultimo --destino "$TMP/bajado" 2>/dev/null)"
[[ "$(basename "$BAJADO")" == "$ARCHIVO" ]] && ok "bajó el más nuevo" || mal "bajó $BAJADO"
cmp -s "$BAJADO" "$TMP/local/$ARCHIVO" && ok "el archivo bajado es idéntico al original" || mal "el archivo bajado es distinto"
if MONGODB_URI_DESTINO="$URI_LOCAL" scripts/restaurar-mongo.sh --archivo "$BAJADO" --base-destino "$DESTINO" >"$TMP/restaurar.log" 2>&1; then
  ok "restauración verificada (sha256 y conteos)"
else
  cat "$TMP/restaurar.log"; mal "la restauración falló"
fi

echo "▶ Uso incorrecto…"
scripts/respaldo-externo.sh subir --origen "$TMP/no-existe" >/dev/null 2>&1 && mal "aceptó una carpeta inexistente" || ok "rechaza una carpeta inexistente"
RESPALDO_REMOTO=sin-dos-puntos scripts/respaldo-externo.sh listar >/dev/null 2>&1 && mal "aceptó un remoto sin ':'" || ok "rechaza un remoto sin ':'"

if [[ "$fallos" -gt 0 ]]; then
  echo "✘ $fallos prueba(s) fallaron"; exit 1
fi
echo "✔ Copia externa probada: subir, cifrado, poda, bajar y restaurar"
