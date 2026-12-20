# Sincronización con el sistema de inventario del local (tarea 2.5)

El sistema de inventario del local es la **fuente de precio, stock y SKU**. La tienda guarda precio y stock en **su propia MongoDB** (la tienda siempre lee de nuestra base y el CRUD del panel se mantiene) y los actualiza desde el sistema cada N minutos, emparejando por SKU.

**Regla de conflicto (20-dic-2026):** gana el sistema del local, salvo los productos marcados como **"manual"** en su ficha del panel: la sincronización no toca su precio ni su stock.

> Estado: todavía no se sabe qué sistema usa el local ni si tiene API. Por eso solo existe la interfaz, un proveedor falso para las pruebas y todo lo que lo rodea. **No hay integración real.**

## Dónde está

| Archivo | Qué hace |
|---|---|
| `apps/api/src/modules/inventario-externo/proveedor.ts` | Interfaz `ProveedorInventario` que implementa cada sistema |
| `apps/api/src/modules/inventario-externo/proveedor-falso.ts` | Proveedor en memoria para pruebas (puede simular caída y fallas al informar ventas) |
| `apps/api/src/modules/inventario-externo/sincronizacion.service.ts` | Emparejado por SKU, actualización, registro, aviso de ventas y lecturas para el panel |
| `apps/api/src/modules/inventario-externo/inventario-externo.ts` | Conexión activa: elige el proveedor según el entorno, margen de seguridad, programador, una sola sincronización a la vez |
| `apps/api/src/modules/inventario-externo/inventario-externo.routes.ts` | Rutas del panel |
| `apps/api/src/modules/inventario-externo/registro.model.ts` | Colecciones `sincronizaciones_inventario` y `ventas_informadas_inventario` |
| `packages/shared/src/inventario-externo.ts` | Tipos que comparten la API y el panel |
| `apps/web/src/admin/panel/Sincronizacion.tsx` | Pantalla Panel → Sistema local |
| `apps/api/tests/inventario-externo.test.ts` | Pruebas con el proveedor falso |

## Cómo funciona una sincronización

1. Se pide la lista completa al proveedor (`listarProductos()`), con un máximo de 60 segundos.
2. **Si falla o no responde, no se toca nada**: la tienda sigue con los últimos datos (nada se borra ni se pone en cero) y el registro queda con `resultado: "error"` y el mensaje. El panel lo avisa.
3. Se revisan las filas: SKU vacío, precio o stock no numéricos y SKU repetidos se ignoran y quedan anotados en el registro. El precio se redondea a pesos; un stock negativo se toma como 0.
4. Se empareja por SKU **sin espacios a los lados y sin distinguir mayúsculas** (`bat-a ` = `BAT-A`). Solo productos vigentes (no borrados), ocultos incluidos.
5. Para cada producto con pareja y **no manual**:
   - Precio distinto → se actualiza. Si la oferta queda igual o mayor que el nuevo precio, la oferta se quita.
   - Stock distinto → se deja en `stock del sistema − unidades guardadas por pedidos en línea que esperan el pago` (esas unidades ya se descontaron en nuestra base y el sistema no las conoce). El cambio pasa por el servicio de inventario (4.2) y queda como **movimiento de ajuste con quién = `sincronización`** y motivo "Sincronización con el sistema de inventario del local".
6. Se guarda el registro: inicio, fin, origen (`programada` o el correo de quien la lanzó), resultado (`ok`, `parcial` si algún producto no se pudo actualizar, `error`), filas recibidas, productos actualizados (con antes y después), manuales omitidos, y las listas de **sin pareja**:
   - SKU del sistema sin producto en la tienda.
   - Productos de la tienda (no manuales) sin SKU o con un SKU que el sistema no tiene.
   Las listas se guardan recortadas a 500 filas; los totales van completos.

Nunca corren dos sincronizaciones a la vez (la segunda responde 409 o el programador se salta la vuelta).

## Venta en línea: aviso o margen de seguridad

- **El proveedor tiene `informarVenta`:** cuando un pedido queda pagado, se informa cada línea con SKU (`informarVenta(sku, cantidad, numeroPedido)`). Si el sistema falla, el pedido sigue pagado igual; el error queda en `ventas_informadas_inventario` y el panel lo muestra en "Ventas que el sistema no recibió" para registrarlas a mano en el local. Un aviso de pago repetido no vuelve a informar.
- **El proveedor no tiene `informarVenta`:** se aplica el margen `INVENTARIO_MARGEN_STOCK`. La tienda publica `stock − margen` (nunca bajo cero) en el catálogo, la ficha y el servidor MCP, y al comprar no deja vender esas unidades. Solo se aplica a productos que se sincronizan (con SKU y no manuales). Sin proveedor (`ninguno`) no hay margen.

Las devoluciones (pedido anulado después de pagado) todavía no se informan al sistema: queda pendiente hasta conocer su API.

## Configuración

| Variable | Por defecto | Qué hace |
|---|---|---|
| `INVENTARIO_PROVEEDOR` | `ninguno` | `ninguno`: no se sincroniza. `falso`: proveedor en memoria, solo para probar (la API no arranca con `falso` en producción). Los proveedores reales se suman a esta lista. |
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
