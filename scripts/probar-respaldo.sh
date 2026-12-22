#!/usr/bin/env bash
# Prueba de punta a punta de respaldo-mongo.sh y restaurar-mongo.sh contra el MongoDB LOCAL (tarea 8.3).
# Ver docs/RESPALDOS.md.
#
#   scripts/probar-respaldo.sh                 # usa mongodump/mongorestore del PATH, o el contenedor "mongo"
#   MONGO_HERRAMIENTAS_DOCKER=mongo scripts/probar-respaldo.sh
#
# Crea dos bases nuevas con nombre propio (respaldo_prueba_origen_<fecha> y respaldo_prueba_<fecha>),
# carga el catálogo de ejemplo (seed), un usuario y una foto en GridFS, respalda, restaura en la otra
# base, compara conteos y los bytes de la foto, prueba las protecciones y la retención, y al final
# borra SOLO esas dos bases. Nunca se conecta a nada que no sea localhost:27017.
# shellcheck disable=SC2015 # ok y mal siempre devuelven 0: "cond && ok || mal" es seguro aquí.
set -euo pipefail
cd "$(dirname "$0")/.."
RAIZ="$(pwd)"

URI_LOCAL='mongodb://localhost:27017'
TS="$(date -u +%Y%m%d%H%M%S)"
ORIGEN="respaldo_prueba_origen_$TS"
DESTINO="respaldo_prueba_$TS"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/probar-respaldo.XXXXXX")"
SALIDA="$TMP/respaldos"
fallos=0

if [[ -z "${MONGO_HERRAMIENTAS_DOCKER:-}" ]] && ! command -v mongodump >/dev/null; then
  export MONGO_HERRAMIENTAS_DOCKER=mongo
fi

ok() { printf '  ✔ %s\n' "$*"; }
mal() { printf '  ✘ %s\n' "$*"; fallos=$((fallos + 1)); }

# Ayudante en node con el driver del repo, siempre contra localhost.
mongo_node() {
  MONGO_URI_CONTEO="$URI_LOCAL" node --input-type=module -e "
    import { createRequire } from 'node:module';
    const require = createRequire('$RAIZ/noop.js');
    const { MongoClient, GridFSBucket } = require('mongodb');
    const crypto = require('node:crypto');
    const cliente = new MongoClient(process.env.MONGO_URI_CONTEO, { serverSelectionTimeoutMS: 5000 });
    await cliente.connect();
    try { $1 } finally { await cliente.close(); }
  " "${@:2}"
}

borrar_bases() {
  # Solo las dos bases que creó esta corrida (el nombre lleva la fecha de esta corrida).
  for b in "$ORIGEN" "$DESTINO"; do
    [[ "$b" == respaldo_prueba_*"$TS" ]] || continue
    mongo_node "await cliente.db(process.argv[1]).dropDatabase();" "$b" 2>/dev/null || true
  done
}
terminar() {
  borrar_bases
  rm -rf "$TMP"
}
trap terminar EXIT

echo "▶ Bases de esta prueba: $ORIGEN → $DESTINO (en $URI_LOCAL)"
for b in "$ORIGEN" "$DESTINO"; do
  n="$(MONGO_URI_CONTEO="$URI_LOCAL" node scripts/mongo-conteos.mjs colecciones "$b")"
  [[ "$n" == 0 ]] || { echo "La base $b ya existe; no sigo." >&2; trap - EXIT; rm -rf "$TMP"; exit 1; }
done

echo "▶ Cargando datos en $ORIGEN (seed, usuario y una foto en GridFS)…"
MONGODB_URI="$URI_LOCAL/$ORIGEN" npm run -s seed -w @motos360/api >"$TMP/seed.log" 2>&1 || { cat "$TMP/seed.log"; exit 1; }
MONGODB_URI="$URI_LOCAL/$ORIGEN" ADMIN_PASSWORD="clave-larga-de-prueba-123" npm run -s crear-admin -w @motos360/api -- pruebas@ejemplo.cl >>"$TMP/seed.log" 2>&1 \
  || { cat "$TMP/seed.log"; exit 1; }
# Foto de 1,5 MB de bytes al azar: ocupa varios trozos de GridFS (fotos.chunks), como una foto real.
MD5_ORIGEN="$(mongo_node "
  const datos = crypto.randomBytes(1536 * 1024);
  const b = new GridFSBucket(cliente.db(process.argv[1]), { bucketName: 'fotos' });
  await new Promise((ok, mal) => b.openUploadStream('0123456789abcdef01234567.webp', { metadata: { contentType: 'image/webp' } })
    .on('finish', ok).on('error', mal).end(datos));
  console.log(crypto.createHash('md5').update(datos).digest('hex'));
" "$ORIGEN")"

echo "▶ Respaldo…"
mkdir -p "$SALIDA"
# Archivos de mentira para la retención: solo deben borrarse los dos "viejos" de esta base.
for f in \
  "respaldo-$ORIGEN-20200101-000000.archive.gz" "respaldo-$ORIGEN-20200101-000000.json" \
  "respaldo-$ORIGEN-$(date -u -d '-2 days' +%Y%m%d)-000000.archive.gz" \
  "respaldo-otra_base-20200101-000000.archive.gz" \
  "respaldo-$ORIGEN-20200101-000000.archive.gz.bak" \
  "notas-20200101.txt"; do
  : >"$SALIDA/$f"
done
MONGODB_URI="$URI_LOCAL/$ORIGEN" scripts/respaldo-mongo.sh --destino "$SALIDA" | tee "$TMP/respaldo.log"
ARCHIVO=''
for f in "$SALIDA"/respaldo-"$ORIGEN"-"$(date -u +%Y%m%d)"-*.archive.gz; do ARCHIVO="$f"; done
[[ -s "$ARCHIVO" ]] && ok "archivo creado: $(basename "$ARCHIVO")" || mal "no se creó el archivo"
for col in fotos.files fotos.chunks productos usuarios; do
  grep -q "\"$col\":" "${ARCHIVO%.archive.gz}.json" && ok "manifiesto incluye $col" || mal "manifiesto sin $col"
done
[[ "$(stat -c %a "$ARCHIVO")" == 600 ]] && ok "archivo con permisos 600" || mal "permisos del archivo: $(stat -c %a "$ARCHIVO")"

echo "▶ Retención…"
[[ ! -e "$SALIDA/respaldo-$ORIGEN-20200101-000000.archive.gz" && ! -e "$SALIDA/respaldo-$ORIGEN-20200101-000000.json" ]] \
  && ok "borró los respaldos viejos de esta base" || mal "no borró los respaldos viejos"
for f in "respaldo-otra_base-20200101-000000.archive.gz" "respaldo-$ORIGEN-20200101-000000.archive.gz.bak" "notas-20200101.txt"; do
  [[ -e "$SALIDA/$f" ]] && ok "no tocó $f" || mal "borró $f"
done
ls "$SALIDA"/respaldo-"$ORIGEN"-"$(date -u -d '-2 days' +%Y%m%d)"-000000.archive.gz >/dev/null 2>&1 && ok "guardó el de hace 2 días" || mal "borró el de hace 2 días"

echo "▶ Restauración en $DESTINO…"
if scripts/restaurar-mongo.sh --archivo "$ARCHIVO" --base-destino "$DESTINO" | tee "$TMP/restaurar.log"; then
  ok "restauración verificada contra el manifiesto"
else
  mal "la restauración falló"
fi
MD5_DESTINO="$(mongo_node "
  const b = new GridFSBucket(cliente.db(process.argv[1]), { bucketName: 'fotos' });
  const partes = [];
  for await (const p of b.openDownloadStreamByName('0123456789abcdef01234567.webp')) partes.push(p);
  console.log(crypto.createHash('md5').update(Buffer.concat(partes)).digest('hex'));
" "$DESTINO")"
[[ "$MD5_ORIGEN" == "$MD5_DESTINO" ]] && ok "la foto restaurada es idéntica (md5 $MD5_DESTINO)" || mal "la foto restaurada no coincide"
INDICES="$(mongo_node "
  const a = await cliente.db(process.argv[1]).collection('productos').indexes();
  const b = await cliente.db(process.argv[2]).collection('productos').indexes();
  console.log(a.length === b.length ? 'iguales' : a.length + ' vs ' + b.length);
" "$ORIGEN" "$DESTINO")"
[[ "$INDICES" == iguales ]] && ok "índices de productos restaurados" || mal "índices distintos: $INDICES"

echo "▶ Protecciones (deben bloquear con código 3)…"
esperar_3() {
  local desc="$1" rc=0
  shift
  "$@" >"$TMP/p.log" 2>&1 </dev/null || rc=$?
  [[ "$rc" == 3 ]] && ok "$desc" || { mal "$desc (salió con $rc)"; cat "$TMP/p.log"; }
}
esperar_3 "no pisa una base existente sin --confirmar" scripts/restaurar-mongo.sh --archivo "$ARCHIVO" --base-destino "$DESTINO"
esperar_3 "con --confirmar pero sin terminal para escribir el nombre, no sigue" scripts/restaurar-mongo.sh --archivo "$ARCHIVO" --base-destino "$DESTINO" --confirmar
esperar_3 "rechaza un destino mongodb+srv" env MONGODB_URI_DESTINO='mongodb+srv://u:p@cluster0.ejemplo.mongodb.net/' scripts/restaurar-mongo.sh --archivo "$ARCHIVO" --base-destino otra
esperar_3 "rechaza un destino con un host remoto" env MONGODB_URI_DESTINO='mongodb://localhost:27017,10.0.0.5:27017/' scripts/restaurar-mongo.sh --archivo "$ARCHIVO" --base-destino otra
esperar_3 "remoto con --permitir-remoto pero sin --confirmar, no sigue" env MONGODB_URI_DESTINO='mongodb+srv://u:p@cluster0.ejemplo.mongodb.net/' scripts/restaurar-mongo.sh --archivo "$ARCHIVO" --base-destino otra --permitir-remoto
esperar_3 "no restaura sobre admin" scripts/restaurar-mongo.sh --archivo "$ARCHIVO" --base-destino admin
if command -v script >/dev/null; then
  rc=0
  script -qec "scripts/restaurar-mongo.sh --archivo '$ARCHIVO' --base-destino '$DESTINO' --confirmar" /dev/null <<<"otro_nombre" >"$TMP/p.log" 2>&1 || rc=$?
  grep -q 'no coincide' "$TMP/p.log" && ok "con --confirmar y el nombre mal escrito, no sigue" || { mal "confirmación con nombre equivocado"; cat "$TMP/p.log"; }
  script -qec "scripts/restaurar-mongo.sh --archivo '$ARCHIVO' --base-destino '$DESTINO' --confirmar" /dev/null <<<"$DESTINO" >"$TMP/p.log" 2>&1 || rc=$?
  grep -q 'Restauración verificada' "$TMP/p.log" && ok "con --confirmar y el nombre bien escrito, reemplaza y verifica" || { mal "confirmación con nombre correcto"; cat "$TMP/p.log"; }
fi

echo "▶ Archivo dañado y errores del respaldo…"
cp "$ARCHIVO" "$TMP/danado.archive.gz"
cp "${ARCHIVO%.archive.gz}.json" "$TMP/danado.json"
printf 'x' >>"$TMP/danado.archive.gz"
rc=0
scripts/restaurar-mongo.sh --archivo "$TMP/danado.archive.gz" --base-destino "otra_$TS" >"$TMP/p.log" 2>&1 || rc=$?
[[ "$rc" == 1 ]] && grep -q sha256 "$TMP/p.log" && ok "rechaza un archivo cambiado (sha256)" || mal "aceptó un archivo cambiado (salió con $rc)"
rc=0
MONGODB_URI="$URI_LOCAL/?x=1" scripts/respaldo-mongo.sh --destino "$TMP/b2" >/dev/null 2>&1 || rc=$?
[[ "$rc" != 0 ]] && ok "falla si la URI no dice la base" || mal "no falló sin base"
rc=0
MONGODB_URI="mongodb://localhost:1/$ORIGEN?serverSelectionTimeoutMS=1500" scripts/respaldo-mongo.sh --destino "$TMP/b3" >/dev/null 2>&1 || rc=$?
[[ "$rc" != 0 ]] && ok "sale con error si no hay servidor" || mal "no falló sin servidor"
restos=("$TMP"/b3/respaldo-* "$TMP"/b3/.respaldo-*.parcial*)
[[ ! -e "${restos[0]}" && ! -e "${restos[1]}" ]] && ok "no deja archivos a medias" || mal "dejó archivos: $(ls -A "$TMP/b3")"
rc=0
MONGODB_URI="$URI_LOCAL/$ORIGEN" scripts/respaldo-mongo.sh --destino "$TMP/public_html/x" >/dev/null 2>&1 || rc=$?
[[ "$rc" != 0 ]] && ok "se niega a guardar dentro de public_html" || mal "guardó en public_html"

echo
if [[ "$fallos" -eq 0 ]]; then
  echo "✔ Prueba de respaldo y restauración: todo OK. Se borran $ORIGEN y $DESTINO."
else
  echo "✘ $fallos comprobación(es) fallaron."
  exit 1
fi
