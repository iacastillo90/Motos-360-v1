# Pruebas de punta a punta (e2e)

Playwright con Chromium contra la tienda y la API compiladas, juntas, y un MongoDB real.

Qué cubren (`tests/`):

- `compra.spec.ts`: compra con retiro en el local (carro, checkout, pago simulado, pedido pagado) y despacho por cotizar (el cliente pide, el dueño cotiza en el panel, el cliente paga con el enlace).
- `formularios.spec.ts`: contacto, primero con un error y luego bien.
- `panel.spec.ts`: entrar al panel, crear un producto, editarlo, ocultarlo y comprobar que sale de la tienda.
- `planilla.spec.ts`: descargar el Excel de productos, revisar una planilla con errores y aplicar solo los datos elegidos.
- `asistente.spec.ts`: abrir el asistente, una pregunta frecuente y buscar un producto.

## Correrlas en local

Requisitos: `npm ci` en la raíz, MongoDB en `localhost:27017` (por ejemplo `npm run docker:up` o el contenedor `mongo`) y el Chromium de Playwright (`npx -w @motos360/e2e playwright install chromium`, una sola vez).

```bash
npm run e2e                      # compila la API y la tienda, levanta todo y corre las pruebas (~35 s)
E2E_SIN_BUILD=1 npm run e2e      # reutiliza lo compilado en la corrida anterior
npm run e2e -- tests/panel.spec.ts --headed   # una sola prueba, viendo el navegador
```

Qué hace cada corrida:

1. Compila la API (`apps/api/dist`) y la tienda (en `e2e/.web-dist`, sin el prerender) y las levanta en los puertos 4610 (API) y 4611 (tienda). La API corre con `PAGO_SIMULADO=true` (una página propia reemplaza a Mercado Pago) y `SEED_ON_START=true`. `arranque.ts` confirma el stock del producto que se compra, porque el de muestra sin SKU no se vende en línea.
2. Usa una base nueva, `e2e_<marca de tiempo>`, y enciende en ella la venta en línea y el asistente (`arranque.ts`).
3. Al terminar borra esa base (`cierre.ts`). Solo borra bases con ese nombre.

Variables opcionales:

| Variable | Para qué |
| --- | --- |
| `E2E_MONGODB_URL` | Otro servidor de MongoDB (por defecto `mongodb://localhost:27017`). |
| `E2E_PUERTO_API`, `E2E_PUERTO_WEB` | Otros puertos (por defecto 4610 y 4611). |
| `E2E_SIN_BUILD=1` | No compilar de nuevo. |
| `E2E_CONSERVAR_BASE=1` | No borrar la base al final, para revisarla. |
| `E2E_CHROMIUM` | Ruta a un Chromium ya instalado, si no es el de esta versión de Playwright. |

Las pruebas no están en `npm test`. En el CI corren en el job "Pruebas de punta a punta" de `.github/workflows/ci.yml`; si fallan, el reporte HTML queda como artefacto (`reporte-e2e`).
