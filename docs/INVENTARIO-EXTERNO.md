# Sincronización con el sistema de inventario del local (tarea 2.5)

El sistema de inventario del local es la **fuente de precio, stock y SKU**. La tienda guarda precio y stock en **su propia MongoDB** (la tienda siempre lee de nuestra base y el CRUD del panel se mantiene) y los actualiza desde el sistema cada N minutos, emparejando por SKU.

**Regla de conflicto (20-dic-2026):** gana el sistema del local, salvo los productos marcados como **"manual"** en su ficha del panel: la sincronización no toca su precio ni su stock.

> Estado (23-dic-2026): el sistema del local es **Bsale**. El proveedor `bsale` está preparado y probado contra respuestas de ejemplo, **sin token real**: no se ha conectado a la cuenta del local. Ver la sección [Bsale](#bsale-2-5b-y-3-5b).

## Dónde está

| Archivo | Qué hace |
|---|---|
| `apps/api/src/modules/inventario-externo/proveedor.ts` | Interfaz `ProveedorInventario` que implementa cada sistema |
| `apps/api/src/modules/inventario-externo/proveedor-falso.ts` | Proveedor en memoria para pruebas (puede simular caída y fallas al informar ventas) |
| `apps/api/src/modules/inventario-externo/bsale.ts` | Conexión con Bsale (API v1): inventario, consumo de stock por venta y documentos tributarios |
| `apps/api/src/modules/inventario-externo/sincronizacion.service.ts` | Emparejado por SKU, actualización, registro, aviso de ventas y lecturas para el panel |
| `apps/api/src/modules/inventario-externo/inventario-externo.ts` | Conexión activa: elige el proveedor según el entorno, margen de seguridad, programador, una sola sincronización a la vez |
| `apps/api/src/modules/inventario-externo/inventario-externo.routes.ts` | Rutas del panel |
| `apps/api/src/modules/inventario-externo/registro.model.ts` | Colecciones `sincronizaciones_inventario` y `ventas_informadas_inventario` |
| `packages/shared/src/inventario-externo.ts` | Tipos que comparten la API y el panel |
| `apps/web/src/admin/panel/Sincronizacion.tsx` | Pantalla Panel → Sistema local |
| `apps/api/tests/inventario-externo.test.ts` | Pruebas con el proveedor falso |
| `apps/api/tests/proveedor-bsale.test.ts`, `tests/bsale-ejemplos.ts` | Pruebas de Bsale con respuestas de ejemplo (sin red ni token) |

## Cómo funciona una sincronización

1. Se pide la lista completa al proveedor (`listarProductos()`), con un máximo de 60 segundos.
2. **Si falla o no responde, no se toca nada**: la tienda sigue con los últimos datos (nada se borra ni se pone en cero) y el registro queda con `resultado: "error"` y el mensaje. El panel lo avisa.
3. Se revisan las filas: SKU vacío, precio o stock no numéricos y SKU repetidos se ignoran y quedan anotados en el registro. El precio se redondea a pesos; un stock negativo se toma como 0.
4. Se empareja por SKU **sin espacios a los lados y sin distinguir mayúsculas** (`bat-a ` = `BAT-A`). Solo productos vigentes (no borrados), ocultos incluidos.
5. Para cada producto con pareja y **no manual**:
   - Precio distinto → se actualiza. Si la oferta queda igual o mayor que el nuevo precio, la oferta se quita.
   - Oferta: solo si el proveedor la entrega (Bsale con lista de oferta). Se pone la del sistema, o se quita si el sistema no tiene una menor que el precio normal. Si el proveedor no entrega oferta, se respeta la del panel.
   - Stock distinto → se deja en `stock del sistema − unidades guardadas por pedidos en línea que esperan el pago o la cotización del despacho` (esas unidades ya se descontaron en nuestra base y el sistema no las conoce). Si el proveedor no recibe las ventas, también se restan las de pedidos pagados que aún no tienen boleta ni factura registrada en el panel. El cambio pasa por el servicio de inventario (4.2) y queda como **movimiento de ajuste con quién = `sincronización`** y motivo "Sincronización con el sistema de inventario del local".
   - **Ventas durante la sincronización:** el stock solo se escribe si sigue siendo el que se leyó. Si entró una venta, se vuelve a calcular con ella. También se restan los pedidos que se pagaron o recibieron su boleta o factura mientras el sistema entregaba la lista, porque esa lista puede no traerlos todavía. Ante la duda se publica de menos, y la sincronización siguiente lo corrige.
6. Se guarda el registro: inicio, fin, origen (`programada` o el correo de quien la lanzó), resultado (`ok`, `parcial` si algún producto no se pudo actualizar, `error`), filas recibidas, productos actualizados (con antes y después), manuales omitidos, y las listas de **sin pareja**:
   - SKU del sistema sin producto en la tienda.
   - Productos de la tienda (no manuales) sin SKU o con un SKU que el sistema no tiene.
   Las listas se guardan recortadas a 500 filas; los totales van completos.

Nunca corren dos sincronizaciones a la vez (la segunda responde 409 o el programador se salta la vuelta).

## Venta en línea: aviso o margen de seguridad

- **El proveedor tiene `informarVenta`:** cuando un pedido queda pagado, se informa cada línea con SKU (`informarVenta(sku, cantidad, numeroPedido)`). Si el sistema falla, el pedido sigue pagado igual; el error queda en `ventas_informadas_inventario` y el panel lo muestra en "Ventas que el sistema no recibió" para registrarlas a mano en el local. Un aviso de pago repetido no vuelve a informar.
- **El proveedor no tiene `informarVenta`:** se aplica el margen `INVENTARIO_MARGEN_STOCK`. La tienda publica `stock − margen` (nunca bajo cero) en el catálogo, la ficha y el servidor MCP, y al comprar no deja vender esas unidades. Solo se aplica a productos que se sincronizan (con SKU y no manuales). Sin proveedor (`ninguno`) no hay margen.

Las devoluciones (pedido anulado después de pagado) todavía no se informan al sistema. Con Bsale irían con la nota de crédito de la 3.5B (hay que verificar si repone el stock de la sucursal).

## Configuración

| Variable | Por defecto | Qué hace |
|---|---|---|
| `INVENTARIO_PROVEEDOR` | `ninguno` | `ninguno`: no se sincroniza. `falso`: proveedor en memoria, solo para probar (la API no arranca con `falso` en producción). `bsale`: el sistema del local (variables `BSALE_*`, abajo). |
| `INVENTARIO_SYNC_MINUTOS` | `0` | Cada cuántos minutos se sincroniza sola (máx. 1440). `0` = apagado; se puede lanzar a mano desde el panel. Con un valor, la primera vuelta corre unos 15 segundos después de arrancar. |
| `INVENTARIO_MARGEN_STOCK` | `0` | Unidades que no se venden en línea por producto sincronizado, si el proveedor no recibe las ventas. |

## Panel y API

Panel → **Sistema local** (solo el dueño, permiso `inventario.sincronizar`): estado, última sincronización y aviso si falló, botón "Sincronizar ahora", productos sin pareja de un lado y del otro, ventas que el sistema no recibió e historial.

La marca **"Manual: no sincronizar con el sistema del local"** está en la ficha de cada producto (Panel → Productos → el producto → Ficha del producto; permiso `catalogo.editar`).

Rutas (todas con `inventario.sincronizar`; el vendedor recibe 403):

- `GET /v1/admin/inventario-externo/estado`: proveedor, minutos, margen, si informa ventas, si hay una en curso, última sincronización, última correcta y ventas con error.
- `GET /v1/admin/inventario-externo/sincronizaciones?pagina=`: historial, 20 por página, sin las listas largas.
- `GET /v1/admin/inventario-externo/sin-pareja`: listas de la última sincronización correcta o parcial.
- `POST /v1/admin/inventario-externo/sincronizar`: sincroniza ahora y responde el registro (200 aunque el sistema haya fallado: mira `resultado`). 409 si no hay proveedor o ya hay una en curso.

## Cómo agregar un proveedor real

1. **Averigua con el dueño** qué sistema es, cómo se accede (API REST, archivo exportado, base de datos), qué credenciales hacen falta y si permite registrar ventas (y devoluciones). Confirma que el precio que entrega es el de venta con IVA y en pesos, y que el SKU es el mismo que se escribe en el panel.
2. **Crea el archivo** `apps/api/src/modules/inventario-externo/proveedor-<nombre>.ts` con una función que devuelva un `ProveedorInventario`:

   ```ts
   import type { ProveedorInventario } from './proveedor';

   export function crearProveedorMiSistema(o: { url: string; token: string }): ProveedorInventario {
     return {
       nombre: 'mi-sistema',
       async listarProductos() {
         const r = await fetch(`${o.url}/productos`, { headers: { Authorization: `Bearer ${o.token}` }, signal: AbortSignal.timeout(50_000) });
         if (!r.ok) throw new Error(`Mi sistema respondió ${r.status}`);
         const datos = (await r.json()) as { codigo: string; precio_venta: number; existencia: number; descripcion?: string }[];
         return datos.map((d) => ({ sku: d.codigo, precio: d.precio_venta, stock: d.existencia, nombre: d.descripcion }));
       },
       // Solo si el sistema lo permite. Si no, bórralo y se usará el margen de seguridad.
       async informarVenta(sku, cantidad, pedido) {
         const r = await fetch(`${o.url}/ventas`, { method: 'POST', headers: { Authorization: `Bearer ${o.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ codigo: sku, cantidad, referencia: pedido }), signal: AbortSignal.timeout(10_000) });
         if (!r.ok) throw new Error(`Mi sistema no recibió la venta (${r.status})`);
       },
     };
   }
   ```

   Reglas:
   - `listarProductos` entrega **la lista completa**. Si algo falla (red, 4xx/5xx, respuesta rara), **lanza un error**: nunca devuelvas una lista vacía o parcial, porque la tienda lo tomaría como datos válidos. Si el sistema pagina, junta todas las páginas antes de devolver.
   - No escribas en la base desde el proveedor: solo traduce los datos del sistema. Emparejar, actualizar y registrar lo hace el servicio.
   - `informarVenta` lanza error si el sistema no confirmó; la tienda lo registra y el pedido no se ve afectado.
3. **Variables de entorno:** en `apps/api/src/config/env.ts` suma el nombre a `INVENTARIO_PROVEEDOR` (`z.enum(['ninguno', 'falso', 'mi-sistema', ''])`) y las credenciales que necesite (por ejemplo `INVENTARIO_URL`, `INVENTARIO_TOKEN`), opcionales en el esquema pero exigidas en `superRefine` cuando se elige ese proveedor. Agrégalas sin valores reales a `.env.example`. Las credenciales reales van solo en el hosting.
4. **Elígelo** en `inventarioDesdeEnv` (`inventario-externo.ts`):

   ```ts
   if (env.INVENTARIO_PROVEEDOR === 'mi-sistema') proveedor = crearProveedorMiSistema({ url: env.INVENTARIO_URL!, token: env.INVENTARIO_TOKEN! });
   ```
5. **Pruebas:** agrega `apps/api/tests/proveedor-<nombre>.test.ts` que pruebe la traducción de datos con respuestas grabadas (sin llamar al sistema real), que un error HTTP lance error y, si aplica, `informarVenta`. Las reglas de emparejado ya están cubiertas en `inventario-externo.test.ts`.
6. **Puesta en marcha:** antes de encenderlo, carga los SKU en el panel (o con la importación de la 2.2) y lanza "Sincronizar ahora" con `INVENTARIO_SYNC_MINUTOS=0`. Revisa la lista de sin pareja con el dueño, marca como "manual" lo que no deba seguir al sistema, y recién entonces define los minutos (por ejemplo 15) y el margen.

## Bsale (2.5b y 3.5B)

Una sola conexión a la API v1 de Bsale (`https://api.bsale.io/v1`, token en la cabecera `access_token`) para el inventario, las ventas en línea y los documentos tributarios. Código: `apps/api/src/modules/inventario-externo/bsale.ts` (`crearConexionBsale`); se elige con `INVENTARIO_PROVEEDOR=bsale`.

| Qué | Llamada a Bsale | Estado |
|---|---|---|
| Stock por SKU | `GET /v1/stocks.json?officeid=<sucursal>&expand=[variant]`, todas las páginas de 50. Se usa `quantityAvailable` (sin lo reservado en Bsale) y el SKU es `variant.code` | Probado con ejemplos |
| Precio | `GET /v1/price_lists/<lista>/details.json`: `variantValueWithTaxes` (con IVA). Una variante sin precio, o con precio 0, no se entrega | Probado con ejemplos |
| Oferta (opcional) | Misma llamada con la lista de oferta. Vale solo si es menor que el precio normal | Probado con ejemplos |
| Venta en línea pagada (2.5b-2) | Apagado por defecto (ver "El stock baja una sola vez"). Con `BSALE_DESCONTAR_VENTAS=true`: `POST /v1/stocks/consumptions.json` en la sucursal de la web, por SKU, con la nota "Venta web P-…" | Probado con ejemplos |
| Boleta o factura (3.5B) | `POST /v1/documents.json` con `codeSii` 39 o 33, por SKU, valor neto con el IVA de la cuenta, `salesId` = número del pedido (Bsale no emite dos veces el mismo), fecha del día en Chile y `dispatch: 1` (el documento baja el stock; `0` si ya lo bajó el consumo). Con `dispatch: 1` el despacho cobrado necesita su SKU en Bsale | Preparado, **no se llama desde los pedidos** |
| Nota de crédito (3.5B) | `GET /v1/documents/<id>/details.json` y `POST /v1/returns.json` con cada `documentDetailId` y `unitValue: 0`. Bsale no documenta un `salesId` para devoluciones: al conectarla hay que guardar el resultado para no repetirla | Preparado, **no se llama desde los pedidos** |

Reglas:
- **El token va solo en `BSALE_TOKEN`**, variable de entorno del hosting. Nunca en el repo, el chat, los logs ni los mensajes de error (las pruebas lo revisan). La conexión solo envía el token a la base configurada.
- Si cualquier página falla (401, 429, 5xx, respuesta sin `items`, sin red), la lista completa falla y la sincronización no toca nada, igual que con cualquier proveedor.
- Las respuestas de ejemplo de las pruebas (`tests/bsale-ejemplos.ts`) siguen la forma y los nombres de campo de la documentación (docs.bsale.dev). **Verificar con una cuenta de prueba de Bsale antes de encender:** qué campos trae la variante con `expand=[variant]`, si `variantValueWithTaxes` viene en la lista que se use, si una devolución repone el stock de la sucursal y el RUT de consumidor final (66.666.666-6) para las notas de crédito de boletas.
- Los ids de los nodos (`variant`, `office`) vienen como texto en la documentación (`"351"`); se aceptan como texto o número.
- Si no queda ningún producto con SKU, stock y precio, la sincronización termina en error (sucursal o lista mal configurada) en vez de terminar bien sin cambios.

**El stock baja una sola vez.** Mientras la boleta sea manual (3.5A), el vendedor la emite en Bsale. Si esa boleta rebaja stock y además se informa un consumo, se descuenta dos veces. Por eso, por defecto la tienda **no** informa la venta: aparta de su propio stock lo pagado que aún no tiene boleta o factura registrada en el panel, y Bsale baja el stock al emitir el documento. Entre que se emite en Bsale y se registra en el panel, la tienda puede mostrar unidades de menos, nunca de más. También se aplica `INVENTARIO_MARGEN_STOCK`, si se configura. `BSALE_DESCONTAR_VENTAS=true` solo sirve si el dueño confirma que las boletas de la web no rebajan stock en Bsale.

Variables (en `.env.example`, sin valores reales):

| Variable | Obligatoria | Qué es |
|---|---|---|
| `BSALE_TOKEN` | Sí, con `bsale` | Token de la API de Bsale. En producción no acepta el valor de ejemplo |
| `BSALE_SUCURSAL_ID` | Sí, con `bsale` | Sucursal o bodega (`officeId`) que abastece la web |
| `BSALE_LISTA_PRECIOS_ID` | Sí, con `bsale` | Lista de precios normal (`priceListId`) que se publica |
| `BSALE_LISTA_OFERTA_ID` | No | Lista de oferta. Sin ella, las ofertas se siguen poniendo en el panel |
| `BSALE_DESCONTAR_VENTAS` | No | `false` por defecto: el stock lo baja la boleta o factura. `true`: lo baja un consumo al pagarse el pedido |
| `BSALE_SKU_DESPACHO` | Solo para documentos con despacho | SKU del servicio "Despacho" en Bsale |
| `BSALE_IVA_ID` | Solo para documentos | Id del impuesto IVA en la cuenta |
| `BSALE_TIPO_NOTA_CREDITO_ID` | Solo para documentos | `documentTypeId` de la nota de crédito en la cuenta |
| `BSALE_API_URL` | No | Por defecto `https://api.bsale.io` |

### Decisiones pendientes del dueño

1. **Token de la API de Bsale**: lo entrega el dueño y se guarda solo como variable de entorno del hosting. Conviene primero una cuenta de prueba de Bsale.
2. **Sucursal o bodega que abastece la web**: de ahí sale el stock publicado. Las boletas de la web deben emitirse en esa misma sucursal.
3. **Listas de precios normal y de oferta**: qué lista es el precio de la web y si las ofertas salen de una lista de oferta de Bsale (entonces Bsale manda también en las ofertas) o se siguen poniendo en el panel (sin `BSALE_LISTA_OFERTA_ID`).
4. **Boletas de las ventas web y stock**: ¿quién las emite, desde qué sucursal de Bsale, y esas boletas rebajan el stock al emitirse? Hasta tener la respuesta, el stock lo baja la boleta y la tienda no informa consumos.
5. Para la 3.5B: si las boletas y facturas se emiten solas al confirmarse el pago, quién revisa las notas de crédito al anular y el visto bueno del contador. Mientras tanto sigue la 3.5A (manual).

### Puesta en marcha

1. Con la cuenta de prueba: `INVENTARIO_PROVEEDOR=bsale`, `BSALE_TOKEN`, `BSALE_SUCURSAL_ID`, `BSALE_LISTA_PRECIOS_ID` e `INVENTARIO_SYNC_MINUTOS=0`.
2. Panel → Sistema local → Sincronizar ahora. Revisar con el dueño los sin pareja y marcar "manual" lo que no deba seguir a Bsale.
3. Hacer un pedido de prueba pagado y sincronizar: la tienda no debe recuperar esas unidades. Emitir la boleta en Bsale, registrarla en el panel, sincronizar otra vez y revisar que el stock bajó una sola vez en los dos lados.
4. Recién entonces fijar los minutos (por ejemplo 15) y pasar a producción.
