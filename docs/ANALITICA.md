# Analítica de la tienda (tarea 7.3)

La tienda mide visitas y ventas con **Google Analytics 4** (elegido por Andres el 24-dic-2026). Está programada y **apagada**: el dueño la enciende al pegar el ID de medición en **Panel → Configuración**, sin volver a compilar ni publicar.

## Reglas

- **Sin consentimiento no pasa nada.** Mientras la persona no acepte el aviso de cookies, no se descarga el script de Google, no hay cookies de medición y no se manda ni se guarda ningún evento. Si después rechaza, la medición se detiene y se borran las cookies `_ga`.
- **Sin datos personales.** No se mandan nombre, correo, teléfono, RUT, dirección ni el texto de un mensaje. El enlace privado de un pedido se informa como `/pedido`, sin número ni token, y las búsquedas no viajan.
- **Sin publicidad.** Las señales de Google y la personalización de anuncios van apagadas.
- El panel (`/admin`) no manda eventos, y el navegador de quien entró al panel tampoco se mide en la tienda (`lib/equipo.ts`).

Por lo mismo, los números de Google son **menores que los reales**: solo cuentan a quienes aceptan. Las ventas exactas están en el panel, en Resumen. El panel tiene además su propia medición de visitas, productos y zonas: [`ESTADISTICAS.md`](ESTADISTICAS.md).

## Encenderla

1. En [analytics.google.com](https://analytics.google.com), con la cuenta de la tienda, crea una propiedad con zona horaria de Chile y moneda **CLP**, y un flujo de datos web para `https://motos360.cl`.
2. En ese flujo, **apaga la "Medición mejorada"** completa. Agrega eventos por su cuenta con la dirección completa de los enlaces, incluido el mensaje de WhatsApp. Si se olvida, la tienda detiene esos eventos antes de que salgan (abajo).
3. Copia el **ID de medición** (`G-XXXXXXXXXX`), pégalo en Panel → Configuración y guarda. No es secreto. Vale para quienes abran la tienda desde ese momento y acepten el aviso.
4. Para apagarla, deja el campo vacío y guarda.

En staging usa otra propiedad de prueba, nunca el ID de producción. Si se copia la base de producción a staging, el ID viene con ella: hay que cambiarlo o borrarlo.

La vuelta desde Mercado Pago no se informa como origen, así que las ventas no aparecen traídas por ellos.

**Prueba de aceptación, en staging:** con F12 → Red abierto, en una ventana de incógnito que no haya entrado al panel, recorre la tienda sin aceptar (no debe haber nada de `google`), acepta, compra con una tarjeta de prueba y revisa en GA4 → Tiempo real que lleguen los eventos. En las llamadas a `/g/collect` no debe aparecer `t=` del pedido ni `wa.me`. Esto todavía no se ha probado con una cuenta real.

## Si la Medición mejorada queda encendida

Cada evento de la tienda lleva la marca `origen: tienda`. Antes de cargar el script de Google, `lib/ga4.ts` (`filtrarEnvio`) revisa lo que sale por `fetch` y `sendBeacon` hacia Google: lo que no trae la marca no se envía, salvo `user_engagement` (el tiempo en la página), y las direcciones van sin el número ni el token del pedido.

Es un resguardo, no un reemplazo del paso 2: depende del formato con que Google manda los datos, que puede cambiar. Se probó con un script que imita ese formato, no con el de Google.

## Eventos

Los nombres de venta son los que GA4 reconoce para sus informes de comercio electrónico.

| Qué hizo la persona | Evento en GA4 | Datos |
|---|---|---|
| Abrió una página | `page_view` | Ruta y título |
| Vio un producto o una moto | `view_item` | Producto y precio |
| Agregó al carro | `add_to_cart` | Producto, cantidad que entró y monto |
| Abrió el checkout | `begin_checkout` | Productos y monto del carro |
| Pagó | `purchase` | Número de pedido, productos, monto sin despacho y despacho aparte |
| Eligió un número de WhatsApp | `cotizar_whatsapp` | Nada más |
| Abrió el asistente | `abrir_chat` | Nada más |

La compra se cuenta **al volver de Mercado Pago**, una vez por pedido. No se cuenta si la persona cierra la pestaña antes de volver o si el pago se confirma después.

## En el código

- `apps/web/src/lib/embudo.ts`: los eventos. Para agregar uno, va ahí y en la tabla de arriba.
- `apps/web/src/lib/analytics.ts`: decide si se puede medir. `apps/web/src/lib/ga4.ts`: Google. `apps/web/src/lib/consentimiento.ts`: la elección.
- El texto del aviso está dos veces, en `AvisoCookies.tsx` y en `index.html`. Si cambia, hay que actualizar el hash de la CSP en `.htaccess` y `nginx.conf`: `tests/cabeceras.mjs` falla y muestra el nuevo.
- La CSP permite los dominios que pide Google para Analytics sin publicidad.
- Pruebas: `apps/web/tests/demo/analitica.mjs` y `cookies.mjs`.
