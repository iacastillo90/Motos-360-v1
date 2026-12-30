# Pruebas de punta a punta (e2e)

Playwright con Chromium contra la tienda y la API compiladas, juntas, y un MongoDB real.

Qué cubren (`tests/`):

- `compra.spec.ts`: compra con retiro en el local (carro, checkout, pago simulado, pedido pagado) y despacho por cotizar (el cliente pide, el dueño cotiza en el panel, el cliente paga con el enlace).
- `formularios.spec.ts`: contacto, primero con un error y luego bien.
- `panel.spec.ts`: entrar al panel, crear un producto, editarlo, ocultarlo y comprobar que sale de la tienda.
- `planilla.spec.ts`: descargar el Excel de productos, revisar una planilla con errores y aplicar solo los datos elegidos.
- `reserva.spec.ts`: reservar una moto desde su ficha y atender la reserva en el panel.
- `clave.spec.ts`: recuperar la clave del panel con el enlace que llega por correo.
- `vendedor.spec.ts`: qué ve y qué puede hacer el rol vendedor, y que pierde el acceso al desactivarlo.
- `anular.spec.ts`: anular un pedido pagado con boleta (nota de crédito, stock de vuelta) y registrar la devolución del dinero.
- `testimonio.spec.ts`: dejar un testimonio, aprobarlo para la portada, sacarlo, y los que marca el filtro.
- `asistente.spec.ts`: abrir el asistente, una pregunta frecuente y buscar un producto.
- `asistente-ia.spec.ts`: el modo con IA del asistente. El dueño guarda el token y lo enciende con Claude y con ChatGPT, el cliente recibe la respuesta marcada, y si la IA falla, inventa un precio o se acaba el presupuesto, responde el modo guiado.
- `estadisticas.spec.ts`: visitas, búsquedas, carro, WhatsApp, zonas, ventas y embudo del asistente, de la tienda al panel y a su Excel; qué no se mide (cookies rechazadas y navegadores del equipo) y qué no ve el vendedor (los montos).

Los recorridos de clientes y del local (`compra`, `formularios`, `reserva`, `clave`, `vendedor`, `anular`, `testimonio`, `asistente-ia` y `estadisticas`) corren dos veces: en escritorio (`chromium`) y en pantalla de celular (`celular`, un Pixel 7 emulado). `sinDesborde` comprueba en los nuevos que la página no se salga por el lado. El resto corre solo en escritorio.

## Correrlas en local

Requisitos: `npm ci` en la raíz, MongoDB en `localhost:27017` (por ejemplo `npm run docker:up` o el contenedor `mongo`) y el Chromium de Playwright (`npx -w @motos360/e2e playwright install chromium`, una sola vez).

```bash
npm run e2e                      # compila la API y la tienda, levanta todo y corre las pruebas (~5 min)
E2E_SIN_BUILD=1 npm run e2e      # reutiliza lo compilado en la corrida anterior
npm run e2e -- tests/panel.spec.ts --headed   # una sola prueba, viendo el navegador
npm run e2e -- --project=celular               # solo las de celular
```

Qué hace cada corrida:

1. Compila la API (`apps/api/dist`) y la tienda (en `e2e/.web-dist`, sin el prerender) y las levanta en los puertos 4610 (API) y 4611 (tienda). La API corre con `PAGO_SIMULADO=true` (una página propia reemplaza a Mercado Pago) y `SEED_ON_START=true`. `arranque.ts` confirma el stock del producto que se compra, porque el de muestra sin SKU no se vende en línea.
2. Usa una base nueva, `e2e_<marca de tiempo>`, y enciende en ella la venta en línea y el asistente (`arranque.ts`).
3. Enciende un correo de mentira (`correo.ts`, puerto 4612): recibe lo que envía la API y lo guarda en esa base. Nada sale a internet.
4. Enciende un proveedor de IA de mentira (`ia.ts`, puerto 4613). `ia-desvio.mjs` se carga dentro de la API y le manda lo que iría a Claude, ChatGPT y los demás: no se necesitan credenciales y se prueban los conectores reales. Cada prueba elige cómo se porta la IA con `iaSePorta`, y al terminar deja el modo guiado.
5. Cada sesión del navegador llega a la API con su propia IP (`tests/base.ts`), para que los límites por IP sigan encendidos sin gastarse entre pruebas.
6. Al terminar borra esa base (`cierre.ts`). Solo borra bases con ese nombre.

Variables opcionales:

| Variable | Para qué |
| --- | --- |
| `E2E_MONGODB_URL` | Otro servidor de MongoDB (por defecto `mongodb://localhost:27017`). |
| `E2E_PUERTO_API`, `E2E_PUERTO_WEB`, `E2E_PUERTO_SMTP`, `E2E_PUERTO_IA` | Otros puertos (por defecto 4610, 4611, 4612 y 4613). |
| `E2E_SIN_BUILD=1` | No compilar de nuevo. |
| `E2E_CONSERVAR_BASE=1` | No borrar la base al final, para revisarla. |
| `E2E_CHROMIUM` | Ruta a un Chromium ya instalado, si no es el de esta versión de Playwright. |

Las pruebas no están en `npm test`. En el CI corren en el job "Pruebas de punta a punta" de `.github/workflows/ci.yml`; si fallan, el reporte HTML queda como artefacto (`reporte-e2e`).
