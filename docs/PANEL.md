# Panel `/admin`: usuarios, roles y permisos

El panel tiene varios usuarios. Cada uno tiene un **rol** (dueño o vendedor) y cada rol tiene una lista de **permisos**. La API revisa el permiso en cada ruta del panel; el panel solo oculta lo que el rol no puede hacer (la seguridad real está en la API).

## Roles y permisos

La lista está en un solo lugar: [`packages/shared/src/permisos.ts`](../packages/shared/src/permisos.ts) (`PERMISOS_POR_ROL`). La usan la API y el panel.

| Permiso | Qué deja hacer | Dueño | Vendedor |
|---|---|:-:|:-:|
| `catalogo.ver` | Ver productos, motos, precios, stock, historial de inventario y stock bajo | ✅ | ✅ |
| `catalogo.editar` | Crear, editar, ocultar y borrar productos y motos (precios, ofertas, fotos, ficha y stock) y editar categorías | ✅ | — |
| `sitio.editar` | Editar el contenido del sitio (textos, contacto, despacho, venta en línea, legales) | ✅ | — |
| `pedidos.ver` | Ver los pedidos | ✅ | ✅ |
| `pedidos.gestionar` | Preparar, despachar con seguimiento, marcar como entregado, anotar pedidos y registrar su boleta o factura | ✅ | ✅ |
| `pedidos.cotizar` | Cotizar el despacho de los pedidos por cotizar (costo, forma de envío y nota) y copiar el enlace de pago | ✅ | ✅ |
| `pedidos.anular` | Anular pedidos (devuelve el stock; si estaba pagado, con su nota de crédito; el pago se devuelve en Mercado Pago) | ✅ | — |
| `solicitudes.gestionar` | Ver y atender las solicitudes de los formularios | ✅ | ✅ |
| `inventario.movimientos` | Registrar entradas, mermas y ajustes de inventario | ✅ | — |
| `inventario.sincronizar` | Ver y lanzar la sincronización con el sistema de inventario del local (ver `docs/INVENTARIO-EXTERNO.md`) | ✅ | — |
| `usuarios.gestionar` | Crear usuarios, cambiar su rol y desactivarlos | ✅ | — |
| `auditoria.ver` | Ver el registro de cambios | ✅ | — |

Todos los usuarios, con cualquier rol, pueden cambiar su propia clave en **Mi cuenta**.

**Decisiones del dueño (19-dic-2026):**
- Anular un pedido queda solo para el dueño: devuelve el stock y suele implicar devolver dinero.
- Los movimientos de inventario (entradas, mermas y ajustes) van detrás de su propio permiso, apagado para el vendedor por ahora.

### Cambiar un permiso

Se edita solo `PERMISOS_POR_ROL` en `packages/shared/src/permisos.ts`. Las rutas piden un permiso (`exigirPermiso('pedidos.anular')`), nunca un rol, así que no hay que tocar ninguna ruta. Las pruebas (`apps/api/tests/permisos.test.ts`) recorren todas las rutas del panel y comprueban que el vendedor recibe 403 justo donde su rol no tiene el permiso; si cambias la lista, revisa la prueba "el vendedor ve pedidos y los gestiona" que fija los permisos del vendedor.

### Agregar una ruta al panel

1. Ponle su permiso: `r.get('/algo', exigirPermiso('catalogo.ver'), …)`. Si el permiso depende de lo que llega (como anular dentro del mismo `PATCH` de pedidos), suma `exigirPermisoSi('permiso', (req) => …)`.
2. Agrégala a la tabla `TABLA` de `apps/api/tests/permisos.test.ts`. La prueba falla si hay una ruta montada sin permiso o que no está en la tabla.
3. Si es un router nuevo, móntalo en `rutasDelPanel` de `apps/api/src/app.ts` (todo lo de ahí queda detrás de la sesión).

## Pedidos: despacho cotizado y documento tributario

**Checkout mixto (3.4).** El retiro en el local se paga de inmediato con Mercado Pago. El despacho llega como
**Por cotizar** (filtro propio en Panel → Pedidos y suma en el contador de la pestaña): el stock queda
guardado `horasParaCotizar` horas (Sitio → Venta en línea, 24 por defecto, máximo 72). Quien tiene
`pedidos.cotizar` abre el pedido, escribe el costo del envío (0 = gratis), la forma de envío y una nota
opcional para el cliente, y guarda: el pedido pasa a **Esperando el pago** con `horasParaPagar`, se crea el
cobro por el total y el cliente recibe "Tu cotización de despacho está lista" con el enlace para pagar. El
bloque "Enlace de pago para el cliente" deja copiar el enlace privado y el texto del correo, o mandarlos por
WhatsApp. Si nadie cotiza a tiempo, o el cliente no paga, el pedido se anula solo y el stock vuelve (3.2).
"Envío por pagar en destino" (Sitio → Venta en línea, apagado por defecto) deja al cliente pagar ahora solo
los productos y el envío al recibir.

**Documento tributario manual (3.5A).** Un pedido pagado muestra **Documento pendiente** (boleta, o
factura si el cliente marcó "Necesito factura"; sus datos se ven en el pedido). Se emite en el sistema del
local y se registra en el bloque "Documento tributario" (`pedidos.gestionar`): tipo, folio, fecha y,
opcional, el PDF (solo PDF, hasta 5 MB; se guarda en MongoDB y solo se abre con sesión del panel). Sin
documento, el pedido no se puede marcar despachado, listo para retirar ni entregado (409). Para anular un
pedido pagado (`pedidos.anular`) hay que registrar la nota de crédito que anula su boleta o factura; si el
pago llegó y aún no se emitió documento, se anula directo, sin nota de crédito.

API:
- `POST /v1/admin/pedidos/:numero/cotizacion` (`pedidos.cotizar`): `{ "costo": 4990, "forma": "Starken a domicilio", "nota": "…" }`.
- `GET /v1/admin/pedidos/:numero/mensaje` (`pedidos.ver`): `{ enlace, correo, asunto, texto }` del correo vigente.
- `POST /v1/admin/pedidos/:numero/documentos` (`pedidos.gestionar`): `{ "tipo": "boleta" | "factura" | "nota-credito", "folio": 123, "fecha": "2026-12-20", "pdf"?: "/v1/documentos/<id>.pdf", "referencia"?: { "tipo": "boleta", "folio": 123 } }`.
- `POST /v1/admin/pedidos/:numero/documentos/pdf` (`pedidos.gestionar`): multipart con el campo `pdf`. Responde `{ pdf }`.
- `GET /v1/documentos/:nombre` (sesión + `pedidos.ver`): el PDF.
- `PATCH /v1/admin/pedidos/:numero` con `{ "estado": "cancelado", "notaCredito": { … } }` para anular un pagado.
- `GET /v1/admin/pedidos/documentos-pendientes` (`pedidos.ver`): `{ total, pedidos: [{ numero, estado, documento, cliente, total, pagadoEn }] }` (para el dashboard 4.1).

## Inventario

Cada producto tiene su **historial de inventario** (Panel → Productos → el producto → Inventario; el vendedor lo abre tocando el producto en la lista). Cada movimiento guarda el tipo, la cantidad con signo, el stock antes y después, el motivo, quién lo hizo (correo, `cliente` o `sistema`), la fecha y, si viene de un pedido, su número.

| Tipo | Quién lo registra | Cuándo |
|---|---|---|
| Entrada | Dueño (`inventario.movimientos`), con motivo | Llegó mercadería. También al crear un producto con stock ("Stock inicial al crear el producto"). |
| Merma | Dueño (`inventario.movimientos`), con motivo | Se rompió, venció o se perdió. |
| Ajuste | Dueño (`inventario.movimientos`), con motivo; o quien edita la ficha (`catalogo.editar`); o la sincronización (`sincronización`) | Corrección tras contar (suma o resta). Si se cambia el número de stock en la ficha del producto, queda como ajuste con el motivo "Editado en la ficha del producto". Los cambios que trae el sistema del local quedan con quién = `sincronización` (ver `docs/INVENTARIO-EXTERNO.md`). |
| Venta | La API (`cliente`) | Al crear un pedido en línea se reserva el stock. |
| Devolución | La API (`sistema`) o quien anula | El pedido vence sin pago, se anula o no se pudo crear el cobro. |

- **El stock nunca queda negativo.** Todo cambio de stock pasa por un solo servicio (`apps/api/src/modules/inventario/inventario.service.ts`) que lo hace en una sola operación de MongoDB (`$inc` con la condición `stock >= lo que se resta`). Una merma o ajuste mayor que el stock responde **409** con el stock que queda, aunque lleguen varias a la vez.
- Los movimientos manuales también quedan en el **Registro de cambios** (`inventario.entrada`, `inventario.merma`, `inventario.ajuste`).
- **Stock mínimo:** en la ficha del producto (`stockMinimo`, 0 = sin alerta). Cuando el stock llega al mínimo o baja de él, la lista de productos muestra el aviso "Stock bajo" y un filtro.
- Los productos que ya existían quedan con mínimo 0 y su historial parte vacío: no se migró ni borró nada. Se guarda en la colección `movimientos_inventario` y solo se agregan entradas.

API:
- `GET /v1/admin/inventario/:id/movimientos?pagina=` (`catalogo.ver`): historial, lo más nuevo primero, 30 por página.
- `POST /v1/admin/inventario/:id/movimientos` (`inventario.movimientos`): `{ "tipo": "entrada" | "merma", "cantidad": 5, "motivo": "…" }` o `{ "tipo": "ajuste", "cantidad": -2, "motivo": "…" }`. Responde 201 con el movimiento y el producto.
- `GET /v1/admin/inventario/stock-bajo` (`catalogo.ver`): productos con `stockMinimo > 0` y `stock <= stockMinimo` (para el dashboard de la tarea 4.1).

## Caché del catálogo público

`GET /v1/catalogo` y `GET /v1/sitio` (lo que lee la tienda en cada visita) salen de una **caché en memoria** de la API (`apps/api/src/modules/catalogo/cache-publica.ts`): el cuerpo ya serializado y comprimido (brotli y gzip) con un ETag fuerte. Un 304 o un 200 repetido no consulta MongoDB. Las cabeceras siguen siendo `Cache-Control: no-cache`, así que el navegador revalida en cada visita y **lo que cambia el dueño se ve al tiro** (con una sola instancia de la API).

**Se invalida con cada escritura** a través de un único punto, `invalidarCatalogo()`, llamado después de que MongoDB confirmó el cambio:

| Quién escribe | Dónde se invalida |
|---|---|
| Panel: editar precio, oferta, nombre, foto u ocultar; restaurar (`PUT /admin/items/...`, `.../restaurar`) | `admin/items.service.ts` → `editarItem` (productos y motos) |
| Panel: ficha del producto o de la moto (categoría, SKU, manual, compatibilidad, galería...) | `editarFichaProducto`, `editarFichaMoto` |
| Panel: producto o moto nuevos, y borrar | `crearProducto`, `crearMoto`, `eliminarItem` |
| Panel: subcategorías y nombre de una familia | `admin/familias.service.ts` → `actualizarFamilia` |
| **Todo cambio de stock**: movimientos del panel (4.2), stock en la ficha, ventas al crear un pedido, devoluciones al vencer, anular o fallar el cobro de un pedido, y el stock de la sincronización 2.5 | `inventario/inventario.service.ts` → `moverStock`, `fijarStock` y el deshacer de `anotar` (todo cambio de stock pasa por ahí) |
| Sincronización con el sistema del local (2.5): precios | `inventario-externo/sincronizacion.service.ts` (el stock pasa por `fijarStock`) |
| Configuración del inventario externo (margen de seguridad, que cambia el stock publicado) | `usarInventarioExterno` |
| Editor del sitio (`PUT /admin/sitio`) | `sitio/sitio.service.ts` → `guardarSitio` |
| Seed y migración desde el PHP | `seed/seed.ts` → `cargarCatalogoInicial`, `seed/migracion.ts` |

Pagar un pedido no cambia stock ni precios (el stock se descontó al crearlo), así que no necesita invalidar. Una escritura nueva a productos, motos, familias o al sitio **tiene que** llamar a `invalidarCatalogo()`; la prueba `apps/api/tests/cache-catalogo.test.ts` cubre cada vía de la tabla.

- **El checkout no usa la caché.** Crear un pedido, cotizarlo y cobrarlo leen precio, stock y costos de envío directo de MongoDB (`crearPedido`, `obtenerSitio`). La caché es solo de las dos rutas públicas; el panel (`GET /v1/admin/sitio`, `/v1/admin/items`) tampoco la usa.
- **TTL de respaldo: 30 s** (`TTL_CACHE_MS`). Con **varias instancias** de la API, una escritura solo invalida la memoria de la instancia que la recibió: las demás pueden mostrar el dato viejo hasta 30 s. Lo mismo con cambios hechos fuera de la API (scripts, consola de Atlas). La app Node.js de Hostinger normalmente corre un solo proceso (confirmarlo al publicar). Si se escala a varias, o hay que bajar esa ventana, usar un aviso compartido (por ejemplo un change stream de MongoDB o Redis) en vez de bajar el TTL.
- La cabecera `X-Cache: HIT | MISS` dice si la respuesta salió de la memoria.
- Las lecturas públicas cacheables (`GET /v1/catalogo`, `/v1/sitio`, `/v1/fotos/*`) tienen su propio tope por IP (1.200 por minuto) y no gastan el general de 300, para que varios clientes detrás de la misma IP no reciban 429 (R16).

## Usuarios

- **El primer dueño** se crea en el servidor con `npm run crear-admin -w @motos360/api -- correo "clave larga"` (o con `ADMIN_EMAIL` y `ADMIN_PASSWORD` en el primer arranque). Ver [DESPLIEGUE.md](DESPLIEGUE.md).
- **Los demás** los crea el dueño en **Panel → Usuarios**: correo, nombre, rol y una clave inicial (mínimo 10 caracteres) que se le pasa a la persona por un canal seguro. Después la cambia en **Mi cuenta**.
- Los usuarios **no se borran**: se desactivan (no pueden entrar y su sesión se cierra al tiro) y se pueden reactivar.
- Siempre queda **al menos un dueño activo**: la API no deja pasar a vendedor ni desactivar al último dueño, y nadie se puede desactivar a sí mismo.
- El rol se lee de la base en cada solicitud: si el dueño cambia el rol de alguien, el cambio vale de inmediato, sin volver a entrar.
- Los usuarios creados antes de los roles tienen `rol: "admin"` (o ningún rol) en la base y se leen como **dueño**. No hace falta migrar datos.

## Claves

- **Cambio de clave** (Mi cuenta): pide la clave actual. Al cambiarla se cierran las sesiones abiertas en otros equipos; la del equipo actual sigue abierta.
- **Recuperación por correo** ("¿Olvidaste tu clave?" en la entrada del panel):
  - La respuesta es la misma exista o no el correo, y el correo sale sin hacer esperar la respuesta.
  - El enlace (`/admin/recuperar#t=…`) dura **1 hora** y sirve **una sola vez**; pedir otro anula el anterior. En la base se guarda solo el hash SHA-256 del enlace. El enlace va después de `#` para que no quede en los registros del servidor de la tienda.
  - Al crear la clave nueva se cierran todas las sesiones abiertas de ese usuario.
  - Límite: 5 pedidos de enlace (y usos del enlace) por hora por IP.
  - Usa el SMTP de la API (`SMTP_HOST`, etc.) y arma el enlace con `TIENDA_URL` (o el primer `CORS_ORIGINS`). **Sin SMTP no se envía nada** y queda un aviso en el log de la API; en ese caso la clave se cambia con `crear-admin` en el servidor.

## Registro de cambios

**Panel → Registro** (solo dueño, permiso `auditoria.ver`) muestra quién (correo), qué (acción, tipo e identificador) y cuándo, para:
productos y motos (editar, ficha, crear, borrar, restaurar), movimientos de inventario (entradas, mermas y ajustes), categorías, fotos subidas, contenido del sitio, pedidos (cambio de estado, anulación, notas y seguimiento), solicitudes, usuarios (crear, cambiar rol, desactivar, reactivar) y cambios de clave.

Nunca guarda claves, hashes ni enlaces de recuperación. Se guarda en la colección `auditoria` de MongoDB y solo se agregan entradas. API: `GET /v1/admin/auditoria?entidad=&pagina=`.
