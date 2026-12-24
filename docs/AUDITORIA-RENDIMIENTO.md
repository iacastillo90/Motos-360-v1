# Auditoría de rendimiento de la tienda y la API (insumo de la tarea 6.3)

Revisión de solo lectura de `integracion` en el commit `55a0cd9` (19-dic-2026). Las líneas citadas son de ese commit. No incluye vulnerabilidades de dependencias.

**Resultado:** el criterio de la 6.3 (Lighthouse móvil ≥ 90 en inicio, catálogo y ficha) hoy se cumple solo en la ficha. Inicio queda en **81** y catálogo en **87**. En los dos casos el LCP se va a ~4 s porque la red simulada (4G lenta) está ocupada con la imagen del hero, 9 o 10 fuentes y 180 kB de JS antes de terminar el elemento principal. Un experimento sobre una copia del build (sin tocar el repo) subió el inicio a **90-92** solo con el póster del hero en AVIF, precargado, y el logo achicado. El bundle inicial pesa **573,6 kB** (180,6 kB gzip). Con React 19 no puede bajar de 250 kB sin comprimir: `react-dom` solo ocupa 201 kB (ver R2). Hay 3 hallazgos altos, 9 medios y 7 bajos.

## Cómo se midió (reproducible)

Todo se hizo fuera del repo, en `/tmp/agc/`; no se tocó ningún archivo del repo salvo este documento.

1. **MongoDB 7**: no había nada escuchando en `localhost:27017`, así que se levantó un `mongod` 7.0 propio en `127.0.0.1:27117` con datos en `/tmp/agc/mongo`. La base fue `motos360_agc`.
2. **Seed y API** (desde `apps/api`, con variables por entorno, sin `.env`):
   ```sh
   export NODE_ENV=development PORT=4102 JWT_SECRET=<40 caracteres> \
     CORS_ORIGINS=http://localhost:4302,http://127.0.0.1:4302 \
     MONGODB_URI=mongodb://127.0.0.1:27117/motos360_agc LOG_LEVEL=warn
   npx tsx src/scripts/seed.ts && npm run build && node dist/server.js
   ```
   El seed cargó 162 productos, 10 motos y 3 familias.
3. **Tienda**: `VITE_API_URL=http://localhost:4102 npm run build` en `apps/web`. Corre `vite build` y luego `scripts/prerender.mjs`, que necesita la API arriba: dibujó 201 páginas + 404 en 23,5 s. El `dist/` se sirvió en el puerto 4302 con un servidor estático propio (`/tmp/agc/server.mjs`) que imita `public/.htaccess`: las reescrituras a `_paginas/<ruta>.html`, `spa.html` para `/admin`, gzip (como `mod_deflate`) y los mismos `Cache-Control`. `vite preview` no sirve las páginas prerenderizadas, por eso no se usó.
4. **Lighthouse 13.9.1** (`npx --yes lighthouse@13.9.1`, preset móvil por defecto con throttling simulado, `--only-categories=performance`, `--chrome-flags="--headless --no-sandbox"`, `CHROME_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`). Se corrieron 3 veces por página y se reporta la mediana. Los JSON quedaron en `/tmp/agc/lh/` (estado actual) y `/tmp/agc/lh-e1/` (experimentos), y las trazas con el elemento LCP real en `/tmp/agc/gather-*/`.
   - Inicio: `/`
   - Catálogo: `/repuestos` (en `Router.tsx` no hay `/catalogo`; las familias son `/repuestos`, `/lubricantes` y `/accesorios`; `/catalog` solo redirige)
   - Ficha: `/producto/accesorios-cascos-01`
5. **Bundle**: salida de `vite build`, más un segundo build con `--sourcemap --outDir /tmp/agc/dist-sm`. Los bytes de cada chunk se atribuyeron a su paquete o archivo de origen decodificando el source map (`/tmp/agc/smsize.mjs`).
6. **Imágenes**: dimensiones y peso con `sharp` sobre `apps/web/public`. Las alternativas (AVIF/WebP más chicas) se generaron en `/tmp` para estimar el ahorro.
7. **API**: `curl` para las cabeceras, `/tmp/agc/carga.mjs` (fetch en paralelo) para la latencia y el rendimiento, y `explain('executionStats')` para las consultas públicas.

Todo es local (sin TLS, con la API y Mongo en la misma máquina). En producción la API vive en otro origen (`api.motos360.cl`) y Mongo en Atlas, así que los tiempos de red reales van a ser peores que estos (ver "Lo que no se pudo medir").

## Resultados actuales (mediana de 3, Lighthouse móvil)

| Página | Puntaje (3 corridas) | **Mediana** | FCP | LCP | TBT | CLS | Speed Index | Peso total | Elemento LCP |
|---|---|---|---|---|---|---|---|---|---|
| Inicio `/` | 83 / 79 / 81 | **81** | 1,05 s | **3,90 s** | 330 ms | 0,059 | 3,02 s | 1.609 KiB | Póster del video del hero (`hero-poster.jpg`, 141 kB, 1280×720) |
| Catálogo `/repuestos` | 87 / 87 / 87 | **87** | 1,05 s | **4,02 s** | 35 ms | 0,003 | 1,65 s | 889 KiB | Foto de la primera tarjeta (`frenos-01-480.webp`, con `loading="lazy"`) |
| Ficha `/producto/accesorios-cascos-01` | 95 / 95 / 100 | **95** | 1,05 s | 2,90 s | 28 ms | 0,008 | 1,36 s | 690 KiB | Foto principal (`casco-01-1200.webp`, 35 kB) |

**Experimentos sobre una copia del build** (`/tmp/agc/dist-e1`; sirven para estimar el efecto de las correcciones, no son cambios del repo):

| Experimento | Puntaje (3) | LCP | TBT | Qué se cambió en el HTML |
|---|---|---|---|---|
| Inicio + R1 + R10 | 90 / 92 / 90 | **1,73 s** | 357 ms | Póster en AVIF de 828 px (30 kB) con `<link rel="preload" fetchpriority="high">`, `preload="none"` en el video y el logo a 208 px (10 kB) |
| Inicio sin JS (cota) | 99 / 99 / 98 | 1,73 s | 24 ms | Lo anterior y sin `<script type="module">`: muestra que el resto del costo es el JS (R2) |
| Catálogo + R6 | 98 / 91 / 90 | 3,50 s | 47 ms | Primera tarjeta sin `lazy` y con `fetchpriority="high"`, la segunda sin `lazy` y el logo a 208 px |

En el catálogo el LCP observado bajó de 543-609 ms a 140-191 ms. El LCP simulado sigue en ~3,5 s porque fuentes y JS (≈ 290 kB) compiten por el ancho de banda. Por eso el catálogo depende también de R2, R3 y R7.

## Bundle (`vite build`)

| Chunk | Bruto | gzip | Cuándo carga |
|---|---|---|---|
| `index-*.js` (entrada) | **573,6 kB** | **180,6 kB** | Todas las páginas |
| `index-*.css` | 148,4 kB | 45,9 kB | Todas las páginas (bloquea el render) |
| `AdminApp-*.js` | 125,8 kB | 39,2 kB | Solo `/admin` (perezoso, no va en la tienda) ✅ |
| `CompraPages` | 16,5 kB | 5,0 kB | `/carro`, `/checkout`, `/pedido` |
| `ContactPage` | 13,3 kB | 4,5 kB | `/contacto` |
| `MotosPages` | 12,1 kB | 4,3 kB | `/motos` |
| `MayoristasPage` | 10,7 kB | 3,6 kB | `/mayoristas`, 404 |
| `CatalogPage` | 9,4 kB | 3,3 kB | Familias |
| `ProductDetailPage` | 6,6 kB | 2,5 kB | Ficha |
| `AboutUsPage`, `LegalPages`, `arrow-left`, `trash-2` | 5,6 / 2,1 / 0,2 / 0,4 kB | — | Sus rutas |
| Fuentes | 45 `.woff2` (592 kB) + 48 `.woff` (648 kB) | — | Se bajan las del subconjunto y peso usados: 9 o 10 en el inicio (184 kB), 6 en catálogo y ficha (113 kB) |

**Qué hay dentro del chunk inicial** (573,6 kB, atribuido por source map):

| Paquete u origen | kB | Nota |
|---|---|---|
| `react-dom` + `react` + `scheduler` | 201,4 + 8,0 + 3,4 | Base de React 19, no se puede quitar |
| `motion-dom` + `framer-motion` + `motion-utils` | 89,0 + 30,6 + 1,6 = **121,2** | Solo lo usan `HeroSection.tsx`, `WhatsAppSelector.tsx` y `ContactPage.tsx` |
| `zod` | **82,1** | Entra por `@motos360/shared` (ver R3); la tienda no valida nada con zod |
| `react-router` | 38,3 | |
| `lucide-react` | 11,8 | Ya importa íconos sueltos |
| Código propio (home, navbar, footer, shared…) | ≈ 85 | `HomeSections.tsx` 18,0; `BrandLogos.tsx` 9,2; `validacion.ts` 5,5; `sitio.ts` 3,7; `pedidos.ts` 2,9… |

El panel `/admin` va aparte (`AdminApp`, que incluye `browser-image-compression` con 50 kB) y no entra en el bundle de la tienda.

## Hallazgos

| ID | Severidad | Archivo:línea | Hallazgo (con la medición que lo respalda) | Propuesta de corrección concreta | Impacto esperado |
|---|---|---|---|---|---|
| R1 | Alta | `apps/web/src/ui/components/organisms/HeroSection.tsx:126-135`, `public/video/hero-poster.jpg`, `public/video/hero.mp4` | En móvil el LCP del inicio es el **póster del video**: un JPEG de 141 kB y 1280×720, sin precarga ni `fetchpriority`. Además el video (`hero.mp4`, 1,5 MB, 1280×720 a 1,6 Mbps) empieza a bajar enseguida (Lighthouse alcanzó a traer 470 kB), en paralelo con el póster. LCP simulado: **3,90 s**. Lighthouse estima 550 KiB de ahorro en imágenes (98 kB solo en el póster). | Póster en AVIF (o WebP) de 828 px para móvil (30 kB en AVIF, 47 kB en WebP; medido) y de 1280 px para escritorio (61 kB en AVIF). Precargarlo en el `<head>` del inicio con `<link rel="preload" as="image" fetchpriority="high" imagesrcset=… imagesizes="100vw">`. En `<video>`, `preload="none"` y empezar la reproducción después de `load`, o con `requestIdleCallback`. Versión móvil del video (640×360, ~400 kB) con `<source media>`, o solo el póster cuando el usuario tiene `prefers-reduced-motion` o `Save-Data`. | Experimento: inicio de **81 → 90-92** y LCP de **3,9 → 1,7 s**. Ahorra ~1 MB de datos móviles por visita. |
| R2 | Alta | `apps/web/src/main.tsx:1-19`, `apps/web/src/ui/components/Router.tsx:5`, `vite.config.ts` | **Un solo chunk inicial de 573,6 kB (180,6 kB gzip; 149,8 kB brotli)**. Lighthouse marca 84 KiB de JS sin usar en el inicio, TBT de 330 ms, una tarea de 362 ms en `index-*.js` y 4,0 s de trabajo en el hilo principal (1,0 s ejecutando JS y 0,84 s en estilos y layout). Composición en la tabla de arriba: React 213 kB, motion 121 kB, zod 82 kB y router 38 kB. **El criterio "bundle inicial < 250 kB" no se puede cumplir sin comprimir mientras se use React 19**: `react-dom` + `react` + `react-router` ya suman ≈ 251 kB. | Aplicar R3 (−82 kB) y R4 (−121 kB, o −85 kB con `LazyMotion`). Queda ≈ 370 kB sin comprimir y ≈ 115 kB gzip. Reformular el criterio de la 6.3 como "JS inicial ≤ 130 kB gzip" (decisión del plan) o evaluar `preact/compat` aparte, porque cambia dependencias. En `vite.config.ts`, `build.rolldownOptions.output.codeSplitting` (o `manualChunks`) para separar `react-dom` y `react-router` en un chunk `vendor` que no cambie entre despliegues (mejor caché, mismo peso). | JS inicial −35 % (≈ −65 kB gzip). Menos TBT (estimado < 200 ms en el inicio). Hace falta para que el catálogo pase de 90 de forma estable. |
| R3 | Alta | `packages/shared/src/index.ts:1-4`, `apps/web/src/data/sitio.ts:6`, `apps/web/src/data/carro.ts:6` | **zod (82,1 kB) viaja en el bundle de la tienda** solo por `aplicarVariables`/`variablesDe` (de `shared/sitio.ts`) y por las constantes `MAX_LINEAS_PEDIDO` y `MAX_UNIDADES_POR_PRODUCTO` (de `shared/pedidos.ts`). Esos módulos crean esquemas `z.object()` al cargarse, así que el empaquetador no los puede descartar. También entran `validacion.ts` (5,5 kB), `sitio.ts` (3,7 kB) y `pedidos.ts` (2,9 kB). | Mover las funciones de texto y las constantes a módulos sin zod (`shared/src/textos.ts`, `shared/src/limites.ts`), que `index.ts` siga reexportando, y exponerlos como subruta (`"exports": { ".": …, "./ligero": "./src/ligero.ts" }`) con `"sideEffects": false` en `packages/shared/package.json`. La tienda importa desde `@motos360/shared/ligero` (solo valores; los `import type` pueden quedar como están). **Cambia `package.json`: va sola.** | −82 a −95 kB sin comprimir (≈ −25 kB gzip) del chunk inicial. |
| R4 | Media | `HeroSection.tsx:2,16-58,159-286`, `molecules/WhatsAppSelector.tsx:2`, `pages/ContactPage.tsx` | **motion (121 kB) está en el chunk inicial** por el hero y por el botón de WhatsApp (que va en todas las páginas, desde `PageLayout.tsx:28`). El título anima ~25 `motion.span` con `filter: blur(6px)` y resortes, lo que explica parte de los 0,84 s de estilos y layout. | Reemplazar las entradas del hero por animaciones CSS (`@keyframes` con `opacity` y `transform`, sin `blur`, y respetando `prefers-reduced-motion`). En `WhatsAppSelector` y `ContactPage`, usar `LazyMotion` + `m` con `domAnimation` cargado dinámicamente, o CSS. Si nada del chunk inicial importa `motion`, sale del bundle. | −121 kB sin comprimir (≈ −40 kB gzip). Menos trabajo de estilos en el hilo principal. |
| R5 | Media | `HeroSection.tsx:29-45, 173-212`, `apps/web/scripts/prerender.mjs:107-130` | **El HTML prerenderizado congela la animación a medias**: en `dist/index.html`, 20 letras del título tienen `style="opacity: 0; filter: blur(6px); transform: translateX(-48px)"` y el resto quedan a medio camino. El `<h1>` del inicio **no se ve sin JS** (lo que leen buscadores y agentes en la vista) y no compite como LCP: el primer candidato fue el `<p>` a 221 ms, luego el póster. Cuando React monta, el título vuelve a animarse desde 0. | Que el estado inicial visible sea el final: animar solo con CSS (R4) usando una clase que se agrega después de montar, o `initial={false}` cuando la página viene prerenderizada. En `prerender.mjs`, quitar `style="opacity…"`/`transform` de los nodos con animación de entrada o esperar a que terminen (`animationend`). | El título se ve desde el primer pintado. Evita parpadeo y doble animación. |
| R6 | Alta | `apps/web/src/ui/components/atoms/ProductImage.tsx:16-24`, `molecules/ProductoCard.tsx:30`, `pages/CatalogPage.tsx:142` | En el catálogo, **el LCP es la primera tarjeta y tiene `loading="lazy"`** (Lighthouse: "LCP resources shouldn't use loading=lazy" falla). Además no tiene `fetchpriority`. LCP simulado **4,02 s**, observado 543-609 ms con 455 ms de "element render delay". Las 20 tarjetas no tienen `width`/`height` (`unsized-images`). | Prop `prioridad` en `ProductImage` (`loading="eager"` y `fetchpriority="high"` en la primera, `eager` en las 2 a 4 siguientes). `CatalogPage`/`ProductoCard` se la pasan a las primeras de la grilla. Agregar `width`/`height` (480×480) aunque el contenedor tenga `aspect-square`. | Experimento: catálogo de **87 → 90-98** (mediana 91). LCP observado 140-191 ms. |
| R7 | Media | `apps/web/src/main.tsx:2-15`, `index.html` | **14 pesos de fuentes** (Barlow Condensed 600/700/800/900/700i/800i, Plus Jakarta 400-800, JetBrains Mono 400/500/700) generan **56 `@font-face`, que ocupan 66 kB de los 148 kB del CSS** (subconjuntos latin, latin-ext, cyrillic, vietnamese…). En el inicio se bajan **10 woff2 (184 kB)** con prioridad *VeryHigh*, justo cuando carga el póster. El único corrimiento del inicio (CLS 0,059) es por `font-display: swap` al llegar Plus Jakarta 600. | Dejar solo los pesos que de verdad se usan (revisar las clases `font-*`; probablemente Barlow 700/800/800i, Jakarta 400/600/700 y Mono 500). Importar solo el subconjunto latin (`@fontsource/<familia>/latin-700.css`), o usar las variantes *variable* de `@fontsource-variable` (cambia `package.json`). Precargar 2 woff2 críticos (título y cuerpo) y usar una fuente de respaldo con `size-adjust`/`ascent-override` para bajar el CLS. | CSS de 148 a ≈ 90 kB (−12 kB gzip), fuentes del inicio de 184 a ≈ 70 kB, CLS < 0,02. |
| R8 | Media | `index-*.css` (generado), `apps/web/src/index.css` | El **CSS bloquea el render** (148 kB, 46 kB gzip; Lighthouse estima 260-300 ms de ahorro) y tiene 23 KiB sin usar en el inicio. | Después de R7, medir de nuevo. Si sigue sobre ~30 kB gzip, extraer el CSS crítico de cada página prerenderizada (en `prerender.mjs`) e inyectarlo en línea, y cargar el resto con `media="print" onload`. | −250 ms de FCP/LCP en móvil (estimado). |
| R9 | Media | `ProductImage.tsx:18-24`, `pages/ProductDetailPage.tsx:71`, `home/HomeSections.tsx:63-68,94-98`, `public/img/bento/*` | **Ninguna imagen usa `srcset`/`sizes`** (0 apariciones en `src/`, fuera del panel). La ficha baja la variante de 1200 px (35 kB) para mostrarla a ~360 px en móvil, aunque existe la de 480. Las tarjetas *bento* del inicio usan archivos de 1200×600 (150 kB), 1200×1097 (97 kB) y 768×1024 (45-65 kB) que se muestran a 378 px de ancho; `bento-motos` a 480 px pesaría 30 kB. Las fotos subidas por el panel también tienen versión de 1200 y de 480, sin `srcset`. | `ProductImage` recibe `srcSm`/`srcLg` y dibuja `srcset="…-480.webp 480w, …-1200.webp 1200w"` con `sizes` según el uso: tarjeta `(min-width:1024px) 25vw, 50vw`; ficha `(min-width:1024px) 50vw, 100vw`. Generar variantes de 480 y 800 de las imágenes *bento* con un script que se corre una vez y deja los archivos en `public/` (sin agregar dependencias a la web). | Inicio: −400 kB en imágenes bajo el pliegue. Ficha: −20 kB en el LCP. Menos datos móviles. |
| R10 | Media | `atoms/Logo.tsx:13-21`, `config/marca.ts:8-12`, `public/brand/*` | **Logo de 447×240 (43 kB)** con prioridad *High*, mostrado a 104×56 en todas las páginas, compitiendo con el LCP. El **emblema del pie** pesa 137 kB (900×530) y se muestra a 128 px de alto (~217 px de ancho). | Versiones a 2× del tamaño mostrado: logo de 208 px (10,5 kB, medido) con `srcset` 1x/2x y `width`/`height`; emblema de 450 px (38 kB, medido). | −33 kB antes del LCP en cada página y −100 kB en el pie. |
| R11 | Baja | `apps/web/index.html:14`, `public/favicon.svg` | `favicon.svg` pesa 30 kB porque es un **PNG en base64 dentro de un SVG**, y Chrome lo pide en cada página con prioridad *High* (23 kB transferidos). El manifest trae además `icon-192.png` (35 kB). | Un SVG vectorial real (< 2 kB) o quitar la línea y dejar `favicon.ico` + PNG de 32 px. Comprimir `icon-192.png`/`icon-512.png` (185 kB) con `oxipng`/`pngquant`. | −25 kB por visita nueva. |
| R12 | Media | `apps/web/src/main.tsx:22-29`, `lib/api.ts:26-31`, `components/Arranque.tsx:10`, `data/sitio.ts:42`, `data/catalogo.ts:51` | **Cascada de datos al arrancar**: el JS espera a ejecutarse (≈ 283 ms observado sin throttling) para pedir `/v1/sitio` y `/v1/catalogo`, y `main.tsx` **no monta React hasta que llegan los dos**. Esos GET públicos llevan `X-Motos360: 1` y `credentials: 'include'`, lo que obliga a un **preflight CORS** (2 `OPTIONS` en cada traza), aunque `middlewares/origen.ts:12` no exige el encabezado en GET. En producción la API está en otro origen (`api.motos360.cl`) y no hay `preconnect`: DNS + TCP + TLS + preflight ≈ 4 RTT (≈ 600 ms en 4G) antes de que la página sea interactiva. | En `pedir()`, no mandar `X-Motos360` ni cookies en GET públicos (`credentials: 'omit'`), para que sean *simple requests* sin preflight. En el `<head>` de las páginas prerenderizadas, `<link rel="preconnect" href="<API>" crossorigin>` y `<link rel="preload" as="fetch" href="<API>/v1/sitio" crossorigin>` (lo mismo para `/v1/catalogo`). Otra opción: incrustar en el HTML los datos usados en el build y revalidarlos después. | −1 RTT por visita (preflight) y −2 a 3 RTT de conexión. Interactividad ≈ 0,5-0,8 s antes en móvil real (estimado). |
| R13 | Media | `apps/web/src/main.tsx:22` | Con página prerenderizada se usa `createRoot(raiz).render()`, que **descarta todo el HTML del build y lo vuelve a dibujar**. Eso cuesta la tarea larga de 362 ms del inicio, recarga y re-anima el hero, y obliga a que todo el código de la página esté en el chunk inicial: no se pueden cargar secciones perezosamente sin que el contenido desaparezca. El prerender además dibuja la versión de escritorio (`prerender.mjs:82-84`, `innerWidth` 1440): en móvil el buscador está dentro del hero en el HTML y React lo mueve al montar. | A mediano plazo, `hydrateRoot` con un marcado igual entre build y cliente: prerender sin estado aleatorio ni dependiente de `matchMedia`, con el buscador colocado con CSS (`lg:` en vez de `useEsEscritorio`). Después, cargar perezosamente las secciones bajo el pliegue (`HomeSections`, `BrandLogos`). Es un cambio más grande: hacerlo después de R1-R7 y medir. | −300 ms de TBT en el inicio. Habilita dividir la home (−30 kB). |
| R14 | Baja | `apps/web/scripts/prerender.mjs:374-395`, `Router.tsx:7-26` | El chunk de cada ruta (p. ej. `CatalogPage`, `ProductDetailPage`) se pide recién después del JS principal y de la API (a 276 ms en catálogo y 199 ms en la ficha, observados). | En `armarHtml`, agregar `<link rel="modulepreload">` al chunk de la ruta (leer `dist/.vite/manifest.json` con `build.manifest: true`). | −1 ida y vuelta (~150 ms en 4G) antes de la interactividad en catálogo y ficha. |
| R15 | Media | `apps/api/src/modules/catalogo/catalogo.routes.ts:17-24`, `catalogo.service.ts:60-63`, `modules/sitio/sitio.routes.ts:10`, `sitio.service.ts:10-16` | **`/v1/catalogo` no tiene caché**: cada visita hace 4 consultas (familias, productos, motos y la fecha del último cambio), serializa 87 kB de JSON (12,7 kB en brotli), calcula el ETag débil y comprime. Con `If-None-Match` responde 304, pero igual corre las 4 consultas. Medido en local: p50 9 ms y p95 17 ms en serie; con 10 en paralelo, p50 67 ms, p95 108 ms y **133 req/s**. `/v1/sitio` además valida con zod los 10 kB en cada petición (p50 3,9 ms). Con Atlas, cada visita suma al menos 1 RTT a la base. | Caché en memoria del cuerpo ya serializado, comprimido (br y gzip) y con su ETag fuerte, invalidada por cada escritura del panel (servicios de `admin/` y `guardarSitio`) más un TTL de 60 s como respaldo. Responder el 304 desde la caché, sin tocar Mongo. Mantener `Cache-Control: no-cache` para que lo que cambia el dueño se vea al tiro, o `public, max-age=30, stale-while-revalidate=300` si se acepta medio minuto de demora (decisión del dueño). | 10× o más de rendimiento en la ruta más pedida. Respuestas en < 2 ms y sin RTT a Atlas. |
| R16 | Baja | `apps/api/src/app.ts:67`, `middlewares/limites.ts:17`, `modules/fotos/fotos.routes.ts:9` | El límite general de **300 solicitudes por minuto por IP** también cuenta `GET /v1/fotos/*` y los GET públicos. Cuando el catálogo use fotos subidas por el panel, cada página de familia pide 20-24 fotos a la API; varios clientes detrás de la misma IP (CGNAT móvil, oficina o local) pueden recibir 429 y ver la tienda sin fotos. | Aplicar el límite general después de las rutas de fotos (o un límite propio, más alto, para GET públicos cacheables). Ideal: servir las fotos desde el sitio estático o una CDN. | Evita 429 falsos cuando hay mucho tráfico. |
| R17 | Baja | `apps/api/src/modules/catalogo/producto.model.ts:82-94`, `moto.model.ts:79-82`, `catalogo.service.ts:51-58` | Con 162 productos, `explain` muestra que los visibles usan `IXSCAN eliminadoEn_1` y luego **`SORT` en memoria** por `orden` (162 documentos, 8 ms). `ultimoCambio()` hace **`COLLSCAN` + `SORT`** por `updatedAt` en productos y motos. Hoy da igual; crece en forma lineal con el catálogo. | Índices `{ eliminadoEn: 1, orden: 1 }` y `{ updatedAt: -1 }` en productos y motos. Con la caché de R15 deja de importar, así que se puede postergar. **Toca modelos: va sola.** | Consultas sin ordenamiento en memoria cuando el catálogo crezca. |
| R18 | Baja | `core/application/useNeonFlicker.ts:50-73`, `HeroSection.tsx:85`, `home/HomeSections.tsx:186-191` | El "parpadeo neón" cambia estado 3 veces cada ~4 s y **vuelve a dibujar todo el hero** (25 `motion.span` + `MotoFinder`). La cuenta regresiva de ofertas vuelve a dibujar su bloque cada 1 s. | Hacer el parpadeo con una animación CSS (`@keyframes` sobre `opacity`/`box-shadow`) y sin estado de React. La cuenta regresiva está bien acotada: pausarla con `IntersectionObserver` cuando no está visible. | Menos trabajo continuo en el hilo principal (batería e INP). |
| R19 | Baja | `apps/web/src/data/catalogo.ts:51` | Cada visita baja el **catálogo completo** (87 kB sin comprimir, 13 kB br) aunque solo mire una ficha. Escala con el número de productos. | Aceptable con 162 productos. Si pasa de ~1.000, pedir solo la familia o la ficha (`/v1/productos?familia=`, `/v1/productos/:slug`), que ya existen, y dejar el catálogo completo para el buscador. | Preventivo. |

**Lo que está bien:** el panel `/admin` va en su propio chunk perezoso y no pesa en la tienda. Las páginas tienen código propio por ruta (`lazy` en `Router.tsx`). El HTML viene prerenderizado (FCP ≈ 1,05 s en las tres páginas). Los activos con hash llevan `Cache-Control: public, max-age=31536000, immutable` y el HTML `no-cache` (`.htaccess`). Hay gzip en `.htaccess` y `compression()` (brotli) en la API. Las fotos de productos ya están en WebP con versiones de 480 y 1200 px. Las fotos subidas por el panel se recodifican a WebP de 1200 y 480 y se sirven con caché inmutable. Procesar un JPEG de 10.000 px tomó 298 ms y ~130 MB de RSS gracias al *shrink-on-load*; el panel además las comprime a 2000 px si pasan de 1,5 MB. Los iconos `lucide-react` se importan sueltos. La ficha ya cumple (95). El CLS está bajo 0,1 en las tres páginas. La API usa `.lean()` en todas las lecturas públicas.

## Orden recomendado de correcciones

Las tareas de la misma ola no tocan los mismos archivos y pueden ir en paralelo. Las marcadas con ⚠️ cambian `package.json` o modelos y van **de a una**, solas en su ola.

| Ola | Tarea | Hallazgos | Archivos que toca | Notas |
|---|---|---|---|---|
| 1 | **T1. Hero sin motion** | R1, R4, R5, R18 | `ui/components/organisms/HeroSection.tsx`, `ui/components/molecules/WhatsAppSelector.tsx`, `ui/pages/ContactPage.tsx`, `core/application/useNeonFlicker.ts`, `public/video/*` (póster AVIF/WebP y video móvil) | Es la de mayor impacto en el inicio. Comprobar que nada del chunk inicial siga importando `motion`. |
| 1 | **T2. Imágenes** | R6, R9, R10, R11 | `ui/components/atoms/ProductImage.tsx`, `ui/components/atoms/Logo.tsx`, `config/marca.ts`, `ui/components/molecules/ProductoCard.tsx`, `ui/pages/ProductDetailPage.tsx`, `ui/pages/CatalogPage.tsx`, `ui/components/home/HomeSections.tsx`, `public/img/bento/*`, `public/brand/*`, `public/favicon.svg` | Las variantes se generan una vez con un script que no se agrega a `package.json`. No tocar `index.html`, que es de T3. |
| 1 | **T3. Fuentes y CSS** | R7, R8 | `src/main.tsx` (solo los `import` de fuentes), `src/index.css`, `src/styles/design-tokens.css`, `index.html` (precarga de fuentes; quitar `favicon.svg` si T2 lo reemplaza: coordinar esa línea) | Si se usan las variantes `@fontsource-variable`, cambia `package.json` y pasa a ⚠️, sola. Con los subconjuntos `latin-*.css` de los paquetes actuales no hace falta. |
| 1 | **T4. Caché de la API** | R15, R16 | `apps/api/src/modules/catalogo/catalogo.routes.ts`, `catalogo.service.ts`, `modules/sitio/sitio.routes.ts`, `sitio.service.ts`, `modules/admin/items.service.ts`, `modules/admin/familias.service.ts` (invalidar), `app.ts`, `middlewares/limites.ts`, pruebas de la API | Solo API, no choca con T1-T3. Agregar pruebas: un 304 sin consultas y la caché invalidada al guardar en el panel. **✅ Hecha en `perf/cache-indices`** (ver "Estado de T4 y T7"). |
| 2 | **T5. Arranque y prerender** | R12, R14 (y `preload` del póster de R1 en el `<head>` del inicio) | `apps/web/scripts/prerender.mjs`, `src/lib/api.ts`, `vite.config.ts` (`build.manifest: true` y el chunk `vendor` de R2) | Va después de T1 para conocer el nombre final del póster. `vite.config.ts` no lo toca nadie más. |
| 3 | ⚠️ **T6. `@motos360/shared` sin zod en la tienda** | R3 | `packages/shared/src/*`, `packages/shared/package.json`, `apps/web/src/data/sitio.ts`, `apps/web/src/data/carro.ts` | **Cambia `package.json` (y el lock): sola.** La API no cambia (sigue importando desde `@motos360/shared`). |
| 4 | ⚠️ **T7. Índices de catálogo** | R17 | `apps/api/src/modules/catalogo/producto.model.ts`, `moto.model.ts` | **Toca modelos: sola.** Se puede postergar si T4 está hecha. **✅ Hecha en `perf/cache-indices`**, junto con T4 (solo índices nuevos, sin cambiar campos). |
| 5 | **T8. Hidratación en vez de redibujar** | R13 (y luego dividir la home, R2) | `src/main.tsx`, `scripts/prerender.mjs`, `HeroSection.tsx` (`useEsEscritorio` → CSS), `ui/pages/HomePage.tsx` | Va al final porque toca archivos de T1, T3 y T5. Medir antes y después. |

Después de la ola 1 y la T5, volver a correr el protocolo de esta auditoría. Lo esperado: inicio ≥ 90 (el experimento ya dio 90-92 solo con R1 y R10), catálogo ≥ 90 estable y ficha ≥ 95. Para el criterio "bundle inicial < 250 kB" hay que decidir si se mide en gzip (hoy 180,6 kB; ≈ 115 kB tras T1 y T6) o sin comprimir (inalcanzable con React 19: ver R2).

### Estado de T4 y T7 (rama `perf/cache-indices`, 20-dic-2026)

**T4 caché (R15, R16).** `apps/api/src/modules/catalogo/cache-publica.ts` guarda en memoria `GET /v1/catalogo` y `GET /v1/sitio`: el JSON serializado, comprimido en brotli (calidad 5: ~1 ms y casi el mismo tamaño que la 9, que tarda ~9 ms) y gzip, con ETag fuerte. El 304 y el 200 repetido no consultan MongoDB (la prueba lo cuenta con `mongoose.set('debug')`). Se mantuvo `Cache-Control: no-cache` (sin decisión del dueño por `max-age`), así que lo que cambia el dueño se ve al tiro.
- **Invalidación (condición del dueño):** un solo punto, `invalidarCatalogo()`, llamado después de cada escritura de productos, motos, familias, stock, precios o sitio: panel (ítems, fichas, altas, bajas, familias), inventario (`moverStock` y `fijarStock`, por donde pasan los movimientos 4.2, la ficha, las ventas y devoluciones de pedidos al crear, vencer, anular o fallar el cobro, y el stock de la sincronización 2.5), los precios de la sincronización 2.5, el margen del inventario externo, el editor del sitio, el seed y la migración. Lista completa en `docs/PANEL.md` → "Caché del catálogo público". Una lectura que estaba en curso cuando se invalida no guarda su resultado (contador de generación).
- **El checkout no lee de la caché:** crear un pedido sigue leyendo precio, stock y costos del sitio desde MongoDB. Hay una prueba que deja la caché vieja a propósito (cambio directo en la base) y comprueba que el pedido se rechaza con el stock real y se cobra al precio real.
- **TTL de 30 s** como red de seguridad para varias instancias o cambios hechos fuera de la API (documentado en `PANEL.md` y `DESPLIEGUE.md`).
- **R16:** `GET /v1/catalogo`, `/v1/sitio` y `/v1/fotos/*` tienen su propio tope (1.200 por minuto por IP) y ya no gastan el general de 300.
- **Medición local** (misma máquina, API y Mongo locales, cliente en otro proceso con 10 en paralelo, brotli): sin caché (invalidando en cada petición) ~95 req/s, p50 99 ms; con caché ~1.300 req/s, p50 6,6 ms (en serie: p50 1,2 ms contra 12 ms). El 304 también sale de memoria. Los números absolutos dependen de la máquina; la relación (≥ 10×) es la que importa.
- Pruebas: `apps/api/tests/cache-catalogo.test.ts` (13).

**T7 índices (R17).** Se revisaron las consultas reales y se agregaron solo los índices que el `explain()` mostró necesarios (sin ellos, cada una hacía `SORT` en memoria o `COLLSCAN`):

| Colección | Índice | Consulta |
|---|---|---|
| productos, motos | `{ eliminadoEn: 1, orden: 1 }` | Catálogo vigente en su orden (`listarProductos`, `listarMotos`, búsqueda del MCP y asistente) |
| productos, motos | `{ updatedAt: -1 }` | `ultimoCambio()`: en cada fallo de caché y en cada mensaje del asistente (antes `COLLSCAN` + `SORT`) |
| pedidos | `{ estado: 1, creadoEn: -1 }` | Lista del panel filtrada por estado, lo más nuevo primero |
| pedidos | `{ 'pago.estado': 1, 'pago.pagadoEn': 1, creadoEn: 1 }` | Documentos pendientes (3.5A, dashboard 4.1) en el orden del pago |
| solicitudes | `{ estado: 1, creadaEn: -1 }`, `{ tipo: 1, creadaEn: -1 }` | Bandeja del panel filtrada por estado o por tipo |
| movimientos_inventario | `{ producto: 1, en: -1, _id: -1 }` (reemplaza a `{ producto: 1, en: -1 }`) | Historial de un producto, que ordena por `{ en: -1, _id: -1 }` |

Ya estaban bien y no se tocaron: `{ categoria, subcategoria, orden }` (familia y subcategoría), el índice de texto (búsqueda `q`), `sku` (desde la 4.11, `sku_unico`), `{ estado, venceEn }` (vencimientos), `{ ipHash, estado }` y `cliente.email` (tope de pedidos pendientes). La búsqueda por familia sin subcategoría todavía ordena en memoria; con 162 productos no vale un índice más. Prueba: `apps/api/tests/indices.test.ts` (8) corre `explain()` de cada consulta con datos de relleno y exige el índice y que no haya `SORT` ni `COLLSCAN`; sin los índices nuevos fallan 6 de las 8.

## Ensayo con el tamaño del catálogo real (24-dic-2026)

Medido en local con 2.567 productos (los 162 de muestra más 2.405 con nombres reales, y stock y precios inventados), API con `NODE_ENV=production` y celular simulado (4G lenta, CPU 4× más lenta, mediana de 3):

| Página | LCP 162 → 2.567 | Catálogo listo 162 → 2.567 |
|---|---|---|
| Inicio | 1.132 → 1.124 ms | 2.230 → 2.665 ms |
| `/repuestos` | 1.004 → 1.024 ms | 3.385 → 3.707 ms |
| Ficha | 960 → 1.000 ms | 2.567 → 2.906 ms |

CLS 0 en las tres. `/v1/catalogo` pasa a 896 kB, 77 kB con brotli. **R19 queda como está:** no hace falta partir el catálogo por familia. El build dibuja 2.627 páginas en unos 5 minutos (el despliegue tiene 25) y `dist` pesa 181 MB, con 5.906 archivos: la primera subida a Hostinger va a demorar más que hoy.

### Lighthouse con el catálogo grande

Lighthouse 13.9.1 con los 2.567 productos (los agregados, sin foto propia). Accesibilidad, buenas prácticas y SEO dan 100 en todas las páginas públicas; `/carro` y `/checkout` bajan en SEO porque llevan noindex a propósito.

| Página | Celular | Computador |
|---|---|---|
| Inicio | 90 (mediana de 3: 99, 90, 90) | 99 |
| `/repuestos` | 100 | 100 |
| `/repuestos/transmision` (193 productos) | 100 | sin medir |
| Ficha con foto | 95 (mediana de 3) | 100 |
| `/motos` | 91 → **100** (mediana de 3) | 100 → 99 |
| Ficha de moto | 95 | sin medir |
| `/contacto` | 100 | 99 |
| `/carro` y `/checkout` | 96 | sin medir |

Donde no dice mediana es una sola corrida. En `/motos` el celular bajaba una imagen de fondo de 150 kB que ahí está oculta, y la foto de la primera moto (el LCP) cargaba perezosa: corregido en #137. El LCP baja de 3,5 a 1,6 s. El inicio queda en el límite: lo que más pesa es el video del hero (341 kB), que ya parte después del póster.

El panel, con el procesador 4× más lento y a 375 px, abre la lista de productos en 1,5 s y no se desborda.

## Lo que no se pudo medir

- **Producción real**: Hostinger (LiteSpeed y su `mod_deflate`), la API en `api.motos360.cl` con TLS y otro origen, y MongoDB Atlas. Las mediciones son locales, con la API y Mongo en la misma máquina. El costo de conexión, del preflight (R12) y de los RTT a Atlas (R15) está estimado, no medido.
- **Datos de campo** (CrUX, Web Vitals de usuarios reales e INP): el sitio no está publicado con este código y no hay RUM.
- **Fotos subidas por el panel** (GridFS a través de la API): la base del seed no tiene fotos subidas, así que no se midió la latencia de `/v1/fotos/*`. Solo se revisó el código (caché inmutable, WebP de 1200 y 480).
- **Procesamiento de fotos grandes en PNG o WebP**: solo se midió un JPEG de 10.000 px (298 ms, ~130 MB). PNG y WebP no tienen *shrink-on-load* y deberían costar bastante más (ver B1 en `AUDITORIA-SEGURIDAD.md`).
- **Dispositivo real**: Lighthouse simula CPU 4× más lenta y red 4G lenta. No se probó en un teléfono de gama baja.
- **MongoDB en `localhost:27017`**: no estaba corriendo al momento de la auditoría; se usó un `mongod` 7.0 propio en el puerto 27117.
