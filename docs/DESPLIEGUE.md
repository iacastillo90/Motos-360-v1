# Publicar Motos 360: tienda en motos360.cl y API en api.motos360.cl

Esta guía deja en producción la versión MERN de la rama `integracion`:

| Pieza | Dónde vive | Qué es |
|---|---|---|
| Tienda y panel `/admin` | `motos360.cl` (Hostinger, `public_html`) | Sitio estático de React (`apps/web/dist`) |
| API | `api.motos360.cl` (Hostinger, app Node.js) | Express (`apps/api`) |
| Base de datos y fotos del panel | MongoDB Atlas, región São Paulo | Colecciones `productos`, `motos`, `familias`, `sitio`, `solicitudes`, `usuarios` y las fotos (`fotos.files`) |

Para un ambiente de pruebas (`staging.motos360.cl` y `api-staging.motos360.cl`, con su propia base, Mercado Pago de prueba y `noindex`), ver [STAGING.md](STAGING.md).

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
npm run crear-admin -w @motos360/api -- correo@del-dueno.cl "clave-larga-de-al-menos-10"
```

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
3. En **Webhooks** → URL de producción `https://api.motos360.cl/v1/pagos/mercadopago/aviso`, evento **Pagos**. Copia la *clave secreta* a `MP_WEBHOOK_SECRET`. Es obligatoria: con `MP_ACCESS_TOKEN` y sin esta clave la API no arranca y el registro dice `Falta MP_WEBHOOK_SECRET`. La API rechaza (401) los avisos sin firma válida.
4. Enciende **Panel → Sitio → Venta en línea** y revisa los costos de despacho. Parte apagada, así la tienda no ofrece el carro antes de tener Mercado Pago.
5. Cuando esté todo probado: **Credenciales de producción** → reemplaza `MP_ACCESS_TOKEN` por el `APP_USR-…` y reinicia la app.

Las credenciales van solo en las variables del hosting, nunca en el repositorio ni por correo o chat. Con la venta en línea apagada, la tienda cotiza por WhatsApp como hasta ahora.

## 4. Migrar lo que el dueño ya guardó en el panel PHP

El panel actual (PHP) guarda precios, títulos, ofertas, descripciones, fotos y productos ocultos en `motos360-privado/` del hosting. La lista es pública en `https://motos360.cl/api/cambios.php`, así que la migración se hace desde tu computador sin tocar el servidor:

```bash
# 1) Ver qué haría, sin guardar nada
npm run migrar-hostinger -w @motos360/api -- --probar
# 2) Migrar de verdad (copia también las fotos a MongoDB)
npm run migrar-hostinger -w @motos360/api
```

Al terminar muestra cuántos productos aplicó, cuántas fotos copió, cuántos ocultos hay y si algún id ya no existe en el catálogo. Se puede repetir sin problema: deja cada producto exactamente como está en el panel PHP.

Alternativa sin internet hacia motos360.cl: descarga desde el Administrador de archivos `motos360-privado/cambios.json` y la carpeta `motos360-privado/fotos/`, y corre:

```bash
npm run migrar-hostinger -w @motos360/api -- --archivo ./cambios.json --fotos ./fotos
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

Lo que el dueño cambia en el panel se ve al tiro en la tienda y en el servidor MCP. Las páginas para buscadores se ponen al día cada vez que se vuelve a publicar la tienda, así que conviene publicar de nuevo después de cambios grandes en el catálogo.

La carpeta vieja `public_html/api/` (el PHP) ya no se usa. Bórrala una semana después, cuando todo esté bien, o con `./scripts/deploy-hostinger.sh --limpiar`.

### 5.1 Cabeceras de seguridad

`apps/web/public/.htaccess` (Hostinger) y `apps/web/nginx.conf` (Docker) mandan las mismas cabeceras en todo lo que sirve la tienda: páginas, `/admin`, `/pedido`, archivos, redirecciones y la 404. `npm test` (prueba `tests/cabeceras.mjs`) revisa que los dos archivos coincidan y que la CSP permita lo que la tienda usa.

| Cabecera | Valor |
| --- | --- |
| `Strict-Transport-Security` | `max-age=31536000` (un año). En Hostinger siempre; en el nginx de Docker solo si la visita llegó por HTTPS o con `X-Forwarded-Proto: https`, porque en local va por http |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | cámara, micrófono, ubicación, pago, USB, etc. apagados (solo `autoplay=(self)` para el video de portada) |
| `X-Frame-Options` | `DENY` (y `frame-ancestors 'none'` en la CSP): nadie puede incrustar la tienda ni el panel |
| `Content-Security-Policy-Report-Only` | solo la propia tienda, la API (`api.motos360.cl` y `api-staging.motos360.cl`) para datos y fotos, y el mapa de Google (`www.google.com/maps...`) en iframes. Los dos `<script>` en línea de `index.html` van por su hash `sha256` |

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

## Volver atrás

La tienda anterior sigue en la rama `claude/project-thread-rpsr7o` y sus datos en `motos360-privado/`. Para volver: compila esa rama y súbela a `public_html` como antes. La API y Atlas pueden quedarse encendidas sin molestar a nadie.

## Mantenimiento

- **Cambiar la clave del panel:** cada usuario la cambia en Panel → Mi cuenta, o la recupera por correo con "¿Olvidaste tu clave?" (necesita SMTP y `TIENDA_URL`). Sin SMTP, en el servidor: `npm run crear-admin -w @motos360/api -- correo nueva-clave` (cierra las sesiones abiertas; a un usuario existente no le cambia el rol).
- **Usuarios y roles:** el dueño crea a los vendedores en Panel → Usuarios. Ver [PANEL.md](PANEL.md).
- **Respaldos:** Atlas M0 no tiene respaldos automáticos. Una vez por semana: `mongodump --uri "$MONGODB_URI" --out respaldo-$(date +%F)`. En planes pagados, activa *Cloud Backup*.
- **Actualizar la API:** vuelve a generar el zip (`./scripts/empaquetar-api.sh`) y súbelo, o haz *Redeploy* si está conectada a GitHub.
- **Caché del catálogo:** la API guarda en memoria `/v1/catalogo` y `/v1/sitio` y la invalida con cada cambio del panel, de un pedido o de la sincronización. Un cambio hecho a mano en Atlas (o con un script) tarda hasta 30 s en verse. Con **más de una instancia** de la API, lo que cambia en una tarda hasta 30 s en verse en las otras. Ver [PANEL.md](PANEL.md#caché-del-catálogo-público).
- **Índices de MongoDB:** la API crea los índices nuevos al arrancar. Tras actualizar a la versión con `{ producto, en, _id }` en `movimientos_inventario`, el índice viejo `producto_1_en_-1` queda de más: se puede borrar desde Atlas (no es obligatorio).
- **Logs:** hPanel → la app Node.js → Logs. La API escribe una línea JSON por solicitud.
