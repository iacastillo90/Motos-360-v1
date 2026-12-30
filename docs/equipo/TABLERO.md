# Tablero: quién trabaja en qué

> **Léelo antes de empezar cualquier tarea y actualízalo en el PR de la tarea.** Si vas a tocar una zona compartida (ver `CLAUDE.md`), avisa primero con un PR chico que solo cambia este archivo y se integra apenas pasa el CI.
>
> Además de este tablero, cada tarea en curso tiene un **PR en borrador** abierto hacia `integracion` con el título `[A] …` o `[B] …`. Si hay un PR abierto que no figura aquí, igual cuenta como trabajo en curso.

> **Felipe:** el frente A tomó tareas del tuyo el 22-dic. Qué cambió y qué revisar: [`PARA-FELIPE.md`](PARA-FELIPE.md).

## En curso

| Frente | Tarea | Rama / PR | Archivos o carpetas que toca | Zona compartida tomada | Desde |
|---|---|---|---|---|---|

## Siguiente en la fila (anunciado, sin empezar)

| Frente | Tarea | Notas |
|---|---|---|
| B | B1 diagnóstico del repo | Ver `REPARTO.md`. La 2.3 la tomó el frente A el 23-dic. La 2.2, 3.1a, 3.1b y 3.1c las tomó el frente A (22-dic, decisión de Andres), y también la 4.4, la 4.6 y la 4.8. La 7.3 (analítica) la tomó el 24-dic. Al frente B le queda la 3.1d, la prueba manual de pagos, cuando exista staging |

## Hallazgos para el otro frente

Algo que viste en la zona del otro y no corregiste (una línea cada uno: qué, dónde, por qué importa).

| Para | Hallazgo | Quién lo anotó | Fecha |
|---|---|---|---|
| B | El dueño por ahora no vende por mayor (22-dic): se quitó de toda la tienda y `/mayoristas` lleva a `/contacto`. La página y el formulario quedan en el código sin usarse, y el asistente responde que solo hay venta al detalle (`packages/shared/src/asistente.ts`). Confirmar con Andres antes de partir la fase 8B | A | 22-dic |
| B | La 2.2 (Excel de productos) ya está hecha y tocó archivos compartidos y de `catalogo`. Qué cambió y qué te afecta: `REPARTO.md`, "Cambios al reparto" | A | 22-dic |

## Terminado (últimas 10)

| Frente | Tarea | PR | Fecha |
|---|---|---|---|
| A | 8.6 siete ejes de levas más y la subcategoría Válvulas y culata pasa a Ejes de Levas, con redirección (pedido del dueño) | #PRNUM | 30-dic |
| A | 8.6 cilindros, rectificadores, ejes de levas y rodilleras con foto, precio y descripción, y cuatro subcategorías nuevas (pedido del dueño) | #179 | 29-dic |
| A | Hero de verano: playa que avanza con el scroll, en lugar del video, del 21-dic al 20-mar (pedido del dueño) | #176 | 29-dic |
| A | Ajustes del inicio que pidió el dueño: letrero y ola completos en celular, «Hello Summer» de neón, franja de verano, fotos sin cuadro blanco en oscuro, botones del hero y horario único | #170 | 28-dic |
| A | `pedidos.service.ts` y la pantalla Pedidos del panel separados por archivos, sin cambiar su comportamiento (pedido por Andres). Las funciones siguen saliendo de `pedidos.service.ts` y `Pedidos.tsx` | #164 y #165 | 28-dic |
| A | El motor del asistente separado por archivos en `asistente/respuestas/`, sin cambiar su comportamiento (pedido por Andres). Las funciones siguen saliendo de `motor.ts` | #168 | 28-dic |
| A | 6.1 la prueba del tope de gasto de la IA ya no falla a ratos | #169 | 28-dic |
| A | 6.1 tercera revisión de seguridad, modo con IA del asistente: tope de gasto con mensajes simultáneos, promesas inventadas, teléfonos con +56 pegado y crisis siempre con el texto revisado (toca `modules/asistente`) | #166 | 28-dic |
| A | 7.3a el ID de Google Analytics se pega en Panel → Configuración, sin compilar (pedido por Andres; toca `packages/shared`, `PanelApp.tsx`, `deploy.yml`, `docker-compose.yml` y `.env.example`: sale `VITE_GA4_ID`) | #163 | 26-dic |
| A | 4.13 las visitas del equipo no cuentan en Estadísticas ni en Google Analytics (pedido por Andres; toca `PanelApp.tsx`) | #162 | 26-dic |
| A | 4.13 estadísticas del panel: visitas, productos, ventas, asistente y zonas calientes, con Excel (pedido por Andres; toca `packages/shared`, `pedido.model.ts`, `app.ts`, `PanelApp.tsx` y la CSP). Cambia el texto del aviso de cookies | #161 | 26-dic |
| A | 5.6 más de 100 preguntas frecuentes del asistente sin IA, con tono cercano (pedido por Andres; toca `packages/shared` y `app.ts`: límite de tamaño de la ruta del panel del asistente) | #159 | 26-dic |
| A | 9.3 modo con IA del asistente, además del guiado (toca `packages/shared`, `env.ts`, `app.ts`, `package.json` y lock de la API). Falta probarlo con un token y un Atlas reales | #158 | 26-dic |
| A | 4.12 las solicitudes se conservan 12 meses por defecto (toca `env.ts` y `.env.example`; decisión de Andres) | #157 | 26-dic |
| A | 8.7 preparación: unión de las piezas de abajo, sin conflictos con `main`, jsdom sin vulnerabilidad, dos pastillas con stock de muestra ya no se venden y `deploy-hostinger.sh` borra las páginas viejas (toca `producto.model.ts`, `package-lock.json` y `scripts/`) | #150 | 26-dic |
| A | 8.6 segundo ensayo del corte, con las fotos del dueño: 1.266 URL y Excel de cruce al día | #156 | 26-dic |
| A | 2.5b una venta hecha durante la sincronización con Bsale ya no se pierde | #155 | 26-dic |
| A | 6.5 pruebas de punta a punta de reserva, clave, vendedor, anulación y testimonio, también en tamaño celular | #154 | 26-dic |
| A | 8.6 el stock no se pierde con compras simultáneas ni si la API se cae (toca `producto.model.ts`, `pedido.model.ts` y `server.ts`; ensayo en `scripts/ensayo-stock.mjs`) | #153 | 26-dic |
| A | 2.2 crear desde el Excel las subcategorías que faltan (toca `packages/shared`) | #152 | 26-dic |
| A | 4.12 entregar y borrar los datos personales de una persona (toca `packages/shared`, `pedido.model.ts`, `app.ts` y `env.ts`) | #151 | 26-dic |
| A | Ola de verano del Hero más baja, 5 s y en bucle (pedido por Andres) | #148 | 26-dic |
| A | 8.6 fotos del dueño cruzadas con su Excel por SKU: 100 productos nuevos en el catálogo inicial, 19 ocultos "Por Editar", y subcategorías Filtros y Transmisión (pedido por Andres; toca `seed` y `migrar-hostinger`) | #143 | 26-dic |
| A | Ola de verano "Hello Summer !!" sobre el video del Hero, del 21-dic al 20-mar (pedido del dueño) | #146 | 26-dic |
| A | Logo de Castrol en el carrusel de marcas (pedido por Andres) | #144 | 25-dic |
| A | 8.6 escribir en la ficha el mismo número que traía el stock de muestra también lo confirma; el campo parte vacío | #141 | 24-dic |
| A | 6.5 las pruebas de compra de punta a punta usan un producto con stock confirmado, por el cambio del #139 (`e2e/arranque.ts`) | #140 | 24-dic |
| A | 8.6 "Consultar disponibilidad" en los productos con stock de muestra y sin SKU (toca `packages/shared` y `producto.model.ts`: campo `stockDeMuestra`; decisión de Andres) | #139 | 24-dic |
| A | 8.6 el build de la tienda podía guardar una página con el contenido de otra en una máquina lenta (`apps/web/scripts/prerender.mjs`) | #138 | 24-dic |
| A | 8.6 ensayo completo del corte en local: el verificador entiende las fichas ocultas, subcategorías vacías fuera del menú y del sitemap, menú largo con desplazamiento, y plan con la carga paso a paso | #135 | 24-dic |
| A (era B) | 7.3 Google Analytics 4 con consentimiento y eventos de compra, apagada hasta tener la cuenta (toca la CSP, `.env.example`, `docker-compose.yml` y `deploy.yml`; ver `PARA-FELIPE.md`) | #136 | 24-dic |
| A | 6.1 segunda revisión de seguridad: el stock de despachos por cotizar ya no vuelve a la venta al sincronizar, y el panel no pisa un pago que entra a la vez (toca `modules/pedidos` y `modules/inventario-externo`) | #133 | 24-dic |
| A | 8.6 el catálogo inicial parte con los precios, nombres y ocultos que el dueño puso en el sitio publicado (pedido por Andres) | #132 | 24-dic |
| A | 4.11 SKU en todo el panel y en los pedidos, sin repetidos (toca `producto.model.ts`: índice único `sku_unico`; ver `PARA-FELIPE.md`) | #131 | 24-dic |
| A | 6.3 Lighthouse con 2.567 productos y `/motos` más liviana en el celular | #137 | 24-dic |
| A | 8.6 productos y motos creados en el panel abren desde su enlace directo sin volver a publicar, y foto del producto en la vista previa de WhatsApp (toca `apps/web/public/_paginas/.htaccess` y `scripts/prerender.mjs` de la tienda) | #134 | 24-dic |
| A | 8.6 migración de las ediciones del panel PHP: convive con el Excel de productos y muestra antes y después | #126 | 23-dic |
| A (era B) | 4.7 limpiar las fotos sin uso desde el panel, solo dueño (toca `packages/shared` y `apps/api/src/app.ts`) | #128 | 23-dic |
| A | Correcciones de la revisión completa de la tienda y el panel antes de staging: vuelta de Mercado Pago sin pagar, buscadores, carro, listas del panel y asistente (pedido por Andres) | #129 | 23-dic |
| A (era B) | 2.3 compatibilidad por moto: cilindrada, carga en grupo y por Excel, y filtro en el catálogo (toca `packages/shared` y `producto.model.ts`; ver `PARA-FELIPE.md`) | #127 | 23-dic |
| A | 8.3 respaldo diario con GitHub Actions a Google Drive, cifrado (sin secretos configurados todavía no respalda) | #116 | 23-dic |
| A | 6.6 Sentry en la API, solo producción y staging, sin datos personales | #115 | 23-dic |
| A | 2.5b y 3.5B proveedor Bsale con una sola conexión a la API v1, probado sin token real (pedido por Andres) | #113 y #118 | 23-dic |
| A | 6.6 y 8.3: Sentry y respaldos con GitHub Actions hacia Google Drive de la cuenta original, decididos por Andres (solo documentación) | #109 y #112 | 23-dic |
| A | 2.2 familia, subcategoría y visible desde el Excel (toca `packages/shared/src/planilla.ts`, sin cambiar modelos) | #117 | 23-dic |
| A | 2.2 crear productos desde el Excel del dueño, ocultos y sin familia (toca `packages/shared/src/planilla.ts`, sin cambiar modelos) | #114 | 23-dic |
| A | 2.2 leer el Excel del dueño sin cambiarlo (toca un título en `packages/shared/src/planilla.ts`) | #107 | 23-dic |
| A | 4.10 testimonios de clientes con filtro y aprobación en el panel (pedido por Andres) | #108 | 23-dic |
| A | Sin envío gratis, cuotas, plazo de despacho ni Webpay en la semilla del sitio hasta que el dueño confirme (pedido de Andres; mismo cambio que #110 en el sitio publicado) | #111 | 23-dic |
| A | Fotos de "Explora por familia" en modo oscuro: recorte nuevo desde las fotos del catálogo, sin filtro (pedido del dueño) | #123 | 23-dic |
| A | Sin teléfono fijo (opcional en `packages/shared`) y carrusel de marcas con logos a color (pedido por Andres) | #119 | 23-dic |
| A (era B) | 4.8 archivar y borrar solicitudes, 4.4 clientes con descarga a Excel y 4.6 crear y borrar familias | #104, #105 y #106 | 22-dic |
| A | Menú legible en navegadores antiguos: colores de respaldo que siguen el modo claro u oscuro (lo vio el dueño) | #121 | 23-dic |
| A | 3.1e buscar pagos de Mercado Pago que se quedaron sin aviso | #102 | 23-dic |
| A (era B) | 3.1a matriz, 3.1b pruebas y 3.1c reembolsos y contracargos de Mercado Pago | #97, #99, #100 y #101 | 22-dic |
| A | 2.2 descargar y subir productos con Excel (era de B; Andres la tomó el 22-dic) | #98 | 22-dic |
| A | 8.6 plan de corte (preparado, sin ejecutar) | este PR | 22-dic |
| A | 6.1 hallazgos bajos de la API | #95 | 22-dic |
| A | 2.5b Bsale en el plan (futura) | #81 | 22-dic |
| A | Tienda y asistente sin venta por mayor (decisión de Andres) | #94 | 22-dic |
| A | Inicio y menú sin venta por mayor, testimonios antes de "Por qué Motos 360" (pedido del dueño) | #91 | 22-dic |
| A | Footer con imagen de moto, igual en claro y oscuro (pedido por Andres) | #85 | 22-dic |
| A | Modo claro y oscuro de la tienda, claro por defecto (pedido por Andres) | #83 | 22-dic |
| A | Hero sin buscador por moto, párrafo ni botones (pedido del dueño) | directo a `integracion`, pedido por Andres | 22-dic |
| A | 8.5 C despliegue con aprobación (preparado, sin ejecutar) | #79 | 21-dic |
