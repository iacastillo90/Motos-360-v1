#!/usr/bin/env bash
# Restaura un respaldo hecho con respaldo-mongo.sh en una base destino y verifica los conteos (tarea 8.3).
# Ver docs/RESPALDOS.md.
#
# Uso:
#   scripts/restaurar-mongo.sh --archivo respaldo-motos360-20261221-040000.archive.gz --base-destino respaldo_prueba_20261221
#
# Opciones:
#   --archivo ARCHIVO        Respaldo (.archive.gz). El manifiesto .json tiene que estar al lado.
#   --base-destino NOMBRE    Base donde se restaura (la base del respaldo se renombra con --nsFrom/--nsTo).
#   --confirmar              Permite restaurar sobre una base que YA tiene colecciones (las del respaldo se
#                            reemplazan con --drop). Además pide escribir el nombre de la base en la terminal.
#   --permitir-remoto        Permite un destino que no es esta máquina (Atlas, staging…). Siempre pide
#                            escribir el nombre de la base, aunque esté vacía.
#   --docker NOMBRE          Usa mongorestore dentro de ese contenedor (MONGO_HERRAMIENTAS_DOCKER).
#
# Destino: variable MONGODB_URI_DESTINO (por defecto mongodb://localhost:27017). Si trae una base en la
# ruta, se ignora: manda --base-destino. La URI se pasa a mongorestore en un archivo con permisos 600.
#
# Por defecto se niega a: restaurar fuera de localhost, y restaurar sobre una base que ya existe.
# Códigos de salida: 0 bien · 1 falló · 2 uso incorrecto · 3 bloqueado por una protección.
set -euo pipefail
umask 077

DIR_SCRIPTS="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=scripts/_mongo-comun.sh
. "$DIR_SCRIPTS/_mongo-comun.sh"

uso() { sed -n '2,24p' "$0" | sed 's/^# \{0,1\}//'; }
bloqueado() { info "BLOQUEADO: $*"; exit 3; }

ARCHIVO=''
BASE_DESTINO=''
CONFIRMAR=0
PERMITIR_REMOTO=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --archivo) ARCHIVO="${2:?--archivo necesita un archivo}"; shift 2 ;;
    --base-destino) BASE_DESTINO="${2:?--base-destino necesita un nombre}"; shift 2 ;;
    --confirmar) CONFIRMAR=1; shift ;;
    --permitir-remoto) PERMITIR_REMOTO=1; shift ;;
    --docker) MONGO_HERRAMIENTAS_DOCKER="${2:?--docker necesita el nombre del contenedor}"; shift 2 ;;
    -h | --help) uso; exit 0 ;;
    *) info "Opción desconocida: $1"; uso >&2; exit 2 ;;
  esac
done

[[ -n "$ARCHIVO" && -n "$BASE_DESTINO" ]] || { info "ERROR: faltan --archivo y --base-destino."; uso >&2; exit 2; }
[[ -f "$ARCHIVO" ]] || { info "ERROR: no existe $ARCHIVO"; exit 2; }
base_valida "$BASE_DESTINO" || { info "ERROR: nombre de base no válido: $BASE_DESTINO"; exit 2; }
case "$BASE_DESTINO" in admin | local | config) bloqueado "no se restaura sobre la base de sistema '$BASE_DESTINO'." ;; esac

MANIFIESTO="${ARCHIVO%.archive.gz}.json"
[[ "$MANIFIESTO" != "$ARCHIVO" && -f "$MANIFIESTO" ]] || { info "ERROR: falta el manifiesto $MANIFIESTO (lo deja respaldo-mongo.sh al lado del archivo)."; exit 2; }
command -v node >/dev/null || falla "Falta node (se usa para leer el manifiesto y contar documentos)."

campo_manifiesto() {
  node -e 'const m = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); const v = m[process.argv[2]]; if (v === undefined) process.exit(1); console.log(v);' "$MANIFIESTO" "$1"
}
BASE_ORIGEN="$(campo_manifiesto base)" || falla "El manifiesto no dice la base de origen."
SHA_ESPERADO="$(campo_manifiesto sha256)" || falla "El manifiesto no trae sha256."
base_valida "$BASE_ORIGEN" || falla "Base de origen no válida en el manifiesto: $BASE_ORIGEN"

URI_DESTINO="$(uri_sin_base "${MONGODB_URI_DESTINO:-mongodb://localhost:27017}")"
URI_VISIBLE="$(printf '%s' "$URI_DESTINO" | sed -E 's#//[^@/]*@#//***@#; s#\?.*##')"

# 1) Protección: destino fuera de esta máquina.
ES_LOCAL=1
if ! uri_es_local "$URI_DESTINO"; then
  ES_LOCAL=0
  [[ "$PERMITIR_REMOTO" -eq 1 ]] || bloqueado "el destino ($URI_VISIBLE) no es localhost. Para restaurar en Atlas o staging agrega --permitir-remoto (ver docs/RESPALDOS.md)."
  [[ "$CONFIRMAR" -eq 1 ]] || bloqueado "restaurar fuera de localhost necesita también --confirmar."
fi

# 2) El archivo es el mismo que se respaldó.
info "▶ Revisando el archivo (sha256)…"
[[ "$(sha256_de "$ARCHIVO")" == "$SHA_ESPERADO" ]] || falla "El sha256 de $ARCHIVO no coincide con el manifiesto: archivo dañado o cambiado."
gzip -t "$ARCHIVO" 2>/dev/null || falla "El archivo no es un gzip válido."

# 3) Protección: base destino que ya existe.
export MONGO_URI_CONTEO="$URI_DESTINO"
N_EXISTENTES="$(node "$DIR_SCRIPTS/mongo-conteos.mjs" colecciones "$BASE_DESTINO")" || falla "No pude conectarme al destino ($URI_VISIBLE)."
DROP=()
if [[ "$N_EXISTENTES" -gt 0 ]]; then
  [[ "$CONFIRMAR" -eq 1 ]] || bloqueado "la base '$BASE_DESTINO' ya existe en $URI_VISIBLE ($N_EXISTENTES colecciones). Usa una base nueva, o --confirmar para reemplazarla."
  DROP=(--drop)
fi

# 4) Confirmación escrita: al pisar una base existente, y siempre fuera de localhost.
if [[ "$N_EXISTENTES" -gt 0 || "$ES_LOCAL" -eq 0 ]]; then
  [[ "$CONFIRMAR" -eq 1 ]] || bloqueado "restaurar fuera de localhost necesita también --confirmar."
  { exec 8<>/dev/tty; } 2>/dev/null || bloqueado "hace falta una terminal para escribir la confirmación."
  info ""
  info "Vas a restaurar '$BASE_ORIGEN' ($(basename "$ARCHIVO")) en la base '$BASE_DESTINO' de $URI_VISIBLE."
  [[ "$N_EXISTENTES" -gt 0 ]] && info "La base YA EXISTE: las colecciones que vienen en el respaldo se borran y se reemplazan."
  printf 'Escribe el nombre de la base destino para seguir: ' >&8
  read -r ESCRITO <&8 || ESCRITO=''
  exec 8>&-
  [[ "$ESCRITO" == "$BASE_DESTINO" ]] || bloqueado "el nombre escrito no coincide. No se cambió nada."
fi

elegir_herramientas mongorestore
REGISTRO="$(mktemp "${TMPDIR:-/tmp}/restaurar-mongo-log.XXXXXX")"
trap 'limpiar_config; rm -f "$REGISTRO"' EXIT
preparar_config "$URI_DESTINO"

info "▶ Restaurando '$BASE_ORIGEN' → '$BASE_DESTINO' en $URI_VISIBLE ($HERRAMIENTA_MODO)…"
if ! correr_herramienta mongorestore --archive --gzip --stopOnError "${DROP[@]}" \
  --nsInclude "${BASE_ORIGEN}.*" --nsFrom "${BASE_ORIGEN}.*" --nsTo "${BASE_DESTINO}.*" <"$ARCHIVO" 2>"$REGISTRO"; then
  tail -n 20 "$REGISTRO" >&2
  falla "mongorestore falló."
fi
limpiar_config
grep -E 'document\(s\) restored' "$REGISTRO" | sed 's/^[^ \t]*[ \t]*/  /' >&2 || true

info "▶ Comparando conteos con el manifiesto…"
node "$DIR_SCRIPTS/mongo-conteos.mjs" comparar "$MANIFIESTO" "$BASE_DESTINO" || falla "La restauración no cuadra con el manifiesto."
info "✔ Restauración verificada en '$BASE_DESTINO'."
