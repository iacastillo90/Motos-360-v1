# Plan de corte: del sitio estático al sitio nuevo (tarea 8.6)

Este plan cambia `motos360.cl` del **sitio estático que hoy vende** (rama `chore/deploy-hostinger`, React sin base de datos, más el panel PHP de `public/api/`) al **sitio nuevo** (rama `integracion` → `main`: tienda `apps/web`, API `apps/api` en `api.motos360.cl`, MongoDB Atlas). Incluye las redirecciones 301, la migración de lo que el dueño editó en el panel PHP y cómo volver atrás en menos de 15 minutos.

> **El corte se ejecuta solo con un "sí" explícito de Andres en el chat y con el visto bueno del dueño** (CLAUDE.md, reglas 1 y 2). Este documento y los archivos de la tarea solo preparan: no publican nada ni se conectan a ningún servidor.

Guías relacionadas: [DESPLIEGUE.md](DESPLIEGUE.md) (cómo se publica cada pieza), [STAGING.md](STAGING.md) (ensayo), [RESPALDOS.md](RESPALDOS.md) (base de datos) y [OBSERVABILIDAD.md](OBSERVABILIDAD.md) (logs y alerta de `/salud`).

---

## 0. Resumen

| | Hoy (sitio estático) | Después del corte |
|---|---|---|
| Tienda | `public_html` de `motos360.cl`, React compilado con el catálogo dentro del código | El mismo `public_html`, con la tienda nueva (páginas dibujadas en el build, `_paginas/`) |
| Datos del catálogo | `src/data/catalogo.json` + cambios del panel PHP en `motos360-privado/cambios.json` | MongoDB Atlas (`productos`, `motos`, fotos en GridFS) |
| Panel del dueño | `motos360.cl/admin` (PHP, clave única) | `motos360.cl/admin` (misma dirección, panel nuevo con usuario y clave propios) |
| API | `motos360.cl/api/*.php` | `api.motos360.cl` (app Node.js de Hostinger, 8.2) |

**Lo más importante del relevamiento:** las direcciones públicas **no cambian**. Las 262 fichas (`/producto/<id>`), las 10 motos (`/motos/<id>`), las familias y las 20 subcategorías tienen el mismo id en el seed del sitio nuevo, y todas las fotos, íconos y videos de `public/` existen en `apps/web/public/` con la misma ruta. Solo cambian el catálogo antiguo `/catalog/...` y el panel PHP (`/api/*.php`). Lo revisa `apps/web/tests/redirecciones-corte.mjs` sobre las 1.266 URL relevadas (ver §5).

Como el dominio y la carpeta son los mismos, **no hay cambio de DNS para la tienda**: el corte es subir archivos a `public_html`, y la vuelta atrás es volver a poner los anteriores (§9).

### Qué decide o confirma el dueño

1. **Fecha y ventana del corte** (ver §7). Se propone un día hábil de baja venta, de 08:00 a 09:30, antes de abrir (la tienda atiende de lunes a viernes desde las 09:30). Evitar lunes, fin de mes, días de pago y fechas de campaña.
2. **Si usa el panel PHP** (PR #90): desde qué día lo usa y que deja de editar desde el congelamiento (§4). Si nunca lo usó, la migración se salta.
3. **Su usuario del panel nuevo** (correo y clave larga, `crear-admin`) y que lo probó en staging.
4. **Visto bueno del sitio en staging** (8.1 y 2.4): precios, fotos, textos legales, contacto.
5. **Venta en línea al corte:** encendida (con Mercado Pago `APP_USR-…` y la compra real de prueba de 8.7) o apagada (cotiza por WhatsApp como hoy). Se recomienda **cortar con la venta en línea apagada** y encenderla después, en otro paso con su propio "sí".
6. **Fichas ocultas o borradas:** quedan en 404 (recomendado, es lo honesto para buscadores). Alternativa: redirigirlas a su familia, si el dueño lo prefiere.
7. **`www` o sin `www`:** hoy se sirven las dos. Se mantiene así en el corte; unificar es un cambio aparte.
8. **Cuándo borrar** la carpeta `public_html/api/` (PHP) y `motos360-privado/` (se propone: PHP a los 14 días; `motos360-privado/` se guarda al menos 3 meses).

---

## 1. Requisitos previos (checklist)

Todo marcado **antes** de pedir el "sí". Responsable entre corchetes.

**Ambiente y datos**

- [ ] **[Andres + dueño]** Staging funcionando (8.1) con la versión que se va a publicar, y el dueño lo revisó (§0, punto 4).
- [ ] **[Andres]** `api.motos360.cl` creada en hPanel como app Node.js (8.2, [DESPLIEGUE §3](DESPLIEGUE.md#3-la-api-en-hostinger-apimotos360cl)), con SSL, **al menos 48 horas antes** (el subdominio nuevo y su certificado tienen que estar listos; no afecta al sitio actual).
- [ ] **[Andres]** `curl https://api.motos360.cl/salud` responde `{"ok":true,"db":"conectada"}` y `/v1/catalogo` trae los productos y motos visibles. Recién cargado el `seed` son **202 productos y 9 motos**, no 262 y 10: el catálogo inicial ya parte con los que el dueño ocultó y los "Por Editar".
- [ ] **[Andres]** Variables de producción cargadas en hPanel ([DESPLIEGUE §3.2](DESPLIEGUE.md#32-variables-de-entorno-de-la-api)), en especial:
  - `NODE_ENV=production`, `COOKIE_SECURE=true`, `TRUST_PROXY=1`, `CORS_ORIGINS=https://motos360.cl,https://www.motos360.cl`, `TIENDA_URL`, `API_PUBLIC_URL`.
  - `JWT_SECRET` de **64 caracteres o más** al azar (`openssl rand -hex 32`); con menos, la API no arranca en producción (hallazgo M7).
  - `IP_HASH_SECRET` (al azar, distinto de `JWT_SECRET`; agregada en #95, sin ella la API no arranca en producción).
  - `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET` solo si se corta con venta en línea (§0, punto 5).
- [ ] **[Andres]** Base de Atlas de producción cargada (`seed`) y usuario del dueño creado (`crear-admin`). Respaldo diario configurado y una restauración probada (8.3, [RESPALDOS.md](RESPALDOS.md)).
- [ ] **[Andres]** La lista de 8.7 que se puede probar antes (formularios, correos, sitemap, `/salud`, cabeceras) pasó en staging.
- [ ] **[Andres]** Alerta de `/salud` activa (`URL_SALUD`, [OBSERVABILIDAD §3](OBSERVABILIDAD.md#3-alerta-si-salud-falla)).

**Ensayo en staging (T-2)**

- [ ] **[Andres]** `node apps/web/scripts/verificar-corte.mjs https://staging.motos360.cl` termina en ✔ (o solo con las diferencias que se explican: en staging la foto del PHP redirige a `api-staging`).
- [ ] **[Andres]** Si el panel PHP está en uso: `npm run migrar-hostinger -w @motos360/api` (prueba en seco, sin `--confirmar`) contra la base de **staging** con los datos de motos360.cl, y luego `--confirmar` en staging. El dueño revisa en staging 3 o 4 productos que editó.
- [ ] **[Andres]** **Ensayo de la vuelta atrás** en staging (§9.4), cronometrado y anotado en la tabla de §9.5. Si pasa de 10 minutos, no se corta hasta bajar ese tiempo.

**Accesos y herramientas el día D**

- [ ] **[Andres]** SSH a Hostinger con su clave (`ssh -p 65002 u126572341@br-asc-web806.main-hosting.eu`) probado el día antes; carpetas confirmadas (`~/domains/motos360.cl/public_html`).
- [ ] **[Andres]** Repo en el commit que se publica (`main` tras el merge de `integracion`, o `integracion` si el primer corte es manual), con `npm ci`, `npm run lint`, `npm test` y `npm run build` en verde.
- [ ] **[Andres]** Inventario de URL al día: `git fetch origin chore/deploy-hostinger && node apps/web/scripts/relevar-urls-estatico.mjs` y `node apps/web/tests/redirecciones-corte.mjs` en verde. Si el sitio estático agregó páginas, el relevamiento las trae y la prueba dice si les falta destino.
- [ ] **[Dueño]** Disponible por teléfono o WhatsApp durante la ventana, con su clave del panel nuevo a mano.
- [ ] **[Andres]** "Sí" explícito en el chat para: el merge a `main` (si corresponde), la migración con `--confirmar` en producción y la publicación de la tienda.

**Pendientes del plan que se cierran con el corte:** M8 (la migración ya no pisa lo editado en el panel nuevo y es prueba en seco por defecto), M9 (el PHP queda bloqueado con 410 al publicar) e I7 (no usar `--limpiar` en el corte) de [AUDITORIA-SEGURIDAD.md](AUDITORIA-SEGURIDAD.md). El commit "Panel /admin: cambiar el título" de `chore/deploy-hostinger` queda cubierto: el título (`nombre`) se migra y el panel nuevo lo edita.

---

## 2. Cómo se publica en el corte

Para el **primer** corte se recomienda la publicación **manual** con los scripts de siempre, paso a paso y mirando cada resultado: `./scripts/deploy-hostinger.sh` para la tienda y la API ya publicada desde hPanel (§1). El despliegue automático de `deploy.yml` (8.5) queda para los cambios siguientes; se puede usar en el corte solo si ya hizo al menos un despliegue aprobado en staging. En los dos casos, el respaldo del sitio estático de §3 se hace **a mano antes**, porque es el que se usa para volver atrás.

**Nunca** `--limpiar` el día del corte: borraría `public_html/api/` (el PHP, que sirve para volver atrás y para releer los cambios) y los archivos del sitio anterior (hallazgo I7). `deploy-hostinger.sh` sin `--limpiar` solo agrega y reemplaza; lo que sobra del sitio anterior (sus `/assets/*.js`) no estorba y además deja funcionando a quien tenga la página vieja abierta.

**La excepción es `_paginas/`, que sí hay que limpiar.** En el servidor quedaron páginas dibujadas de una publicación del 19-dic-2026 (al menos 146, visto en línea el 26-dic; también `sitemap.xml`, `llms.txt`, `spa.html`, `404.html` y `.well-known/mcp/`, que la tienda nueva reemplaza). El sitio estático no las usa, pero el `.htaccess` nuevo sí: un producto que el dueño ocultó después volvería a verse con su precio antiguo. En el ensayo pasó con 7 fichas, suficientes para gatillar la vuelta atrás (§9.1). `deploy-hostinger.sh` la limpia solo, **únicamente esa carpeta**, justo después de subir la tienda (con el respaldo de §3 ya hecho). Con `--prueba` muestra qué páginas borraría.

Lo mismo hace en cada publicación siguiente, para que una ficha oculta en el panel no siga dando 200.

---

## 3. Respaldo del sitio estático

Dos copias: una **en el servidor**, fuera de `public_html` (la que se usa para volver atrás en minutos), y una **en el computador de Andres** (por si el servidor falla).

```bash
ssh -p 65002 u126572341@br-asc-web806.main-hosting.eu
FECHA=$(date +%Y%m%d-%H%M)
mkdir -p ~/respaldos-corte
# 1) La tienda tal como está (≈ 50 MB con las fotos del dueño). -a conserva permisos y fechas; incluye .htaccess y api/
cp -a ~/domains/motos360.cl/public_html ~/respaldos-corte/estatico-$FECHA
# 2) Los datos del panel PHP (cambios.json y fotos)
cp -a ~/domains/motos360.cl/motos360-privado ~/respaldos-corte/privado-$FECHA 2>/dev/null \
  || find ~ -maxdepth 4 -type d -name motos360-privado     # si no está ahí, ubicarla y copiarla igual
# 3) Revisar
du -sh ~/respaldos-corte/*-$FECHA && ls -la ~/respaldos-corte/estatico-$FECHA | head
echo "$FECHA" > ~/respaldos-corte/ULTIMO
```

Desde el computador de Andres (copia fuera del servidor, no se sube a ningún repositorio):

```bash
rsync -az -e "ssh -p 65002" u126572341@br-asc-web806.main-hosting.eu:respaldos-corte/ ./respaldo-corte-motos360/
```

Además, anotar en el registro del corte (§7) el commit de `chore/deploy-hostinger` publicado (`git rev-parse origin/chore/deploy-hostinger`): con él se puede recompilar el sitio estático si las dos copias fallaran (`npm ci && npm run build` en esa rama y subir `dist/`).

La carpeta `motos360-privado/` **no se toca** en el corte: el PHP la sigue necesitando si se vuelve atrás.

---

## 4. Ediciones del panel PHP → MongoDB (solo si el panel PHP está en uso)

El PR #90 agrega al sitio estático un panel PHP donde el dueño cambia **título, precio, oferta, descripción, foto y visibilidad**. Lo guarda en `motos360-privado/cambios.json` (con la fecha de cada cambio en `editado`) y las fotos en `motos360-privado/fotos/` (`<24 hex>.webp` y `<24 hex>-480.webp`). La lista es pública en `https://motos360.cl/api/cambios.php`.

**¿Hace falta?** `curl -s https://motos360.cl/api/cambios.php` → si `productos` y `motos` vienen vacíos (`{}`) o la dirección da 404 (PR #90 no publicado), **se salta esta sección**.

El script ya existe: `npm run migrar-hostinger -w @motos360/api` (`apps/api/src/scripts/migrar-hostinger.ts` y `apps/api/src/seed/migracion.ts`, pruebas en `apps/api/tests/migracion.test.ts`). En esta tarea se dejó así:

| Comportamiento | Detalle |
|---|---|
| **Prueba en seco por defecto** | Sin opciones solo lee, descarga las fotos para validarlas y muestra el resumen: `aplicados`, `fotos`, `ocultos`, `noEncontrados`, `saltados`, `detalle` (qué cambia en cada ítem, con el valor de antes y el de después), `avisos` (ofertas de muestra que quedan muy por debajo del precio nuevo) y `errores`. **No escribe nada.** `--probar` se sigue aceptando y hace lo mismo. |
| **Escribe solo con `--confirmar`** | Copia las fotos a MongoDB (GridFS) **con el mismo nombre** y aplica cada cambio con la misma lógica del panel nuevo (`editarItem`), conservando la fecha del cambio original. |
| **No pisa lo editado en el panel nuevo (M8)** | Si un producto o moto se editó en el panel nuevo **después** de su último cambio en el PHP, lo deja como está y lo lista en `saltados`. Con `--forzar`, lo pisa igual. Repetir la migración es seguro. |
| **Convive con el Excel (`--completar`)** | Subir el Excel también cuenta como editar en el panel nuevo. Si se subió antes de migrar, `--completar` no salta esos productos: conserva lo que ya cambió ahí (precio, SKU, stock) y trae del PHP lo que falta (nombre, descripción, oferta, oculto, foto). Ver §4.1. |
| **Fuentes** | `https://motos360.cl` por defecto, `--desde <sitio>`, o la copia del servidor con `--archivo cambios.json --fotos ./fotos` (la única que sirve **después** de publicar, porque `/api/*.php` pasa a 410). |

Procedimiento (dentro del cronograma de §7):

1. **T-2, staging:** prueba en seco y `--confirmar` contra la base de staging (§1). El dueño revisa.
2. **Día D, congelamiento:** el dueño deja de editar en el panel PHP desde la hora acordada (T-15 min).
3. **Respaldo de la base de producción** (`scripts/respaldo-mongo.sh`, [RESPALDOS §2](RESPALDOS.md#2-configurar-el-respaldo-diario-en-hostinger) o el respaldo de emergencia de §6 de esa guía).
4. **Prueba en seco contra producción** (con `MONGODB_URI` de Atlas en la terminal, nunca en el repo):
   ```bash
   npm run migrar-hostinger -w @motos360/api
   ```
   Si el Excel de productos ya se subió a esa base, agregar `-- --completar` aquí y en el paso 5 (§4.1). Revisar: `errores` vacío, `avisos` conversados con el dueño, `noEncontrados` explicados (ids que ya no existen en el catálogo), `aplicados` igual al número de ítems de `cambios.php`.
5. **Migrar** (con el "sí"):
   ```bash
   npm run migrar-hostinger -w @motos360/api -- --confirmar
   ```
6. **Comprobar** 3 productos editados en `https://api.motos360.cl/v1/productos/<id>` (precio, título, `imagen: /v1/fotos/…`) y que los ocultos no aparezcan en `/v1/catalogo`.
7. Si el dueño editó en el PHP después del paso 4: repetir 4 y 5 antes de publicar la tienda (lo ya migrado no se duplica).

### 4.1 Orden con el Excel de productos (tarea 2.2)

El panel PHP y el Excel del dueño traen precios. Regla (decidida por Andres el 24-dic-2026):

| Dato | Manda | Por qué |
|---|---|---|
| Precio y stock de productos con SKU | **Excel** | Viene del sistema del local, es más reciente y se puede volver a subir. |
| Precio de productos sin SKU asignado | Panel PHP | Es el único precio real que hay; el del catálogo inicial es de muestra. |
| Nombre, descripción, oferta, foto y oculto | Panel PHP | El Excel del dueño no los trae (o el dueño los escribió para la web). |
| Motos | Panel PHP | No van en el Excel de productos. |

El catálogo inicial (`seed`) ya trae lo que el dueño editó hasta el 24-dic-2026 (`apps/api/src/seed/datos/ediciones-dueno.json`): una base nueva parte con sus precios, nombres y ocultos. El dueño puede seguir editando en el panel PHP; la migración trae lo posterior, también si devolvió un campo a como estaba. Si restauró un producto completo, sale en `avisos` para revisarlo a mano.

Orden recomendado: **1)** `seed`, **2)** esta migración, **3)** archivo de cruce de SKU, **4)** Excel del dueño, siempre al final en precio y stock, **5)** archivo de familias, que crea las subcategorías que faltan. El paso a paso con tiempos está en §4.2.

- En el archivo de cruce, la columna "Precio oferta" va en 0 solo donde hay que quitar una oferta **de muestra**; donde el dueño puso una oferta en el panel PHP se deja vacía, o se borra.
- Si el Excel ya se subió (por ejemplo, para preparar la base antes del día D), usar `--completar` en la prueba y en la migración, y volver a subir el Excel al final. **No usar `--forzar`**: devuelve al precio del panel PHP o al de muestra los productos que ya tenían el del Excel.
- Los productos creados por el Excel no están en el panel PHP: la migración no los toca.

**Cilindros, rectificadores, ejes de levas y rodilleras (29-dic-2026).** `productos-dueno.json` suma 55 productos con las fotos y la lista de precios que mandó el dueño; el SKU y el stock salen de su Excel. Los 55 parten visibles. Andres confirmó el 29-dic tres precios: eje de levas FZ16 (SKU 1753207323462) $59.800, rodillera Vemar Colores (673) $48.600 y Scoyco K12 (667) $74.520. El Excel trae el eje FZ16 a $29.900: corregirlo ahí antes de subirlo. Dos no están en el Excel y parten en "Consultar disponibilidad": `repuestos-rectificadores-09` y `repuestos-ejes-de-levas-06`. El 30-dic se sumaron 7 ejes de levas más (SKU 6598, 9864, 4007, 9273, 9865, 9875 y 9839) y la subcategoría **Válvulas y culata** pasó a llamarse **Ejes de Levas**; la dirección antigua redirige a la nueva. Al subir el Excel, su precio manda sobre el de la lista. En una base que ya existía hay que crear las subcategorías **Pistones y cilindros**, **Ejes de Levas**, **Sistema eléctrico** y **Guantes y protecciones**.

**Fotos del dueño (24-dic-2026).** El catálogo inicial también trae las fotos que él mandó por Drive, cruzadas con su Excel por SKU (`apps/api/src/seed/datos/productos-dueno.json`): 24 productos de muestra con foto nueva y SKU, 77 nuevos visibles y 23 ocultos, 19 de ellos con el título "Por Editar". Son los mismos del sitio publicado y con las mismas direcciones. Antes de repetir la carga:

- **Usar el archivo de cruce de SKU del 26-dic-2026.** El anterior traía dos pastillas con SKU viejo (`repuestos-frenos-08` y `repuestos-frenos-11`). Esas dos y otros 10 productos ya parten con su SKU en el catálogo inicial (hoja "Ya tienen SKU").
- Un "Por Editar" sigue oculto al migrar, salvo que el dueño lo haya publicado en el panel PHP.
- En una base que ya existía, `npm run seed` agrega los productos nuevos, pero no las subcategorías **Filtros** y **Transmisión**: se crean en Panel → Categorías. Tampoco cambia las fotos de los productos que ya estaban.
- Si el Excel ya creó un producto con uno de esos SKU, `seed` no lo repite.
- **Dos pastillas parten en "Consultar disponibilidad" aunque tienen SKU:** `repuestos-frenos-08` (SKU 2685) y `repuestos-frenos-13` (SKU 8580). Ese SKU no está en el Excel del dueño, así que su stock es de muestra. Se confirma escribiendo el stock real en su ficha.
- `repuestos-frenos-09` (SKU 2747) pasa de $5.940 a **$4.860** al subir el Excel, y ahí figura como DT125 y no como XT225. Confirmarlo con el dueño.

### 4.2 Carga completa de la base, paso a paso

Ensayada entera el 24-dic-2026 y repetida el 26-dic-2026, ya con las fotos del dueño, en local (§9.5). Los resultados son los del 26-dic. Se hace **antes del día D** (T-1): la base nueva no la ve nadie hasta publicar la tienda. Los archivos de Excel no van en el repo.

| # | Paso | Dónde | Resultado en el ensayo | Demora |
|---|---|---|---|---|
| 1 | `npm run seed` y `crear-admin` | Terminal | 262 productos (202 visibles) y 10 motos (9 visibles) | 1 s |
| 2 | Respaldo de la base (`respaldo-mongo.sh`) | Terminal | Archivo y manifiesto | 1 s |
| 3 | Migración del panel PHP: prueba y `--confirmar` | Terminal | 172 aplicados, 12 fotos copiadas, 0 errores | 2 s |
| 4 | Subir el cruce de SKU, marcando SKU y Precio oferta | Panel → Productos | 21 aplicados; los otros 11 ya tenían su SKU | 1 s |
| 5 | Subir el Excel del dueño, marcando Precio, Stock y **Crear productos nuevos** | Panel → Productos | 22 actualizados, 2.294 creados y ocultos, 0 errores | 12 s |
| 6 | Subir la propuesta de familias, marcando **Crear 20 subcategorías** y Familia | Panel → Productos | 20 subcategorías creadas (17 en Repuestos y 3 en Accesorios) y 2.282 con familia, 0 errores; quedan 12 sin familia (motos y camiones), ocultos | 6 s |
| 7 | Respaldo de la base ya cargada y anotar cuántos productos visibles hay | Terminal | 2.556 productos, 202 visibles | 1 s |

Contra Atlas, los pasos 3, 5 y 6 demoran más, porque cada producto viaja por la red.

**El día D, con la base ya cargada:** migración con `--completar` (prueba y `--confirmar`) para traer lo que el dueño editó desde T-1 y, al final, subir de nuevo el Excel del dueño más reciente, marcando solo Precio y Stock. Ensayado: el precio con SKU que cambió en el panel PHP vuelve al del Excel, y el nombre, la oferta y el oculto quedan como los dejó el dueño.

**Lo que hay que mirar después de cargar:**

- Los productos visibles **sin SKU** (86 de los 202, después de la carga) tienen un **stock inventado**, el del catálogo de muestra. La tienda no lo publica: dice "Consultar disponibilidad" y solo deja cotizar por WhatsApp, también con la venta en línea encendida (decisión de Andres, 24-dic-2026). Cada uno pasa a mostrar su stock al ponerle SKU o al escribir el stock real en el panel ([PANEL.md](PANEL.md)).
- Si en el panel PHP el dueño restauró un producto que estaba oculto o editado, la migración no lo deshace: sale en `avisos` y se corrige a mano en el panel nuevo.

Las fotos migradas conservan su nombre, así que la dirección antigua `/api/foto.php?f=<nombre>` redirige con 301 a `https://api.motos360.cl/v1/fotos/<nombre>` (§5).

---

## 5. Mapa de redirecciones

Inventario completo (1.266 URL): `apps/web/tests/corte/urls-sitio-estatico.json`, generado desde `chore/deploy-hostinger` con `node apps/web/scripts/relevar-urls-estatico.mjs` (solo lee la rama con `git show`). Reglas: `apps/web/public/.htaccess` (sección **4b**, Hostinger) y `apps/web/nginx.conf` (Docker). Prueba: `apps/web/tests/redirecciones-corte.mjs` (corre en `npm test`) simula el `.htaccess` y revisa que **cada** URL vieja llegue a una página que el build dibuja, a la app, a un archivo que existe, a una foto en la API o a un 410 a propósito, sin bucles ni más de dos saltos, y que nginx dé el mismo destino. Si hay build, repite la revisión con el `.htaccess` y las páginas reales de `dist/`.

### 5.1 URL que se mantienen (200, sin redirección)

| URL del sitio estático | Cuántas | En el sitio nuevo |
|---|---|---|
| `/`, `/nosotros`, `/contacto`, `/motos`, `/terminos`, `/privacidad`, `/cambios-y-devoluciones` | 7 | Misma dirección, página dibujada |
| `/repuestos`, `/lubricantes`, `/accesorios` y sus subcategorías (`/repuestos/frenos`, `/lubricantes/4t`, …), con `?moto=` | 3 + 20 | Misma dirección; `?moto=` funciona igual |
| `/producto/<id>` | 262 | Mismo id (si el dueño la oculta o la borra en el panel: 404) |
| `/motos/<id>` | 10 | Mismo id |
| `/admin` | 1 | Panel nuevo (otro usuario y clave: §10) |
| `/img/…`, `/video/…`, `/brand/…`, `favicon.ico`, `favicon.svg`, `site.webmanifest`, `robots.txt`, `tema.js` | 936 | Mismo archivo |
| `/checkout` | 1 | Existe en el sitio nuevo (antes daba 404 porque la venta en línea estaba apagada) |

### 5.2 Redirecciones

| URL antigua | Destino | Código | Dónde | Estado |
|---|---|---|---|---|
| `/catalog` (con o sin `?moto=`) | `/repuestos` (conserva la consulta) | 301 | `.htaccess` 4b, nginx | **Nueva** (antes la resolvía la app) |
| `/catalog/motos/…` | `/motos` | 301 | `.htaccess` 4b, nginx | **Nueva** |
| `/catalog/<familia>` | `/<familia>` | 301 | `.htaccess` 4b, nginx | **Nueva** |
| `/catalog/<familia>/<sub>[/<id>]` | `/<familia>/<sub>` (si `<sub>` es un nombre antiguo, un segundo 301 a la actual) | 301 | `.htaccess` 4b, nginx | **Nueva** |
| `/catalog/<otra>[/…]` | `/repuestos` | 301 | `.htaccess` 4b, nginx | **Nueva** |
| `/api/foto.php?f=<nombre>` | `https://api.motos360.cl/v1/fotos/<nombre>` | 301 | `.htaccess` 4b (la escribe `prerender.mjs` con la API del build) | **Nueva** |
| `/api/*.php` (`cambios`, `sesion`, `subir-foto`, `instalar`, `foto` sin nombre válido) | — | **410** | `.htaccess` 4b, nginx | **Nueva** (M9; `_comun.php` ya daba 403) |
| `/quienes-somos` | `/nosotros` | 301 | `.htaccess` 4, nginx | Ya existía |
| `/mayoristas` | `/contacto` | 302 | `.htaccess` 4, nginx | Ya existía (temporal: la venta por mayor puede volver) |
| `/repuestos/cercha-partida`, `/lubricantes/aceites`, `/lubricantes/liquidos`, `/lubricantes/refrigerantes`, `/lubricantes/grasas`, `/accesorios/otros` | Subcategoría actual | 301 | `.htaccess` (`@alias-subcategorias`, la escribe `prerender.mjs`) | Ya existía |
| Cualquier URL con `/` al final | Sin la `/` | 301 | `.htaccess` 3 | Ya existía |
| `/api/mcp` | `https://api.motos360.cl/mcp` | 308 | `.htaccess` (`@mcp`) | Ya existía |

### 5.3 Siguen en 404

`/login` y `/cuenta`: ya daban 404 en el sitio estático (cuentas apagadas) y no existen en el sitio nuevo.

---

## 6. DNS y subdominios

| Nombre | Cambio | Cuándo |
|---|---|---|
| `motos360.cl`, `www.motos360.cl` | **Ninguno.** Mismo hosting y misma carpeta | — |
| `api.motos360.cl` | **Nuevo**, lo crea hPanel al agregar la app Node.js (los nameservers ya son de Hostinger). SSL gratuito | ≥ 48 h antes (§1) |
| `staging.motos360.cl`, `api-staging.motos360.cl` | Nuevos (8.1), con `noindex` | Antes del ensayo |
| Correo (MX, SPF, DKIM, DMARC) | Sin cambio de MX. SPF/DKIM/DMARC según 8.4 si la API manda correos | Antes del corte si hay SMTP |

Como la tienda no cambia de DNS, no hay que bajar TTL ni esperar propagación el día D, y volver atrás no depende del DNS. Si hPanel tiene activa la **CDN de Hostinger** o caché de LiteSpeed para `motos360.cl`, hay que purgarla después de publicar y después de volver atrás (hPanel → Rendimiento → CDN / Caché → Purgar todo).

---

## 7. Cronograma

### Antes del día D

| Cuándo | Qué | Responsable |
|---|---|---|
| T-7 días | Acordar fecha y ventana (§0). Revisar checklist §1 | Andres + dueño |
| T-7 días | Avisar al equipo de ventas (§11) | Dueño |
| T-2 días | Ensayo completo en staging: publicar, `verificar-corte.mjs`, migración (prueba y `--confirmar`), vuelta atrás cronometrada | Andres |
| T-2 días | Dueño revisa staging y entra con su usuario al panel nuevo | Dueño |
| T-1 día | Relevar URL de nuevo y prueba de redirecciones (§1). `npm run build` con `VITE_API_URL=https://api.motos360.cl` y `PRERENDER_REQUERIDO=1` en local: debe terminar sin "revisar" | Andres |
| T-1 día | Confirmar el "sí" para el día D | Andres + dueño |

### Día D (ejemplo con la ventana 08:00–09:30; T0 = 08:00)

| Hora | Paso | Responsable | Tiempo | Listo cuando |
|---|---|---|---|---|
| 07:45 (T-15) | Dueño deja de editar en el panel PHP (congelamiento) | Dueño | — | Dueño confirma por WhatsApp |
| 07:45 | Abrir registro del corte (hora, commit de `chore/deploy-hostinger`, commit que se publica, quién hace qué) | Andres | 2 min | Registro abierto |
| 07:50 | `curl https://api.motos360.cl/salud` y `/v1/catalogo` | Andres | 1 min | `ok` y el mismo número de productos visibles que quedó anotado al preparar la base (§4.2) |
| 07:52 | Respaldo del sitio estático (§3) y de la base (§4, paso 3) | Andres | 8 min | Carpetas con fecha y `du -sh` coherente; manifiesto del respaldo de Mongo |
| 08:00 (T0) | Migración: prueba en seco contra producción (§4, paso 4), con `--completar` si la base ya tiene el Excel. Si no hay panel PHP en uso, saltar a 08:15 | Andres | 5 min | `errores: []` |
| 08:05 | Migración con `--confirmar` (§4, pasos 5 y 6) y subir el Excel más reciente (§4.2) | Andres | 10 min | 3 productos revisados en la API; el Excel termina sin errores |
| 08:15 | Compilar y subir la tienda: `VITE_API_URL=https://api.motos360.cl ./scripts/deploy-hostinger.sh --prueba` (revisar la lista) y luego con `--sin-build`, para no compilar dos veces. **Sin `--limpiar`**; las páginas viejas de `_paginas/` las borra el script (§2). Compilar toma medio minuto (63 MB) con unos 200 productos a la vista y **unos 5 minutos (176 MB) con los 2.500**; en ese caso, sumar el tiempo de subida medido en staging | Andres | 10 min | El script termina con "✔ Listo" |
| 08:25 | Purgar CDN/caché si está activa (§6) | Andres | 2 min | — |
| 08:27 | Verificación inmediata (§8.1) | Andres | 10 min | Todo marcado |
| 08:37 | El dueño revisa en su teléfono: inicio, 2 fichas que conoce, WhatsApp, y entra a `/admin` con su usuario | Dueño | 10 min | Dueño confirma |
| 08:47 | **Decisión: seguir o volver atrás** (§9.1). Si se sigue, anotar la hora en el registro | Andres + dueño | 3 min | Registro |
| 08:50–09:30 | Margen. Vigilar logs de la API y la tienda | Andres | — | — |
| 09:30 | Apertura normal | Dueño | — | — |

Si un paso pasa de su tiempo en más de 10 minutos, o algo falla antes de subir la tienda (08:15), **se suspende**: hasta ese punto el sitio estático sigue intacto y no hay nada que volver atrás (la migración solo escribió en Atlas, que nadie ve todavía; el dueño puede seguir con el panel PHP).

---

## 8. Verificación posterior

### 8.1 Inmediata (T+0, 10 minutos)

- [ ] `node apps/web/scripts/verificar-corte.mjs https://motos360.cl --sin-archivos` termina en ✔ (330 URL: páginas, fichas, `/catalog`, PHP en 410, foto del PHP en 301 a la API). Le pregunta a la API qué fichas están ocultas y espera 404 en esas (61 en el ensayo). Si una oculta da 200, quedaron páginas viejas en `_paginas/` (§2). Después, sin `--sin-archivos` (1.266 URL, unos minutos más).
- [ ] La revisión final de [DESPLIEGUE §6](DESPLIEGUE.md#6-revisión-final): catálogo carga, producto editado con precio/título/foto nuevos, ocultos no aparecen, `/admin` entra y un cambio se ve, formulario de contacto entrega su número, 404 real, `sitemap.xml`, cabeceras de seguridad.
- [ ] `curl -sI https://motos360.cl/api/cambios.php` → `410`; `curl -sI 'https://motos360.cl/api/foto.php?f=<una foto real de cambios.json>'` → `301` a `api.motos360.cl/v1/fotos/…` y esa dirección da 200.
- [ ] Logs de la API en hPanel sin errores 5xx nuevos ([OBSERVABILIDAD §2](OBSERVABILIDAD.md#2-ver-los-logs-en-hostinger-app-nodejs)).
- [ ] Con venta en línea encendida: la compra real de bajo monto con reembolso de 8.7.

### 8.2 El mismo día y la semana siguiente

| Cuándo | Qué | Responsable |
|---|---|---|
| T+4 h y al cierre | Logs de la API, alerta de `/salud`, solicitudes del formulario en el panel | Andres |
| T+1 día | Google Search Console (si hay acceso): enviar `https://motos360.cl/sitemap.xml`, revisar "Páginas" y errores 404 | Andres o dueño |
| T+1 día | El dueño confirma que el panel nuevo le sirve para el día a día | Dueño |
| T+7 días | Revisar 404 en logs del hosting (hPanel → Estadísticas / registros de acceso) y agregar redirecciones si aparece alguna URL vieja no relevada | Andres |
| T+14 días | Con el visto bueno del dueño: borrar `public_html/api/` (el PHP ya está en 410). `motos360-privado/` y `~/respaldos-corte/` se guardan (§0, punto 8). Pasar la CSP a obligatoria ([DESPLIEGUE §5.1](DESPLIEGUE.md#51-cabeceras-de-seguridad)) | Andres |

---

## 9. Vuelta atrás (objetivo: menos de 15 minutos)

### 9.1 Criterios

Se vuelve atrás si pasa **cualquiera** de estas cosas y no se arregla en 10 minutos:

- La tienda no carga o muestra "No pudimos cargar la tienda" (la API no responde) en `motos360.cl`.
- `/salud` no responde `ok` con `db: conectada`.
- Precios o fotos equivocados en forma masiva (no un producto suelto: eso se corrige en el panel).
- Los botones de WhatsApp o el formulario de contacto no funcionan.
- `verificar-corte.mjs` falla en más de 5 páginas o fichas que no se explican.
- El dueño no puede entrar al panel nuevo y no se resuelve con `crear-admin`.

**Quién decide:** Andres, avisando al dueño. Volver atrás no necesita un "sí" nuevo: restaura lo que estaba publicado (queda dentro del "sí" del corte); igual se avisa en el chat.

### 9.2 Procedimiento

| # | Paso | Tiempo estimado |
|---|---|---|
| 1 | Decidir y avisar al dueño (WhatsApp) | 2 min |
| 2 | Entrar por SSH | 1 min |
| 3 | Restaurar la carpeta (abajo) | 1 min (≈ 50 MB, copia dentro del mismo servidor) |
| 4 | Purgar CDN/caché si está activa | 2 min |
| 5 | Comprobar (abajo) | 3 min |
| 6 | Avisar al dueño que vuelve a usar el panel PHP | 1 min |
| | **Total** | **≈ 10 min** (a confirmar con el ensayo, §9.5) |

```bash
ssh -p 65002 u126572341@br-asc-web806.main-hosting.eu
FECHA=$(cat ~/respaldos-corte/ULTIMO)                  # la del respaldo de §3
ls ~/respaldos-corte/estatico-$FECHA/index.html         # que exista antes de seguir
# Deja public_html exactamente como estaba (incluye .htaccess y api/). La / final del origen es importante.
rsync -a --delete --filter='protect .well-known/' \
  ~/respaldos-corte/estatico-$FECHA/ ~/domains/motos360.cl/public_html/
# Lo único del sitio nuevo que sobrevive, porque .well-known/ está protegida por el SSL: la ficha del servidor MCP
rm -rf ~/domains/motos360.cl/public_html/.well-known/mcp
```

Comprobar:

```bash
curl -s https://motos360.cl/ | grep -o '<title>[^<]*'                   # el título del sitio estático
curl -s https://motos360.cl/api/cambios.php | head -c 200               # vuelve a responder JSON (no 410)
curl -sI https://motos360.cl/producto/repuestos-frenos-01 | head -1      # 200
```

Sin terminal: en el Administrador de archivos de hPanel, renombrar `public_html` a `public_html-nuevo` y copiar `~/respaldos-corte/estatico-FECHA` como `public_html` (más lento, unos 10 minutos).

**La base no hace falta tocarla para volver atrás**: el sitio estático no la usa. Si lo que salió mal es la carga (un Excel equivocado), se restaura el respaldo con `restaurar-mongo.sh` ([RESPALDOS.md](RESPALDOS.md)) y se repite desde el paso que falló. Con la API encendida, la tienda muestra los datos restaurados en 30 segundos o menos. Las fotos subidas después del respaldo quedan en la base sin uso; no molestan.

### 9.3 Después de volver atrás

- **La API y Atlas quedan encendidas.** No molestan a nadie y guardan lo que pasó en la ventana (solicitudes, pedidos, avisos de Mercado Pago). Si se cortó con la venta en línea encendida, **antes** de volver atrás anotar los pedidos de **Panel → Pedidos**: después de restaurar, `motos360.cl/admin` vuelve a ser el panel PHP y el panel nuevo no queda publicado en otra dirección. Por eso se recomienda cortar con la venta en línea apagada (§0, punto 5).
- **Lo que el dueño editó en el panel nuevo durante la ventana no está en el sitio estático.** Se lista con los ítems con `editadoEn` posterior a la hora de publicación (Panel → Productos, columna de edición) y el dueño lo vuelve a cargar en el panel PHP.
- Las solicitudes del formulario de contacto quedaron en MongoDB (y en el correo de avisos si hay SMTP): se revisan y se contestan igual.
- Anotar en el registro qué falló, y no reintentar el corte el mismo día.

### 9.4 Ensayo en staging

En T-2, con `staging.motos360.cl`: publicar ahí el sitio estático (build de `chore/deploy-hostinger`, con `noindex` agregado a mano en su `.htaccess` o con la carpeta protegida por clave), respaldarlo con los comandos de §3 cambiando la carpeta, publicar la tienda nueva de staging y volver atrás con §9.2. Cronometrar desde "decidir" hasta la última comprobación.

### 9.5 Registro de ensayos

| Fecha | Ambiente | Quién | Minutos | Observaciones |
|---|---|---|---|---|
| 24-dic-2026 | Local: Apache con PHP, HTTPS y MongoDB 7, con datos reales del panel PHP y el Excel del dueño | Claude, para Andres | Restaurar los archivos: menos de 1 segundo. Restaurar la base: 2 segundos | Sitio idéntico al respaldo, archivo por archivo, salvo `.well-known/mcp/`; el panel PHP conserva sus datos y la sesión. No mide la conexión a Hostinger ni la purga de caché: eso se cronometra en staging |
| 26-dic-2026 | Local, igual que el anterior, con el sitio publicado el 26-dic (fotos del dueño), los datos en vivo del panel PHP y las páginas del 19-dic que quedaron en el servidor | Claude, para Andres | Restaurar los archivos: menos de 1 segundo. Restaurar la base: 2 segundos | Carga completa sin errores. Las 1.266 URL terminan bien después de limpiar `_paginas/`; sin limpiarla fallan 7 fichas ocultas (§2). Día D ensayado con 5 ediciones de prueba en el PHP: el precio con SKU vuelve al del Excel, y nombre, oculto y un "Por Editar" publicado se conservan. Vuelta atrás idéntica al respaldo, salvo `.well-known/mcp/`. No se probó en Hostinger ni en Atlas |
| | staging | | | |

---

## 10. Comunicación

| Cuándo | A quién | Quién | Mensaje |
|---|---|---|---|
| T-7 | Equipo de ventas | Dueño | "El día D entre 08:00 y 09:30 cambiamos la página. WhatsApp y teléfono siguen igual. Si un cliente dice que algo no carga, avisar al tiro." |
| T-1 | Dueño | Andres | Confirmar hora, congelamiento del panel PHP (07:45) y que tenga su clave del panel nuevo. |
| Día D 07:45 | Dueño | Andres | "Partimos. No edites en el panel desde ahora." |
| Día D al terminar | Dueño y ventas | Andres → dueño | "Listo. El panel ahora es motos360.cl/admin con tu correo y clave nuevos (no la clave anterior)." |
| Si se vuelve atrás | Dueño y ventas | Andres → dueño | "Volvimos a la página anterior; todo como antes, panel con la clave anterior. Reintentamos otro día." |
| T+1 | Dueño | Andres | Resumen: qué se revisó, qué queda (Search Console, borrar el PHP a los 14 días). |

A los clientes no hace falta avisarles: las direcciones, los teléfonos y WhatsApp no cambian. No se publica aviso en redes salvo que el dueño quiera anunciar la tienda nueva después.

---

## 11. Riesgos

| Riesgo | Prob. | Impacto | Mitigación |
|---|---|---|---|
| La API no arranca en producción (variable faltante, `JWT_SECRET` corto, IP no permitida en Atlas) | Media | Alto | Se publica y prueba **antes** del día D (§1); la tienda se sube solo si `/salud` responde |
| La migración pisa algo editado en el panel nuevo | Baja | Medio | M8 resuelto: lo salta y lo informa (`saltados`); respaldo de Mongo antes |
| El dueño edita en el PHP después de migrar | Media | Bajo | Congelamiento a T-15; repetir la migración antes de publicar (§4.7); después del corte, `--archivo` con la copia de `motos360-privado/` |
| Una URL vieja no relevada da 404 | Baja | Bajo | Relevamiento desde la rama (1.266 URL) y prueba automática; revisar 404 en T+7 |
| Fichas ocultas que se siguen viendo por páginas viejas en `_paginas/` | Alta si no se limpia | Alto | `deploy-hostinger.sh` limpia esa carpeta al publicar (§2); `verificar-corte.mjs` lo detecta |
| Caché de CDN o del navegador muestra el sitio anterior | Media | Bajo | HTML con `no-cache`; purgar CDN (§6) |
| Alguien con la página vieja abierta pierde el carro o un pedido de cotización | Baja | Bajo | Ventana antes de abrir; los `/assets` viejos siguen en el servidor (sin `--limpiar`) |
| El PHP queda expuesto en el mismo origen (M9) | — | Medio | 410 desde el `.htaccess` nuevo apenas se publica; borrar la carpeta a los 14 días |
| `public_html/api/` trae su propio `.htaccess` (del PHP): si LiteSpeed no aplica ahí las reglas de la raíz, `/api/*.php` seguiría respondiendo | Baja | Medio | `verificar-corte.mjs` lo revisa en el ensayo de staging; si falla, agregar `RewriteEngine On` y `RewriteRule \.php$ - [G]` a ese `.htaccess` del servidor (las fotos se siguen sirviendo desde la API) |
| La vuelta atrás tarda más de 15 min | Baja | Alto | Copia en el mismo servidor, comando único, ensayo cronometrado en staging (§9.4–9.5) |
| `--limpiar` por error en el corte | Baja | Alto | Prohibido en este plan (§2); `deploy.yml` nunca lo usa |
| Hostinger cambia la ruta de `public_html` o el servidor SSH | Baja | Medio | Confirmar por SSH el día anterior (§1) |
| Pedidos en línea durante la ventana y luego vuelta atrás | Baja | Medio | Cortar con la venta en línea apagada (§0, punto 5) |

---

## 12. Archivos de esta tarea

| Archivo | Qué es |
|---|---|
| `docs/PLAN-CORTE.md` | Este plan |
| `apps/web/public/.htaccess` (sección 4b) | Redirecciones del corte para Hostinger |
| `apps/web/nginx.conf` | Las mismas redirecciones para Docker (sin la foto del PHP, que solo existió en Hostinger: ahí 410) |
| `apps/web/scripts/prerender.mjs` | Completa la marca `# @fotos-php` del `.htaccess` con la API del build |
| `apps/web/scripts/relevar-urls-estatico.mjs` | Releva las URL públicas de `chore/deploy-hostinger` (solo lectura con `git show`) |
| `apps/web/tests/corte/urls-sitio-estatico.json` | El inventario relevado (1.266 URL, commit `c9be07a`) |
| `apps/web/tests/redirecciones-corte.mjs` | Prueba: cada URL vieja tiene destino válido; nginx coincide (en `npm test`) |
| `apps/web/scripts/verificar-corte.mjs` | Revisión del día D contra staging o producción (solo GET); las fichas ocultas tienen que dar 404. Prueba: `apps/web/tests/verificar-corte.mjs` |
| `apps/api/src/scripts/migrar-hostinger.ts`, `apps/api/src/seed/migracion.ts` | Migración del panel PHP: prueba en seco por defecto, `--confirmar`, `--completar`, `--forzar` (M8) |
| `apps/api/tests/migracion.test.ts` | Pruebas de la migración |
