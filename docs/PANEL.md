# Panel `/admin`: usuarios, roles y permisos

El panel tiene varios usuarios. Cada uno tiene un **rol** (dueño o vendedor) y cada rol tiene una lista de **permisos**. La API revisa el permiso en cada ruta del panel; el panel solo oculta lo que el rol no puede hacer (la seguridad real está en la API).

## Roles y permisos

La lista está en un solo lugar: [`packages/shared/src/permisos.ts`](../packages/shared/src/permisos.ts) (`PERMISOS_POR_ROL`). La usan la API y el panel.

| Permiso | Qué deja hacer | Dueño | Vendedor |
|---|---|:-:|:-:|
| `catalogo.ver` | Ver productos, motos, precios y stock | ✅ | ✅ |
| `catalogo.editar` | Crear, editar, ocultar y borrar productos y motos (precios, ofertas, fotos, ficha y stock) y editar categorías | ✅ | — |
| `sitio.editar` | Editar el contenido del sitio (textos, contacto, despacho, venta en línea, legales) | ✅ | — |
| `pedidos.ver` | Ver los pedidos | ✅ | ✅ |
| `pedidos.gestionar` | Preparar, despachar con seguimiento, marcar como entregado y anotar pedidos | ✅ | ✅ |
| `pedidos.anular` | Anular pedidos (devuelve el stock; el pago se devuelve en Mercado Pago) | ✅ | — |
| `solicitudes.gestionar` | Ver y atender las solicitudes de los formularios | ✅ | ✅ |
| `inventario.movimientos` | Registrar entradas y mermas de inventario (lo usará la tarea 4.2) | ✅ | — |
| `usuarios.gestionar` | Crear usuarios, cambiar su rol y desactivarlos | ✅ | — |
| `auditoria.ver` | Ver el registro de cambios | ✅ | — |

Todos los usuarios, con cualquier rol, pueden cambiar su propia clave en **Mi cuenta**.

**Decisiones del dueño (19-dic-2026):**
- Anular un pedido queda solo para el dueño: devuelve el stock y suele implicar devolver dinero.
- Los movimientos de inventario (entradas y mermas) van detrás de su propio permiso, apagado para el vendedor por ahora.

### Cambiar un permiso

Se edita solo `PERMISOS_POR_ROL` en `packages/shared/src/permisos.ts`. Las rutas piden un permiso (`exigirPermiso('pedidos.anular')`), nunca un rol, así que no hay que tocar ninguna ruta. Las pruebas (`apps/api/tests/permisos.test.ts`) recorren todas las rutas del panel y comprueban que el vendedor recibe 403 justo donde su rol no tiene el permiso; si cambias la lista, revisa la prueba "el vendedor ve pedidos y los gestiona" que fija los permisos del vendedor.

### Agregar una ruta al panel

1. Ponle su permiso: `r.get('/algo', exigirPermiso('catalogo.ver'), …)`. Si el permiso depende de lo que llega (como anular dentro del mismo `PATCH` de pedidos), suma `exigirPermisoSi('permiso', (req) => …)`.
2. Agrégala a la tabla `TABLA` de `apps/api/tests/permisos.test.ts`. La prueba falla si hay una ruta montada sin permiso o que no está en la tabla.
3. Si es un router nuevo, móntalo en `rutasDelPanel` de `apps/api/src/app.ts` (todo lo de ahí queda detrás de la sesión).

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
productos y motos (editar, ficha, crear, borrar, restaurar), categorías, fotos subidas, contenido del sitio, pedidos (cambio de estado, anulación, notas y seguimiento), solicitudes, usuarios (crear, cambiar rol, desactivar, reactivar) y cambios de clave.

Nunca guarda claves, hashes ni enlaces de recuperación. Se guarda en la colección `auditoria` de MongoDB y solo se agregan entradas. API: `GET /v1/admin/auditoria?entidad=&pagina=`.
