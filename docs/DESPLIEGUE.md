# Publicar Motos 360: tienda en motos360.cl y API en api.motos360.cl

Esta guía deja en producción la versión MERN de la rama `integracion`:

| Pieza | Dónde vive | Qué es |
|---|---|---|
| Tienda y panel `/admin` | `motos360.cl` (Hostinger, `public_html`) | Sitio estático de React (`apps/web/dist`) |
| API | `api.motos360.cl` (Hostinger, app Node.js) | Express (`apps/api`) |
| Base de datos y fotos del panel | MongoDB Atlas, región São Paulo | Colecciones `productos`, `motos`, `familias`, `sitio`, `solicitudes`, `usuarios` y las fotos (`fotos.files`) |

Para un ambiente de pruebas (`staging.motos360.cl` y `api-staging.motos360.cl`, con su propia base, Mercado Pago de prueba y `noindex`), ver [STAGING.md](STAGING.md).

El paso del sitio estático actual a esta versión (respaldo, migración del panel PHP, redirecciones 301, cronograma del día y vuelta atrás en menos de 15 minutos) está en **[PLAN-CORTE.md](PLAN-CORTE.md)** (tarea 8.6). El corte se hace siguiendo ese plan, no solo esta guía.

El orden importa: **primero la base y la API, después se migra lo que el dueño ya guardó en el panel PHP, y al final se cambia la tienda.** Mientras no se cambie la tienda, motos360.cl sigue funcionando como hoy.

---

## 1. MongoDB Atlas (una sola vez)

1. Crea una cuenta en <https://www.mongodb.com/cloud/atlas> (o usa la del dueño).
2. **Create cluster** → plan **M0 (gratis)** para empezar → proveedor **AWS**, región **São Paulo (sa-east-1)**, que queda cerca del servidor de Hostinger en Brasil.
3. **Database Access → Add new database user**: usuario `motos360-api`, contraseña larga generada por Atlas, rol *Read and write to any database*. Guárdala en tu gestor de claves.
4. **Network Access → Add IP address**: la IP de salida de la app Node.js de Hostinger (hPanel la muestra en los detalles del sitio; si no aparece, pregúntala al soporte). Agrega también tu IP mientras haces la migración del paso 4, y bórrala después.
   - Si Hostinger no puede darte una IP fija, la alternativa es `0.0.0.0/0` (cualquier IP). Funciona, pero entonces la contraseña del usuario es la única protección: que sea larga y que no salga de hPanel.
5. **Connect → Drivers** → copia la cadena de conexión y agrégale el nombre de la base:
   `mongodb+srv://motos360-api:CLAVE@CLUSTER.xxxxx.mongodb.net/motos360?retryWrites=true&w=majority`

> M0 tiene 512 MB. El catálogo ocupa unos 2 MB y cada foto subida desde el panel unos 150 KB, así que alcanza para miles de fotos. Si crece, se sube de plan sin cambiar nada del código.

## 2. Preparar la base (desde tu computador)

Con el repo en la rama `integracion`:

```bash
npm install
# En .env pon MONGODB_URI con la cadena de Atlas (no la subas al repo)
npm run seed -w @motos360/api                         # carga productos, motos y familias
npm run crear-admin -w @motos360/api -- correo@del-dueno.cl   # pide la clave (10+ caracteres) dos veces, sin mostrarla
```

La clave **no** va como argumento (quedaría en el historial de la terminal): el comando la pide sin mostrarla, o la toma de `ADMIN_PASSWORD` si está definida en el entorno o en el `.env`. Sin terminal (por ejemplo, desde otro script), lee la primera línea de la entrada estándar. Para darle un nombre: `-- correo@del-dueno.cl --nombre "Juan Pérez"`.

`seed` se puede repetir cuando quieras: actualiza el catálogo base sin pisar lo que el dueño editó desde el panel.

## 3. La API en Hostinger (api.motos360.cl)

### 3.1 Crear la app Node.js

En hPanel de la cuenta del dueño:

1. **Websites → Add website → Node.js app** (o *Node.js Web App*).
2. Dominio: **`api.motos360.cl`** (como los nameservers ya son de Hostinger, el subdominio y su DNS se crean solos).
3. Versión de Node: **22**.
4. Origen del código, una de dos:
   - **Subir archivo (recomendado):** en tu computador corre `./scripts/empaquetar-api.sh`. Genera `motos360-api.zip` con `package.json` y `dist/` listos. Súbelo en hPanel.
   - **Desde GitHub:** conecta `iacastillo90/motos-360-v1`, rama `integracion`. Comando de instalación `npm ci`, comando de build `npm run build:deploy -w @motos360/api`, directorio de la app `apps/api/deploy`, archivo de entrada `dist/server.js`. (Si hPanel no permite elegir directorio, usa la opción del zip.)
5. Comando de inicio: `npm start` (equivale a `node dist/server.js`). Archivo de entrada: `dist/server.js`.
6. Activa el **SSL** gratuito para `api.motos360.cl` (Websites → Manage → Security → SSL).

### 3.2 Variables de entorno de la API

Cárgalas en la app Node.js (hPanel → la app → **Environment variables**). Nunca en el repo.

| Variable | Valor en producción |
|---|---|
| `NODE_ENV` | `production` (si falta, la API igual funciona como production) |
| `PAGO_SIMULADO` | No la definas. Con `NODE_ENV=production` se ignora y deja un error en el log |
| `PORT` | El que indique hPanel (si no indica, `4000`; Hostinger lo pasa solo en muchos planes) |
| `MONGODB_URI` | La cadena de Atlas del paso 1 |
| `JWT_SECRET` | 64 caracteres al azar: `openssl rand -hex 32` |
| `IP_HASH_SECRET` | **Obligatoria.** Otros 64 caracteres al azar (`openssl rand -hex 32`), distintos de `JWT_SECRET`. Con ella se guardan las IP como HMAC (pedidos, solicitudes, intentos de ingreso). Si se cambia, los límites por IP (pedidos pendientes por IP, bloqueo de ingreso) parten de cero y las IP ya guardadas no se pueden comparar con las nuevas |
| `IA_CLAVE_CIFRADO` | Opcional. 64 caracteres al azar (`openssl rand -hex 32`). Cifra los tokens de IA que el dueño pega en el panel (`docs/ASISTENTE-IA.md`). Sin ella, el asistente funciona solo en modo guiado. Si se cambia, hay que volver a pegar los tokens. |
| `SESION_HORAS` | `8` |
| `CORS_ORIGINS` | `https://motos360.cl,https://www.motos360.cl` |
| `COOKIE_SECURE` | `true` |
| `TRUST_PROXY` | `1` |
| `SEED_ON_START` | `false` (la base ya se cargó en el paso 2) |
| `LOG_LEVEL` | `info` |
| `SMTP_HOST` | `smtp.hostinger.com` (déjala vacía para no mandar avisos) |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | El buzón que manda los avisos, por ejemplo `avisos@motos360.cl` (se crea en hPanel → Correos) |
| `SMTP_PASS` | La clave de ese buzón |
| `SMTP_FROM` | `Motos 360 <avisos@motos360.cl>` |
| `AVISO_SOLICITUDES_A` | Correo o correos del dueño que reciben cada solicitud y cada pedido pagado, separados por coma |
| `TIENDA_URL` | `https://motos360.cl` |
| `API_PUBLIC_URL` | `https://api.motos360.cl` (Mercado Pago avisa los pagos a esta dirección) |
| `MP_ACCESS_TOKEN` | Access Token de la aplicación de Mercado Pago del dueño (ver 3.4). `TEST-…` para probar, `APP_USR-…` para cobrar |
| `MP_WEBHOOK_SECRET` | Clave secreta de las notificaciones de esa aplicación (ver 3.4). **Obligatoria** si hay `MP_ACCESS_TOKEN`: sin ella la API no arranca |

`ADMIN_EMAIL` y `ADMIN_PASSWORD` no hacen falta si ya corriste `crear-admin`. Si las usas para el primer arranque, bórralas después.

### 3.3 Revisar

```bash
curl https://api.motos360.cl/salud            # {"ok":true,"db":"conectada",...}
curl https://api.motos360.cl/v1/catalogo | head -c 300
```

Si `/salud` dice `db: desconectada`, casi siempre es la lista de IPs de Atlas (paso 1.4) o la contraseña en `MONGODB_URI`.

### 3.4 Mercado Pago (para vender en línea)

Lo hace el dueño, con su cuenta de Mercado Pago:

1. En [Mercado Pago Developers](https://www.mercadopago.cl/developers) → **Tus integraciones** → **Crear aplicación** (producto: pagos en línea, Checkout Pro).
2. En la aplicación → **Credenciales de prueba**: copia el *Access Token* (`TEST-…`) a `MP_ACCESS_TOKEN` en hPanel. Con eso se prueba con las tarjetas de prueba de Mercado Pago, sin cobrar.
3. En **Webhooks** → URL de producción `https://api.motos360.cl/v1/pagos/mercadopago/aviso`, eventos **Pagos** y **Contracargos**. Copia la *clave secreta* a `MP_WEBHOOK_SECRET`. Es obligatoria: con `MP_ACCESS_TOKEN` y sin esta clave la API no arranca y el registro dice `Falta MP_WEBHOOK_SECRET`. La API rechaza (401) los avisos sin firma válida.
4. Enciende **Panel → Sitio → Venta en línea** y revisa los costos de despacho. Parte apagada, así la tienda no ofrece el carro antes de tener Mercado Pago.
5. Cuando esté todo probado: **Credenciales de producción** → reemplaza `MP_ACCESS_TOKEN` por el `APP_USR-…` y reinicia la app.

Las credenciales van solo en las variables del hosting, nunca en el repositorio ni por correo o chat. Con la venta en línea apagada, la tienda cotiza por WhatsApp como hasta ahora.

## 4. Migrar lo que el dueño ya guardó en el panel PHP

El panel actual (PHP) guarda precios, títulos, ofertas, descripciones, fotos y productos ocultos en `motos360-privado/` del hosting. La lista es pública en `https://motos360.cl/api/cambios.php`, así que la migración se hace desde tu computador sin tocar el servidor:

```bash
# 1) Ver qué haría, sin guardar nada (es lo que hace sin opciones)
npm run migrar-hostinger -w @motos360/api
# 2) Migrar de verdad (copia también las fotos a MongoDB). Respalda la base antes (RESPALDOS.md)
npm run migrar-hostinger -w @motos360/api -- --confirmar
```

Al terminar muestra cuántos productos aplicó, cuántas fotos copió, cuántos ocultos hay, qué cambia en cada uno y si algún id ya no existe en el catálogo. Se puede repetir sin problema: deja cada producto como está en el panel PHP, **salvo los que el dueño ya editó en el panel nuevo después** (salen en `saltados`; con `--forzar` se pisan igual). Si ya subiste el Excel de productos a esa base, usa `--completar`: conserva sus precios y trae lo demás ([PLAN-CORTE.md §4.1](PLAN-CORTE.md#41-orden-con-el-excel-de-productos-tarea-22)). El orden y las comprobaciones del día del corte están en [PLAN-CORTE.md §4](PLAN-CORTE.md#4-ediciones-del-panel-php--mongodb-solo-si-el-panel-php-está-en-uso).

Alternativa sin internet hacia motos360.cl: descarga desde el Administrador de archivos `motos360-privado/cambios.json` y la carpeta `motos360-privado/fotos/`, y corre:

```bash
npm run migrar-hostinger -w @motos360/api -- --archivo ./cambios.json --fotos ./fotos              # prueba
npm run migrar-hostinger -w @motos360/api -- --archivo ./cambios.json --fotos ./fotos --confirmar  # migra
```

**Avísale al dueño que no edite en el panel desde que corres la migración hasta que la tienda nueva esté publicada (paso 5).** Si alcanzó a editar, vuelve a correr la migración justo antes del paso 5.

No borres `motos360-privado/`: queda como respaldo.

## 5. La tienda en motos360.cl

La dirección de la API queda fija al compilar, y el build dibuja cada página con los datos de la API para buscadores y agentes de IA (ver [AGENTES.md](AGENTES.md)). Por eso **la API del paso 3 tiene que estar respondiendo** antes de compilar:

```bash
VITE_API_URL=https://api.motos360.cl ./scripts/deploy-hostinger.sh --prueba   # muestra qué subiría
VITE_API_URL=https://api.motos360.cl ./scripts/deploy-hostinger.sh            # revisa tipos, compila y sube
```

El script sube `apps/web/dist/` a `public_html` por SSH (las instrucciones de la clave SSH están en el README) y se detiene si faltan las páginas dibujadas. Sin terminal: `VITE_API_URL=https://api.motos360.cl PRERENDER_REQUERIDO=1 npm run build -w @motos360/web`, comprime el contenido de `apps/web/dist/` (incluidos `.htaccess`, `.well-known/` y `_paginas/`) y súbelo a `public_html` con el Administrador de archivos.

Lo que el dueño cambia en el panel se ve al tiro en la tienda y en el servidor MCP. Las páginas para buscadores se ponen al día cada vez que se vuelve a publicar la tienda, así que conviene publicar de nuevo después de cambios grandes en el catálogo. Un producto o una moto nueva abre desde su enlace directo sin volver a publicar (`ficha.php` consulta la API); una familia o subcategoría nueva, no.

La carpeta vieja `public_html/api/` (el PHP) ya no se usa: el `.htaccess` nuevo responde 410 a `/api/*.php` y redirige las fotos del panel PHP a la API ([PLAN-CORTE.md §5](PLAN-CORTE.md#5-mapa-de-redirecciones)). Bórrala a los 14 días, con el visto bueno del dueño. **No uses `--limpiar` el día del corte**: borraría el PHP y el sitio anterior, que sirven para volver atrás.

### 5.1 Cabeceras de seguridad

`apps/web/public/.htaccess` (Hostinger) y `apps/web/nginx.conf` (Docker) mandan las mismas cabeceras en todo lo que sirve la tienda: páginas, `/admin`, `/pedido`, archivos, redirecciones y la 404. `npm test` (prueba `tests/cabeceras.mjs`) revisa que los dos archivos coincidan y que la CSP permita lo que la tienda usa.

| Cabecera | Valor |
| --- | --- |
| `Strict-Transport-Security` | `max-age=31536000` (un año). En Hostinger siempre; en el nginx de Docker solo si la visita llegó por HTTPS o con `X-Forwarded-Proto: https`, porque en local va por http |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | cámara, micrófono, ubicación, pago, USB, etc. apagados (solo `autoplay=(self)` para el video de portada) |
| `X-Frame-Options` | `DENY` (y `frame-ancestors 'none'` en la CSP): nadie puede incrustar la tienda ni el panel |
| `Content-Security-Policy-Report-Only` | solo la propia tienda, la API (`api.motos360.cl` y `api-staging.motos360.cl`) para datos y fotos, y el mapa de Google (`www.google.com/maps...`) en iframes, y los dominios de Google Analytics ([`ANALITICA.md`](ANALITICA.md)). Los dos `<script>` en línea de `index.html` van por su hash `sha256` |

Revisarlas:

```bash
for u in / /admin /pedido/x /no-existe; do echo "== $u"; curl -sI "https://motos360.cl$u" | grep -iE 'strict-transport|nosniff|referrer-policy|permissions-policy|x-frame|content-security'; done
```

Con Docker: lo mismo contra `http://localhost:8080` (sin HSTS; para verla, agrega `-H 'X-Forwarded-Proto: https'`).

**La CSP está en modo Report-Only:** el navegador no bloquea nada, solo avisa en la consola (F12 → Consola, "Content-Security-Policy-Report-Only"). Para pasarla a obligatoria:

1. Con la tienda publicada, recorre inicio, catálogo, una ficha, Contacto (abre el mapa), el carro hasta Mercado Pago y el panel (sube una foto). La consola no debe mostrar avisos de CSP.
2. Cambia el nombre de la cabecera en los dos archivos, sin tocar el valor: `Content-Security-Policy-Report-Only` → `Content-Security-Policy`. `npm test` exige que ambos queden en el mismo modo.
3. Publica y repite el recorrido. Si algo deja de funcionar, vuelve al nombre anterior.

Si se cambia un `<script>` en línea de `index.html`, la prueba falla y muestra el hash nuevo para copiarlo en los dos archivos. Si la API se publica en otra dirección, agrégala en `connect-src` e `img-src`. No hay dirección de reporte: se puede sumar después (`report-to`) si se quiere juntar los avisos de los visitantes.

`includeSubDomains` y `preload` no van todavía: primero hay que confirmar que todos los subdominios de `motos360.cl` tienen SSL.

## 6. Revisión final

- [ ] `https://motos360.cl` carga el catálogo (si la API no responde aparece "No pudimos cargar la tienda").
- [ ] Un producto que el dueño había editado muestra su precio, título y foto nuevos.
- [ ] Un producto que el dueño había ocultado no aparece.
- [ ] `https://motos360.cl/admin`: entra con el correo y la clave del paso 2, guarda un cambio y se ve en la tienda.
- [ ] El formulario de contacto entrega un número (K-…), aparece en **Panel → Solicitudes** y llega el aviso a `AVISO_SOLICITUDES_A` (si se configuró SMTP).
- [ ] **Panel → Sitio**: revisa contacto, horarios, cifras y textos legales; un cambio guardado se ve en la tienda al recargar.
- [ ] `https://motos360.cl/no-existe` responde 404, `https://motos360.cl/contacto.md` muestra el Markdown y `https://motos360.cl/sitemap.xml` lista las páginas.
- [ ] Con credenciales de prueba: agrega un producto al carro, paga con una tarjeta de prueba de Mercado Pago y revisa que el pedido llegue a **Panel → Pedidos** como pagado.
- [ ] `curl -s https://api.motos360.cl/mcp -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'` lista las 4 herramientas.
- [ ] Las cabeceras de seguridad salen en `/`, `/admin` y `/pedido/x` ([5.1](#51-cabeceras-de-seguridad)) y la consola del navegador no muestra avisos de CSP.
- [ ] `https://api.motos360.cl/v1/catalogo` responde y `https://otro-sitio` no puede usarla (CORS).

## 7. Despliegue automático con aprobación (8.5)

Cuando todo lo anterior ya funciona a mano, `.github/workflows/deploy.yml` publica solo: **cada merge a `main` se publica en producción, pero solo después de que un revisor lo apruebe en GitHub.** También se puede lanzar a mano para staging o producción (Actions → **Despliegue** → *Run workflow*, rama `main`).

**El primer despliegue automático necesita el "sí" explícito del dueño** (y de Andres en el chat, como cualquier publicación). Hasta entonces no se crean los environments: sin ellos el workflow falla en "Revisar configuración del environment" sin conectarse a nada.

### 7.1 Qué hace

| Paso | Job | Qué pasa |
|---|---|---|
| 1 | `verificar` | Lint, pruebas (con MongoDB), build con páginas dibujadas, tamaño del JS, `npm audit` y el paquete de la API (lo mismo que `empaquetar-api.sh` más `node_modules` de producción instalados en Linux x64 con Node 22). No usa ningún secreto. |
| 2 | `desplegar` | Espera la **aprobación** del environment (`produccion` o `staging`). Nunca hay dos despliegues al mismo ambiente a la vez. |
| 3 | API | Revisa que estén todos los secrets y vars (si falta uno, falla con su nombre), prepara SSH con la huella fijada, **respalda** `package.json`, `dist/` y `node_modules/` de la app en el servidor, sube los nuevos (no toca nada más de la carpeta) y reinicia con `HOSTINGER_API_REINICIO`. |
| 4 | `/salud` | Pide `VITE_API_URL/salud` hasta 20 veces (cada 6 s). **Si no responde `ok`, vuelve la API al respaldo, la reinicia, no publica la tienda y el job falla.** |
| 5 | Tienda | Compila contra la API recién publicada (staging con `build-staging.sh`, producción como `deploy-hostinger.sh`), **respalda la carpeta actual** con fecha y la sube con `deploy-hostinger.sh --sin-build` (sin `--limpiar`: no borra nada del servidor). |

Las variables de entorno de la API (`MONGODB_URI`, `JWT_SECRET`, Mercado Pago, SMTP…) **siguen en hPanel** (§3.2): el workflow solo sube código y reinicia. No corre en PR, en `integracion` ni en `chore/deploy-hostinger`, y solo publica desde `main`.

Los respaldos quedan en el servidor, **fuera de `public_html`**, en `~/respaldos-despliegue/<ambiente>/` (`tienda-AAAA-MM-DD_HHMMSS` y `api-…`, hora UTC). Se guardan los últimos 5 de cada uno. Son copias con enlaces duros: no duplican espacio y el despliegue nunca cambia un archivo en su lugar, así que el respaldo conserva la versión anterior. (Un archivo editado a mano en el Administrador de archivos de hPanel sí puede cambiar también en el respaldo.)

### 7.2 Qué crear en GitHub (una vez) **[Dueño o administrador del repo]**

En el repositorio → **Settings → Environments → New environment**, dos environments: `produccion` y `staging` (escritos así, sin tilde). En cada uno:

1. **Required reviewers:** el dueño y Andres (o quien deba aprobar). Marca *Prevent self-review* si se quiere que quien hizo el merge no pueda aprobar solo.
2. **Deployment branches and tags:** *Selected branches and tags* → agrega solo **`main`**.
3. **Environment secrets** (todos obligatorios):

   | Secret | Valor |
   |---|---|
   | `HOSTINGER_SSH_HOST` | Servidor SSH de hPanel → *SSH Access* (hoy `br-asc-web806.main-hosting.eu`), sin usuario ni puerto |
   | `HOSTINGER_SSH_PORT` | Puerto SSH de hPanel (hoy `65002`) |
   | `HOSTINGER_SSH_USER` | Usuario SSH de hPanel (hoy `u126572341`) |
   | `HOSTINGER_SSH_KEY` | Clave **privada** de una clave nueva solo para GitHub (ver abajo), completa con las líneas `-----BEGIN…` y `-----END…` |
   | `HOSTINGER_KNOWN_HOSTS` | La huella del servidor, en el formato de `ssh-keyscan` (ver abajo) |

4. **Environment variables:**

   | Variable | `produccion` | `staging` |
   |---|---|---|
   | `VITE_API_URL` | `https://api.motos360.cl` | `https://api-staging.motos360.cl` |
   | `VITE_GA4_ID` | Opcional. ID de medición de Google Analytics 4 ([`ANALITICA.md`](ANALITICA.md)). Vacía = sin analítica | El de una propiedad de prueba, o vacía |
   | `HOSTINGER_WEB_DIR` | `/home/u126572341/domains/motos360.cl/public_html` | `/home/u126572341/domains/staging.motos360.cl/public_html` |
   | `HOSTINGER_API_DIR` | Carpeta de la app Node.js de `api.motos360.cl` (la que tiene `package.json` y `dist/`; **confirmar por SSH**, ver abajo) | La de `api-staging.motos360.cl` (tiene que contener `staging`) |
   | `HOSTINGER_API_REINICIO` | Comando que reinicia la app, corrido dentro de `HOSTINGER_API_DIR` (**confirmar con Hostinger**, ver abajo) | El mismo de staging |
   | `HOSTINGER_RESPALDOS_DIR` | Opcional. Carpeta de respaldos (por defecto `respaldos-despliegue`, en el home). Nunca dentro de `public_html` | Igual |

   El workflow revisa que en `staging` las carpetas y la URL contengan `staging` y que en `produccion` no, para que un environment mal llenado no publique en el sitio equivocado.

**Clave SSH solo para GitHub** (no uses tu clave personal), en tu computador:

```bash
ssh-keygen -t ed25519 -N '' -C "github-despliegue motos360" -f ./motos360-github
cat ./motos360-github.pub    # pégala en hPanel → SSH Access → SSH keys
cat ./motos360-github        # pégala en el secret HOSTINGER_SSH_KEY y después borra los dos archivos
```

**Huella del servidor (`HOSTINGER_KNOWN_HOSTS`):**

```bash
ssh-keyscan -p 65002 br-asc-web806.main-hosting.eu 2>/dev/null   # copia TODAS las líneas que salen
ssh-keygen -lf <(ssh-keyscan -p 65002 br-asc-web806.main-hosting.eu 2>/dev/null)   # muestra las huellas SHA256
```

Antes de pegarla, compara la huella SHA256 con la que ya aceptaste en tu `~/.ssh/known_hosts` al conectarte (`ssh-keygen -lF '[br-asc-web806.main-hosting.eu]:65002'`) o con la que muestre el soporte de Hostinger. El workflow usa `StrictHostKeyChecking yes`: si la huella cambia, no se conecta (si Hostinger cambia de servidor, hay que actualizar este secret).

**Carpeta de la API y comando de reinicio.** Hostinger no los documenta para conexiones por SSH, así que hay que confirmarlos antes del primer despliegue:

1. Por SSH, busca la carpeta: `ls -d ~/domains/api.motos360.cl/*/ ; find ~/domains/api.motos360.cl -maxdepth 3 -name server.js -path '*dist*'`. `HOSTINGER_API_DIR` es la que contiene `dist/server.js` y `package.json`.
2. Pregunta al soporte de Hostinger cómo reiniciar esa app Node.js por SSH. Si la app corre con LiteSpeed/Passenger, suele bastar `mkdir -p tmp && touch tmp/restart.txt`. Si no hay forma por SSH, no se puede automatizar el reinicio: el despliegue de la API se sigue haciendo desde hPanel (§3.1).
3. Prueba el comando a mano una vez (con el "sí" para tocar producción, o primero en staging) y mira que `curl https://api.motos360.cl/salud` vuelva a responder.

### 7.3 Aprobar un despliegue

1. Al hacer merge a `main` (o al lanzar *Run workflow*), GitHub corre `verificar`. Si falla, no se pide aprobación ni se publica nada.
2. Los revisores reciben un aviso (correo o en GitHub): **Actions → Despliegue → el run → Review deployments**, marcan el environment y **Approve and deploy** (o *Reject*). Antes de aprobar, revisa qué commit es (resumen del run) y que no haya otro despliegue en curso.
3. Al terminar, el resumen del run muestra el commit, la API y la carpeta del respaldo de la tienda. Revisa la lista del §6.

Para staging: *Run workflow* → rama `main` → `ambiente: staging`. Staging recibe lo que está en `main`; para probar `integracion` en staging antes del merge, se sigue usando `build-staging.sh` a mano ([STAGING.md](STAGING.md) §7).

### 7.4 Volver atrás

**Tienda** (lo más rápido, un minuto), por SSH con tu clave:

```bash
ssh -p 65002 u126572341@br-asc-web806.main-hosting.eu
ls -1 ~/respaldos-despliegue/produccion/            # elige el tienda-… anterior al despliegue malo
rsync -a --delete --filter='protect .well-known/' \
  ~/respaldos-despliegue/produccion/tienda-AAAA-MM-DD_HHMMSS/ ~/domains/motos360.cl/public_html/
```

(Ojo con la `/` al final de la carpeta del respaldo.) Sin terminal: en el Administrador de archivos de hPanel, renombra `public_html` y copia el respaldo como `public_html`.

**API:** si `/salud` falla durante el despliegue, el workflow ya la vuelve al respaldo solo. Si el problema aparece después:

```bash
cd <HOSTINGER_API_DIR>
R=~/respaldos-despliegue/produccion/api-AAAA-MM-DD_HHMMSS
rm -rf dist node_modules package.json package-lock.json
cp -a "$R"/. .
<HOSTINGER_API_REINICIO>                           # y revisa curl https://api.motos360.cl/salud
```

**La forma definitiva** es revertir el commit malo en `main` con un PR (`git revert`) y aprobar el despliegue que eso dispara: el workflow publica siempre lo que está en `main`, no un commit elegido a mano.

## Volver atrás

Del sitio nuevo al sitio estático (el día del corte): [PLAN-CORTE.md §9](PLAN-CORTE.md#9-vuelta-atrás-objetivo-menos-de-15-minutos). El sitio estático vive en la rama `chore/deploy-hostinger` y sus datos en `motos360-privado/`; antes del corte se respalda la carpeta `public_html` completa en el servidor y volver atrás es restaurarla con un `rsync`. La API y Atlas pueden quedarse encendidas sin molestar a nadie.

Entre versiones del sitio nuevo: [§7.4](#74-volver-atrás).

## Mantenimiento

- **Cambiar la clave del panel:** cada usuario la cambia en Panel → Mi cuenta, o la recupera por correo con "¿Olvidaste tu clave?" (necesita SMTP y `TIENDA_URL`). Sin SMTP, en el servidor: `npm run crear-admin -w @motos360/api -- correo` (pide la clave nueva sin mostrarla) (cierra las sesiones abiertas; a un usuario existente no le cambia el rol).
- **Usuarios y roles:** el dueño crea a los vendedores en Panel → Usuarios. Ver [PANEL.md](PANEL.md).
- **Respaldos:** ver [RESPALDOS.md](RESPALDOS.md) (respaldo diario con `scripts/respaldo-mongo.sh`, retención de 30 días, prueba de restauración mensual). No uses `mongodump --uri` directo: deja la clave visible en `ps`.
- **Actualizar la API:** con el despliegue automático ([§7](#7-despliegue-automático-con-aprobación-85)), al aprobar el despliegue de `main`. A mano: vuelve a generar el zip (`./scripts/empaquetar-api.sh`) y súbelo, o haz *Redeploy* si está conectada a GitHub.
- **Caché del catálogo:** la API guarda en memoria `/v1/catalogo` y `/v1/sitio` y la invalida con cada cambio del panel, de un pedido o de la sincronización. Un cambio hecho a mano en Atlas (o con un script) tarda hasta 30 s en verse. Con **más de una instancia** de la API, lo que cambia en una tarda hasta 30 s en verse en las otras. Ver [PANEL.md](PANEL.md#caché-del-catálogo-público).
- **Índices de MongoDB:** la API crea los índices nuevos al arrancar. Tras actualizar a la versión con `{ producto, en, _id }` en `movimientos_inventario`, el índice viejo `producto_1_en_-1` queda de más: se puede borrar desde Atlas (no es obligatorio).
- **Logs:** hPanel → la app Node.js → Logs. La API escribe una línea JSON por solicitud.
