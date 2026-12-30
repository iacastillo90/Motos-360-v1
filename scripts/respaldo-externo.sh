#!/usr/bin/env bash
# Copia de los respaldos de MongoDB fuera de Atlas y de Hostinger (tarea 8.3). Ver docs/RESPALDOS.md, "Respaldo diario a Google Drive".
#
# Sube, lista, baja y poda respaldos hechos por respaldo-mongo.sh en un remoto de rclone. En el workflow
# de GitHub Actions (.github/workflows/respaldo.yml) el remoto es "cifrado:", un rclone crypt sobre una
# carpeta de Google Drive de la cuenta original: lo que llega a Drive va cifrado (contenido y nombres).
#
# Uso:
#   scripts/respaldo-externo.sh subir --origen DIR [--retencion DIAS] [--minimo N]
#   scripts/respaldo-externo.sh listar
#   scripts/respaldo-externo.sh bajar-ultimo --destino DIR
#
#   subir         Sube cada par respaldo-BASE-AAAAMMDD-HHMMSS.archive.gz + .json de DIR, revisa que
#                 quedaron con el mismo tamaño y después borra del remoto los de esa base con más de
#                 DIAS días según la fecha del nombre (30 por defecto; 0 = no borra nada). Nunca deja
#                 menos de N respaldos de esa base (3 por defecto), aunque sean viejos.
#   listar        Muestra los respaldos del remoto, del más nuevo al más viejo.
#   bajar-ultimo  Baja el respaldo más nuevo (archivo y manifiesto) a DIR, para restaurar-mongo.sh.
#
# Variables:
#   RESPALDO_REMOTO   Remoto de rclone, con ":" (por defecto "cifrado:"). La configuración de rclone
#                     llega por variables RCLONE_CONFIG_<REMOTO>_… (ver el workflow), nunca en un archivo
#                     del repositorio.
#   RESPALDO_BASE     Solo para "subir": limita la poda a esa base (por defecto, la del primer respaldo).
#
# Códigos de salida: 0 bien, 1 falló, 2 uso incorrecto.
set -euo pipefail
umask 077

info() { printf '%s\n' "$*" >&2; }
falla() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
uso() { sed -n '2,29p' "$0" | sed 's/^# \{0,1\}//'; }

REMOTO="${RESPALDO_REMOTO:-cifrado:}"
# Sin archivo de configuración: todo llega por variables RCLONE_CONFIG_<REMOTO>_… (y no avisa que falta el archivo).
export RCLONE_CONFIG="${RCLONE_CONFIG:-/dev/null}"
[[ "$REMOTO" == *:* ]] || { info "ERROR: RESPALDO_REMOTO tiene que ser un remoto de rclone (por ejemplo cifrado:)."; exit 2; }
command -v rclone >/dev/null || falla "No encuentro rclone (https://rclone.org/install/)."

# Nombre exacto que deja respaldo-mongo.sh. La fecha va en el nombre: la poda no depende de la hora
# de modificación que guarde el almacenamiento.
PATRON='^respaldo-([A-Za-z0-9_-]{1,63})-([0-9]{8})-([0-9]{6})\.archive\.gz$'

# Archivos .archive.gz del remoto con nombre de respaldo, del más nuevo al más viejo.
listar_archivos() {
  rclone lsf --files-only --max-depth 1 "$REMOTO" 2>/dev/null | grep -E "$PATRON" \
    | sed -E "s/$PATRON/\\2\\3 &/" | sort -r | cut -d' ' -f2- || true
}

fecha_de() { [[ "$1" =~ $PATRON ]] && printf '%s' "${BASH_REMATCH[2]}"; }
base_de() { [[ "$1" =~ $PATRON ]] && printf '%s' "${BASH_REMATCH[1]}"; }

cmd_listar() {
  local archivos
  archivos="$(listar_archivos)"
  if [[ -z "$archivos" ]]; then
    info "No hay respaldos en $REMOTO."
    return 0
  fi
  rclone lsl --max-depth 1 "$REMOTO" 2>/dev/null | grep -E 'respaldo-.*\.(archive\.gz|json)$' | sort -k4 -r
}

cmd_subir() {
  local origen='' retencion="${RESPALDO_RETENCION_DIAS:-30}" minimo=3
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --origen) origen="${2:?--origen necesita una carpeta}"; shift 2 ;;
      --retencion) retencion="${2:?--retencion necesita un número de días}"; shift 2 ;;
      --minimo) minimo="${2:?--minimo necesita un número}"; shift 2 ;;
      *) info "Opción desconocida: $1"; uso >&2; exit 2 ;;
    esac
  done
  [[ -n "$origen" && -d "$origen" ]] || { info "ERROR: falta --origen con la carpeta de los respaldos."; exit 2; }
  [[ "$retencion" =~ ^[0-9]{1,4}$ ]] || { info "ERROR: --retencion tiene que ser un número de días."; exit 2; }
  [[ "$minimo" =~ ^[1-9][0-9]{0,2}$ ]] || { info "ERROR: --minimo tiene que ser un número mayor que 0."; exit 2; }

  local archivos=() a nombre base_poda="${RESPALDO_BASE:-}"
  while IFS= read -r a; do archivos+=("$a"); done < <(find "$origen" -maxdepth 1 -type f -name 'respaldo-*.archive.gz' -printf '%f\n' | sort)
  [[ ${#archivos[@]} -gt 0 ]] || falla "No hay respaldos (respaldo-*.archive.gz) en $origen."

  for a in "${archivos[@]}"; do
    [[ "$a" =~ $PATRON ]] || falla "Nombre inesperado: $a"
    nombre="${a%.archive.gz}"
    [[ -f "$origen/$nombre.json" ]] || falla "Falta el manifiesto $nombre.json junto a $a."
    [[ -n "$base_poda" ]] || base_poda="$(base_de "$a")"
    info "▶ Subiendo $a a $REMOTO …"
    rclone copyto "$origen/$a" "$REMOTO$a"
    rclone copyto "$origen/$nombre.json" "$REMOTO$nombre.json"
    # Revisión: el archivo existe en el remoto con el mismo tamaño (con crypt no hay hash común; el
    # sha256 del manifiesto se revisa al restaurar).
    local local_bytes remoto_bytes
    local_bytes="$(wc -c <"$origen/$a" | tr -d ' ')"
    remoto_bytes="$(rclone size --json "$REMOTO$a" | sed -n 's/.*"bytes":\([0-9]*\).*/\1/p')"
    [[ "$remoto_bytes" == "$local_bytes" ]] || falla "El archivo subido no tiene el mismo tamaño ($remoto_bytes en $REMOTO, $local_bytes en local). No se borró nada."
    info "✔ Subido y revisado: $a ($local_bytes bytes)"
  done

  [[ "$retencion" -gt 0 ]] || { info "Retención 0: no se borra nada."; return 0; }

  # Poda: solo archivos de esta base con el nombre exacto, más viejos que la retención, y nunca
  # dejando menos de "minimo" respaldos de esta base.
  local limite de_la_base=() viejo total borrados=0
  limite="$(date -u -d "-$retencion days" +%Y%m%d)"
  while IFS= read -r a; do
    [[ -n "$a" && "$(base_de "$a")" == "$base_poda" ]] && de_la_base+=("$a")
  done < <(listar_archivos)
  total=${#de_la_base[@]}
  for ((i = minimo; i < total; i++)); do
    viejo="${de_la_base[$i]}"
    if [[ "$(fecha_de "$viejo")" < "$limite" ]]; then
      nombre="${viejo%.archive.gz}"
      info "  Borrando respaldo de más de $retencion días: $viejo"
      rclone deletefile "$REMOTO$viejo"
      rclone deletefile "$REMOTO$nombre.json" 2>/dev/null || true
      borrados=$((borrados + 1))
    fi
  done
  info "✔ Retención: $borrados respaldo(s) borrado(s); quedan $((total - borrados)) de '$base_poda' en $REMOTO."
}

cmd_bajar_ultimo() {
  local destino=''
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --destino) destino="${2:?--destino necesita una carpeta}"; shift 2 ;;
      *) info "Opción desconocida: $1"; uso >&2; exit 2 ;;
    esac
  done
  [[ -n "$destino" ]] || { info "ERROR: falta --destino."; exit 2; }
  case "$destino" in *public_html*) falla "No bajes respaldos dentro de public_html." ;; esac
  local ultimo nombre
  ultimo="$(listar_archivos | head -n 1)"
  [[ -n "$ultimo" ]] || falla "No hay respaldos en $REMOTO."
  nombre="${ultimo%.archive.gz}"
  mkdir -p "$destino"
  rclone copyto "$REMOTO$ultimo" "$destino/$ultimo"
  rclone copyto "$REMOTO$nombre.json" "$destino/$nombre.json"
  chmod 600 "$destino/$ultimo" "$destino/$nombre.json"
  info "✔ Bajado: $destino/$ultimo"
  printf '%s\n' "$destino/$ultimo"
}

accion="${1:-}"
[[ $# -gt 0 ]] && shift
case "$accion" in
  subir) cmd_subir "$@" ;;
  listar) cmd_listar ;;
  bajar-ultimo) cmd_bajar_ultimo "$@" ;;
  -h | --help) uso ;;
  *) uso >&2; exit 2 ;;
esac
