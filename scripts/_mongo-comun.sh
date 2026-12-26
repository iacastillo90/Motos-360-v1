# shellcheck shell=bash
# Funciones compartidas por respaldo-mongo.sh y restaurar-mongo.sh (se cargan con "source").
# No se ejecuta sola. Ver docs/RESPALDOS.md.

# Mensajes a stderr para no ensuciar la salida de mongodump (que puede ir por stdout).
info() { printf '%s\n' "$*" >&2; }
falla() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

# Nombre de base aceptado: letras, números, guion y guion bajo. Evita que un nombre raro
# se cuele en los patrones de --nsInclude/--nsFrom/--nsTo o en los nombres de archivo.
base_valida() { [[ "$1" =~ ^[A-Za-z0-9_-]{1,63}$ ]]; }

# Base de datos escrita en la ruta de la URI (mongodb://host/BASE?opciones), o vacío.
base_de_uri() {
  local sin_query="${1%%\?*}" resto
  resto="${sin_query#*://}"
  [[ "$resto" == */* ]] || { printf ''; return; }
  printf '%s' "${resto#*/}"
}

# La misma URI sin la base (deja las opciones): mongorestore decide el destino con --nsTo.
uri_sin_base() {
  local uri="$1" sin_query query esquema resto hosts
  sin_query="${uri%%\?*}"
  query="${uri#"$sin_query"}"
  esquema="${sin_query%%://*}"
  resto="${sin_query#*://}"
  hosts="${resto%%/*}"
  printf '%s://%s/%s' "$esquema" "$hosts" "$query"
}

# true si todos los hosts de la URI son esta máquina. mongodb+srv nunca es local.
uri_es_local() {
  local uri="$1" sin_query resto hosts h
  [[ "$uri" == mongodb://* ]] || return 1
  sin_query="${uri%%\?*}"
  resto="${sin_query#mongodb://}"
  hosts="${resto%%/*}"
  hosts="${hosts##*@}"
  [[ -n "$hosts" ]] || return 1
  local IFS=','
  for h in $hosts; do
    case "$h" in
      \[::1\] | \[::1\]:*) ;;
      *)
        h="${h%:*}"
        case "$h" in localhost | 127.0.0.1) ;; *) return 1 ;; esac
        ;;
    esac
  done
  return 0
}

# Elige cómo correr las herramientas de MongoDB:
#  - mongodump/mongorestore instalados (PATH, o la carpeta MONGO_HERRAMIENTAS_DIR), o
#  - dentro de un contenedor Docker (MONGO_HERRAMIENTAS_DOCKER=nombre, o --docker nombre).
# Deja en HERRAMIENTA_MODO "local" o "docker".
elegir_herramientas() {
  local necesaria="$1"
  if [[ -n "${MONGO_HERRAMIENTAS_DIR:-}" ]]; then PATH="$MONGO_HERRAMIENTAS_DIR:$PATH"; fi
  if [[ -n "${MONGO_HERRAMIENTAS_DOCKER:-}" ]]; then
    command -v docker >/dev/null || falla "MONGO_HERRAMIENTAS_DOCKER está definido pero no hay comando docker."
    docker exec "$MONGO_HERRAMIENTAS_DOCKER" "$necesaria" --version >/dev/null 2>&1 \
      || falla "El contenedor '$MONGO_HERRAMIENTAS_DOCKER' no responde o no trae $necesaria."
    HERRAMIENTA_MODO=docker
  elif command -v "$necesaria" >/dev/null; then
    HERRAMIENTA_MODO=local
  else
    falla "No encuentro $necesaria. Instala MongoDB Database Tools (https://www.mongodb.com/try/download/database-tools)
       y deja la carpeta bin en el PATH o en MONGO_HERRAMIENTAS_DIR, o usa --docker <contenedor>. Ver docs/RESPALDOS.md."
  fi
}

# Escribe la URI en un archivo de configuración YAML con permisos 600, para que nunca
# aparezca como argumento visible en "ps". Deja la ruta en CONFIG_LOCAL (y CONFIG_REMOTO en Docker).
CONFIG_LOCAL=''
CONFIG_REMOTO=''
preparar_config() {
  local uri="$1"
  [[ "$uri" != *$'\n'* && "$uri" != *"'"* ]] || falla "La URI tiene caracteres no permitidos (salto de línea o comilla simple)."
  CONFIG_LOCAL="$(umask 077 && mktemp "${TMPDIR:-/tmp}/mongo-config.XXXXXX")"
  chmod 600 "$CONFIG_LOCAL"
  # Comillas simples de YAML: la URI se toma tal cual.
  printf "uri: '%s'\n" "$uri" >"$CONFIG_LOCAL"
  if [[ "$HERRAMIENTA_MODO" == docker ]]; then
    CONFIG_REMOTO="/tmp/$(basename "$CONFIG_LOCAL")"
    docker cp "$CONFIG_LOCAL" "$MONGO_HERRAMIENTAS_DOCKER:$CONFIG_REMOTO" >/dev/null
    docker exec "$MONGO_HERRAMIENTAS_DOCKER" chmod 600 "$CONFIG_REMOTO"
  fi
}

limpiar_config() {
  [[ -n "$CONFIG_LOCAL" ]] && rm -f "$CONFIG_LOCAL"
  if [[ -n "$CONFIG_REMOTO" ]]; then
    docker exec "$MONGO_HERRAMIENTAS_DOCKER" rm -f "$CONFIG_REMOTO" >/dev/null 2>&1 || true
  fi
  CONFIG_LOCAL=''
  CONFIG_REMOTO=''
}

# Corre mongodump/mongorestore con el archivo de configuración. stdin y stdout pasan tal cual
# (el respaldo sale por stdout y la restauración lo lee por stdin).
correr_herramienta() {
  local herramienta="$1"
  shift
  if [[ "$HERRAMIENTA_MODO" == docker ]]; then
    docker exec -i "$MONGO_HERRAMIENTAS_DOCKER" "$herramienta" --config "$CONFIG_REMOTO" "$@"
  else
    "$herramienta" --config "$CONFIG_LOCAL" "$@"
  fi
}

sha256_de() {
  if command -v sha256sum >/dev/null; then
    sha256sum "$1" | cut -d' ' -f1
  else
    shasum -a 256 "$1" | cut -d' ' -f1
  fi
}

tamano_legible() {
  local bytes="$1"
  if command -v numfmt >/dev/null; then numfmt --to=iec --suffix=B "$bytes"; else printf '%s bytes' "$bytes"; fi
}
