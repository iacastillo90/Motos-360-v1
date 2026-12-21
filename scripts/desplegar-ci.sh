#!/usr/bin/env bash
# Pasos del despliegue automático (tarea 8.5) que corre .github/workflows/deploy.yml en GitHub Actions.
# Guía: docs/DESPLIEGUE.md, sección "Despliegue automático con aprobación (8.5)".
#
# No está pensado para correrlo a mano: lee las credenciales de variables de entorno que el workflow
# llena con los secrets y vars del environment de GitHub (staging o produccion).
#
#   ./scripts/desplegar-ci.sh revisar        # falla temprano si falta un secreto o una variable, o no calzan con el ambiente
#   ./scripts/desplegar-ci.sh ssh            # deja la clave y el known_hosts fijado en ~/.ssh y prueba la conexión
#   ./scripts/desplegar-ci.sh api <tar.gz>   # respalda la API en el servidor, sube el código nuevo y la reinicia
#   ./scripts/desplegar-ci.sh salud          # espera /salud con reintentos; si no responde, vuelve la API al respaldo y falla
#   ./scripts/desplegar-ci.sh respaldar-tienda  # copia con fecha de la carpeta de la tienda, fuera de public_html
#
# La tienda se compila y se sube con los scripts de siempre (build-staging.sh y deploy-hostinger.sh).
# Las variables de entorno de la API (JWT_SECRET, MONGODB_URI, Mercado Pago…) viven en hPanel: aquí no se tocan.
set -euo pipefail
cd "$(dirname "$0")/.."

# Cuántos respaldos se guardan en el servidor por ambiente (de la tienda y de la API)
RESPALDOS_A_GUARDAR="${RESPALDOS_A_GUARDAR:-5}"
SSH_DIR="${HOME}/.ssh"
CLAVE="${SSH_DIR}/motos360_despliegue"
KNOWN_HOSTS="${SSH_DIR}/known_hosts_motos360"

falla() { echo "::error::$*" >&2; exit 1; }

# Respaldos: fuera de public_html (no se pueden publicar) y separados por ambiente.
# Una ruta relativa queda en el home del usuario SSH.
dir_respaldos() { echo "${HOSTINGER_RESPALDOS_DIR:-respaldos-despliegue}/${AMBIENTE}"; }
# Una ruta lista para el shell remoto: citada y, si es relativa, colgando del home (~/…) aunque se haga cd.
# shellcheck disable=SC2088 # el ~ se escribe a propósito sin expandir: lo expande el shell del servidor
rr() { case "$1" in /*) printf '%q' "$1" ;; *) printf '~/%q' "$1" ;; esac; }

revisar() {
  local faltan=() v
  case "${AMBIENTE:-}" in
    staging|produccion) ;;
    *) falla "AMBIENTE debe ser staging o produccion (llegó '${AMBIENTE:-}')." ;;
  esac
  # Secrets del environment
  for v in HOSTINGER_SSH_HOST HOSTINGER_SSH_PORT HOSTINGER_SSH_USER HOSTINGER_SSH_KEY HOSTINGER_KNOWN_HOSTS; do
    [ -n "${!v:-}" ] || faltan+=("secret $v")
  done
  # Vars del environment
  for v in VITE_API_URL HOSTINGER_WEB_DIR HOSTINGER_API_DIR HOSTINGER_API_REINICIO; do
    [ -n "${!v:-}" ] || faltan+=("variable $v")
  done
  if [ "${#faltan[@]}" -gt 0 ]; then
    printf '::error::Falta en el environment "%s" de GitHub: %s\n' "$AMBIENTE" "${faltan[*]}" >&2
    echo "Créalos en Settings → Environments → ${AMBIENTE} (docs/DESPLIEGUE.md, sección 8.5). No se publicó nada." >&2
    exit 1
  fi

  [[ "$HOSTINGER_SSH_PORT" =~ ^[0-9]+$ ]] || falla "HOSTINGER_SSH_PORT debe ser un número (por ejemplo 65002)."
  [[ "$HOSTINGER_SSH_HOST" =~ ^[A-Za-z0-9.-]+$ ]] || falla "HOSTINGER_SSH_HOST debe ser solo el nombre del servidor, sin usuario ni puerto."
  [[ "$HOSTINGER_SSH_USER" =~ ^[A-Za-z0-9._-]+$ ]] || falla "HOSTINGER_SSH_USER tiene caracteres no válidos."
  # El known_hosts tiene que traer la huella de ESTE servidor (con el puerto, como lo escribe ssh-keyscan -p)
  grep -qE "(^|[ ,])(\[${HOSTINGER_SSH_HOST//./\\.}\]:${HOSTINGER_SSH_PORT}|${HOSTINGER_SSH_HOST//./\\.})[ ,]" <<<"$HOSTINGER_KNOWN_HOSTS" \
    || falla "HOSTINGER_KNOWN_HOSTS no trae la huella de ${HOSTINGER_SSH_HOST} (puerto ${HOSTINGER_SSH_PORT}). Genérala con ssh-keyscan -p y compárala con la de hPanel."

  local d
  for d in HOSTINGER_WEB_DIR HOSTINGER_API_DIR; do
    [[ "${!d}" =~ ^/[A-Za-z0-9._/-]+$ ]] || falla "$d debe ser una ruta absoluta sin espacios (llegó '${!d}')."
    case "${!d%/}" in /|/home|/home/*/domains|"/home/${HOSTINGER_SSH_USER}") falla "$d apunta demasiado arriba (${!d}): debe ser la carpeta del sitio o de la app." ;; esac
  done
  [ "${HOSTINGER_WEB_DIR%/}" != "${HOSTINGER_API_DIR%/}" ] || falla "La tienda y la API no pueden estar en la misma carpeta."
  [[ "$(dir_respaldos)" =~ ^[A-Za-z0-9._/-]+$ ]] || falla "HOSTINGER_RESPALDOS_DIR tiene caracteres no válidos."
  case "$(dir_respaldos)" in "${HOSTINGER_WEB_DIR%/}"/*|*public_html*) falla "Los respaldos no pueden quedar dentro de public_html: serían públicos." ;; esac

  case "$VITE_API_URL" in https://*) ;; *) falla "VITE_API_URL debe empezar con https://." ;; esac
  # Que nadie publique producción contra la API de staging ni staging contra la de producción
  if [ "$AMBIENTE" = staging ]; then
    case "$HOSTINGER_WEB_DIR" in *staging*) ;; *) falla "En staging, HOSTINGER_WEB_DIR tiene que contener 'staging' (docs/STAGING.md §2)." ;; esac
    case "$HOSTINGER_API_DIR" in *staging*) ;; *) falla "En staging, HOSTINGER_API_DIR tiene que contener 'staging'." ;; esac
    case "${VITE_API_URL%/}" in *staging*) ;; *) falla "En staging, VITE_API_URL tiene que ser la API de staging (llegó ${VITE_API_URL})." ;; esac
  else
    case "$HOSTINGER_WEB_DIR$HOSTINGER_API_DIR${VITE_API_URL}" in *staging*) falla "El environment produccion tiene rutas o URL de staging." ;; esac
  fi
  echo "✔ Configuración de ${AMBIENTE} completa: tienda en ${HOSTINGER_WEB_DIR}, API en ${HOSTINGER_API_DIR} (${VITE_API_URL})."
}

preparar_ssh() {
  install -d -m 700 "$SSH_DIR"
  (umask 077; printf '%s\n' "$HOSTINGER_SSH_KEY" > "$CLAVE")
  printf '%s\n' "$HOSTINGER_KNOWN_HOSTS" > "$KNOWN_HOSTS"
  # deploy-hostinger.sh llama a "ssh -p PUERTO usuario@host": esta entrada le pone la clave y el known_hosts fijado.
  # StrictHostKeyChecking yes: si la huella del servidor no es la guardada, no se conecta.
  # El runner es desechable: este config es solo para el despliegue (se reescribe si el paso se repite).
  cat > "${SSH_DIR}/config" <<EOF
Host ${HOSTINGER_SSH_HOST}
  User ${HOSTINGER_SSH_USER}
  Port ${HOSTINGER_SSH_PORT}
  IdentityFile ${CLAVE}
  IdentitiesOnly yes
  UserKnownHostsFile ${KNOWN_HOSTS}
  GlobalKnownHostsFile /dev/null
  StrictHostKeyChecking yes
  BatchMode yes
  ConnectTimeout 20
  ServerAliveInterval 15
EOF
  chmod 600 "${SSH_DIR}/config"
  # shellcheck disable=SC2016 # $(hostname) se evalúa en el servidor
  remoto 'echo "✔ Conectado a $(hostname) por SSH"'
}

# Corre un comando en el servidor (la entrada de ~/.ssh/config pone clave, puerto y huella).
remoto() { ssh -p "$HOSTINGER_SSH_PORT" "${HOSTINGER_SSH_USER}@${HOSTINGER_SSH_HOST}" "$@"; }

desplegar_api() {
  local paquete="${1:?Falta el .tar.gz de la API}" tmp fecha respaldo
  [ -f "$paquete" ] || falla "No existe $paquete."
  tmp="$(mktemp -d)"
  tar -xzf "$paquete" -C "$tmp"
  [ -f "$tmp/package.json" ] && [ -f "$tmp/dist/server.js" ] && [ -d "$tmp/node_modules" ] \
    || falla "El paquete de la API no trae package.json, dist/server.js y node_modules."

  fecha="$(date -u +%Y-%m-%d_%H%M%S)"
  respaldo="$(dir_respaldos)/api-${fecha}"
  echo "▶ Respaldando la API actual en ${respaldo} (para volver atrás si /salud falla)"
  remoto "set -e
    mkdir -p $(rr "$HOSTINGER_API_DIR") $(rr "$respaldo")
    cd $(rr "$HOSTINGER_API_DIR")
    for f in package.json package-lock.json dist node_modules; do [ ! -e \"\$f\" ] || cp -al \"\$f\" $(rr "$respaldo")/; done
    printf '%s\\n' $(printf %q "$respaldo") > $(rr "$(dir_respaldos)")/.ultimo-api"

  echo "▶ Subiendo la API a ${HOSTINGER_API_DIR}"
  # Solo se reemplazan package.json, dist/ y node_modules/: lo demás de la carpeta de la app (logs, .htaccess
  # de hPanel, tmp/) no se toca. --delete solo dentro de dist/ y node_modules/.
  local destino="${HOSTINGER_SSH_USER}@${HOSTINGER_SSH_HOST}:${HOSTINGER_API_DIR%/}"
  local ssh_e="ssh -p ${HOSTINGER_SSH_PORT}"
  rsync -az --human-readable -e "$ssh_e" "$tmp/package.json" "$destino/package.json"
  [ ! -f "$tmp/package-lock.json" ] || rsync -az -e "$ssh_e" "$tmp/package-lock.json" "$destino/package-lock.json"
  rsync -az --delete --human-readable -e "$ssh_e" "$tmp/dist/" "$destino/dist/"
  rsync -az --delete -e "$ssh_e" "$tmp/node_modules/" "$destino/node_modules/"
  rm -rf "$tmp"

  reiniciar_api
  podar_respaldos 'api-*'
}

reiniciar_api() {
  echo "▶ Reiniciando la API (${HOSTINGER_API_REINICIO})"
  # El comando lo define la variable HOSTINGER_API_REINICIO del environment (solo la editan los administradores
  # del repo) y corre dentro de la carpeta de la app.
  remoto "cd $(rr "$HOSTINGER_API_DIR") && ${HOSTINGER_API_REINICIO}"
}

podar_respaldos() {
  local patron="$1"
  remoto "cd $(rr "$(dir_respaldos)") 2>/dev/null || exit 0
    ls -1d $patron 2>/dev/null | sort | head -n -${RESPALDOS_A_GUARDAR} | xargs -r rm -rf --"
}

salud() {
  local url="${VITE_API_URL%/}/salud" intentos="${SALUD_INTENTOS:-20}" espera="${SALUD_ESPERA:-6}" i cuerpo
  echo "▶ Esperando ${url} (hasta ${intentos} intentos cada ${espera} s)"
  for i in $(seq 1 "$intentos"); do
    if cuerpo="$(curl -fsS --max-time 10 "$url" 2>/dev/null)" && grep -q '"ok":true' <<<"$cuerpo"; then
      echo "✔ La API responde: ${cuerpo}"
      return 0
    fi
    echo "  intento ${i}: aún no (${cuerpo:-sin respuesta})"
    sleep "$espera"
  done

  echo "::error::${url} no respondió ok después del despliegue. La tienda NO se publica." >&2
  volver_api
  exit 1
}

# Si la API nueva no levanta, se vuelve al respaldo recién hecho para no dejar la tienda actual sin API.
volver_api() {
  local respaldo
  respaldo="$(remoto "cat $(rr "$(dir_respaldos)")/.ultimo-api 2>/dev/null" || true)"
  if [ -z "$respaldo" ]; then
    echo "::warning::No hay respaldo de la API para volver atrás. Revisa los logs en hPanel." >&2
    return 0
  fi
  echo "▶ Volviendo la API al respaldo ${respaldo}"
  remoto "set -e
    cd $(rr "$HOSTINGER_API_DIR")
    r=$(rr "$respaldo")
    [ -d \"\$r/dist\" ] || { echo 'El respaldo no trae dist/: era la primera publicación.' >&2; exit 0; }
    # Se borra antes de copiar: el respaldo comparte archivos (enlaces duros) con lo que había.
    rm -rf dist node_modules package.json package-lock.json
    for f in package.json package-lock.json dist node_modules; do [ ! -e \"\$r/\$f\" ] || cp -a \"\$r/\$f\" .; done"
  reiniciar_api
  local i
  for i in $(seq 1 10); do
    if grep -q '"ok":true' <<<"$(curl -fsS --max-time 10 "${VITE_API_URL%/}/salud" 2>/dev/null || true)"; then
      echo "::warning::La API volvió a la versión anterior y responde. Revisa los logs en hPanel antes de reintentar." >&2
      return 0
    fi
    sleep 6
  done
  echo "::error::La API tampoco responde con la versión anterior: revisa hPanel → la app Node.js → Logs y las variables de entorno." >&2
}

respaldar_tienda() {
  local fecha respaldo
  fecha="$(date -u +%Y-%m-%d_%H%M%S)"
  respaldo="$(dir_respaldos)/tienda-${fecha}"
  echo "▶ Respaldando la tienda actual (${HOSTINGER_WEB_DIR}) en ${respaldo}"
  # cp -al: copia con enlaces duros, rápida y sin duplicar espacio. Sirve como respaldo porque rsync
  # (sin --inplace) escribe cada archivo nuevo aparte y lo reemplaza: el enlace del respaldo conserva el viejo.
  remoto "set -e
    mkdir -p $(rr "$(dir_respaldos)")
    if [ -d $(rr "$HOSTINGER_WEB_DIR") ]; then
      cp -al $(rr "${HOSTINGER_WEB_DIR%/}") $(rr "$respaldo")
      echo \"✔ Respaldo: \$(du -sh $(rr "$respaldo") | cut -f1)\"
    else
      echo 'La carpeta de la tienda aún no existe: nada que respaldar.'
    fi"
  podar_respaldos 'tienda-*'
  echo "respaldo=${respaldo}" >> "${GITHUB_OUTPUT:-/dev/null}"
}

paso="${1:-}"; shift || true
case "$paso" in
  revisar)          revisar ;;
  ssh)              preparar_ssh ;;
  api)              desplegar_api "$@" ;;
  salud)            salud ;;
  respaldar-tienda) respaldar_tienda ;;
  *) sed -n 2,14p "$0"; exit 1 ;;
esac
