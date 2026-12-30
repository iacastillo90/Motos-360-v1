#!/usr/bin/env bash
# Respaldo de la base de MongoDB (tarea 8.3). Ver docs/RESPALDOS.md.
#
# Hace un mongodump comprimido (--archive --gzip) de la base que indica MONGODB_URI, con las fotos del
# panel (GridFS: fotos.files y fotos.chunks) y los PDF (documentos.*), porque viven en la misma base.
# Junto al archivo deja un manifiesto .json con los documentos por colección y el sha256 del archivo.
# Después borra los respaldos de esa misma base con más de RESPALDO_RETENCION_DIAS días (30 por defecto),
# solo los que tienen el nombre exacto que pone este script.
#
# Uso:
#   MONGODB_URI='mongodb+srv://…/motos360?…' scripts/respaldo-mongo.sh --destino ~/respaldos-mongo
#
# Opciones (o variables de entorno):
#   --destino DIR       Carpeta de los respaldos (RESPALDO_DIR). Obligatoria. Nunca dentro de public_html.
#   --retencion DIAS    Días que se guardan (RESPALDO_RETENCION_DIAS, por defecto 30). 0 = no borra nada.
#   --docker NOMBRE     Usa mongodump dentro de ese contenedor Docker (MONGO_HERRAMIENTAS_DOCKER).
#
# La URI se lee SOLO de la variable MONGODB_URI y se le pasa a mongodump en un archivo temporal con
# permisos 600 (--config), así no aparece en "ps" ni en el historial. Tiene que incluir el nombre de la base.
# Sale con 0 si todo salió bien; con otro número si algo falló (cron avisa por correo si hay salida de error).
set -euo pipefail
umask 077

DIR_SCRIPTS="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=scripts/_mongo-comun.sh
. "$DIR_SCRIPTS/_mongo-comun.sh"

uso() { sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'; }

DESTINO="${RESPALDO_DIR:-}"
RETENCION="${RESPALDO_RETENCION_DIAS:-30}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --destino) DESTINO="${2:?--destino necesita una carpeta}"; shift 2 ;;
    --retencion) RETENCION="${2:?--retencion necesita un número de días}"; shift 2 ;;
    --docker) MONGO_HERRAMIENTAS_DOCKER="${2:?--docker necesita el nombre del contenedor}"; shift 2 ;;
    -h | --help) uso; exit 0 ;;
    *) info "Opción desconocida: $1"; uso >&2; exit 2 ;;
  esac
done

[[ -n "${MONGODB_URI:-}" ]] || { info "ERROR: falta la variable MONGODB_URI."; exit 2; }
[[ -n "$DESTINO" ]] || { info "ERROR: falta --destino (o RESPALDO_DIR)."; exit 2; }
[[ "$RETENCION" =~ ^[0-9]{1,4}$ ]] || { info "ERROR: --retencion tiene que ser un número de días."; exit 2; }
case "$DESTINO" in
  *public_html*) falla "No guardes respaldos dentro de public_html: quedarían descargables desde internet." ;;
esac

BASE="$(base_de_uri "$MONGODB_URI")"
[[ -n "$BASE" ]] || falla "La URI no dice qué base respaldar (…mongodb.net/motos360?…)."
base_valida "$BASE" || falla "Nombre de base no válido en la URI: $BASE"

elegir_herramientas mongodump
mkdir -p "$DESTINO"
DESTINO="$(cd "$DESTINO" && pwd)"

# Un solo respaldo a la vez por carpeta (si cron se superpone con uno manual).
if command -v flock >/dev/null; then
  exec 9>"$DESTINO/.respaldo-mongo.lock"
  flock -n 9 || falla "Ya hay un respaldo corriendo en $DESTINO."
fi

FECHA="$(date -u +%Y%m%d-%H%M%S)"
NOMBRE="respaldo-${BASE}-${FECHA}"
ARCHIVO="$DESTINO/$NOMBRE.archive.gz"
MANIFIESTO="$DESTINO/$NOMBRE.json"
PARCIAL="$DESTINO/.$NOMBRE.parcial"
REGISTRO="$(mktemp "${TMPDIR:-/tmp}/respaldo-mongo-log.XXXXXX")"

limpiar() {
  limpiar_config
  rm -f "$PARCIAL" "$PARCIAL.json" "$REGISTRO"
}
trap limpiar EXIT

[[ ! -e "$ARCHIVO" ]] || falla "Ya existe $ARCHIVO."

info "▶ Respaldando la base '$BASE' ($HERRAMIENTA_MODO) en $ARCHIVO …"
preparar_config "$MONGODB_URI"
# Se escribe primero con nombre de "parcial": un respaldo cortado a la mitad nunca queda con el nombre
# de uno bueno (y la retención no lo cuenta).
if ! correr_herramienta mongodump --archive --gzip >"$PARCIAL" 2>"$REGISTRO"; then
  tail -n 20 "$REGISTRO" >&2
  falla "mongodump falló. No se borró ningún respaldo anterior."
fi
limpiar_config

gzip -t "$PARCIAL" 2>/dev/null || falla "El archivo quedó dañado (gzip -t). No se borró ningún respaldo anterior."

# Documentos por colección, tal como los informó mongodump ("done dumping `base.col` (N documents)").
COLECCIONES_JSON="$(
  # shellcheck disable=SC2016 # los ` son literales: mongodump encierra el nombre entre acentos graves.
  sed -n 's/.*done dumping `\([^`]*\)` (\([0-9][0-9]*\) documents\{0,1\}).*/\1 \2/p' "$REGISTRO" \
    | awk -v base="$BASE" '
        index($1, base ".") == 1 {
          col = substr($1, length(base) + 2); gsub(/["\\]/, "", col)
          printf "%s    \"%s\": %d", (n++ ? ",\n" : ""), col, $2; total += $2
        }
        END { if (n) printf "\n"; print "#TOTAL " n+0 " " total+0 }'
)"
TOTAL_LINEA="$(printf '%s\n' "$COLECCIONES_JSON" | tail -n 1)"
COLECCIONES_JSON="$(printf '%s\n' "$COLECCIONES_JSON" | sed '$d')"
read -r _ N_COLECCIONES N_DOCUMENTOS <<<"$TOTAL_LINEA"
[[ "$N_COLECCIONES" -gt 0 ]] || falla "mongodump no respaldó ninguna colección de '$BASE' (¿base vacía o nombre mal escrito?)."

BYTES="$(wc -c <"$PARCIAL" | tr -d ' ')"
SHA="$(sha256_de "$PARCIAL")"
if [[ "$HERRAMIENTA_MODO" == docker ]]; then
  VERSION_HERRAMIENTA="$(docker exec "$MONGO_HERRAMIENTAS_DOCKER" mongodump --version 2>/dev/null || true)"
else
  VERSION_HERRAMIENTA="$(mongodump --version 2>/dev/null || true)"
fi
VERSION_HERRAMIENTA="$(printf '%s\n' "$VERSION_HERRAMIENTA" | head -n 1 | sed 's/[^A-Za-z0-9 .:_-]//g')"

cat >"$PARCIAL.json" <<JSON
{
  "formato": 1,
  "base": "$BASE",
  "fecha_utc": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "archivo": "$NOMBRE.archive.gz",
  "bytes": $BYTES,
  "sha256": "$SHA",
  "herramienta": "$VERSION_HERRAMIENTA",
  "total_colecciones": $N_COLECCIONES,
  "total_documentos": $N_DOCUMENTOS,
  "colecciones": {
$COLECCIONES_JSON
  }
}
JSON

mv "$PARCIAL" "$ARCHIVO"
mv "$PARCIAL.json" "$MANIFIESTO"
chmod 600 "$ARCHIVO" "$MANIFIESTO"

info "✔ Respaldo listo: $ARCHIVO"
info "  Tamaño: $(tamano_legible "$BYTES") · Colecciones: $N_COLECCIONES · Documentos: $N_DOCUMENTOS"
for col in fotos.files fotos.chunks; do
  grep -q "\"$col\":" "$MANIFIESTO" || info "  Aviso: no hay '$col' en el respaldo (¿todavía no se sube ninguna foto desde el panel?)."
done

# Retención: solo archivos de ESTA base con el nombre exacto respaldo-<base>-AAAAMMDD-HHMMSS.(archive.gz|json),
# en la carpeta destino (sin subcarpetas), cuya fecha del nombre es anterior al límite. Nunca el recién creado.
if [[ "$RETENCION" -gt 0 ]]; then
  LIMITE="$(date -u -d "-$RETENCION days" +%Y%m%d-%H%M%S 2>/dev/null || date -u -v-"$RETENCION"d +%Y%m%d-%H%M%S)"
  PATRON="^respaldo-${BASE}-([0-9]{8}-[0-9]{6})\.(archive\.gz|json)$"
  borrados=0
  for f in "$DESTINO"/respaldo-"$BASE"-*; do
    [[ -f "$f" && ! -L "$f" ]] || continue
    n="$(basename "$f")"
    [[ "$n" =~ $PATRON ]] || continue
    fecha="${BASH_REMATCH[1]}"
    [[ "$fecha" != "$FECHA" ]] || continue
    if [[ "$fecha" < "$LIMITE" ]]; then
      rm -f -- "$f"
      borrados=$((borrados + 1))
      info "  Retención: borrado $n"
    fi
  done
  info "  Retención de $RETENCION días: $borrados archivo(s) borrado(s)."
fi
