# Auditoría de accesibilidad de la tienda y el panel (insumo de la tarea 6.4)

Revisión de solo lectura de `integracion` en el commit `55a0cd9` (19-dic-2026), con la meta de la tarea 6.4: WCAG 2.1 AA, Lighthouse ≥ 95 en accesibilidad y revisión con teclado. Las líneas citadas son de ese commit. No se cambió código: cada corrección va como tarea aparte (orden al final).

**Resultado:** la base es buena: `lang="es"`, títulos por página en la SPA, etiquetas en casi todos los campos, iconos `aria-hidden`, fotos de producto con `alt` y foco global visible (`:focus-visible` plateado). El rojo de marca no llega a 4,5:1 con el texto claro y es la mayor parte de las violaciones de axe. Con teclado hay problemas serios: 21 enlaces invisibles del menú reciben el foco, el menú móvil y la ventana de WhatsApp no retienen el foco, y en el checkout el foco se pierde al fallar el envío. **Tienda: 6 altos, 11 medios, 8 bajos. Panel: 1 alto, 4 medios, 2 bajos.** Lighthouse da 93 en inicio (no llega a 95) y 95-97 en el resto.

## Cómo se midió (reproducible)

Todo corrió en local contra una base propia (`motos360_agd`, borrada al terminar). Los scripts quedaron fuera del repo, en `/tmp/agd/`.

1. **API** (puerto 4103), desde `apps/api`:
   `NODE_ENV=development PORT=4103 PAGO_SIMULADO=true JWT_SECRET=<40 caracteres> CORS_ORIGINS=http://localhost:4303,http://127.0.0.1:4303 MONGODB_URI=mongodb://localhost:27017/motos360_agd SEED_ON_START=true ADMIN_EMAIL=… ADMIN_PASSWORD=… TIENDA_URL=http://localhost:4303 npx tsx src/server.ts`
   (el seed carga 162 productos y 10 motos; crea el usuario del panel). La venta en línea se encendió solo en esa base: `db.sitio.updateOne({}, {$set: {"contenido.tienda.ventaEnLinea": true}})`.
2. **Tienda**: `VITE_API_URL=http://localhost:4103 npm run build -w apps/web` (incluye el prerender de 201 páginas), servida en el puerto 4303 con un servidor estático que copia las reglas de `apps/web/nginx.conf` (`/_paginas$uri.html`, `spa.html` para `/admin|carro|checkout|pedido`).
3. **axe-core 4** inyectado con Playwright (Chromium 1243), reglas `wcag2a, wcag2aa, wcag21a, wcag21aa`, en 1280×800 y 375×812. Incluye estados: carro con 2 productos, checkout con errores del servidor (validación nativa apagada con `form.noValidate = true` y datos malos), pedido real creado con el pago simulado, contacto y mayoristas con errores, reserva de moto abierta, menú móvil abierto y 7 pantallas del panel con sesión iniciada.
4. **Lighthouse 13.9.1**, solo la categoría accesibilidad, en móvil y escritorio:
   `CHROME_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome npx lighthouse@13.9.1 <url> --only-categories=accessibility [--preset=desktop] --disable-storage-reset --chrome-flags="--headless --no-sandbox --user-data-dir=<perfil con el carro en localStorage>"`
5. **Teclado** con un script de Playwright (`Tab`, `Shift+Tab`, `Enter`, `Escape`, flechas). En cada paso registra el elemento con foco, su opacidad acumulada, si tiene `outline`, si queda en pantalla y si está dentro de un `role=dialog`. Cubre: orden de foco, menú de escritorio y móvil, filtros móviles, ventana de WhatsApp, buscador, carro, checkout, reserva, formularios, cambio de ruta en la SPA, `prefers-reduced-motion`, reflujo a 320 px y zoom al 200 % (viewport de 640×400 con `deviceScaleFactor: 2`).
6. **Código**: revisión de `apps/web/src` (alt, nombres de botones, labels, `focus:outline-none`, `aria-*`) y cálculo de contraste de los tokens de `index.css` contra sus fondos.

## Puntajes Lighthouse (accesibilidad)

| Página | Móvil | Escritorio | Auditorías que fallan |
|---|---|---|---|
| Inicio `/` | **93** | **93** | `color-contrast`, `aria-prohibited-attr` |
| Catálogo `/repuestos` | 95 | 95 | `color-contrast`, `heading-order` |
| Ficha de producto `/producto/repuestos-frenos-01` | 97 | 97 | `color-contrast` |
| Ficha de moto `/motos/motorrad-r250-azul` | 96 | 96 | `color-contrast` |
| Checkout `/checkout` (con carro) | 95 | 95 | `color-contrast`, `heading-order` |

Con X1, X14, X18 y X19 corregidos, las cinco deberían llegar a 100. Lighthouse no mide nada de lo que se probó con teclado.

## Violaciones axe por página (nodos, con la regla)

| Página | Escritorio 1280 px | Móvil 375 px |
|---|---|---|
| Inicio | 44 (color-contrast 41, aria-prohibited-attr 3) | 39 (color-contrast 36, aria-prohibited-attr 3) |
| Inicio con menú móvil abierto | — | 39 (color-contrast 36, aria-prohibited-attr 3) |
| Catálogo `/repuestos` | 37 (color-contrast) | 32 (color-contrast) |
| Subcategoría `/repuestos/frenos` | 27 (color-contrast) | 21 (color-contrast) |
| Ficha de producto | 12 (color-contrast) | 11 (color-contrast) |
| Motos `/motos` | 18 (color-contrast) | 17 (color-contrast) |
| Ficha de moto | 11 (color-contrast) | 10 (color-contrast) |
| Ficha de moto con reserva abierta | 12 (color-contrast) | 11 (color-contrast) |
| Contacto | 7 (color-contrast) | 6 (color-contrast) |
| Contacto con errores | 10 (color-contrast) | 9 (color-contrast) |
| Mayoristas | 8 (color-contrast) | 7 (color-contrast) |
| Mayoristas con errores | 8 (color-contrast) | 7 (color-contrast) |
| Nosotros | 8 (color-contrast) | 7 (color-contrast) |
| Términos / Privacidad / Cambios | 7 cada una (color-contrast) | 6 cada una (color-contrast) |
| 404 | 8 (color-contrast) | 7 (color-contrast) |
| Carro vacío | 8 (color-contrast) | 7 (color-contrast) |
| Carro con productos | 10 (color-contrast 8, link-name 2) | 9 (color-contrast 7, link-name 2) |
| Checkout | 8 (color-contrast) | 7 (color-contrast) |
| Checkout con errores del servidor | 8 (color-contrast) | 7 (color-contrast) |
| Pedido `/pedido/:numero` | 8 (color-contrast) | 7 (color-contrast) |
| Panel: login | 0 | 0 |
| Panel: productos | 2 (color-contrast) | 4 (color-contrast 2, button-name 1, link-name 1) |
| Panel: editor de producto | 1 (color-contrast) | 3 (color-contrast 1, button-name 1, link-name 1) |
| Panel: pedidos / detalle de pedido / solicitudes | 1 cada una (color-contrast) | 3 cada una (color-contrast 1, button-name 1, link-name 1) |
| Panel: categorías | 3 (color-contrast) | 5 (color-contrast 3, button-name 1, link-name 1) |
| Panel: editor del sitio | 6 (label 5, color-contrast 1) | 8 (label 5, color-contrast 1, button-name 1, link-name 1) |

Más del 90 % de los nodos `color-contrast` son el mismo par: texto `#f2f3f5` (o blanco) sobre `bg-marca` `#e8202a`. Es la barra superior, los botones primarios, los badges y "Agregar". Otro grupo grande es el pie de página en `neutral-500`.

## Contraste de los tokens (calculado)

| Primer plano → fondo | Ratio | ¿AA texto normal (4,5)? |
|---|---|---|
| `texto` #f2f3f5 → `marca` #e8202a (botones, barra superior, badges) | **4,05** | No |
| blanco #fff → `marca` #e8202a (panel) | **4,49** | No (por 0,01) |
| `texto` → `marca-claro` #ff3b30 (hover de los botones) | **3,19** | No |
| `neutral-500` #737373 → `fondo` #0b0b0e (pie de página, 11 px) | **4,15** | No |
| `neutral-500` → `superficie` #131317 (precio tachado) | **3,91** | No |
| `marca` #e8202a → `fondo` (texto rojo `hover:text-marca`) | 4,37 | No |
| `marca-claro` → `fondo` (`.text-marca`) | 5,54 | Sí |
| `suave` #a3a7b3 → `fondo` / `superficie` / `tarjeta` | 8,18 / 7,71 / 7,05 | Sí |
| `acento` #c9ced6 (anillo de foco) → `fondo` | 12,43 | Sí (≥ 3 no textual) |
| blanco → `whatsapp` #25D366 (icono del botón flotante) | 1,98 | No (≥ 3 no textual) |
| Borde `white/15` (~#2f2f33) → `superficie` | ~1,6 | No (≥ 3 no textual) |
| Borde `linea` #26262D → `fondo` (campos del panel) | ~1,4 | No (≥ 3 no textual) |
| Candidato `#d41a23` con `texto` / blanco / contra `fondo` | 4,76 / 5,29 / 3,72 | Sí / Sí / Sí (no textual) |

## Hallazgos: tienda pública

| ID | Severidad | Criterio WCAG | Archivo:línea | Hallazgo (con evidencia) | Propuesta de corrección |
|---|---|---|---|---|---|
| X1 | Alta | 1.4.3 Contraste | `index.css:11`; uso en `Button.tsx:39` (variante `primary`), `TopBars.tsx:11`, `Badge.tsx:11`, `CatalogSidebar.tsx:29`, `MotosPages.tsx:72`, `MayoristasPage.tsx:132,149,168`, `CompraPages.tsx:56,89,127,215,285`, `MotoFinder.tsx:99`, `ReservaMoto.tsx:85`, `ContactPage.tsx:350` | `#f2f3f5` sobre `#e8202a` da 4,05:1. Afecta a todas las páginas: barra superior "Envío gratis…" (11-12 px), botones "Agregar", "Ver catálogo", "Pagar con Mercado Pago", badges de 10 px y filtros activos. axe: 41 nodos en inicio, 37 en catálogo. El comentario del token ("texto blanco encima: 4.5:1") no es exacto: con blanco da 4,49 | Oscurecer `--color-marca` a `#d41a23` (4,76 con `texto` y 5,29 con blanco; el tono no cambia). Mantener `--color-marca-claro` para el texto rojo sobre fondo oscuro y corregir el comentario. Es un cambio de color de marca: conviene mostrárselo al dueño (ver `docs/DATOS-POR-CONFIRMAR.md`) |
| X2 | Alta | 2.4.3 Orden del foco, 2.4.7 Foco visible, 1.3.2 | `Navbar.tsx:98-112` | Los submenús de escritorio se ocultan solo con `opacity-0 … pointer-events-none` y siguen `visible`. Con teclado, en inicio, 21 de las primeras 45 tabulaciones caen en enlaces invisibles (de "Ver todos los repuestos" a "Otros accesorios"). El botón de familia no tiene `aria-expanded` ni `aria-controls`, y `Escape` no cierra el menú abierto con `Enter` | Ocultar con `invisible` (visibility) o no montar los hijos mientras está cerrado. Agregar `aria-expanded`/`aria-controls` al botón, cerrar con `Escape` (devolviendo el foco al botón) y al salir del grupo (`onBlur` con `relatedTarget`). Abrir también con `ArrowDown` |
| X3 | Alta | 2.4.3, 2.1.2, 4.1.2 | `Navbar.tsx:149-157, 164-170, 186-192` | Menú móvil (`role=dialog aria-modal`): al abrirlo el foco se queda en el botón hamburguesa, que está fuera del diálogo. El siguiente `Tab` va a "Ver catálogo" y al buscador, detrás del velo. No hay trampa de foco. Tras `Escape`, el foco queda en un `select` del fondo y no vuelve al botón. Los botones de submenú ("Repuestos", "Lubricantes"…) no tienen `aria-expanded` | Al abrir, mover el foco al botón "Cerrar menú" del panel. Retener el foco con un hook común (por ejemplo `ui/hooks/useDialogo.ts`: foco inicial, ciclo de `Tab`, `Escape`, devolver el foco) o poner `inert` en el resto de la página. Al cerrar, devolver el foco a la hamburguesa. Agregar `aria-expanded` a los submenús |
| X4 | Alta | 2.4.7 Foco visible | `Navbar.tsx:151` | El botón hamburguesa tiene `focus:outline-none`. La utilidad le gana a la regla global `:focus-visible` (`index.css:84`) y con teclado no muestra ningún indicador (medido: `outline-style: none`) | Quitar `focus:outline-none` para que se use el anillo global, o usar `focus-visible:outline-2 focus-visible:outline-acento` |
| X5 | Alta | 2.4.7, 1.3.1 | `CompraPages.tsx:175-176` | Las opciones de entrega del checkout son radios `sr-only` dentro de un `label`. Con foco (y al moverse con flechas), el label no cambia: el borde rojo marca la opción elegida, no la que tiene el foco. Medido: `outline: none` en el label con foco | En el label, `has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-acento` (o `peer` + `peer-focus-visible:`) |
| X6 | Alta | 3.3.1 Identificación de errores, 4.1.3, 2.4.3 | `CompraPages.tsx:119, 165-168, 184-185, 213-215`; igual en `MayoristasPage.tsx:20, 116-127` | Al fallar el envío del checkout, el foco termina en `<body>`: el botón con foco se deshabilita (`disabled={envio.enviando}`) y el navegador lo suelta. Solo se anuncia el mensaje general (`role=alert`: "Escribe tu nombre y apellido"). Los errores por campo son `<span>` de 11 px sin `aria-invalid` ni `aria-describedby` (medido: 0 y 0), y no se ve cuántos campos fallan | En `useEnvio` (`lib/solicitudes.ts`), devolver los campos con error y, al fallar, llevar el foco al primero. Marcar `aria-invalid` y dar a cada error un `id` enlazado con `aria-describedby`. No usar `disabled` en el botón que tiene el foco: `aria-disabled` + guardia en `onSubmit`. Errores a `text-xs` como mínimo |

| ID | Severidad | Criterio WCAG | Archivo:línea | Hallazgo (con evidencia) | Propuesta de corrección |
|---|---|---|---|---|---|
| X7 | Media | 2.4.1 Evitar bloques | `PageLayout.tsx:24` | No hay enlace "Saltar al contenido". En escritorio hacen falta 34 tabulaciones para llegar al buscador de inicio (13 después de X2). `<main>` no tiene `id` | Primer elemento de `PageLayout`: `<a href="#contenido" class="sr-only focus:not-sr-only …">Saltar al contenido</a>`; `<main id="contenido" tabIndex={-1}>` |
| X8 | Media | 2.2.2 Pausar, detener, ocultar (y 2.3.3, buena práctica) | `HeroSection.tsx:89-114, 126-135`; `HomeSections.tsx:328`; `index.css:56-60` | El video del hero se reproduce en bucle sin control para pausarlo: `togglePlayback`/`toggleSound` existen pero nunca se dibujan. El carrusel de marcas es infinito y solo se detiene con el mouse. Con `prefers-reduced-motion: reduce`, el video sigue (`paused=false`), `marquee-scroll` sigue corriendo y las letras y bloques de `motion` siguen entrando | Dibujar un botón "Pausar video" (`aria-pressed`) y otro para el carrusel. Pausar también con `:focus-within`. En `index.css`, `@media (prefers-reduced-motion: reduce)` que detenga `.animate-marcas`, `.animate-neon-flicker`, `.animate-pulse-glow` y `scroll-smooth`. No hacer autoplay del video con esa preferencia (usar el póster). `<MotionConfig reducedMotion="user">` en `main.tsx` |
| X9 | Media | 2.4.3, 2.1.2 | `WhatsAppSelector.tsx:38-66` | Ventana "Escríbenos por WhatsApp" (`role=dialog aria-modal`): el foco se queda en el enlace que la abrió. Desde ahí, `Tab` entra por orden del DOM, recorre el diálogo y sale a `<body>`. Tras `Escape` o "Cerrar", el foco queda en `<body>` | Usar el mismo hook de X3: foco inicial en el primer número, ciclo de `Tab`, devolver el foco al enlace de origen |
| X10 | Media | 2.4.3 Orden del foco | `CompraPages.tsx:72`; `ReservaMoto.tsx:25, 47`; `MotosPages.tsx:179`; `ContactPage.tsx:215`; `MayoristasPage.tsx:79`; `Footer.tsx:102` | El foco se pierde (`<body>`) al quitar un producto del carro, al cerrar la reserva, al enviar contacto, mayoristas o newsletter (el formulario se reemplaza por el aviso) y al abrir la reserva (el foco se queda en "Reservar" y el formulario aparece debajo) | Llevar el foco a un destino lógico: la siguiente línea o el título del carro; el primer campo al abrir la reserva y "Reservar" al cerrarla; el título del aviso de éxito (`tabIndex={-1}`) |
| X11 | Media | 4.1.3 Mensajes de estado, 1.3.1 | `CompraPages.tsx:69-72` | En el carro, sumar, restar o quitar no se anuncia: no hay región `aria-live` (medido: vacía tras +1). La cantidad es un `<span aria-label="Cantidad">`, que no admite `aria-label` sin rol y oculta el número | Región `aria-live="polite"` en el carro con "Pastillas…: 3 unidades. Subtotal $43.500". Cantidad como texto visible con su etiqueta en `sr-only` |
| X12 | Media | 4.1.2 Nombre, función, valor | `MayoristasPage.tsx:132`; `MotosPages.tsx:69-73`; `CatalogPage.tsx:95-101` | Botones que se comportan como interruptores no informan su estado: intereses de mayoristas y tipo de moto (sin `aria-pressed`, medido `null`) y "Filtros y orden" (sin `aria-expanded`) | `aria-pressed={activo}` en intereses y tipos; `aria-expanded`/`aria-controls` en "Filtros y orden" |
| X13 | Media | 2.4.3, 2.1.1 | `CatalogSidebar.tsx:34-38`; `CatalogPage.tsx:95-101` | En móvil, el panel de filtros se abre como capa fija sin `role=dialog`. El foco se queda en el botón, `Escape` no lo cierra (sigue visible) y el fondo sigue recibiendo el foco | Tratarlo como diálogo con el hook de X3 (foco al buscador, `Escape`, devolver el foco), o como región desplegable (`aria-expanded` + foco al primer control) |
| X14 | Media | 1.4.3 Contraste | `Footer.tsx:125`; `Price.tsx:27`; `CatalogSidebar.tsx:66, 90`; `ContactPage.tsx:371` | Pie de página "© 2026…", "Términos", "Privacidad", lema: `neutral-500` 11 px sobre fondo, 4,15:1 (todas las páginas). Precio tachado 3,91:1. Contadores con `opacity-70/60` sobre el filtro activo: 2,54 y 2,70. "Racing Spirit" `text-marca/60`: 2,18 | `text-suave` (8,2:1) en el pie y el precio tachado. Quitar la opacidad de los contadores. "Racing Spirit" a `text-marca-claro` o `aria-hidden` si es decorativo |
| X15 | Media | 1.4.11 Contraste no textual | `CompraPages.tsx:26`; `MayoristasPage.tsx:14`; `ReservaMoto.tsx:9`; `ContactPage.tsx:254, 268, 278, 297`; `Footer.tsx:106`; `CatalogSidebar.tsx:51, 104`; `MotoFinder.tsx:18` | El borde de los campos (`border-white/10` o `/15`) contra el fondo oscuro queda en ~1,3-1,6:1. No se distingue dónde está el campo | Borde `border-white/40` (~3,9:1) o `border-neutral-500` en todos los campos, mejor como una clase común `campo` en `index.css` |
| X16 | Media | 2.4.3, 4.1.3 | `Router.tsx:39-45` | Al navegar dentro de la SPA el título cambia bien ("Contacto \| Motos 360"), pero el foco queda en `<body>` y nada anuncia la página nueva. El siguiente `Tab` vuelve a la barra superior | En el cambio de `pathname` (junto a `ScrollToTop`), llevar el foco al `<main id="contenido">` o al `h1` (`tabIndex={-1}`). Opcional: anunciar `document.title` en una región `aria-live` |
| X17 | Media | 3.3.2 Etiquetas, 1.3.1, 2.5.3 | `Footer.tsx:101, 106`; `MotoFinder.tsx:39-41, 92` | El campo del newsletter solo tiene `placeholder` ("tu@email.cl"); el texto "Ofertas y llegadas de contenedor" no está asociado. En el buscador por moto, `aria-label` reemplaza al texto visible: "4. ¿Qué pieza buscas?" se anuncia como "Categoría de pieza" (el nombre no contiene el texto visible) | `<label htmlFor="newsletter-email">` (puede ser `sr-only`) o `aria-labelledby` al párrafo. En `MotoFinder`, quitar los `aria-label`: el `<label>` que envuelve ya da el nombre visible |
| X18 | Baja | 1.3.1, 4.1.2 | `HomeSections.tsx:393` | `aria-label="5 de 5 estrellas"` en un `div` sin rol: axe `aria-prohibited-attr` (3 nodos). Baja el Lighthouse de inicio a 93 | `role="img"` en ese `div` |
| X19 | Baja | 1.3.1 | `Footer.tsx:60, 72`; `ProductoCard.tsx:36`; `CatalogPage.tsx:141` | Los títulos del pie son `h4` justo después de un `h1`/`h2`, y las tarjetas del catálogo son `h3` sin `h2`. Lighthouse `heading-order` en catálogo y checkout | Pie: `h2` con el mismo estilo. Catálogo: `<h2 className="sr-only">Productos</h2>` antes de la grilla |
| X20 | Baja | 2.4.4, 4.1.2 | `CompraPages.tsx:63` | En el carro, la foto enlaza a la ficha con `alt=""`: enlace sin nombre (axe `link-name`, 2 nodos) | `tabIndex={-1} aria-hidden="true"` en ese enlace (el nombre ya enlaza), como en `ProductoCard` |
| X21 | Baja | 1.1.1, 4.1.2 | `MotosPages.tsx:137, 139-150` | En la galería de la moto, la foto grande tiene siempre el mismo `alt` (el nombre) para todas las fotos. Las miniaturas usan `role=tab` sin `tabpanel` ni flechas | `alt={\`${moto.nombre}, foto ${i + 1} de ${n}\`}`. Miniaturas como botones con `aria-pressed` o `aria-current`, sin `tablist` |
| X22 | Baja | 1.4.3 (estados) | `Button.tsx:39`; `CompraPages.tsx:89, 215, 285`; `MotoFinder.tsx:99`; `ReservaMoto.tsx:85`; `Footer.tsx:64, 81-88` | Al pasar el mouse, `hover:bg-marca-claro` deja el texto en 3,19:1. `hover:text-marca` sobre fondo da 4,37:1 en texto chico | Hover con `bg-marca-oscuro` o `brightness-110` sobre el nuevo rojo; texto en hover `text-texto` o `text-marca-claro` |
| X23 | Baja | 2.2.1 Tiempo ajustable | `Toast.tsx:12` | El aviso "Agregado…" se anuncia bien (`role=status`), pero se cierra solo a los 3,5 s aunque tenga el foco o el mouse encima | 6-8 s y pausar el temporizador con `:hover` o `:focus-within` |
| X24 | Baja | 3.2.5 (buena práctica G201) | `Button.tsx:62-64`; `CompraPages.tsx:211`; `TopBars.tsx:26, 30` | Los enlaces que abren otra pestaña no lo avisan (todos los `Button href`, los términos del checkout y la barra superior) | Texto `sr-only` "(abre en otra pestaña)" dentro de `Button` cuando lleva `href`, y en los enlaces del checkout |
| X25 | Baja | 1.4.11 | `HomeSections.tsx:462-466` | Botón flotante de WhatsApp: icono `text-texto` sobre `#25D366`, 1,98:1 | `text-black` (10,6:1), como el resto de los botones de WhatsApp |

## Hallazgos: panel `/admin`

El panel se está modificando en paralelo (tarea 4.3). Estas correcciones van después de que se integre, sobre el código nuevo.

| ID | Severidad | Criterio WCAG | Archivo:línea | Hallazgo (con evidencia) | Propuesta de corrección |
|---|---|---|---|---|---|
| X26 | Alta | 4.1.2, 2.4.4 | `PanelApp.tsx:125-130` | En móvil, "Ver sitio" y "Salir" quedan solo con icono (el texto es `hidden sm:inline`) y sin nombre accesible. axe `link-name` + `button-name` en todas las pantallas del panel a 375 px | Texto `sr-only` en móvil (`<span className="sr-only sm:not-sr-only">`) o `aria-label` |
| X27 | Media | 1.3.1, 3.3.2 | `SitioEditor.tsx:313-321`; `campos.tsx:18` (`Texto` dentro de `ListaEditable`) | Las filas de "Medios de pago" son `input` sin etiqueta (axe `label`, 5 nodos). Pasa igual en las filas de cualquier `ListaEditable` que use `Texto` sin `id` + `Campo` | `ListaEditable` debe pasar una etiqueta por fila (`aria-label={\`Medio de pago ${i + 1}\`}`); `Texto` debe aceptar `aria-label` |
| X28 | Media | 2.4.7, 1.4.11 | `campos.tsx:6, 56`; `LoginPanel.tsx:54, 68`; `EditorProducto.tsx:218-230`; `Ficha.tsx:104-106`; `SitioEditor.tsx:268`; `ListaProductos.tsx`, `Pedidos.tsx`, `Solicitudes.tsx` (`outline-none`) | Los campos usan `outline-none focus:border-marca`: con foco solo cambia un borde de 1 px. En reposo, el borde `linea` (~1,4:1) apenas se ve. Las subidas de foto son `input type=file` `sr-only` (ancho 1 px): con `Tab`, el foco llega a un elemento invisible y el `label` que hace de botón no cambia | Quitar `outline-none` (se usa el anillo global) o `focus-visible:ring-2 ring-acento`. Borde de campo ≥ 3:1. En el `label` de la foto, `has-[:focus-visible]:outline-2 outline-acento` |
| X29 | Media | 1.4.3 | Botones `bg-marca text-white` del panel (`ListaProductos`, `Categorias`, `Pedidos`, `EditorProducto`, `SitioEditor`) | Blanco sobre `#e8202a`, 4,49:1 (axe: 1-3 nodos por pantalla) | Se corrige solo con el token de X1. No requiere tocar el panel |
| X30 | Media | 4.1.3 | `PanelApp.tsx:135-148` | Igual que X16: al cambiar de sección el foco queda donde estaba o en `<body>`. Tras guardar o borrar, el aviso usa `role=status` (bien), pero el foco no se mueve cuando la vista cambia (por ejemplo, al borrar un producto y volver a la lista) | Foco al `h1` de cada sección en el cambio de ruta |
| X31 | Baja | 2.4.2 Titulado de páginas | `PanelApp.tsx:30` | Todas las secciones se titulan "Panel de productos \| Motos 360" (pedidos, sitio, solicitudes…) | Título por ruta: "Pedidos \| Panel", "Pedido P-…", "Sitio \| Panel" |
| X32 | Baja | 2.4.6 Encabezados y etiquetas | `campos.tsx:98-100` | En las listas editables, los botones "Subir", "Bajar" y "Quitar" no dicen de qué fila son | `aria-label={\`Subir ${nombreFila}\`}` (o "fila 3") |

## Orden recomendado de correcciones (tareas que no tocan los mismos archivos)

Las tareas 1 a 6 se pueden repartir en paralelo, salvo dos dependencias: la 3 usa el hook que crea la 2, y la 5 usa el helper de `lib/solicitudes.ts` que deja la 4. Después de cada una conviene volver a correr axe y el script de teclado.

1. **Tokens y movimiento (solo `apps/web/src/index.css`)**: X1 (`--color-marca` a `#d41a23` y corregir el comentario) y la parte CSS de X8 (`@media (prefers-reduced-motion: reduce)`). Es la que más sube Lighthouse (resuelve ~90 % de los nodos axe, incluido X29 del panel). Requiere el visto bueno del dueño por el color.
2. **Menú y diálogos (`Navbar.tsx`, nuevo `ui/hooks/useDialogo.ts`)**: X2, X3, X4. El hook (foco inicial, ciclo de `Tab`, `Escape`, devolver el foco) lo reusan las tareas 3 y 6.
3. **Estructura común (`PageLayout.tsx`, `Router.tsx`, `Footer.tsx`, `Toast.tsx`, `WhatsAppSelector.tsx`)**: X7, X16, X9, X17 (newsletter), X19 (pie), X14 (pie), X23, X10 (newsletter). Después de la 2.
4. **Compra (`CompraPages.tsx`, `lib/solicitudes.ts`)**: X5, X6, X10 (carro), X11, X20, X24 (enlaces de términos), X15 (campos del checkout) y el helper de errores accesibles en `useEnvio`.
5. **Formularios y motos (`ContactPage.tsx`, `MayoristasPage.tsx`, `ReservaMoto.tsx`, `MotosPages.tsx`)**: X6 (mayoristas), X10, X12 (intereses y tipos), X14 (Racing Spirit), X15, X21. Usa el helper de la 4.
6. **Inicio y catálogo (`HeroSection.tsx`, `HomeSections.tsx`, `MotoFinder.tsx`, `main.tsx`, `CatalogPage.tsx`, `CatalogSidebar.tsx`, `ProductoCard.tsx`, `Price.tsx`, `Button.tsx`)**: la parte JS de X8 (botones de pausa, `MotionConfig`), X18, X25, X17 (`MotoFinder`), X12 (filtros), X13 (con el hook de la 2), X14 (precio y contadores), X15 (buscador y orden), X19 (h2 del catálogo), X22, X24 (`Button`). Si se quiere repartir, se puede separar en "inicio" (los cuatro primeros archivos) y "catálogo" (los cinco últimos).
7. **Panel, después de la 4.3 (`PanelApp.tsx`, `campos.tsx`, `SitioEditor.tsx`, `EditorProducto.tsx`, `Ficha.tsx`, `LoginPanel.tsx`, listas)**: X26, X27, X28, X30, X31, X32. X29 queda resuelto con la tarea 1.

Para cerrar la 6.4: Lighthouse ≥ 95 en las cinco páginas (lo asegura la tarea 1 junto con X18 y X19), 0 violaciones axe en las páginas de la tabla y el script de teclado sin foco invisible, sin foco perdido y con diálogos que retienen y devuelven el foco.

## Lo que no se pudo medir

- **Lectores de pantalla reales** (NVDA, JAWS, VoiceOver, TalkBack). Los anuncios se dedujeron de los roles y regiones `aria-live` del DOM, no se escucharon.
- **Texto sobre el video y sobre imágenes** (hero, bento, tarjetas con degradado): axe los deja como "incompletos" porque no puede calcular el fondo. A la vista se leen bien gracias a los degradados y sombras, pero no hay ratio medido.
- **Zoom real del navegador y del sistema**: el 200 % se emuló con un viewport de 640×400 y `deviceScaleFactor: 2`. Sin scroll horizontal; cabecera de 81 px + barra de 32 px fijas. El reflujo a 320 px no da scroll horizontal en inicio, catálogo, ficha, checkout, contacto ni panel. Falta probar el zoom solo de texto y 1.4.12 (espaciado de texto).
- **Modo de alto contraste / `forced-colors`** de Windows y la entrada por voz.
- **Mercado Pago**: el pago real ocurre en su sitio (fuera del alcance). La página del pago simulado la sirve la API, solo existe en desarrollo y no tiene `lang`. No se cuenta como hallazgo.
- **Dispositivos táctiles reales**: tamaños de toque (2.5.5 es AAA) y gestos. El botón flotante de WhatsApp tapa contenido al final de algunas páginas en 375 px (2.4.11 es de WCAG 2.2, no de 2.1).
- **Flujos con datos del dueño que aún no existen**: pedidos despachados con seguimiento, estados "pagado" o "entregado" en la página del pedido y fotos subidas por el panel (los `alt` de esas fotos salen del nombre del producto).
