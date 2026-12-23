# Respaldos de la base de datos (MongoDB Atlas)

Tarea 8.3 de [PLAN.md](PLAN.md). Aceptación: **restauración probada en staging** (sección 7).

Todo lo de la tienda vive en una sola base de MongoDB Atlas (`motos360`): catálogo, motos, familias, contenido del sitio, pedidos, solicitudes, usuarios del panel, movimientos de inventario y también los **archivos**: las fotos del panel (GridFS, colecciones `fotos.files` y `fotos.chunks`) y los PDF de pedidos (`documentos.files` y `documentos.chunks`). Si se pierde la base, se pierde todo eso. Respaldar la base completa respalda también las fotos.

Lo que hay en el repositorio:

| Archivo | Qué hace |
|---|---|
| `scripts/respaldo-mongo.sh` | `mongodump --archive --gzip` de la base de `MONGODB_URI`, con fecha en el nombre, manifiesto `.json` al lado (documentos por colección y sha256) y retención de 30 días. |
| `scripts/restaurar-mongo.sh` | Restaura un respaldo en **otra** base (`--nsFrom`/`--nsTo`), revisa el sha256 y compara los conteos con el manifiesto. Por defecto solo restaura en `localhost` y en bases que no existen. |
| `scripts/mongo-conteos.mjs` | Ayudante de los dos anteriores (cuenta documentos con el driver `mongodb`). Solo lee. |
| `scripts/probar-respaldo.sh` | Prueba completa contra el Mongo local de Docker: carga datos de ejemplo y una foto, respalda, restaura, compara y prueba las protecciones. Borra solo las bases que crea. |
| `scripts/respaldo-externo.sh` | Sube los respaldos a un remoto de `rclone` (en el workflow, cifrado sobre Google Drive), revisa el tamaño, poda los de más de 30 días sin dejar nunca menos de 3, lista y baja el último. |
| `scripts/probar-respaldo-externo.sh` | Prueba completa de lo anterior sin Google Drive ni credenciales (un remoto cifrado sobre una carpeta temporal): subir, cifrado, poda, bajar y restaurar. |
| `.github/workflows/respaldo.yml` | Respaldo diario a Google Drive y prueba de restauración los lunes (sección siguiente). |

---

> **Decidido el 22-dic-2026:** los respaldos van con **GitHub Actions y `mongodump` hacia un almacenamiento externo**. No dependen de Atlas ni de Hostinger. **Almacenamiento elegido el 23-dic-2026 (Andres): Google Drive de la cuenta original, la misma donde está Hostinger** (15 GB gratis, compartidos con el correo de esa cuenta). El workflow está en `.github/workflows/respaldo.yml` y se activa con cuatro secretos: ver **[Respaldo diario a Google Drive](#respaldo-diario-a-google-drive-vigente)**. Las opciones de la sección 1 y el cron de la sección 2 quedan como referencia.
>
> Al crear el workflow hay que resolver:
>
> - **Acceso a Atlas:** las máquinas de GitHub no tienen IP fija, así que Atlas tendría que aceptar conexiones desde cualquier lugar. Usar un usuario de solo lectura, exclusivo para el respaldo y con clave larga.
> - **Datos personales:** cifrar el respaldo antes de subirlo y guardarlo en un almacenamiento privado. Nunca como artefacto de GitHub, *release* ni archivo del repositorio (sección 1.c).
> - **Claves:** la URI y las credenciales del almacenamiento van solo como secretos de GitHub.
> - **Avisos:** GitHub desactiva los workflows programados de un repositorio público tras 60 días sin actividad.
> - **Subida a Google Drive:** con `rclone` y un remoto cifrado (`rclone crypt`) sobre una carpeta privada de la cuenta original. Una cuenta de servicio de Google no tiene espacio propio en un Drive personal, así que lo práctico es autorizar `rclone` con la cuenta original (OAuth) y guardar su configuración solo como secreto de GitHub. Verificarlo al crear el workflow. **[Dueño o Andres]:** autorizar el acceso con esa cuenta.
> - **Retención y espacio:** borrar las copias de más de 30 días en el mismo workflow (`rclone delete --min-age 30d`) y revisar que el espacio compartido con el correo no se llene.

## Respaldo diario a Google Drive (vigente)

`.github/workflows/respaldo.yml` hace esto en una máquina de GitHub que se destruye al terminar:

| Cuándo | Qué hace |
|---|---|
| Todos los días, 07:00 UTC (04:00 en Chile en verano) | `respaldo-mongo.sh` (mongodump de la base completa, con fotos y PDF, más el manifiesto con sha256), lo sube **cifrado** con `rclone crypt` a la carpeta `motos360-respaldos` del Google Drive de la cuenta original, revisa que llegó entero y borra los de más de 30 días (nunca deja menos de 3). |
| Los lunes, 07:30 UTC | Baja el último respaldo, lo restaura en un MongoDB vacío **dentro de la misma máquina de GitHub** y compara sha256 y conteos (`restaurar-mongo.sh`). Si algo no cuadra, el workflow queda en rojo y GitHub avisa por correo. |
| A mano (**Actions → Respaldo de MongoDB → Run workflow**) | `respaldar`, `probar-restauracion` o `listar` (muestra los respaldos de Drive). |

Lo que **no** hace: no guarda respaldos en GitHub (ni artefactos, ni caché); en el log y en el resumen solo quedan nombres de colecciones y conteos. No toca Hostinger. No escribe en Atlas (usa un usuario de solo lectura).

Sin los secretos termina en verde con el aviso "Respaldo sin activar".

### Activarlo (una vez)

Lo hace Andres con el dueño. Nada de esto va al repositorio ni al chat: todo va directo a los secretos de GitHub (**Settings → Secrets and variables → Actions → New repository secret**).

1. **[Dueño] Usuario de Atlas solo para respaldos.** Atlas → *Database Access* → `motos360-respaldo`, clave larga generada por Atlas, rol **`read`** sobre `motos360`. En *Network Access* hay que permitir `0.0.0.0/0`: las máquinas de GitHub no tienen IP fija. Es la parte delicada: el usuario solo puede leer y la clave es larga, pero la base queda alcanzable desde cualquier IP (la API sigue con su propio usuario). Secreto **`MONGODB_URI_RESPALDO`**: `mongodb+srv://motos360-respaldo:CLAVE@CLUSTER.xxxxx.mongodb.net/motos360?retryWrites=true&w=majority` (con la base en la ruta).
2. **Claves de cifrado.** En tu computador: `openssl rand -base64 48`, dos veces. Una va al secreto **`RCLONE_CRYPT_CLAVE`** y la otra a **`RCLONE_CRYPT_SAL`**. **Guarda las dos también en el gestor de claves del dueño**: sin ellas los respaldos de Drive no se pueden leer, ni por nosotros ni por nadie. Si se pierden, hay que generar otras y los respaldos anteriores quedan inservibles.
3. **[Cuenta original] Acceso a Google Drive.** En tu computador, con `rclone` instalado (<https://rclone.org/install/>):

   ```bash
   rclone config            # n (nuevo) → nombre: drive → tipo: drive
                            # client_id y client_secret: vacíos (Enter)
                            # scope: drive.file   (solo ve los archivos que crea rclone, no el resto del Drive)
                            # root_folder_id y service_account_file: vacíos → advanced: n → auto config: y
                            # se abre el navegador: entra con la CUENTA ORIGINAL (la de Hostinger) y acepta
                            # shared drive: n → y (guardar) → q
   rclone config show drive # copia el valor de "token" (una línea que empieza con {"access_token":…})
   ```

   Pega ese valor en el secreto **`RCLONE_DRIVE_TOKEN`** y después borra la configuración del computador (`rclone config delete drive`). El token sirve mientras no se revoque el acceso de rclone en la cuenta de Google (*Cuenta de Google → Seguridad → Apps de terceros*). Se usa OAuth de la cuenta original y no una cuenta de servicio porque una cuenta de servicio no tiene espacio propio en un Drive personal.
   - Opcional: si Google empieza a limitar al cliente compartido de rclone, crea un cliente OAuth propio en Google Cloud y cárgalo en `RCLONE_DRIVE_CLIENT_ID` y `RCLONE_DRIVE_CLIENT_SECRET` (repitiendo el paso 3 con ellos). Ese cliente tiene que quedar publicado ("En producción"): en modo "Prueba", Google vence el token a los 7 días.
4. **Primera corrida:** *Actions → Respaldo de MongoDB → Run workflow → respaldar*. En el resumen tiene que aparecer el manifiesto con las colecciones (`fotos.files` y `fotos.chunks` incluidas). En Drive aparece la carpeta `motos360-respaldos` con archivos de nombre ilegible: es el cifrado.
5. **Prueba de restauración:** *Run workflow → probar-restauracion*. Tiene que terminar en `Restauración verificada`. Anota el resultado en la sección 8.
6. Variables opcionales (pestaña *Variables*): `RESPALDO_CARPETA` (otra carpeta de Drive) y `RESPALDO_RETENCION_DIAS` (otro plazo). Revisa de vez en cuando el espacio de la cuenta: los 15 GB se comparten con el correo.

Quién recibe el aviso si falla: igual que `salud.yml` (ver [OBSERVABILIDAD.md](OBSERVABILIDAD.md) §3), quien activó o cambió el workflow por última vez, si tiene activadas las notificaciones de Actions.

### Restaurar desde Google Drive en tu computador

Para la prueba mensual (sección 4) o una emergencia (sección 6). Con el repo, `npm ci`, Docker con MongoDB (`docker compose up -d mongo`) y `rclone`:

```bash
read -rsp 'Token de Drive: ' T; echo; read -rsp 'Clave: ' C; echo; read -rsp 'Sal: ' S; echo
export RCLONE_CONFIG=/dev/null RCLONE_CONFIG_DRIVE_TYPE=drive RCLONE_CONFIG_DRIVE_SCOPE=drive.file RCLONE_CONFIG_DRIVE_TOKEN="$T"
export RCLONE_CONFIG_CIFRADO_TYPE=crypt RCLONE_CONFIG_CIFRADO_REMOTE=drive:motos360-respaldos
export RCLONE_CONFIG_CIFRADO_PASSWORD="$(rclone obscure "$C")" RCLONE_CONFIG_CIFRADO_PASSWORD2="$(rclone obscure "$S")"
unset T C S
scripts/respaldo-externo.sh listar
ARCHIVO="$(scripts/respaldo-externo.sh bajar-ultimo --destino ~/restauracion-motos360)"
scripts/restaurar-mongo.sh --archivo "$ARCHIVO" --base-destino prueba_restauracion_$(date +%Y%m%d) --docker mongo
```

Al terminar, borra la carpeta `~/restauracion-motos360` y la base de prueba el mismo día (son datos personales) y cierra la terminal (las claves quedan en sus variables). Para restaurar un respaldo que no es el último: `rclone copy "cifrado:respaldo-motos360-AAAAMMDD-HHMMSS.archive.gz" ~/restauracion-motos360` y lo mismo con su `.json`.

### Probarlo sin Google Drive

```bash
docker compose up -d mongo && npm ci
scripts/probar-respaldo-externo.sh
```

Usa un remoto cifrado sobre una carpeta temporal en vez de Drive y prueba todo el camino: respaldo, subida, que en la carpeta no se lea nada, la poda (borra los viejos de esta base, no los recientes ni los de otra base, y nunca deja menos del mínimo), bajar el último y restaurarlo con conteos.

---

## 1. Opciones para producción

### a) Respaldos automáticos de Atlas

Lo que dice la documentación de Atlas (revisada el 21-dic-2026; los precios y condiciones cambian, **verificar** en Atlas antes de decidir):

| Plan | Respaldos | Fuente |
|---|---|---|
| **M0 (gratis)** | No vienen activados. Existe un respaldo opcional en *vista previa privada*: 1 snapshot diario, guarda los últimos 4, US$ 0,10 por día con tope de US$ 3 al mes. La página de precios, en cambio, dice que el plan gratis no tiene respaldos. **Verificar** si la cuenta del dueño lo puede activar. | [Free Cluster Backups](https://www.mongodb.com/docs/atlas/backup/cloud-backup/free-cluster-backup/), [Free Cluster Limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) |
| **Flex** (US$ 0,01/hora, hasta US$ 30/mes según la página de precios) | Snapshot diario automático desde las 24 h de creado el cluster, guarda los **últimos 8**. Se pueden descargar o restaurar en otro cluster. Sin snapshots a pedido, sin políticas propias y **sin restauración a un momento exacto** (*point-in-time*). Si se borra el cluster, se borran sus snapshots. **Verificar** si el respaldo se cobra aparte. | [Flex Cluster Backups](https://www.mongodb.com/docs/atlas/backup/cloud-backup/flex-cluster-backup/), [Flex Limitations](https://www.mongodb.com/docs/atlas/reference/flex-limitations/) |
| **Dedicado (M10 en adelante)** (desde US$ 0,08/hora, "desde US$ 56,94/mes" según la página de precios) | *Cloud Backup* con políticas configurables, snapshots a pedido y *Continuous Backup* con restauración a un momento exacto. El respaldo se cobra aparte según el espacio que ocupan los snapshots y la región. **Verificar** el valor para São Paulo. | [Back Up, Restore, and Archive Data](https://www.mongodb.com/docs/atlas/backup-restore-cluster/), [Pricing](https://www.mongodb.com/pricing) |

Los snapshots de Atlas se guardan en Atlas: si se pierde el acceso a la cuenta o se borra el cluster, se pierden con él. Por eso, aunque se pague un plan con respaldos, conviene mantener también la opción b).

### b) `mongodump` programado en el cron de Hostinger (con estos scripts)

Sirve con cualquier plan de Atlas, incluido M0, y no cuesta más. Guarda 30 días. Lo que **no** hace:

- No es una foto exacta de un instante. M0 no deja usar `mongodump --oplog`, así que un pedido que entra justo mientras corre el respaldo puede quedar a medias. Por eso se programa de madrugada. Con una tienda chica, el respaldo dura segundos.
- Sin la copia fuera del servidor (sección 3), un problema con la cuenta de Hostinger se lleva la base y también los respaldos.

### c) Lo que **no** se hace: guardar respaldos en GitHub

No se guardan respaldos como artefactos de GitHub Actions, ni en el repositorio, ni en un *release*. Los respaldos tienen **datos personales de clientes**: nombres, teléfonos, correos y direcciones de pedidos y solicitudes, además de los usuarios del panel con su hash de clave.

- En un repositorio público, cualquiera con cuenta de GitHub puede descargar los artefactos de un *workflow*. En uno privado, los descarga cualquiera con acceso de lectura al repositorio, lo que incluye colaboradores que no tienen por qué ver esos datos.
- La Ley 19.628 y la Ley 21.719 de protección de datos personales obligan a quien trata los datos a protegerlos con medidas de seguridad adecuadas, a limitar quién accede y a no guardarlos más de lo necesario. Copias en un servicio pensado para código, sin control de quién las descarga y con su propia retención, no cumplen eso. Si se filtran, es una vulneración de seguridad que hay que gestionar y, según la Ley 21.719, informar.

Por lo mismo, `.gitignore` ignora `*.archive.gz` y la carpeta `respaldos/`.

### Recomendación original (21-dic-2026, reemplazada por la decisión del 22-dic)

1. **Desde ya (M0):** opción b), diaria, 30 días, con copia semanal fuera del servidor (sección 3). Es gratis y deja la restauración probada con los mismos scripts.
2. **Cuando la tienda venda en línea de verdad:** subir a **Flex** (decisión y gasto del dueño). Suma 8 días de snapshots dentro de Atlas, que se restauran en minutos desde la página de Atlas. Mantener la opción b): da los 30 días y una copia fuera de Atlas.
3. Pasar a un plan dedicado (M10) solo si hace falta restaurar a un momento exacto, o si la base crece más de lo que acepta Flex (5 GB).

---

## 2. Configurar el respaldo diario en Hostinger

> Referencia: no es la opción elegida el 22-dic-2026 (ver el inicio).

Lo hace alguien del equipo con acceso SSH a la cuenta del dueño. **[Dueño]**: dar el acceso y crear el usuario de Atlas (paso 1).

1. **[Dueño] Usuario de Atlas solo para respaldos.** Atlas → *Database Access* → *Add new database user*: `motos360-respaldo`, clave larga generada por Atlas, *Specific privileges* → rol **`read`** sobre la base `motos360`. Solo puede leer: si alguien obtiene esa clave, no puede borrar ni cambiar datos. En *Network Access* tiene que estar la IP de salida de Hostinger. **Verificar** que es la misma IP que ya se permitió para la API.
2. **Herramientas de MongoDB.** Hostinger no trae `mongodump`. Por SSH:

   ```bash
   cat /etc/os-release            # para elegir la versión correcta del paquete
   uname -m                       # x86_64 o aarch64
   ```

   Descarga *MongoDB Database Tools* (archivo `.tgz`) para ese sistema **solo** desde la página oficial <https://www.mongodb.com/try/download/database-tools>. Revisa el sha256 que publica la misma página y descomprímelo en `~/mongodb-tools` (fuera de `public_html`):

   ```bash
   mkdir -p ~/mongodb-tools && tar -xzf mongodb-database-tools-*.tgz -C ~/mongodb-tools --strip-components=1
   ~/mongodb-tools/bin/mongodump --version
   ```

   Si el plan no permite ejecutar binarios propios (**verificar**), la alternativa es correr el respaldo desde otro equipo que esté siempre encendido.
3. **Los scripts.** Copia `scripts/respaldo-mongo.sh` y `scripts/_mongo-comun.sh` a `~/motos360-respaldo/` (fuera de `public_html`) y dales permiso de ejecución (`chmod 700`).
4. **La URI, en un archivo privado.** Las variables de la app Node.js que se cargan en hPanel **no** llegan al cron. Crea el archivo así:

   ```bash
   mkdir -p ~/.config/motos360 && chmod 700 ~/.config/motos360
   ( umask 077; nano ~/.config/motos360/respaldo.env )
   # contenido (una línea; la base va en la ruta):
   # MONGODB_URI='mongodb+srv://motos360-respaldo:CLAVE@CLUSTER.xxxxx.mongodb.net/motos360?retryWrites=true&w=majority'
   chmod 600 ~/.config/motos360/respaldo.env
   ```

   El script le pasa la URI a `mongodump` en un archivo temporal con permisos 600 (`--config`), así no aparece en la lista de procesos (`ps`) ni en el historial de la terminal.
5. **Carpeta de respaldos**, fuera de `public_html` (el script se niega a guardar dentro de una ruta con `public_html`, porque ahí los archivos quedarían descargables desde internet):

   ```bash
   mkdir -p ~/respaldos-mongo && chmod 700 ~/respaldos-mongo
   ```

6. **Probar a mano una vez:**

   ```bash
   set -a; . ~/.config/motos360/respaldo.env; set +a
   PATH="$HOME/mongodb-tools/bin:$PATH" ~/motos360-respaldo/respaldo-mongo.sh --destino ~/respaldos-mongo
   unset MONGODB_URI
   ```

   Muestra el archivo creado, su tamaño y cuántas colecciones y documentos tiene. Tienen que aparecer `fotos.files` y `fotos.chunks` (si no, avisa: todavía no hay fotos subidas desde el panel).
7. **[Dueño o equipo] Cron.** hPanel → **Avanzado → Cron Jobs** → *Custom*. Comando (una línea):

   ```bash
   /bin/bash -c 'set -a; . "$HOME/.config/motos360/respaldo.env"; set +a; PATH="$HOME/mongodb-tools/bin:$PATH" "$HOME/motos360-respaldo/respaldo-mongo.sh" --destino "$HOME/respaldos-mongo" >>"$HOME/respaldos-mongo/respaldo.log" 2>&1 || echo "Falló el respaldo de MongoDB, ver ~/respaldos-mongo/respaldo.log"'
   ```

   Horario: todos los días a las 07:00 UTC (04:00 en Chile continental en horario de verano y 03:00 en invierno): minuto `0`, hora `7`, el resto `*`. **Verificar** en qué zona horaria corre el cron de Hostinger. Si el comando falla, el `echo` deja una línea de salida, y Hostinger la manda por correo **si** el cron tiene un correo configurado (**verificar** en la misma pantalla).

Opciones del script: `--destino DIR` (o `RESPALDO_DIR`), `--retencion DÍAS` (o `RESPALDO_RETENCION_DIAS`, por defecto 30; `0` no borra nada), `--docker CONTENEDOR` (usa el `mongodump` de un contenedor, para pruebas locales). Sale con un código distinto de 0 si algo falla, y en ese caso no borra ningún respaldo anterior.

**Nombres y retención.** Cada respaldo deja dos archivos: `respaldo-motos360-AAAAMMDD-HHMMSS.archive.gz` y `respaldo-motos360-AAAAMMDD-HHMMSS.json` (fecha y hora UTC). La retención borra **solo** archivos de esa misma base con ese nombre exacto, en esa carpeta (sin subcarpetas), cuya fecha en el nombre tenga más de 30 días. No toca el log, otros archivos ni respaldos de otras bases. Mientras se escribe, el archivo lleva otro nombre (`.respaldo-…parcial`): si el respaldo se corta, nunca queda un archivo a medias que parezca bueno. El archivo se revisa con `gzip -t`.

**Espacio.** M0 guarda como máximo 0,5 GB sin comprimir. Comprimido, el respaldo pesa mucho menos (la base de ejemplo con una foto de 1,5 MB: 1,6 MB). 30 copias caben de sobra, pero conviene revisar la cuota de disco del plan de Hostinger cuando crezca el catálogo de fotos.

## 3. Copia fuera del servidor

Si los respaldos quedan solo en Hostinger, un problema con esa cuenta se lleva la base **y** sus respaldos. Una vez por semana, una copia sale del servidor:

- **Mínimo:** el encargado (frente A) descarga el último par `.archive.gz` + `.json` por SFTP (o hPanel → Administrador de archivos) a un disco **cifrado** (FileVault, BitLocker o un disco externo cifrado) y guarda ahí solo las últimas 4 semanas.
- **Automático (opcional, verificar que Hostinger permite instalarlo):** `rclone` con un remoto cifrado (`rclone crypt`) hacia una carpeta de Google Drive o de otro almacenamiento del **dueño**, no de una cuenta personal del equipo. Se agrega como segundo cron, una hora después del respaldo.

Nunca por correo, WhatsApp ni carpetas compartidas abiertas: los archivos tienen datos personales de clientes.

## 4. Prueba de restauración mensual

Un respaldo que nunca se restauró no está probado. Una vez al mes (la primera semana), el encargado:

1. Descarga el último respaldo (`.archive.gz` + `.json`) a su computador, que tiene el repo con `npm ci` hecho y Docker con MongoDB (`docker compose up -d mongo`).
2. Lo restaura en una base local **nueva**:

   ```bash
   scripts/restaurar-mongo.sh --archivo ~/Descargas/respaldo-motos360-AAAAMMDD-HHMMSS.archive.gz \
     --base-destino prueba_restauracion_$(date +%Y%m%d)
   # sin mongorestore instalado: agrega --docker mongo
   ```

   El script revisa el sha256 contra el manifiesto, restaura y muestra la tabla de conteos por colección (respaldo y restaurada). Tiene que terminar en `Restauración verificada`.
3. Opcional: levanta la API local apuntando a esa base (`MONGODB_URI=mongodb://localhost:27017/prueba_restauracion_…`) y revisa que el catálogo y una foto carguen.
4. Borra la base y el archivo descargado el mismo día (`docker exec mongo mongosh --quiet --eval 'db.getSiblingDB("prueba_restauracion_AAAAMMDD").dropDatabase()'`). Son datos personales: no se guardan en el computador.
5. Anota el resultado en la tabla de la sección 8.

## 5. `restaurar-mongo.sh`: protecciones

```text
scripts/restaurar-mongo.sh --archivo ARCHIVO --base-destino NOMBRE [--confirmar] [--permitir-remoto] [--docker CONTENEDOR]
```

- El destino es `MONGODB_URI_DESTINO` (por defecto `mongodb://localhost:27017`). La base que pueda traer la URI se ignora: manda `--base-destino`. El respaldo se renombra al restaurar (`--nsFrom 'motos360.*' --nsTo 'NOMBRE.*'`), así que nunca escribe en la base original por accidente.
- **Fuera de localhost se niega** (código 3), salvo con `--permitir-remoto` **y** `--confirmar`. `mongodb+srv://` (Atlas) nunca cuenta como local.
- **Sobre una base que ya tiene colecciones se niega** (código 3), salvo con `--confirmar`. En ese caso reemplaza (`--drop`) las colecciones que vienen en el respaldo.
- Cuando pisa una base existente o restaura fuera de localhost, además pide **escribir el nombre de la base** en la terminal. Sin terminal (por ejemplo desde un cron), no sigue.
- Se niega a restaurar en `admin`, `local` y `config`, y si el sha256 del archivo no coincide con el manifiesto.
- Al terminar compara los conteos por colección con el manifiesto y sale con error si algo no cuadra.
- Necesita `node` y el paquete `mongodb`: los toma del repo (`npm ci`) o de la carpeta indicada en `MONGO_NODE_MODULES`. Por ejemplo, la carpeta de la app Node.js de la API en Hostinger, que trae `node_modules/mongodb` porque Mongoose lo usa.

Códigos de salida: `0` bien, `1` falló, `2` uso incorrecto, `3` bloqueado por una protección.

## 6. Restauración de emergencia en producción

Para cuando se borraron o dañaron datos en producción. La idea es **no pisar la base dañada**: se restaura en una base nueva del mismo cluster y se cambia la API para que use esa. Así siempre se puede volver atrás.

**Quién:** el encargado del frente A, con el dueño al tanto. Cada paso que cambia producción necesita el "sí" explícito de Andres o del dueño en el chat.

1. **Detener las escrituras.** hPanel → la app Node.js de `api.motos360.cl` → *Stop*. La tienda queda sin catálogo unos minutos. Es mejor eso que pedidos nuevos en una base que se va a reemplazar.
2. **Respaldar el estado actual**, aunque esté dañado, en otra carpeta (para que la retención no lo toque y no se pierda lo que sí estaba bien):

   ```bash
   set -a; . ~/.config/motos360/respaldo.env; set +a
   PATH="$HOME/mongodb-tools/bin:$PATH" ~/motos360-respaldo/respaldo-mongo.sh --destino ~/respaldos-mongo/emergencia --retencion 0
   ```

3. **Elegir el respaldo.** El último anterior al problema, en `~/respaldos-mongo/` (o en la copia fuera del servidor, sección 3). Revisa en su `.json` la fecha y los conteos.
4. **Restaurar en una base nueva del mismo cluster.** Desde el computador del encargado (repo con `npm ci`, `mongorestore` instalado o Docker, e IP permitida en Atlas → *Network Access*), con un usuario que pueda escribir esa base (el de la API, `motos360-api`, puede):

   ```bash
   # Pega la URI cuando la pida (no queda en el historial de la terminal):
   # mongodb+srv://motos360-api:CLAVE@CLUSTER.xxxxx.mongodb.net/?retryWrites=true&w=majority
   read -rsp 'URI de destino: ' MONGODB_URI_DESTINO && export MONGODB_URI_DESTINO; echo
   scripts/restaurar-mongo.sh --archivo respaldo-motos360-AAAAMMDD-HHMMSS.archive.gz \
     --base-destino motos360_r_AAAAMMDD --permitir-remoto --confirmar
   unset MONGODB_URI_DESTINO
   ```

   Pide escribir `motos360_r_AAAAMMDD` y termina con la tabla de conteos. **Ojo con M0:** el cluster acepta 0,5 GB en total. Si la base dañada y la copia no caben juntas, hay que restaurar sobre la misma base (`--base-destino motos360 --permitir-remoto --confirmar`, reemplaza las colecciones). Hazlo **solo** después del paso 2.
5. **Cambiar la API a la base restaurada.** hPanel → la app → *Environment variables* → en `MONGODB_URI` cambia `/motos360?` por `/motos360_r_AAAAMMDD?` → *Start*. Revisa `curl https://api.motos360.cl/salud` (`db: conectada`), el catálogo, una foto y el panel.
6. **Actualizar el respaldo:** en `~/.config/motos360/respaldo.env` cambia la base a `motos360_r_AAAAMMDD` y dale al usuario `motos360-respaldo` el rol `read` sobre esa base. Si no, el cron sigue respaldando la base vieja.
7. **Lo que se perdió.** Los pedidos, pagos y solicitudes que llegaron entre el respaldo y el problema no están en la base restaurada. Revísalos en Mercado Pago (pagos de esas horas), en los correos de aviso de pedidos y solicitudes, y en el respaldo de emergencia del paso 2. Se cargan a mano.
8. Cuando todo esté bien por unos días, el dueño decide si borrar la base dañada (Atlas → *Browse Collections*). Antes de borrarla, guarda el respaldo del paso 2 fuera del servidor.

Con Flex o M10, el paso 4 también se puede hacer desde Atlas: *Backup* → *Restore* de un snapshot hacia **otro** cluster (nunca sobre el de producción sin el paso 2).

## 7. Probarlo en staging (aceptación de la 8.3)

En staging se prueba el ciclo completo, con las mismas herramientas y en el mismo tipo de servidor que producción, **sin** copiar datos de producción a staging (ver [STAGING.md](STAGING.md) §6.5).

1. Con staging creado según [STAGING.md](STAGING.md), con datos de prueba y al menos una foto subida desde el panel de staging.
2. **[Dueño]** Usuario de Atlas `motos360-staging-respaldo` con rol `read` sobre `motos360_staging`.
3. Configura en Hostinger lo de la sección 2 con un archivo `~/.config/motos360/respaldo-staging.env` (URI de `motos360_staging`) y la carpeta `~/respaldos-mongo-staging`. Corre el respaldo a mano. Debe listar `fotos.files` y `fotos.chunks`.
4. Restaura ese respaldo en una base **nueva** del cluster de staging, desde el computador del encargado:

   ```bash
   # mongodb+srv://motos360-staging:CLAVE@CLUSTER-STAGING.xxxxx.mongodb.net/?retryWrites=true&w=majority
   read -rsp 'URI de destino: ' MONGODB_URI_DESTINO && export MONGODB_URI_DESTINO; echo
   scripts/restaurar-mongo.sh --archivo respaldo-motos360_staging-AAAAMMDD-HHMMSS.archive.gz \
     --base-destino motos360_staging_r --permitir-remoto --confirmar
   unset MONGODB_URI_DESTINO
   ```

   El usuario de staging tiene que poder escribir `motos360_staging_r` (en Atlas, agrégale `readWrite` sobre esa base mientras dura la prueba).
5. Haz en la API de staging el cambio del paso 5 de la sección 6 (`MONGODB_URI` → `/motos360_staging_r?`) y revisa la lista de [STAGING.md](STAGING.md) §9: catálogo, fotos, entrar al panel.
6. Vuelve `MONGODB_URI` de staging a `motos360_staging`, borra `motos360_staging_r` y quita el permiso extra.
7. Anota en la sección 8 la fecha, el archivo, los conteos y el resultado. Con eso la 8.3 queda aceptada.

## 8. Registro de pruebas de restauración

| Fecha | Dónde | Respaldo | Resultado | Quién |
|---|---|---|---|---|
| 21-dic-2026 | Mongo local (Docker), `scripts/probar-respaldo.sh` | Base de ejemplo (seed) + 1 usuario + 1 foto de 1,5 MB en GridFS: 8 colecciones, 185 documentos (`fotos.files` 1, `fotos.chunks` 7, `productos` 162, `motos` 10, `familias` 3, `sitio` 1, `usuarios` 1, `intentos_ingreso` 0) | OK: conteos iguales, foto idéntica (md5), índices de `productos` iguales, protecciones y retención OK | Agente (tanda D) |
| 23-dic-2026 | Mongo local (Docker), `scripts/probar-respaldo-externo.sh` | Base de ejemplo (seed) + 1 foto de 600 kB, subida a un remoto `rclone crypt` local (rclone 1.60.1, el mismo del workflow) | OK: archivo bajado idéntico, restauración verificada (sha256 y conteos), nombres y contenido cifrados, poda y mínimo de copias OK | Agente |
| | GitHub Actions (`probar-restauracion`) con Google Drive real | | Pendiente: requiere los secretos | |
| | Staging (sección 7) | | Pendiente: requiere staging creado | |

## 9. Probar los scripts en local

```bash
docker compose up -d mongo
npm ci
scripts/probar-respaldo.sh          # usa mongodump del PATH o, si no hay, el del contenedor "mongo"
```

La prueba crea `respaldo_prueba_origen_<fecha>` y `respaldo_prueba_<fecha>` en `localhost:27017`. Carga el catálogo de ejemplo, un usuario y una foto en GridFS, respalda, restaura y compara. También revisa la retención (con archivos falsos), que la restauración se niegue a pisar una base, a ir fuera de localhost y a usar un archivo cambiado, y que el respaldo falle bien sin servidor o sin base en la URI. Al final borra solo esas dos bases. Nunca se conecta a otra cosa que `localhost:27017`.
