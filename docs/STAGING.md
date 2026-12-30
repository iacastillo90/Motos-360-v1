# Staging: un Motos 360 de pruebas en staging.motos360.cl

Tarea 8.1 de [PLAN.md](PLAN.md). Staging es una copia completa de la tienda y la API, con **su propia base**, **Mercado Pago de prueba** y **sin indexar en buscadores**, para que el dueño revise los cambios antes de que lleguen a motos360.cl.

| Pieza | Producción | Staging |
|---|---|---|
| Tienda y panel `/admin` | `motos360.cl` | `staging.motos360.cl` |
| API | `api.motos360.cl` | `api-staging.motos360.cl` |
| Base de datos | Atlas, base `motos360` | Otra base, `motos360_staging` (idealmente en otro proyecto de Atlas) |
| Mercado Pago | Credenciales de producción (`APP_USR-…`) | Credenciales de **prueba** (`TEST-…`) y comprador de prueba |
| Correo | Buzón de avisos real | Apagado o un buzón de pruebas |
| Buscadores | Se indexa | `noindex` en todo |

Esta guía deja todo listo para crear el ambiente, pero **no crea nada por sí sola**. Los pasos marcados con **[Dueño]** necesitan su acceso (hPanel, Atlas o Mercado Pago) o su decisión; los marcados con **[Equipo]** los puede hacer el equipo con acceso al repositorio.

Lo que hay en el repositorio:

- `VITE_AMBIENTE=staging` al compilar la tienda: todas las páginas llevan `<meta name="robots" content="noindex, nofollow">` (en el HTML dibujado y en la app, aunque el buscador ejecute JavaScript), `robots.txt` bloquea todo, no se publica `sitemap.xml` y el `.htaccess` agrega `X-Robots-Tag: noindex, nofollow` a cada archivo (también fotos, `.md` y `llms.txt`). Lo hacen `apps/web/scripts/prerender.mjs` y `apps/web/src/ui/hooks/usePageMeta.ts`.
- `AMBIENTE=staging` en la API: cada respuesta lleva `X-Robots-Tag: noindex, nofollow` y su `/robots.txt` bloquea todo, incluido el MCP (`apps/api/src/middlewares/staging.ts`).
- `apps/api/.env.staging.example` y `apps/web/.env.staging.example`: las variables de cada parte, sin valores reales.
- `scripts/build-staging.sh`: compila la tienda de staging en tu computador y revisa el `noindex`. **No sube nada.**
- `scripts/deploy-hostinger.sh` no deja subir un build de staging a producción (ni uno de producción a staging).

En producción no se define ninguna de las dos variables y nada de lo anterior aparece (lo comprueba `apps/web/tests/prerender.mjs` y `apps/api/tests/staging.test.ts`).

---

## 1. Decisiones antes de empezar **[Dueño]**

1. **¿Staging en la misma cuenta de Hostinger?** Hace falta un sitio más (`staging.motos360.cl`) y una segunda app Node.js (`api-staging.motos360.cl`). Revisar que el plan lo permita; si no, la API de staging puede ir en otro servicio (ver tarea 8.2), cambiando solo `VITE_API_URL` y `API_PUBLIC_URL`.
2. **¿Base en otro proyecto de Atlas o en el mismo cluster?** Recomendado: otro proyecto (`motos360-staging`) con su propio cluster M0 gratis. Así un error en staging nunca toca la base de producción. Mínimo aceptable: otra base (`motos360_staging`) en el mismo cluster, con un usuario que **solo** puede leer y escribir esa base.
3. **¿Una aplicación de Mercado Pago aparte para staging?** Recomendado: sí (`Motos 360 staging`), para que la URL de avisos y la clave secreta de staging no se mezclen con las de producción.
4. **¿Correos en staging?** Recomendado al partir: apagados (las solicitudes y pedidos igual quedan en el panel de staging). Si se quieren probar los correos: un buzón de pruebas (por ejemplo `pruebas@motos360.cl`) y `AVISO_SOLICITUDES_A` solo con correos del equipo.
5. **¿Con clave de acceso?** Opcional: proteger `staging.motos360.cl` con usuario y clave (hPanel → Avanzado → *Password Protect Directories*). Es la única forma de que nadie de afuera lo vea; el `noindex` solo evita que aparezca en buscadores. Si se activa, hay que pasarle la clave al dueño para la revisión. La API no se protege (Mercado Pago tiene que poder avisarle).

## 2. Crear los subdominios **[Dueño]** (hPanel)

1. **Tienda:** Websites → *Add website* → `staging.motos360.cl` como **sitio aparte**, con su propia carpeta (por ejemplo `/home/u126572341/domains/staging.motos360.cl/public_html`).
   - No lo crees como carpeta dentro de `motos360.cl/public_html`: el `.htaccess` de producción se aplicaría también a staging y `deploy-hostinger.sh --limpiar` de producción podría borrarlo.
   - La ruta de la carpeta tiene que contener la palabra `staging`: así la reconoce `deploy-hostinger.sh`.
2. **API:** Websites → *Add website* → *Node.js app* → `api-staging.motos360.cl`, Node 22, con el mismo zip de la API que producción (paso 3).
3. Activa el **SSL** gratuito en los dos (Security → SSL). Sin HTTPS no funcionan la cookie del panel ni Mercado Pago.

## 3. Base de datos de staging **[Dueño]** (Atlas)

1. Crea el proyecto y el cluster según la decisión del paso 1.2 (AWS, São Paulo, como en [DESPLIEGUE.md](DESPLIEGUE.md) §1).
2. *Database Access* → usuario `motos360-staging` con rol **readWrite solo sobre `motos360_staging`** (*Specific privileges*). Clave larga generada por Atlas, distinta de la de producción.
3. *Network Access*: la IP de la app Node.js de staging y, mientras cargas datos (paso 6), la tuya.
4. La cadena queda así (el nombre de la base **tiene** que terminar en `_staging`):
   `mongodb+srv://motos360-staging:CLAVE@CLUSTER.xxxxx.mongodb.net/motos360_staging?retryWrites=true&w=majority`

## 4. Mercado Pago de prueba **[Dueño]**

1. [Mercado Pago Developers](https://www.mercadopago.cl/developers) → *Tus integraciones* → la aplicación de staging (paso 1.3) → **Credenciales de prueba** → *Access Token* `TEST-…`. Ese va en `MP_ACCESS_TOKEN` de staging. **Nunca** un `APP_USR-…` en staging.
2. *Webhooks* → **modo de prueba** → URL `https://api-staging.motos360.cl/v1/pagos/mercadopago/aviso`, eventos **Pagos** y **Contracargos**. Copia la clave secreta a `MP_WEBHOOK_SECRET` (con `NODE_ENV=production` es obligatoria: sin ella la API no arranca).
3. *Cuentas de prueba* → crea un **vendedor** y un **comprador** de prueba. Con credenciales de prueba, Checkout Pro solo acepta pagar con el comprador de prueba y las tarjetas de prueba que publica Mercado Pago Developers (el nombre del titular decide el resultado: `APRO` aprobado, `OTHE` rechazado, etc.). Guarda usuario y clave del comprador en el gestor de claves del equipo, no en el repo.

## 5. La API de staging **[Equipo]** con acceso a hPanel **[Dueño]**

1. En tu computador: `./scripts/empaquetar-api.sh` → `motos360-api.zip` (el mismo código que producción).
2. Súbelo a la app Node.js de `api-staging.motos360.cl` (igual que [DESPLIEGUE.md](DESPLIEGUE.md) §3.1).
3. Carga las variables de [`apps/api/.env.staging.example`](../apps/api/.env.staging.example) en hPanel → la app → *Environment variables*. Lo importante:
   - `NODE_ENV=production` y `AMBIENTE=staging`.
   - `MONGODB_URI` de la base de staging (paso 3). Nunca la de producción.
   - `JWT_SECRET` nuevo (`openssl rand -hex 32`), distinto del de producción.
   - `IP_HASH_SECRET` nuevo (`openssl rand -hex 32`), distinto del de producción (sin él, con `NODE_ENV=production` la API no arranca).
   - `CORS_ORIGINS=https://staging.motos360.cl`, `TIENDA_URL=https://staging.motos360.cl`, `API_PUBLIC_URL=https://api-staging.motos360.cl`.
   - `MP_ACCESS_TOKEN` (`TEST-…`) y `MP_WEBHOOK_SECRET` del paso 4. `PAGO_SIMULADO=false`.
   - `SMTP_HOST` vacío (o el buzón de pruebas del paso 1.4).
   - `INVENTARIO_PROVEEDOR=ninguno`.
4. Revisa:

   ```bash
   curl https://api-staging.motos360.cl/salud                       # {"ok":true,"db":"conectada",...}
   curl -sI https://api-staging.motos360.cl/salud | grep -i x-robots  # X-Robots-Tag: noindex, nofollow
   curl https://api-staging.motos360.cl/robots.txt                  # Disallow: /
   ```

## 6. Cargar datos de prueba sin tocar producción **[Equipo]**

Todo se hace desde tu computador contra la base de staging. Antes de cada comando, comprueba a qué base apuntas.

1. Copia `apps/api/.env.staging.example` como `apps/api/.env.staging` (git lo ignora) y pon solo `MONGODB_URI` con la cadena de staging.
2. Carga la variable **en esa terminal** y confirma que es staging (si no termina en `_staging`, se detiene):

   ```bash
   set -a; . apps/api/.env.staging; set +a
   case "${MONGODB_URI%%\?*}" in */motos360_staging) echo "OK: base de staging" ;; *) echo "NO es la base de staging"; unset MONGODB_URI ;; esac
   ```

   Los scripts leen también el `.env` de la raíz, pero una variable ya cargada en la terminal tiene prioridad sobre ese archivo.
3. Catálogo de ejemplo y usuario del panel:

   ```bash
   npm run seed -w @motos360/api
   npm run crear-admin -w @motos360/api -- pruebas@motos360.cl   # pide la clave sin mostrarla
   ```

   (Si `SEED_ON_START=true`, la API de staging ya carga el catálogo de ejemplo al arrancar con la base vacía.)
4. Opcional, para que staging se parezca a la tienda de hoy: traer lo que el dueño editó en el panel PHP. Solo **lee** la lista pública de motos360.cl y escribe en la base cargada en el paso 2:

   ```bash
   npm run migrar-hostinger -w @motos360/api                # muestra qué haría (prueba en seco)
   npm run migrar-hostinger -w @motos360/api -- --confirmar # escribe en la base de staging
   ```

5. **No** copies la base de producción a staging con `mongodump`/`mongorestore`: trae pedidos, solicitudes y usuarios con datos personales de clientes. Si algún día hace falta, se decide con el dueño y se anonimiza antes.
6. Cierra la terminal (o `unset MONGODB_URI`) al terminar y quita tu IP de *Network Access* de Atlas.

Los datos reales del catálogo (tarea 2.4) se cargan en esta misma base cuando el dueño los entregue.

## 7. Compilar y subir la tienda de staging

1. **[Equipo]** Copia `apps/web/.env.staging.example` como `apps/web/.env.staging` (git lo ignora). Compila **en tu computador**, con la API de staging del paso 5 respondiendo:

   ```bash
   ./scripts/build-staging.sh
   # o, si la API de staging aún no tiene datos o se llega por otra dirección:
   PRERENDER_API_URL=http://localhost:4000 ./scripts/build-staging.sh
   ```

   El script revisa tipos, compila con `VITE_AMBIENTE=staging`, dibuja las páginas y comprueba el resultado: `noindex` en todas las páginas, `robots.txt` que bloquea todo, sin `sitemap.xml`, `X-Robots-Tag` en el `.htaccess` y la dirección de la API de staging. Si algo falla, se detiene. **No sube nada.** Se niega a compilar contra `https://api.motos360.cl`.
2. **[Dueño: "sí" explícito para subir]** Sube `apps/web/dist/` a la carpeta del sitio de staging (paso 2.1), por ejemplo:

   ```bash
   HOSTINGER_PATH=/home/u126572341/domains/staging.motos360.cl/public_html ./scripts/deploy-hostinger.sh --sin-build --prueba  # muestra qué subiría
   HOSTINGER_PATH=/home/u126572341/domains/staging.motos360.cl/public_html ./scripts/deploy-hostinger.sh --sin-build
   ```

   `deploy-hostinger.sh` reconoce el destino de staging por la palabra `staging` en la ruta y se niega a subir un build de staging a producción (o al revés). Sin terminal: comprime el contenido de `apps/web/dist/` (incluidos `.htaccess`, `.well-known/` y `_paginas/`) y súbelo a esa carpeta con el Administrador de archivos.
3. **Después de compilar staging, el `dist/` local queda en modo staging.** Para publicar producción vuelve a compilar sin `VITE_AMBIENTE` (`deploy-hostinger.sh` sin `--sin-build` ya lo hace).

## 8. Comprobar que staging no se indexa

```bash
curl -s https://staging.motos360.cl/robots.txt                 # User-agent: * / Disallow: /
curl -sI https://staging.motos360.cl/ | grep -i x-robots          # X-Robots-Tag: noindex, nofollow
curl -s https://staging.motos360.cl/ | grep -o '<meta name="robots"[^>]*>'           # noindex, nofollow
curl -s https://staging.motos360.cl/repuestos | grep -o '<meta name="robots"[^>]*>'  # noindex, nofollow
curl -sI https://staging.motos360.cl/sitemap.xml | head -1       # 404
curl -sI https://api-staging.motos360.cl/salud | grep -i x-robots # X-Robots-Tag: noindex, nofollow
```

Y en el navegador: abre una ficha de producto, inspecciona el `<head>` y confirma que dice `noindex, nofollow` también después de navegar dentro del sitio.

Para comprobar lo contrario en producción (que nada de esto se coló): `curl -s https://motos360.cl/robots.txt` declara el `Sitemap:` y no tiene `Disallow: /` solo, y `curl -sI https://motos360.cl/ | grep -i x-robots` no muestra nada.

No agregues staging a Google Search Console. Si alguna vez aparece en Google, *Search Console → Retirada de URLs* con el dominio `staging.motos360.cl` lo saca en horas.

## 9. Lista antes de mostrarle staging al dueño **[Equipo]**

- [ ] `https://staging.motos360.cl` carga el catálogo y en la parte de arriba el navegador muestra el candado (SSL).
- [ ] Las comprobaciones del paso 8 dan lo esperado (tienda y API).
- [ ] `https://api-staging.motos360.cl/salud` dice `db: conectada`, y la base es `motos360_staging` (Atlas → *Browse Collections*), no la de producción.
- [ ] La tienda de staging llama a `api-staging` y no a `api.motos360.cl` (pestaña *Red* del navegador).
- [ ] `https://staging.motos360.cl/admin`: entra con el usuario del paso 6, guarda un cambio y se ve en la tienda de staging **y no en motos360.cl**.
- [ ] Panel → Sitio → **Venta en línea** encendida en staging (solo en staging).
- [ ] Compra de prueba: agrega un producto al carro, paga con el **comprador de prueba** y la tarjeta `APRO`, vuelve a la tienda y el pedido aparece en Panel → Pedidos como **pagado** (eso confirma que el aviso de Mercado Pago llegó a `api-staging`). Repite con `OTHE` y revisa que el pedido no quede como pagado.
- [ ] El formulario de contacto entrega su número (K-…) y aparece en Panel → Solicitudes de staging. Si hay SMTP de pruebas, el aviso llega solo al buzón de pruebas.
- [ ] Desde `https://motos360.cl` (u otro sitio) no se puede usar la API de staging (CORS).
- [ ] Ninguna credencial de producción en hPanel de staging: `MP_ACCESS_TOKEN` empieza con `TEST-`, `MONGODB_URI` termina en `/motos360_staging`, `JWT_SECRET` distinto.
- [ ] Si se decidió clave de acceso (paso 1.5), está activa y se le pasó al dueño por un canal seguro.
- [ ] Se le dice al dueño qué revisar, que los pedidos y pagos de staging no son reales y que lo que cambie en el panel de staging no pasa a producción.

## Resumen de lo que necesita el dueño

| Qué | Dónde | Paso |
|---|---|---|
| Decidir hosting de staging, base aparte, app de MP aparte, correos y clave de acceso | — | 1 |
| Crear `staging.motos360.cl` (sitio aparte) y `api-staging.motos360.cl` (Node.js), con SSL | hPanel | 2 |
| Crear la base de staging y su usuario, y permitir las IPs | Atlas | 3 |
| Credenciales de prueba, webhook de prueba y comprador de prueba | Mercado Pago Developers | 4 |
| Cargar las variables de la API de staging (o darle acceso al equipo) | hPanel | 5 |
| Decir "sí" a cada subida a staging | Chat | 7.2 |
| Revisar staging y dar el visto bueno (aceptación de la 8.1) | `staging.motos360.cl` | 9 |
